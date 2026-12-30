"""Staff authoring endpoints for versioned course capstones."""
from __future__ import annotations

from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .auth import log_audit_event, supabase
from .internal_auth import InternalStaffContext, require_internal_permission
from services.capstone_scoring import RubricValidationError, validate_rubric

router = APIRouter(prefix="/api/internal/capstones", tags=["Internal Course Capstones"])


class CapstoneVersionCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    brief_markdown: str = Field(..., min_length=20, max_length=40000)
    project_type: Literal["data_analytics", "web_development", "software", "written", "general"] = "general"
    submission_requirements: dict[str, Any] = Field(default_factory=dict)
    passing_score: float = Field(default=70, ge=70, le=100)


class CapstoneVersionWrite(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    brief_markdown: str | None = Field(default=None, min_length=20, max_length=40000)
    project_type: Literal["data_analytics", "web_development", "software", "written", "general"] | None = None
    submission_requirements: dict[str, Any] | None = None
    passing_score: float | None = Field(default=None, ge=70, le=100)


class RubricCriterionIn(BaseModel):
    criterion_key: str = Field(..., min_length=1, max_length=80)
    title: str = Field(..., min_length=2, max_length=160)
    description: str = Field(..., min_length=1, max_length=5000)
    weight: float = Field(..., gt=0, le=100)
    scoring_guide: dict[str, Any] = Field(default_factory=dict)
    evidence_requirements: list[Any] = Field(default_factory=list)
    order_index: int = Field(default=0, ge=0)


class RubricWrite(BaseModel):
    criteria: list[RubricCriterionIn] = Field(..., min_length=1, max_length=30)


def _global_course(course_id: str) -> dict:
    rows = (
        supabase.table("learnora_courses")
        .select("id,title,status,ownership,organisation_id")
        .eq("id", course_id)
        .eq("ownership", "learnora")
        .is_("organisation_id", "null")
        .limit(1)
        .execute()
    ).data or []
    if not rows:
        raise HTTPException(404, "Global Learnora course not found.")
    return rows[0]


def _version(version_id: str) -> dict:
    try:
        normalized = str(UUID(version_id))
    except ValueError:
        raise HTTPException(404, "Capstone version not found.") from None
    rows = (
        supabase.table("course_capstone_versions")
        .select("id,capstone_id,version,title,brief_markdown,project_type,submission_requirements,passing_score,is_published,published_at")
        .eq("id", normalized)
        .limit(1)
        .execute()
    ).data or []
    if not rows:
        raise HTTPException(404, "Capstone version not found.")
    return rows[0]


@router.get("/courses/{course_id}")
def get_course_capstone_authoring(
    course_id: str,
    staff: InternalStaffContext = Depends(require_internal_permission("courses.view")),
):
    course = _global_course(course_id)
    capstones = (
        supabase.table("course_capstones")
        .select("id,course_id,created_at,updated_at")
        .eq("course_id", course_id)
        .limit(1)
        .execute()
    ).data or []
    if not capstones:
        return {"success": True, "course": course, "capstone": None, "versions": []}
    capstone = capstones[0]
    versions = (
        supabase.table("course_capstone_versions")
        .select("id,version,title,brief_markdown,project_type,submission_requirements,passing_score,is_published,published_at,created_at")
        .eq("capstone_id", str(capstone["id"]))
        .order("version", desc=True)
        .execute()
    ).data or []
    version_ids = [str(row["id"]) for row in versions]
    rubric_rows = (
        supabase.table("course_capstone_rubric_criteria")
        .select("id,capstone_version_id,criterion_key,title,description,weight,scoring_guide,evidence_requirements,order_index")
        .in_("capstone_version_id", version_ids)
        .order("order_index")
        .execute()
    ).data or [] if version_ids else []
    rubric_by_version: dict[str, list[dict]] = {}
    for row in rubric_rows:
        rubric_by_version.setdefault(str(row["capstone_version_id"]), []).append(row)
    for row in versions:
        row["rubric"] = rubric_by_version.get(str(row["id"]), [])
    return {"success": True, "course": course, "capstone": capstone, "versions": versions}


@router.post("/courses/{course_id}/versions", status_code=201)
def create_capstone_version(
    course_id: str,
    body: CapstoneVersionCreate,
    staff: InternalStaffContext = Depends(require_internal_permission("content.manage")),
):
    _global_course(course_id)
    capstones = (
        supabase.table("course_capstones")
        .select("id")
        .eq("course_id", course_id)
        .limit(1)
        .execute()
    ).data or []
    if capstones:
        capstone_id = str(capstones[0]["id"])
    else:
        created = supabase.table("course_capstones").insert({
            "course_id": course_id,
            "created_by": staff.staff_id,
        }).execute().data or []
        if not created:
            raise HTTPException(500, "Capstone could not be created.")
        capstone_id = str(created[0]["id"])

    latest = (
        supabase.table("course_capstone_versions")
        .select("version")
        .eq("capstone_id", capstone_id)
        .order("version", desc=True)
        .limit(1)
        .execute()
    ).data or []
    next_version = int(latest[0]["version"]) + 1 if latest else 1
    saved = supabase.table("course_capstone_versions").insert({
        "capstone_id": capstone_id,
        "version": next_version,
        **body.model_dump(),
        "created_by": staff.staff_id,
    }).execute().data or []
    if not saved:
        raise HTTPException(500, "Capstone draft could not be saved.")
    row = saved[0]
    log_audit_event(action="course_capstone_version_created", email=staff.email, account_type="staff", role="staff", metadata={"staff_id": staff.staff_id, "course_id": course_id, "capstone_version_id": row["id"], "version": next_version})
    return {"success": True, "version": row}


@router.patch("/versions/{version_id}")
def update_capstone_version(
    version_id: str,
    body: CapstoneVersionWrite,
    staff: InternalStaffContext = Depends(require_internal_permission("content.manage")),
):
    version = _version(version_id)
    if version.get("is_published"):
        raise HTTPException(409, "Published capstone versions cannot be edited. Create a new version.")
    payload = body.model_dump(exclude_unset=True)
    if not payload:
        raise HTTPException(422, "Provide at least one field to update.")
    saved = (
        supabase.table("course_capstone_versions")
        .update(payload)
        .eq("id", str(version["id"]))
        .eq("is_published", False)
        .execute()
    ).data or []
    if not saved:
        raise HTTPException(409, "The capstone version changed or was published. Refresh and try again.")
    log_audit_event(action="course_capstone_version_updated", email=staff.email, account_type="staff", role="staff", metadata={"staff_id": staff.staff_id, "capstone_version_id": version["id"], "fields": sorted(payload)})
    return {"success": True, "version": saved[0]}


@router.put("/versions/{version_id}/rubric")
def replace_capstone_rubric(
    version_id: str,
    body: RubricWrite,
    staff: InternalStaffContext = Depends(require_internal_permission("content.manage")),
):
    version = _version(version_id)
    if version.get("is_published"):
        raise HTTPException(409, "Published capstone rubrics cannot be edited. Create a new version.")
    criteria = [item.model_dump() for item in body.criteria]
    try:
        validate_rubric(criteria)
    except RubricValidationError as exc:
        raise HTTPException(422, str(exc)) from None
    try:
        result = supabase.rpc("replace_course_capstone_rubric", {
            "p_version_id": str(version["id"]),
            "p_criteria": criteria,
        }).execute()
    except Exception:
        raise HTTPException(422, "The rubric could not be saved. Check that all criteria are valid and total 100 points.") from None
    log_audit_event(action="course_capstone_rubric_replaced", email=staff.email, account_type="staff", role="staff", metadata={"staff_id": staff.staff_id, "capstone_version_id": version["id"], "criterion_count": len(criteria)})
    return {"success": True, "saved_criteria": result.data if result.data is not None else len(criteria)}


@router.post("/versions/{version_id}/publish")
def publish_capstone_version(
    version_id: str,
    staff: InternalStaffContext = Depends(require_internal_permission("content.manage")),
):
    version = _version(version_id)
    if version.get("is_published"):
        return {"success": True, "version_id": version["id"], "already_published": True}
    try:
        supabase.rpc("publish_course_capstone_version", {
            "p_version_id": str(version["id"]),
        }).execute()
    except Exception:
        raise HTTPException(422, "The capstone version cannot be published yet. Confirm that its rubric totals 100 points.") from None
    log_audit_event(action="course_capstone_version_published", email=staff.email, account_type="staff", role="staff", metadata={"staff_id": staff.staff_id, "capstone_version_id": version["id"], "version": version["version"]})
    return {"success": True, "version_id": version["id"], "version": version["version"], "published": True}
