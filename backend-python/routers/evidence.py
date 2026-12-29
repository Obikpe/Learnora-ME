"""Learning evidence, skills and project submissions API."""

from datetime import datetime, timedelta, timezone
import os
import secrets
from uuid import UUID, uuid4
from urllib.parse import urlparse

import httpx

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from .auth import CurrentUser, get_current_user, supabase
from .progress import _enrolment
from services.file_security import ScannerUnavailable, UnsafeUpload, canonical_mime, check_scanner_health, scan_for_malware, sha256_hex, validate_upload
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


class ProjectUploadIntentIn(BaseModel):
    filename: str = Field(..., min_length=1, max_length=180)
    size: int = Field(..., gt=0, le=50 * 1024 * 1024)
    content_type: str | None = Field(default=None, max_length=150)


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


@router.get("/storage-upload-self-test")
def practice_upload_storage_self_test(authorization: str | None = Header(default=None)):
    """Exercise signed quarantine upload, scanning and clean-file promotion without retaining files."""
    expected = os.getenv("FILE_SCANNER_TOKEN", "").strip()
    supplied = (authorization or "").removeprefix("Bearer ").strip()
    if not expected or not supplied or not secrets.compare_digest(supplied, expected):
        raise HTTPException(401, "Unauthorised")

    storage = supabase.storage.from_("learnora-resources")
    test_id = uuid4().hex
    quarantine_path = f"practice-quarantine/security-self-test/{test_id}.txt"
    clean_path = f"practice-submissions/security-self-test/{test_id}.txt"
    payload = b"Learnora Practice Lab file security self-test.\\n"
    try:
        signed = storage.create_signed_upload_url(quarantine_path)
        signed_url = signed.get("signed_url") or signed.get("signedUrl")
        if not signed_url:
            raise RuntimeError("Storage did not return a signed upload URL.")
        uploaded = httpx.put(
            signed_url,
            content=payload,
            headers={"Content-Type": "text/plain"},
            timeout=httpx.Timeout(30.0, connect=8.0),
        )
        if uploaded.status_code < 200 or uploaded.status_code >= 300:
            raise RuntimeError("Storage rejected the signed upload.")
        downloaded = storage.download(quarantine_path)
        if downloaded != payload:
            raise RuntimeError("The downloaded file did not match the uploaded bytes.")
        validate_upload("security-self-test.txt", downloaded)
        scan_for_malware(downloaded)
        storage.upload(clean_path, downloaded, {"content-type": "text/plain", "upsert": "false"})
        promoted = storage.download(clean_path)
        if promoted != payload:
            raise RuntimeError("The promoted clean file did not match the uploaded bytes.")
        return {
            "success": True,
            "quarantine_upload": "passed",
            "private_download": "passed",
            "clean_scan": "passed",
            "clean_release": "passed",
        }
    except UnsafeUpload:
        raise HTTPException(503, "The scanner rejected the harmless storage self-test.") from None
    except ScannerUnavailable:
        raise HTTPException(503, "The malware scanner is not ready for uploads.") from None
    except Exception:
        raise HTTPException(503, "The private storage upload self-test failed.") from None
    finally:
        try:
            storage.remove([quarantine_path, clean_path])
        except Exception:
            pass


@router.get("/scanner-health")
def practice_upload_scanner_health(authorization: str | None = Header(default=None)):
    """Authenticated operational probe including a harmless EICAR detection test."""
    expected = os.getenv("FILE_SCANNER_TOKEN", "").strip()
    supplied = (authorization or "").removeprefix("Bearer ").strip()
    if not expected or not supplied or not secrets.compare_digest(supplied, expected):
        raise HTTPException(401, "Unauthorised")
    try:
        check_scanner_health()
    except ScannerUnavailable:
        raise HTTPException(503, "The file security scanner failed its readiness or signature self-test.") from None
    return {"success": True, "scanner": "ready", "engine": "ClamAV", "signature_self_test": "passed"}


@router.get("/cleanup-expired-uploads")
def cleanup_expired_practice_uploads(authorization: str | None = Header(default=None)):
    """Vercel Cron cleanup for abandoned and rejected private quarantine objects."""
    expected = (os.getenv("PRACTICE_UPLOAD_WORKER_TOKEN") or os.getenv("CRON_SECRET", "")).strip()
    supplied = (authorization or "").removeprefix("Bearer ").strip()
    if not expected or not supplied or not secrets.compare_digest(supplied, expected):
        raise HTTPException(401, "Unauthorised")
    now = datetime.now(timezone.utc).isoformat()
    rows = (
        supabase.table("practice_submission_uploads")
        .select("id,storage_path")
        .is_("submission_id", "null")
        .lt("expires_at", now)
        .limit(100)
        .execute()
    ).data or []
    if not rows:
        return {"success": True, "deleted": 0}
    paths = [row["storage_path"] for row in rows if row.get("storage_path")]
    ids = [row["id"] for row in rows]
    try:
        if paths:
            supabase.storage.from_("learnora-resources").remove(paths)
        supabase.table("practice_submission_uploads").delete().in_("id", ids).is_("submission_id", "null").execute()
    except Exception:
        raise HTTPException(503, "Expired uploads could not be cleaned up. The task can be retried.") from None
    return {"success": True, "deleted": len(ids)}


@router.post("/projects/{project_id}/uploads", status_code=201)
def create_project_upload_intent(
    project_id: str,
    body: ProjectUploadIntentIn,
    user: CurrentUser = Depends(get_current_user),
):
    """Authorise one direct-to-Storage upload into private quarantine."""
    project = (supabase.table("projects").select("id,course_id,is_published").eq("id", project_id).limit(1).execute()).data or []
    if not project or not project[0].get("is_published"):
        raise HTTPException(404, "Practice challenge not found.")
    course_id = str(project[0].get("course_id") or "")
    if not course_id or not _enrolled(user.id, course_id):
        raise HTTPException(403, "You must be enrolled in this course to upload a submission file.")

    filename = body.filename.replace("\\", "/").split("/")[-1].strip()
    if not filename or "\x00" in filename:
        raise HTTPException(422, "Choose a valid filename.")
    try:
        content_type = canonical_mime(filename)
    except UnsafeUpload as exc:
        raise HTTPException(415, str(exc)) from None

    since = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    recent = (
        supabase.table("practice_submission_uploads")
        .select("id,byte_size")
        .eq("user_id", user.id)
        .gte("created_at", since)
        .execute()
    ).data or []
    if len(recent) >= 20 or sum(int(row.get("byte_size") or 0) for row in recent) + body.size > 200 * 1024 * 1024:
        raise HTTPException(429, "Your upload limit for the last 24 hours has been reached. Try again later.")

    safe_name = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in filename)
    upload_id = uuid4()
    quarantine_path = f"practice-quarantine/{user.id}/{project_id}/{upload_id.hex}-{safe_name}"
    now = datetime.now(timezone.utc)
    expires_at = (now + timedelta(hours=2)).isoformat()
    storage = supabase.storage.from_("learnora-resources")
    try:
        signed = storage.create_signed_upload_url(quarantine_path)
        signed_url = signed.get("signed_url") or signed.get("signedUrl")
        token = signed.get("token")
        if not signed_url or not token:
            raise RuntimeError("Storage did not return a complete signed upload URL.")
        created = supabase.table("practice_submission_uploads").insert({
            "id": str(upload_id),
            "storage_path": quarantine_path,
            "user_id": str(user.id),
            "project_id": project_id,
            "file_name": filename,
            "byte_size": body.size,
            "content_type": content_type,
            "sha256": None,
            "scan_status": "pending",
            "expires_at": expires_at,
        }).execute().data or []
        if not created:
            raise RuntimeError("Upload intent registry insert returned no row.")
    except Exception:
        raise HTTPException(503, "A secure upload could not be prepared. Please try again.") from None

    return {
        "success": True,
        "upload": {
            "id": str(upload_id),
            "path": quarantine_path,
            "signed_url": signed_url,
            "token": token,
            "content_type": content_type,
            "expires_at": expires_at,
        },
    }



def _notify_rejected_upload(record: dict) -> bool:
    """Deliver an idempotent in-app rejection notice with a human-readable reason."""
    upload_id = str(record["id"])
    reason = str(record.get("rejection_reason") or "The file did not pass Learnora's security checks.")
    existing = (
        supabase.table("learnora_notifications")
        .select("id")
        .eq("user_id", str(record["user_id"]))
        .contains("data", {"upload_id": upload_id, "event": "practice_upload_rejected"})
        .limit(1)
        .execute()
    ).data or []
    if existing:
        return True
    supabase.table("learnora_notifications").insert({
        "user_id": str(record["user_id"]),
        "notification_type": "practice_upload_rejected",
        "title": f"File rejected: {record.get('file_name') or 'Practice Lab attachment'}",
        "body": f"We couldn't accept this file. Reason: {reason} You can choose another file and upload it again.",
        "action_url": f"/dashboard/practice/{record['project_id']}",
        "data": {"event": "practice_upload_rejected", "upload_id": upload_id,
                 "project_id": str(record["project_id"]), "file_name": record.get("file_name"),
                 "rejection_reason": reason},
        "created_at": datetime.now(timezone.utc).isoformat(),
    }).execute()
    return True


def _reject_practice_upload(record: dict, status: str, reason: str) -> dict:
    storage = supabase.storage.from_("learnora-resources")
    try:
        storage.remove([record["storage_path"]])
    except Exception:
        # The quarantine object remains private and is eligible for expiry cleanup.
        pass
    updated = supabase.table("practice_submission_uploads").update({
        "scan_status": status,
        "rejection_reason": reason[:1000],
        "scanned_at": datetime.now(timezone.utc).isoformat(),
    }).eq("id", str(record["id"])).eq("scan_status", "scanning").execute().data or []
    if updated:
        record.update(updated[0])
    try:
        _notify_rejected_upload(record)
        supabase.table("practice_submission_uploads").update({
            "notification_sent_at": datetime.now(timezone.utc).isoformat()
        }).eq("id", str(record["id"])).is_("notification_sent_at", "null").execute()
    except Exception:
        # The cron worker retries terminal notifications until delivery succeeds.
        pass
    return {"id": str(record["id"]), "status": status, "reason": reason}


def _process_queued_practice_upload(record: dict) -> dict:
    """Scan one claimed upload. Never expose bytes until structural and AV checks pass."""
    storage = supabase.storage.from_("learnora-resources")
    try:
        content = storage.download(record["storage_path"])
    except Exception:
        return _reject_practice_upload(
            record, "rejected",
            "Learnora could not retrieve the uploaded file from secure storage. Please upload it again.",
        )
    if not content or len(content) != int(record["byte_size"]):
        return _reject_practice_upload(
            record, "rejected",
            "The uploaded file is incomplete or its size does not match the original file. Please upload it again.",
        )
    try:
        detected_type = validate_upload(record["file_name"], content)
        if detected_type != record["content_type"]:
            raise UnsafeUpload("The file content does not match its declared file type.")
    except UnsafeUpload as exc:
        return _reject_practice_upload(record, "rejected", str(exc))
    try:
        scan_for_malware(content)
    except UnsafeUpload:
        return _reject_practice_upload(
            record, "infected",
            "The security scanner detected potentially harmful content. Learnora has blocked and removed this file.",
        )
    except ScannerUnavailable:
        attempts = int(record.get("scan_attempts") or 1)
        if attempts >= 10:
            return _reject_practice_upload(
                record, "rejected",
                "Learnora could not complete the security scan after several attempts. No file was approved. Please upload it again later.",
            )
        supabase.table("practice_submission_uploads").update({
            "scan_status": "queued",
            "scan_started_at": None,
            "rejection_reason": None,
            "expires_at": (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat(),
        }).eq("id", str(record["id"])).eq("scan_status", "scanning").execute()
        return {"id": str(record["id"]), "status": "queued", "retry": True}

    digest = sha256_hex(content)
    safe_name = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in record["file_name"])
    clean_path = f"practice-submissions/{record['user_id']}/{record['project_id']}/{uuid4().hex}-{safe_name}"
    try:
        storage.upload(clean_path, content, {"content-type": detected_type, "upsert": "false"})
        updated = supabase.table("practice_submission_uploads").update({
            "storage_path": clean_path,
            "sha256": digest,
            "scan_status": "clean",
            "rejection_reason": None,
            "scanned_at": datetime.now(timezone.utc).isoformat(),
            "expires_at": (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat(),
        }).eq("id", str(record["id"])).eq("scan_status", "scanning").execute().data or []
        if not updated:
            raise RuntimeError("Verified upload registry update returned no row.")
    except Exception:
        try:
            storage.remove([clean_path])
        except Exception:
            pass
        supabase.table("practice_submission_uploads").update({
            "scan_status": "queued", "scan_started_at": None
        }).eq("id", str(record["id"])).eq("scan_status", "scanning").execute()
        return {"id": str(record["id"]), "status": "queued", "retry": True}

    try:
        storage.remove([record["storage_path"]])
    except Exception:
        pass
    return {"id": str(record["id"]), "status": "clean"}


@router.post("/projects/{project_id}/uploads/{upload_id}/complete", status_code=202)
def complete_project_upload(
    project_id: str,
    upload_id: UUID,
    user: CurrentUser = Depends(get_current_user),
):
    """Confirm that the complete object exists, then queue scanning asynchronously."""
    rows = (
        supabase.table("practice_submission_uploads")
        .select("id,storage_path,user_id,project_id,file_name,byte_size,scan_status,submission_id")
        .eq("id", str(upload_id)).eq("user_id", str(user.id))
        .eq("project_id", project_id).limit(1).execute()
    ).data or []
    if not rows:
        raise HTTPException(404, "The upload could not be found.")
    record = rows[0]
    if record.get("scan_status") in {"queued", "scanning", "clean"}:
        return {"success": True, "status": record["scan_status"], "message": "Upload received. Security scanning continues in the background."}
    if record.get("scan_status") != "pending" or record.get("submission_id"):
        raise HTTPException(409, "This upload is no longer available.")
    try:
        content = supabase.storage.from_("learnora-resources").download(record["storage_path"])
    except Exception:
        raise HTTPException(409, "The file has not finished uploading. Please retry the upload.") from None
    if not content or len(content) != int(record["byte_size"]):
        raise HTTPException(422, "The uploaded file is incomplete or its size does not match. Please upload it again.")
    updated = supabase.table("practice_submission_uploads").update({
        "scan_status": "queued",
        "expires_at": (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat(),
        "rejection_reason": None,
    }).eq("id", str(upload_id)).eq("scan_status", "pending").execute().data or []
    if not updated:
        raise HTTPException(409, "The upload has already moved to another processing state.")
    return {"success": True, "status": "queued", "message": "Upload successful. Security scanning will continue in the background."}


@router.get("/projects/{project_id}/uploads")
def list_my_project_uploads(
    project_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    """List the learner's unsubmitted upload states, including rejection reasons."""
    rows = (
        supabase.table("practice_submission_uploads")
        .select("id,storage_path,file_name,byte_size,content_type,sha256,scan_status,rejection_reason,created_at,scanned_at,expires_at")
        .eq("user_id", str(user.id)).eq("project_id", project_id)
        .is_("submission_id", "null")
        .gt("expires_at", datetime.now(timezone.utc).isoformat())
        .order("created_at", desc=True).limit(20).execute()
    ).data or []
    return {"success": True, "uploads": rows}



@router.delete("/projects/{project_id}/uploads/{upload_id}")
def remove_my_project_upload(
    project_id: str,
    upload_id: UUID,
    user: CurrentUser = Depends(get_current_user),
):
    """Remove an unsubmitted upload from the learner's challenge."""
    rows = (
        supabase.table("practice_submission_uploads")
        .select("id,storage_path,scan_status,submission_id")
        .eq("id", str(upload_id)).eq("user_id", str(user.id))
        .eq("project_id", project_id).is_("submission_id", "null")
        .limit(1).execute()
    ).data or []
    if not rows:
        raise HTTPException(404, "The upload could not be found.")
    record = rows[0]
    if record.get("scan_status") == "scanning":
        raise HTTPException(409, "This file is currently being scanned. Try removing it again shortly.")
    try:
        supabase.storage.from_("learnora-resources").remove([record["storage_path"]])
        supabase.table("practice_submission_uploads").delete().eq("id", str(upload_id)).eq("user_id", str(user.id)).is_("submission_id", "null").execute()
    except Exception:
        raise HTTPException(503, "The file could not be removed right now. Please try again.") from None
    return {"success": True}


@router.get("/process-upload-queue")
def process_practice_upload_queue(authorization: str | None = Header(default=None)):
    """Minute cron worker for durable, retryable Practice Lab malware scanning."""
    expected = os.getenv("CRON_SECRET", "").strip()
    supplied = (authorization or "").removeprefix("Bearer ").strip()
    if not expected or not supplied or not secrets.compare_digest(supplied, expected):
        raise HTTPException(401, "Unauthorised")
    try:
        claimed = supabase.rpc("claim_practice_uploads_for_scan", {"p_limit": 10}).execute().data or []
        processed = [_process_queued_practice_upload(row) for row in claimed]
        # Retry notifications independently of scan state; a transient inbox write
        # failure must not leave a rejected upload permanently silent.
        pending_notices = (
            supabase.table("practice_submission_uploads")
            .select("id,user_id,project_id,file_name,rejection_reason,scan_status,storage_path")
            .in_("scan_status", ["rejected", "infected"])
            .is_("notification_sent_at", "null").limit(25).execute()
        ).data or []
        notified = 0
        for row in pending_notices:
            try:
                if _notify_rejected_upload(row):
                    supabase.table("practice_submission_uploads").update({
                        "notification_sent_at": datetime.now(timezone.utc).isoformat()
                    }).eq("id", str(row["id"])).is_("notification_sent_at", "null").execute()
                    notified += 1
            except Exception:
                pass
        return {"success": True, "claimed": len(claimed), "processed": processed, "notifications_delivered": notified}
    except Exception:
        raise HTTPException(503, "The background file-scanning worker will retry. Files remain private and unapproved.") from None


@router.post("/projects/{project_id}/uploads/{upload_id}/scan", status_code=202)
def scan_project_upload(
    project_id: str,
    upload_id: UUID,
    user: CurrentUser = Depends(get_current_user),
):
    """Compatibility route: queue the file instead of holding the learner's request open."""
    rows = (
        supabase.table("practice_submission_uploads")
        .select("id,scan_status,user_id,project_id")
        .eq("id", str(upload_id)).eq("user_id", str(user.id))
        .eq("project_id", project_id).limit(1).execute()
    ).data or []
    if not rows:
        raise HTTPException(404, "The upload could not be found.")
    if rows[0]["scan_status"] == "pending":
        return complete_project_upload(project_id, upload_id, user)
    return {"success": True, "status": rows[0]["scan_status"]}


@router.get("/submissions/{submission_id}/attachments/{attachment_id}")
def get_project_attachment(submission_id: str, attachment_id: str, user: CurrentUser = Depends(get_current_user)):
    """Create a short-lived download URL only for a clean file attached to this learner's submission."""
    rows = (
        supabase.table("project_submissions")
        .select("id,user_id,attachments")
        .eq("id", submission_id)
        .eq("user_id", user.id)
        .limit(1)
        .execute()
    ).data or []
    if not rows:
        raise HTTPException(404, "Submission attachment not found.")
    match = next((item for item in (rows[0].get("attachments") or []) if str(item.get("id")) == attachment_id), None)
    if not match:
        raise HTTPException(404, "Submission attachment not found.")
    records = (
        supabase.table("practice_submission_uploads")
        .select("id,storage_path,file_name,content_type,scan_status")
        .eq("id", attachment_id)
        .eq("user_id", user.id)
        .eq("submission_id", submission_id)
        .eq("scan_status", "clean")
        .limit(1)
        .execute()
    ).data or []
    if not records:
        raise HTTPException(404, "Verified submission attachment not found.")
    try:
        signed = supabase.storage.from_("learnora-resources").create_signed_url(records[0]["storage_path"], 300, {"download": True})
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
    attachment_ids = [str(item.get("id") or "") for item in body.attachments]
    if any(not value for value in attachment_ids) or len(set(attachment_ids)) != len(attachment_ids):
        raise HTTPException(422, "One or more attached files are invalid.")
    verified_attachments = []
    if attachment_ids:
        registry_rows = (
            supabase.table("practice_submission_uploads")
            .select("id,storage_path,user_id,project_id,file_name,byte_size,content_type,sha256,scan_status,submission_id,expires_at")
            .in_("id", attachment_ids)
            .eq("user_id", user.id)
            .eq("project_id", project_id)
            .eq("scan_status", "clean")
            .is_("submission_id", "null")
            .gt("expires_at", datetime.now(timezone.utc).isoformat())
            .execute()
        ).data or []
        registry = {str(row["id"]): row for row in registry_rows}
        if len(registry) != len(attachment_ids):
            raise HTTPException(422, "An attachment is expired, already used, or has not passed security checks.")
        for item in body.attachments:
            record = registry[str(item["id"])]
            if (
                item.get("path") != record["storage_path"]
                or item.get("name") != record["file_name"]
                or int(item.get("size") or 0) != int(record["byte_size"])
                or item.get("content_type") != record["content_type"]
                or item.get("sha256") != record["sha256"]
                or not str(record["storage_path"]).startswith(f"practice-submissions/{user.id}/{project_id}/")
            ):
                raise HTTPException(422, "An attachment's verified metadata does not match the uploaded file.")
            verified_attachments.append({
                "id": record["id"],
                "path": record["storage_path"],
                "name": record["file_name"],
                "size": record["byte_size"],
                "content_type": record["content_type"],
                "sha256": record["sha256"],
                "scan_status": "clean",
            })
    if sum(int(item["size"]) for item in verified_attachments) > 100 * 1024 * 1024:
        raise HTTPException(413, "The combined attachment size must not exceed 100 MB.")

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
                **body.model_dump(exclude={"attachments"}),
                "attachments": verified_attachments,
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

    if attachment_ids:
        submission_id = str(result.data[0]["id"])
        linked = (
            supabase.table("practice_submission_uploads")
            .update({"submission_id": submission_id, "expires_at": now})
            .in_("id", attachment_ids)
            .is_("submission_id", "null")
            .execute()
        ).data or []
        if len(linked) != len(attachment_ids):
            supabase.table("project_submissions").delete().eq("id", submission_id).eq("user_id", user.id).execute()
            raise HTTPException(409, "An attachment was already used. Please upload your files again.")

    return {
        "success": True,
        "submission": result.data[0],
    }
