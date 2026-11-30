""""Authenticated learner notification inbox and protected automation worker."""
import hmac
import logging
import os
import time
from datetime import datetime, timezone
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from .auth import CurrentUser, get_current_user, supabase

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])
logger = logging.getLogger(__name__)


def _execute_notification_read(query, operation: str) -> list[dict]:
    """Run an idempotent inbox read with one retry for transient transport failures.

    Supabase/PostgREST can occasionally close an HTTP connection before returning
    a response. Retry once so a stale or interrupted pooled connection does not
    turn a normal notification refresh into an unhandled ASGI exception.
    """
    for attempt in range(2):
        try:
            return query.execute().data or []
        except httpx.TransportError as exc:
            if attempt == 0:
                time.sleep(0.2)
                continue
            logger.warning(
                "Notification read failed after retry (%s; %s)",
                operation,
                type(exc).__name__,
            )
            raise HTTPException(
                status_code=503,
                detail="Notifications are temporarily unavailable. Please try again shortly.",
                headers={"Retry-After": "3"},
            ) from None
    return []


@router.get("/me")
def list_my_notifications(
    limit: int = Query(default=50, ge=1, le=100),
    unread_only: bool = False,
    user: CurrentUser = Depends(get_current_user),
):
    query = (
        supabase.table("learnora_notifications")
        .select("id,notification_type,title,body,action_url,data,read_at,created_at")
        .eq("user_id", str(user.id))
        .order("created_at", desc=True)
        .limit(limit)
    )
    if unread_only:
        query = query.is_("read_at", "null")
    rows = _execute_notification_read(query, "list")
    return {
        "success": True,
        "notifications": rows,
        "unread_count": sum(1 for row in rows if not row.get("read_at")),
    }


@router.get("/unread-count")
def unread_notification_count(user: CurrentUser = Depends(get_current_user)):
    query = (
        supabase.table("learnora_notifications")
        .select("id")
        .eq("user_id", str(user.id))
        .is_("read_at", "null")
        .limit(500)
    )
    rows = _execute_notification_read(query, "unread_count")
    return {"success": True, "unread_count": len(rows)}


@router.patch("/{notification_id}/read")
def mark_notification_read(
    notification_id: UUID,
    user: CurrentUser = Depends(get_current_user),
):
    result = (
        supabase.table("learnora_notifications")
        .update({"read_at": datetime.now(timezone.utc).isoformat()})
        .eq("id", str(notification_id))
        .eq("user_id", str(user.id))
        .is_("read_at", "null")
        .execute()
    )
    if not result.data:
        # Don't reveal whether an ID belongs to another account.
        existing = (
            supabase.table("learnora_notifications")
            .select("id,read_at")
            .eq("id", str(notification_id))
            .eq("user_id", str(user.id))
            .limit(1)
            .execute()
        ).data or []
        if not existing:
            raise HTTPException(404, "Notification not found.")
        return {"success": True, "already_read": True}
    return {"success": True, "notification": result.data[0]}


@router.post("/read-all")
def mark_all_notifications_read(user: CurrentUser = Depends(get_current_user)):
    now = datetime.now(timezone.utc).isoformat()
    result = (
        supabase.table("learnora_notifications")
        .update({"read_at": now})
        .eq("user_id", str(user.id))
        .is_("read_at", "null")
        .execute()
    )
    return {"success": True, "updated": len(result.data or [])}


@router.get("/process-automation")
def process_learner_notification_automation(
    authorization: str | None = Header(default=None),
):
    """Daily Vercel cron for welcome retries and approved learner reminders."""
    enabled = os.getenv("LEARNORA_NOTIFICATION_AUTOMATION_ENABLED", "false").strip().lower() in {"1", "true", "yes"}
    if not enabled:
        return {"success": True, "enabled": False, "processed": {}}
    expected = os.getenv("CRON_SECRET", "").strip()
    if not expected:
        raise HTTPException(status_code=503, detail="Notification automation is not configured.")
    supplied = (authorization or "").encode("utf-8")
    expected_header = f"Bearer {expected}".encode("utf-8")
    if not hmac.compare_digest(supplied, expected_header):
        raise HTTPException(status_code=401, detail="Unauthorised.")
    try:
        from services.notification_service import process_automated_learner_notifications
        processed = process_automated_learner_notifications()
        return {"success": True, "enabled": True, "processed": processed}
    except Exception:
        logger.warning("Learner notification automation failed")
        raise HTTPException(status_code=503, detail="Notification automation is temporarily unavailable.") from None
