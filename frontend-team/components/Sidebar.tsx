"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, Users, Building2, BookOpen, Layers3, CircleDollarSign,
  UserCog, LineChart, BrainCircuit, Activity, ShieldCheck, Settings, Bell,
  LogOut, Network, UserRoundCog, Menu, X, ChevronRight, Route,
  ClipboardCheck, FolderKanban, Award, Sparkles, Workflow,
} from "lucide-react";
import { clearToken } from "../lib/api";

type NavItem = { key: string; title: string; icon: LucideIcon };
type NavGroup = { title: string; items: NavItem[] };

const production: NavItem[] = [
  { key: "overview", title: "Overview", icon: LayoutDashboard },
  { key: "course-studio", title: "AI Course Studio", icon: Sparkles },
  { key: "courses", title: "Course library", icon: BookOpen },
  { key: "tracks", title: "Learning tracks", icon: Route },
  { key: "content", title: "Lesson content", icon: Layers3 },
  { key: "projects", title: "Practice Lab", icon: FolderKanban },
  { key: "assessments", title: "Assessments", icon: ClipboardCheck },
];

const people: NavItem[] = [
  { key: "staff", title: "People and access", icon: Users },
  { key: "departments", title: "Departments", icon: Network },
  { key: "teams", title: "Internal teams", icon: UserRoundCog },
  { key: "learners", title: "Learners", icon: GraduationCapIcon },
];

const platform: NavItem[] = [
  { key: "organisations", title: "Organisations", icon: Building2 },
  { key: "creators", title: "Creators", icon: UserCog },
  { key: "commerce", title: "Commerce", icon: CircleDollarSign },
  { key: "analytics", title: "Analytics", icon: LineChart },
  { key: "ai-operations", title: "AI operations", icon: BrainCircuit },
  { key: "activity", title: "Activity", icon: Activity },
  { key: "security", title: "Security", icon: ShieldCheck },
  { key: "certificates", title: "Certificates", icon: Award },
  { key: "notifications", title: "Notifications", icon: Bell },
  { key: "settings", title: "Settings", icon: Settings },
];

function GraduationCapIcon(props: React.ComponentProps<LucideIcon>) {
  const { GraduationCap } = require("lucide-react") as typeof import("lucide-react");
  return <GraduationCap {...props} />;
}

function NavItems({ items, active, onNavigate }: { items: NavItem[]; active: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Team navigation" className="grid gap-1">
      {items.map(({ key, title, icon: Icon }) => (
        <Link
          key={key}
          href={"/" + key}
          onClick={onNavigate}
          aria-current={active === key ? "page" : undefined}
          className={"group flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] transition-colors " + (active === key
            ? "bg-[rgba(213,177,91,.12)] font-semibold text-[var(--gold2)]"
            : "text-slate-400 hover:bg-white/[.045] hover:text-slate-100")}
        >
          <Icon size={16} strokeWidth={1.8} />
          <span className="min-w-0 flex-1">{title}</span>
          {active === key && <ChevronRight size={14} className="opacity-70" />}
        </Link>
      ))}
    </nav>
  );
}

function NavigationGroups({ groups, active, onNavigate }: { groups: NavGroup[]; active: string; onNavigate?: () => void }) {
  return (
    <div className="grid gap-6">
      {groups.filter(group => group.items.length > 0).map(group => (
        <section key={group.title} aria-label={group.title}>
          <h2 className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[.2em] text-slate-600">{group.title}</h2>
          <NavItems items={group.items} active={active} onNavigate={onNavigate} />
        </section>
      ))}
    </div>
  );
}

export default function Sidebar({ roles, active }: { roles: string[]; active: string }) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isPlatformAdmin = roles.includes("super_admin") || roles.includes("platform_admin");
  const canGenerateContent = isPlatformAdmin || roles.includes("learning_curriculum");
  const visibleProduction = production.filter(item => item.key !== "course-studio" || canGenerateContent);
  const visiblePeople = isPlatformAdmin
    ? people
    : people.filter(item => ["staff", "teams", "learners"].includes(item.key));
  const visiblePlatform = isPlatformAdmin
    ? platform
    : platform.filter(item => ["notifications", "settings"].includes(item.key));
  const groups: NavGroup[] = [
    { title: "Course production", items: visibleProduction },
    { title: "People", items: visiblePeople },
    { title: "Platform", items: visiblePlatform },
  ];

  const logout = async () => {
    await clearToken();
    router.replace("/login");
  };

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[17rem] flex-col border-r border-white/[.09] bg-[#0c1015] lg:flex">
        <div className="flex h-[5.25rem] shrink-0 items-center border-b border-white/[.09] px-6">
          <Link href="/" className="block" aria-label="Learnora Teams home">
            <div className="text-xl font-semibold tracking-tight">Learnora <span className="text-[var(--gold2)]">Teams</span></div>
            <div className="mt-1 text-[9px] uppercase tracking-[.2em] text-slate-600">Internal production workspace</div>
          </Link>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
          <NavigationGroups groups={groups} active={active} />
        </div>
        <div className="shrink-0 border-t border-white/[.08] p-4">
          <div className="mb-3 flex items-center gap-2 px-3 text-[10px] text-slate-600">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            Private staff workspace
          </div>
          <button onClick={logout} className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-slate-500 transition-colors hover:bg-red-400/[.06] hover:text-red-200">
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>

      <div className="fixed inset-x-0 top-0 z-50 flex h-16 items-center justify-between border-b border-white/[.09] bg-[#090b0e]/95 px-4 backdrop-blur-xl lg:hidden">
        <Link href="/" aria-label="Learnora Teams home" className="text-lg font-semibold tracking-tight">
          Learnora <span className="text-[var(--gold2)]">Teams</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(value => !value)}
          aria-label={mobileOpen ? "Close team navigation" : "Open team navigation"}
          aria-expanded={mobileOpen}
          className="grid size-10 place-items-center rounded-lg border border-white/[.12] text-slate-200 hover:bg-white/[.05]"
        >
          {mobileOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/70 pt-16 lg:hidden" onClick={() => setMobileOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Learnora Teams navigation"
            className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-white/[.1] bg-[#0c1015] px-4 pb-5 pt-5 shadow-2xl"
            onClick={event => event.stopPropagation()}
          >
            <NavigationGroups groups={groups} active={active} onNavigate={() => setMobileOpen(false)} />
            <button onClick={logout} className="mt-5 flex min-h-11 w-full items-center gap-3 border-t border-white/[.08] px-3 pt-4 text-sm text-slate-500 hover:text-red-200">
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </div>
      )}
    </>
  );
}
