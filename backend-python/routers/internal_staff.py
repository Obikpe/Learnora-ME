"""Learnora internal staff management API."""
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from .auth import hash_password, log_audit_event, norm_email, supabase
from .internal_auth import InternalStaffContext, get_current_staff, require_internal_permission

# Backwards-compatible alias used by older internal staff routes.
require_permission = require_internal_permission

router=APIRouter(prefix="/api/internal/staff",tags=["Internal Staff"])
SAFE="id,user_id,employee_code,job_title,status,joined_at,left_at,created_by,created_at,updated_at"

class CreateStaffRequest(BaseModel):
    email:str
    name:str=Field(...,min_length=1,max_length=150)
    password:str=Field(...,min_length=8,max_length=72)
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

@router.post("",status_code=201)
def create_staff(body:CreateStaffRequest,request:Request,staff:InternalStaffContext=Depends(require_internal_permission("staff.create"))):
    email=norm_email(body.email); role=role_row(body.role_slug)
    if not role:raise HTTPException(400,"Unknown staff role")
    if role.get("status") != "active":raise HTTPException(409,"This staff role is not active")
    if supabase.table("users").select("id").eq("email",email).limit(1).execute().data:raise HTTPException(409,"A Learnora identity already exists for this email")
    now=datetime.now(timezone.utc).isoformat()
    creator_id=staff.user_id
    ur=supabase.table("users").insert({"email":email,"name":body.name.strip(),"password_hash":hash_password(body.password),"role":"staff","is_paid":False,"sub_status":"active","email_verified":True}).execute()
    if not ur.data:raise HTTPException(500,"Unable to create staff identity")
    uid=ur.data[0]["id"]; created_by=creator_id
    sr=supabase.table("learnora_staff_accounts").insert({"user_id":uid,"employee_code":body.employee_code,"job_title":body.job_title,"status":"pending_activation","joined_at":None,"created_by":created_by}).execute()
    if not sr.data:
        supabase.table("users").delete().eq("id",uid).execute(); raise HTTPException(500,"Unable to create staff account")
    try:
        assignment = supabase.table("learnora_staff_role_assignments").insert({"staff_id":sr.data[0]["id"],"role_id":role["id"],"status":"active"}).execute()
        if not assignment.data:
            raise RuntimeError("Staff role assignment was not returned")
    except Exception:
        supabase.table("learnora_staff_accounts").delete().eq("id",sr.data[0]["id"]).execute()
        supabase.table("users").delete().eq("id",uid).execute()
        raise HTTPException(500,"Unable to assign the initial staff role") from None
    log_audit_event(action="internal_staff_created",email=staff.email,account_type="staff",role="internal_staff",request=request,metadata={"staff_id":sr.data[0]["id"]})
    return {"success":True,**payload(sr.data[0])}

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
    if body.name is not None:supabase.table("users").update({"name":body.name.strip()}).eq("id",row["user_id"]).execute()
    updates={k:v for k,v in {"job_title":body.job_title,"employee_code":body.employee_code,"status":body.status}.items() if v is not None}
    if body.status=="deactivated":updates["left_at"]=datetime.now(timezone.utc).isoformat()
    elif body.status in {"active","suspended"}:updates["left_at"]=None
    if updates:supabase.table("learnora_staff_accounts").update(updates).eq("id",staff_id).execute()
    log_audit_event(action="internal_staff_updated",email=staff.email,account_type="staff",role="internal_staff",request=request,metadata={"staff_id":staff_id,"changed_fields":sorted([key for key,value in {"name":body.name,"job_title":body.job_title,"employee_code":body.employee_code,"status":body.status}.items() if value is not None])})
    return {"success":True,**payload(staff_row(staff_id))}

@router.post("/{staff_id}/roles")
def assign_role(staff_id:str,body:AssignRoleRequest,request:Request,staff:InternalStaffContext=Depends(require_internal_permission("staff.roles"))):
    row=staff_row(staff_id); role=role_row(body.role_slug)
    if not row or not role:raise HTTPException(404,"Staff account or role not found")
    if row.get("status") in {"suspended","deactivated"}:raise HTTPException(409,"Roles cannot be assigned to a suspended or deactivated staff account")
    if role.get("status") != "active":raise HTTPException(409,"This staff role is not active")
    r=supabase.table("learnora_staff_role_assignments").upsert({"staff_id":staff_id,"role_id":role["id"],"status":"active"},on_conflict="staff_id,role_id").execute()
    log_audit_event(action="internal_staff_role_assigned",email=staff.email,account_type="staff",role="internal_staff",request=request,metadata={"staff_id":staff_id,"role_slug":role["slug"]})
    return {"success":True,"assignment":r.data[0] if r.data else None}

@router.delete("/{staff_id}/roles/{role_slug}")
def remove_role(staff_id:str,role_slug:str,request:Request,staff:InternalStaffContext=Depends(require_internal_permission("staff.roles"))):
    if not staff_row(staff_id):raise HTTPException(404,"Staff account not found")
    role=role_row(role_slug)
    if not role:raise HTTPException(404,"Role not found")
    if role_slug.strip().lower()=="super_admin" and staff_id==staff.staff_id:
        raise HTTPException(409,"You cannot remove your own super-administrator role")
    if role_slug.strip().lower()=="super_admin" and staff_has_role(staff_id, "super_admin") and active_super_admin_count() <= 1:
        raise HTTPException(409,"The last active super-administrator role cannot be removed")
    r=supabase.table("learnora_staff_role_assignments").update({"status":"inactive"}).eq("staff_id",staff_id).eq("role_id",role["id"]).execute()
    log_audit_event(action="internal_staff_role_removed",email=staff.email,account_type="staff",role="internal_staff",request=request,metadata={"staff_id":staff_id,"role_slug":role["slug"]})
    return {"success":True,"updated":len(r.data or [])}
