"use client";

import Sidebar from "./Sidebar";
import { ChevronRight, ShieldCheck, Sparkles } from "lucide-react";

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
  const title = pageTitles[active] || active.replaceAll("-", " ").replace(/\b\w/g, character => character.toUpperCase());
  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <Sidebar roles={roles} active={active} />
      <div className="min-h-screen pt-16 lg:ml-[16.25rem] lg:pt-0">
        <header className="workspace-topbar sticky top-16 z-20 flex min-h-[4.5rem] items-center justify-between gap-4 border-b px-4 sm:px-6 lg:top-0 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="hidden items-center gap-2 text-[10px] font-semibold uppercase tracking-[.16em] text-slate-500 sm:inline-flex"><ShieldCheck size={14} className="text-[var(--gold2)]" /> Staff workspace</span>
            <ChevronRight size={13} className="hidden text-slate-700 sm:block" />
            <span className="truncate text-sm font-semibold text-slate-100">{title}</span>
            
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-2 rounded-lg border border-emerald-400/15 bg-emerald-400/[.04] px-2.5 py-2 text-[10px] text-emerald-200/80 md:inline-flex">
              <span className="relative flex size-1.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-40" /><span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" /></span>
              Pheonix workspace assistant
            </div>
            <button type="button" onClick={() => window.dispatchEvent(new Event("learnora:open-assistant"))} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[var(--gold)]/25 bg-[var(--gold)]/[.06] px-3 text-[11px] font-semibold text-[var(--gold2)] transition hover:border-[var(--gold)]/50 hover:bg-[var(--gold)]/[.1]">
              <Sparkles size={14} /> <span className="hidden sm:inline">Open Pheonix</span><span className="sm:hidden">AI</span>
            </button>
          </div>
        </header>
        <div className="border-b border-white/[.06] bg-[linear-gradient(90deg,rgba(215,173,53,.055),rgba(13,19,25,.9)_42%)] px-4 py-3 sm:px-6 lg:px-8">
          <button type="button" onClick={() => window.dispatchEvent(new Event("learnora:open-assistant"))} className="flex w-full items-center gap-2 text-left text-[10px] text-slate-500 transition hover:text-slate-300">
            <Sparkles size={12} className="shrink-0 text-[var(--gold2)]" />
            <span className="font-semibold text-slate-300">Pheonix is page-aware.</span>
            <span className="truncate">Your page briefing, operational signals and next-step guidance are available in Pheonix.</span>
          </button>
        </div>
        <main className="workspace-main px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:py-8 lg:pb-28">{children}</main>
      </div>
    </div>
  );
}
