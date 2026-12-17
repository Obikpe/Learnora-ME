"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  addTeamMember, assignStaffRole, createDepartment, createStaff, createTeam,
  departments, removeStaffRole, removeTeamMember, staff, staffRoles, teams,
  updateDepartment, updateStaff, updateTeam, teamMembers, resendStaffInvitation,
} from "../lib/api";
import { publishStaffAssistantContext } from "../lib/staff-assistant-context";

type SectionKey = "staff" | "departments" | "teams";

const inputClass = "w-full rounded-lg border border-white/[.12] bg-[#0b0f14] px-3 py-2.5 text-sm text-slate-200 outline-none focus:border-[var(--gold)]";
const buttonClass = "inline-flex min-h-10 items-center justify-center border border-white/[.15] px-3 text-xs text-slate-200 hover:border-[var(--gold)] disabled:opacity-50";

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function StaffRecord({ item, onSelect, selected }: { item: any; onSelect: () => void; selected: boolean }) {
  return (
    <button type="button" onClick={onSelect} aria-pressed={selected} className={"w-full border-b border-white/[.07] p-4 text-left hover:bg-white/[.03] " + (selected ? "bg-white/[.04]" : "")}>
      <span className="flex flex-wrap items-center justify-between gap-3">
        <span>
          <span className="block text-sm font-semibold text-slate-100">{item.name || "Unnamed staff member"}</span>
          <span className="mt-1 block break-all text-xs text-slate-500">{item.email}</span>
        </span>
        <span className="text-right">
          <span className="block text-xs text-slate-300">{item.job_title || "Job title not set"}</span>
          <span className="mt-1 block text-[10px] uppercase tracking-wide text-slate-500">{item.status}</span>
        </span>
      </span>
      <span className="mt-2 flex flex-wrap gap-1.5">
        {(item.roles || []).map((role: any) => <span key={role.slug} className="border border-white/[.1] px-2 py-1 text-[10px] text-slate-400">{role.name || role.slug}</span>)}
      </span>
    </button>
  );
}

export default function PeopleOperationsPanel({ section, user }: { section: SectionKey; user: any }) {
  const permissions: string[] = user?.permissions || [];
  const canCreateStaff = permissions.includes("staff.create");
  const canUpdateStaff = permissions.includes("staff.update");
  const canManageRoles = permissions.includes("staff.roles");
  const canManageDepartments = permissions.includes("staff.departments");
  const canManageTeams = permissions.includes("staff.teams");
  const [records, setRecords] = useState<any[]>([]);
  const [roleOptions, setRoleOptions] = useState<any[]>([]);
  const [departmentOptions, setDepartmentOptions] = useState<any[]>([]);
  const [staffOptions, setStaffOptions] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [membersForTeamId, setMembersForTeamId] = useState("");
  const [loadedSection, setLoadedSection] = useState("");
  const [selected, setSelected] = useState<any | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [roleToAdd, setRoleToAdd] = useState("");
  const [memberToAdd, setMemberToAdd] = useState("");
  const [teamRole, setTeamRole] = useState("member");
  const [staffForm, setStaffForm] = useState({ email: "", name: "", job_title: "", employee_code: "", role_slug: "support" });
  const [editStaffForm, setEditStaffForm] = useState({ name: "", job_title: "", employee_code: "", status: "active" });
  const [departmentForm, setDepartmentForm] = useState({ name: "", slug: "", description: "" });
  const [teamForm, setTeamForm] = useState({ name: "", slug: "", description: "", department_id: "", manager_staff_id: "" });

  const load = useCallback(async (preserveId = "") => {
    await Promise.resolve();
    try {
      if (section === "staff") {
        const result = await staff();
        const rows = (result.staff || []).map((entry: any) => ({
          ...entry.staff,
          ...entry.user,
          id: entry.staff.id,
          staff_id: entry.staff.id,
          job_title: entry.staff.job_title,
          employee_code: entry.staff.employee_code,
          status: entry.staff.status,
          roles: entry.roles || [],
          teams: entry.teams || [],
        }));
        setRecords(rows);
        setStaffOptions(rows);
        if (canManageRoles) {
          const roleResult = await staffRoles();
          setRoleOptions(roleResult.roles || []);
        }
        if (preserveId) setSelected(rows.find((row: any) => row.id === preserveId) || null);
      } else if (section === "departments") {
        if (!canManageDepartments && !permissions.includes("staff.departments")) throw new Error("You do not have permission to view departments.");
        const result = await departments();
        const rows = result.departments || [];
        setRecords(rows);
        setDepartmentOptions(rows);
        if (preserveId) setSelected(rows.find((row: any) => row.id === preserveId) || null);
      } else {
        if (!canManageTeams) throw new Error("You do not have permission to manage internal teams.");
        const [teamResult, staffResult, departmentResult] = await Promise.all([
          teams(),
          permissions.includes("staff.view") ? staff() : Promise.resolve({ staff: [] }),
          permissions.includes("staff.departments") ? departments() : Promise.resolve({ departments: [] }),
        ]);
        const rows = teamResult.teams || [];
        const staffRows = (staffResult.staff || []).map((entry: any) => ({
          ...entry.staff, ...entry.user, id: entry.staff.id, staff_id: entry.staff.id,
          job_title: entry.staff.job_title, status: entry.staff.status,
        }));
        const departmentRows = departmentResult.departments || [];
        setRecords(rows);
        setStaffOptions(staffRows.filter((row: any) => row.status === "active"));
        setDepartmentOptions(departmentRows);
        if (preserveId) setSelected(rows.find((row: any) => row.id === preserveId) || null);
      }
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "The workspace records could not be loaded.");
    } finally {
      setLoading(false);
      setLoadedSection(section);
    }
  }, [section, canManageRoles, canManageDepartments, canManageTeams, permissions]);

  useEffect(() => { void Promise.resolve().then(() => load()); }, [load]);

  useEffect(() => {
    if (section !== "teams" || !selected?.id) return;
    let active = true;
    teamMembers(selected.id).then((result: any) => {
      if (active) { setMembers(result.members || []); setMembersForTeamId(selected.id); }
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Team members could not be loaded.");
    });
    return () => { active = false; };
  }, [section, selected?.id]);

  const visibleMembers = section === "teams" && membersForTeamId === selected?.id ? members : [];
  const isLoading = loading || loadedSection !== section;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return records;
    return records.filter(row => [
      row.name, row.email, row.slug, row.description, row.job_title, row.employee_code, row.status,
    ].filter(Boolean).join(" ").toLowerCase().includes(needle));
  }, [records, query]);

  function startCreate() {
    setEditingId("");
    setSelected(null);
    setError("");
    setNotice("");
    setFormOpen(true);
    if (section === "staff") setStaffForm({ email: "", name: "", job_title: "", employee_code: "", role_slug: roleOptions[0]?.slug || "support" });
    if (section === "departments") setDepartmentForm({ name: "", slug: "", description: "" });
    if (section === "teams") setTeamForm({ name: "", slug: "", description: "", department_id: "", manager_staff_id: "" });
  }

  function startEdit(row: any) {
    setSelected(row);
    setEditingId(row.id);
    setError("");
    setNotice("");
    setFormOpen(true);
    if (section === "staff") setEditStaffForm({
      name: row.name || "",
      job_title: row.job_title || "",
      employee_code: row.employee_code || "",
      status: row.status || "active",
    });
    if (section === "departments") setDepartmentForm({
      name: row.name || "", slug: row.slug || "", description: row.description || "",
    });
    if (section === "teams") setTeamForm({
      name: row.name || "", slug: row.slug || "", description: row.description || "",
      department_id: row.department_id || "", manager_staff_id: row.manager_staff_id || "",
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (section === "staff" && !editingId) {
        const created = await createStaff({ ...staffForm, email: staffForm.email.trim(), name: staffForm.name.trim(), job_title: staffForm.job_title.trim() || null, employee_code: staffForm.employee_code.trim() || null });
        setNotice(created?.invitation_sent === false
          ? "Staff account created, but invitation delivery could not be confirmed. Select the pending staff member and resend the invitation."
          : "Staff account created and an activation invitation has been emailed.");
        setStaffForm({ email: "", name: "", job_title: "", employee_code: "", role_slug: roleOptions[0]?.slug || "support" });
        setFormOpen(false);
        await load();
      } else if (section === "staff" && editingId) {
        await updateStaff(editingId, {
          name: editStaffForm.name.trim(),
          job_title: editStaffForm.job_title.trim() || null,
          employee_code: editStaffForm.employee_code.trim() || null,
          status: editStaffForm.status,
        });
        setNotice("Staff record updated.");
        setFormOpen(false);
        await load(editingId);
      } else if (section === "departments") {
        const payload = { ...departmentForm, name: departmentForm.name.trim(), slug: slugify(departmentForm.slug || departmentForm.name), description: departmentForm.description.trim() || null };
        if (editingId) await updateDepartment(editingId, payload);
        else await createDepartment(payload);
        setNotice(editingId ? "Department updated." : "Department created.");
        setFormOpen(false);
        await load(editingId);
      } else if (section === "teams") {
        const payload = { ...teamForm, name: teamForm.name.trim(), slug: slugify(teamForm.slug || teamForm.name), description: teamForm.description.trim() || null, department_id: teamForm.department_id || null, manager_staff_id: teamForm.manager_staff_id || null };
        if (editingId) await updateTeam(editingId, payload);
        else await createTeam(payload);
        setNotice(editingId ? "Team updated." : "Team created.");
        setFormOpen(false);
        await load(editingId);
      }
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "The change could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(staffId: string, roleSlug: string, remove = false) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (remove) await removeStaffRole(staffId, roleSlug);
      else await assignStaffRole(staffId, roleSlug);
      setNotice(remove ? "Staff role removed." : "Staff role assigned.");
      await load(staffId);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "The role assignment could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  async function changeMember(staffId: string, remove = false) {
    if (!selected?.id) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (remove) await removeTeamMember(selected.id, staffId);
      else await addTeamMember(selected.id, { staff_id: staffId, team_role: teamRole });
      const result = await teamMembers(selected.id);
      setMembers(result.members || []);
      setMembersForTeamId(selected.id);
      setNotice(remove ? "Team member removed." : "Team member added.");
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Team membership could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<SectionKey, string> = {
    staff: "Staff and access",
    departments: "Departments",
    teams: "Internal teams",
  };
  const descriptions: Record<SectionKey, string> = {
    staff: "Create internal staff accounts, maintain staff records and manage role assignments.",
    departments: "Create and maintain the departments used to organise internal teams.",
    teams: "Create internal teams, appoint managers and maintain team membership.",
  };
  const canCreate = section === "staff" ? canCreateStaff : section === "departments" ? canManageDepartments : canManageTeams;
  const canEdit = section === "staff" ? canUpdateStaff : section === "departments" ? canManageDepartments : canManageTeams;
  const noPermission = section === "staff" ? !permissions.includes("staff.view") : section === "departments" ? !canManageDepartments : !canManageTeams;

  useEffect(() => {
    const assistantTitle = section === "staff" ? "People and access" : section === "departments" ? "Departments" : "Internal teams";
    const selectedSummary = selected ? section === "staff" ? {
      name: selected.name || null, job_title: selected.job_title || null, status: selected.status || null,
      roles: (selected.roles || []).map((role: any) => role.slug),
      team_memberships: (selected.teams || []).map((team: any) => ({ team_id: team.team_id, team_role: team.team_role })),
    } : section === "teams" ? {
      name: selected.name, slug: selected.slug, description: selected.description || null,
      department_id: selected.department_id || null, manager_staff_id: selected.manager_staff_id || null,
      member_status_counts: visibleMembers.reduce((counts: Record<string, number>, member: any) => {
        const key = String(member.status || "unknown"); counts[key] = (counts[key] || 0) + 1; return counts;
      }, {}),
    } : { name: selected.name, slug: selected.slug, description: selected.description || null } : null;
    publishStaffAssistantContext(assistantTitle, JSON.stringify({
      selected_record: selectedSummary,
      visible_record_count: records.length,
      section,
      note: "Only internal staff directory and organisation structure data available to the signed-in staff role is supplied."
    }));
  }, [section, selected, records.length, visibleMembers]);

  return (
    <section className="mt-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[.1] pb-5">
        <div>
          <p className="section-kicker">People and access / Management</p>
          <h2 className="mt-2 font-display text-3xl">{titles[section]}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">{descriptions[section]}</p>
        </div>
        {canCreate && <button type="button" onClick={startCreate} className="action inline-flex min-h-10 items-center gap-2 px-4 text-xs">Create {section === "staff" ? "staff account" : section === "departments" ? "department" : "team"}</button>}
      </header>

      {noPermission ? <p className="mt-5 border border-amber-300/20 p-4 text-sm text-amber-100">Your staff role does not have permission to use this workspace.</p> : (
        <>
          {error && <p role="alert" className="mt-4 border border-red-300/20 bg-red-300/[.04] p-3 text-sm text-red-200">{error}</p>}
          {notice && <p role="status" className="mt-4 border border-emerald-300/20 bg-emerald-300/[.04] p-3 text-sm text-emerald-100">{notice}</p>}
          {formOpen && (
            <form onSubmit={submit} className="mt-5 grid gap-4 border border-white/[.12] bg-[#11171e] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-white">{editingId ? "Edit record" : "Create record"}</h3>
                <button type="button" className={buttonClass} onClick={() => setFormOpen(false)}>Close</button>
              </div>
              {section === "staff" && !editingId && (
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="text-xs text-slate-400">Full name<input className={inputClass} required value={staffForm.name} onChange={e => setStaffForm(v => ({ ...v, name: e.target.value }))} /></label>
                  <label className="text-xs text-slate-400">Email address<input type="email" className={inputClass} required value={staffForm.email} onChange={e => setStaffForm(v => ({ ...v, email: e.target.value }))} /></label>
                  <label className="text-xs text-slate-400">Job title<input className={inputClass} value={staffForm.job_title} onChange={e => setStaffForm(v => ({ ...v, job_title: e.target.value }))} /></label>
                  <label className="text-xs text-slate-400">Employee code<input className={inputClass} value={staffForm.employee_code} onChange={e => setStaffForm(v => ({ ...v, employee_code: e.target.value }))} /></label>
                  <label className="text-xs text-slate-400">Initial role<select className={inputClass} value={staffForm.role_slug} onChange={e => setStaffForm(v => ({ ...v, role_slug: e.target.value }))}>{roleOptions.map(role => <option key={role.slug} value={role.slug}>{role.name}</option>)}</select></label>
                  <p className="text-xs leading-5 text-amber-100/80 md:col-span-2">The staff member will receive a secure, time-limited invitation to verify their work email and set their own password before accessing Teams.</p>
                </div>
              )}
              {section === "staff" && editingId && (
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="text-xs text-slate-400">Full name<input className={inputClass} required value={editStaffForm.name} onChange={e => setEditStaffForm(v => ({ ...v, name: e.target.value }))} /></label>
                  <label className="text-xs text-slate-400">Job title<input className={inputClass} value={editStaffForm.job_title} onChange={e => setEditStaffForm(v => ({ ...v, job_title: e.target.value }))} /></label>
                  <label className="text-xs text-slate-400">Employee code<input className={inputClass} value={editStaffForm.employee_code} onChange={e => setEditStaffForm(v => ({ ...v, employee_code: e.target.value }))} /></label>
                  <label className="text-xs text-slate-400">Account status<select className={inputClass} value={editStaffForm.status} onChange={e => setEditStaffForm(v => ({ ...v, status: e.target.value }))}><option value="active">Active</option><option value="suspended">Suspended</option><option value="deactivated">Deactivated</option></select></label>
                </div>
              )}
              {section === "departments" && (
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="text-xs text-slate-400">Department name<input className={inputClass} required minLength={2} value={departmentForm.name} onChange={e => setDepartmentForm(v => ({ ...v, name: e.target.value, slug: editingId ? v.slug : slugify(e.target.value) }))} /></label>
                  <label className="text-xs text-slate-400">Slug<input className={inputClass} required minLength={2} value={departmentForm.slug} onChange={e => setDepartmentForm(v => ({ ...v, slug: e.target.value }))} /></label>
                  <label className="text-xs text-slate-400 md:col-span-2">Description<textarea className={inputClass} rows={3} value={departmentForm.description} onChange={e => setDepartmentForm(v => ({ ...v, description: e.target.value }))} /></label>
                </div>
              )}
              {section === "teams" && (
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="text-xs text-slate-400">Team name<input className={inputClass} required minLength={2} value={teamForm.name} onChange={e => setTeamForm(v => ({ ...v, name: e.target.value, slug: editingId ? v.slug : slugify(e.target.value) }))} /></label>
                  <label className="text-xs text-slate-400">Slug<input className={inputClass} required minLength={2} value={teamForm.slug} onChange={e => setTeamForm(v => ({ ...v, slug: e.target.value }))} /></label>
                  <label className="text-xs text-slate-400">Department<select disabled={!permissions.includes("staff.departments")} className={inputClass} value={teamForm.department_id} onChange={e => setTeamForm(v => ({ ...v, department_id: e.target.value }))}><option value="">No department</option>{departmentOptions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  <label className="text-xs text-slate-400">Team manager<select disabled={!permissions.includes("staff.view")} className={inputClass} value={teamForm.manager_staff_id} onChange={e => setTeamForm(v => ({ ...v, manager_staff_id: e.target.value }))}><option value="">Not assigned</option>{staffOptions.map(item => <option key={item.id} value={item.id}>{item.name || item.email}</option>)}</select></label>
                  <label className="text-xs text-slate-400 md:col-span-2">Description<textarea className={inputClass} rows={3} value={teamForm.description} onChange={e => setTeamForm(v => ({ ...v, description: e.target.value }))} /></label>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={busy} className="action min-h-10 px-4 text-xs">{busy ? "Saving…" : editingId ? "Save changes" : "Create"}</button>
                <button type="button" disabled={busy} className={buttonClass} onClick={() => setFormOpen(false)}>Cancel</button>
              </div>
            </form>
          )}

          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,.8fr)]">
            <div className="overflow-hidden border border-white/[.1] bg-[#11171e]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.08] p-3">
                <span className="text-xs text-slate-400">{isLoading ? "Loading records…" : records.length + " records"}</span>
                <input aria-label="Search records" placeholder="Search records" className={inputClass + " max-w-xs"} value={query} onChange={e => setQuery(e.target.value)} />
              </div>
              {isLoading ? <p className="p-5 text-sm text-slate-500">Loading…</p> : filtered.length ? (
                <div>
                  {section === "staff" ? filtered.map(item => <StaffRecord key={item.id} item={item} selected={selected?.id === item.id} onSelect={() => { setSelected(item); setFormOpen(false); }} />) :
                    filtered.map(item => (
                      <button key={item.id} type="button" onClick={() => { setSelected(item); setFormOpen(false); }} aria-pressed={selected?.id === item.id} className={"w-full border-b border-white/[.07] p-4 text-left hover:bg-white/[.03] " + (selected?.id === item.id ? "bg-white/[.04]" : "")}>
                        <span className="block text-sm font-semibold text-slate-100">{item.name}</span>
                        <span className="mt-1 block text-xs text-slate-500">{item.slug} · {item.description || "No description"}</span>
                      </button>
                    ))
                  }
                </div>
              ) : <p className="p-5 text-sm text-slate-500">No matching records were returned by the backend.</p>}
            </div>

            <aside className="border border-white/[.1] bg-[#11171e] p-5">
              {!selected ? <p className="text-sm text-slate-500">Select a record to review its details and available actions.</p> : section === "staff" ? (
                <>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Staff record</p>
                  <h3 className="mt-2 break-words text-lg font-semibold text-white">{selected.name}</h3>
                  <p className="mt-1 break-all text-xs text-slate-500">{selected.email}</p>
                  <p className="mt-4 text-xs text-slate-400">{selected.job_title || "Job title not set"} · {selected.status}</p>
                  {canEdit && <button type="button" className={buttonClass + " mt-4"} onClick={() => startEdit(selected)}>Edit staff record</button>}
                  {canEdit && selected.status === "pending_activation" && <button type="button" disabled={busy} className={buttonClass + " mt-2"} onClick={async () => { setBusy(true); setError(""); setNotice(""); try { await resendStaffInvitation(selected.id); setNotice("A new activation invitation has been sent."); } catch (reason: unknown) { setError(reason instanceof Error ? reason.message : "The invitation could not be resent."); } finally { setBusy(false); } }}>Resend activation invitation</button>}
                  <div className="mt-5 border-t border-white/[.08] pt-4">
                    <p className="text-xs font-semibold text-slate-300">Assigned roles</p>
                    <div className="mt-2 flex flex-wrap gap-2">{(selected.roles || []).map((role: any) => <span key={role.slug} className="inline-flex items-center gap-2 border border-white/[.1] px-2 py-1 text-[10px] text-slate-300">{role.name || role.slug}{canManageRoles && <button type="button" disabled={busy} onClick={() => void changeRole(selected.id, role.slug, true)} aria-label={"Remove " + role.slug} className="text-red-200">×</button>}</span>)}</div>
                    {canManageRoles && <div className="mt-3 flex flex-wrap gap-2"><select aria-label="Role to assign" className={inputClass + " min-w-0 flex-1"} value={roleToAdd} onChange={e => setRoleToAdd(e.target.value)}><option value="">Choose role</option>{roleOptions.filter(role => !(selected.roles || []).some((assigned: any) => assigned.slug === role.slug) && role.status === "active").map(role => <option key={role.slug} value={role.slug}>{role.name}</option>)}</select><button type="button" disabled={busy || !roleToAdd} className={buttonClass} onClick={() => { void changeRole(selected.id, roleToAdd); setRoleToAdd(""); }}>Assign</button></div>}
                  </div>
                  <div className="mt-5 border-t border-white/[.08] pt-4"><p className="text-xs font-semibold text-slate-300">Team memberships</p>{(selected.teams || []).length ? (selected.teams || []).map((item: any) => <p key={item.team_id} className="mt-2 text-xs text-slate-500">{item.team_id} · {item.team_role}</p>) : <p className="mt-2 text-xs text-slate-500">No active team memberships returned.</p>}</div>
                </>
              ) : section === "departments" ? (
                <>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Department</p>
                  <h3 className="mt-2 text-lg font-semibold text-white">{selected.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">{selected.slug}</p>
                  <p className="mt-3 text-sm leading-6 text-slate-400">{selected.description || "No description."}</p>
                  {canEdit && <button type="button" className={buttonClass + " mt-4"} onClick={() => startEdit(selected)}>Edit department</button>}
                </>
              ) : (
                <>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Internal team</p>
                  <h3 className="mt-2 text-lg font-semibold text-white">{selected.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">{selected.slug}</p>
                  <p className="mt-3 text-sm leading-6 text-slate-400">{selected.description || "No description."}</p>
                  {canEdit && <button type="button" className={buttonClass + " mt-4"} onClick={() => startEdit(selected)}>Edit team</button>}
                  <div className="mt-5 border-t border-white/[.08] pt-4">
                    <p className="text-xs font-semibold text-slate-300">Team members</p>
                    {permissions.includes("staff.view") ? <>
                      <div className="mt-3 flex gap-2"><select aria-label="Staff member to add" className={inputClass + " min-w-0 flex-1"} value={memberToAdd} onChange={e => setMemberToAdd(e.target.value)}><option value="">Choose staff member</option>{staffOptions.filter(item => !visibleMembers.some(member => member.staff_id === item.id && member.status === "active")).map(item => <option key={item.id} value={item.id}>{item.name || item.email}</option>)}</select></div>
                      <div className="mt-2 flex gap-2"><select aria-label="Team role" className={inputClass} value={teamRole} onChange={e => setTeamRole(e.target.value)}><option value="member">Member</option><option value="manager">Manager</option><option value="lead">Lead</option></select><button type="button" disabled={busy || !memberToAdd || !canManageTeams} className={buttonClass} onClick={() => { void changeMember(memberToAdd); setMemberToAdd(""); }}>Add member</button></div>
                    </> : <p className="mt-3 text-xs leading-5 text-slate-500">Staff directory permission is required to select and add team members. Existing memberships remain visible by staff ID.</p>}
                    <div className="mt-3 space-y-2">{visibleMembers.filter(member => member.status === "active").map(member => {
                      const person = staffOptions.find(item => item.id === member.staff_id);
                      return <div key={member.id} className="flex items-center justify-between gap-3 border-b border-white/[.06] py-2"><span className="min-w-0"><span className="block break-words text-xs text-slate-200">{person?.name || person?.email || member.staff_id}</span><span className="text-[10px] text-slate-500">{member.team_role}</span></span><button type="button" disabled={busy} className="text-xs text-red-200" onClick={() => void changeMember(member.staff_id, true)}>Remove</button></div>;
                    })}</div>
                  </div>
                </>
              )}
            </aside>
          </div>
        </>
      )}
    </section>
  );
}
