"use client";

import Sidebar from "./Sidebar";
import { ChevronRight } from "lucide-react";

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
            
            <ChevronRight size={13} className="hidden text-slate-700 sm:block" />
            <span className="truncate text-sm font-semibold text-slate-100">{title}</span>
            
          </div>
          <div className="flex shrink-0 items-center gap-2" />      </header>
        <main className="workspace-main px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:py-8 lg:pb-28">{children}</main>
      </div>
    </div>
  );
}
