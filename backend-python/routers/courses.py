import logging
"""
Learnora ME — Course Management API

Course architecture:

    Learnora Course

          │

          ├── ownership = learnora
          │       └── organisation_id = NULL
          │
          └── ownership = organisation
                  └── organisation_id = owning organisation

    Course access is handled separately through:

        course_access

This means course ownership and course availability are
deliberately separate concepts.

Examples:

    Learnora-owned course

        ↓

    assigned to an organisation

        ↓

    assigned to another organisation later

No course duplication is required.
"""

from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from .auth import CurrentUser, get_current_user, supabase
from services.capacity import ensure_org_capacity
from services.free_access import free_access_mode_enabled, is_individual_learner
from services.audit import audit
from services.notification_service import notify_course_published, notify_course_updated
from services.course_certification import assert_course_certification_ready

from .permissions import (
    PermissionContext,
    assert_instructor_course_scope,
    instructor_assigned_course_ids,
    require_permission,
)


def _notify_course_enrolment(user_id: str, course_id: str, course_title: str, event_key: str) -> bool:
    try:
        from services.notification_service import create_learner_notification
        return bool(create_learner_notification(
            user_id=str(user_id),
            event_key=event_key,
            notification_type="course_enrolled",
            title="You have a new course",
            body=f"You are now enrolled in {course_title}.",
            action_url=f"/courses/{course_id}",
            data={"course_id": str(course_id)},
        ))
    except Exception:
        log.warning("Could not notify learner about Programme Course enrolment")
        return False


log = logging.getLogger("courses")

router = APIRouter(
    prefix="/api/courses",
    tags=["Courses"],
)


# ============================================================
# CONSTANTS
# ============================================================

COURSE_STATUSES = {
    "draft",
    "published",
    "archived",
}

COURSE_OWNERSHIPS = {
    "learnora",
    "organisation",
    "creator",
}

COURSE_LEVELS = {
    "beginner",
    "intermediate",
    "advanced",
    "mixed",
}


def _require_individual_self_enrolment(user: CurrentUser) -> None:
    """Reject public self-enrolment for every organisation/cohort identity.

    The JWT organisation context is not the sole source of truth: resolve
    active memberships from the database so a missing/stale claim cannot
    turn an assigned learner into an individual self-enroller.
    """
    if not is_individual_learner(
        user.role,
        user.account_type,
        getattr(user, "organisation_id", None),
    ):
        raise HTTPException(403, "Only individual learner accounts can self-enrol in public courses.")

    try:
        organisation_memberships = (
            supabase.table("organisation_members")
            .select("id")
            .eq("user_id", str(user.id))
            .in_("role", ["learner", "member"])
            .eq("status", "active")
            .limit(1)
            .execute()
        ).data or []
        cohort_memberships = (
            supabase.table("cohort_members")
            .select("id")
            .eq("user_id", str(user.id))
            .eq("status", "active")
            .limit(1)
            .execute()
        ).data or []
    except Exception as exc:
        pass
        raise HTTPException(503, "Learner access could not be verified. Please retry.") from None

    if organisation_memberships or cohort_memberships:
        raise HTTPException(403, "Assigned learners must use courses provided by their organisation or cohort.")


# ============================================================
# MODELS
# ============================================================

class CreateCourse(BaseModel):
    title: str = Field(
        min_length=1,
        max_length=200,
    )

    slug: str = Field(
        min_length=1,
        max_length=200,
    )

    short_description: Optional[str] = None
    description: Optional[str] = None

    level: Optional[str] = None
    track: Optional[str] = Field(default=None, max_length=120)
    topics: list[str] = Field(default_factory=list)

    status: str = "draft"
    ownership: str = "learnora"

    organisation_id: Optional[UUID] = None

    thumbnail_url: Optional[str] = None

    estimated_hours: Optional[float] = Field(
        default=None,
        ge=0,
    )

    settings: dict = Field(
        default_factory=dict,
    )


class CourseProgrammeAssignment(BaseModel):
    programme_id: UUID


class UpdateCourse(BaseModel):
    title: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=200,
    )

    slug: Optional[str] = Field(
        default=None,
        min_length=1,
        max_length=200,
    )

    short_description: Optional[str] = None
    description: Optional[str] = None
    level: Optional[str] = None
    track: Optional[str] = Field(default=None, max_length=120)
    topics: Optional[list[str]] = None
    status: Optional[str] = None
    thumbnail_url: Optional[str] = None

    estimated_hours: Optional[float] = Field(
        default=None,
        ge=0,
    )

    settings: Optional[dict] = None


# ============================================================
# VALIDATION HELPERS
# ============================================================

def _normalise_slug(slug: str) -> str:
    """
    Normalise a course slug.

    We keep this intentionally simple for now rather than
    introducing a slugification dependency.
    """

    return (
        slug.strip()
        .lower()
        .replace(" ", "-")
    )


def _validate_status(status: str) -> str:
    status = status.strip().lower()

    if status not in COURSE_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=(
                "Invalid course status. "
                "Allowed values: draft, published, archived."
            ),
        )

    return status


def _validate_ownership(ownership: str) -> str:
    ownership = ownership.strip().lower()

    if ownership not in COURSE_OWNERSHIPS:
        raise HTTPException(
            status_code=400,
            detail=(
                "Invalid course ownership. "
                "Allowed values: learnora, organisation."
            ),
        )

    return ownership


def _require_learnora_ownership_authority(
    context: PermissionContext,
) -> None:
    """Only designated platform content administrators may create global courses."""
    allowed_platform_roles = {"super_admin", "platform_admin", "content_admin"}
    if not allowed_platform_roles.intersection(context.platform_roles):
        raise HTTPException(
            status_code=403,
            detail="Only authorised Learnora platform content administrators can create Learnora-owned courses.",
        )


def _require_draft_course_creation(status: str) -> None:
    """Course creation must never publish as a side effect."""
    if status != "draft":
        raise HTTPException(
            status_code=409,
            detail="Courses must be created as drafts. Use the dedicated publish action after review.",
        )


def _reject_direct_course_publication(status: Optional[str]) -> None:
    """Publishing must use the separately permissioned publish endpoint."""
    if status == "published":
        raise HTTPException(
            status_code=403,
            detail="Course publication requires the dedicated publish action.",
        )


def _validate_level(
    level: Optional[str],
) -> Optional[str]:

    if level is None:
        return None

    level = level.strip().lower()

    if level not in COURSE_LEVELS:
        raise HTTPException(
            status_code=400,
            detail=(
                "Invalid course level. "
                "Allowed values: beginner, intermediate, "
                "advanced, mixed."
            ),
        )

    return level


# ============================================================
# CREATOR HELPERS
# ============================================================

def _get_creator_uuid(
    context: PermissionContext,
) -> Optional[str]:
    """
    Return the authenticated actor's UUID when available.

    Learnora currently has two identity systems:

    1. users
       - UUID-based

    2. admins
       - legacy integer IDs

    learnora_courses.created_by is UUID-based.

    Therefore an admin account whose legacy ID is an integer
    cannot safely be written into created_by.

    Until the unified actor/audit model is introduced,
    admin-created courses leave created_by as NULL.
    """

    user_id = getattr(
        context.user,
        "id",
        None,
    )

    if user_id is None:
        return None

    try:
        return str(UUID(str(user_id)))
    except (ValueError, TypeError, AttributeError):
        return None


# ============================================================
# DATABASE HELPERS
# ============================================================

def _get_course(
    course_id: str,
):
    result = (
        supabase
        .table("learnora_courses")
        .select(
            "id,"
            "organisation_id,"
            "title,"
            "slug,"
            "short_description,"
            "description,"
            "level,"
            "status,"
            "ownership,"
            "thumbnail_url,"
            "estimated_hours,"
            "settings,"
            "created_by,"
            "created_at,"
            "updated_at"
        )
        .eq(
            "id",
            course_id,
        )
        .maybe_single()
        .execute()
    )

    return result.data


def _get_organisation(
    organisation_id: str,
):
    result = (
        supabase
        .table("organisations")
        .select(
            "id,"
            "name,"
            "slug,"
            "is_active"
        )
        .eq(
            "id",
            organisation_id,
        )
        .maybe_single()
        .execute()
    )

    organisation = result.data

    if not organisation:
        raise HTTPException(
            status_code=404,
            detail="Organisation not found.",
        )

    if not organisation.get("is_active"):
        raise HTTPException(
            status_code=400,
            detail="Organisation is inactive.",
        )

    return organisation


def _check_course_slug_available(
    slug: str,
    organisation_id: Optional[str],
    exclude_course_id: Optional[str] = None,
):
    """
    Course slugs are unique within an organisation.

    Learnora-owned courses use organisation_id = NULL.
    """

    query = (
        supabase
        .table("learnora_courses")
        .select("id")
        .eq(
            "slug",
            slug,
        )
    )

    if organisation_id is None:
        query = query.is_(
            "organisation_id",
            "null",
        )
    else:
        query = query.eq(
            "organisation_id",
            organisation_id,
        )

    result = query.execute()

    rows = result.data or []

    if exclude_course_id:
        rows = [
            row
            for row in rows
            if str(row["id"]) != str(exclude_course_id)
        ]

    if rows:
        raise HTTPException(
            status_code=409,
            detail=(
                "A course with this slug already exists "
                "in this scope."
            ),
        )


def _check_course_organisation_access(
    context: PermissionContext,
    organisation_id: Optional[str],
    course_id: Optional[str] = None,
    allow_assigned_global: bool = False,
):
    if context.is_platform_admin:
        return

    if not context.organisation_id:
        raise HTTPException(
            status_code=403,
            detail="You do not have access to an organisation.",
        )

    is_instructor = (context.organisation_role or "").strip().lower() == "instructor"
    if organisation_id is None:
        if not (is_instructor and allow_assigned_global and course_id):
            raise HTTPException(
                status_code=403,
                detail="You do not have access to this course.",
            )
    elif str(context.organisation_id) != str(organisation_id):
        raise HTTPException(
            status_code=403,
            detail="You do not have access to this organisation.",
        )

    if is_instructor:
        if not course_id:
            raise HTTPException(
                status_code=403,
                detail="Instructors can create courses only through an assigned track workflow.",
            )
        assert_instructor_course_scope(context, course_id)


# ============================================================
# LIST COURSES
# ============================================================

@router.get("")
def list_courses(
    organisation_id: Optional[UUID] = Query(
        default=None,
        description=(
            "Filter courses belonging to an organisation."
        ),
    ),

    status: Optional[str] = Query(
        default=None,
    ),

    ownership: Optional[str] = Query(
        default=None,
    ),

    context: PermissionContext = Depends(
        require_permission("courses.view")
    ),
):
    """
    List courses visible to the current user.

    Platform admins:
        Can view all courses.

    Organisation users:
        Can view their organisation's courses.

    Learnora-owned courses:
        Are visible to platform admins and can later be
        exposed through catalogue/access rules.
    """

    query = (
        supabase
        .table("learnora_courses")
        .select(
            "id,"
            "organisation_id,"
            "title,"
            "slug,"
            "short_description,"
            "description,"
            "level,"
            "status,"
            "ownership,"
            "thumbnail_url,"
            "estimated_hours,"
            "settings,"
            "created_by,"
            "created_at,"
            "updated_at"
        )
        .order(
            "created_at",
            desc=True,
        )
    )

    # --------------------------------------------------------
    # Organisation scope
    # --------------------------------------------------------

    is_instructor = (
        not context.is_platform_admin
        and (context.organisation_role or "").strip().lower() == "instructor"
    )
    if not context.is_platform_admin:

        if not context.organisation_id:
            raise HTTPException(
                status_code=403,
                detail=(
                    "You do not have access to an "
                    "organisation."
                ),
            )

        if not is_instructor:
            query = query.eq(
                "organisation_id",
                str(context.organisation_id),
            )

    elif organisation_id is not None:

        _get_organisation(
            str(organisation_id)
        )

        query = query.eq(
            "organisation_id",
            str(organisation_id),
        )

    # --------------------------------------------------------
    # Filters
    # --------------------------------------------------------

    if status is not None:
        status = _validate_status(status)

        query = query.eq(
            "status",
            status,
        )

    if ownership is not None:
        ownership = _validate_ownership(
            ownership
        )

        query = query.eq(
            "ownership",
            ownership,
        )

    if (
        not context.is_platform_admin
        and (context.organisation_role or "").strip().lower() == "instructor"
    ):
        allowed_course_ids = instructor_assigned_course_ids(context) or set()
        if not allowed_course_ids:
            return {"success": True, "count": 0, "courses": []}
        query = query.in_("id", sorted(allowed_course_ids))

    result = query.execute()

    courses = result.data or []

    return {
        "success": True,
        "count": len(courses),
        "courses": courses,
    }


# ============================================================
# GET COURSE
# ============================================================

@router.get("/{course_id}")
def get_course(
    course_id: UUID,

    context: PermissionContext = Depends(
        require_permission("courses.view")
    ),
):
    """
    Retrieve a single course.
    """

    course = _get_course(
        str(course_id)
    )

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Course not found.",
        )

    _check_course_organisation_access(
        context,
        course.get("organisation_id"),
        str(course_id),
        allow_assigned_global=True,
    )

    return {
        "success": True,
        "course": course,
    }


def _ensure_programme_enrolment(user_id: str, programme_id: str) -> tuple[dict, bool]:
    """Create or retain the learner's durable Programme-level enrolment."""
    existing = (
        supabase.table("learnora_programme_enrolments")
        .select("id,user_id,programme_id,status,enrolled_at,completed_at")
        .eq("user_id", user_id)
        .eq("programme_id", programme_id)
        .limit(1)
        .execute()
    ).data or []
    if existing:
        row = existing[0]
        if row.get("status") == "withdrawn":
            updated = (
                supabase.table("learnora_programme_enrolments")
                .update({
                    "status": "active",
                    "enrolled_at": datetime.now(timezone.utc).isoformat(),
                    "completed_at": None,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                })
                .eq("id", str(row["id"]))
                .eq("status", "withdrawn")
                .execute()
            ).data or []
            return (updated[0] if updated else row), bool(updated)
        return row, False

    now = datetime.now(timezone.utc).isoformat()
    try:
        inserted = (
            supabase.table("learnora_programme_enrolments")
            .insert({
                "user_id": user_id,
                "programme_id": programme_id,
                "status": "active",
                "enrolled_at": now,
            })
            .execute()
        ).data or []
        if inserted:
            return inserted[0], True
    except Exception:
        # A concurrent enrol request may have won the unique (user, programme)
        # race. Re-read before treating the write as a real failure.
        pass

    raced = (
        supabase.table("learnora_programme_enrolments")
        .select("id,user_id,programme_id,status,enrolled_at,completed_at")
        .eq("user_id", user_id)
        .eq("programme_id", programme_id)
        .limit(1)
        .execute()
    ).data or []
    if raced:
        return raced[0], False
    raise HTTPException(500, "Unable to save your Programme enrolment. Please retry.")


def _programme_course_is_eligible(course: dict) -> bool:
    """Only published global Learnora/approved Creator Courses receive learner access."""
    if (
        not course
        or course.get("status") != "published"
        or course.get("organisation_id") is not None
        or course.get("ownership") not in {"learnora", "creator"}
    ):
        return False
    if course.get("ownership") == "learnora":
        return True
    creator_id = course.get("creator_id")
    if not creator_id:
        return False
    creators = (
        supabase.table("learnora_creator_accounts")
        .select("id,status")
        .eq("id", str(creator_id))
        .in_("status", ["approved", "active"])
        .limit(1)
        .execute()
    ).data or []
    return bool(creators)


def _ensure_programme_course_enrolment(
    user_id: str,
    programme_id: str,
    course: dict,
) -> str:
    """Ensure one individual Course enrolment without resetting prior progress."""
    course_id = str(course["id"])
    existing_rows = (
        supabase.table("learnora_enrolments")
        .select("id,status,enrolled_at,completed_at")
        .eq("user_id", user_id)
        .eq("course_id", course_id)
        .is_("organisation_id", "null")
        .is_("cohort_id", "null")
        .limit(2)
        .execute()
    ).data or []
    if len(existing_rows) > 1:
        raise HTTPException(
            409,
            "Multiple individual enrolment records exist for a Course in this Programme. Contact Learnora support.",
        )

    if existing_rows:
        row = existing_rows[0]
        if row.get("status") in {"active", "completed"}:
            return "already_enrolled"
        if row.get("status") in {"invited", "suspended"}:
            return "restricted"
        if row.get("status") == "withdrawn":
            certificates = (
                supabase.table("certificates")
                .select("id,issued_at")
                .eq("user_id", user_id)
                .eq("course_id", course_id)
                .limit(1)
                .execute()
            ).data or []
            if row.get("completed_at") or certificates:
                completed_at = row.get("completed_at") or certificates[0].get("issued_at") or datetime.now(timezone.utc).isoformat()
                restored = (
                    supabase.table("learnora_enrolments")
                    .update({"status": "completed", "completed_at": completed_at})
                    .eq("id", str(row["id"]))
                    .eq("status", "withdrawn")
                    .execute()
                ).data or []
                return "restored_completed" if restored else "already_completed"
            now = datetime.now(timezone.utc).isoformat()
            updated = (
                supabase.table("learnora_enrolments")
                .update({
                    "status": "active",
                    "enrolled_at": now,
                    "completed_at": None,
                    "source_type": "programme_enrolment:" + programme_id,
                })
                .eq("id", str(row["id"]))
                .eq("status", "withdrawn")
                .execute()
            ).data or []
            return "reactivated" if updated else "already_enrolled"
        return "restricted"

    certificates = (
        supabase.table("certificates")
        .select("id,issued_at")
        .eq("user_id", user_id)
        .eq("course_id", course_id)
        .limit(1)
        .execute()
    ).data or []
    now = datetime.now(timezone.utc).isoformat()
    certificate = certificates[0] if certificates else None
    payload = {
        "user_id": user_id,
        "course_id": course_id,
        "organisation_id": None,
        "cohort_id": None,
        "status": "completed" if certificate else "active",
        "enrolled_at": (certificate.get("issued_at") or now) if certificate else now,
        "completed_at": (certificate.get("issued_at") or now) if certificate else None,
        "source_type": "certificate_restore" if certificate else "programme_enrolment:" + programme_id,
    }
    try:
        inserted = supabase.table("learnora_enrolments").insert(payload).execute()
        if inserted.data:
            return "restored_completed" if certificate else "enrolled"
    except Exception:
        # Resolve a concurrent insert using the existing unique learner/course key.
        raced = (
            supabase.table("learnora_enrolments")
            .select("id,status")
            .eq("user_id", user_id)
            .eq("course_id", course_id)
            .is_("organisation_id", "null")
            .is_("cohort_id", "null")
            .limit(1)
            .execute()
        ).data or []
        if raced:
            return "already_enrolled"
        raise HTTPException(500, "Unable to create a Course enrolment. Please retry.")
    raise HTTPException(500, "Unable to create a Course enrolment. Please retry.")


def _reconcile_published_programme_course(programme_id: str, course_id: str) -> dict:
    """Grant a newly published/attached Course to existing active Programme learners."""
    programmes = (
        supabase.table("learnora_catalogue_programmes")
        .select("id,status")
        .eq("id", programme_id)
        .eq("status", "published")
        .limit(1)
        .execute()
    ).data or []
    if not programmes:
        return {"processed": 0, "enrolled": 0, "notified": 0}

    links = (
        supabase.table("learnora_catalogue_programme_courses")
        .select("course_id")
        .eq("programme_id", programme_id)
        .eq("course_id", course_id)
        .limit(1)
        .execute()
    ).data or []
    if not links:
        return {"processed": 0, "enrolled": 0, "notified": 0}

    courses = (
        supabase.table("learnora_courses")
        .select("id,title,status,ownership,organisation_id,creator_id,settings")
        .eq("id", course_id)
        .limit(1)
        .execute()
    ).data or []
    course = courses[0] if courses else None
    if not _programme_course_is_eligible(course):
        return {"processed": 0, "enrolled": 0, "notified": 0}

    programme_learners = []
    offset = 0
    while True:
        batch = (
            supabase.table("learnora_programme_enrolments")
            .select("user_id")
            .eq("programme_id", programme_id)
            .eq("status", "active")
            .order("user_id")
            .range(offset, offset + 999)
            .execute()
        ).data or []
        programme_learners.extend(batch)
        if len(batch) < 1000:
            break
        offset += 1000

    enrolled = 0
    notified = 0
    for learner in programme_learners:
        user_id = str(learner.get("user_id") or "")
        if not user_id:
            continue
        result = _ensure_programme_course_enrolment(user_id, programme_id, course)
        if result in {"enrolled", "reactivated"}:
            enrolled += 1
            if _notify_course_enrolment(
                user_id,
                course_id,
                str(course.get("title") or "your Course"),
                "programme-course-enrolment:" + programme_id + ":" + course_id,
            ):
                notified += 1
    return {
        "processed": len(programme_learners),
        "enrolled": enrolled,
        "notified": notified,
    }


def _reconcile_programme_for_published_course(course_id: str) -> dict:
    """Reconcile the Course against its Programme after any publication path."""
    links = (
        supabase.table("learnora_catalogue_programme_courses")
        .select("programme_id")
        .eq("course_id", str(course_id))
        .limit(1)
        .execute()
    ).data or []
    if not links:
        return {"processed": 0, "enrolled": 0, "notified": 0}
    return _reconcile_published_programme_course(
        str(links[0]["programme_id"]), str(course_id)
    )


@router.get("/programmes/enrolments")
def list_programme_enrolments(
    user: CurrentUser = Depends(get_current_user),
):
    """Return all active or completed Programme enrolments for the signed-in individual learner."""
    _require_individual_self_enrolment(user)
    enrolments = (
        supabase.table("learnora_programme_enrolments")
        .select("programme_id")
        .eq("user_id", str(user.id))
        .in_("status", ["active", "completed"])
        .execute()
    ).data or []
    return {
        "success": True,
        "programme_ids": list(dict.fromkeys(
            str(row["programme_id"]) for row in enrolments if row.get("programme_id")
        )),
    }


@router.get("/programmes/{programme_id}/enrolment")
def get_programme_enrolment(
    programme_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    """Return the authenticated individual learner's Programme enrolment state."""
    _require_individual_self_enrolment(user)
    try:
        programme_id = str(UUID(programme_id))
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(404, "Programme not found.") from None

    programmes = (
        supabase.table("learnora_catalogue_programmes")
        .select("id,status")
        .eq("id", programme_id)
        .eq("status", "published")
        .limit(1)
        .execute()
    ).data or []
    if not programmes:
        raise HTTPException(404, "Published Learnora Programme not found.")

    enrolments = (
        supabase.table("learnora_programme_enrolments")
        .select("id,user_id,programme_id,status,enrolled_at,completed_at")
        .eq("user_id", str(user.id))
        .eq("programme_id", programme_id)
        .limit(1)
        .execute()
    ).data or []
    enrolment = enrolments[0] if enrolments else None
    return {
        "success": True,
        "programme_id": programme_id,
        "enrolled": bool(enrolment and enrolment.get("status") in {"active", "completed"}),
        "programme_enrolment": enrolment,
    }


@router.post("/programmes/{programme_id}/enrol", status_code=201)
def self_enrol_in_programme(
    programme_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    """Enrol an individual learner in a published Programme and its published Courses."""
    _require_individual_self_enrolment(user)
    try:
        programme_id = str(UUID(programme_id))
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(404, "Programme not found.") from None

    programme_rows = (
        supabase.table("learnora_catalogue_programmes")
        .select("id,title,status")
        .eq("id", programme_id)
        .eq("status", "published")
        .limit(1)
        .execute()
    ).data or []
    if not programme_rows:
        raise HTTPException(404, "Published Learnora Programme not found.")

    links = (
        supabase.table("learnora_catalogue_programme_courses")
        .select("course_id,order_index,required")
        .eq("programme_id", programme_id)
        .order("order_index")
        .execute()
    ).data or []
    if not links:
        raise HTTPException(409, "This Programme does not contain any Courses.")

    programme_enrolment, programme_created = _ensure_programme_enrolment(
        str(user.id), programme_id
    )
    course_ids = list(dict.fromkeys(
        str(row["course_id"]) for row in links if row.get("course_id")
    ))
    course_rows = (
        supabase.table("learnora_courses")
        .select("id,title,status,ownership,organisation_id,creator_id,settings")
        .in_("id", course_ids)
        .execute()
    ).data or [] if course_ids else []
    course_map = {str(row["id"]): row for row in course_rows}

    counts = {
        "enrolled": 0,
        "reactivated": 0,
        "already_enrolled": 0,
        "already_completed": 0,
        "restored_completed": 0,
        "restricted": 0,
        "not_yet_published": 0,
    }
    notifications_sent = 0
    for course_id in course_ids:
        course = course_map.get(course_id)
        if not course or course.get("status") != "published":
            counts["not_yet_published"] += 1
            continue
        if not _programme_course_is_eligible(course):
            counts["restricted"] += 1
            continue
        result = _ensure_programme_course_enrolment(
            str(user.id), programme_id, course
        )
        counts[result] = counts.get(result, 0) + 1
        if result in {"enrolled", "reactivated"}:
            if _notify_course_enrolment(
                str(user.id),
                course_id,
                str(course.get("title") or "your Course"),
                "programme-course-enrolment:" + programme_id + ":" + course_id,
            ):
                notifications_sent += 1

    return {
        "success": True,
        "programme_id": programme_id,
        "programme_enrolment": programme_enrolment,
        "programme_created": programme_created,
        "enrolled_courses": counts["enrolled"] + counts["reactivated"] + counts["already_enrolled"] + counts["already_completed"] + counts["restored_completed"],
        "new_enrolments": counts["enrolled"],
        "reactivated_enrolments": counts["reactivated"],
        "restored_completed_courses": counts["already_completed"] + counts["restored_completed"],
        "already_enrolled_courses": counts["already_enrolled"],
        "pending_courses": counts["not_yet_published"],
        "restricted_courses": counts["restricted"],
        "notifications_sent": notifications_sent,
        "course_ids": course_ids,
    }

# ============================================================
# CREATE COURSE
# ============================================================

@router.post("/{course_id}/enrol", status_code=201)
def self_enrol_in_free_course(
    course_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    """Enrol a learner in a published free course or the free-launch catalogue."""
    _require_individual_self_enrolment(user)

    course_result = (
        supabase.table("learnora_courses")
        .select("id,title,status,ownership,organisation_id,creator_id,settings")
        .eq("id", course_id)
        .limit(1)
        .execute()
    )
    if not course_result.data:
        raise HTTPException(404, "Course not found.")
    course = course_result.data[0]
    if course.get("status") != "published":
        raise HTTPException(409, "Only published courses can be enrolled in.")
    if course.get("ownership") == "organisation":
        raise HTTPException(403, "Organisation courses must be assigned through their authorised workspace.")
    if course.get("ownership") not in {"learnora", "creator"}:
        raise HTTPException(403, "This course cannot be self-enrolled.")
    if course.get("ownership") == "creator":
        creator = (
            supabase.table("learnora_creator_accounts")
            .select("id,status")
            .eq("id", course.get("creator_id"))
            .limit(1)
            .execute()
        ).data
        if not creator or creator[0].get("status") not in {"approved", "active"}:
            raise HTTPException(403, "This creator is not approved for course distribution.")
    settings = course.get("settings") or {}
    is_free = (
        (free_access_mode_enabled() and is_individual_learner(user.role, user.account_type, getattr(user, "organisation_id", None)) and course.get("ownership") == "learnora" and not course.get("organisation_id"))
        or settings.get("is_free") is True
        or settings.get("access_type") == "free"
        or settings.get("price") == 0
    )
    if not is_free:
        raise HTTPException(409, "This course does not have an explicit free-access policy. Contact Learnora for access.")

    existing = (
        supabase.table("learnora_enrolments")
        .select("id,status,enrolled_at,completed_at,organisation_id,cohort_id")
        .eq("user_id", str(user.id))
        .eq("course_id", course_id)
        .is_("organisation_id", "null")
        .is_("cohort_id", "null")
        .order("enrolled_at", desc=True)
        .limit(2)
        .execute()
    )
    existing_rows = existing.data or []
    if len(existing_rows) > 1:
        raise HTTPException(
            409,
            "Multiple individual enrolment records exist for this course. Contact Learnora support before continuing.",
        )
    if existing_rows:
        enrolment = existing_rows[0]
        enrolment_status = str(enrolment.get("status") or "").lower()
        if enrolment_status in {"active", "completed"}:
            if enrolment_status == "active":
                _notify_course_enrolment(
                    str(user.id),
                    course_id,
                    str(course.get("title") or "your course"),
                    f"course-enrolment:{enrolment['id']}:{enrolment.get('enrolled_at')}",
                )
            return {"success": True, "already_enrolled": True, "enrolment": enrolment}
        if enrolment_status != "withdrawn":
            raise HTTPException(
                409,
                "This course enrolment is not available for self-service reactivation. Contact Learnora support.",
            )
        prior_certificate = (
            supabase.table("certificates")
            .select("id")
            .eq("user_id", str(user.id))
            .eq("course_id", course_id)
            .limit(1)
            .execute()
        ).data or []
        if enrolment.get("completed_at") or prior_certificate:
            raise HTTPException(
                409,
                "You have already completed this course. Revisit your existing course access instead of registering again.",
            )

        now = datetime.now(timezone.utc).isoformat()
        reactivated = (
            supabase.table("learnora_enrolments")
            .update({
                "status": "active",
                "enrolled_at": now,
                "completed_at": None,
                "source_type": "self_enrolment",
            })
            .eq("id", str(enrolment["id"]))
            .eq("user_id", str(user.id))
            .eq("course_id", course_id)
            .eq("status", "withdrawn")
            .is_("organisation_id", "null")
            .is_("cohort_id", "null")
            .execute()
        )
        if not reactivated.data:
            raise HTTPException(409, "The course enrolment changed while you were rejoining. Refresh and try again.")
        _notify_course_enrolment(
            str(user.id),
            course_id,
            str(course.get("title") or "your course"),
            f"course-enrolment:{reactivated.data[0]['id']}:{reactivated.data[0].get('enrolled_at')}",
        )
        return {
            "success": True,
            "already_enrolled": False,
            "reactivated": True,
            "enrolment": reactivated.data[0],
        }

    prior_certificate = (
        supabase.table("certificates")
        .select("id,issued_at")
        .eq("user_id", str(user.id))
        .eq("course_id", course_id)
        .limit(1)
        .execute()
    ).data or []
    if prior_certificate:
        # Restore the learner's historical read access if an old enrolment row
        # is missing. This is not a new registration or a new certification.
        completed_at = prior_certificate[0].get("issued_at") or datetime.now(timezone.utc).isoformat()
        restored = (
            supabase.table("learnora_enrolments")
            .insert({
                "user_id": str(user.id),
                "course_id": course_id,
                "organisation_id": None,
                "cohort_id": None,
                "status": "completed",
                "enrolled_at": completed_at,
                "completed_at": completed_at,
                "source_type": "certificate_restore",
            })
            .execute()
        )
        if not restored.data:
            raise HTTPException(500, "Your previous course access could not be restored.")
        return {"success": True, "already_enrolled": True, "access_restored": True, "enrolment": restored.data[0]}

    now = datetime.now(timezone.utc).isoformat()
    inserted = (
        supabase.table("learnora_enrolments")
        .insert({
            "user_id": str(user.id),
            "course_id": course_id,
            "organisation_id": None,
            "cohort_id": None,
            "status": "active",
            "enrolled_at": now,
            "source_type": "self_enrolment",
        })
        .execute()
    )
    if not inserted.data:
        raise HTTPException(500, "Unable to create course enrolment.")
    _notify_course_enrolment(
        str(user.id),
        course_id,
        str(course.get("title") or "your course"),
        f"course-enrolment:{inserted.data[0]['id']}:{inserted.data[0].get('enrolled_at')}",
    )
    return {"success": True, "already_enrolled": False, "enrolment": inserted.data[0]}




@router.post("/tracks/{track_id}/enrol")
def self_enrol_in_track(
    track_id: str,
    user: CurrentUser = Depends(get_current_user),
):
    """Enrol an individual learner in every course of a published global track."""
    _require_individual_self_enrolment(user)
    try:
        track_id = str(UUID(track_id))
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(404, "Track not found.") from None

    track_result = (
        supabase.table("learnora_learning_paths")
        .select("id,name,status,owner_user_id,organisation_id")
        .eq("id", track_id)
        .is_("owner_user_id", "null")
        .is_("organisation_id", "null")
        .eq("status", "published")
        .limit(1)
        .execute()
    )
    if not track_result.data:
        raise HTTPException(404, "Published Learnora track not found.")

    links = (
        supabase.table("learnora_learning_path_courses")
        .select("course_id,order_index,required")
        .eq("path_id", track_id)
        .order("order_index")
        .execute()
    ).data or []
    if not links:
        raise HTTPException(409, "This track does not contain any courses.")

    course_ids = list(dict.fromkeys(
        str(row["course_id"]) for row in links if row.get("course_id")
    ))
    if not course_ids:
        raise HTTPException(409, "This track does not contain valid course links.")
    course_rows = (
        supabase.table("learnora_courses")
        .select("id,title,status,ownership,organisation_id,settings")
        .in_("id", course_ids)
        .execute()
    ).data or []
    course_map = {str(row["id"]): row for row in course_rows}

    missing_required = []
    enrolable_course_ids = []
    for link in links:
        course_id = str(link.get("course_id"))
        course = course_map.get(course_id)
        required = link.get("required") is not False
        if (
            not course
            or course.get("status") != "published"
            or course.get("ownership") != "learnora"
            or course.get("organisation_id") is not None
        ):
            if required:
                missing_required.append(course_id)
            continue
        settings = course.get("settings") or {}
        free_for_learner = (
            free_access_mode_enabled()
            or settings.get("is_free") is True
            or settings.get("access_type") == "free"
            or settings.get("price") == 0
        )
        if free_for_learner:
            enrolable_course_ids.append(course_id)
        elif required:
            missing_required.append(course_id)

    if missing_required:
        raise HTTPException(
            409,
            "Every required course in this public track must be published and available for free enrolment.",
        )
    if not enrolable_course_ids:
        raise HTTPException(409, "This track has no currently available courses.")

    existing = (
        supabase.table("learnora_enrolments")
        .select("id,course_id,status,enrolled_at,completed_at,source_type")
        .eq("user_id", str(user.id))
        .is_("organisation_id", "null")
        .is_("cohort_id", "null")
        .in_("course_id", enrolable_course_ids)
        .execute()
    ).data or []
    existing_by_course = {str(row.get("course_id")): row for row in existing}
    blocked = [
        row for row in existing
        if row.get("status") in {"invited", "suspended"}
    ]
    if blocked:
        raise HTTPException(409, "One or more course enrolments are invited or suspended and cannot be reactivated through public track enrolment.")
    now = datetime.now(timezone.utc).isoformat()
    reactivated_rows = []
    for row in existing:
        if row.get("status") == "withdrawn":
            updated = (
                supabase.table("learnora_enrolments")
                .update({
                    "status": "active",
                    "enrolled_at": now,
                    "completed_at": None,
                    "source_type": f"track_enrolment:{track_id}",
                })
                .eq("id", str(row["id"]))
                .is_("organisation_id", "null")
                .execute()
            )
            reactivated_rows.extend(updated.data or [])
    missing = [course_id for course_id in enrolable_course_ids if course_id not in existing_by_course]
    inserted_rows = []
    if missing:
        inserted = (
            supabase.table("learnora_enrolments")
            .insert([
                {
                    "user_id": str(user.id),
                    "course_id": course_id,
                    "organisation_id": None,
                    "cohort_id": None,
                    "status": "active",
                    "enrolled_at": now,
                    "source_type": f"track_enrolment:{track_id}",
                }
                for course_id in missing
            ])
            .execute()
        )
        if not inserted.data:
            raise HTTPException(500, "Unable to create the track course enrolments.")
        inserted_rows = inserted.data

    if inserted_rows or reactivated_rows:
        _notify_course_enrolment(
            str(user.id),
            track_id,
            str(track_result.data[0].get("name") or "your learning track"),
            f"track-enrolment:{track_id}:{now}",
        )

    return {
        "success": True,
        "track_id": track_id,
        "enrolled_courses": len(existing_by_course) + len(inserted_rows),
        "new_enrolments": len(inserted_rows),
        "reactivated_enrolments": len(reactivated_rows),
        "already_enrolled_courses": len(existing_by_course) - len(reactivated_rows),
        "course_ids": enrolable_course_ids,
    }

@router.post("")
def create_course(
    payload: CreateCourse,

    context: PermissionContext = Depends(
        require_permission("courses.create")
    ),
):
    """
    Create a new course.

    Learnora-owned:
        organisation_id must be NULL.

    Organisation-owned:
        organisation_id must identify an organisation
        the caller is allowed to manage.
    """

    ownership = _validate_ownership(
        payload.ownership
    )

    status = _validate_status(
        payload.status
    )
    _require_draft_course_creation(status)

    level = _validate_level(
        payload.level
    )

    slug = _normalise_slug(
        payload.slug
    )

    if not slug:
        raise HTTPException(
            status_code=400,
            detail="Course slug cannot be empty.",
        )

    organisation_id = (
        str(payload.organisation_id)
        if payload.organisation_id
        else None
    )

    # --------------------------------------------------------
    # Ownership rules
    # --------------------------------------------------------

    if ownership == "learnora":
        _require_learnora_ownership_authority(context)

        if organisation_id is not None:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Learnora-owned courses cannot have "
                    "an organisation_id."
                ),
            )

    elif ownership == "organisation":

        if organisation_id is None:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Organisation-owned courses must "
                    "specify an organisation_id."
                ),
            )

        _get_organisation(
            organisation_id
        )

        ensure_org_capacity(organisation_id,"courses",1)

        _check_course_organisation_access(
            context,
            organisation_id,
        )

    # --------------------------------------------------------
    # Slug
    # --------------------------------------------------------

    _check_course_slug_available(
        slug=slug,
        organisation_id=organisation_id,
    )

    # --------------------------------------------------------
    # Creator
    # --------------------------------------------------------

    creator_uuid = _get_creator_uuid(
        context
    )

    # --------------------------------------------------------
    # Create
    # --------------------------------------------------------

    course_settings = dict(payload.settings or {})
    if payload.track and payload.track.strip():
        course_settings["track"] = payload.track.strip()
    if payload.topics:
        course_settings["topics"] = [item.strip() for item in payload.topics if item.strip()][:30]

    insert_data = {
        "organisation_id": organisation_id,
        "title": payload.title.strip(),
        "slug": slug,
        "short_description": payload.short_description,
        "description": payload.description,
        "level": level,
        "status": status,
        "ownership": ownership,
        "thumbnail_url": payload.thumbnail_url,
        "estimated_hours": payload.estimated_hours,
        "settings": course_settings,
        "created_by": creator_uuid,
    }

    try:

        result = (
            supabase
            .table("learnora_courses")
            .insert(insert_data)
            .execute()
        )

    except Exception:
        log.warning("Course creation failed")
        raise HTTPException(
            status_code=400,
            detail="Course creation failed. Please try again.",
        )

    course = (
        result.data[0]
        if result.data
        else None
    )

    if not course:
        raise HTTPException(
            status_code=500,
            detail="Failed to create course.",
        )

    if course.get("status") == "published":
        notify_course_published(course)

    return {
        "success": True,
        "message": "Course created successfully.",
        "course": course,
    }


# ============================================================
# UPDATE COURSE
# ============================================================

@router.patch("/{course_id}")
def update_course(
    course_id: UUID,

    payload: UpdateCourse,

    context: PermissionContext = Depends(
        require_permission("courses.update")
    ),
):
    """
    Update course metadata.
    """

    course = _get_course(
        str(course_id)
    )

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Course not found.",
        )

    _check_course_organisation_access(
        context,
        course.get("organisation_id"),
        str(course_id),
    )

    updates = {}

    if payload.title is not None:
        updates["title"] = payload.title.strip()

    if payload.slug is not None:

        slug = _normalise_slug(
            payload.slug
        )

        if not slug:
            raise HTTPException(
                status_code=400,
                detail="Course slug cannot be empty.",
            )

        _check_course_slug_available(
            slug=slug,
            organisation_id=course.get(
                "organisation_id"
            ),
            exclude_course_id=str(course_id),
        )

        updates["slug"] = slug

    if payload.short_description is not None:
        updates["short_description"] = (
            payload.short_description
        )

    if payload.description is not None:
        updates["description"] = (
            payload.description
        )

    if payload.level is not None:
        updates["level"] = _validate_level(
            payload.level
        )

    settings_update = dict(updates.get("settings", course.get("settings") or {}))
    if payload.track is not None:
        if payload.track.strip():
            settings_update["track"] = payload.track.strip()
        else:
            settings_update.pop("track", None)
        updates["settings"] = settings_update

    if payload.topics is not None:
        settings_update = dict(updates.get("settings", course.get("settings") or {}))
        settings_update["topics"] = [item.strip() for item in payload.topics if item.strip()][:30]
        updates["settings"] = settings_update

    if payload.status is not None:
        requested_status = _validate_status(payload.status)
        _reject_direct_course_publication(requested_status)
        updates["status"] = requested_status

    if payload.thumbnail_url is not None:
        updates["thumbnail_url"] = (
            payload.thumbnail_url
        )

    if payload.estimated_hours is not None:
        updates["estimated_hours"] = (
            payload.estimated_hours
        )

    if payload.settings is not None:
        updates["settings"] = (
            payload.settings
        )

    if not updates:
        raise HTTPException(
            status_code=400,
            detail="No course changes were supplied.",
        )

    try:

        result = (
            supabase
            .table("learnora_courses")
            .update(updates)
            .eq(
                "id",
                str(course_id),
            )
            .execute()
        )

    except Exception:
        log.warning("Course update failed")
        raise HTTPException(status_code=500, detail="Course update failed. Please try again.")

    updated_course = (
        result.data[0]
        if result.data
        else None
    )

    if not updated_course:
        raise HTTPException(
            status_code=500,
            detail="Failed to update course.",
        )

    if updated_course.get("status") == "published":
        if course.get("status") != "published":
            notify_course_published(updated_course)
        else:
            notify_course_updated(updated_course, list(updates.keys()))

    return {
        "success": True,
        "message": "Course updated successfully.",
        "course": updated_course,
    }


# ============================================================
# PUBLISH COURSE
# ============================================================

@router.put("/{course_id}/programme")
def assign_course_to_global_programme(
    course_id: UUID,
    payload: CourseProgrammeAssignment,
    context: PermissionContext = Depends(require_permission("courses.assign")),
):
    """Assign a global Learnora Course to its single catalogue Programme."""
    course = _get_course(str(course_id))
    if not course:
        raise HTTPException(404, "Course not found.")
    _check_course_organisation_access(context, course.get("organisation_id"), str(course_id))
    if course.get("organisation_id") is not None or course.get("ownership") not in {"learnora", "creator"}:
        raise HTTPException(400, "Only global Learnora or Creator Courses can be assigned to a global catalogue Programme.")

    programme_rows = (
        supabase.table("learnora_catalogue_programmes")
        .select("id,status")
        .eq("id", str(payload.programme_id))
        .neq("status", "archived")
        .limit(1)
        .execute()
    ).data or []
    if not programme_rows:
        raise HTTPException(404, "Global catalogue Programme not found.")

    current = (
        supabase.table("learnora_catalogue_programme_courses")
        .select("id,programme_id,order_index")
        .eq("course_id", str(course_id))
        .limit(1)
        .execute()
    ).data or []
    if current and str(current[0].get("programme_id")) == str(payload.programme_id):
        reconciliation = (
            _reconcile_published_programme_course(str(payload.programme_id), str(course_id))
            if course.get("status") == "published"
            else {"processed": 0, "enrolled": 0, "notified": 0}
        )
        return {"success": True, "assignment": current[0], "reconciliation": reconciliation}

    existing = (
        supabase.table("learnora_catalogue_programme_courses")
        .select("order_index")
        .eq("programme_id", str(payload.programme_id))
        .order("order_index", desc=True)
        .limit(1)
        .execute()
    ).data or []
    order_index = int(existing[0].get("order_index") or 0) + 1 if existing else 0
    assignment = {
        "programme_id": str(payload.programme_id),
        "course_id": str(course_id),
        "order_index": order_index,
        "required": True,
    }
    result = (
        supabase.table("learnora_catalogue_programme_courses")
        .upsert(assignment, on_conflict="course_id")
        .execute()
    )
    if not result.data:
        raise HTTPException(500, "Unable to assign Course to Programme.")
    reconciliation = (
        _reconcile_published_programme_course(str(payload.programme_id), str(course_id))
        if course.get("status") == "published"
        else {"processed": 0, "enrolled": 0, "notified": 0}
    )
    return {"success": True, "assignment": result.data[0], "reconciliation": reconciliation}


@router.post("/{course_id}/publish")
def publish_course(
    course_id: UUID,

    context: PermissionContext = Depends(
        require_permission("courses.publish")
    ),
):
    """
    Publish a course.

    Publishing is deliberately a separate permission from
    editing the course.
    """

    course = _get_course(
        str(course_id)
    )

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Course not found.",
        )

    _check_course_organisation_access(
        context,
        course.get("organisation_id"),
        str(course_id),
    )

    modules=supabase.table("course_modules").select("id").eq("course_id",str(course_id)).neq("status","archived").execute()
    if not modules.data:
        raise HTTPException(status_code=409,detail="A course must contain at least one active module before publishing.")
    if course.get("ownership") in {"learnora", "creator"}:
        assert_course_certification_ready(
            supabase,
            str(course_id),
            [str(row["id"]) for row in (modules.data or []) if row.get("id")],
            require_published=True,
        )
    if course.get("status") == "published":
        link_rows = (
            supabase.table("learnora_catalogue_programme_courses")
            .select("programme_id")
            .eq("course_id", str(course_id))
            .limit(1)
            .execute()
        ).data or []
        reconciliation = (
            _reconcile_published_programme_course(
                str(link_rows[0]["programme_id"]), str(course_id)
            )
            if link_rows else {"processed": 0, "enrolled": 0, "notified": 0}
        )
        return {
            "success": True,
            "message": "Course is already published.",
            "course": course,
            "reconciliation": reconciliation,
        }

    try:

        result = (
            supabase
            .table("learnora_courses")
            .update(
                {
                    "status": "published",
                }
            )
            .eq(
                "id",
                str(course_id),
            )
            .execute()
        )

    except Exception:
        log.warning("Course publishing failed")
        raise HTTPException(status_code=500, detail="Course publishing failed. Please try again.")

    updated_course = (
        result.data[0]
        if result.data
        else None
    )

    if not updated_course:
        raise HTTPException(
            status_code=500,
            detail="Failed to publish course.",
        )

    notify_course_published(updated_course)
    link_rows = (
        supabase.table("learnora_catalogue_programme_courses")
        .select("programme_id")
        .eq("course_id", str(course_id))
        .limit(1)
        .execute()
    ).data or []
    reconciliation = (
        _reconcile_published_programme_course(
            str(link_rows[0]["programme_id"]), str(course_id)
        )
        if link_rows else {"processed": 0, "enrolled": 0, "notified": 0}
    )

    return {
        "success": True,
        "message": "Course published successfully.",
        "course": updated_course,
        "reconciliation": reconciliation,
    }


# ============================================================
# ARCHIVE COURSE
# ============================================================

@router.post("/{course_id}/archive")
def archive_course(
    course_id: UUID,

    context: PermissionContext = Depends(
        require_permission("courses.update")
    ),
):
    """
    Archive a course without deleting it.
    """

    course = _get_course(
        str(course_id)
    )

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Course not found.",
        )

    _check_course_organisation_access(
        context,
        course.get("organisation_id"),
        str(course_id),
    )

    try:

        result = (
            supabase
            .table("learnora_courses")
            .update(
                {
                    "status": "archived",
                }
            )
            .eq(
                "id",
                str(course_id),
            )
            .execute()
        )

    except Exception:
        log.warning("Course archiving failed")
        raise HTTPException(status_code=500, detail="Course archiving failed. Please try again.")

    updated_course = (
        result.data[0]
        if result.data
        else None
    )

    if not updated_course:
        raise HTTPException(
            status_code=500,
            detail="Failed to archive course.",
        )

    return {
        "success": True,
        "message": "Course archived successfully.",
        "course": updated_course,
    }


# ============================================================
# DELETE COURSE
# ============================================================

@router.delete("/{course_id}")
def delete_course(
    course_id: UUID,

    context: PermissionContext = Depends(
        require_permission("courses.delete")
    ),
):
    """
    Delete a course.

    This is intentionally protected by the separate
    courses.delete permission.

    Before deleting, we verify the course exists and that the
    caller can manage its organisation.
    """

    course = _get_course(
        str(course_id)
    )

    if not course:
        raise HTTPException(
            status_code=404,
            detail="Course not found.",
        )

    _check_course_organisation_access(
        context,
        course.get("organisation_id"),
        str(course_id),
    )

    try:
        result = (
            supabase
            .table("learnora_courses")
            .update({"status":"archived"})
            .eq("id",str(course_id))
            .execute()
        )

    except Exception:
        log.warning("Course deletion failed")
        raise HTTPException(status_code=500, detail="Course deletion failed. Please try again.")

    deleted = result.data or []

    if not deleted:
        raise HTTPException(
            status_code=500,
            detail="Failed to delete course.",
        )

    return {
        "success": True,
        "message": "Course archived successfully.",
        "course_id": str(course_id),
    }