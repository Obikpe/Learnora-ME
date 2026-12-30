"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight, ArrowUpRight, BookOpen, CheckCircle2, Clock3, Filter,
  LoaderCircle, Plus, RefreshCw, Search, Sparkles, XCircle,
} from "lucide-react";
import Shell from "../../components/Shell";
import { courseStudioJobs, teamMe } from "../../lib/api";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";

type ProductionJob = {
  id: string;
  course_title: string;
  course_slug?: string;
  course_level?: string;
  status: string;
  target_track_id?: string | null;
  created_course_id?: string | null;
  created_at?: string;
  updated_at?: string;
  module_count: number;
  lesson_count: number;
  packages: { total: number; approved: number; ready: number; failed: number };
  renders: { total: number; completed: number; failed: number; active: number };
};

const statusOptions = [
  "all", "draft", "review", "approved", "created", "published", "failed", "cancelled",
];

function formatDate(value?: string) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  }).format(date);
}

function statusClasses(status: string) {
  if (status === "published") return "border-emerald-300/25 bg-emerald-300/[.06] text-emerald-200";
  if (status === "failed" || status === "cancelled") return "border-red-300/25 bg-red-300/[.05] text-red-200";
  if (status === "created" || status === "approved") return "border-sky-300/25 bg-sky-300/[.05] text-sky-200";
  return "border-amber-300/25 bg-amber-300/[.05] text-amber-100";
}

export default function ProductionQueuePage() {
  const router = useRouter();
  const [roles, setRoles] = useState<string[]>([]);
  const [jobs, setJobs] = useState<ProductionJob[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (quiet = false, isActive: () => boolean = () => true) => {
    if (!isActive()) return;
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const [account, result] = await Promise.all([teamMe(), courseStudioJobs()]);
      if (!isActive()) return;
      setRoles(account.roles || []);
      setJobs(Array.isArray(result.jobs) ? result.jobs : []);
    } catch (reason: unknown) {
      const statusCode = (reason as { status?: number })?.status;
      if (!isActive()) return;
      if (statusCode === 401) {
        router.replace("/login");
        return;
      }
      setError(reason instanceof Error ? reason.message : "The production queue could not be loaded.");
    } finally {
      if (isActive()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) void load(false, () => active); });
    return () => { active = false; };
  }, [load]);

  const filtered = useMemo(() => jobs.filter(job => {
    const text = [job.course_title, job.course_slug, job.course_level, job.status].filter(Boolean).join(" ").toLowerCase();
    return text.includes(query.trim().toLowerCase()) && (status === "all" || job.status === status);
  }), [jobs, query, status]);

  useEffect(() => {
    const statusCounts = jobs.reduce<Record<string, number>>((counts, job) => {
      counts[job.status] = (counts[job.status] || 0) + 1;
      return counts;
    }, {});
    publishStaffAssistantContext("Production queue", JSON.stringify({
      page_data_loading: loading,
      refreshing,
      projects_returned: jobs.length,
      project_status_counts: statusCounts,
      package_totals: jobs.reduce((totals, job) => ({
        total: totals.total + (job.packages?.total || 0),
        approved: totals.approved + (job.packages?.approved || 0),
        ready: totals.ready + (job.packages?.ready || 0),
        failed: totals.failed + (job.packages?.failed || 0),
      }), { total: 0, approved: 0, ready: 0, failed: 0 }),
      render_totals: jobs.reduce((totals, job) => ({
        total: totals.total + (job.renders?.total || 0),
        completed: totals.completed + (job.renders?.completed || 0),
        failed: totals.failed + (job.renders?.failed || 0),
        active: totals.active + (job.renders?.active || 0),
      }), { total: 0, completed: 0, failed: 0, active: 0 }),
      visible_projects: jobs.slice(0, 10).map(job => ({
        course_title: job.course_title,
        status: job.status,
        module_count: job.module_count,
        lesson_count: job.lesson_count,
        packages: job.packages,
        renders: job.renders,
        updated_at: job.updated_at || null,
      })),
      active_filters: { query: query || null, status },
      note: "Course production metadata only; no learner or staff identities are included.",
    }));
  }, [jobs, query, status, loading, refreshing]);

  const activeCount = jobs.filter(job => ["draft", "review", "approved", "created"].includes(job.status)).length;
  const publishedCount = jobs.filter(job => job.status === "published").length;
  const failedCount = jobs.filter(job => job.status === "failed" || job.renders?.failed > 0).length;

  if (loading) {
    return <div className="grid min-h-screen place-items-center bg-[var(--bg)] text-sm text-slate-500">
      <span className="inline-flex items-center gap-2"><LoaderCircle size={16} className="animate-spin" /> Loading saved production projects…</span>
    </div>;
  }

  return (
    <Shell roles={roles} active="production-queue">
      <section className="flex flex-wrap items-end justify-between gap-5 border-b border-white/[.1] pb-7">
        <div>
          <p className="section-kicker">Course production / Workspace</p>
          <h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">Production queue</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Return to saved AI course projects, review generation progress and continue work from the last saved stage.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void load(true)} disabled={refreshing} className="inline-flex min-h-11 items-center gap-2 border border-white/[.14] px-3 text-xs text-slate-300 hover:border-white/[.25] disabled:opacity-50">
            {refreshing ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh
          </button>
          <Link href="/course-studio" className="action inline-flex min-h-11 items-center gap-2 px-4 text-xs">
            <Plus size={15} /> New course proposal
          </Link>
        </div>
      </section>

      {error && <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 border border-red-300/20 bg-red-300/[.04] p-4 text-sm text-red-200">
        <span>{error}</span>
        <button type="button" onClick={() => void load()} className="inline-flex min-h-9 items-center gap-2 border border-red-200/20 px-3 text-xs">Try again <ArrowRight size={13} /></button>
      </div>}

      <section className="mt-6 grid gap-3 sm:grid-cols-3">
        <Summary label="Projects shown" value={String(jobs.length)} icon={BookOpen} />
        <Summary label="In progress" value={String(activeCount)} icon={Clock3} />
        <Summary label="Published" value={String(publishedCount)} icon={CheckCircle2} />
      </section>
      {failedCount > 0 && <p role="status" className="mt-4 flex items-center gap-2 text-xs text-red-200"><XCircle size={14} /> {failedCount} project(s) have a failed generation or render step that needs review.</p>}

      <section className="mt-7">
        <div className="grid gap-3 md:grid-cols-[1fr_13rem_auto]">
          <label className="flex min-h-12 items-center gap-3 border border-white/[.12] bg-[#11171e] px-4 focus-within:border-[var(--gold)]">
            <Search size={16} className="text-slate-500" />
            <input value={query} onChange={event => setQuery(event.target.value)} aria-label="Search production projects" placeholder="Search course title or level" className="w-full bg-transparent text-sm outline-none placeholder:text-slate-600" />
          </label>
          <label className="flex min-h-12 items-center gap-3 border border-white/[.12] bg-[#11171e] px-4">
            <Filter size={15} className="text-slate-500" />
            <select value={status} onChange={event => setStatus(event.target.value)} aria-label="Filter projects by status" className="w-full bg-transparent text-sm text-slate-200 outline-none">
              {statusOptions.map(value => <option key={value} value={value}>{value === "all" ? "All statuses" : value.charAt(0).toUpperCase() + value.slice(1)}</option>)}
            </select>
          </label>
          <div className="flex items-center px-1 text-xs tabular-nums text-slate-500">{filtered.length} of {jobs.length} shown</div>
        </div>
      </section>

      <section className="mt-5" aria-live="polite">
        {filtered.length > 0 ? (
          <div className="grid gap-3">
            {filtered.map(job => {
              const packages = job.packages || { total: 0, approved: 0, ready: 0, failed: 0 };
              const renders = job.renders || { total: 0, completed: 0, failed: 0, active: 0 };
              const href = "/course-studio?job=" + encodeURIComponent(job.id);
              return (
                <article key={job.id} className="border border-white/[.1] bg-[#11171e] p-5 transition-colors hover:border-white/[.2] sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--gold2)]">Course project</span>
                        <span className={"border px-2 py-1 text-[9px] font-semibold uppercase tracking-[.1em] " + statusClasses(job.status)}>{job.status}</span>
                      </div>
                      <h2 className="mt-3 break-words font-display text-2xl leading-tight">{job.course_title || "Untitled course"}</h2>
                      <p className="mt-2 text-xs text-slate-600">{job.course_level || "Level not set"} · Updated {formatDate(job.updated_at || job.created_at)}</p>
                    </div>
                    <Link href={href} className="inline-flex min-h-10 shrink-0 items-center gap-2 border border-[var(--gold)]/40 px-3 text-xs font-semibold text-[var(--gold2)] transition-colors hover:bg-[var(--gold)] hover:text-[#17140d]">
                      Continue project <ArrowUpRight size={14} />
                    </Link>
                  </div>
                  <div className="mt-5 grid gap-2 border-t border-white/[.08] pt-4 sm:grid-cols-3">
                    <Progress label="Curriculum" value={job.module_count + " modules · " + job.lesson_count + " lessons"} />
                    <Progress label="Lesson packages" value={packages.total + " / " + job.lesson_count + " generated"} />
                    <Progress label="Video renders" value={renders.total ? renders.completed + " / " + renders.total + " complete" : "Not queued"} />
                  </div>
                  {(packages.failed > 0 || renders.failed > 0) && <p className="mt-3 text-xs text-red-200">{packages.failed + renders.failed} failed package/render step(s) require attention.</p>}
                  {job.created_course_id && <p className="mt-3 text-[10px] text-slate-600">Private course draft created · {job.status === "published" ? "Published to learners" : "Not yet published"}</p>}
                </article>
              );
            })}
          </div>
        ) : jobs.length > 0 ? (
          <div className="border border-white/[.1] bg-[#11171e] p-8 text-center">
            <Search size={22} className="mx-auto text-slate-600" />
            <h2 className="mt-4 text-sm font-semibold text-slate-200">No projects match these filters</h2>
            <p className="mt-2 text-xs text-slate-500">Try a different search or choose another status.</p>
            <button type="button" onClick={() => { setQuery(""); setStatus("all"); }} className="mt-4 inline-flex min-h-9 items-center gap-2 border border-white/[.14] px-3 text-xs text-slate-300">Clear filters <XCircle size={13} /></button>
          </div>
        ) : (
          <div className="border border-dashed border-white/[.15] bg-[#11171e]/70 px-6 py-14 text-center">
            <div className="mx-auto grid size-12 place-items-center border border-[var(--gold)]/25 bg-[var(--gold)]/[.06] text-[var(--gold2)]"><Sparkles size={20} /></div>
            <h2 className="mt-5 font-display text-2xl">Your production workspace is ready</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">There are no saved course projects yet. Start with a course brief, then develop the curriculum and lesson packages with Learnora AI.</p>
            <Link href="/course-studio" className="action mt-6 inline-flex min-h-11 items-center gap-2 px-4 text-xs"><Plus size={14} /> Create your first proposal</Link>
          </div>
        )}
      </section>
      <p className="mt-7 text-[10px] leading-5 text-slate-600">This view lists the 50 most recently updated projects available to authorised course-production staff. Project status is read from the production database; it is not inferred from browser history.</p>
    </Shell>
  );
}

function Summary({ label, value, icon: Icon }: { label: string; value: string; icon: typeof BookOpen }) {
  return (
    <div className="flex min-h-24 items-center justify-between border border-white/[.1] bg-[#11171e] px-5 py-4">
      <div><p className="text-[10px] font-semibold uppercase tracking-[.15em] text-slate-600">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums text-slate-100">{value}</p></div>
      <Icon size={18} className="text-[var(--gold2)]" strokeWidth={1.7} />
    </div>
  );
}

function Progress({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><p className="text-[9px] font-semibold uppercase tracking-[.14em] text-slate-600">{label}</p><p className="mt-1 break-words text-xs text-slate-300">{value}</p></div>;
}
