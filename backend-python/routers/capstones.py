"""Learner-facing course capstone brief and submission API.

This router deliberately accepts references and text only at this stage. Binary
uploads must pass through the dedicated quarantine/scanning workflow before
they can be attached to an immutable capstone submission.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import os
import secrets
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field, field_validator
from urllib.parse import urlsplit

from .auth import CurrentUser, get_current_user, supabase
from .progress import _enrolment
from services.capstone_submission_validation import validate_commit_sha, validate_public_https_url
from services.file_security import UnsafeUpload, canonical_mime

router = APIRouter(prefix="/api/capstones", tags=["Course Capstones"])


class CapstoneSubmissionIn(BaseModel):
    idempotency_key: UUID
    text_response: str | None = Field(default=None, max_length=20000)
    repository_url: str | None = Field(default=None, max_length=1000)
    live_url: str | None = Field(default=None, max_length=1000)
    source_commit_sha: str | None = Field(default=None, max_length=64)
    upload_ids: list[UUID] = Field(default_factory=list, max_length=10)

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



class CapstoneUploadIntentIn(BaseModel):
    filename: str = Field(..., min_length=1, max_length=180)
    size: int = Field(..., gt=0, le=50 * 1024 * 1024)
    content_type: str | None = Field(default=None, max_length=150)

def _capstone_upload_is_attachable(record: dict) -> bool:
    status = record.get("scan_status")
    if status == "queued":
        return record.get("inspection_version") is None and record.get("inspection_report") is None
    if status == "clean":
        return (
            record.get("inspection_version") == "learnora-capstone-inspector-v1"
            and isinstance(record.get("inspection_report"), dict)
        )
    return False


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
        .eq("inspection_version", "learnora-capstone-inspector-v1")
        .not_.is_("inspection_report", "null")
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



@router.post("/courses/{course_id}/uploads", status_code=201)
def create_capstone_upload_intent(course_id: str, body: CapstoneUploadIntentIn, user: CurrentUser = Depends(get_current_user)):
    _course, _capstone, version = _course_and_capstone(course_id, str(user.id))
    filename = body.filename.replace("\\", "/").split("/")[-1].strip()
    if not filename or "\x00" in filename:
        raise HTTPException(422, "Choose a valid filename.")
    try:
        content_type = canonical_mime(filename)
    except UnsafeUpload as exc:
        raise HTTPException(415, str(exc)) from None
    since = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    recent = (supabase.table("course_capstone_uploads").select("id,byte_size").eq("user_id", str(user.id)).eq("upload_kind", "learner_submission").gte("created_at", since).execute()).data or []
    if len(recent) >= 20 or sum(int(row.get("byte_size") or 0) for row in recent) + body.size > 200 * 1024 * 1024:
        raise HTTPException(429, "Your upload limit for the last 24 hours has been reached. Try again later.")
    safe_name = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in filename)
    upload_id = uuid4()
    quarantine_path = f"capstone-quarantine/{user.id}/{version['id']}/{upload_id.hex}-{safe_name}"
    now = datetime.now(timezone.utc)
    expires_at = (now + timedelta(hours=2)).isoformat()
    storage = supabase.storage.from_("learnora-resources")
    try:
        signed = storage.create_signed_upload_url(quarantine_path)
        signed_url = signed.get("signed_url") or signed.get("signedUrl")
        token = signed.get("token")
        if not signed_url or not token:
            raise RuntimeError("Storage did not return a complete signed upload URL.")
        created = supabase.table("course_capstone_uploads").insert({
            "id": str(upload_id), "capstone_version_id": str(version["id"]), "user_id": str(user.id),
            "storage_bucket": "learnora-resources", "storage_path": quarantine_path,
            "file_name": filename, "content_type": content_type, "byte_size": body.size,
            "scan_status": "pending", "expires_at": expires_at,
        }).execute().data or []
        if not created:
            raise RuntimeError("Upload intent registry insert returned no row.")
    except Exception:
        try:
            storage.remove([quarantine_path])
        except Exception:
            pass
        raise HTTPException(503, "A secure upload could not be prepared. Please try again.") from None
    return {"success": True, "upload": {"id": str(upload_id), "path": quarantine_path, "signed_url": signed_url, "token": token, "content_type": content_type, "expires_at": expires_at}}


@router.post("/courses/{course_id}/uploads/{upload_id}/complete", status_code=202)
def complete_capstone_upload(course_id: str, upload_id: UUID, user: CurrentUser = Depends(get_current_user)):
    _course, _capstone, version = _course_and_capstone(course_id, str(user.id))
    rows = (supabase.table("course_capstone_uploads").select("id,storage_path,user_id,capstone_version_id,file_name,byte_size,scan_status").eq("id", str(upload_id)).eq("user_id", str(user.id)).eq("capstone_version_id", str(version["id"])).limit(1).execute()).data or []
    if not rows:
        raise HTTPException(404, "The upload could not be found.")
    record = rows[0]
    if record.get("scan_status") in {"queued", "scanning", "clean"}:
        return {"success": True, "status": record["scan_status"], "message": "Upload received. Files awaiting inspection remain available for staff review."}
    if record.get("scan_status") != "pending":
        raise HTTPException(409, "This upload is no longer available.")
    updated = (supabase.table("course_capstone_uploads").update({
        "scan_status": "queued", "expires_at": (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat(),
        "rejection_reason": None,
    }).eq("id", str(upload_id)).eq("scan_status", "pending").execute()).data or []
    if not updated:
        raise HTTPException(409, "The upload has already moved to another processing state.")
    return {"success": True, "status": "queued", "message": "Upload successful. The file is awaiting staff review and has not been malware-scanned."}


@router.get("/courses/{course_id}/uploads")
def list_my_capstone_uploads(course_id: str, user: CurrentUser = Depends(get_current_user)):
    _course, _capstone, version = _course_and_capstone(course_id, str(user.id))
    rows = (supabase.table("course_capstone_uploads").select("id,file_name,content_type,byte_size,scan_status,rejection_reason,created_at,scanned_at,expires_at,inspection_version,inspection_report").eq("user_id", str(user.id)).eq("capstone_version_id", str(version["id"])).eq("upload_kind", "learner_submission").gt("expires_at", datetime.now(timezone.utc).isoformat()).order("created_at", desc=True).limit(20).execute()).data or []
    for row in rows:
        row["inspection_ready"] = (
            row.get("scan_status") == "clean"
            and row.get("inspection_version") == "learnora-capstone-inspector-v1"
            and isinstance(row.get("inspection_report"), dict)
        )
        row.pop("inspection_version", None)
        row.pop("inspection_report", None)
    return {"success": True, "uploads": rows}


def _notify_capstone_upload_rejected(record: dict) -> None:
    upload_id = str(record["id"])
    existing = (supabase.table("learnora_notifications").select("id").eq("user_id", str(record["user_id"])).contains("data", {"upload_id": upload_id, "event": "capstone_upload_rejected"}).limit(1).execute()).data or []
    if existing:
        return
    supabase.table("learnora_notifications").insert({
        "user_id": str(record["user_id"]), "notification_type": "capstone_upload_rejected",
        "title": f"File rejected: {record.get('file_name') or 'Capstone attachment'}",
        "body": f"We couldn't accept this file. Reason: {record.get('rejection_reason') or 'The file did not pass Learnora security checks.'} Please upload a corrected file.",
        "action_url": "/dashboard/courses",
        "data": {"event": "capstone_upload_rejected", "upload_id": upload_id, "capstone_version_id": str(record["capstone_version_id"]), "rejection_reason": record.get("rejection_reason")},
        "created_at": datetime.now(timezone.utc).isoformat(),
    }).execute()


@router.post("/process-upload-queue")
def process_capstone_upload_queue(authorization: str | None = Header(default=None)):
    expected = os.getenv("CRON_SECRET", "").strip()
    supplied = (authorization or "").removeprefix("Bearer ").strip()
    if not expected or not supplied or not secrets.compare_digest(supplied, expected):
        raise HTTPException(401, "Unauthorised")
    return {
        "success": True,
        "delegated": True,
        "message": "Capstone file scanning and inspection are handled by the isolated inspection worker.",
    }

@router.post("/cleanup-expired-uploads")
def cleanup_expired_capstone_uploads(authorization: str | None = Header(default=None)):
    """Remove expired, unsubmitted capstone files without deleting assessed evidence."""
    expected = os.getenv("CRON_SECRET", "").strip()
    supplied = (authorization or "").removeprefix("Bearer ").strip()
    if not expected or not supplied or not secrets.compare_digest(supplied, expected):
        raise HTTPException(401, "Unauthorised")
    expired = (
        supabase.table("course_capstone_uploads")
        .select("id,storage_path,clean_storage_path,upload_kind")
        .lt("expires_at", datetime.now(timezone.utc).isoformat())
        .neq("scan_status", "scanning")
        .order("expires_at")
        .limit(100)
        .execute()
    ).data or []
    if not expired:
        return {"success": True, "deleted": 0}
    ids = [str(row["id"]) for row in expired]
    attached = (
        supabase.table("course_capstone_submission_files")
        .select("upload_id")
        .in_("upload_id", ids)
        .execute()
    ).data or []
    attached_ids = {str(row["upload_id"]) for row in attached}
    removable = [row for row in expired if str(row["id"]) not in attached_ids]
    if not removable:
        return {"success": True, "deleted": 0, "retained_assessed_evidence": len(expired)}
    staff_clean_paths = [
        row.get("clean_storage_path")
        for row in removable
        if row.get("upload_kind") == "staff_resource" and row.get("clean_storage_path")
    ]
    referenced_resource_paths: set[str] = set()
    if staff_clean_paths:
        referenced_resources = (
            supabase.table("course_capstone_resources")
            .select("storage_path")
            .in_("storage_path", staff_clean_paths)
            .execute()
        ).data or []
        referenced_resource_paths = {str(row["storage_path"]) for row in referenced_resources}
    paths = list({
        path
        for row in removable
        for path in (
            row.get("storage_path"),
            None if row.get("upload_kind") == "staff_resource" and row.get("clean_storage_path") in referenced_resource_paths else row.get("clean_storage_path"),
        )
        if path
    })
    try:
        if paths:
            supabase.storage.from_("learnora-resources").remove(paths)
        supabase.table("course_capstone_uploads").delete().in_(
            "id", [str(row["id"]) for row in removable]
        ).execute()
    except Exception:
        raise HTTPException(503, "Expired capstone uploads could not be cleaned up. The task can be retried.") from None
    return {
        "success": True,
        "deleted": len(removable),
        "retained_assessed_evidence": len(attached_ids),
        "retained_capstone_resources": len(referenced_resource_paths),
    }


@router.get("/uploads/{upload_id}/download")
def get_clean_capstone_upload_download(upload_id: UUID, user: CurrentUser = Depends(get_current_user)):
    rows = (supabase.table("course_capstone_uploads").select("id,storage_path,clean_storage_path,file_name,scan_status,expires_at").eq("id", str(upload_id)).eq("user_id", str(user.id)).eq("upload_kind", "learner_submission").in_("scan_status", ["queued", "clean"]).gt("expires_at", datetime.now(timezone.utc).isoformat()).limit(1).execute()).data or []
    if not rows:
        raise HTTPException(404, "Capstone file not found.")
    record = rows[0]
    download_path = record.get("clean_storage_path") if record.get("scan_status") == "clean" else record.get("storage_path")
    if not download_path:
        raise HTTPException(404, "Capstone file not found.")
    try:
        signed = supabase.storage.from_("learnora-resources").create_signed_url(download_path, 300, {"download": True})
        signed_data = signed.get("data") if isinstance(signed, dict) else getattr(signed, "data", None)
        url = signed_data.get("signedUrl") or signed_data.get("signedURL") if isinstance(signed_data, dict) else None
        if not url:
            raise RuntimeError("Storage did not return a signed download URL.")
        return {"success": True, "url": url}
    except Exception:
        raise HTTPException(503, "The verified file download link could not be created.") from None


def _ensure_capstone_retry_allowed(existing: list[dict]) -> None:
    """Keep a passed capstone read-only and prevent overlapping attempts."""
    if not existing:
        return
    status = str(existing[0].get("status") or "")
    if status == "passed":
        raise HTTPException(409, "This capstone has already been passed. It is read-only.")
    if status in {"submitted", "queued", "processing", "needs_review"}:
        raise HTTPException(409, "Your latest submission is still being assessed. Wait for its result before submitting again.")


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
    upload_ids = [str(value) for value in payload.pop("upload_ids", [])]
    if len(upload_ids) != len(set(upload_ids)):
        raise HTTPException(422, "One or more attached files are duplicated.")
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
        prior_files = (
            supabase.table("course_capstone_submission_files")
            .select("upload_id")
            .eq("submission_id", str(prior["id"]))
            .execute()
        ).data or []
        if {str(row["upload_id"]) for row in prior_files} != set(upload_ids):
            raise HTTPException(409, "This submission key was already used with different files.")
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
    if not any(str(value).strip() for value in payload.values()) and not upload_ids:
        raise HTTPException(422, "Add a written response, project link or verified file before submitting.")

    requirements = version.get("submission_requirements") or {}
    required_fields = requirements.get("required_fields", []) if isinstance(requirements, dict) else []
    allowed_required_fields = {"text_response", "repository_url", "live_url", "files"}
    if not isinstance(required_fields, list) or any(field not in allowed_required_fields for field in required_fields):
        raise HTTPException(409, "The capstone submission requirements are not configured correctly.")
    missing_fields = [field for field in required_fields if not str(payload.get(field) or "").strip()]
    if "files" in missing_fields and upload_ids:
        missing_fields.remove("files")
    if missing_fields:
        raise HTTPException(422, "Complete the required submission fields: " + ", ".join(missing_fields) + ".")
    if "files" in required_fields and not upload_ids:
        raise HTTPException(422, "Attach the required files before submitting.")
    if upload_ids:
        verified_uploads = (supabase.table("course_capstone_uploads")
            .select("id,scan_status,inspection_version,inspection_report").in_("id", upload_ids).eq("user_id", str(user.id))
            .eq("capstone_version_id", str(version["id"])).eq("upload_kind", "learner_submission")
            .in_("scan_status", ["queued", "clean"])
            .gt("expires_at", datetime.now(timezone.utc).isoformat()).execute()).data or []
        if len(verified_uploads) != len(upload_ids) or any(
            not _capstone_upload_is_attachable(row) for row in verified_uploads
        ):
            raise HTTPException(409, "One or more files are not ready to attach. Refresh the upload list and try again.")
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
    _ensure_capstone_retry_allowed(existing)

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
                "status": "submitted" if not upload_ids or str(payload.get("text_response") or "").strip() else "needs_review",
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
    if upload_ids:
        try:
            supabase.table("course_capstone_submission_files").insert([
                {"submission_id": str(row["id"]), "upload_id": upload_id}
                for upload_id in upload_ids
            ]).execute()
        except Exception:
            supabase.table("course_capstone_submissions").update({"status": "error"}).eq("id", str(row["id"])).in_("status", ["submitted", "needs_review"]).execute()
            raise HTTPException(503, "Your files could not be attached safely. Please refresh and submit again.") from None
    return {
        "success": True,
        "message": "Your capstone submission has been received." if not upload_ids else "Your capstone submission has been received and is awaiting team review.",
        "submission": {
            "id": row["id"],
            "submission_number": row["submission_number"],
            "status": row["status"],
            "submitted_at": row["submitted_at"],
        },
        "note": "Receipt confirms submission only. It does not mean the capstone has passed.",
    }
