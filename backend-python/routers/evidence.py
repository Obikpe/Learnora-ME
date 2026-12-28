"""Learning evidence, skills and project submissions API."""

from datetime import datetime, timezone
from uuid import UUID, uuid4
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field

from .auth import CurrentUser, get_current_user, supabase
from .progress import _enrolment
router = APIRouter(
    prefix="/api/evidence",
    tags=["Learning Evidence"],
)


class EvidenceIn(BaseModel):
    skill_id: UUID
    evidence_type: str = Field(..., min_length=2, max_length=50)
    source_id: UUID | None = None
    score: float | None = Field(default=None, ge=0, le=100)
    notes: str | None = Field(default=None, max_length=5000)


class ProjectSubmissionIn(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    description: str | None = Field(default=None, max_length=10000)
    repository_url: str | None = Field(default=None, max_length=1000)
    live_url: str | None = Field(default=None, max_length=1000)
    submission_url: str | None = Field(default=None, max_length=1000)
    attachments: list[dict] = Field(default_factory=list, max_length=10)


ALLOWED_EVIDENCE_TYPES = {
    "manual",
}


def _verified_course_skill_rows(definitions: list[dict], mastery_scores: dict[str, list[float]]) -> list[dict]:
    rows = []
    for definition in definitions:
        skill_id = str(definition["id"])
        values = mastery_scores.get(skill_id, [])
        if not values:
            continue
        proficiency = round(sum(values) / len(values), 1)
        status = "advanced" if proficiency >= 90 else "competent" if proficiency >= 80 else "developing"
        rows.append({
            **definition,
            "skill_id": skill_id,
            "skill_name": definition.get("name"),
            "proficiency": proficiency,
            "status": status,
            "verified_evidence_count": len(values),
        })
    return rows


def _enrolled(user_id, course_id):
    # Reuse the central scope-aware enrolment resolver. A personal enrolment
    # must not authorise an organisation/cohort learner's project access.
    return _enrolment(str(user_id), str(course_id))

 
def _practice_project_is_visible(project: dict, published_courses: dict, user_id: str) -> bool:
    """A challenge is visible only through an enrolled, published course."""
    course_id = str(project.get("course_id") or "")
    return bool(
        course_id
        and course_id in published_courses
        and _enrolled(user_id, course_id)
    )



@router.get("/me")
def my_evidence(
    user: CurrentUser = Depends(get_current_user),
):
    evidence = (
        supabase
        .table("skill_evidence")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", desc=True)
        .execute()
    )

    badges = (
        supabase
        .table("learner_badges")
        .select("id,badge_id,user_id,awarded_at")
        .eq("user_id", user.id)
        .order("awarded_at", desc=True)
        .execute()
    )

    certificates = (
        supabase
        .table("certificates")
        .select("*")
        .eq("user_id", user.id)
        .order("issued_at", desc=True)
        .execute()
    )

    evidence_rows = evidence.data or []
    certificate_rows = certificates.data or []
    definitions = (
        supabase.table("skills")
        .select("id,name,category,description")
        .order("name")
        .execute()
    ).data or []
    skill_map = {str(row["id"]): row for row in definitions}
    badge_rows = badges.data or []
    badge_ids = list({str(row["badge_id"]) for row in badge_rows if row.get("badge_id")})
    badge_definitions = (
        supabase.table("badges")
        .select("id,name,description,criteria")
        .in_("id", badge_ids)
        .execute()
    ).data or [] if badge_ids else []
    badge_map = {str(row["id"]): row for row in badge_definitions}
    project_source_ids = list({
        str(row["source_id"])
        for row in evidence_rows
        if row.get("evidence_type") == "project" and row.get("source_id")
    })
    verified_project_map = {}
    verified_project_skill_pairs = set()
    if project_source_ids:
        verified_projects = (
            supabase.table("project_submissions")
            .select("id,user_id,status,score,project_id")
            .in_("id", project_source_ids)
            .eq("user_id", user.id)
            .eq("status", "approved")
            .execute()
        ).data or []
        verified_project_map = {str(row["id"]): row for row in verified_projects}
        project_ids = list({str(row["project_id"]) for row in verified_projects if row.get("project_id")})
        if project_ids:
            project_rows = (
                supabase.table("projects")
                .select("id,skills")
                .in_("id", project_ids)
                .execute()
            ).data or []
            project_skill_map = {
                str(project["id"]): {str(value) for value in (project.get("skills") or [])}
                for project in project_rows
            }
            for submission in verified_projects:
                allowed_skills = project_skill_map.get(str(submission.get("project_id")), set())
                for skill_id in allowed_skills:
                    verified_project_skill_pairs.add((str(submission["id"]), skill_id))
    final_exam_source_ids = list({
        str(row["source_id"])
        for row in evidence_rows
        if row.get("evidence_type") == "course_final_exam" and row.get("source_id")
    })
    verified_final_exam_pairs = set()
    final_exam_attempt_map = {}
    final_exam_quiz_map = {}
    final_exam_skill_thresholds = {}
    if final_exam_source_ids:
        final_attempts = (
            supabase.table("quiz_attempts")
            .select("id,quiz_id,user_id")
            .in_("id", final_exam_source_ids)
            .eq("user_id", user.id)
            .execute()
        ).data or []
        final_exam_attempt_map = {str(row["id"]): row for row in final_attempts}
        final_quiz_ids = list({
            str(row["quiz_id"]) for row in final_attempts if row.get("quiz_id")
        })
        if final_quiz_ids:
            final_quizzes = (
                supabase.table("quizzes")
                .select("id,course_id,module_id,lesson_id,is_published")
                .in_("id", final_quiz_ids)
                .is_("module_id", "null")
                .is_("lesson_id", "null")
                .eq("is_published", True)
                .execute()
            ).data or []
            final_exam_quiz_map = {str(row["id"]): row for row in final_quizzes}
            final_course_ids = list({
                str(row["course_id"]) for row in final_quizzes if row.get("course_id")
            })
            if final_course_ids:
                skill_mappings = (
                    supabase.table("course_skill_mappings")
                    .select("course_id,skill_id,minimum_score")
                    .in_("course_id", final_course_ids)
                    .execute()
                ).data or []
                final_exam_skill_thresholds = {
                    (str(row["course_id"]), str(row["skill_id"])): float(row.get("minimum_score") or 80)
                    for row in skill_mappings
                    if row.get("course_id") and row.get("skill_id")
                }
    mastery_scores = {}
    for row in evidence_rows:
        if row.get("evidence_type") != "course_final_exam" or not row.get("source_id"):
            continue
        source_id = str(row["source_id"])
        skill_id = str(row.get("skill_id") or "")
        attempt = final_exam_attempt_map.get(source_id)
        quiz = final_exam_quiz_map.get(str(attempt.get("quiz_id"))) if attempt else None
        if not attempt or not quiz or not skill_id:
            continue
        course_id = str(quiz.get("course_id") or "")
        threshold = final_exam_skill_thresholds.get((course_id, skill_id))
        score = row.get("score")
        if threshold is None or score is None or float(score) < threshold:
            continue
        verified_final_exam_pairs.add((source_id, skill_id))
        mastery_scores.setdefault(skill_id, []).append(float(score))
    enriched_skill_rows = _verified_course_skill_rows(definitions, mastery_scores)
    course_ids = list({
        str(row["course_id"])
        for row in certificate_rows
        if row.get("course_id")
    })
    course_map = {}
    if course_ids:
        course_rows = (
            supabase.table("learnora_courses")
            .select("id,title")
            .in_("id", course_ids)
            .execute()
        ).data or []
        course_map = {str(row["id"]): row for row in course_rows}

    enriched_evidence = [
        {
            **row,
            "skill": skill_map.get(str(row.get("skill_id"))),
            "skill_name": (skill_map.get(str(row.get("skill_id"))) or {}).get("name"),
            "verification_state": (
                "verified"
                if row.get("evidence_type") == "project"
                and str(row.get("source_id") or "") in verified_project_map
                and (str(row.get("source_id") or ""), str(row.get("skill_id") or "")) in verified_project_skill_pairs
                else "verified"
                if row.get("evidence_type") == "course_final_exam"
                and (str(row.get("source_id") or ""), str(row.get("skill_id") or "")) in verified_final_exam_pairs
                else "not_verified"
            ),
        }
        for row in evidence_rows
    ]
    enriched_certificates = [
        {
            **row,
            "course_title": (course_map.get(str(row.get("course_id"))) or {}).get("title"),
        }
        for row in certificate_rows
    ]

    return {
        "success": True,
        "skills": enriched_skill_rows,
        "evidence": enriched_evidence,
        "badges": [
            {
                **row,
                "name": (badge_map.get(str(row.get("badge_id") or "")) or {}).get("name"),
                "description": (badge_map.get(str(row.get("badge_id") or "")) or {}).get("description"),
                "criteria": (badge_map.get(str(row.get("badge_id") or "")) or {}).get("criteria"),
            }
            for row in badge_rows
        ],
        "certificates": enriched_certificates,
    }


@router.post("/me", status_code=201)
def add_evidence(
    body: EvidenceIn,
    user: CurrentUser = Depends(get_current_user),
):
    evidence_type = body.evidence_type.strip().lower()

    if evidence_type not in ALLOWED_EVIDENCE_TYPES:
        raise HTTPException(
            400,
            "Only personal notes may be added manually. Verified project and assessment evidence is created by Learnora after review.",
        )
    if body.score is not None or body.source_id is not None:
        raise HTTPException(422, "Manual evidence cannot claim a score or attach an unverified source.")

    skill = (
        supabase
        .table("skills")
        .select("id,name")
        .eq("id", str(body.skill_id))
        .limit(1)
        .execute()
    )
    if not skill.data:
        raise HTTPException(
            404,
            "Skill not found.",
        )

    payload = {
        "user_id": user.id,
        "skill_id": str(body.skill_id),
        "evidence_type": evidence_type,
        "source_id": (
            str(body.source_id)
            if body.source_id
            else None
        ),
        "score": body.score,
        "notes": body.notes.strip() if body.notes else None,
    }

    result = (
        supabase
        .table("skill_evidence")
        .insert(payload)
        .execute()
    )

    if not result.data:
        raise HTTPException(
            500,
            "Unable to save skill evidence.",
        )

    return {
        "success": True,
        "evidence": result.data[0],
    }


@router.get("/projects")
def available_projects(user: CurrentUser = Depends(get_current_user)):
    """Published practice projects available to the authenticated learner."""
    rows = (
        supabase.table("projects")
        .select("id,course_id,title,description,instructions,skills,created_at")
        .eq("is_published", True)
        .order("created_at", desc=True)
        .execute()
    ).data or []
    course_ids = list({str(row["course_id"]) for row in rows if row.get("course_id")})
    course_map = {}
    if course_ids:
        course_rows = (
            supabase.table("learnora_courses")
            .select("id,title,status,ownership,organisation_id")
            .in_("id", course_ids)
            .eq("status", "published")
            .execute()
        ).data or []
        course_map = {str(row["id"]): row for row in course_rows}
    skill_ids = list({str(value) for row in rows for value in (row.get("skills") or [])})
    skill_map = {}
    if skill_ids:
        skill_rows = supabase.table("skills").select("id,name,category").in_("id", skill_ids).execute().data or []
        skill_map = {str(row["id"]): row for row in skill_rows}
    available = []
    for row in rows:
        course_id = str(row.get("course_id") or "")
        if not _practice_project_is_visible(row, course_map, user.id):
            continue
        available.append({
            **row,
            "course": course_map.get(course_id) if course_id else None,
            "skill_records": [skill_map[str(value)] for value in (row.get("skills") or []) if str(value) in skill_map],
        })
    project_ids = [str(row["id"]) for row in available]
    latest_submissions = {}
    if project_ids:
        submission_rows = (
            supabase.table("project_submissions")
            .select("id,project_id,status,score,feedback,submitted_at,reviewed_at")
            .eq("user_id", str(user.id))
            .in_("project_id", project_ids)
            .order("submitted_at", desc=True)
            .execute()
        ).data or []
        for submission in submission_rows:
            latest_submissions.setdefault(str(submission["project_id"]), submission)
    return {
        "success": True,
        "projects": [
            {**project, "latest_submission": latest_submissions.get(str(project["id"]))}
            for project in available
        ],
    }


@router.get("/projects/me")
def my_project_submissions(
    user: CurrentUser = Depends(get_current_user),
):
    """Return only the authenticated learner's own project submissions."""
    submissions = (
        supabase
        .table("project_submissions")
        .select(
            "id,project_id,title,description,repository_url,live_url,"
            "submission_url,attachments,status,feedback,score,submitted_at,reviewed_at"
        )
        .eq("user_id", user.id)
        .order("submitted_at", desc=True)
        .execute()
    ).data or []

    project_ids = list({
        str(row["project_id"])
        for row in submissions
        if row.get("project_id")
    })
    project_map = {}
    if project_ids:
        projects = (
            supabase
            .table("projects")
            .select("id,title,description,skills,course_id")
            .in_("id", project_ids)
            .execute()
        ).data or []
        project_map = {
            str(row["id"]): row
            for row in projects
        }

    # Past work remains visible only while the learner retains access to
    # the course the challenge belongs to.
    visible_submissions = [
        row for row in submissions
        if (
            project_map.get(str(row.get("project_id")))
            and project_map[str(row.get("project_id"))].get("course_id")
            and _enrolled(user.id, str(project_map[str(row.get("project_id"))]["course_id"]))
        )
    ]

    return {
        "success": True,
        "submissions": [
            {
                **row,
                "project": project_map.get(str(row.get("project_id"))),
                "review_state": (
                    "approved" if row.get("status") == "approved"
                    else "returned" if row.get("status") == "returned"
                    else "reviewed" if row.get("status") == "reviewed"
                    else "awaiting_review"
                ),
            }
            for row in visible_submissions
        ],
    }


@router.post("/projects/{project_id}/uploads", status_code=201)
async def upload_project_file(project_id: str, file: UploadFile = File(...), user: CurrentUser = Depends(get_current_user)):
    """Upload a private project attachment for an enrolled learner."""
    project = (supabase.table("projects").select("id,course_id,is_published").eq("id", project_id).limit(1).execute()).data or []
    if not project or not project[0].get("is_published"):
        raise HTTPException(404, "Practice challenge not found.")
    course_id = str(project[0].get("course_id") or "")
    if not course_id or not _enrolled(user.id, course_id):
        raise HTTPException(403, "You must be enrolled in this course to upload a submission file.")
    filename = (file.filename or "attachment").replace("\\", "/").split("/")[-1].strip()
    if not filename or len(filename) > 180:
        raise HTTPException(422, "Choose a file with a valid filename (maximum 180 characters).")
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    allowed = {"pdf","doc","docx","xls","xlsx","csv","ods","ppt","pptx","py","ipynb","txt","json","zip","png","jpg","jpeg","webp","gif","md","sql","html","css","js"}
    if extension not in allowed:
        raise HTTPException(415, "This file type is not supported. Upload a spreadsheet, Python file, notebook, document, image, PDF, ZIP, or code file.")
    content = await file.read(50 * 1024 * 1024 + 1)
    if not content:
        raise HTTPException(422, "The selected file is empty.")
    if len(content) > 50 * 1024 * 1024:
        raise HTTPException(413, "Each attachment must be 50 MB or smaller.")
    content_type = file.content_type or "application/octet-stream"
    safe_name = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in filename)
    storage_path = f"practice-submissions/{user.id}/{project_id}/{uuid4().hex}-{safe_name}"
    try:
        supabase.storage.from_("learnora-resources").upload(storage_path, content, {"content-type": content_type, "upsert": "false"})
    except Exception:
        raise HTTPException(500, "The file could not be uploaded. Please try again.") from None
    return {"success": True, "attachment": {"path": storage_path, "name": filename, "size": len(content), "content_type": content_type}}


@router.get("/submissions/{submission_id}/attachments/{attachment_name}")
def get_project_attachment(submission_id: str, attachment_name: str, user: CurrentUser = Depends(get_current_user)):
    """Create a short-lived download URL for a learner's own submission attachment."""
    rows = (supabase.table("project_submissions").select("id,user_id,attachments").eq("id", submission_id).eq("user_id", user.id).limit(1).execute()).data or []
    if not rows:
        raise HTTPException(404, "Submission attachment not found.")
    match = next((item for item in (rows[0].get("attachments") or []) if item.get("name") == attachment_name), None)
    if not match:
        raise HTTPException(404, "Submission attachment not found.")
    try:
        signed = supabase.storage.from_("learnora-resources").create_signed_url(match["path"], 300)
        return {"success": True, "url": signed.get("signedURL") or signed.get("signedUrl")}
    except Exception:
        raise HTTPException(500, "The attachment download link could not be created.") from None


@router.post(
    "/projects/{project_id}/submissions",
    status_code=201,
)
def submit_project(
    project_id: str,
    body: ProjectSubmissionIn,
    user: CurrentUser = Depends(get_current_user),
):
    project = (
        supabase
        .table("projects")
        .select(
            "id,course_id,title,is_published"
        )
        .eq("id", project_id)
        .limit(1)
        .execute()
    )

    if not project.data:
        raise HTTPException(
            404,
            "Project not found.",
        )

    project_row = project.data[0]

    if not project_row.get("is_published"):
        raise HTTPException(
            409,
            "This project is not published.",
        )

    course_id = project_row.get("course_id")
    if not course_id:
        raise HTTPException(409, "This practice challenge is not attached to an enrolled course.")

    if course_id:
        course_rows = (
            supabase.table("learnora_courses")
            .select("id,status,ownership,organisation_id")
            .eq("id", str(course_id))
            .limit(1)
            .execute()
        ).data or []
        if not course_rows or course_rows[0].get("status") != "published":
            raise HTTPException(409, "This project is not attached to a published course.")
        if not _enrolled(user.id, str(course_id)):
            raise HTTPException(
                403,
                "You must have an active assignment or enrolment for this course before submitting this project.",
            )


    if len(body.attachments) > 10:
        raise HTTPException(422, "You can attach up to 10 files.")
    expected_prefix = f"practice-submissions/{user.id}/{project_id}/"
    for attachment in body.attachments:
        if not str(attachment.get("path") or "").startswith(expected_prefix) or not attachment.get("name") or not attachment.get("size"):
            raise HTTPException(422, "One or more attached files are invalid.")

    for field_name in ("repository_url", "live_url", "submission_url"):
        value = getattr(body, field_name)
        if value:
            parsed = urlparse(value.strip())
            if parsed.scheme not in {"http", "https"} or not parsed.netloc:
                raise HTTPException(422, f"{field_name.replace('_', ' ').title()} must be a valid HTTP or HTTPS URL.")

    existing = (
        supabase
        .table("project_submissions")
        .select("id,status")
        .eq("project_id", project_id)
        .eq("user_id", user.id)
        .in_("status", ["submitted", "reviewed", "approved"])
        .limit(1)
        .execute()
    )

    if existing.data:
        raise HTTPException(
            409,
            "You already have an active submission for this project.",
        )

    now = datetime.now(timezone.utc).isoformat()

    try:
        result = (
            supabase
            .table("project_submissions")
            .insert({
                "project_id": project_id,
                "user_id": user.id,
                **body.model_dump(),
                "status": "submitted",
                "submitted_at": now,
            })
            .execute()
        )
    except Exception as exc:
        if "23505" in str(exc) or "project_submissions_one_active_per_learner_idx" in str(exc):
            raise HTTPException(409, "You already have an active submission for this project.") from None
        pass
        raise HTTPException(500, "Unable to save project submission.") from None

    if not result.data:
        raise HTTPException(500, "Unable to save project submission.")

    return {
        "success": True,
        "submission": result.data[0],
    }
