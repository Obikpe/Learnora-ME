"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight, ArrowUpRight, Award, BookOpen, BrainCircuit, CheckCircle2, CircleDot,
  FileText, Layers3, LineChart, LockKeyhole, Network, PlayCircle,
  Sparkles, Users, UserRoundCog,
} from "lucide-react";
import { teamMe, staff, departments, teams } from "../lib/api";
import { contentCourses } from "../lib/content";
import { publishStaffAssistantContext } from "../lib/staff-assistant-context";
import Shell from "../components/Shell";

type WorkspaceUser = {
  name?: string | null;
  email?: string;
  roles?: string[];
};

type OverviewData = {
  courses?: Array<{ id: string; status?: string }>;
  staffCount?: number;
  departmentCount?: number;
  teamCount?: number;
};

const workflow = [
  { title: "Define", detail: "Set the audience, outcomes and course brief.", icon: FileText },
  { title: "Develop", detail: "Generate and refine curriculum and lesson packages.", icon: Sparkles },
  { title: "Review", detail: "Check accuracy, teaching quality and media.", icon: CheckCircle2 },
  { title: "Publish", detail: "Release approved content to Learnora ME.", icon: PlayCircle },
];

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [data, setData] = useState<OverviewData>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [summaryError, setSummaryError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const account = await teamMe() as WorkspaceUser;
        if (!active) return;
        setUser(account);
        const roles = account.roles || [];
        const isPlatformAdmin = roles.includes("super_admin") || roles.includes("platform_admin");
        const canProduceCourses = isPlatformAdmin || roles.includes("learning_curriculum");

        const tasks: Promise<unknown>[] = [];
        const keys: string[] = [];
        if (canProduceCourses) {
          tasks.push(contentCourses());
          keys.push("courses");
        }
        if (isPlatformAdmin) {
          tasks.push(staff());
          keys.push("staff");
          tasks.push(departments());
          keys.push("departments");
          tasks.push(teams());
          keys.push("teams");
        }
        const results = await Promise.allSettled(tasks);
        if (!active) return;
        const next: OverviewData = {};
        const failures: string[] = [];
        results.forEach((result, index) => {
          const key = keys[index];
          if (result.status === "rejected") {
            failures.push(key === "courses" ? "Course library" : key === "staff" ? "People" : key === "departments" ? "Departments" : "Teams");
            return;
          }
          const value = result.value as Record<string, unknown>;
          if (key === "courses") next.courses = Array.isArray(value.courses) ? value.courses as OverviewData["courses"] : [];
          if (key === "staff") next.staffCount = Array.isArray(value.staff) ? value.staff.length : 0;
          if (key === "departments") next.departmentCount = Array.isArray(value.departments) ? value.departments.length : 0;
          if (key === "teams") next.teamCount = Array.isArray(value.teams) ? value.teams.length : 0;
        });
        setData(next);
        if (failures.length) setSummaryError("Some live summaries could not be loaded: " + failures.join(", ") + ". You can still open the relevant workspace.");
      } catch (err: unknown) {
        if (!active) return;
        const status = (err as { status?: number })?.status;
        if (status === 401) {
          router.replace("/login");
          return;
        }
        setError(err instanceof Error ? err.message : "Learnora Teams could not load your staff workspace.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    if (!user) return;
    const courses = data.courses || [];
    publishStaffAssistantContext("Command centre", JSON.stringify({
      course_library: data.courses ? {
        total_returned: courses.length,
        published: courses.filter(course => course.status === "published").length,
        drafts_or_other: courses.filter(course => course.status !== "published").length,
      } : "Unavailable to this staff role or service",
      internal_staff_records: data.staffCount ?? "Not loaded for this role",
      departments: data.departmentCount ?? "Not loaded for this role",
      internal_teams: data.teamCount ?? "Not loaded for this role",
      data_warnings: summaryError || null,
    }));
  }, [user, data, summaryError]);

  if (loading) {
    return <div className="grid min-h-screen place-items-center bg-[var(--bg)] text-sm text-slate-500">Opening your secure Teams workspace…</div>;
  }

  if (!user) {
    return (
      <main className="grid min-h-screen place-items-center bg-[var(--bg)] px-5 text-[var(--text)]">
        <section className="w-full max-w-lg border border-white/[.1] bg-[#11171e] p-7 sm:p-9">
          <p className="section-kicker">Learnora Teams</p>
          <h1 className="mt-4 font-display text-3xl">Workspace unavailable</h1>
          <p role="alert" className="mt-3 text-sm leading-6 text-slate-400">{error || "We could not verify your staff session."}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => window.location.reload()} className="action">Try again</button>
            <Link href="/login" className="mini inline-flex items-center">Return to sign in</Link>
          </div>
        </section>
      </main>
    );
  }

  const roles = user.roles || [];
  const isPlatformAdmin = roles.includes("super_admin") || roles.includes("platform_admin");
  const canProduceCourses = isPlatformAdmin || roles.includes("learning_curriculum");
  const courses = data.courses || [];
  const published = courses.filter(course => course.status === "published").length;
  const drafts = courses.filter(course => course.status !== "published").length;

  return (
    <Shell roles={roles} active="overview">
      <section className="relative overflow-hidden border border-white/[.1] bg-[linear-gradient(120deg,rgba(213,177,91,.10),rgba(17,23,30,.96)_46%,rgba(17,23,30,.96))] p-6 sm:p-8 lg:p-10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-28 size-80 rounded-full border border-[var(--gold)]/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-2 -top-14 size-52 rounded-full border border-[var(--gold)]/10" />
        <div className="relative max-w-3xl">
          <div className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-[var(--gold2)]">
            <span className="size-1.5 rounded-full bg-[var(--gold2)]" /> Learnora operations, connected
          </div>
          <h1 className="mt-4 font-display text-4xl leading-tight tracking-tight sm:text-5xl">Welcome back{user.name ? ", " + user.name.split(" ")[0] : ""}.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300/75">
            Oversee the learning platform, work through production and operations, and use Pheonix to interpret what is happening across your workspace.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            {canProduceCourses ? (
              <Link href="/course-studio" className="action inline-flex min-h-12 items-center gap-2 px-5 text-sm">
                <Sparkles size={16} /> Open AI Course Studio <ArrowRight size={16} />
              </Link>
            ) : (
              <Link href="/courses" className="action inline-flex min-h-12 items-center gap-2 px-5 text-sm">
                <BookOpen size={16} /> Open course library <ArrowRight size={16} />
              </Link>
            )}
            <Link href="/courses" className="inline-flex min-h-12 items-center gap-2 border border-white/[.16] px-5 text-sm font-semibold text-slate-200 transition-colors hover:border-[var(--gold)] hover:text-[var(--gold2)]">
              Browse courses <ArrowUpRight size={15} />
            </Link>
            {isPlatformAdmin && <Link href="/ai-operations" className="inline-flex min-h-12 items-center gap-2 border border-white/[.1] px-4 text-sm text-slate-400 hover:border-white/[.2] hover:text-white"><BrainCircuit size={15} /> AI operations</Link>}
          </div>
          {!canProduceCourses && (
            <p className="mt-5 flex items-start gap-2 text-xs leading-5 text-slate-500">
              <LockKeyhole size={14} className="mt-0.5 shrink-0" />
              Your current staff access does not include AI course production. Ask a platform administrator if this is part of your role.
            </p>
          )}
        </div>
      </section>

      <section className="mt-4 flex flex-col gap-4 rounded-2xl border border-[var(--gold)]/20 bg-[linear-gradient(115deg,rgba(213,177,91,.07),rgba(17,23,30,.72)_48%,rgba(17,23,30,.92))] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--gold)]/25 bg-[var(--gold)]/[.08] text-[var(--gold2)]"><BrainCircuit size={18} /></span>
          <div>
            <p className="text-xs font-semibold text-slate-100">Pheonix is available across your workspace</p>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">Ask for a live briefing, explain a workflow, interpret the current page or prepare a report from the evidence available to your role.</p>
          </div>
        </div>
        <button type="button" onClick={() => window.dispatchEvent(new Event("learnora:open-assistant"))} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-[var(--gold)]/35 px-4 text-xs font-semibold text-[var(--gold2)] transition hover:bg-[var(--gold)]/[.08]"><Sparkles size={14} /> Open Pheonix <ArrowRight size={14} /></button>
      </section>

      <section className="mt-9">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="section-kicker">The production lifecycle</p>
            <h2 className="mt-2 font-display text-3xl">Your production workflow</h2>
          </div>
          <p className="text-xs text-slate-600">Human review remains part of every release.</p>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {workflow.map(({ title, detail, icon: Icon }, index) => (
            <div key={title} className="relative min-h-36 border border-white/[.1] bg-[#11171e] p-5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold tracking-[.16em] text-slate-600">STEP 0{index + 1}</span>
                <Icon size={18} className="text-[var(--gold2)]" strokeWidth={1.7} />
              </div>
              <h3 className="mt-5 text-sm font-semibold text-slate-100">{title}</h3>
              <p className="mt-2 text-xs leading-5 text-slate-500">{detail}</p>
            </div>
          ))}
        </div>
      </section>

      {canProduceCourses && (
        <section className="mt-9">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="section-kicker">Live catalogue data</p>
              <h2 className="mt-2 font-display text-3xl">Course library</h2>
            </div>
            <Link href="/courses" className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--gold2)] hover:text-white">Manage courses <ArrowRight size={14} /></Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Metric label="Courses returned" value={data.courses ? String(courses.length) : "Unavailable"} icon={BookOpen} />
            <Metric label="Published" value={data.courses ? String(published) : "Unavailable"} icon={CheckCircle2} />
            <Metric label="Draft / other" value={data.courses ? String(drafts) : "Unavailable"} icon={Layers3} />
          </div>
          {!data.courses && <p className="mt-3 text-xs text-amber-200/80">Course data could not be loaded. Open the course library to retry.</p>}
        </section>
      )}

      {isPlatformAdmin && (
        <section className="mt-9">
          <div className="mb-4">
            <p className="section-kicker">Platform oversight</p>
            <h2 className="mt-2 font-display text-3xl">Internal operations</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Metric label="Staff records" value={data.staffCount === undefined ? "Unavailable" : String(data.staffCount)} icon={Users} />
            <Metric label="Departments" value={data.departmentCount === undefined ? "Unavailable" : String(data.departmentCount)} icon={Network} />
            <Metric label="Internal teams" value={data.teamCount === undefined ? "Unavailable" : String(data.teamCount)} icon={UserRoundCog} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <QuickLink href="/staff" label="People and access" icon={Users} />
            <QuickLink href="/teams" label="Internal teams" icon={UserRoundCog} />
            <QuickLink href="/analytics" label="Platform analytics" icon={LineChart} />
            <QuickLink href="/certificates" label="Certificates" icon={Award} />
          </div>
        </section>
      )}

      {summaryError && <p role="status" className="mt-6 border-l border-amber-300/40 px-4 py-2 text-xs leading-6 text-amber-100/80">{summaryError}</p>}
      <div className="mt-9 flex items-start gap-3 border-t border-white/[.08] pt-5 text-xs leading-6 text-slate-600">
        <CircleDot size={15} className="mt-1 shrink-0 text-[var(--gold2)]" />
        <p>Course generation, lesson acceptance and publication are separate steps. A generated proposal is not published until it has passed review and the publication checks.</p>
      </div>
    </Shell>
  );
}

function Metric({ label, value, icon: Icon }: { label: string; value: string; icon: typeof BookOpen }) {
  return (
    <div className="flex min-h-24 items-center justify-between border border-white/[.1] bg-[#11171e] px-5 py-4">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[.15em] text-slate-600">{label}</p>
        <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-100">{value}</p>
      </div>
      <Icon size={19} className="text-[var(--gold2)]" strokeWidth={1.7} />
    </div>
  );
}

function QuickLink({ href, label, icon: Icon }: { href: string; label: string; icon: typeof BookOpen }) {
  return (
    <Link href={href} className="inline-flex min-h-10 items-center gap-2 border border-white/[.1] px-3 text-xs text-slate-400 transition-colors hover:border-[var(--gold)] hover:text-[var(--gold2)]">
      <Icon size={14} /> {label} <ArrowUpRight size={13} />
    </Link>
  );
}
