import Link from "next/link";
import Sidebar from "./Sidebar";
import { Bell, ChevronRight, ShieldCheck } from "lucide-react";

const pageTitles: Record<string, string> = {
  overview: "Overview",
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
  analytics: "Platform dashboard",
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
      <div className="min-h-screen lg:pl-[17rem]">
        <header className="sticky top-16 z-20 flex min-h-14 items-center justify-between gap-4 border-b border-white/[.07] bg-[#090b0e]/95 px-4 backdrop-blur-xl sm:px-6 lg:top-0 lg:min-h-[4.5rem] lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5 text-xs">
            <span className="hidden items-center gap-2 text-slate-600 sm:inline-flex">
              <ShieldCheck size={14} className="text-[var(--gold2)]" />
              Learnora Teams
            </span>
            <ChevronRight size={13} className="hidden text-slate-700 sm:block" />
            <span className="truncate font-semibold text-slate-200">{title}</span>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden text-[10px] uppercase tracking-[.14em] text-slate-600 md:inline">Private staff workspace</span>
            <Link href="/notifications" aria-label="Open notifications" className="grid size-10 shrink-0 place-items-center rounded-lg border border-white/[.1] text-slate-400 transition-colors hover:border-white/[.2] hover:text-white">
              <Bell size={17} />
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1560px] px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:py-9">{children}</main>
      </div>
    </div>
  );
}
