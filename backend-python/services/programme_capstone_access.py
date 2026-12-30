"""Access checks for the final Course generated for a Learnora Programme."""

from __future__ import annotations


def programme_capstone_access(supabase, user_id: str, course: dict) -> dict | None:
    """Return prerequisite state for Programme Capstones; None for ordinary Courses.

    Only active individual Programme enrolments qualify. Required Courses before
    the capstone must have an authoritative completed individual enrolment.
    """
    settings = course.get("settings") or {}
    if not isinstance(settings, dict) or settings.get("programme_capstone") is not True:
        return None

    programme_id = str(settings.get("programme_id") or "")
    course_id = str(course.get("id") or "")
    if not programme_id or not course_id:
        return {"allowed": False, "status": "not_configured", "missing_courses": []}

    programme_enrolments = (
        supabase.table("learnora_programme_enrolments")
        .select("id,status")
        .eq("user_id", user_id)
        .eq("programme_id", programme_id)
        .in_("status", ["active", "completed"])
        .limit(1)
        .execute()
    ).data or []
    if not programme_enrolments:
        return {"allowed": False, "status": "programme_not_enrolled", "missing_courses": []}

    capstone_enrolments = (
        supabase.table("learnora_enrolments")
        .select("id,status")
        .eq("user_id", user_id)
        .eq("course_id", course_id)
        .in_("status", ["active", "completed"])
        .is_("organisation_id", "null")
        .is_("cohort_id", "null")
        .limit(1)
        .execute()
    ).data or []
    if not capstone_enrolments:
        return {"allowed": False, "status": "course_not_enrolled", "missing_courses": []}

    capstone_links = (
        supabase.table("learnora_catalogue_programme_courses")
        .select("programme_id,course_id,order_index")
        .eq("programme_id", programme_id)
        .eq("course_id", course_id)
        .limit(1)
        .execute()
    ).data or []
    if not capstone_links:
        return {"allowed": False, "status": "not_configured", "missing_courses": []}

    capstone_order = int(capstone_links[0].get("order_index") or 0)
    required_links = (
        supabase.table("learnora_catalogue_programme_courses")
        .select("course_id,order_index,required")
        .eq("programme_id", programme_id)
        .eq("required", True)
        .lt("order_index", capstone_order)
        .order("order_index")
        .execute()
    ).data or []
    required_ids = list(dict.fromkeys(
        str(row.get("course_id"))
        for row in required_links
        if row.get("course_id") and str(row.get("course_id")) != course_id
    ))
    if not required_ids:
        return {"allowed": True, "status": "ready", "missing_courses": []}

    completed = (
        supabase.table("learnora_enrolments")
        .select("course_id")
        .eq("user_id", user_id)
        .in_("course_id", required_ids)
        .eq("status", "completed")
        .is_("organisation_id", "null")
        .is_("cohort_id", "null")
        .execute()
    ).data or []
    completed_ids = {str(row.get("course_id")) for row in completed if row.get("course_id")}
    missing_ids = [course_id for course_id in required_ids if course_id not in completed_ids]
    if not missing_ids:
        return {"allowed": True, "status": "ready", "missing_courses": []}

    titles = (
        supabase.table("learnora_courses")
        .select("id,title")
        .in_("id", missing_ids)
        .execute()
    ).data or []
    title_by_id = {str(row.get("id")): str(row.get("title") or "Required Course") for row in titles}
    return {
        "allowed": False,
        "status": "prerequisites_incomplete",
        "missing_courses": [title_by_id.get(item, "Required Course") for item in missing_ids],
    }
