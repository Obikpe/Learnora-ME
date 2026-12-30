"""Track-scoped course and lesson assignments for organisation-managed cohorts.

Cohort learners use cohort_accounts and cohort_members; they are not required
to have a public.users or organisation_members row. Every learner-facing read
checks the active cohort membership and the explicit course/lesson assignment.
"""
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from routers.auth import CurrentUser, get_current_user, supabase
from routers.permissions import PermissionContext, require_permission
from routers.progress import _record_learning_day, _sign_lesson_assets
from services.audit import audit

router = APIRouter(tags=["Cohort learning"])


def _notify_cohort_member(
    user_id: Optional[str],
    event_key: str,
    title: str,
    body: str,
) -> None:
    """Create an in-app notification for cohort members with a user identity."""
    if not user_id:
        return
    try:
        from services.notification_service import create_learner_notification
        create_learner_notification(
            user_id=str(user_id),
            event_key=event_key,
            notification_type="cohort_learning",
            title=title,
            body=body,
            action_url="/dashboard/notifications",
        )
    except Exception as exc:
        import logging
        logging.getLogger("cohort_learning").warning(
            "Cohort learner notification failed (%s)", type(exc).__name__
        )


class TrackCourseIn(BaseModel):
    course_id: UUID


class TrackTutorAssignmentIn(BaseModel):
    tutor_user_id: UUID
    confirm_additional_assignment: bool = False


class LearnerCourseAssignmentIn(BaseModel):
    course_id: UUID
    tutor_user_id: Optional[UUID] = None
    lesson_ids: list[UUID] = Field(default_factory=list, max_length=500)


def _scope(context: PermissionContext, organisation_id: str) -> None:
    if context.is_platform_admin:
        return
    if str(context.organisation_id or "") != str(organisation_id):
        raise HTTPException(403, "Organisation access denied.")


def _cohort(organisation_id: str, cohort_id: str) -> dict:
    result = (
        supabase.table("cohorts")
        .select("id,organisation_id,status")
        .eq("id", cohort_id)
        .eq("organisation_id", organisation_id)
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(404, "Cohort not found.")
    row = result.data[0]
    if row.get("status") not in {"draft", "upcoming", "active"}:
        raise HTTPException(409, "This cohort is closed to learning assignments.")
    return row


def _published_course(course_id: str, organisation_id: str) -> dict:
    result = (
        supabase.table("learnora_courses")
        .select("id,title,slug,short_description,description,ownership,organisation_id,status,thumbnail_url,estimated_hours,creator_id")
        .eq("id", course_id)
        .limit(1)
        .execute()
    )
    if not result.data or result.data[0].get("status") != "published":
        raise HTTPException(404, "Published course not found.")
    course = result.data[0]
    if course.get("ownership") == "organisation" and str(course.get("organisation_id")) != str(organisation_id):
        raise HTTPException(403, "An organisation cannot assign another organisation's course.")
    if course.get("ownership") not in {"learnora", "creator", "organisation"}:
        raise HTTPException(403, "This course cannot be assigned to a cohort.")
    if course.get("ownership") == "creator":
        creator_id = course.get("creator_id")
        creator = (
            supabase.table("learnora_creator_accounts")
            .select("id,status")
            .eq("id", creator_id)
            .limit(1)
            .execute()
        ) if creator_id else None
        if not creator or not creator.data or creator.data[0].get("status") not in {"approved", "active"}:
            raise HTTPException(403, "This creator is not approved for course distribution.")
    return course


def _member(cohort_id: str, member_id: str) -> dict:
    result = (
        supabase.table("cohort_members")
        .select("id,cohort_id,user_id,cohort_account_id,track_id,status")
        .eq("id", member_id)
        .eq("cohort_id", cohort_id)
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(404, "Cohort learner not found.")
    member = result.data[0]
    if member.get("status") != "active":
        raise HTTPException(409, "Only active cohort learners can receive course assignments.")
    if not member.get("track_id"):
        raise HTTPException(409, "The learner has no fixed track assignment.")
    return member


def _validate_lesson_ids(course_id: str, lesson_ids: list[str]) -> None:
    if len(set(lesson_ids)) != len(lesson_ids):
        raise HTTPException(400, "Duplicate lesson IDs are not allowed.")
    if not lesson_ids:
        return
    lessons = (
        supabase.table("learnora_lessons")
        .select("id,module_id,status")
        .in_("id", lesson_ids)
        .execute()
    ).data or []
    if len(lessons) != len(lesson_ids):
        raise HTTPException(400, "One or more lessons do not exist.")
    if any(row.get("status") != "published" for row in lessons):
        raise HTTPException(400, "Only published lessons can be assigned.")
    module_ids = list({str(row["module_id"]) for row in lessons})
    modules = (
        supabase.table("course_modules")
        .select("id,course_id")
        .in_("id", module_ids)
        .execute()
    ).data or []
    course_by_module = {str(row["id"]): str(row["course_id"]) for row in modules}
    if any(course_by_module.get(str(row["module_id"])) != course_id for row in lessons):
        raise HTTPException(400, "Every assigned lesson must belong to the selected course.")


@router.get("/api/organisations/{organisation_id}/cohorts/{cohort_id}/tracks/{track_id}/courses")
def list_track_courses(
    organisation_id: str,
    cohort_id: str,
    track_id: str,
    context: PermissionContext = Depends(require_permission("organisations.view")),
):
    _scope(context, organisation_id)
    _cohort(organisation_id, cohort_id)
    option = (
        supabase.table("cohort_track_options")
        .select("id,status")
        .eq("cohort_id", cohort_id)
        .eq("track_id", track_id)
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not option.data:
        raise HTTPException(404, "Track is not enabled for this cohort.")
    rows = (
        supabase.table("cohort_track_courses")
        .select("id,cohort_id,track_id,course_id,status,assigned_by,created_at,updated_at")
        .eq("cohort_id", cohort_id)
        .eq("track_id", track_id)
        .order("created_at")
        .execute()
    ).data or []
    course_ids = list({str(row["course_id"]) for row in rows})
    courses = (
        supabase.table("learnora_courses")
        .select("id,title,slug,short_description,status,thumbnail_url,estimated_hours")
        .in_("id", course_ids)
        .execute()
    ).data or [] if course_ids else []
    course_map = {str(row["id"]): row for row in courses}
    return {"success": True, "courses": [{**row, "course": course_map.get(str(row["course_id"]))} for row in rows]}


@router.get("/api/organisations/{organisation_id}/cohorts/{cohort_id}/tracks/{track_id}/courses/{course_id}/lessons")
def list_track_course_lessons(
    organisation_id: str,
    cohort_id: str,
    track_id: str,
    course_id: str,
    context: PermissionContext = Depends(require_permission("organisations.view")),
):
    """List published lessons available for a course enabled on this cohort track."""
    _scope(context, organisation_id)
    _cohort(organisation_id, cohort_id)
    option = (
        supabase.table("cohort_track_options")
        .select("id")
        .eq("cohort_id", cohort_id)
        .eq("track_id", track_id)
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not option.data:
        raise HTTPException(404, "Track is not enabled for this cohort.")
    track_course = (
        supabase.table("cohort_track_courses")
        .select("id")
        .eq("cohort_id", cohort_id)
        .eq("track_id", track_id)
        .eq("course_id", course_id)
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not track_course.data:
        raise HTTPException(404, "Course is not enabled for this cohort track.")
    _published_course(course_id, organisation_id)
    modules = (
        supabase.table("course_modules")
        .select("id")
        .eq("course_id", course_id)
        .execute()
    ).data or []
    module_ids = [str(row["id"]) for row in modules]
    lessons = (
        supabase.table("learnora_lessons")
        .select("id,module_id,title,slug,description,order_index,lesson_type,duration_minutes,status")
        .in_("module_id", module_ids)
        .eq("status", "published")
        .order("order_index")
        .execute()
    ).data or [] if module_ids else []
    return {"success": True, "lessons": lessons}


@router.get("/api/organisations/{organisation_id}/cohorts/{cohort_id}/tracks/{track_id}/tutors")
def list_track_tutors(
    organisation_id: str,
    cohort_id: str,
    track_id: str,
    context: PermissionContext = Depends(require_permission("organisations.view")),
):
    _scope(context, organisation_id)
    _cohort(organisation_id, cohort_id)
    option = supabase.table("cohort_track_options").select("id").eq(
        "cohort_id", cohort_id
    ).eq("track_id", track_id).eq("status", "active").limit(1).execute()
    if not option.data:
        raise HTTPException(404, "Track is not enabled for this cohort.")
    rows = supabase.table("cohort_track_tutor_assignments").select(
        "id,tutor_user_id,status,assigned_by,assigned_at,updated_at"
    ).eq("organisation_id", organisation_id).eq("cohort_id", cohort_id).eq(
        "track_id", track_id
    ).eq("status", "active").order("assigned_at").execute().data or []
    tutor_ids = list({str(row["tutor_user_id"]) for row in rows if row.get("tutor_user_id")})
    users = supabase.table("users").select("id,name,email").in_(
        "id", tutor_ids
    ).execute().data or [] if tutor_ids else []
    user_map = {str(row["id"]): row for row in users}
    return {
        "success": True,
        "tutors": [{**row, "tutor": user_map.get(str(row.get("tutor_user_id")))} for row in rows],
    }


@router.post("/api/organisations/{organisation_id}/cohorts/{cohort_id}/tracks/{track_id}/tutors")
def assign_tutor_to_track(
    organisation_id: str,
    cohort_id: str,
    track_id: str,
    body: TrackTutorAssignmentIn,
    context: PermissionContext = Depends(require_permission("courses.assign")),
):
    _scope(context, organisation_id)
    _cohort(organisation_id, cohort_id)
    option = supabase.table("cohort_track_options").select("id").eq(
        "cohort_id", cohort_id
    ).eq("track_id", track_id).eq("status", "active").limit(1).execute()
    if not option.data:
        raise HTTPException(404, "Track is not enabled for this cohort.")

    tutor_id = str(body.tutor_user_id)
    tutor = supabase.table("organisation_members").select(
        "role,status"
    ).eq("organisation_id", organisation_id).eq("user_id", tutor_id).eq(
        "role", "instructor"
    ).eq("status", "active").limit(1).execute()
    if not tutor.data:
        raise HTTPException(400, "The selected person must have an active instructor membership in this organisation.")

    current = supabase.table("cohort_track_tutor_assignments").select(
        "id,tutor_user_id"
    ).eq("cohort_id", cohort_id).eq("track_id", track_id).eq("status", "active").execute().data or []
    if any(str(row.get("tutor_user_id")) == tutor_id for row in current):
        return {"success": True, "already_assigned": True, "confirmation_required": False}

    other_tracks = supabase.table("cohort_track_tutor_assignments").select(
        "cohort_id,track_id"
    ).eq("organisation_id", organisation_id).eq("tutor_user_id", tutor_id).eq(
        "status", "active"
    ).execute().data or []
    other_tracks = [
        row for row in other_tracks
        if str(row.get("cohort_id")) != cohort_id or str(row.get("track_id")) != track_id
    ]
    warnings = []
    if other_tracks:
        track_ids = list({str(row["track_id"]) for row in other_tracks if row.get("track_id")})
        track_rows = supabase.table("learnora_tracks").select("id,name").in_(
            "id", track_ids
        ).execute().data or [] if track_ids else []
        warnings.append({
            "type": "tutor_already_teaches_other_tracks",
            "message": "This instructor is already assigned to another track. Confirm the additional teaching responsibility.",
            "tracks": [row.get("name") for row in track_rows],
        })
    if current:
        existing_tutor_ids = list({str(row["tutor_user_id"]) for row in current if row.get("tutor_user_id")})
        existing_users = supabase.table("users").select("id,name").in_(
            "id", existing_tutor_ids
        ).execute().data or [] if existing_tutor_ids else []
        warnings.append({
            "type": "track_already_has_tutor",
            "message": "This track already has an assigned tutor. Confirm that you intend to add a co-tutor.",
            "tutors": [row.get("name") or "Assigned tutor" for row in existing_users],
        })
    if warnings and not body.confirm_additional_assignment:
        return {
            "success": False,
            "confirmation_required": True,
            "warnings": warnings,
        }

    now = datetime.now(timezone.utc).isoformat()
    try:
        result = supabase.table("cohort_track_tutor_assignments").insert({
            "organisation_id": organisation_id,
            "cohort_id": cohort_id,
            "track_id": track_id,
            "tutor_user_id": tutor_id,
            "status": "active",
            "assigned_by": context.user_id,
            "assigned_at": now,
            "updated_at": now,
            "revoked_at": None,
        }).execute()
    except Exception:
        raise HTTPException(409, "Tutor assignment failed validation or conflicts with an existing assignment.")
    if not result.data:
        raise HTTPException(500, "Tutor assignment could not be saved.")
    return {"success": True, "confirmation_required": False, "assignment": result.data[0]}


@router.delete("/api/organisations/{organisation_id}/cohorts/{cohort_id}/tracks/{track_id}/tutors/{tutor_user_id}")
def revoke_track_tutor(
    organisation_id: str,
    cohort_id: str,
    track_id: str,
    tutor_user_id: str,
    context: PermissionContext = Depends(require_permission("courses.assign")),
):
    _scope(context, organisation_id)
    _cohort(organisation_id, cohort_id)
    result = supabase.table("cohort_track_tutor_assignments").update({
        "status": "inactive",
        "revoked_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }).eq("organisation_id", organisation_id).eq("cohort_id", cohort_id).eq(
        "track_id", track_id
    ).eq("tutor_user_id", tutor_user_id).eq("status", "active").execute()
    if not result.data:
        raise HTTPException(404, "Active tutor assignment not found.")
    return {"success": True, "revoked": True}


@router.post("/api/organisations/{organisation_id}/cohorts/{cohort_id}/tracks/{track_id}/courses", status_code=201)
def add_course_to_track(
    organisation_id: str,
    cohort_id: str,
    track_id: str,
    body: TrackCourseIn,
    context: PermissionContext = Depends(require_permission("courses.assign")),
):
    _scope(context, organisation_id)
    _cohort(organisation_id, cohort_id)
    option = (
        supabase.table("cohort_track_options")
        .select("id,status")
        .eq("cohort_id", cohort_id)
        .eq("track_id", track_id)
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not option.data:
        raise HTTPException(404, "Track is not enabled for this cohort.")
    _published_course(str(body.course_id), organisation_id)
    now = datetime.now(timezone.utc).isoformat()
    try:
        result = supabase.table("cohort_track_courses").upsert({
            "cohort_id": cohort_id,
            "track_id": track_id,
            "course_id": str(body.course_id),
            "status": "active",
            "assigned_by": context.user_id,
            "updated_at": now,
        }, on_conflict="cohort_id,track_id,course_id").execute()
    except Exception:
        raise HTTPException(409, "Course could not be added to this track.")
    if not result.data:
        raise HTTPException(500, "Track course assignment could not be saved.")
    return {"success": True, "course_assignment": result.data[0]}


@router.patch("/api/organisations/{organisation_id}/cohorts/{cohort_id}/tracks/{track_id}/courses/{course_id}")
def update_track_course(
    organisation_id: str,
    cohort_id: str,
    track_id: str,
    course_id: str,
    body: dict,
    context: PermissionContext = Depends(require_permission("courses.assign")),
):
    _scope(context, organisation_id)
    _cohort(organisation_id, cohort_id)
    status = body.get("status")
    if status not in {"active", "inactive"}:
        raise HTTPException(400, "Status must be active or inactive.")
    if status == "inactive":
        assigned = (
            supabase.table("cohort_member_course_assignments")
            .select("id")
            .eq("cohort_id", cohort_id)
            .eq("track_id", track_id)
            .eq("course_id", course_id)
            .eq("status", "active")
            .limit(1)
            .execute()
        )
        if assigned.data:
            raise HTTPException(409, "This course is assigned to learners. Remove or deactivate learner assignments first.")
    result = (
        supabase.table("cohort_track_courses")
        .update({"status": status, "updated_at": datetime.now(timezone.utc).isoformat()})
        .eq("cohort_id", cohort_id)
        .eq("track_id", track_id)
        .eq("course_id", course_id)
        .execute()
    )
    if not result.data:
        raise HTTPException(404, "Track course assignment not found.")
    return {"success": True, "course_assignment": result.data[0]}


@router.post("/api/organisations/{organisation_id}/cohorts/{cohort_id}/learners/{member_id}/courses", status_code=201)
def assign_course_to_learner(
    organisation_id: str,
    cohort_id: str,
    member_id: str,
    body: LearnerCourseAssignmentIn,
    context: PermissionContext = Depends(require_permission("courses.assign")),
):
    _scope(context, organisation_id)
    _cohort(organisation_id, cohort_id)
    member = _member(cohort_id, member_id)
    course_id = str(body.course_id)
    _published_course(course_id, organisation_id)
    enabled = (
        supabase.table("cohort_track_courses")
        .select("id")
        .eq("cohort_id", cohort_id)
        .eq("track_id", member["track_id"])
        .eq("course_id", course_id)
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not enabled.data:
        raise HTTPException(400, "This course is not enabled for the learner's fixed track.")
    tutor_id = str(body.tutor_user_id) if body.tutor_user_id else None
    if tutor_id:
        tutor = (
            supabase.table("organisation_members")
            .select("id")
            .eq("organisation_id", organisation_id)
            .eq("user_id", tutor_id)
            .eq("role", "instructor")
            .eq("status", "active")
            .limit(1)
            .execute()
        )
        if not tutor.data:
            raise HTTPException(400, "The assigned tutor must have an active instructor membership in this organisation.")
    lesson_ids = [str(value) for value in body.lesson_ids]
    _validate_lesson_ids(course_id, lesson_ids)
    now = datetime.now(timezone.utc).isoformat()
    try:
        result = supabase.table("cohort_member_course_assignments").upsert({
            "cohort_member_id": member_id,
            "cohort_id": cohort_id,
            "track_id": member["track_id"],
            "course_id": course_id,
            "tutor_user_id": tutor_id,
            "status": "active",
            "assigned_by": context.user_id,
            "updated_at": now,
        }, on_conflict="cohort_member_id,course_id").execute()
    except Exception:
        raise HTTPException(409, "The course assignment failed validation or conflicts with an existing assignment.")
    if not result.data:
        raise HTTPException(500, "Course assignment could not be saved.")
    assignment = result.data[0]
    existing_lessons = (
        supabase.table("cohort_member_lesson_assignments")
        .select("id,lesson_id")
        .eq("course_assignment_id", assignment["id"])
        .execute()
    ).data or []
    if existing_lessons:
        supabase.table("cohort_member_lesson_assignments").update({
            "status": "inactive", "updated_at": now,
        }).eq("course_assignment_id", assignment["id"]).execute()
    for lesson_id in lesson_ids:
        supabase.table("cohort_member_lesson_assignments").upsert({
            "course_assignment_id": assignment["id"],
            "lesson_id": lesson_id,
            "status": "active",
            "updated_at": now,
        }, on_conflict="course_assignment_id,lesson_id").execute()
    _notify_cohort_member(
        str(member.get("user_id")) if member.get("user_id") else None,
        f"cohort-course-assigned:{assignment['id']}",
        "New course assigned",
        "A course has been assigned to your learning programme.",
    )
    audit(
        actor_user_id=context.user_id,
        action="cohort_learner_course_assigned",
        resource_type="cohort_member_course_assignment",
        resource_id=assignment["id"],
        organisation_id=organisation_id,
        metadata={"cohort_id": cohort_id, "track_id": member["track_id"], "course_id": course_id, "lesson_count": len(lesson_ids), "tutor_assigned": bool(tutor_id)},
    )
    return {"success": True, "assignment": assignment, "assigned_lesson_ids": lesson_ids}


@router.get("/api/organisations/{organisation_id}/cohorts/{cohort_id}/learners/{member_id}/courses")
def list_learner_course_assignments(
    organisation_id: str,
    cohort_id: str,
    member_id: str,
    context: PermissionContext = Depends(require_permission("organisations.view")),
):
    _scope(context, organisation_id)
    _cohort(organisation_id, cohort_id)
    _member(cohort_id, member_id)
    rows = (
        supabase.table("cohort_member_course_assignments")
        .select("*")
        .eq("cohort_member_id", member_id)
        .order("assigned_at")
        .execute()
    ).data or []
    course_ids = list({str(row["course_id"]) for row in rows})
    courses = (
        supabase.table("learnora_courses")
        .select("id,title,slug,status,thumbnail_url,estimated_hours")
        .in_("id", course_ids)
        .execute()
    ).data or [] if course_ids else []
    course_map = {str(row["id"]): row for row in courses}
    assignment_ids = [str(row["id"]) for row in rows]
    active_assignment_ids = [
        str(row["id"]) for row in rows if row.get("status") == "active"
    ]
    lessons = (
        supabase.table("cohort_member_lesson_assignments")
        .select("course_assignment_id,lesson_id,status")
        .in_("course_assignment_id", active_assignment_ids)
        .eq("status", "active")
        .execute()
    ).data or [] if active_assignment_ids else []
    lessons_by_assignment = {}
    for lesson in lessons:
        key = str(lesson["course_assignment_id"])
        lesson_id = str(lesson["lesson_id"])
        assigned = lessons_by_assignment.setdefault(key, [])
        if lesson_id not in assigned:
            assigned.append(lesson_id)
    active_lesson_ids = list({
        lesson_id for lesson_ids in lessons_by_assignment.values() for lesson_id in lesson_ids
    })
    progress_rows = (
        supabase.table("cohort_account_lesson_progress")
        .select("course_assignment_id,lesson_id,progress_percent,completed")
        .in_("course_assignment_id", active_assignment_ids)
        .in_("lesson_id", active_lesson_ids)
        .execute()
    ).data or [] if active_assignment_ids and active_lesson_ids else []
    progress_by_assignment = {}
    for progress in progress_rows:
        assignment_id = str(progress.get("course_assignment_id") or "")
        lesson_id = str(progress.get("lesson_id") or "")
        if lesson_id not in set(lessons_by_assignment.get(assignment_id, [])):
            continue
        entry = progress_by_assignment.setdefault(assignment_id, {"completed": set(), "in_progress": set()})
        if progress.get("completed"):
            entry["completed"].add(lesson_id)
            entry["in_progress"].discard(lesson_id)
        elif int(progress.get("progress_percent") or 0) > 0 and lesson_id not in entry["completed"]:
            entry["in_progress"].add(lesson_id)

    assignments = []
    for row in rows:
        assignment_id = str(row["id"])
        lesson_ids = lessons_by_assignment.get(assignment_id, [])
        progress = progress_by_assignment.get(assignment_id, {"completed": set(), "in_progress": set()})
        assigned_count = len(lesson_ids)
        completed_count = len(progress["completed"])
        assignments.append({
            **row,
            "course": course_map.get(str(row["course_id"])),
            "lesson_ids": lesson_ids,
            "assigned_lesson_count": assigned_count,
            "completed_lesson_count": completed_count,
            "in_progress_lesson_count": len(progress["in_progress"]),
            "completion_percent": round(100 * completed_count / assigned_count) if assigned_count else 0,
        })
    return {"success": True, "assignments": assignments}


def _active_cohort_member(user: CurrentUser) -> tuple[dict, dict]:
    if user.account_type != "cohort" or not user.id:
        raise HTTPException(403, "This endpoint is only available to cohort learners.")
    account_result = (
        supabase.table("cohort_accounts")
        .select("id,cohort_id,organisation_id,status,first_name,last_name,username")
        .eq("id", str(user.id))
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not account_result.data:
        raise HTTPException(403, "Cohort learner account is inactive.")
    account = account_result.data[0]
    cohort_result = (
        supabase.table("cohorts")
        .select("id,status,organisation_id")
        .eq("id", account["cohort_id"])
        .eq("organisation_id", account["organisation_id"])
        .limit(1)
        .execute()
    )
    if not cohort_result.data or cohort_result.data[0].get("status") not in {"draft", "upcoming", "active"}:
        raise HTTPException(403, "This cohort is closed.")
    organisation = (
        supabase.table("organisations")
        .select("id,is_active")
        .eq("id", account["organisation_id"])
        .limit(1)
        .execute()
    )
    if not organisation.data or not organisation.data[0].get("is_active"):
        raise HTTPException(403, "This organisation is inactive.")
    member_result = (
        supabase.table("cohort_members")
        .select("id,cohort_id,cohort_account_id,track_id,status")
        .eq("cohort_id", account["cohort_id"])
        .eq("cohort_account_id", account["id"])
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not member_result.data:
        raise HTTPException(403, "Active cohort membership was not found.")
    return account, member_result.data[0]


@router.get("/api/cohort-learning/me/courses")
def my_cohort_courses(user: CurrentUser = Depends(get_current_user)):
    account, member = _active_cohort_member(user)
    rows = (
        supabase.table("cohort_member_course_assignments")
        .select("id,course_id,track_id,tutor_user_id,status,assigned_at")
        .eq("cohort_member_id", member["id"])
        .eq("status", "active")
        .order("assigned_at")
        .execute()
    ).data or []
    course_ids = list({str(row["course_id"]) for row in rows})
    courses = (
        supabase.table("learnora_courses")
        .select("id,title,slug,short_description,description,thumbnail_url,estimated_hours,level,status")
        .in_("id", course_ids)
        .eq("status", "published")
        .execute()
    ).data or [] if course_ids else []
    course_map = {str(row["id"]): row for row in courses}
    return {
        "success": True,
        "learner": {"id": account["id"], "first_name": account["first_name"], "last_name": account["last_name"], "username": account["username"], "cohort_id": account["cohort_id"], "track_id": member["track_id"]},
        "courses": [{**row, "course": course_map.get(str(row["course_id"]))} for row in rows if str(row["course_id"]) in course_map],
    }


@router.get("/api/cohort-learning/me/courses/{course_id}/lessons")
def my_cohort_course_lessons(course_id: str, user: CurrentUser = Depends(get_current_user)):
    _, member = _active_cohort_member(user)
    assignment_result = (
        supabase.table("cohort_member_course_assignments")
        .select("id,course_id,status")
        .eq("cohort_member_id", member["id"])
        .eq("course_id", course_id)
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not assignment_result.data:
        raise HTTPException(403, "This course has not been assigned to you.")
    assignment = assignment_result.data[0]
    allowed = (
        supabase.table("cohort_member_lesson_assignments")
        .select("lesson_id")
        .eq("course_assignment_id", assignment["id"])
        .eq("status", "active")
        .execute()
    ).data or []
    lesson_ids = [str(row["lesson_id"]) for row in allowed]
    if not lesson_ids:
        return {"success": True, "lessons": []}
    lessons = (
        supabase.table("learnora_lessons")
        .select("id,module_id,title,slug,description,order_index,lesson_type,duration_minutes,is_preview,status")
        .in_("id", lesson_ids)
        .eq("status", "published")
        .order("order_index")
        .execute()
    ).data or []
    module_ids = list({str(row["module_id"]) for row in lessons})
    modules = (
        supabase.table("course_modules")
        .select("id,title,order_index,course_id")
        .in_("id", module_ids)
        .eq("course_id", course_id)
        .execute()
    ).data or [] if module_ids else []
    module_map = {str(row["id"]): row for row in modules}
    return {"success": True, "lessons": [{**row, "module": module_map.get(str(row["module_id"]))} for row in lessons if str(row["module_id"]) in module_map]}


@router.get("/api/cohort-learning/me/courses/{course_id}/lessons/{lesson_id}")
def my_cohort_lesson_content(course_id: str, lesson_id: str, user: CurrentUser = Depends(get_current_user)):
    _, member = _active_cohort_member(user)
    assignment_result = (
        supabase.table("cohort_member_course_assignments")
        .select("id")
        .eq("cohort_member_id", member["id"])
        .eq("course_id", course_id)
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not assignment_result.data:
        raise HTTPException(403, "This course has not been assigned to you.")
    assignment_id = assignment_result.data[0]["id"]
    allowed = (
        supabase.table("cohort_member_lesson_assignments")
        .select("id")
        .eq("course_assignment_id", assignment_id)
        .eq("lesson_id", lesson_id)
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not allowed.data:
        raise HTTPException(403, "This lesson has not been assigned to you.")
    lesson_result = (
        supabase.table("learnora_lessons")
        .select("id,module_id,title,slug,description,order_index,lesson_type,content,duration_minutes,is_preview,status")
        .eq("id", lesson_id)
        .eq("status", "published")
        .limit(1)
        .execute()
    )
    if not lesson_result.data:
        raise HTTPException(404, "Published lesson not found.")
    lesson = lesson_result.data[0]
    module = (
        supabase.table("course_modules")
        .select("id,course_id,title")
        .eq("id", lesson["module_id"])
        .eq("course_id", course_id)
        .limit(1)
        .execute()
    )
    if not module.data:
        raise HTTPException(403, "Lesson does not belong to the assigned course.")
    videos = (
        supabase.table("lesson_videos")
        .select("*")
        .eq("lesson_id", lesson_id)
        .eq("status", "ready")
        .order("created_at", desc=True)
        .execute()
    ).data or []
    videos = _sign_lesson_assets(videos)
    return {"success": True, "lesson": lesson, "module": module.data[0], "videos": videos}


class LessonProgressIn(BaseModel):
    progress_percent: int = Field(default=0, ge=0, le=100)
    completed: bool = False
    last_position_seconds: int = Field(default=0, ge=0)


def _active_course_assignment(user: CurrentUser, course_id: str) -> tuple[dict, dict]:
    account, member = _active_cohort_member(user)
    result = (
        supabase.table("cohort_member_course_assignments")
        .select("id,course_id,status")
        .eq("cohort_member_id", member["id"])
        .eq("course_id", course_id)
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(403, "This course has not been assigned to you.")
    return account, result.data[0]


@router.get("/api/cohort-learning/me/courses/{course_id}/progress")
def my_cohort_course_progress(course_id: str, user: CurrentUser = Depends(get_current_user)):
    account, assignment = _active_course_assignment(user, course_id)
    rows = (
        supabase.table("cohort_account_lesson_progress")
        .select("lesson_id,progress_percent,completed,last_position_seconds,first_started_at,last_accessed_at,completed_at,updated_at")
        .eq("cohort_account_id", str(account["id"]))
        .eq("course_assignment_id", str(assignment["id"]))
        .order("updated_at", desc=True)
        .execute()
    ).data or []
    return {"success": True, "course_id": course_id, "progress": rows}


@router.put("/api/cohort-learning/me/courses/{course_id}/lessons/{lesson_id}/progress")
def update_my_cohort_lesson_progress(
    course_id: str,
    lesson_id: str,
    body: LessonProgressIn,
    user: CurrentUser = Depends(get_current_user),
):
    account, assignment = _active_course_assignment(user, course_id)
    member = _active_cohort_member(user)[1]
    allowed = (
        supabase.table("cohort_member_lesson_assignments")
        .select("id")
        .eq("course_assignment_id", str(assignment["id"]))
        .eq("lesson_id", lesson_id)
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    if not allowed.data:
        raise HTTPException(403, "This lesson has not been assigned to you.")

    existing = (
        supabase.table("cohort_account_lesson_progress")
        .select("completed")
        .eq("cohort_account_id", str(account["id"]))
        .eq("lesson_id", lesson_id)
        .limit(1)
        .execute()
    ).data or []
    was_completed = bool(existing and existing[0].get("completed"))
    completed = bool(body.completed or body.progress_percent == 100 or was_completed)
    progress_percent = 100 if completed else body.progress_percent
    now = datetime.now(timezone.utc).isoformat()
    payload = {
        "cohort_account_id": str(account["id"]),
        "cohort_member_id": str(member["id"]),
        "cohort_id": str(account["cohort_id"]),
        "course_assignment_id": str(assignment["id"]),
        "lesson_id": lesson_id,
        "progress_percent": progress_percent,
        "completed": completed,
        "last_position_seconds": body.last_position_seconds,
        "last_accessed_at": now,
        "updated_at": now,
    }
    try:
        result = supabase.table("cohort_account_lesson_progress").upsert(
            payload, on_conflict="cohort_account_id,lesson_id"
        ).execute()
    except Exception:
        raise HTTPException(409, "Progress could not be saved. Please retry.")
    if not result.data:
        raise HTTPException(500, "Progress could not be saved.")
    if completed:
        if not was_completed:
            _record_learning_day(user, "lesson_completed")
        _notify_cohort_member(
            str(member.get("user_id")) if member.get("user_id") else None,
            f"cohort-lesson-completed:{assignment['id']}:{lesson_id}",
            "Lesson completed",
            "You completed an assigned lesson.",
        )
    return {"success": True, "progress": result.data[0]}


def _load_instructor_track_rosters(
    tutor_user_id: str,
    active_org_map: dict[str, dict[str, Any]],
) -> tuple[set[tuple[str, str]], list[dict[str, Any]]]:
    """Load active track rosters only for tracks explicitly assigned to this tutor."""
    if not active_org_map:
        return set(), []

    tutor_rows = supabase.table("cohort_track_tutor_assignments").select(
        "id,organisation_id,cohort_id,track_id,assigned_at"
    ).eq("tutor_user_id", tutor_user_id).eq("status", "active").in_(
        "organisation_id", list(active_org_map)
    ).execute().data or []
    if not tutor_rows:
        return set(), []

    cohort_ids = list({str(row["cohort_id"]) for row in tutor_rows if row.get("cohort_id")})
    track_ids = list({str(row["track_id"]) for row in tutor_rows if row.get("track_id")})
    cohorts = supabase.table("cohorts").select(
        "id,name,organisation_id,status,start_date,end_date"
    ).in_("id", cohort_ids).in_(
        "organisation_id", list(active_org_map)
    ).in_("status", ["draft", "upcoming", "active"]).execute().data or [] if cohort_ids else []
    cohort_map = {str(row["id"]): row for row in cohorts}
    tracks = supabase.table("learnora_tracks").select(
        "id,name,slug"
    ).in_("id", track_ids).eq("status", "active").execute().data or [] if track_ids else []
    track_map = {str(row["id"]): row for row in tracks}
    options = supabase.table("cohort_track_options").select(
        "cohort_id,track_id"
    ).in_("cohort_id", cohort_ids).in_("track_id", track_ids).eq(
        "status", "active"
    ).execute().data or [] if cohort_ids and track_ids else []
    valid_pairs = {
        (str(row.get("cohort_id")), str(row.get("track_id")))
        for row in options
        if str(row.get("cohort_id")) in cohort_map and str(row.get("track_id")) in track_map
    }
    if not valid_pairs:
        return set(), []

    valid_cohort_ids = list({cohort_id for cohort_id, _track_id in valid_pairs})
    valid_track_ids = list({track_id for _cohort_id, track_id in valid_pairs})
    track_courses = supabase.table("cohort_track_courses").select(
        "cohort_id,track_id,course_id"
    ).in_("cohort_id", valid_cohort_ids).in_("track_id", valid_track_ids).eq(
        "status", "active"
    ).execute().data or []
    course_ids = list({str(row["course_id"]) for row in track_courses if row.get("course_id")})
    courses = supabase.table("learnora_courses").select(
        "id,title,slug,estimated_hours"
    ).in_("id", course_ids).eq("status", "published").execute().data or [] if course_ids else []
    course_map = {str(row["id"]): row for row in courses}
    course_pairs: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for row in track_courses:
        pair = (str(row.get("cohort_id")), str(row.get("track_id")))
        course = course_map.get(str(row.get("course_id")))
        if pair in valid_pairs and course:
            course_pairs.setdefault(pair, []).append(course)

    members = supabase.table("cohort_members").select(
        "id,cohort_id,track_id,cohort_account_id,user_id,status"
    ).in_("cohort_id", valid_cohort_ids).in_("track_id", valid_track_ids).eq(
        "status", "active"
    ).execute().data or []
    members_by_pair: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for member in members:
        pair = (str(member.get("cohort_id")), str(member.get("track_id")))
        if pair in valid_pairs:
            members_by_pair.setdefault(pair, []).append(member)

    account_ids = list({
        str(member["cohort_account_id"])
        for member in members
        if member.get("cohort_account_id")
    })
    accounts = supabase.table("cohort_accounts").select(
        "id,first_name,last_name,username,status"
    ).in_("id", account_ids).eq("status", "active").execute().data or [] if account_ids else []
    account_map = {str(row["id"]): row for row in accounts}
    user_ids = list({
        str(member["user_id"])
        for member in members
        if member.get("user_id") and not member.get("cohort_account_id")
    })
    users = supabase.table("users").select("id,name").in_("id", user_ids).execute().data or [] if user_ids else []
    user_map = {str(row["id"]): row for row in users}

    rosters = []
    for tutor_row in tutor_rows:
        cohort_id = str(tutor_row.get("cohort_id") or "")
        track_id = str(tutor_row.get("track_id") or "")
        pair = (cohort_id, track_id)
        cohort = cohort_map.get(cohort_id)
        track = track_map.get(track_id)
        if not cohort or not track or pair not in valid_pairs:
            continue
        learner_rows = []
        for member in members_by_pair.get(pair, []):
            account = account_map.get(str(member.get("cohort_account_id"))) if member.get("cohort_account_id") else None
            linked_user = user_map.get(str(member.get("user_id"))) if member.get("user_id") else None
            if member.get("cohort_account_id") and not account:
                continue
            if not account and not linked_user:
                continue
            learner_rows.append({
                "member_id": str(member["id"]),
                "name": (
                    f"{account.get('first_name', '')} {account.get('last_name', '')}".strip()
                    if account else str((linked_user or {}).get("name") or "Learner")
                ),
                "username": account.get("username") if account else None,
            })
        roster_courses = course_pairs.get(pair, [])
        organisation = active_org_map.get(str(cohort.get("organisation_id"))) or {}
        rosters.append({
            "assignment_id": str(tutor_row["id"]),
            "assigned_at": tutor_row.get("assigned_at"),
            "organisation_name": organisation.get("name"),
            "cohort": {
                "id": cohort_id,
                "name": cohort.get("name") or "Cohort",
                "status": cohort.get("status"),
                "start_date": cohort.get("start_date"),
                "end_date": cohort.get("end_date"),
            },
            "track": {
                "id": track_id,
                "name": track.get("name") or "Track",
                "slug": track.get("slug"),
            },
            "course_count": len(roster_courses),
            "courses": [{
                "id": str(course["id"]),
                "title": course.get("title") or "Course",
                "slug": course.get("slug"),
                "estimated_hours": course.get("estimated_hours"),
            } for course in roster_courses],
            "learner_count": len(learner_rows),
            "learners": learner_rows,
        })
    return valid_pairs, rosters


@router.get("/api/instructor/me/assignments")
def my_instructor_assignments(user: CurrentUser = Depends(get_current_user)):
    """Return assigned-track rosters and permitted course-level progress for this instructor."""
    if not user.id or user.account_type == "cohort":
        raise HTTPException(403, "This workspace is only available to organisation instructors.")

    membership_rows = (
        supabase.table("organisation_members")
        .select("organisation_id,role,status")
        .eq("user_id", str(user.id))
        .eq("status", "active")
        .execute()
    ).data or []
    instructor_org_ids = {
        str(row["organisation_id"])
        for row in membership_rows
        if row.get("role") == "instructor" and row.get("organisation_id")
    }
    if not instructor_org_ids:
        raise HTTPException(403, "You do not have an active instructor membership.")

    active_organisations = (
        supabase.table("organisations")
        .select("id,name,is_active")
        .in_("id", list(instructor_org_ids))
        .eq("is_active", True)
        .execute()
    ).data or []
    active_org_map = {
        str(row["id"]): row
        for row in active_organisations
        if row.get("is_active")
    }
    if not active_org_map:
        return {"success": True, "assignments": [], "track_assignments": []}

    valid_track_pairs, track_assignments = _load_instructor_track_rosters(
        str(user.id), active_org_map
    )

    legacy_assigned_rows = (
        supabase.table("cohort_member_course_assignments")
        .select("id,cohort_member_id,cohort_id,track_id,course_id,status,assigned_at,updated_at")
        .eq("tutor_user_id", str(user.id))
        .eq("status", "active")
        .order("assigned_at", desc=True)
        .execute()
    ).data or []

    track_assigned_rows = []
    if valid_track_pairs:
        assigned_cohort_ids = list({cohort_id for cohort_id, _track_id in valid_track_pairs})
        assigned_track_ids = list({track_id for _cohort_id, track_id in valid_track_pairs})
        track_assigned_rows = (
            supabase.table("cohort_member_course_assignments")
            .select("id,cohort_member_id,cohort_id,track_id,course_id,status,assigned_at,updated_at")
            .in_("cohort_id", assigned_cohort_ids)
            .in_("track_id", assigned_track_ids)
            .eq("status", "active")
            .execute()
        ).data or []
        track_assigned_rows = [
            row for row in track_assigned_rows
            if (str(row.get("cohort_id")), str(row.get("track_id"))) in valid_track_pairs
        ]

    assigned_by_id = {
        str(row["id"]): row
        for row in [*legacy_assigned_rows, *track_assigned_rows]
        if row.get("id")
    }
    assigned_rows = list(assigned_by_id.values())
    if not assigned_rows:
        return {"success": True, "assignments": [], "track_assignments": track_assignments}

    cohort_ids = list({str(row["cohort_id"]) for row in assigned_rows if row.get("cohort_id")})
    cohorts = (
        supabase.table("cohorts")
        .select("id,name,organisation_id,status,start_date,end_date")
        .in_("id", cohort_ids)
        .execute()
    ).data or [] if cohort_ids else []
    cohort_map = {
        str(row["id"]): row
        for row in cohorts
        if str(row.get("organisation_id")) in active_org_map
        and row.get("status") in {"draft", "upcoming", "active"}
    }

    member_ids = list({
        str(row["cohort_member_id"])
        for row in assigned_rows
        if row.get("cohort_member_id") and str(row.get("cohort_id")) in cohort_map
    })
    members = (
        supabase.table("cohort_members")
        .select("id,cohort_id,cohort_account_id,user_id,status")
        .in_("id", member_ids)
        .eq("status", "active")
        .execute()
    ).data or [] if member_ids else []
    member_map = {
        str(row["id"]): row
        for row in members
        if str(row.get("cohort_id")) in cohort_map
    }

    account_ids = list({
        str(row["cohort_account_id"])
        for row in members
        if row.get("cohort_account_id")
    })
    accounts = (
        supabase.table("cohort_accounts")
        .select("id,first_name,last_name,username,status")
        .in_("id", account_ids)
        .eq("status", "active")
        .execute()
    ).data or [] if account_ids else []
    account_map = {str(row["id"]): row for row in accounts}

    legacy_user_ids = list({
        str(row["user_id"])
        for row in members
        if row.get("user_id") and not row.get("cohort_account_id")
    })
    legacy_users = (
        supabase.table("users")
        .select("id,name")
        .in_("id", legacy_user_ids)
        .execute()
    ).data or [] if legacy_user_ids else []
    legacy_user_map = {str(row["id"]): row for row in legacy_users}

    course_ids = list({str(row["course_id"]) for row in assigned_rows if row.get("course_id")})
    courses = (
        supabase.table("learnora_courses")
        .select("id,title,slug,status,estimated_hours")
        .in_("id", course_ids)
        .eq("status", "published")
        .execute()
    ).data or [] if course_ids else []
    course_map = {str(row["id"]): row for row in courses}

    assignment_ids = [
        str(row["id"])
        for row in assigned_rows
        if str(row.get("cohort_id")) in cohort_map
        and str(row.get("cohort_member_id")) in member_map
        and str(row.get("course_id")) in course_map
    ]
    lesson_rows = (
        supabase.table("cohort_member_lesson_assignments")
        .select("course_assignment_id,lesson_id")
        .in_("course_assignment_id", assignment_ids)
        .eq("status", "active")
        .execute()
    ).data or [] if assignment_ids else []
    active_lessons_by_assignment = {}
    for lesson in lesson_rows:
        key = str(lesson["course_assignment_id"])
        lesson_id = str(lesson["lesson_id"])
        active_lessons_by_assignment.setdefault(key, set()).add(lesson_id)
    lesson_counts = {
        key: len(lesson_ids)
        for key, lesson_ids in active_lessons_by_assignment.items()
    }

    active_lesson_ids = list({
        lesson_id
        for lesson_ids in active_lessons_by_assignment.values()
        for lesson_id in lesson_ids
    })
    progress_rows = (
        supabase.table("cohort_account_lesson_progress")
        .select("course_assignment_id,lesson_id,progress_percent,completed")
        .in_("course_assignment_id", assignment_ids)
        .in_("lesson_id", active_lesson_ids)
        .execute()
    ).data or [] if assignment_ids and active_lesson_ids else []
    lesson_details = (
        supabase.table("learnora_lessons")
        .select("id,title,order_index,duration_minutes")
        .in_("id", active_lesson_ids)
        .execute()
    ).data or [] if active_lesson_ids else []
    lesson_map = {str(row["id"]): row for row in lesson_details}

    progress_by_assignment = {}
    progress_detail_by_assignment = {}
    for progress in progress_rows:
        key = str(progress.get("course_assignment_id") or "")
        lesson_id = str(progress.get("lesson_id") or "")
        if lesson_id not in active_lessons_by_assignment.get(key, set()):
            continue
        progress_entry = progress_by_assignment.setdefault(
            key, {"completed": set(), "in_progress": set()}
        )
        percent = max(0, min(100, int(progress.get("progress_percent") or 0)))
        completed = bool(progress.get("completed"))
        if completed:
            progress_entry["completed"].add(lesson_id)
            progress_entry["in_progress"].discard(lesson_id)
        elif percent > 0 and lesson_id not in progress_entry["completed"]:
            progress_entry["in_progress"].add(lesson_id)
        details = progress_detail_by_assignment.setdefault(key, {})
        previous = details.get(lesson_id, {"progress_percent": 0, "completed": False})
        is_completed = completed or bool(previous["completed"])
        details[lesson_id] = {
            # A completed lesson is always represented as 100%, even if an
            # older or duplicate progress row contains a stale lower percentage.
            "progress_percent": 100 if is_completed else max(percent, int(previous["progress_percent"])),
            "completed": is_completed,
        }

    assignments = []
    for row in assigned_rows:
        cohort = cohort_map.get(str(row.get("cohort_id")))
        member = member_map.get(str(row.get("cohort_member_id")))
        course = course_map.get(str(row.get("course_id")))
        if not cohort or not member or not course:
            continue
        account = account_map.get(str(member.get("cohort_account_id"))) if member.get("cohort_account_id") else None
        legacy_user = legacy_user_map.get(str(member.get("user_id"))) if member.get("user_id") else None
        if member.get("cohort_account_id") and not account:
            continue
        if not account and not legacy_user:
            # Do not display stale assignments whose learner identity no longer exists.
            continue
        learner_name = (
            f"{account.get('first_name', '')} {account.get('last_name', '')}".strip()
            if account else str((legacy_user or {}).get("name") or "Learner")
        )
        assignments.append({
            "id": str(row["id"]),
            "assigned_at": row.get("assigned_at"),
            "updated_at": row.get("updated_at"),
            "cohort": {
                "id": str(cohort["id"]),
                "name": cohort.get("name") or "Cohort",
                "status": cohort.get("status"),
                "start_date": cohort.get("start_date"),
                "end_date": cohort.get("end_date"),
                "organisation_name": active_org_map[str(cohort["organisation_id"])].get("name"),
            },
            "learner": {
                "member_id": str(member["id"]),
                "name": learner_name,
                "username": account.get("username") if account else None,
            },
            "course": {
                "id": str(course["id"]),
                "title": course.get("title") or "Assigned course",
                "slug": course.get("slug"),
                "estimated_hours": course.get("estimated_hours"),
            },
            "assigned_lesson_count": lesson_counts.get(str(row["id"]), 0),
            "completed_lesson_count": len(progress_by_assignment.get(str(row["id"]), {}).get("completed", set())),
            "in_progress_lesson_count": len(progress_by_assignment.get(str(row["id"]), {}).get("in_progress", set())),
            "completion_percent": round(
                100 * len(progress_by_assignment.get(str(row["id"]), {}).get("completed", set()))
                / lesson_counts[str(row["id"])]
            ) if lesson_counts.get(str(row["id"]), 0) else 0,
            "lesson_progress": [
                {
                    "lesson_id": lesson_id,
                    "title": lesson_map.get(lesson_id, {}).get("title") or "Assigned lesson",
                    "order_index": lesson_map.get(lesson_id, {}).get("order_index"),
                    "duration_minutes": lesson_map.get(lesson_id, {}).get("duration_minutes"),
                    "progress_percent": int(progress_detail_by_assignment.get(str(row["id"]), {}).get(lesson_id, {}).get("progress_percent", 0)),
                    "completed": bool(progress_detail_by_assignment.get(str(row["id"]), {}).get(lesson_id, {}).get("completed", False)),
                    "status": "completed" if progress_detail_by_assignment.get(str(row["id"]), {}).get(lesson_id, {}).get("completed", False) else ("in_progress" if int(progress_detail_by_assignment.get(str(row["id"]), {}).get(lesson_id, {}).get("progress_percent", 0)) > 0 else "not_started"),
                }
                for lesson_id in sorted(
                    active_lessons_by_assignment.get(str(row["id"]), set()),
                    key=lambda lesson_id: (
                        lesson_map.get(lesson_id, {}).get("order_index") is None,
                        lesson_map.get(lesson_id, {}).get("order_index") or 0,
                        lesson_map.get(lesson_id, {}).get("title") or "",
                    ),
                )
            ],
        })
    return {"success": True, "assignments": assignments, "track_assignments": track_assignments}
