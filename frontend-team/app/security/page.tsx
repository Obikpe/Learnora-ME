"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Shell from "../../components/Shell";
import { staff, staffRoles, teamMe } from "../../lib/api";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";

type Permission = { id: string; permission_key: string; name: string; description?: string | null; category?: string | null };
type Role = { id: string; name: string; slug: string; description?: string | null; is_system_role: boolean; status: string };

export default function SecurityAccessPage() {
  const [user, setUser] = useState<any>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [rolePermissions, setRolePermissions] = useState<Array<{ role_id: string; permission_id: string }>>([]);
  const [staffRows, setStaffRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [account, roleResult, staffResult] = await Promise.all([teamMe(), staffRoles(), staff()]);
      setUser(account);
      setRoles(roleResult.roles || []);
      setPermissions(roleResult.permissions || []);
      setRolePermissions(roleResult.role_permissions || []);
      setStaffRows(staffResult.staff || []);
    } catch (reason: unknown) {
      if ((reason as { status?: number })?.status === 401) window.location.assign("/login");
      setError(reason instanceof Error ? reason.message : "Security and access data could not be loaded.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const permissionsByRole = useMemo(() => {
    const result: Record<string, string[]> = {};
    for (const mapping of rolePermissions) {
      const permission = permissions.find(item => item.id === mapping.permission_id);
      if (!permission) continue;
      (result[mapping.role_id] ||= []).push(permission.permission_key);
    }
    return result;
  }, [rolePermissions, permissions]);

  const staffCounts = useMemo(() => staffRows.reduce((counts: Record<string, number>, row: any) => {
    const key = String(row.status || "unknown");
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {}), [staffRows]);

  useEffect(() => {
    publishStaffAssistantContext("Security & access", JSON.stringify({
      role_count: roles.length,
      permission_count: permissions.length,
      role_permission_count: rolePermissions.length,
      staff_status_counts: staffCounts,
      current_staff_roles: user?.roles || [],
      current_effective_permissions: user?.permissions || [],
      roles: roles.map(role => ({ name: role.name, slug: role.slug, status: role.status, permissions: permissionsByRole[role.id] || [] })),
      note: "This is the live read-only role and permission catalogue. Role assignment is managed in People and access.",
    }));
  }, [roles, permissions, rolePermissions, staffCounts, user, permissionsByRole]);

  if (loading && !user) return <div className="grid min-h-screen place-items-center bg-[var(--bg)] text-sm text-slate-500">Loading security controls…</div>;
  if (user && (!(user.permissions || []).includes("staff.roles") || !(user.permissions || []).includes("staff.view"))) {
    return <Shell roles={user.roles || []} active="security"><p className="border border-amber-300/20 p-4 text-sm text-amber-100">Your staff role needs both staff.roles and staff.view permissions to view the permission catalogue and account states.</p></Shell>;
  }

  return (
    <Shell roles={user?.roles || []} active="security">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[.1] pb-6">
        <div><p className="section-kicker">Platform governance</p><h1 className="mt-3 font-display text-4xl tracking-tight">Security & access</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Live staff roles, permission mappings and account states. Access is enforced by the backend, not by navigation visibility.</p></div>
        <button type="button" onClick={() => void load()} disabled={loading} className="mini min-h-10 px-3 text-xs disabled:opacity-50">{loading ? "Refreshing…" : "Refresh"}</button>
      </header>
      {error && <p role="alert" className="mt-5 border border-red-300/20 p-3 text-sm text-red-200">{error}</p>}
      <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[["Staff accounts",staffRows.length],["Active",staffCounts.active||0],["Pending activation",staffCounts.pending_activation||0],["Suspended / deactivated",(staffCounts.suspended||0)+(staffCounts.deactivated||0)]].map(([label,value])=><article key={String(label)} className="border border-white/[.1] bg-[#11171e] p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums text-slate-100">{value}</p></article>)}
      </section>
      <section className="mt-6 border border-white/[.1] bg-[#11171e] p-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-sm font-semibold text-white">Your effective access</h2><p className="mt-1 text-xs text-slate-500">Computed from the active role assignments returned by the internal session.</p></div><p className="text-xs text-slate-400">{(user?.permissions||[]).length} permission keys</p></div>
        <div className="mt-4 flex flex-wrap gap-2">{(user?.roles||[]).map((role:string)=><span key={role} className="border border-[var(--gold)]/25 px-2 py-1 text-[11px] text-[var(--gold2)]">{role}</span>)}</div>
        <div className="mt-4 flex flex-wrap gap-2">{(user?.permissions||[]).map((permission:string)=><span key={permission} className="border border-white/[.1] px-2 py-1 text-[10px] text-slate-400">{permission}</span>)}</div>
      </section>
      <section className="mt-6 overflow-hidden border border-white/[.1] bg-[#11171e]">
        <div className="border-b border-white/[.08] p-5"><h2 className="text-sm font-semibold text-white">Role permission matrix</h2><p className="mt-1 text-xs text-slate-500">{permissions.length} permission keys across {roles.length} roles. System roles are read-only in this workspace.</p></div>
        {roles.map(role=><article key={role.id} className="border-b border-white/[.07] p-5 last:border-0"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold text-slate-200">{role.name}</h3><p className="mt-1 text-xs text-slate-500">{role.slug} · {role.description||"No role description"}</p></div><span className="text-[10px] uppercase tracking-wider text-slate-500">{role.is_system_role?"System role":"Custom role"} · {role.status}</span></div><div className="mt-3 flex flex-wrap gap-2">{(permissionsByRole[role.id]||[]).sort().map(key=><span key={key} className="border border-white/[.1] px-2 py-1 text-[10px] text-slate-400">{key}</span>)}</div></article>)}
      </section>
      <p className="mt-4 text-xs leading-5 text-slate-600">Permission definitions and role mappings are displayed from the live database. This page does not edit security policy; assign roles to individual staff members in People and access.</p>
    </Shell>
  );
}
