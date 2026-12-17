"""Private notification inbox for authenticated Learnora Teams staff."""
import logging
import time
from datetime import datetime, timezone
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query

from .auth import supabase
from .internal_auth import InternalStaffContext, get_current_staff

router = APIRouter(prefix="/api/internal/notifications", tags=["Internal Staff Notifications"])
logger = logging.getLogger("internal_notifications")


def _active_staff(staff: InternalStaffContext = Depends(get_current_staff)) -> InternalStaffContext:
    if staff.status != "active":
        raise HTTPException(403, "Activate your staff account before accessing notifications.")
    return staff


def create_staff_notification(
    user_id: str,
    notification_type: str,
    title: str,
    body: str,
    action_url: str | None = None,
    data: dict | None = None,
) -> bool:
    """Create a notification for one staff user's inbox; never break the source workflow."""
    if not user_id or not notification_type or not title or not body:
        return False
    try:
        result = supabase.table("learnora_notifications").insert({
            "user_id": user_id,
            "organisation_id": None,
            "notification_type": notification_type[:80],
            "title": title[:180],
            "body": body[:2000],
            "action_url": action_url,
            "data": data or {},
            "read_at": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }).execute()
        return bool(result.data)
    except Exception:
        logger.warning("Internal staff notification could not be recorded")
        return False


def _execute_notification_read(query, operation: str) -> list[dict]:
    for attempt in range(2):
        try:
            return query.execute().data or []
        except httpx.TransportError as exc:
            if attempt == 0:
                time.sleep(0.2)
                continue
            logger.warning("Staff notification read failed (%s; %s)", operation, type(exc).__name__)
            raise HTTPException(
                status_code=503,
                detail="Staff notifications are temporarily unavailable. Please try again shortly.",
                headers={"Retry-After": "3"},
            ) from None
    return []


@router.get("/me")
def list_my_staff_notifications(
    limit: int = Query(default=50, ge=1, le=100),
    unread_only: bool = False,
    staff: InternalStaffContext = Depends(_active_staff),
):
    query = (
        supabase.table("learnora_notifications")
        .select("id,notification_type,title,body,action_url,data,read_at,created_at")
        .eq("user_id", staff.user_id)
        .order("created_at", desc=True)
        .limit(limit)
    )
    if unread_only:
        query = query.is_("read_at", "null")
    rows = _execute_notification_read(query, "list")
    unread_rows = _execute_notification_read(
        supabase.table("learnora_notifications")
        .select("id")
        .eq("user_id", staff.user_id)
        .is_("read_at", "null")
        .limit(500),
        "unread_count",
    )
    return {"success": True, "notifications": rows, "unread_count": len(unread_rows)}


@router.get("/unread-count")
def staff_unread_notification_count(staff: InternalStaffContext = Depends(_active_staff)):
    rows = _execute_notification_read(
        supabase.table("learnora_notifications")
        .select("id")
        .eq("user_id", staff.user_id)
        .is_("read_at", "null")
        .limit(500),
        "unread_count",
    )
    return {"success": True, "unread_count": len(rows)}


@router.patch("/{notification_id}/read")
def mark_staff_notification_read(
    notification_id: UUID,
    staff: InternalStaffContext = Depends(_active_staff),
):
    result = (
        supabase.table("learnora_notifications")
        .update({"read_at": datetime.now(timezone.utc).isoformat()})
        .eq("id", str(notification_id))
        .eq("user_id", staff.user_id)
        .is_("read_at", "null")
        .execute()
    )
    if not result.data:
        existing = (
            supabase.table("learnora_notifications")
            .select("id,read_at")
            .eq("id", str(notification_id))
            .eq("user_id", staff.user_id)
            .limit(1)
            .execute()
        ).data or []
        if not existing:
            raise HTTPException(404, "Notification not found.")
        return {"success": True, "already_read": True}
    return {"success": True, "notification": result.data[0]}


@router.post("/read-all")
def mark_all_staff_notifications_read(staff: InternalStaffContext = Depends(_active_staff)):
    result = (
        supabase.table("learnora_notifications")
        .update({"read_at": datetime.now(timezone.utc).isoformat()})
        .eq("user_id", staff.user_id)
        .is_("read_at", "null")
        .execute()
    )
    return {"success": True, "updated": len(result.data or [])}
