"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Sidebar from "./Sidebar";
import { Bell, ChevronRight, Command, ShieldCheck, Sparkles } from "lucide-react";

const pageTitles: Record<string, string> = {
  overview: "Command centre",
  "course-studio": "AI Course Studio",
  "production-queue": "Production queue",
  courses: "Course library",
  tracks: "Learning tracks",
  content: "Lesson content",
  projects: "Practice Lab",
  assessments: "Assessments",
  staff: "People and access",
  departments: "Departments",
  teams: "Internal teams",
  organisations: "Organisations",
  learners: "Learners",
  creators: "Creators",
  commerce: "Commerce",
  analytics: "Platform analytics",
  "ai-operations": "AI operations",
  activity: "Activity",
  security: "Security",
  certificates: "Certificates",
  notifications: "Notifications",
  settings: "Settings",
  "super-admin": "Platform administration",
};

export default function Shell({ children, roles, active }: { children: React.ReactNode; roles: string[]; active: string }) {
  const pathname = usePathname();
  const title = pageTitles[active] || active.replaceAll("-", " ").replace(/\b\w/g, character => character.toUpperCase());
  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <Sidebar roles={roles} active={active} />
      <div className="min-h-screen pt-16 lg:ml-[16.25rem] lg:pt-0">
        <header className="sticky top-16 z-20 flex min-h-[4.25rem] items-center justify-between gap-4 border-b border-white/[.07] bg-[#0b1016]/90 px-4 backdrop-blur-xl sm:px-6 lg:top-0 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="hidden items-center gap-2 text-[10px] font-medium uppercase tracking-[.15em] text-slate-600 sm:inline-flex"><ShieldCheck size={14} className="text-[var(--gold2)]" /> Learnora Teams</span>
            <ChevronRight size={13} className="hidden text-slate-700 sm:block" />
            <span className="truncate text-sm font-semibold text-slate-100">{title}</span>
            <span className="hidden rounded-md border border-white/[.08] px-2 py-1 text-[9px] text-slate-600 xl:inline-flex">{pathname}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={() => window.dispatchEvent(new Event("learnora:open-assistant"))} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[var(--gold)]/25 bg-[var(--gold)]/[.06] px-3 text-[11px] font-semibold text-[var(--gold2)] transition hover:border-[var(--gold)]/50 hover:bg-[var(--gold)]/[.1]">
              <Sparkles size={14} /> <span className="hidden sm:inline">Ask Pheonix</span><span className="sm:hidden">AI</span>
            </button>
            <Link href="/notifications" aria-label="Open notifications" className="grid size-9 place-items-center rounded-lg border border-white/[.1] text-slate-400 transition-colors hover:border-white/[.2] hover:text-white"><Bell size={16} /></Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1680px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:py-8 lg:pb-28">{children}</main>
      </div>
    </div>
  );
}
