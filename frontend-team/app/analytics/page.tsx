"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity, ArrowRight, BookOpen, CheckCircle2, GraduationCap, Users,
  RefreshCw, Route, TrendingUp, AlertTriangle, BarChart3,
} from "lucide-react";
import Shell from "../../components/Shell";
import { request, teamMe } from "../../lib/api";

type Metrics = {
  individual_learners?: number;
  new_individual_learners_30d?: number;
  published_learnora_courses?: number;
  published_global_tracks?: number;
  active_course_enrolments?: number;
  completed_course_enrolments?: number;
  active_learners_30d?: number;
  lesson_completions_30d?: number;
};

type AnalyticsResponse = {
  success?: boolean;
  window_days?: number;
  metrics?: Metrics;
  definitions?: Record<string, string>;
  active_learner_sample_capped?: boolean;
};

type Staff = { roles?: string[] };

const number = (value: number | undefined) => Number(value || 0).toLocaleString();
const ratioWidth = (value: number, max: number) => max > 0 ? Math.max(2, Math.min(100, value / max * 100)) : 0;

export default function AnalyticsPage() {
  const [me, setMe] = useState<Staff | null>(null);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await request<AnalyticsResponse>("/operations/analytics/overview");
      setData(result);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Platform analytics could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    teamMe()
      .then(account => { if (active) setMe(account); })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Your staff session could not be loaded.");
      });
    void load();
    return () => { active = false; };
  }, [load]);

  const metrics = data?.metrics || {};
  const cards = [
    { key: "individual_learners", label: "Learner accounts", icon: Users, description: "All accounts with the normal learner role." },
    { key: "new_individual_learners_30d", label: "New learners", suffix: "30 days", icon: GraduationCap, description: "Learner accounts created in the last 30 days." },
    { key: "published_learnora_courses", label: "Published courses", icon: BookOpen, description: "Published courses owned by Learnora." },
    { key: "published_global_tracks", label: "Published tracks", icon: Route, description: "Published global learning tracks." },
    { key: "active_course_enrolments", label: "Active enrolments", icon: Activity, description: "Course enrolments currently marked active." },
    { key: "completed_course_enrolments", label: "Completed enrolments", icon: CheckCircle2, description: "Course enrolments marked completed." },
    { key: "active_learners_30d", label: "Active learners", suffix: "30 days", icon: Users, description: "Distinct learners with a lesson-progress record accessed in this period." },
    { key: "lesson_completions_30d", label: "Lesson completions", suffix: "30 days", icon: CheckCircle2, description: "Lesson-progress records completed in this period." },
  ] as const;

  const enrolmentTotal = (metrics.active_course_enrolments || 0) + (metrics.completed_course_enrolments || 0);
  const maxCatalogue = Math.max(metrics.published_learnora_courses || 0, metrics.published_global_tracks || 0, 1);
  const completionShare = enrolmentTotal > 0 ? (metrics.completed_course_enrolments || 0) / enrolmentTotal * 100 : 0;
  const definitions = useMemo(() => Object.entries(data?.definitions || {}), [data?.definitions]);

  if (!me) return <div className="grid min-h-screen place-items-center bg-[var(--bg)] p-8 text-sm text-slate-400">Verifying your staff session…</div>;

  return <Shell roles={me.roles || []} active="analytics">
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[.1] pb-6">
      <div>
        <p className="section-kicker">Platform intelligence</p>
        <h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">Analytics command centre</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">A live overview of learner activity, course reach and learning completion. Select a course to investigate performance in more detail.</p>
      </div>
      <div className="flex items-center gap-3">
        <span className="border border-white/[.1] px-3 py-2 text-xs text-slate-500">Last 30 days · UTC</span>
        <button type="button" onClick={() => void load()} disabled={loading} className="mini inline-flex items-center gap-2 disabled:opacity-50">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""}/>Refresh
        </button>
      </div>
    </header>

    {error && <div role="alert" className="notice error mt-5">{error}</div>}
    {loading && !data ? <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({length:8},(_,i)=><div key={i} className="h-32 animate-pulse rounded-xl border border-white/[.08] bg-[#0e1319] motion-reduce:animate-none"/>)}</div> : data && <>
      <section className="mt-7">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><p className="section-kicker">Key performance indicators</p><h2 className="mt-1 text-lg font-semibold text-slate-100">Platform at a glance</h2></div>
          <span className="text-[10px] uppercase tracking-[.14em] text-slate-600">Live backend totals</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map(({key,label,icon:Icon,description,suffix}) => <article key={key} className="rounded-xl border border-white/[.08] bg-[#0e1319] p-5 transition-colors hover:border-white/[.16]">
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-[.12em] text-slate-500">{label}{suffix ? <span className="ml-1 normal-case tracking-normal text-slate-600">· {suffix}</span> : null}</p>
              <Icon size={18} className="shrink-0 text-[var(--gold2)]"/>
            </div>
            <p className="mt-4 text-3xl font-semibold tabular-nums tracking-tight text-slate-100">{number(metrics[key])}</p>
            <p className="mt-2 text-xs leading-5 text-slate-600">{description}</p>
          </article>)}
        </div>
      </section>

      <section className="mt-7 grid gap-4 xl:grid-cols-2">
        <article className="rounded-xl border border-white/[.08] bg-[#0e1319] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div><p className="section-kicker">Content footprint</p><h2 className="mt-1 text-lg font-semibold text-slate-100">Published learning catalogue</h2></div>
            <BarChart3 size={19} className="text-[var(--gold2)]"/>
          </div>
          <div className="mt-7 space-y-6">
            <HorizontalMetric label="Courses" value={metrics.published_learnora_courses || 0} max={maxCatalogue}/>
            <HorizontalMetric label="Learning tracks" value={metrics.published_global_tracks || 0} max={maxCatalogue}/>
          </div>
          <Link href="/courses" className="mt-7 inline-flex items-center gap-2 text-xs font-semibold text-[var(--gold2)] hover:text-white">Explore course library <ArrowRight size={14}/></Link>
        </article>

        <article className="rounded-xl border border-white/[.08] bg-[#0e1319] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div><p className="section-kicker">Enrolment outcomes</p><h2 className="mt-1 text-lg font-semibold text-slate-100">Active vs completed</h2></div>
            <TrendingUp size={19} className="text-[var(--gold2)]"/>
          </div>
          <div className="mt-6 flex items-end gap-3">
            <p className="text-4xl font-semibold tabular-nums text-slate-100">{completionShare.toFixed(1)}%</p>
            <p className="pb-1 text-xs text-slate-500">of active + completed enrolments are completed</p>
          </div>
          <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-white/[.06]" role="img" aria-label={`${completionShare.toFixed(1)} percent of active and completed course enrolments are completed`}>
            <div className="h-full rounded-full bg-[var(--gold2)] transition-all" style={{width:`${completionShare}%`}}/>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4">
            <div><p className="text-xs text-slate-500">Active</p><p className="mt-1 text-2xl font-semibold tabular-nums text-slate-100">{number(metrics.active_course_enrolments)}</p></div>
            <div><p className="text-xs text-slate-500">Completed</p><p className="mt-1 text-2xl font-semibold tabular-nums text-slate-100">{number(metrics.completed_course_enrolments)}</p></div>
          </div>
          <p className="mt-4 text-[11px] leading-5 text-slate-600">This is a current enrolment-status snapshot, not a completion rate for learners who enrolled during the selected period.</p>
        </article>
      </section>

      <section className="mt-7 rounded-xl border border-white/[.08] bg-[#0e1319] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="section-kicker">Learning experience diagnostics</p><h2 className="mt-1 text-lg font-semibold text-slate-100">Where learners stop progressing</h2><p className="mt-2 max-w-2xl text-xs leading-6 text-slate-500">The next analytics layer will break this down by course, module and lesson, including started, completed and stalled learners. We will only flag a lesson as a hotspot when the learner denominator and progress evidence are reliable.</p></div>
          <AlertTriangle size={19} className="text-amber-200/70"/>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <div className="border border-white/[.07] bg-white/[.02] p-4"><p className="text-xs font-semibold text-slate-300">Course-level learner records</p><p className="mt-2 text-xs leading-5 text-slate-500">Available through the existing course-performance endpoint.</p></div>
          <div className="border border-white/[.07] bg-white/[.02] p-4"><p className="text-xs font-semibold text-slate-300">Per-lesson completion counts</p><p className="mt-2 text-xs leading-5 text-slate-500">Requires a dedicated course/module/lesson aggregate and verified eligible-learner denominator.</p></div>
          <div className="border border-white/[.07] bg-white/[.02] p-4"><p className="text-xs font-semibold text-slate-300">Drop-off and stall hotspots</p><p className="mt-2 text-xs leading-5 text-slate-500">Requires event timing, observation windows and minimum-sample safeguards before reporting.</p></div>
        </div>
        <Link href="/courses" className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[var(--gold2)] hover:text-white">Open courses to inspect course records <ArrowRight size={14}/></Link>
      </section>

      {data.active_learner_sample_capped && <p role="status" className="mt-4 text-xs leading-6 text-amber-200/80">The recent lesson activity sample reached its 10,000-record cap. The active learner figure is a lower bound until the metric is moved to a database-side aggregate.</p>}
      <details className="mt-7 rounded-xl border border-white/[.08] bg-[#0e1319] p-5">
        <summary className="cursor-pointer text-sm font-semibold text-slate-200">Metric definitions and data limitations</summary>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          {definitions.map(([key,description]) => <div key={key}><dt className="text-xs font-semibold capitalize text-slate-300">{key.replaceAll("_"," ")}</dt><dd className="mt-1 text-xs leading-6 text-slate-500">{description}</dd></div>)}
        </dl>
      </details>
    </>}
  </Shell>;
}

function HorizontalMetric({label,value,max}:{label:string;value:number;max:number}) {
  return <div>
    <div className="mb-2 flex items-center justify-between gap-3"><span className="text-sm text-slate-300">{label}</span><span className="text-sm font-semibold tabular-nums text-slate-100">{number(value)}</span></div>
    <div className="h-2 overflow-hidden rounded-full bg-white/[.06]"><div className="h-full rounded-full bg-[var(--gold2)] transition-all" style={{width:`${ratioWidth(value,max)}%`}}/></div>
  </div>;
}
