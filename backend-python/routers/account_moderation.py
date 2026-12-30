from datetime import datetime, timedelta, timezone
from html import escape
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from . import auth as learner_auth
from .internal_auth import InternalStaffContext, require_internal_permission
from .internal_notifications import notify_staff_with_permission
from .auth import supabase

router = APIRouter(prefix="/api/account-moderation", tags=["account moderation"])
APPEAL_PERIOD_DAYS = 30

REASONS = {
    "terms_violation": "Violation of Learnora's Terms and Conditions",
    "fraudulent_activity": "Fraudulent or deceptive activity",
    "harassment_or_abuse": "Harassment or abusive conduct",
    "academic_integrity": "Academic integrity violation",
    "spam_or_misuse": "Spam or misuse of Learnora services",
    "security_or_privacy": "Security or privacy violation",
    "other_policy_violation": "Other policy violation",
}


class RestrictLearnerRequest(BaseModel):
    reason: Literal[
        "terms_violation",
        "fraudulent_activity",
        "harassment_or_abuse",
        "academic_integrity",
        "spam_or_misuse",
        "security_or_privacy",
        "other_policy_violation",
    ]
    details: Optional[str] = Field(default=None, max_length=1200)


class AppealSubmission(BaseModel):
    token: str = Field(min_length=20, max_length=512)
    appeal_text: str = Field(min_length=30, max_length=5000)


class AppealReview(BaseModel):
    review_note: Optional[str] = Field(default=None, max_length=1200)


def _learner(user_id: str) -> dict:
    rows = (
        supabase.table("users")
        .select("id,name,email,role,account_status,account_deactivation_until,account_restriction_reason,account_restriction_details,account_restricted_at,deletion_reason,deletion_reason_details")
        .eq("id", user_id)
        .eq("role", "normal")
        .limit(1)
        .execute()
    ).data or []
    if not rows:
        raise HTTPException(404, "Individual learner account not found.")
    return rows[0]


def _require_individual_account(user_id: str) -> None:
    try:
        organisation_memberships = (
            supabase.table("organisation_members")
            .select("id")
            .eq("user_id", user_id)
            .eq("status", "active")
            .limit(1)
            .execute()
        ).data or []
        cohort_memberships = (
            supabase.table("cohort_members")
            .select("id")
            .eq("user_id", user_id)
            .eq("status", "active")
            .limit(1)
            .execute()
        ).data or []
    except Exception:
        raise HTTPException(503, "The account's organisation status could not be verified. Please try again.") from None
    if organisation_memberships or cohort_memberships:
        raise HTTPException(
            409,
            "This account is managed by an organisation or cohort. Its organisation must manage the account restriction.",
        )


def _appeal_for(user_id: str) -> dict | None:
    rows = (
        supabase.table("learner_account_appeals")
        .select("id,user_id,appeal_text,status,submitted_at,reviewed_at,reviewed_by,review_note")
        .eq("user_id", user_id)
        .order("submitted_at", desc=True)
        .limit(1)
        .execute()
    ).data or []
    return rows[0] if rows else None


def _send_restriction_email(learner: dict, reason: str, details: str | None, deadline: datetime, appeal_url: str) -> None:
    label = REASONS.get(reason, REASONS["other_policy_violation"])
    name = (learner.get("name") or "there").strip()
    safe_name = escape(name)
    safe_reason = escape(label)
    safe_details = escape(details or "")
    deadline_label = deadline.strftime("%d %B %Y at %H:%M UTC")
    text_body = (
        f"Hi {name},\n\n"
        "Your Learnora account has been restricted following a review of activity that was found to violate our Terms and Conditions. "
        f"Reason: {label}.\n"
        + (f"Additional details: {details.strip()}\n" if details and details.strip() else "")
        + f"Your account is restricted immediately. You may submit an appeal by {deadline_label} using this secure link:\n\n"
        f"{appeal_url}\n\n"
        "If you do not submit an appeal within 30 days, the account will be permanently deleted. "
        "If you submit an appeal, the account will remain restricted while the Learnora team reviews it. "
        "The team may restore the account or permanently delete it after review. "
        "If the account is permanently deleted, its email address cannot be used to register another Learnora account. "
        "A permanent learner-history archive will retain the learner's name, organisation or cohort, year, track, courses and completion outcomes for historical reporting.\n\n"
        "Learnora ME"
    )
    html_body = f"""<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:Arial,sans-serif;color:#172033">
<div style="max-width:620px;margin:40px auto;padding:32px;background:#fff;border:1px solid #e5e7eb;border-radius:18px">
<h1 style="margin:0 0 18px;font-size:25px">Your Learnora account has been restricted</h1>
<p>Hi {safe_name},</p>
<p>Your Learnora account has been restricted following a review of activity that was found to violate our Terms and Conditions.</p>
<div style="margin:22px 0;padding:16px;border:1px solid #e5e7eb;border-radius:12px">
<p style="margin:0 0 8px;font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:.08em">Reason</p>
<p style="margin:0;font-weight:600">{safe_reason}</p>
{f'<p style="margin:12px 0 0;line-height:1.6">{safe_details}</p>' if safe_details else ''}
</div>
<p>Your account is restricted immediately. You may submit an appeal by <strong>{deadline_label}</strong>.</p>
<p style="margin:28px 0"><a href="{escape(appeal_url, quote=True)}" style="display:inline-block;padding:14px 22px;border-radius:10px;background:#172033;color:#fff;text-decoration:none;font-weight:bold">Submit an appeal</a></p>
<p style="font-size:13px;line-height:1.7;color:#64748b">If you do not submit an appeal within 30 days, the account will be permanently deleted. If you appeal, the account will remain restricted while the Learnora team reviews your case. The team may restore the account or permanently delete it after review. If the account is permanently deleted, its email address cannot be used to register another Learnora account.</p>
<p style="font-size:13px;line-height:1.7;color:#64748b">A permanent learner-history archive will retain the learner's name, organisation or cohort, year, track, courses and completion outcomes for historical reporting.</p>
<p style="font-size:13px;color:#64748b">If you believe this restriction was made in error, use the appeal link above before the deadline.</p>
</div></body></html>"""
    learner_auth._send_email(
        recipient=learner["email"],
        subject="Notice: Your Learnora account has been restricted",
        text_body=text_body,
        html_body=html_body,
    )


def _send_appeal_update_email(email: str, name: str | None, subject: str, message: str) -> bool:
    display_name = (name or "there").strip()
    safe_name = escape(display_name)
    safe_message = escape(message)
    html_body = f"""<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:Arial,sans-serif;color:#172033">
<div style="max-width:600px;margin:40px auto;padding:32px;background:#fff;border:1px solid #e5e7eb;border-radius:18px">
<h1 style="font-size:24px">{escape(subject)}</h1><p>Hi {safe_name},</p><p style="line-height:1.7">{safe_message}</p><p style="font-size:13px;color:#64748b">Learnora ME</p>
</div></body></html>"""
    try:
        learner_auth._send_email(
            recipient=email,
            subject=subject,
            text_body=f"Hi {display_name},\n\n{message}\n\nLearnora ME",
            html_body=html_body,
        )
        return True
    except Exception:
        return False


@router.post("/learners/{user_id}/restrict")
def restrict_learner(
    user_id: str,
    payload: RestrictLearnerRequest,
    request: Request,
    staff: InternalStaffContext = Depends(require_internal_permission("users.delete")),
):
    learner = _learner(user_id)
    _require_individual_account(user_id)
    if learner.get("account_status") not in {None, "active"}:
        raise HTTPException(409, "This account is already restricted or inactive.")
    if payload.reason == "other_policy_violation" and not (payload.details or "").strip():
        raise HTTPException(400, "Provide a brief explanation when selecting Other policy violation.")

    now = datetime.now(timezone.utc)
    deadline = now + timedelta(days=APPEAL_PERIOD_DAYS)
    reason_label = REASONS[payload.reason]
    details = (payload.details or "").strip() or None
    raw_token = learner_auth._generate_raw_token()
    token_hash = learner_auth._hash_token(raw_token)
    expires_at = deadline
    appeal_url = f"{learner_auth.FRONTEND_URL}/account-appeal#token={raw_token}"

    updated = (
        supabase.table("users")
        .update({
            "account_status": "restricted_pending_appeal",
            "account_deactivation_until": deadline.isoformat(),
            "account_restriction_reason": payload.reason,
            "account_restriction_details": details,
            "account_restricted_at": now.isoformat(),
            "deletion_reason": payload.reason,
            "deletion_reason_details": details,
            "account_deletion_requested_at": now.isoformat(),
        })
        .eq("id", user_id)
        .eq("account_status", "active")
        .select("id")
        .execute()
    ).data or []
    if not updated:
        raise HTTPException(409, "The account changed before the restriction could be applied. Refresh and try again.")

    try:
        token_rows = (
            supabase.table("learner_account_appeal_tokens")
            .insert({
                "user_id": user_id,
                "token_hash": token_hash,
                "expires_at": expires_at.isoformat(),
                "created_at": now.isoformat(),
            })
            .execute()
        ).data or []
        if not token_rows:
            raise RuntimeError("Appeal token was not saved")
        _send_restriction_email(learner, payload.reason, details, deadline, appeal_url)
    except Exception:
        supabase.table("learner_account_appeal_tokens").delete().eq("token_hash", token_hash).execute()
        supabase.table("users").update({
            "account_status": "active",
            "account_deactivation_until": None,
            "account_restriction_reason": None,
            "account_restriction_details": None,
            "account_restricted_at": None,
            "deletion_reason": None,
            "deletion_reason_details": None,
            "account_deletion_requested_at": None,
        }).eq("id", user_id).eq("account_status", "restricted_pending_appeal").execute()
        raise HTTPException(503, "The restriction notice could not be sent. The account has not been restricted. Please try again.") from None

    try:
        supabase.table("auth_sessions").update({
            "revoked_at": now.isoformat(),
            "trusted": False,
        }).eq("account_type", "learner").eq("account_id", user_id).is_("revoked_at", "null").execute()
    except Exception:
        # Every protected learner request also checks users.account_status, so
        # the restriction remains enforced even if a stale session row persists.
        pass

    learner_auth.log_audit_event(
        action="learner_account_restricted",
        email=learner["email"],
        account_type="learner",
        role="normal",
        request=request,
        metadata={
            "staff_user_id": staff.user_id,
            "staff_id": staff.staff_id,
            "reason": payload.reason,
            "appeal_deadline": deadline.isoformat(),
        },
    )
    notify_staff_with_permission(
        "users.delete",
        "learner_account_restricted",
        "Learner account restricted",
        "A learner account was restricted and a 30-day appeal period has started.",
        action_url="/learners",
        data={"event": "learner_account_restricted", "user_id": user_id},
        exclude_user_id=staff.user_id,
    )
    return {
        "success": True,
        "message": "The account has been restricted and the appeal notice has been sent.",
        "appeal_deadline": deadline.isoformat(),
        "reason_label": reason_label,
    }


@router.post("/appeals")
def submit_learner_appeal(payload: AppealSubmission, request: Request):
    now = datetime.now(timezone.utc)
    token_hash = learner_auth._hash_token(payload.token.strip())
    token_rows = (
        supabase.table("learner_account_appeal_tokens")
        .select("id,user_id,expires_at")
        .eq("token_hash", token_hash)
        .is_("used_at", "null")
        .gt("expires_at", now.isoformat())
        .limit(1)
        .execute()
    ).data or []
    if not token_rows:
        raise HTTPException(400, "This appeal link is invalid, expired or has already been used.")

    token_row = token_rows[0]
    learner = _learner(str(token_row["user_id"]))
    deadline = learner_auth._parse_datetime(learner.get("account_deactivation_until"))
    if learner.get("account_status") != "restricted_pending_appeal" or not deadline or deadline <= now:
        raise HTTPException(410, "The appeal period for this account has ended or the account is no longer awaiting an appeal.")

    existing = _appeal_for(str(learner["id"]))
    if existing and existing.get("status") == "pending_review":
        raise HTTPException(409, "An appeal has already been submitted and is being reviewed.")

    inserted = (
        supabase.table("learner_account_appeals")
        .insert({
            "user_id": str(learner["id"]),
            "restriction_reason": learner.get("account_restriction_reason") or "other_policy_violation",
            "restriction_details": learner.get("account_restriction_details"),
            "appeal_text": payload.appeal_text.strip(),
            "status": "pending_review",
            "submitted_at": now.isoformat(),
        })
        .execute()
    ).data or []
    if not inserted:
        raise HTTPException(503, "Your appeal could not be saved. Please try again.")

    updated = (
        supabase.table("users")
        .update({
            "account_status": "appealed_pending_review",
            "account_deactivation_until": None,
        })
        .eq("id", str(learner["id"]))
        .eq("account_status", "restricted_pending_appeal")
        .select("id")
        .execute()
    ).data or []
    if not updated:
        supabase.table("learner_account_appeals").delete().eq("id", inserted[0]["id"]).execute()
        raise HTTPException(409, "The account status changed before the appeal could be submitted. Refresh and try again.")

    supabase.table("learner_account_appeal_tokens").update({
        "used_at": now.isoformat(),
    }).eq("id", token_row["id"]).is_("used_at", "null").execute()

    _send_appeal_update_email(
        learner["email"],
        learner.get("name"),
        "We have received your Learnora appeal",
        "Your appeal has been submitted successfully. Your account will remain restricted while the Learnora team reviews your case. We will email you when a decision has been made.",
    )
    notify_staff_with_permission(
        "users.delete",
        "learner_account_appeal_submitted",
        "Learner account appeal received",
        "A learner has submitted an appeal against an account restriction. The case is ready for review.",
        action_url="/learners",
        data={"event": "learner_account_appeal_submitted", "user_id": str(learner["id"])},
    )
    learner_auth.log_audit_event(
        action="learner_account_appeal_submitted",
        email=learner["email"],
        account_type="learner",
        role="normal",
        request=request,
        metadata={"user_id": str(learner["id"]), "appeal_id": inserted[0]["id"]},
    )
    return {"success": True, "message": "Your appeal has been submitted and is being reviewed."}


@router.post("/learners/{user_id}/restore")
def restore_learner_account(
    user_id: str,
    payload: AppealReview,
    request: Request,
    staff: InternalStaffContext = Depends(require_internal_permission("users.delete")),
):
    learner = _learner(user_id)
    if learner.get("account_status") != "appealed_pending_review":
        raise HTTPException(409, "This account does not have an appeal awaiting review.")
    appeal = _appeal_for(user_id)
    if not appeal or appeal.get("status") != "pending_review":
        raise HTTPException(409, "No pending appeal was found for this account.")

    now = datetime.now(timezone.utc)
    updated = (
        supabase.table("users")
        .update({
            "account_status": "active",
            "account_deactivation_until": None,
            "account_restriction_reason": None,
            "account_restriction_details": None,
            "account_restricted_at": None,
            "deletion_reason": None,
            "deletion_reason_details": None,
            "account_deletion_requested_at": None,
        })
        .eq("id", user_id)
        .eq("account_status", "appealed_pending_review")
        .select("id")
        .execute()
    ).data or []
    if not updated:
        raise HTTPException(409, "The account changed before it could be restored. Refresh and try again.")

    supabase.table("learner_account_appeals").update({
        "status": "approved",
        "reviewed_at": now.isoformat(),
        "reviewed_by": staff.user_id,
        "review_note": (payload.review_note or "").strip() or None,
    }).eq("id", appeal["id"]).eq("status", "pending_review").execute()
    supabase.table("learner_account_appeal_tokens").delete().eq("user_id", user_id).execute()

    email_sent = _send_appeal_update_email(
        learner["email"],
        learner.get("name"),
        "Your Learnora account has been restored",
        "The Learnora team has reviewed your appeal and approved it. Your account is active again. You can sign in and continue learning.",
    )
    learner_auth.log_audit_event(
        action="learner_account_restored_after_appeal",
        email=learner["email"],
        account_type="learner",
        role="normal",
        request=request,
        metadata={"staff_user_id": staff.user_id, "staff_id": staff.staff_id, "appeal_id": appeal["id"]},
    )
    return {
        "success": True,
        "email_sent": email_sent,
        "message": "The learner account has been restored." + ("" if email_sent else " The account is restored, but the notification email could not be sent."),
    }


@router.post("/learners/{user_id}/permanently-delete")
def permanently_delete_learner_account(
    user_id: str,
    payload: AppealReview,
    request: Request,
    staff: InternalStaffContext = Depends(require_internal_permission("users.delete")),
):
    learner = _learner(user_id)
    if learner.get("account_status") != "appealed_pending_review":
        raise HTTPException(409, "Permanent deletion through staff review is available after an appeal has been submitted.")
    appeal = _appeal_for(user_id)
    if not appeal or appeal.get("status") != "pending_review":
        raise HTTPException(409, "No pending appeal was found for this account.")

    now = datetime.now(timezone.utc)
    updated_appeal = (
        supabase.table("learner_account_appeals")
        .update({
            "status": "rejected",
            "reviewed_at": now.isoformat(),
            "reviewed_by": staff.user_id,
            "review_note": (payload.review_note or "").strip() or None,
        })
        .eq("id", appeal["id"])
        .eq("status", "pending_review")
        .select("id")
        .execute()
    ).data or []
    if not updated_appeal:
        raise HTTPException(409, "The appeal was already reviewed. Refresh the account record.")

    supabase.table("users").update({
        "account_status": "deactivation_pending",
        "account_deactivation_until": now.isoformat(),
    }).eq("id", user_id).eq("account_status", "appealed_pending_review").execute()

    try:
        result = supabase.rpc(
            "finalize_expired_learner_account_deletions",
            {"p_now": now.isoformat()},
        ).execute()
        count = result.data
        if isinstance(count, list) and count:
            count = next(iter(count[0].values()), 0) if isinstance(count[0], dict) else count[0]
        if isinstance(count, dict):
            count = next(iter(count.values()), 0)
        if int(count or 0) < 1:
            raise RuntimeError("The account deletion routine did not confirm deletion")
    except Exception:
        supabase.table("learner_account_appeals").update({
            "status": "pending_review",
            "reviewed_at": None,
            "reviewed_by": None,
            "review_note": None,
        }).eq("id", appeal["id"]).eq("status", "rejected").execute()
        supabase.table("users").update({
            "account_status": "appealed_pending_review",
            "account_deactivation_until": None,
        }).eq("id", user_id).eq("account_status", "deactivation_pending").execute()
        raise HTTPException(503, "Permanent deletion could not be confirmed. The account remains restricted and the appeal is still available for review.") from None

    email_sent = _send_appeal_update_email(
        learner["email"],
        learner.get("name"),
        "Decision on your Learnora appeal",
        "The Learnora team has reviewed your appeal and decided not to restore the account. Your sign-in account and live operational records have now been permanently deleted. The email address associated with this account cannot be used to register another Learnora account. A permanent learner-history archive retains the learner's name, organisation or cohort, year, track, courses and completion outcomes for historical reporting.",
    )
    return {
        "success": True,
        "email_sent": email_sent,
        "message": "The learner account has been permanently deleted." + ("" if email_sent else " The deletion is complete, but the outcome email could not be sent."),
    }
