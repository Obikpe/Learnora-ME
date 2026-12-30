"""Learner-facing course capstone brief and submission API.

This router deliberately accepts references and text only at this stage. Binary
uploads must pass through the dedicated quarantine/scanning workflow before
they can be attached to an immutable capstone submission.
"""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from urllib.parse import urlsplit

from .auth import CurrentUser, get_current_user, supabase
from .progress import _enrolment
from services.capstone_submission_validation import validate_commit_sha, validate_public_https_url

router = APIRouter(prefix="/api/capstones", tags=["Course Capstones"])


class CapstoneSubmissionIn(BaseModel):
    idempotency_key: UUID
    text_response: str | None = Field(default=None, max_length=20000)
    repository_url: str | None = Field(default=None, max_length=1000)
    live_url: str | None = Field(default=None, max_length=1000)
    source_commit_sha: str | None = Field(default=None, max_length=64)

    @field_validator("repository_url")
    @classmethod
    def validate_github_repository_url(cls, value: str | None) -> str | None:
        value = validate_public_https_url(value)
        if value is None:
            return None
        parsed = urlsplit(value)
        if parsed.hostname not in {"github.com", "www.github.com"}:
            raise ValueError("Use a GitHub repository URL.")
        segments = [part for part in parsed.path.strip("/").split("/") if part]
        if len(segments) < 2:
            raise ValueError("Enter a repository URL containing its owner and repository name.")
        return value

    @field_validator("live_url")
    @classmethod
    def validate_live_https_url(cls, value: str | None) -> str | None:
        return validate_public_https_url(value)

    @field_validator("source_commit_sha")
    @classmethod
    def validate_source_commit_sha(cls, value: str | None) -> str | None:
        return validate_commit_sha(value)


def _course_and_capstone(course_id: str, user_id: str) -> tuple[dict, dict, dict]:
    try:
        course_uuid = str(UUID(course_id))
    except ValueError:
        raise HTTPException(404, "Course not found.") from None

    courses = (
        supabase.table("learnora_courses")
        .select("id,title,status,capstone_required")
        .eq("id", course_uuid)
        .eq("status", "published")
        .limit(1)
        .execute()
    ).data or []
    if not courses:
        raise HTTPException(404, "Course not found.")
    course = courses[0]
    if not course.get("capstone_required"):
        raise HTTPException(404, "This course does not have a required capstone.")

    enrolment = _enrolment(user_id, course_uuid)
    if not enrolment:
        raise HTTPException(403, "You are not enrolled in this course.")

    capstones = (
        supabase.table("course_capstones")
        .select("id,course_id")
        .eq("course_id", course_uuid)
        .limit(1)
        .execute()
    ).data or []
    if not capstones:
        raise HTTPException(409, "The capstone for this course is not available yet.")
    capstone = capstones[0]

    versions = (
        supabase.table("course_capstone_versions")
        .select("id,version,title,brief_markdown,project_type,submission_requirements,passing_score,published_at")
        .eq("capstone_id", str(capstone["id"]))
        .eq("is_published", True)
        .limit(1)
        .execute()
    ).data or []
    if not versions:
        raise HTTPException(409, "The capstone brief is not published yet.")
    return course, capstone, versions[0]


@router.get("/courses/{course_id}")
def get_course_capstone(
    course_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    if not user.id:
        raise HTTPException(401, "Authentication is required.")
    course, capstone, version = _course_and_capstone(course_id, str(user.id))

    resources = (
        supabase.table("course_capstone_resources")
        .select("id,title,description,resource_type,file_name,content_type,byte_size,sha256,storage_bucket,storage_path")
        .eq("capstone_version_id", str(version["id"]))
        .order("created_at")
        .execute()
    ).data or []
    learner_resources = []
    for resource in resources:
        item = {key: value for key, value in resource.items() if key not in {"storage_bucket", "storage_path"}}
        try:
            signed = supabase.storage.from_(resource["storage_bucket"]).create_signed_url(
                resource["storage_path"], 900
            )
            signed_data = signed.get("data") if isinstance(signed, dict) else getattr(signed, "data", None)
            item["download_url"] = (
                signed_data.get("signedUrl") or signed_data.get("signedURL")
                if isinstance(signed_data, dict)
                else None
            )
        except Exception:
            item["download_url"] = None
        learner_resources.append(item)

    rubric = (
        supabase.table("course_capstone_rubric_criteria")
        .select("criterion_key,title,description,weight,scoring_guide,evidence_requirements,order_index")
        .eq("capstone_version_id", str(version["id"]))
        .order("order_index")
        .execute()
    ).data or []

    submissions = (
        supabase.table("course_capstone_submissions")
        .select("id,submission_number,status,text_response,repository_url,live_url,source_commit_sha,submitted_at")
        .eq("capstone_id", str(capstone["id"]))
        .eq("capstone_version_id", str(version["id"]))
        .eq("user_id", str(user.id))
        .order("submission_number", desc=True)
        .limit(1)
        .execute()
    ).data or []
    latest = submissions[0] if submissions else None
    evaluation = None
    if latest:
        evaluations = (
            supabase.table("course_capstone_evaluations")
            .select("score,passed,confidence,feedback,criterion_results,limitations,status,finalized_at")
            .eq("submission_id", str(latest["id"]))
            .eq("status", "final")
            .order("finalized_at", desc=True)
            .limit(1)
            .execute()
        ).data or []
        evaluation = evaluations[0] if evaluations else None

    return {
        "success": True,
        "course": {"id": course["id"], "title": course["title"]},
        "capstone": {
            "id": capstone["id"],
            "version_id": version["id"],
            "version": version["version"],
            "title": version["title"],
            "brief_markdown": version["brief_markdown"],
            "project_type": version["project_type"],
            "submission_requirements": version["submission_requirements"],
            "passing_score": version["passing_score"],
            "resources": learner_resources,
            "rubric": rubric,
        },
        "latest_submission": latest,
        "final_evaluation": evaluation,
    }


@router.post("/courses/{course_id}/submissions", status_code=201)
def submit_course_capstone(
    course_id: str,
    body: CapstoneSubmissionIn,
    user: CurrentUser = Depends(get_current_user),
):
    if not user.id:
        raise HTTPException(401, "Authentication is required.")
    _course, capstone, version = _course_and_capstone(course_id, str(user.id))

    payload = body.model_dump(exclude_none=True)
    idempotency_key = str(payload.pop("idempotency_key"))
    prior_request = (
        supabase.table("course_capstone_submissions")
        .select("id,submission_number,status,submitted_at,text_response,repository_url,live_url,source_commit_sha")
        .eq("capstone_id", str(capstone["id"]))
        .eq("capstone_version_id", str(version["id"]))
        .eq("user_id", str(user.id))
        .eq("idempotency_key", idempotency_key)
        .limit(1)
        .execute()
    ).data or []
    if prior_request:
        prior = prior_request[0]
        expected = {
            "text_response": payload.get("text_response"),
            "repository_url": payload.get("repository_url"),
            "live_url": payload.get("live_url"),
            "source_commit_sha": payload.get("source_commit_sha"),
        }
        actual = {key: prior.get(key) for key in expected}
        if actual != expected:
            raise HTTPException(409, "This submission key was already used for different content.")
        return {
            "success": True,
            "message": "Your capstone submission has already been received.",
            "submission": {
                "id": prior["id"],
                "submission_number": prior["submission_number"],
                "status": prior["status"],
                "submitted_at": prior["submitted_at"],
            },
            "note": "Receipt confirms submission only. It does not mean the capstone has passed.",
        }
    if not any(str(value).strip() for value in payload.values()):
        raise HTTPException(422, "Add a written response or a project link before submitting.")

    requirements = version.get("submission_requirements") or {}
    required_fields = requirements.get("required_fields", []) if isinstance(requirements, dict) else []
    allowed_required_fields = {"text_response", "repository_url", "live_url"}
    if not isinstance(required_fields, list) or any(field not in allowed_required_fields for field in required_fields):
        raise HTTPException(409, "The capstone submission requirements are not configured correctly.")
    missing_fields = [field for field in required_fields if not str(payload.get(field) or "").strip()]
    if missing_fields:
        raise HTTPException(422, "Complete the required submission fields: " + ", ".join(missing_fields) + ".")
    if payload.get("repository_url") and not payload.get("source_commit_sha"):
        raise HTTPException(422, "Include the full commit SHA for the submitted repository version.")
    if payload.get("source_commit_sha") and not payload.get("repository_url"):
        raise HTTPException(422, "A commit SHA must be submitted with its repository URL.")

    existing = (
        supabase.table("course_capstone_submissions")
        .select("submission_number,status")
        .eq("capstone_id", str(capstone["id"]))
        .eq("user_id", str(user.id))
        .order("submission_number", desc=True)
        .limit(1)
        .execute()
    ).data or []
    previous_number = int(existing[0]["submission_number"]) if existing else 0
    if existing and existing[0].get("status") in {"submitted", "queued", "processing", "needs_review"}:
        raise HTTPException(409, "Your latest submission is still being assessed. Wait for its result before submitting again.")

    enrolment = _enrolment(str(user.id), str(course_id))
    if not enrolment:
        raise HTTPException(403, "Your course enrolment could not be verified.")

    try:
        saved = (
            supabase.table("course_capstone_submissions")
            .insert({
                "capstone_id": str(capstone["id"]),
                "capstone_version_id": str(version["id"]),
                "user_id": str(user.id),
                "enrolment_id": str(enrolment["id"]),
                "submission_number": previous_number + 1,
                "idempotency_key": idempotency_key,
                "status": "submitted",
                "processing_started_at": None,
                "text_response": payload.get("text_response"),
                "repository_url": payload.get("repository_url"),
                "live_url": payload.get("live_url"),
                "source_commit_sha": payload.get("source_commit_sha"),
                "submission_payload": {},
            })
            .execute()
        ).data or []
    except Exception:
        # Includes the unique submission-number race. Never blindly replay a
        # write whose commit status may be unknown.
        raise HTTPException(409, "The submission could not be safely recorded. Refresh your capstone and try again.") from None
    if not saved:
        raise HTTPException(500, "Your submission could not be confirmed as saved.")

    row = saved[0]
    return {
        "success": True,
        "message": "Your capstone submission has been received.",
        "submission": {
            "id": row["id"],
            "submission_number": row["submission_number"],
            "status": row["status"],
            "submitted_at": row["submitted_at"],
        },
        "note": "Receipt confirms submission only. It does not mean the capstone has passed.",
    }
