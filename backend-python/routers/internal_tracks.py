"""Staff management APIs for the global Programme-led Learnora catalogue.

These records are separate from organisation operational Programmes and cohort Tracks.
"""
import re
from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .auth import supabase
from .internal_auth import InternalStaffContext, require_internal_permission

router = APIRouter(prefix="/api/internal/tracks", tags=["Global Catalogue Management"])


class TrackCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    slug: str = Field(..., min_length=2, max_length=180)
    description: Optional[str] = Field(None, max_length=5000)


class TrackWrite(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=160)
    slug: Optional[str] = Field(None, min_length=2, max_length=180)
    description: Optional[str] = Field(None, max_length=5000)
    status: Optional[Literal["draft", "published", "archived"]] = None


class ProgrammeCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=180)
    slug: str = Field(..., min_length=2, max_length=200)
    short_description: Optional[str] = Field(None, max_length=700)
    description: Optional[str] = Field(None, max_length=10000)
    intended_audience: Optional[str] = Field(None, max_length=2000)
    level: Optional[Literal["beginner", "intermediate", "advanced", "mixed"]] = None
    recommended_experience: Optional[str] = Field(None, max_length=1000)


class ProgrammeWrite(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=180)
    slug: Optional[str] = Field(None, min_length=2, max_length=200)
    short_description: Optional[str] = Field(None, max_length=700)
    description: Optional[str] = Field(None, max_length=10000)
    intended_audience: Optional[str] = Field(None, max_length=2000)
    level: Optional[Literal["beginner", "intermediate", "advanced", "mixed"]] = None
    recommended_experience: Optional[str] = Field(None, max_length=1000)
    learning_outcomes: Optional[list[str]] = None
    skills: Optional[list[str]] = None
    tools: Optional[list[str]] = None
    estimated_hours: Optional[float] = Field(None, ge=0)
    weekly_effort: Optional[str] = Field(None, max_length=300)
    language: Optional[str] = Field(None, max_length=100)
    delivery_details: Optional[str] = Field(None, max_length=1000)
    status: Optional[Literal["draft", "published", "archived"]] = None


class ProgrammeLinkIn(BaseModel):
    programme_id: UUID
    order_index: Optional[int] = Field(None, ge=0)


class CourseLinkIn(BaseModel):
    course_id: UUID
    order_index: Optional[int] = Field(None, ge=0)
    required: bool = True
    course_summary: Optional[str] = Field(None, max_length=1000)


class OrderedLink(BaseModel):
    id: UUID
    order_index: int = Field(..., ge=0)


def _slug(value: str, label: str) -> str:
    result = value.strip().lower()
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", result):
        raise HTTPException(422, f"Use lowercase letters, numbers and single hyphens in the {label} slug.")
    return result


def _track(track_id: str) -> dict:
    try:
        key = str(UUID(str(track_id)))
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(404, "Global catalogue Track not found.") from None
    rows = (supabase.table("learnora_catalogue_tracks").select("*").eq("id", key).limit(1).execute()).data or []
    if not rows:
        raise HTTPException(404, "Global catalogue Track not found.")
    return rows[0]


def _programme(programme_id: str) -> dict:
    try:
        key = str(UUID(str(programme_id)))
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(404, "Global catalogue Programme not found.") from None
    rows = (supabase.table("learnora_catalogue_programmes").select("*").eq("id", key).limit(1).execute()).data or []
    if not rows:
        raise HTTPException(404, "Global catalogue Programme not found.")
    return rows[0]


def _programme_links(track_id: str) -> list[dict]:
    return (supabase.table("learnora_catalogue_track_programmes")
        .select("id,track_id,programme_id,order_index")
        .eq("track_id", track_id).order("order_index").execute()).data or []


def _programme_course_rows(programme_id: str) -> list[dict]:
    links = (supabase.table("learnora_catalogue_programme_courses")
        .select("id,programme_id,course_id,order_index,required,course_summary")
        .eq("programme_id", programme_id).order("order_index").execute()).data or []
    course_ids = [str(x["course_id"]) for x in links if x.get("course_id")]
    courses = (supabase.table("learnora_courses")
        .select("id,title,slug,short_description,description,level,status,ownership,organisation_id,creator_id,thumbnail_url,estimated_hours")
        .in_("id", course_ids).execute()).data or [] if course_ids else []
    lookup = {str(x["id"]): x for x in courses}
    return [{**link, "course": lookup.get(str(link.get("course_id")))} for link in links]


@router.get("")
def list_tracks(staff: InternalStaffContext = Depends(require_internal_permission("courses.view"))):
    tracks = (supabase.table("learnora_catalogue_tracks")
        .select("id,title,slug,description,status,display_order,created_at,updated_at")
        .order("display_order").order("title").execute()).data or []
    links = (supabase.table("learnora_catalogue_track_programmes")
        .select("track_id,programme_id").execute()).data or []
    programme_ids = list({str(x["programme_id"]) for x in links if x.get("programme_id")})
    programmes = (supabase.table("learnora_catalogue_programmes")
        .select("id,title,slug,status").in_("id", programme_ids).execute()).data or [] if programme_ids else []
    lookup = {str(x["id"]): x for x in programmes}
    output = []
    for track in tracks:
        children = [lookup[str(x["programme_id"])] for x in links if str(x.get("track_id")) == str(track["id"]) and str(x.get("programme_id")) in lookup]
        output.append({**track, "programme_count": len(children)})
    return {"success": True, "tracks": output}


@router.post("")
def create_track(payload: TrackCreate, staff: InternalStaffContext = Depends(require_internal_permission("content.manage"))):
    slug = _slug(payload.slug, "Track")
    exists = (supabase.table("learnora_catalogue_tracks").select("id").eq("slug", slug).limit(1).execute()).data or []
    if exists:
        raise HTTPException(409, "A global catalogue Track with this slug already exists.")
    row = {**payload.model_dump(), "slug": slug, "created_by": staff.user_id}
    result = supabase.table("learnora_catalogue_tracks").insert(row).execute()
    if not result.data:
        raise HTTPException(500, "Unable to create Track.")
    return {"success": True, "track": result.data[0]}


@router.get("/programmes")
def list_programmes(staff: InternalStaffContext = Depends(require_internal_permission("courses.view"))):
    programmes = (supabase.table("learnora_catalogue_programmes").select("id,title,slug,short_description,description,level,status,display_order").order("display_order").order("title").execute()).data or []
    counts = (supabase.table("learnora_catalogue_programme_courses").select("programme_id").execute()).data or []
    count_map = {}
    for row in counts:
        key = str(row["programme_id"]); count_map[key] = count_map.get(key, 0) + 1
    return {"success": True, "programmes": [{**p, "course_count": count_map.get(str(p["id"]), 0)} for p in programmes]}


@router.get("/{track_id}")
def get_track(track_id: str, staff: InternalStaffContext = Depends(require_internal_permission("courses.view"))):
    track = _track(track_id)
    links = _programme_links(str(track["id"]))
    ids = [str(x["programme_id"]) for x in links]
    programmes = (supabase.table("learnora_catalogue_programmes").select("id,title,slug,short_description,description,level,status")
        .in_("id", ids).execute()).data or [] if ids else []
    lookup = {str(x["id"]): x for x in programmes}
    children = [{**x, "programme": lookup.get(str(x["programme_id"]))} for x in links]
    return {"success": True, "track": {**track, "programmes": children, "programme_count": len(children)}}


@router.patch("/{track_id}")
def update_track(track_id: str, payload: TrackWrite, staff: InternalStaffContext = Depends(require_internal_permission("content.manage"))):
    current = _track(track_id)
    updates = payload.model_dump(exclude_unset=True)
    if "slug" in updates and updates["slug"] is not None:
        updates["slug"] = _slug(updates["slug"], "Track")
        exists = (supabase.table("learnora_catalogue_tracks").select("id").eq("slug", updates["slug"]).neq("id", str(current["id"])).limit(1).execute()).data or []
        if exists:
            raise HTTPException(409, "A global catalogue Track with this slug already exists.")
    if not updates:
        raise HTTPException(400, "No Track changes were supplied.")
    if updates.get("status") == "published":
        links = _programme_links(str(current["id"]))
        programme_ids = [str(x["programme_id"]) for x in links]
        published = (supabase.table("learnora_catalogue_programmes").select("id")
            .in_("id", programme_ids).eq("status", "published").limit(1).execute()).data or [] if programme_ids else []
        if not published:
            raise HTTPException(409, "A Track needs at least one published Programme before it can be published.")
    result = supabase.table("learnora_catalogue_tracks").update(updates).eq("id", str(current["id"])).execute()
    if not result.data:
        raise HTTPException(500, "Unable to update Track.")
    return {"success": True, "track": result.data[0]}


@router.post("/{track_id}/programmes")
def add_track_programme(track_id: str, payload: ProgrammeLinkIn, staff: InternalStaffContext = Depends(require_internal_permission("content.manage"))):
    track = _track(track_id)
    programme = _programme(str(payload.programme_id))
    if programme.get("status") == "archived":
        raise HTTPException(409, "Archived Programmes cannot be linked to a Track.")
    existing = _programme_links(str(track["id"]))
    same = next((x for x in existing if str(x["programme_id"]) == str(programme["id"])), None)
    if same:
        return {"success": True, "link": same}
    order_index = payload.order_index if payload.order_index is not None else (max([int(x.get("order_index") or 0) for x in existing], default=-1) + 1)
    result = supabase.table("learnora_catalogue_track_programmes").insert({
        "track_id": str(track["id"]), "programme_id": str(programme["id"]), "order_index": order_index,
    }).execute()
    if not result.data:
        raise HTTPException(500, "Unable to add Programme to Track.")
    return {"success": True, "link": result.data[0]}


@router.patch("/{track_id}/programmes/reorder")
def reorder_track_programmes(track_id: str, payload: list[OrderedLink], staff: InternalStaffContext = Depends(require_internal_permission("content.manage"))):
    _track(track_id)
    current = _programme_links(track_id)
    current_ids = {str(x["id"]) for x in current}
    if {str(x.id) for x in payload} != current_ids:
        raise HTTPException(422, "The reorder payload must contain every linked Programme exactly once.")
    for item in payload:
        supabase.table("learnora_catalogue_track_programmes").update({"order_index": item.order_index}).eq("id", str(item.id)).execute()
    return {"success": True}


@router.delete("/{track_id}/programmes/{programme_id}")
def remove_track_programme(track_id: str, programme_id: str, staff: InternalStaffContext = Depends(require_internal_permission("content.manage"))):
    track = _track(track_id)
    _programme(programme_id)
    supabase.table("learnora_catalogue_track_programmes").delete().eq("track_id", str(track["id"])).eq("programme_id", str(UUID(programme_id))).execute()
    return {"success": True, "message": "Programme removed from Track. Programme, Courses and learner records were preserved."}


@router.post("/programmes")
def create_programme(payload: ProgrammeCreate, staff: InternalStaffContext = Depends(require_internal_permission("content.manage"))):
    slug = _slug(payload.slug, "Programme")
    exists = (supabase.table("learnora_catalogue_programmes").select("id").eq("slug", slug).limit(1).execute()).data or []
    if exists:
        raise HTTPException(409, "A global catalogue Programme with this slug already exists.")
    result = supabase.table("learnora_catalogue_programmes").insert({**payload.model_dump(), "slug": slug, "created_by": staff.user_id}).execute()
    if not result.data:
        raise HTTPException(500, "Unable to create Programme.")
    return {"success": True, "programme": result.data[0]}


@router.get("/programmes/{programme_id}")
def get_programme(programme_id: str, staff: InternalStaffContext = Depends(require_internal_permission("courses.view"))):
    programme = _programme(programme_id)
    links = _programme_course_rows(str(programme["id"]))
    return {"success": True, "programme": {**programme, "courses": links, "course_count": len(links)}}


@router.patch("/programmes/{programme_id}")
def update_programme(programme_id: str, payload: ProgrammeWrite, staff: InternalStaffContext = Depends(require_internal_permission("content.manage"))):
    current = _programme(programme_id)
    updates = payload.model_dump(exclude_unset=True)
    if "slug" in updates and updates["slug"] is not None:
        updates["slug"] = _slug(updates["slug"], "Programme")
        exists = (supabase.table("learnora_catalogue_programmes").select("id").eq("slug", updates["slug"]).neq("id", str(current["id"])).limit(1).execute()).data or []
        if exists:
            raise HTTPException(409, "A global catalogue Programme with this slug already exists.")
    if not updates:
        raise HTTPException(400, "No Programme changes were supplied.")
    result = supabase.table("learnora_catalogue_programmes").update(updates).eq("id", str(current["id"])).execute()
    if not result.data:
        raise HTTPException(500, "Unable to update Programme.")
    return {"success": True, "programme": result.data[0]}


@router.post("/programmes/{programme_id}/courses")
def add_programme_course(programme_id: str, payload: CourseLinkIn, staff: InternalStaffContext = Depends(require_internal_permission("content.manage"))):
    programme = _programme(programme_id)
    if programme.get("status") == "archived":
        raise HTTPException(409, "Archived Programmes cannot accept Courses.")
    course_rows = (supabase.table("learnora_courses").select("id,ownership,organisation_id").eq("id", str(payload.course_id)).limit(1).execute()).data or []
    if not course_rows:
        raise HTTPException(404, "Course not found.")
    course = course_rows[0]
    if course.get("organisation_id") is not None or course.get("ownership") not in {"learnora", "creator"}:
        raise HTTPException(400, "Only global Learnora or Creator Courses can be placed in a global Programme.")
    existing = (supabase.table("learnora_catalogue_programme_courses").select("id,programme_id,order_index").eq("programme_id", str(programme["id"])).order("order_index", desc=True).limit(1).execute()).data or []
    order_index = payload.order_index if payload.order_index is not None else (int(existing[0].get("order_index") or 0) + 1 if existing else 0)
    result = supabase.table("learnora_catalogue_programme_courses").upsert({
        "programme_id": str(programme["id"]), "course_id": str(payload.course_id),
        "order_index": order_index, "required": payload.required, "course_summary": payload.course_summary,
    }, on_conflict="course_id").execute()
    if not result.data:
        raise HTTPException(500, "Unable to assign Course to Programme.")
    return {"success": True, "link": result.data[0]}


@router.patch("/programmes/{programme_id}/courses/reorder")
def reorder_programme_courses(programme_id: str, payload: list[OrderedLink], staff: InternalStaffContext = Depends(require_internal_permission("content.manage"))):
    _programme(programme_id)
    current = (supabase.table("learnora_catalogue_programme_courses").select("id").eq("programme_id", programme_id).execute()).data or []
    current_ids = {str(x["id"]) for x in current}
    if {str(x.id) for x in payload} != current_ids:
        raise HTTPException(422, "The reorder payload must contain every Course exactly once.")
    # Move rows to temporary unique positions first to avoid collisions when swapping.
    offset = max([x.order_index for x in payload], default=0) + len(payload) + 100
    for index, item in enumerate(payload):
        supabase.table("learnora_catalogue_programme_courses").update({"order_index": offset + index}).eq("id", str(item.id)).execute()
    for item in payload:
        supabase.table("learnora_catalogue_programme_courses").update({"order_index": item.order_index}).eq("id", str(item.id)).execute()
    return {"success": True}


@router.delete("/programmes/{programme_id}/courses/{course_id}")
def remove_programme_course(programme_id: str, course_id: str, staff: InternalStaffContext = Depends(require_internal_permission("content.manage"))):
    _programme(programme_id)
    supabase.table("learnora_catalogue_programme_courses").delete().eq("programme_id", programme_id).eq("course_id", str(UUID(course_id))).execute()
    return {"success": True, "message": "Course removed from Programme. The Course and learner history were preserved."}
