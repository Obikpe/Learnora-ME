"""Internal Learnora staff authentication.

Staff sessions use a domain-separated signing key and explicit issuer/audience
claims. Login shares the persistent account/IP throttles used by learner auth.
"""
import hashlib
import hmac
import logging
import os
import secrets
import time
from datetime import datetime, timedelta, timezone
from html import escape
from typing import Optional

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt.exceptions import InvalidTokenError
from pydantic import BaseModel, Field

from . import auth
from .auth import (
    ALGORITHM,
    TEAM_COOKIE_NAME,
    _request_auth_token,
    clear_auth_cookie,
    deliver_auth_token,
    hash_password,
    norm_email,
    supabase,
    verify_password,
)

log = logging.getLogger("internal_auth")
router = APIRouter(prefix="/api/internal/auth", tags=["Internal Auth"])
bearer = HTTPBearer(auto_error=False)

# Derive a distinct signing key from the configured root secret. This avoids
# requiring another production secret while preventing learner JWTs from being
# accepted as staff tokens (and vice versa).
INTERNAL_JWT_SECRET = hmac.new(
    auth.JWT_SECRET.encode("utf-8"),
    b"learnora-internal-staff-jwt-v1",
    hashlib.sha256,
).digest()
INTERNAL_TOKEN_ISSUER = "learnora-internal"
INTERNAL_TOKEN_AUDIENCE = "learnora-staff"
INTERNAL_TOKEN_TTL = 60 * 60 * 24 * 365


class InternalLoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=1, max_length=256)


class InvitationAcceptanceRequest(BaseModel):
    token: str = Field(..., min_length=20, max_length=256)
    new_password: str = Field(..., min_length=1, max_length=72)
    confirm_password: str = Field(..., min_length=1, max_length=72)


class StaffForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)


class StaffResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=20, max_length=256)
    new_password: str = Field(..., min_length=1, max_length=72)
    confirm_password: str = Field(..., min_length=1, max_length=72)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=256)
    new_password: str = Field(..., min_length=1, max_length=256)
    confirm_password: str = Field(..., min_length=1, max_length=256)


class InternalStaffContext(BaseModel):
    staff_id: str
    user_id: str
    email: str
    name: Optional[str] = None
    job_title: Optional[str] = None
    status: str
    roles: list[str] = Field(default_factory=list)
    role_ids: list[str] = Field(default_factory=list, exclude=True)
    permissions: list[str] = Field(default_factory=list)
    department_ids: list[str] = Field(default_factory=list)
    team_ids: list[str] = Field(default_factory=list)


def _staff_by_email(email: str):
    users = (
        supabase.table("users")
        .select("id,email,name,password_hash,role,password_changed_at,account_status,email_verified,email_verified_at")
        .eq("email", email)
        .limit(1)
        .execute()
    )
    if not users.data:
        return None
    user = users.data[0]
    staff_rows = (
        supabase.table("learnora_staff_accounts")
        .select("id,user_id,job_title,status,employee_code")
        .eq("user_id", user["id"])
        .limit(1)
        .execute()
    )
    return {"user": user, "staff": staff_rows.data[0]} if staff_rows.data else None


def _load_staff_context(email: str, allow_pending_activation: bool = False) -> InternalStaffContext:
    found = _staff_by_email(email)
    if not found:
        raise HTTPException(403, "Internal staff access is not enabled for this account.")
    user, staff = found["user"], found["staff"]
    if user.get("account_status") not in {None, "active"}:
        raise HTTPException(403, "This account is deactivated.")
    if staff["status"] != "active" and not (allow_pending_activation and staff["status"] == "pending_activation"):
        raise HTTPException(403, "This staff account is not active.")

    assignments = (
        supabase.table("learnora_staff_role_assignments")
        .select("role_id")
        .eq("staff_id", staff["id"])
        .eq("status", "active")
        .execute()
    )
    role_ids = [row["role_id"] for row in (assignments.data or [])]
    roles = []
    if role_ids:
        role_rows = (
            supabase.table("learnora_staff_roles")
            .select("slug")
            .in_("id", role_ids)
            .eq("status", "active")
            .execute()
        )
        roles = [row["slug"] for row in (role_rows.data or [])]

    memberships = (
        supabase.table("learnora_staff_team_members")
        .select("team_id")
        .eq("staff_id", staff["id"])
        .eq("status", "active")
        .execute()
    )
    team_ids = [row["team_id"] for row in (memberships.data or [])]
    department_ids = []
    if team_ids:
        team_rows = (
            supabase.table("learnora_staff_teams")
            .select("department_id")
            .in_("id", team_ids)
            .execute()
        )
        department_ids = sorted({
            row["department_id"]
            for row in (team_rows.data or [])
            if row.get("department_id")
        })

    return InternalStaffContext(
        staff_id=str(staff["id"]),
        user_id=str(user["id"]),
        email=str(user["email"]).lower(),
        name=user.get("name"),
        job_title=staff.get("job_title"),
        status=staff["status"],
        roles=roles,
        role_ids=[str(role_id) for role_id in role_ids],
        department_ids=department_ids,
        team_ids=team_ids,
    )


def _record_failed_login(email: str, request: Request, rate_keys: tuple[str, str, str]) -> None:
    try:
        auth._record_login_failure(rate_keys)
    except Exception:
        log.warning("Persistent staff login throttling failed")
        raise HTTPException(
            status_code=503,
            detail="Authentication protection is temporarily unavailable. Please retry.",
        ) from None
    auth.log_security_event(
        action="failed_internal_staff_login",
        email=email,
        request=request,
    )


def get_current_staff(
    request: Request,
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
):
    token_value = _request_auth_token(request, creds, TEAM_COOKIE_NAME)
    if not token_value:
        raise HTTPException(401, "Not authenticated")
    if len(auth.JWT_SECRET) < 32:
        raise HTTPException(500, "Internal authentication is not configured")
    try:
        payload = jwt.decode(
            token_value,
            INTERNAL_JWT_SECRET,
            algorithms=[ALGORITHM],
            issuer=INTERNAL_TOKEN_ISSUER,
            audience=INTERNAL_TOKEN_AUDIENCE,
        )
    except InvalidTokenError:
        raise HTTPException(401, "Invalid or expired internal token") from None

    auth.assert_token_not_revoked(token_value)

    if payload.get("context") != "internal" or payload.get("account_type") != "staff":
        raise HTTPException(403, "Internal staff token required")
    email = (payload.get("email") or payload.get("sub") or "").lower().strip()
    if not email:
        raise HTTPException(401, "Invalid internal token")

    found = _staff_by_email(email)
    if not found:
        raise HTTPException(401, "Staff identity is no longer active")
    pending_activation = found["staff"].get("status") == "pending_activation"
    if found["staff"].get("status") != "active" and not (pending_activation and payload.get("password_change_required") is True):
        raise HTTPException(401, "Staff identity is no longer active")
    if found["user"].get("account_status") not in {None, "active"}:
        raise HTTPException(401, "Staff identity is no longer active")
    if found["user"].get("email_verified") is False:
        raise HTTPException(401, "Staff email verification is required before signing in.")
    auth._assert_session_not_before_password_change(payload, found["user"])
    return _load_staff_context(email, allow_pending_activation=pending_activation)


def require_internal_permission(permission: str):
    def dependency(staff: InternalStaffContext = Depends(get_current_staff)):
        if staff.status == "pending_activation":
            raise HTTPException(status_code=403, detail="Change your initial password before using Learnora Teams.")
        assignments = (
            supabase.table("learnora_staff_role_assignments")
            .select("role_id")
            .eq("staff_id", staff.staff_id)
            .eq("status", "active")
            .execute()
        )
        role_ids = [row["role_id"] for row in (assignments.data or [])]
        if not role_ids:
            raise HTTPException(status_code=403, detail=f"Permission required: {permission}")
        matches = (
            supabase.table("learnora_staff_role_permissions")
            .select("role_id,learnora_permissions!inner(permission_key)")
            .in_("role_id", role_ids)
            .eq("learnora_permissions.permission_key", permission)
            .execute()
        )
        if matches.data:
            return staff
        raise HTTPException(status_code=403, detail=f"Permission required: {permission}")
    return dependency


@router.post("/login")
def internal_login(
    payload: InternalLoginRequest,
    request: Request,
    response: Response,
):
    email = norm_email(payload.email)
    rate_keys = auth._login_rate_keys(email, request)

    if auth._login_is_limited(rate_keys):
        auth.log_security_event(
            action="internal_login_rate_limited",
            email=email,
            request=request,
        )
        raise HTTPException(
            status_code=429,
            detail="Too many failed login attempts. Try again in five minutes.",
            headers={"Retry-After": str(auth.WINDOW)},
        )

    try:
        found = _staff_by_email(email)
    except Exception:
        log.warning("Staff identity lookup failed")
        raise HTTPException(503, "Staff sign-in is temporarily unavailable.") from None

    # One-time compatibility path for a legacy active super-admin account.
    # The old password is verified, then a fresh bcrypt hash is stored in the
    # new staff identity. Existing learner identities are never overwritten.
    if not found:
        try:
            legacy_rows = (
                supabase.table("admins")
                .select("id,email,name,password_hash,role,is_active")
                .eq("email", email)
                .limit(1)
                .execute()
            ).data or []
        except Exception:
            log.warning("Legacy administrator lookup failed")
            raise HTTPException(503, "Staff sign-in is temporarily unavailable.") from None

        legacy = legacy_rows[0] if legacy_rows else None
        if not legacy or legacy.get("role") != "super_admin" or not legacy.get("is_active"):
            verify_password(payload.password, auth.DUMMY_LOGIN_PASSWORD_HASH)
            _record_failed_login(email, request, rate_keys)
            raise HTTPException(401, "Invalid email or password")

        legacy_hash = str(legacy.get("password_hash") or "")
        valid, _needs_rehash = verify_password(payload.password, legacy_hash)
        if not valid:
            _record_failed_login(email, request, rate_keys)
            raise HTTPException(401, "Invalid email or password")
        if not auth._legacy_password_login_allowed(legacy_hash):
            raise HTTPException(
                403,
                "Your password needs to be reset before you can sign in. Use Forgot password.",
            )

        try:
            existing_user = (
                supabase.table("users")
                .select("id")
                .eq("email", email)
                .limit(1)
                .execute()
            ).data or []
            if existing_user:
                raise HTTPException(
                    409,
                    "This email already has a learner identity. Contact support to reconcile staff access.",
                )

            role_rows = (
                supabase.table("learnora_staff_roles")
                .select("id")
                .eq("slug", "super_admin")
                .eq("status", "active")
                .limit(1)
                .execute()
            ).data or []
            if not role_rows:
                raise RuntimeError("The super-admin staff role is not configured.")

            created_user_id = None
            created_staff_id = None
            try:
                now = datetime.now(timezone.utc).isoformat()
                user_rows = (
                    supabase.table("users")
                    .insert({
                        "email": email,
                        "name": legacy.get("name"),
                        "password_hash": hash_password(payload.password),
                        "role": "staff",
                        "is_paid": False,
                        "sub_status": "active",
                        "email_verified": True,
                        "password_changed_at": now,
                    })
                    .execute()
                ).data or []
                if not user_rows:
                    raise RuntimeError("Staff user identity was not created.")
                created_user_id = user_rows[0]["id"]

                staff_rows = (
                    supabase.table("learnora_staff_accounts")
                    .insert({
                        "user_id": created_user_id,
                        "status": "active",
                        "joined_at": now,
                    })
                    .execute()
                ).data or []
                if not staff_rows:
                    raise RuntimeError("Staff account was not created.")
                created_staff_id = staff_rows[0]["id"]

                supabase.table("learnora_staff_role_assignments").insert({
                    "staff_id": created_staff_id,
                    "role_id": role_rows[0]["id"],
                    "status": "active",
                }).execute()
            except Exception:
                log.warning("Legacy super-admin migration failed")
                if created_staff_id:
                    try:
                        supabase.table("learnora_staff_accounts").delete().eq("id", created_staff_id).execute()
                    except Exception:
                        log.warning("Could not clean up partial staff account migration")
                if created_user_id:
                    try:
                        supabase.table("users").delete().eq("id", created_user_id).execute()
                    except Exception:
                        log.warning("Could not clean up partial staff user migration")
                raise

            found = _staff_by_email(email)
        except HTTPException:
            raise
        except Exception:
            log.warning("Legacy super-admin migration could not complete")
            raise HTTPException(503, "Staff sign-in is temporarily unavailable.") from None

    if not found:
        verify_password(payload.password, auth.DUMMY_LOGIN_PASSWORD_HASH)
        _record_failed_login(email, request, rate_keys)
        raise HTTPException(401, "Invalid email or password")

    user, staff = found["user"], found["staff"]
    stored_hash = str(user.get("password_hash") or "")
    valid, needs_rehash = verify_password(payload.password, stored_hash)
    if not valid:
        _record_failed_login(email, request, rate_keys)
        raise HTTPException(401, "Invalid email or password")

    if not auth._legacy_password_login_allowed(stored_hash):
        raise HTTPException(
            403,
            "Your password needs to be reset before you can sign in. Use Forgot password.",
        )
    if user.get("account_status") not in {None, "active"}:
        raise HTTPException(403, "This staff account is deactivated.")
    if user.get("email_verified") is False:
        raise HTTPException(403, "Verify your work email using the invitation link before signing in.")
    if staff.get("status") not in {"active", "pending_activation"}:
        raise HTTPException(403, "This staff account is not available for login.")

    if needs_rehash:
        supabase.table("users").update({
            "password_hash": hash_password(payload.password)
        }).eq("id", user["id"]).execute()

    pending_activation = staff["status"] == "pending_activation"

    auth._clear_login_failures(rate_keys)
    now = time.time()
    token = jwt.encode(
        {
            "sub": email,
            "email": email,
            "role": "staff",
            "account_type": "staff",
            "context": "internal",
            "iss": INTERNAL_TOKEN_ISSUER,
            "aud": INTERNAL_TOKEN_AUDIENCE,
            "jti": secrets.token_urlsafe(32),
            "password_change_required": pending_activation,
            "iat": now,
            "exp": now + INTERNAL_TOKEN_TTL,
        },
        INTERNAL_JWT_SECRET,
        algorithm=ALGORITHM,
    )
    context = _load_staff_context(email, allow_pending_activation=pending_activation)
    auth.log_audit_event(
        action="internal_staff_login",
        email=email,
        account_type="staff",
        role="staff",
        request=request,
        metadata={"staff_id": context.staff_id},
    )
    return deliver_auth_token(
        request,
        response,
        token,
        {"status": "success", "token": token, "staff": context.model_dump()},
        cookie_name=TEAM_COOKIE_NAME,
        cookie_max_age=INTERNAL_TOKEN_TTL,
    )




def _staff_token_record(raw_token: str, account_type: str):
    token_hash = auth._hash_token(raw_token.strip())
    rows = (
        supabase.table("password_reset_tokens")
        .select("id,account_id,email,account_type,token_hash,expires_at,used_at")
        .eq("token_hash", token_hash)
        .eq("account_type", account_type)
        .limit(1)
        .execute()
    ).data or []
    if not rows:
        raise HTTPException(400, "This link is invalid or has expired.")
    record = rows[0]
    if record.get("used_at"):
        raise HTTPException(400, "This link has already been used.")
    expires_at = auth._parse_datetime(record.get("expires_at"))
    if not expires_at or expires_at <= datetime.now(timezone.utc):
        raise HTTPException(400, "This link has expired. Request a new one.")
    return record


def _claim_staff_token(record: dict, now: datetime) -> None:
    claimed = (
        supabase.table("password_reset_tokens")
        .update({"used_at": now.isoformat()})
        .eq("id", record["id"])
        .is_("used_at", "null")
        .gt("expires_at", now.isoformat())
        .execute()
    ).data or []
    if not claimed:
        raise HTTPException(400, "This link is invalid, expired or has already been used.")


def _staff_frontend_url(path: str, token: str) -> str:
    frontend = os.getenv("INTERNAL_FRONTEND_URL", "https://teamslearnora.vercel.app").strip().rstrip("/")
    return f"{frontend}/{path}#token={token}"


@router.post("/accept-invitation")
def accept_staff_invitation(payload: InvitationAcceptanceRequest, request: Request):
    raw_token = payload.token.strip()
    auth.check_password_rules(payload.new_password)
    if payload.new_password != payload.confirm_password:
        raise HTTPException(400, "New passwords do not match.")

    invitation_rate_keys = auth._email_flow_rate_keys(
        "staff-invitation-accept", auth._hash_token(raw_token), request
    )
    if auth._email_flow_is_limited(invitation_rate_keys):
        raise HTTPException(429, "Too many invitation attempts. Request a new invitation later.")
    auth._record_email_flow_attempt(invitation_rate_keys)
    record = _staff_token_record(raw_token, "staff_invitation")
    user_rows = (
        supabase.table("users")
        .select("id,email,name,role,email_verified,account_status")
        .eq("id", record["account_id"])
        .eq("email", record["email"])
        .limit(1)
        .execute()
    ).data or []
    if not user_rows or user_rows[0].get("role") != "staff" or user_rows[0].get("account_status") not in {None, "active"}:
        raise HTTPException(409, "This staff invitation no longer matches an available account.")
    user = user_rows[0]
    staff_rows = (
        supabase.table("learnora_staff_accounts")
        .select("id,status")
        .eq("user_id", user["id"])
        .limit(1)
        .execute()
    ).data or []
    if not staff_rows or staff_rows[0].get("status") != "pending_activation":
        raise HTTPException(409, "This staff account has already been activated or is no longer available.")

    now = datetime.now(timezone.utc)
    _claim_staff_token(record, now)
    updated_user = (
        supabase.table("users")
        .update({
            "password_hash": hash_password(payload.new_password),
            "password_changed_at": now.isoformat(),
            "email_verified": True,
            "email_verified_at": now.isoformat(),
        })
        .eq("id", user["id"])
        .eq("email", record["email"])
        .execute()
    ).data or []
    if not updated_user:
        raise HTTPException(503, "Your invitation was confirmed, but account activation could not be completed. Contact your administrator.")

    activated = (
        supabase.table("learnora_staff_accounts")
        .update({"status": "active", "joined_at": now.isoformat()})
        .eq("id", staff_rows[0]["id"])
        .eq("status", "pending_activation")
        .execute()
    ).data or []
    if not activated:
        raise HTTPException(503, "Your password was saved, but staff activation could not be completed. Contact your administrator.")

    supabase.table("password_reset_tokens").update({"used_at": now.isoformat()}).eq(
        "account_id", user["id"]
    ).eq("account_type", "staff_invitation").is_("used_at", "null").execute()
    auth.log_audit_event(
        action="internal_staff_invitation_accepted",
        email=record["email"],
        account_type="staff",
        role="staff",
        request=request,
        metadata={"staff_id": staff_rows[0]["id"]},
    )
    auth.log_security_event(action="internal_staff_email_verified", email=record["email"], request=request)
    return {"success": True, "message": "Your work email is verified and your Learnora Teams account is active. You can now sign in."}


@router.post("/forgot-password")
def staff_forgot_password(payload: StaffForgotPasswordRequest, request: Request):
    email = norm_email(payload.email)
    generic = {
        "status": "success",
        "message": "If an active staff account exists for this email, a password reset link has been sent.",
    }
    rate_keys = auth._email_flow_rate_keys("staff-password-reset", email, request)
    if auth._email_flow_is_limited(rate_keys):
        return generic
    auth._record_email_flow_attempt(rate_keys)

    try:
        found = _staff_by_email(email)
    except Exception:
        log.warning("Staff password recovery lookup failed")
        return generic
    if not found:
        return generic
    user, staff = found["user"], found["staff"]
    if user.get("role") != "staff" or user.get("email_verified") is not True or user.get("account_status") not in {None, "active"} or staff.get("status") != "active":
        return generic

    now = datetime.now(timezone.utc)
    try:
        supabase.table("password_reset_tokens").update({"used_at": now.isoformat()}).eq(
            "account_id", user["id"]
        ).eq("account_type", "staff").is_("used_at", "null").execute()
        raw_token = auth._generate_raw_token()
        inserted = supabase.table("password_reset_tokens").insert({
            "account_id": user["id"],
            "email": email,
            "account_type": "staff",
            "token_hash": auth._hash_token(raw_token),
            "expires_at": (now + timedelta(minutes=auth.PASSWORD_RESET_TTL_MINUTES)).isoformat(),
            "used_at": None,
            "created_at": now.isoformat(),
        }).execute()
        if not inserted.data:
            return generic
        reset_url = _staff_frontend_url("reset-password", raw_token)
        display_name = escape(user.get("name") or "there")
        expiry = auth.PASSWORD_RESET_TTL_MINUTES
        auth._send_email(
            recipient=email,
            subject="Reset your Learnora Teams password",
            text_body=f"Hi {user.get('name') or 'there'},\n\nUse this secure link to reset your Learnora Teams password:\n{reset_url}\n\nThis link expires in {expiry} minutes. If you did not request this, ignore this email.\n\nLearnora Teams",
            html_body=f"""<!doctype html><html><body style="margin:0;background:#f8fafc;font-family:Arial,sans-serif;color:#111827;"><div style="max-width:600px;margin:40px auto;padding:32px;background:#ffffff;border-radius:20px;border:1px solid #e5e7eb;"><h1>Reset your Learnora Teams password</h1><p>Hi {display_name},</p><p>We received a request to reset your staff account password.</p><p style="margin:28px 0;"><a href="{reset_url}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;padding:14px 22px;border-radius:10px;font-weight:bold;">Reset password</a></p><p style="font-size:13px;color:#64748b;">This link expires in {expiry} minutes.</p><p style="font-size:13px;color:#94a3b8;">If you did not request this, you can safely ignore this email.</p></div></body></html>""",
        )
    except Exception:
        log.warning("Staff password reset email could not be sent")
        auth.log_security_event(action="internal_staff_password_reset_email_failed", email=email, request=request)
        return generic
    auth.log_security_event(action="internal_staff_password_reset_requested", email=email, request=request)
    return generic


@router.post("/reset-password")
def staff_reset_password(payload: StaffResetPasswordRequest, request: Request):
    raw_token = payload.token.strip()
    auth.check_password_rules(payload.new_password)
    if payload.new_password != payload.confirm_password:
        raise HTTPException(400, "New passwords do not match.")

    reset_rate_keys = auth._email_flow_rate_keys(
        "staff-password-reset-submit", auth._hash_token(raw_token), request
    )
    if auth._email_flow_is_limited(reset_rate_keys):
        raise HTTPException(429, "Too many password reset attempts. Request a new link later.")
    auth._record_email_flow_attempt(reset_rate_keys)
    record = _staff_token_record(raw_token, "staff")
    user_rows = (
        supabase.table("users")
        .select("id,email,role,email_verified,account_status")
        .eq("id", record["account_id"])
        .eq("email", record["email"])
        .limit(1)
        .execute()
    ).data or []
    if not user_rows or user_rows[0].get("role") != "staff" or user_rows[0].get("email_verified") is not True or user_rows[0].get("account_status") not in {None, "active"}:
        raise HTTPException(409, "This staff account is no longer eligible for password recovery.")
    staff_rows = (
        supabase.table("learnora_staff_accounts")
        .select("id,status")
        .eq("user_id", record["account_id"])
        .eq("status", "active")
        .limit(1)
        .execute()
    ).data or []
    if not staff_rows:
        raise HTTPException(409, "This staff account is no longer eligible for password recovery.")

    now = datetime.now(timezone.utc)
    _claim_staff_token(record, now)
    updated = (
        supabase.table("users")
        .update({"password_hash": hash_password(payload.new_password), "password_changed_at": now.isoformat()})
        .eq("id", record["account_id"])
        .eq("email", record["email"])
        .execute()
    ).data or []
    if not updated:
        raise HTTPException(503, "The password could not be updated. Request a new reset link.")
    supabase.table("password_reset_tokens").update({"used_at": now.isoformat()}).eq(
        "account_id", record["account_id"]
    ).eq("account_type", "staff").is_("used_at", "null").execute()
    auth.log_audit_event(action="internal_staff_password_reset", email=record["email"], account_type="staff", role="staff", request=request)
    auth.log_security_event(action="internal_staff_password_reset", email=record["email"], request=request)
    return {"success": True, "message": "Your password has been reset. Sign in with your new password."}


@router.post("/change-password")
def internal_change_password(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    staff: InternalStaffContext = Depends(get_current_staff),
):
    """Change the signed-in staff member's password and invalidate older sessions."""
    auth.check_password_rules(payload.new_password)
    if payload.new_password != payload.confirm_password:
        raise HTTPException(400, "New passwords do not match")
    if payload.current_password == payload.new_password:
        raise HTTPException(400, "New password must be different from the current password")

    account_rows = (
        supabase.table("users")
        .select("id,password_hash")
        .eq("id", staff.user_id)
        .limit(1)
        .execute()
    ).data or []
    if not account_rows:
        raise HTTPException(404, "Staff identity not found")

    valid, _ = verify_password(payload.current_password, str(account_rows[0].get("password_hash") or ""))
    if not valid:
        auth.log_security_event(
            action="failed_internal_staff_password_change",
            email=staff.email,
            request=request,
        )
        raise HTTPException(401, "Current password is incorrect")

    changed_at = datetime.now(timezone.utc)
    update_result = (
        supabase.table("users")
        .update({
            "password_hash": hash_password(payload.new_password),
            "password_changed_at": changed_at.isoformat(),
        })
        .eq("id", staff.user_id)
        .execute()
    )
    if not update_result.data:
        raise HTTPException(500, "Password was not changed")
    if staff.status == "pending_activation":
        activation = (
            supabase.table("learnora_staff_accounts")
            .update({"status": "active", "joined_at": changed_at.isoformat()})
            .eq("id", staff.staff_id)
            .eq("status", "pending_activation")
            .execute()
        )
        if not activation.data:
            raise HTTPException(500, "Password changed, but staff activation did not complete. Contact a platform administrator.")

    auth.log_audit_event(
        action="internal_staff_password_changed",
        email=staff.email,
        account_type="staff",
        role="staff",
        request=request,
    )
    auth.log_security_event(
        action="internal_staff_password_changed",
        email=staff.email,
        request=request,
    )

    now = time.time()
    fresh_token = jwt.encode(
        {
            "sub": staff.email,
            "email": staff.email,
            "role": "staff",
            "account_type": "staff",
            "context": "internal",
            "iss": INTERNAL_TOKEN_ISSUER,
            "aud": INTERNAL_TOKEN_AUDIENCE,
            "jti": secrets.token_urlsafe(32),
            "iat": now,
            "exp": now + INTERNAL_TOKEN_TTL,
        },
        INTERNAL_JWT_SECRET,
        algorithm=ALGORITHM,
    )
    refreshed_staff = _load_staff_context(staff.email)
    return deliver_auth_token(
        request,
        response,
        fresh_token,
        {
            "status": "success",
            "message": "Password changed successfully. Other sessions have been signed out.",
            "staff": refreshed_staff.model_dump(),
        },
        cookie_name=TEAM_COOKIE_NAME,
        cookie_max_age=INTERNAL_TOKEN_TTL,
    )

@router.post("/logout")
def internal_logout(request: Request, response: Response):
    clear_auth_cookie(response, TEAM_COOKIE_NAME)
    authorization = request.headers.get("authorization", "")
    scheme, separator, credentials = authorization.partition(" ")
    token_value = request.cookies.get(TEAM_COOKIE_NAME) or (
        credentials.strip() if separator and scheme.lower() == "bearer" else None
    )
    try:
        auth.revoke_auth_token(token_value)
    except HTTPException as exc:
        response.status_code = exc.status_code
        return {"success": False, "message": exc.detail}
    return {"success": True}


def _staff_permission_keys(role_ids: list[str]) -> list[str]:
    if not role_ids:
        return []
    permission_rows = supabase.table("learnora_staff_role_permissions").select(
        "learnora_permissions!inner(permission_key)"
    ).in_("role_id", role_ids).execute().data or []
    permissions = []
    for row in permission_rows:
        related = row.get("learnora_permissions")
        if isinstance(related, dict) and related.get("permission_key"):
            permissions.append(str(related["permission_key"]))
        elif isinstance(related, list):
            permissions.extend(
                str(item["permission_key"])
                for item in related
                if isinstance(item, dict) and item.get("permission_key")
            )
    return sorted(set(permissions))


@router.get("/me")
def internal_me(staff: InternalStaffContext = Depends(get_current_staff)):
    payload = staff.model_dump()
    payload["permissions"] = _staff_permission_keys(staff.role_ids)
    return {"status": "success", "staff": payload}
