"""Learnora internal departments and teams API."""
from datetime import datetime, timezone
import re
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from .auth import log_audit_event, supabase
from .internal_auth import InternalStaffContext, get_current_staff, require_internal_permission

router = APIRouter(prefix="/api/internal", tags=["Internal Organisation"])


class DepartmentRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    slug: str = Field(..., min_length=2, max_length=80)
    description: Optional[str] = Field(default=None, max_length=500)


class TeamRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    slug: str = Field(..., min_length=2, max_length=80)
    description: Optional[str] = Field(default=None, max_length=500)
    department_id: Optional[str] = None
    manager_staff_id: Optional[str] = None


class TeamMemberRequest(BaseModel):
    staff_id: str
    team_role: str = Field(default="member", min_length=1, max_length=80)


def _normalise_slug(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    if len(slug) < 2:
        raise HTTPException(400, "Slug must contain at least two letters or numbers")
    return slug


def _ensure_department(department_id: Optional[str]) -> None:
    if not department_id:
        return
    result = (
        supabase.table("learnora_departments")
        .select("id")
        .eq("id", department_id)
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(404, "Department not found")


def _ensure_active_staff(staff_id: Optional[str]) -> None:
    if not staff_id:
        return
    result = (
        supabase.table("learnora_staff_accounts")
        .select("id,status")
        .eq("id", staff_id)
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(404, "Active staff account not found")


def _ensure_team(team_id: str) -> None:
    result = (
        supabase.table("learnora_staff_teams")
        .select("id")
        .eq("id", team_id)
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(404, "Team not found")


def _ensure_unique_slug(table_name: str, slug: str, exclude_id: Optional[str] = None) -> None:
    query = supabase.table(table_name).select("id").eq("slug", slug).limit(1)
    if exclude_id:
        query = query.neq("id", exclude_id)
    if query.execute().data:
        raise HTTPException(409, "A record with this slug already exists")


@router.get("/departments")
def departments(staff: InternalStaffContext = Depends(require_internal_permission("staff.departments"))):
    result = (
        supabase.table("learnora_departments")
        .select("*")
        .order("name")
        .execute()
    )
    return {"success": True, "departments": result.data or []}


@router.post("/departments", status_code=201)
def create_department(
    body: DepartmentRequest,
    request: Request,
    staff: InternalStaffContext = Depends(require_internal_permission("staff.departments")),
):
    slug = _normalise_slug(body.slug)
    _ensure_unique_slug("learnora_departments", slug)
    result = supabase.table("learnora_departments").insert({
        "name": body.name.strip(),
        "slug": slug,
        "description": body.description.strip() if body.description else None,
    }).execute()
    if not result.data:
        raise HTTPException(500, "Unable to create department")
    log_audit_event(
        action="internal_department_created",
        email=staff.email,
        account_type="staff",
        role="internal_staff",
        request=request,
        metadata={"department_id": result.data[0]["id"]},
    )
    return {"success": True, "department": result.data[0]}


@router.patch("/departments/{department_id}")
def update_department(
    department_id: str,
    body: DepartmentRequest,
    request: Request,
    staff: InternalStaffContext = Depends(require_internal_permission("staff.departments")),
):
    slug = _normalise_slug(body.slug)
    _ensure_unique_slug("learnora_departments", slug, department_id)
    result = supabase.table("learnora_departments").update({
        "name": body.name.strip(),
        "slug": slug,
        "description": body.description.strip() if body.description else None,
    }).eq("id", department_id).execute()
    if not result.data:
        raise HTTPException(404, "Department not found")
    log_audit_event(
        action="internal_department_updated",
        email=staff.email,
        account_type="staff",
        role="internal_staff",
        request=request,
        metadata={"department_id": department_id},
    )
    return {"success": True, "department": result.data[0]}


@router.get("/teams")
def teams(staff: InternalStaffContext = Depends(get_current_staff), _: InternalStaffContext = Depends(require_internal_permission("staff.teams"))):
    result = (
        supabase.table("learnora_staff_teams")
        .select("*")
        .order("name")
        .execute()
    )
    return {"success": True, "teams": result.data or []}


@router.post("/teams", status_code=201)
def create_team(
    body: TeamRequest,
    request: Request,
    staff: InternalStaffContext = Depends(require_internal_permission("staff.teams")),
):
    slug = _normalise_slug(body.slug)
    _ensure_unique_slug("learnora_staff_teams", slug)
    _ensure_department(body.department_id)
    _ensure_active_staff(body.manager_staff_id)
    result = supabase.table("learnora_staff_teams").insert({
        "name": body.name.strip(),
        "slug": slug,
        "description": body.description.strip() if body.description else None,
        "department_id": body.department_id,
        "manager_staff_id": body.manager_staff_id,
    }).execute()
    if not result.data:
        raise HTTPException(500, "Unable to create team")
    log_audit_event(
        action="internal_team_created",
        email=staff.email,
        account_type="staff",
        role="internal_staff",
        request=request,
        metadata={"team_id": result.data[0]["id"]},
    )
    return {"success": True, "team": result.data[0]}


@router.patch("/teams/{team_id}")
def update_team(
    team_id: str,
    body: TeamRequest,
    request: Request,
    staff: InternalStaffContext = Depends(require_internal_permission("staff.teams")),
):
    _ensure_team(team_id)
    slug = _normalise_slug(body.slug)
    _ensure_unique_slug("learnora_staff_teams", slug, team_id)
    _ensure_department(body.department_id)
    _ensure_active_staff(body.manager_staff_id)
    result = supabase.table("learnora_staff_teams").update({
        "name": body.name.strip(),
        "slug": slug,
        "description": body.description.strip() if body.description else None,
        "department_id": body.department_id,
        "manager_staff_id": body.manager_staff_id,
    }).eq("id", team_id).execute()
    if not result.data:
        raise HTTPException(404, "Team not found")
    log_audit_event(
        action="internal_team_updated",
        email=staff.email,
        account_type="staff",
        role="internal_staff",
        request=request,
        metadata={"team_id": team_id},
    )
    return {"success": True, "team": result.data[0]}


@router.get("/teams/{team_id}/members")
def members(
    team_id: str,
    staff: InternalStaffContext = Depends(require_internal_permission("staff.teams")),
):
    _ensure_team(team_id)
    result = (
        supabase.table("learnora_staff_team_members")
        .select("*")
        .eq("team_id", team_id)
        .order("joined_at")
        .execute()
    )
    return {"success": True, "members": result.data or []}


@router.post("/teams/{team_id}/members", status_code=201)
def add_member(
    team_id: str,
    body: TeamMemberRequest,
    request: Request,
    staff: InternalStaffContext = Depends(require_internal_permission("staff.teams")),
):
    _ensure_team(team_id)
    _ensure_active_staff(body.staff_id)
    result = supabase.table("learnora_staff_team_members").upsert({
        "team_id": team_id,
        "staff_id": body.staff_id,
        "team_role": body.team_role.strip(),
        "status": "active",
        "joined_at": datetime.now(timezone.utc).isoformat(),
        "left_at": None,
    }, on_conflict="team_id,staff_id").execute()
    if not result.data:
        raise HTTPException(500, "Unable to add team member")
    log_audit_event(
        action="internal_team_member_added",
        email=staff.email,
        account_type="staff",
        role="internal_staff",
        request=request,
        metadata={"team_id": team_id, "member_staff_id": body.staff_id},
    )
    return {"success": True, "membership": result.data[0]}


@router.delete("/teams/{team_id}/members/{staff_id}")
def remove_member(
    team_id: str,
    staff_id: str,
    request: Request,
    staff: InternalStaffContext = Depends(require_internal_permission("staff.teams")),
):
    _ensure_team(team_id)
    result = (
        supabase.table("learnora_staff_team_members")
        .update({"status": "inactive", "left_at": datetime.now(timezone.utc).isoformat()})
        .eq("team_id", team_id)
        .eq("staff_id", staff_id)
        .eq("status", "active")
        .execute()
    )
    log_audit_event(
        action="internal_team_member_removed",
        email=staff.email,
        account_type="staff",
        role="internal_staff",
        request=request,
        metadata={"team_id": team_id, "member_staff_id": staff_id, "updated": len(result.data or [])},
    )
    return {"success": True, "updated": len(result.data or [])}
