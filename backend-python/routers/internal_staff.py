"""Learnora internal staff management API."""
import os
import secrets
from datetime import datetime, timedelta, timezone
from html import escape
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from . import auth
from .auth import hash_password, log_audit_event, norm_email, supabase
from .internal_auth import InternalStaffContext, get_current_staff, require_internal_permission
from .internal_notifications import create_staff_notification, notify_staff_with_permission

# Backwards-compatible alias used by older internal staff routes.
require_permission = require_internal_permission

router=APIRouter(prefix="/api/internal/staff",tags=["Internal Staff"])
SAFE="id,user_id,employee_code,job_title,status,joined_at,left_at,created_by,created_at,updated_at"

class CreateStaffRequest(BaseModel):
    email:str
    name:str=Field(...,min_length=1,max_length=150)
    job_title:Optional[str]=None
    employee_code:Optional[str]=None
    role_slug:str="support"

class UpdateStaffRequest(BaseModel):
    name:Optional[str]=None
    job_title:Optional[str]=None
    employee_code:Optional[str]=None
    status:Optional[str]=None

class AssignRoleRequest(BaseModel):
    role_slug:str

def staff_row(staff_id):
    r=supabase.table("learnora_staff_accounts").select(SAFE).eq("id",staff_id).limit(1).execute()
    return r.data[0] if r.data else None

def role_row(slug):
    r=supabase.table("learnora_staff_roles").select("id,name,slug,description,status").eq("slug",slug.strip().lower()).limit(1).execute()
    return r.data[0] if r.data else None


def staff_has_role(staff_id, role_slug):
    role = role_row(role_slug)
    if not role:
        return False
    assignment = (
        supabase.table("learnora_staff_role_assignments")
        .select("id")
        .eq("staff_id", staff_id)
        .eq("role_id", role["id"])
        .eq("status", "active")
        .limit(1)
        .execute()
    )
    return bool(assignment.data)


def active_super_admin_count():
    role = role_row("super_admin")
    if not role:
        return 0
    assignments = (
        supabase.table("learnora_staff_role_assignments")
        .select("staff_id")
        .eq("role_id", role["id"])
        .eq("status", "active")
        .execute()
    )
    staff_ids = list({row["staff_id"] for row in (assignments.data or []) if row.get("staff_id")})
    if not staff_ids:
        return 0
    active_staff = (
        supabase.table("learnora_staff_accounts")
        .select("id")
        .in_("id", staff_ids)
        .eq("status", "active")
        .execute()
    )
    return len(active_staff.data or [])

def payload(row):
    u=supabase.table("users").select("id,email,name,role").eq("id",row["user_id"]).limit(1).execute()
    a=supabase.table("learnora_staff_role_assignments").select("role_id").eq("staff_id",row["id"]).eq("status","active").execute()
    ids=[x["role_id"] for x in (a.data or [])]
    roles=supabase.table("learnora_staff_roles").select("id,name,slug,description").in_("id",ids).execute().data if ids else []
    m=supabase.table("learnora_staff_team_members").select("team_id,team_role,status").eq("staff_id",row["id"]).eq("status","active").execute()
    return {"staff":row,"user":u.data[0] if u.data else {}, "roles":roles or [],"teams":m.data or []}

@router.get("")
def list_staff(staff:InternalStaffContext=Depends(require_internal_permission("staff.view"))):
    r=supabase.table("learnora_staff_accounts").select(SAFE).order("created_at",desc=True).execute()
    return {"success":True,"staff":[payload(x) for x in (r.data or [])]}

@router.get("/roles/catalog")
def roles(staff:InternalStaffContext=Depends(require_internal_permission("staff.roles"))):
    role_rows=supabase.table("learnora_staff_roles").select("id,name,slug,description,is_system_role,status").order("name").execute()
    permission_rows=supabase.table("learnora_permissions").select("id,permission_key,name,description,category").order("category").order("permission_key").execute()
    mapping_rows=supabase.table("learnora_staff_role_permissions").select("role_id,permission_id").execute()
    return {
        "success":True,
        "roles":role_rows.data or [],
        "permissions":permission_rows.data or [],
        "role_permissions":mapping_rows.data or [],
    }

@router.get("/departments/catalog")
def departments(staff:InternalStaffContext=Depends(require_internal_permission("staff.departments"))):
    r=supabase.table("learnora_departments").select("id,name,slug,description,status").order("name").execute()
    return {"success":True,"departments":r.data or []}

@router.get("/{staff_id}")
def get_staff(staff_id:str,staff:InternalStaffContext=Depends(get_current_staff),_:InternalStaffContext=Depends(require_internal_permission("staff.view"))):
    row=staff_row(staff_id)
    if not row:raise HTTPException(404,"Staff account not found")
    return {"success":True,**payload(row)}

def _send_staff_invitation(user_id: str, email: str, name: Optional[str], request: Optional[Request] = None) -> None:
    now = datetime.now(timezone.utc)
    supabase.table("password_reset_tokens").update({"used_at": now.isoformat()}).eq(
        "account_id", user_id
    ).eq("account_type", "staff_invitation").is_("used_at", "null").execute()

    raw_token = auth._generate_raw_token()
    token_hash = auth._hash_token(raw_token)
    expires_at = now + timedelta(minutes=auth.EMAIL_VERIFICATION_TTL_MINUTES)
    inserted = supabase.table("password_reset_tokens").insert({
        "account_id": user_id,
        "email": email,
        "account_type": "staff_invitation",
        "token_hash": token_hash,
        "expires_at": expires_at.isoformat(),
        "used_at": None,
        "created_at": now.isoformat(),
    }).execute()
    if not inserted.data:
        raise RuntimeError("Staff invitation token was not created")

    frontend_url = os.getenv("INTERNAL_FRONTEND_URL", "https://teamslearnora.vercel.app").strip().rstrip("/")
    invitation_url = f"{frontend_url}/activate-account#token={raw_token}"
    display_name = escape(name or "there")
    expiry_minutes = auth.EMAIL_VERIFICATION_TTL_MINUTES
    text_body = (
        f"Hi {name or 'there'},\n\n"
        "You have been invited to join Learnora Teams.\n\n"
        f"Set your password and verify your work email using this secure link:\n{invitation_url}\n\n"
        f"This invitation expires in {expiry_minutes} minutes. "
        "If you were not expecting this invitation, you can ignore this email.\n\nLearnora Teams"
    )
    html_body = f"""<!doctype html>
<html><body style="margin:0;background:#f8fafc;font-family:Arial,sans-serif;color:#111827;">
<div style="max-width:600px;margin:40px auto;padding:32px;background:#ffffff;border-radius:20px;border:1px solid #e5e7eb;">
<h1 style="margin:0 0 16px;color:#111827;">You are invited to Learnora Teams</h1>
<p style="line-height:1.7;">Hi {display_name},</p>
<p style="line-height:1.7;">An administrator has created a staff account for you. Set your password and verify your work email to activate your access.</p>
<p style="margin:28px 0;"><a href="{invitation_url}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;padding:14px 22px;border-radius:10px;font-weight:bold;">Accept invitation</a></p>
<p style="font-size:13px;color:#64748b;line-height:1.6;">This invitation expires in {expiry_minutes} minutes. A new invitation can be sent by a workspace administrator.</p>
<p style="font-size:13px;color:#94a3b8;line-height:1.6;">If you were not expecting this invitation, you can safely ignore this email.</p>
</div></body></html>"""
    try:
        auth._send_email(
            recipient=email,
            subject="Your Learnora Teams invitation",
            text_body=text_body,
            html_body=html_body,
        )
    except Exception:
        auth.log_security_event(action="internal_staff_invitation_email_failed", email=email, request=request)
        raise


@router.post("",status_code=201)
def create_staff(body:CreateStaffRequest,request:Request,staff:InternalStaffContext=Depends(require_internal_permission("staff.create"))):
    email=norm_email(body.email); role=role_row(body.role_slug)
    if not role:raise HTTPException(400,"Unknown staff role")
    if role.get("status") != "active":raise HTTPException(409,"This staff role is not active")
    if supabase.table("users").select("id").eq("email",email).limit(1).execute().data:raise HTTPException(409,"A Learnora identity already exists for this email")
    creator_id=staff.user_id
    ur=supabase.table("users").insert({"email":email,"name":body.name.strip(),"password_hash":hash_password(secrets.token_urlsafe(48)),"role":"staff","is_paid":False,"sub_status":"active","email_verified":False,"email_verified_at":None}).execute()
    if not ur.data:raise HTTPException(500,"Unable to create staff identity")
    uid=ur.data[0]["id"]
    sr=supabase.table("learnora_staff_accounts").insert({"user_id":uid,"employee_code":body.employee_code,"job_title":body.job_title,"status":"pending_activation","joined_at":None,"created_by":creator_id}).execute()
    if not sr.data:
        supabase.table("users").delete().eq("id",uid).execute()
        raise HTTPException(500,"Unable to create staff account")
    staff_id=sr.data[0]["id"]
    try:
        assignment=supabase.table("learnora_staff_role_assignments").insert({"staff_id":staff_id,"role_id":role["id"],"status":"active"}).execute()
        if not assignment.data:
            raise RuntimeError("Staff role assignment was not returned")
    except Exception:
        supabase.table("learnora_staff_role_assignments").delete().eq("staff_id",staff_id).execute()
        supabase.table("learnora_staff_accounts").delete().eq("id",staff_id).execute()
        supabase.table("users").delete().eq("id",uid).execute()
        raise HTTPException(503,"Unable to assign the initial staff role. The account was not created.") from None

    invitation_sent=True
    try:
        _send_staff_invitation(uid,email,body.name.strip(),request)
    except Exception:
        invitation_sent=False
    log_audit_event(action="internal_staff_created",email=staff.email,account_type="staff",role="internal_staff",request=request,metadata={"staff_id":staff_id,"invitation_sent":invitation_sent})
    return {
        "success":True,
        "invitation_sent":invitation_sent,
        "message":"Staff account created and invitation sent." if invitation_sent else "Staff account created, but invitation delivery could not be confirmed. Resend the invitation from the staff record.",
        **payload(sr.data[0]),
    }


@router.post("/{staff_id}/resend-invitation")
def resend_staff_invitation(staff_id:str,request:Request,staff:InternalStaffContext=Depends(require_internal_permission("staff.update"))):
    row=staff_row(staff_id)
    if not row:raise HTTPException(404,"Staff account not found")
    if row.get("status")!="pending_activation":raise HTTPException(409,"An invitation can only be resent to a staff member who has not activated their account")
    users=supabase.table("users").select("id,email,name,email_verified,role").eq("id",row["user_id"]).limit(1).execute()
    if not users.data or users.data[0].get("role")!="staff":
        raise HTTPException(409,"This staff identity is not eligible for an activation invitation")
    user=users.data[0]
    try:
        _send_staff_invitation(user["id"],user["email"],user.get("name"),request)
    except Exception:
        raise HTTPException(503,"The invitation email could not be sent. Please try again later.") from None
    log_audit_event(action="internal_staff_invitation_resent",email=staff.email,account_type="staff",role="internal_staff",request=request,metadata={"staff_id":staff_id})
    return {"success":True,"message":"A new staff invitation has been sent."}


@router.patch("/{staff_id}")
def update_staff(staff_id:str,body:UpdateStaffRequest,request:Request,staff:InternalStaffContext=Depends(require_internal_permission("staff.update"))):
    row=staff_row(staff_id)
    if not row:raise HTTPException(404,"Staff account not found")
    if body.status is not None and body.status not in {"active","suspended","deactivated"}:
        raise HTTPException(400,"Staff status must be active, suspended or deactivated")
    if row.get("status") == "pending_activation" and body.status == "active":
        raise HTTPException(409,"A pending staff member must activate their own account by changing the initial password")
    if body.status in {"deactivated", "suspended"} and staff_id == staff.staff_id:
        raise HTTPException(409,"You cannot suspend or deactivate your own staff account")
    if body.status in {"deactivated", "suspended"} and staff_has_role(staff_id, "super_admin") and active_super_admin_count() <= 1:
        raise HTTPException(409,"The last active super-administrator cannot be deactivated")
    if body.name is not None and len(body.name.strip()) < 2:
        raise HTTPException(400,"Staff name must contain at least two characters")
    status_changed = body.status is not None and body.status != row.get("status")
    user_updates = {}
    if body.name is not None:
        user_updates["name"] = body.name.strip()
    if status_changed:
        # Treat a staff access-state transition as a session-revocation event.
        # This prevents old JWTs becoming valid again if a suspended account is reactivated.
        user_updates["password_changed_at"] = datetime.now(timezone.utc).isoformat()
    if user_updates:
        user_update = supabase.table("users").update(user_updates).eq("id", row["user_id"]).execute()
        if status_changed and not user_update.data:
            raise HTTPException(503, "Staff sessions could not be invalidated. The account status was not changed.")
    updates={k:v for k,v in {"job_title":body.job_title,"employee_code":body.employee_code,"status":body.status}.items() if v is not None}
    if body.status=="deactivated":updates["left_at"]=datetime.now(timezone.utc).isoformat()
    elif body.status in {"active","suspended"}:updates["left_at"]=None
    if updates:
        status_update = supabase.table("learnora_staff_accounts").update(updates).eq("id",staff_id).execute()
        if status_changed and not status_update.data:
            raise HTTPException(503, "The staff status could not be updated. The account's existing sessions have been invalidated; ask the staff member to sign in again.")
    log_audit_event(action="internal_staff_updated",email=staff.email,account_type="staff",role="internal_staff",request=request,metadata={"staff_id":staff_id,"changed_fields":sorted([key for key,value in {"name":body.name,"job_title":body.job_title,"employee_code":body.employee_code,"status":body.status}.items() if value is not None])})
    if status_changed:
        status_labels = {
            "active": "activated",
            "suspended": "suspended",
            "deactivated": "deactivated",
        }
        notify_staff_with_permission(
            "staff.update",
            "staff_status_changed",
            "Staff account status changed",
            f"A staff account has been {status_labels[body.status]}. Review the staff record for details.",
            action_url="/staff",
            data={"staff_id": staff_id, "status": body.status},
            exclude_user_id=staff.user_id,
        )
    return {"success":True,**payload(staff_row(staff_id))}

@router.post("/{staff_id}/roles")
def assign_role(staff_id:str,body:AssignRoleRequest,request:Request,staff:InternalStaffContext=Depends(require_internal_permission("staff.roles"))):
    row=staff_row(staff_id); role=role_row(body.role_slug)
    if not row or not role:raise HTTPException(404,"Staff account or role not found")
    if row.get("status") in {"suspended","deactivated"}:raise HTTPException(409,"Roles cannot be assigned to a suspended or deactivated staff account")
    if role.get("status") != "active":raise HTTPException(409,"This staff role is not active")
    already_assigned=staff_has_role(staff_id,role["slug"])
    r=supabase.table("learnora_staff_role_assignments").upsert({"staff_id":staff_id,"role_id":role["id"],"status":"active"},on_conflict="staff_id,role_id").execute()
    log_audit_event(action="internal_staff_role_assigned",email=staff.email,account_type="staff",role="internal_staff",request=request,metadata={"staff_id":staff_id,"role_slug":role["slug"]})
    if r.data and not already_assigned:
        create_staff_notification(
            row["user_id"],
            "staff_role_assigned",
            "Staff access updated",
            f"The {role['name']} role has been assigned to your Learnora Teams account.",
            data={"role_slug": role["slug"]},
        )
    return {"success":True,"assignment":r.data[0] if r.data else None}

@router.delete("/{staff_id}/roles/{role_slug}")
def remove_role(staff_id:str,role_slug:str,request:Request,staff:InternalStaffContext=Depends(require_internal_permission("staff.roles"))):
    target=staff_row(staff_id)
    if not target:raise HTTPException(404,"Staff account not found")
    role=role_row(role_slug)
    if not role:raise HTTPException(404,"Role not found")
    if role_slug.strip().lower()=="super_admin" and staff_id==staff.staff_id:
        raise HTTPException(409,"You cannot remove your own super-administrator role")
    if role_slug.strip().lower()=="super_admin" and staff_has_role(staff_id, "super_admin") and active_super_admin_count() <= 1:
        raise HTTPException(409,"The last active super-administrator role cannot be removed")
    r=supabase.table("learnora_staff_role_assignments").update({"status":"inactive"}).eq("staff_id",staff_id).eq("role_id",role["id"]).execute()
    log_audit_event(action="internal_staff_role_removed",email=staff.email,account_type="staff",role="internal_staff",request=request,metadata={"staff_id":staff_id,"role_slug":role["slug"]})
    if r.data:
        create_staff_notification(
            target["user_id"],
            "staff_role_removed",
            "Staff access updated",
            f"The {role['name']} role has been removed from your Learnora Teams account.",
            data={"role_slug": role["slug"]},
        )
    return {"success":True,"updated":len(r.data or [])}
