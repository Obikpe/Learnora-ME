"""Public, deliberately minimal discovery endpoints for Learnora.

Only approved creator accounts are listed. Organisations must explicitly opt
in through settings.public_directory=true; active status alone is not consent
to be discoverable.
"""
from fastapi import APIRouter, Depends, HTTPException
from urllib.parse import urlparse
from uuid import UUID

from .auth import get_optional_current_user, supabase
from services.free_access import free_access_mode_enabled, is_individual_learner
from services.programme_capstone_access import programme_capstone_access

router = APIRouter(prefix="/api/public", tags=["Public discovery"])


def _guard_public_discovery(user) -> None:
    """Anonymous visitors and individual learners may browse the public catalogue.

    A signed-in organisation/cohort, creator or staff account must use its own
    workspace rather than the public learner discovery surface.
    """
    if user is not None and not is_individual_learner(
        user.role,
        user.account_type,
        getattr(user, "organisation_id", None),
    ):
        raise HTTPException(
            status_code=403,
            detail="Public discovery is available to individual Learnora learners. Use your assigned workspace to access organisation learning.",
        )


def _is_public_course(course: dict, organisation_map: dict, creator_map: dict) -> bool:
    """Apply publication and explicit visibility rules to a single course."""
    if str(course.get("status") or "").lower() != "published":
        return False
    ownership = course.get("ownership")
    if ownership == "learnora":
        return not course.get("organisation_id")
    if ownership == "creator":
        creator = creator_map.get(str(course.get("creator_id") or ""))
        return bool(creator and creator.get("status") in {"approved", "active"})
    if ownership == "organisation":
        settings = course.get("settings") or {}
        if settings.get("public_catalogue") is not True:
            return False
        organisation = organisation_map.get(str(course.get("organisation_id") or ""))
        if not organisation or organisation.get("is_active") is not True:
            return False
        return (organisation.get("settings") or {}).get("public_directory") is True
    return False


def _public_catalogue_track_memberships(course_ids: list[str]) -> dict:
    """Resolve public discovery Tracks through the Programme → Course hierarchy."""
    ids = list({str(value) for value in course_ids if value})
    if not ids:
        return {}
    global_courses = (
        supabase.table("learnora_courses")
        .select("id")
        .in_("id", ids)
        .is_("organisation_id", "null")
        .eq("status", "published")
        .execute()
    ).data or []
    ids = [str(row["id"]) for row in global_courses]
    if not ids:
        return {}
    programme_links = (
        supabase.table("learnora_catalogue_programme_courses")
        .select("course_id,programme_id")
        .in_("course_id", ids)
        .execute()
    ).data or []
    programme_ids = list({str(row["programme_id"]) for row in programme_links if row.get("programme_id")})
    if not programme_ids:
        return {}
    published_programmes = (
        supabase.table("learnora_catalogue_programmes")
        .select("id")
        .in_("id", programme_ids)
        .eq("status", "published")
        .execute()
    ).data or []
    visible_programme_ids = {str(row["id"]) for row in published_programmes}
    programme_links = [row for row in programme_links if str(row.get("programme_id")) in visible_programme_ids]
    programme_ids = list(visible_programme_ids)
    if not programme_ids:
        return {}
    track_links = (
        supabase.table("learnora_catalogue_track_programmes")
        .select("track_id,programme_id,order_index")
        .in_("programme_id", programme_ids)
        .execute()
    ).data or []
    track_ids = list({str(row["track_id"]) for row in track_links if row.get("track_id")})
    tracks = (
        supabase.table("learnora_catalogue_tracks")
        .select("id,title,slug,description,status")
        .in_("id", track_ids)
        .eq("status", "published")
        .execute()
    ).data or [] if track_ids else []
    track_map = {str(row["id"]): row for row in tracks}
    programme_tracks: dict[str, list[dict]] = {}
    for link in track_links:
        track = track_map.get(str(link.get("track_id")))
        programme_id = str(link.get("programme_id") or "")
        if not track or not programme_id:
            continue
        programme_tracks.setdefault(programme_id, []).append({
            "id": str(track["id"]),
            "name": track.get("title"),
            "title": track.get("title"),
            "slug": track.get("slug"),
            "description": track.get("description"),
            "order_index": link.get("order_index", 0),
        })
    programme_by_course = {str(row["course_id"]): str(row["programme_id"]) for row in programme_links if row.get("course_id") and row.get("programme_id")}
    result: dict[str, list[dict]] = {}
    for course_id, programme_id in programme_by_course.items():
        result[course_id] = sorted(
            programme_tracks.get(programme_id, []),
            key=lambda item: (int(item.get("order_index") or 0), str(item.get("name") or "")),
        )
    return result


def _public_course_payload(course: dict) -> dict:
    settings = course.get("settings") or {}
    topics = settings.get("topics") if isinstance(settings.get("topics"), list) else []
    outcomes_source = settings.get("learning_outcomes", settings.get("outcomes", []))
    requirements_source = settings.get("requirements", [])
    learning_outcomes = [value.strip()[:500] for value in outcomes_source if isinstance(value, str) and value.strip()][:20] if isinstance(outcomes_source, list) else []
    requirements = [value.strip()[:500] for value in requirements_source if isinstance(value, str) and value.strip()][:20] if isinstance(requirements_source, list) else []
    is_free = ((free_access_mode_enabled() and course.get("ownership") == "learnora" and not course.get("organisation_id")) or settings.get("is_free") is True or settings.get("access_type") == "free" or settings.get("price") == 0)
    return {
        "id": course.get("id"),
        "organisation_id": course.get("organisation_id"),
        "creator_id": course.get("creator_id"),
        "title": course.get("title"),
        "slug": course.get("slug"),
        "short_description": course.get("short_description"),
        "description": course.get("description"),
        "level": course.get("level"),
        "status": course.get("status"),
        "ownership": course.get("ownership"),
        "thumbnail_url": course.get("thumbnail_url"),
        "estimated_hours": course.get("estimated_hours"),
        "created_at": course.get("created_at"),
        "tracks": [],
        "settings": {
            "public_catalogue": True,
            "is_free": bool(is_free),
            "access_type": "free" if is_free else "restricted",
            "track": str(settings.get("track") or "").strip() or None,
            "topics": [topic.strip()[:100] for topic in topics if isinstance(topic, str) and topic.strip()][:20],
            "learning_outcomes": learning_outcomes,
            "requirements": requirements,
            "programme_capstone": settings.get("programme_capstone") is True,
        },
    }


def _public_course_lookup(course_id: str) -> dict:
    # Course primary keys are UUIDs. Legacy local identifiers such as "ws_03"
    # are not database IDs and should return a clean 404, not a Postgres 500.
    try:
        UUID(course_id)
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(404, "Course not found.") from None

    result = (
        supabase.table("learnora_courses")
        .select("id,organisation_id,creator_id,title,slug,short_description,description,level,status,ownership,thumbnail_url,estimated_hours,settings,created_at")
        .eq("id", course_id)
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(404, "Course not found.")
    course = result.data[0]
    organisation_map = {}
    creator_map = {}
    if course.get("organisation_id"):
        org_result = supabase.table("organisations").select("id,is_active,settings").eq("id", course["organisation_id"]).limit(1).execute()
        if org_result.data:
            organisation_map[str(course["organisation_id"])] = org_result.data[0]
    if course.get("creator_id"):
        creator_result = supabase.table("learnora_creator_accounts").select("id,status").eq("id", course["creator_id"]).limit(1).execute()
        if creator_result.data:
            creator_map[str(course["creator_id"])] = creator_result.data[0]
    if not _is_public_course(course, organisation_map, creator_map):
        raise HTTPException(404, "Course not found.")
    return course




def _global_track_lookup(track_id: str) -> dict:
    try:
        track_id = str(UUID(track_id))
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(404, "Track not found.") from None
    result = (
        supabase.table("learnora_learning_paths")
        .select("id,name,slug,description,status,owner_user_id,organisation_id,created_at,updated_at")
        .eq("id", track_id)
        .is_("owner_user_id", "null")
        .is_("organisation_id", "null")
        .eq("status", "published")
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(404, "Track not found.")
    return result.data[0]


def _public_track_payload_from_rows(track: dict, links: list[dict], course_map: dict) -> dict:
    courses = []
    required_courses = []
    for link in links:
        course = course_map.get(str(link.get("course_id")))
        if course:
            if link.get("required") is not False:
                required_courses.append(course)
            # Internal access settings calculate availability but are not
            # included in the public course payload.
            public_course = {key: value for key, value in course.items() if key != "settings"}
            courses.append({**link, "course": public_course})
        elif link.get("required") is not False:
            # A published track is hidden if a required course is no longer
            # a published global Learnora course.
            raise HTTPException(404, "Track not found.")
    if not courses:
        raise HTTPException(404, "Track not found.")
    required_count = len(required_courses)
    if required_count == 0:
        raise HTTPException(404, "Track not found.")
    self_enrol_available = all(
        free_access_mode_enabled()
        or (course.get("settings") or {}).get("is_free") is True
        or (course.get("settings") or {}).get("access_type") == "free"
        or (course.get("settings") or {}).get("price") == 0
        for course in required_courses
    )
    return {
        "id": track.get("id"),
        "name": track.get("name"),
        "slug": track.get("slug"),
        "description": track.get("description"),
        "status": track.get("status"),
        "created_at": track.get("created_at"),
        "courses": courses,
        "course_count": len(courses),
        "required_course_count": required_count,
        "self_enrol_available": self_enrol_available,
    }


def _public_track_payload(track: dict) -> dict:
    links = (
        supabase.table("learnora_learning_path_courses")
        .select("id,course_id,order_index,required")
        .eq("path_id", str(track["id"]))
        .order("order_index")
        .execute()
    ).data or []
    course_ids = list({str(row["course_id"]) for row in links if row.get("course_id")})
    course_map = {}
    if course_ids:
        rows = (
            supabase.table("learnora_courses")
            .select("id,title,slug,short_description,level,status,ownership,organisation_id,thumbnail_url,estimated_hours,settings")
            .in_("id", course_ids)
            .eq("status", "published")
            .eq("ownership", "learnora")
            .is_("organisation_id", "null")
            .execute()
        ).data or []
        course_map = {str(row["id"]): row for row in rows}
    return _public_track_payload_from_rows(track, links, course_map)


def _catalogue_track_payload(track: dict, programmes: list[dict]) -> dict:
    return {
        **track,
        "name": track.get("title"),
        "programmes": programmes,
        "programme_count": len(programmes),
        "self_enrol_available": False,
    }


@router.get("/tracks")
def public_tracks(user=Depends(get_optional_current_user)):
    """List published discovery Tracks with their published Programmes."""
    _guard_public_discovery(user)
    tracks = (
        supabase.table("learnora_catalogue_tracks")
        .select("id,title,slug,description,status,display_order")
        .eq("status", "published")
        .order("display_order")
        .order("title")
        .execute()
    ).data or []
    links = (
        supabase.table("learnora_catalogue_track_programmes")
        .select("track_id,programme_id,order_index")
        .execute()
    ).data or []
    visible_programmes = public_programmes(q=None, user=user).get("programmes", [])
    programme_map = {str(row["id"]): row for row in visible_programmes}
    shaped = []
    for track in tracks:
        children = []
        for link in sorted([x for x in links if str(x.get("track_id")) == str(track["id"])], key=lambda x: int(x.get("order_index") or 0)):
            programme = programme_map.get(str(link.get("programme_id")))
            if programme:
                children.append({**programme, "order_index": link.get("order_index", 0)})
        if children:
            shaped.append(_catalogue_track_payload(track, children))
    return {"success": True, "count": len(shaped), "tracks": shaped}


@router.get("/tracks/{track_id}")
def public_track(track_id: str, user=Depends(get_optional_current_user)):
    _guard_public_discovery(user)
    track = (
        supabase.table("learnora_catalogue_tracks")
        .select("id,title,slug,description,status,display_order")
        .eq("id", track_id)
        .eq("status", "published")
        .limit(1)
        .execute()
    ).data or []
    if not track:
        raise HTTPException(404, "Track not found.")
    links = (
        supabase.table("learnora_catalogue_track_programmes")
        .select("programme_id,order_index")
        .eq("track_id", track_id)
        .order("order_index")
        .execute()
    ).data or []
    visible_programmes = public_programmes(q=None, user=user).get("programmes", [])
    lookup = {str(x["id"]): x for x in visible_programmes}
    children = [{**lookup[str(x["programme_id"])], "order_index": x.get("order_index", 0)} for x in links if str(x.get("programme_id")) in lookup]
    return {"success": True, "track": _catalogue_track_payload(track[0], children)}


@router.get("/programmes")
def public_programmes(q: str | None = None, user=Depends(get_optional_current_user)):
    """Programme-led global catalogue; course matches are context, not top-level results."""
    _guard_public_discovery(user)
    programme_rows = (
        supabase.table("learnora_catalogue_programmes")
        .select("id,title,slug,short_description,description,intended_audience,learning_outcomes,skills,tools,recommended_experience,level,estimated_hours,weekly_effort,language,delivery_details,status,display_order")
        .eq("status", "published")
        .order("display_order")
        .order("title")
        .execute()
    ).data or []
    if not programme_rows:
        return {"success": True, "count": 0, "programmes": []}
    programme_ids = [str(x["id"]) for x in programme_rows]
    links = (
        supabase.table("learnora_catalogue_programme_courses")
        .select("programme_id,course_id,order_index,required,course_summary")
        .in_("programme_id", programme_ids)
        .order("order_index")
        .execute()
    ).data or []
    course_ids = list({str(x["course_id"]) for x in links if x.get("course_id")})
    courses = (
        supabase.table("learnora_courses")
        .select("id,title,slug,short_description,description,level,ownership,organisation_id,creator_id,thumbnail_url,estimated_hours,status,settings")
        .in_("id", course_ids)
        .eq("status", "published")
        .is_("organisation_id", "null")
        .execute()
    ).data or [] if course_ids else []
    creator_ids = list({str(x["creator_id"]) for x in courses if x.get("ownership") == "creator" and x.get("creator_id")})
    creators = (
        supabase.table("learnora_creator_accounts")
        .select("id,status,display_name")
        .in_("id", creator_ids)
        .in_("status", ["approved", "active"])
        .execute()
    ).data or [] if creator_ids else []
    creator_map = {str(x["id"]): x for x in creators}
    course_map = {str(x["id"]): x for x in courses if x.get("ownership") == "learnora" or (x.get("ownership") == "creator" and str(x.get("creator_id")) in creator_map)}
    tracks_links = (
        supabase.table("learnora_catalogue_track_programmes")
        .select("track_id,programme_id,order_index")
        .in_("programme_id", programme_ids)
        .execute()
    ).data or []
    track_ids = list({str(x["track_id"]) for x in tracks_links})
    tracks = (
        supabase.table("learnora_catalogue_tracks")
        .select("id,title,slug")
        .in_("id", track_ids)
        .eq("status", "published")
        .execute()
    ).data or [] if track_ids else []
    track_map = {str(x["id"]): x for x in tracks}
    query = (q or "").strip().casefold()
    output = []
    for programme in programme_rows:
        programme_links = [
            link for link in links
            if str(link.get("programme_id")) == str(programme["id"])
        ]
        programme_courses = []
        for link in programme_links:
            course = course_map.get(str(link.get("course_id")))
            if not course:
                continue
            settings = course.get("settings") or {}
            outcomes_source = settings.get("learning_outcomes", settings.get("outcomes", []))
            safe_outcomes = [v.strip()[:300] for v in outcomes_source if isinstance(v, str) and v.strip()][:12] if isinstance(outcomes_source, list) else []
            course_is_free = (
                (free_access_mode_enabled() and course.get("ownership") == "learnora" and not course.get("organisation_id"))
                or settings.get("is_free") is True
                or settings.get("access_type") == "free"
                or settings.get("price") == 0
            )
            safe_course = {
                "id": course.get("id"), "title": course.get("title"), "slug": course.get("slug"),
                "short_description": link.get("course_summary") or course.get("short_description"),
                "description": course.get("description"),
                "learning_outcomes": safe_outcomes,
                "level": course.get("level"), "status": course.get("status"), "thumbnail_url": course.get("thumbnail_url"),
                "estimated_hours": course.get("estimated_hours"), "required": link.get("required") is not False,
                "order_index": link.get("order_index", 0),
                "topics": [str(v)[:100] for v in (settings.get("topics") or []) if isinstance(v, str)][:20],
                "settings": {
                    "is_free": bool(course_is_free),
                    "access_type": "free" if course_is_free else settings.get("access_type", "restricted"),
                    "price": settings.get("price"),
                },
            }
            programme_courses.append(safe_course)
        matching = [c for c in programme_courses if query and query in " ".join(str(c.get(k) or "") for k in ("title", "short_description", "description", "level", "topics", "learning_outcomes")).casefold()]
        programme_text = " ".join(str(programme.get(k) or "") for k in ("title", "short_description", "description", "intended_audience", "skills", "tools", "learning_outcomes")).casefold()
        if query and query not in programme_text and not matching:
            continue
        programme_track_rows = []
        for link in tracks_links:
            if str(link.get("programme_id")) == str(programme["id"]) and str(link.get("track_id")) in track_map:
                programme_track_rows.append(track_map[str(link["track_id"])])
        output.append({
            **programme,
            "tracks": programme_track_rows,
            "courses": programme_courses,
            "matched_courses": matching,
        })
    return {"success": True, "count": len(output), "programmes": output}


@router.get("/programmes/{programme_id}")
def public_programme(programme_id: str, user=Depends(get_optional_current_user)):
    _guard_public_discovery(user)
    result = public_programmes(q=None, user=user)
    programme = next((x for x in result["programmes"] if str(x["id"]) == str(programme_id)), None)
    if not programme:
        raise HTTPException(404, "Programme not found.")
    return {"success": True, "programme": programme}


@router.get("/courses")
def public_courses(user=Depends(get_optional_current_user)):
    _guard_public_discovery(user)

    # The service-role RPC applies public course visibility rules and returns
    # each course's published track memberships in the same server-side query.
    result = supabase.rpc("get_public_course_catalogue").execute()
    course_rows = result.data or []
    visible = []
    for row in course_rows:
        if (row.get("settings") or {}).get("programme_capstone") is True:
            continue
        payload = _public_course_payload(row)
        payload["tracks"] = row.get("tracks") or []
        visible.append(payload)

    return {"success": True, "count": len(visible), "courses": visible}


@router.get("/courses/{course_id}")
def public_course(course_id: str, user=Depends(get_optional_current_user)):
    _guard_public_discovery(user)
    course = _public_course_lookup(course_id)
    payload = _public_course_payload(course)
    payload["tracks"] = _public_catalogue_track_memberships([str(course_id)]).get(str(course_id), [])
    return {"success": True, "course": payload}


@router.get("/courses/{course_id}/structure")
def public_course_structure(course_id: str, user=Depends(get_optional_current_user)):
    """Return published module and lesson metadata; lesson body content stays private."""
    _guard_public_discovery(user)
    course = _public_course_lookup(course_id)
    settings = course.get("settings") or {}
    if settings.get("programme_capstone") is True:
        try:
            access = (
                programme_capstone_access(supabase, str(user.id), course)
                if user is not None and getattr(user, "id", None)
                else {"allowed": False, "status": "sign_in_required", "missing_courses": []}
            )
        except Exception:
            raise HTTPException(503, "Programme Capstone prerequisites could not be verified. Please retry.") from None
        if access and not access.get("allowed"):
            programme_id = str(settings.get("programme_id") or "")
            programme_rows = (
                supabase.table("learnora_catalogue_programmes")
                .select("id,title,slug,short_description")
                .eq("id", programme_id)
                .eq("status", "published")
                .limit(1)
                .execute()
            ).data or [] if programme_id else []
            status = access.get("status")
            if status == "sign_in_required":
                message = "Sign in with your individual Learnora account to check whether you have unlocked this Programme Capstone."
            elif status == "programme_not_enrolled":
                message = "Enrol in this Programme before opening its final Capstone."
            elif status == "prerequisites_incomplete":
                missing = ", ".join(access.get("missing_courses") or [])
                message = "Complete these required Programme Courses first: " + missing + "."
            elif status == "course_not_enrolled":
                message = "This final project has not been added to your learning list yet. Return to the Programme and refresh your enrolment."
            else:
                message = "The Programme Capstone access requirements have not been configured yet."
            return {
                "success": True,
                "course": _public_course_payload(course),
                "programme": programme_rows[0] if programme_rows else None,
                "modules": [],
                "capstone_access": {"allowed": False, "status": status, "message": message},
            }
    modules = (
        supabase.table("course_modules")
        .select("id,course_id,title,description,order_index,status")
        .eq("course_id", course_id)
        .eq("status", "published")
        .order("order_index")
        .execute()
    ).data or []
    module_ids = [str(row["id"]) for row in modules]
    lesson_rows = []
    if module_ids:
        lesson_rows = (
            supabase.table("learnora_lessons")
            .select("module_id,duration_minutes")
            .in_("module_id", module_ids)
            .eq("status", "published")
            .execute()
        ).data or []
    stats = {}
    for lesson in lesson_rows:
        module_id = str(lesson["module_id"])
        item = stats.setdefault(module_id, {"lesson_count": 0, "duration_minutes": 0})
        item["lesson_count"] += 1
        item["duration_minutes"] += int(lesson.get("duration_minutes") or 0)
    shaped = []
    for module in modules:
        module_id = str(module["id"])
        aggregate = stats.get(module_id, {"lesson_count": 0, "duration_minutes": 0})
        shaped.append({**module, **aggregate})
    programme_links = (
        supabase.table("learnora_catalogue_programme_courses")
        .select("programme_id,order_index")
        .eq("course_id", course_id)
        .limit(1)
        .execute()
    ).data or []
    programme = None
    if programme_links:
        programme_rows = (
            supabase.table("learnora_catalogue_programmes")
            .select("id,title,slug,short_description")
            .eq("id", programme_links[0]["programme_id"])
            .eq("status", "published")
            .limit(1)
            .execute()
        ).data or []
        programme = programme_rows[0] if programme_rows else None
    return {"success": True, "course": _public_course_payload(course), "programme": programme, "modules": shaped}


@router.get("/courses/{course_id}/preview")
def public_course_preview(course_id: str, user=Depends(get_optional_current_user)):
    """Compatibility endpoint returning safe course/module preview metadata only."""
    result = public_course_structure(course_id, user)
    return {"success": True, "course": result["course"], "programme": result.get("programme"), "modules": result["modules"]}


@router.get("/tutors")
def public_tutors(user=Depends(get_optional_current_user)):
    _guard_public_discovery(user)
    result = (
        supabase
        .table("learnora_creator_accounts")
        .select("id,display_name,bio,created_at,application_id")
        .eq("status", "approved")
        .order("display_name")
        .limit(100)
        .execute()
    )
    tutors = result.data or []
    application_ids = list({str(row["application_id"]) for row in tutors if row.get("application_id")})
    applications = []
    if application_ids:
        applications = (
            supabase.table("learnora_creator_applications")
            .select("id,application_data")
            .in_("id", application_ids)
            .execute()
        ).data or []
    application_map = {str(row["id"]): (row.get("application_data") or {}) for row in applications}
    public_tutors = []
    for tutor in tutors:
        application = application_map.get(str(tutor.get("application_id")), {})
        portfolio_url = str(application.get("portfolio_url") or "").strip()
        parsed = urlparse(portfolio_url) if portfolio_url else None
        if not parsed or parsed.scheme not in {"http", "https"} or not parsed.netloc:
            portfolio_url = None
        public_tutors.append({
            "id": tutor.get("id"),
            "display_name": tutor.get("display_name"),
            "bio": tutor.get("bio"),
            "expertise": str(application.get("expertise") or "").strip()[:200] or None,
            "portfolio_url": portfolio_url,
            "sample_course": str(application.get("sample_course") or "").strip()[:200] or None,
            "created_at": tutor.get("created_at"),
        })
    return {"success": True, "tutors": public_tutors}


@router.get("/organisations")
def public_organisations(user=Depends(get_optional_current_user)):
    _guard_public_discovery(user)
    result = (
        supabase
        .table("organisations")
        .select(
            "id,name,slug,organisation_type,description,logo_url,"
            "brand_primary,brand_secondary,template"
        )
        .eq("is_active", True)
        .contains("settings", {"public_directory": True})
        .order("name")
        .limit(100)
        .execute()
    )
    return {"success": True, "organisations": result.data or []}
