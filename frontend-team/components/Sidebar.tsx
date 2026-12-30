"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, Users, Building2, BookOpen, Layers3, CircleDollarSign,
  UserCog, BrainCircuit, Activity, GraduationCap, LogOut, Network, UserRoundCog,
  Menu, X, ChevronRight, Route, ClipboardCheck, FileCheck, FolderKanban, Award, Headset, Bell,
  Sparkles, Workflow, Bot, ShieldCheck, Settings,
} from "lucide-react";
import { clearToken, staffUnreadNotificationCount, teamMe } from "../lib/api";

type NavItem = { key: string; title: string; icon: LucideIcon };
type NavGroup = { title: string; items: NavItem[] };

const production: NavItem[] = [
  { key: "overview", title: "Command centre", icon: LayoutDashboard },
  { key: "course-studio", title: "AI Course Studio", icon: Sparkles },
  { key: "production-queue", title: "Production queue", icon: Workflow },
  { key: "courses", title: "Course library", icon: BookOpen },
  { key: "tracks", title: "Learning tracks", icon: Route },
  { key: "content", title: "Lesson content", icon: Layers3 },
  { key: "projects", title: "Practice Lab", icon: FolderKanban },
  { key: "assessments", title: "Assessments", icon: ClipboardCheck },
  { key: "capstones", title: "Course capstones", icon: FileCheck },
];

const people: NavItem[] = [
  { key: "staff", title: "People and access", icon: Users },
  { key: "departments", title: "Departments", icon: Network },
  { key: "teams", title: "Internal teams", icon: UserRoundCog },
  { key: "account", title: "Account security", icon: ShieldCheck },
  { key: "learners", title: "Customer support", icon: Headset },
];

const platform: NavItem[] = [
  { key: "analytics", title: "Platform analytics", icon: LayoutDashboard },
  { key: "organisations", title: "Organisations", icon: Building2 },
  { key: "creators", title: "Creators", icon: UserCog },
  { key: "commerce", title: "Commerce", icon: CircleDollarSign },
  { key: "ai-operations", title: "AI operations", icon: BrainCircuit },
  { key: "certificates", title: "Certificates", icon: Award },
  { key: "super-admin", title: "Platform governance", icon: ShieldCheck },
  { key: "activity", title: "Activity", icon: Activity },
  { key: "notifications", title: "Notifications", icon: Bell },
  { key: "security", title: "Security & access", icon: ShieldCheck },
  { key: "settings", title: "Workspace settings", icon: Settings },
];

function openCopilot() {
  window.dispatchEvent(new Event("learnora:open-assistant"));
}

function NavItems({ items, active, onNavigate, unreadNotifications }: { items: NavItem[]; active: string; onNavigate?: () => void; unreadNotifications: number }) {
  return (
    <nav aria-label="Team navigation" className="grid gap-1">
      {items.map(({ key, title, icon: Icon }) => (
        <Link
          key={key}
          href={key === "overview" ? "/" : "/" + key}
          onClick={onNavigate}
          aria-current={active === key ? "page" : undefined}
          className={"group relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-[12px] transition-all " + (active === key
            ? "bg-[rgba(213,177,91,.12)] font-semibold text-[var(--gold2)] shadow-[inset_2px_0_0_var(--gold)]"
            : "text-slate-400 hover:bg-white/[.045] hover:text-slate-100")}
        >
          <Icon size={16} strokeWidth={1.8} className={active === key ? "text-[var(--gold2)]" : "text-slate-500 group-hover:text-slate-300"} />
          <span className="min-w-0 flex-1">{title}</span>
          {key === "notifications" && unreadNotifications > 0 && <span aria-label={unreadNotifications + " unread notifications"} className="min-w-5 rounded-full bg-[var(--gold)] px-1.5 py-0.5 text-center text-[9px] font-bold text-[#17140e]">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}
          {active === key && <ChevronRight size={14} className="opacity-70" />}
        </Link>
      ))}
    </nav>
  );
}

function NavigationGroups({ groups, active, onNavigate, unreadNotifications }: { groups: NavGroup[]; active: string; onNavigate?: () => void; unreadNotifications: number }) {
  return (
    <div className="grid gap-6">
      {groups.filter(group => group.items.length > 0).map(group => (
        <section key={group.title} aria-label={group.title}>
          <h2 className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[.2em] text-slate-600">{group.title}</h2>
          <NavItems items={group.items} active={active} onNavigate={onNavigate} unreadNotifications={unreadNotifications} />
        </section>
      ))}
    </div>
  );
}

export default function Sidebar({ roles, active }: { roles: string[]; active: string }) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);
  const [passwordChangeRequired, setPasswordChangeRequired] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    let active = true;
    const refreshUnreadNotifications = () => {
      void staffUnreadNotificationCount()
        .then(result => { if (active) setUnreadNotifications(Number(result.unread_count || 0)); })
        .catch(() => { if (active) setUnreadNotifications(0); });
    };
    const refreshPermissions = () => {
      void teamMe().then((currentUser: any) => {
        if (!active) return;
        setPermissions(Array.isArray(currentUser?.permissions) ? currentUser.permissions : []);
        setPasswordChangeRequired(currentUser?.status === "pending_activation");
        setPermissionsLoaded(true);
        if (currentUser?.status === "active") refreshUnreadNotifications();
        else setUnreadNotifications(0);
      }).catch(() => {
        if (active) setPermissionsLoaded(true);
      });
    };
    refreshPermissions();
    window.addEventListener("learnora:staff-session-updated", refreshPermissions);
    window.addEventListener("learnora:notifications-updated", refreshUnreadNotifications);
    return () => {
      active = false;
      window.removeEventListener("learnora:staff-session-updated", refreshPermissions);
      window.removeEventListener("learnora:notifications-updated", refreshUnreadNotifications);
    };
  }, []);

  const isPlatformAdmin = roles.includes("super_admin");
  const has = (...keys: string[]) => isPlatformAdmin || (permissionsLoaded && keys.some(key => permissions.includes(key)));
  const canSee = (key: string) => {
    if (passwordChangeRequired) return key === "account";
    if (key === "overview") return true;
    if (key === "course-studio") return has("content.generate");
    if (key === "production-queue") return has("content.generate", "content.manage");
    if (["courses", "tracks", "projects"].includes(key)) return has("courses.view");
    if (key === "assessments") return has("assessment.view", "assessment.manage");
    if (key === "capstones") return has("courses.view", "content.manage");
    if (key === "content") return has("courses.view", "content.manage");
    if (key === "staff") return has("staff.view");
    if (key === "departments") return has("staff.departments");
    if (key === "teams") return has("staff.teams");
    if (key === "account") return true;
    if (key === "learners") return has("users.view");
    if (key === "analytics") return has("platform.analytics");
    if (key === "organisations") return has("organisations.view");
    if (key === "creators" || key === "commerce") return has("creator_payouts.process");
    if (key === "ai-operations") return has("ai.manage");
    if (key === "certificates") return has("certificates.manage");
    if (key === "super-admin") return roles.includes("super_admin");
    if (key === "activity") return has("platform.activity");
    if (key === "notifications") return true;
    if (key === "security") return has("staff.roles") && has("staff.view");
    if (key === "settings") return has("platform.view") && has("content.generate") && has("content.manage") && has("ai.manage");
    return isPlatformAdmin;
  };
  const visibleProduction = production.filter(item => canSee(item.key));
  const visiblePeople = people.filter(item => canSee(item.key));
  const visiblePlatform = platform.filter(item => canSee(item.key));
  const groups: NavGroup[] = [
    { title: "Production", items: visibleProduction },
    { title: "People", items: visiblePeople },
    { title: "Platform operations", items: visiblePlatform },
  ];

  const logout = async () => {
    await clearToken();
    router.replace("/login");
  };

  const brand = (
    <Link href="/" className="flex items-center gap-3" aria-label="Learnora Teams command centre">
      <span className="workspace-brand-mark grid size-10 place-items-center rounded-xl font-display text-xl font-semibold">L</span>
      <span className="min-w-0">
        <span className="block text-[17px] font-semibold tracking-tight text-white">Learnora <span className="text-[var(--gold2)]">Teams</span></span>
        <span className="mt-0.5 block text-[9px] uppercase tracking-[.18em] text-slate-500">Create · Review · Operate</span>
      </span>
    </Link>
  );

  return (
    <>
      <aside className="workspace-nav fixed inset-y-0 left-0 z-40 hidden w-[16.25rem] flex-col border-r border-white/[.08] lg:flex">
        <div className="flex h-[5.25rem] shrink-0 items-center border-b border-white/[.07] px-5">{brand}</div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-6">
          <NavigationGroups groups={groups} active={active} unreadNotifications={unreadNotifications} />
        </div>
        <div className="shrink-0 border-t border-white/[.08] p-3.5">
          {!passwordChangeRequired && <button type="button" onClick={openCopilot} className="mb-3 flex w-full items-center gap-3 rounded-xl border border-[var(--gold)]/20 bg-[var(--gold)]/[.06] p-3 text-left transition hover:border-[var(--gold)]/45 hover:bg-[var(--gold)]/[.1]">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--gold)] text-[#17140e]"><Bot size={17} /></span>
            <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-slate-100">Ask Pheonix</span><span className="mt-0.5 block text-[10px] text-slate-500">Page-aware AI assistant</span></span>
            <Sparkles size={14} className="text-[var(--gold2)]" />
          </button>}
          <div className="mb-2 flex items-center gap-2 px-2 text-[9px] uppercase tracking-[.15em] text-slate-600"><span className="size-1.5 rounded-full bg-emerald-400" /> Secure staff session</div>
          <button onClick={logout} className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-xs text-slate-500 transition-colors hover:bg-red-400/[.06] hover:text-red-200">
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </aside>

      <div className="fixed inset-x-0 top-0 z-50 flex h-16 items-center justify-between border-b border-white/[.09] bg-[#090d12]/95 px-4 backdrop-blur-xl lg:hidden">
        {brand}
        <button type="button" onClick={() => setMobileOpen(value => !value)} aria-label={mobileOpen ? "Close team navigation" : "Open team navigation"} aria-expanded={mobileOpen} className="grid size-10 place-items-center rounded-xl border border-white/[.12] text-slate-200 hover:bg-white/[.05]">
          {mobileOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/70 pt-16 lg:hidden" onClick={() => setMobileOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Learnora Teams navigation" className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-white/[.1] bg-[#0c1117] px-4 pb-5 pt-5 shadow-2xl" onClick={event => event.stopPropagation()}>
            <NavigationGroups groups={groups} active={active} onNavigate={() => setMobileOpen(false)} unreadNotifications={unreadNotifications} />
            <button type="button" onClick={() => { setMobileOpen(false); openCopilot(); }} className="mt-5 flex min-h-11 w-full items-center gap-3 rounded-xl border border-[var(--gold)]/20 bg-[var(--gold)]/[.06] px-3 text-xs text-[var(--gold2)]"><Bot size={16} /> Ask Pheonix AI</button>
            <button onClick={logout} className="mt-3 flex min-h-11 w-full items-center gap-3 border-t border-white/[.08] px-3 pt-4 text-xs text-slate-500 hover:text-red-200"><LogOut size={15} /> Sign out</button>
          </div>
        </div>
      )}
    </>
  );
}
