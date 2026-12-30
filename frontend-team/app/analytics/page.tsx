"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity, ArrowRight, BookOpen, CheckCircle2, GraduationCap, Users,
  RefreshCw, Route, TrendingUp, AlertTriangle, BarChart3,
} from "lucide-react";
import Shell from "../../components/Shell";
import { request, teamMe } from "../../lib/api";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";

type Metrics = {
  individual_learners?: number;
  new_individual_learners?: number;
  published_learnora_courses?: number;
  published_global_tracks?: number;
  active_course_enrolments?: number;
  completed_course_enrolments?: number;
  active_learners?: number;
  lesson_completions?: number;
};

type TrendPoint = { date: string; registrations: number; active_learners: number; lesson_completions: number };
type AnalyticsResponse = {
  success?: boolean;
  window_days?: number;
  metrics?: Metrics;
  trend?: TrendPoint[];
  trend_sample_capped?: boolean;
  definitions?: Record<string, string>;
  active_learner_sample_capped?: boolean;
};

type FrictionItem = {
  course_id: string;
  course_title: string;
  module_id: string;
  module_title: string;
  lesson_id: string;
  lesson_title: string;
  eligible_learners: number;
  started_learners: number;
  completed_learners: number;
  started_not_completed: number;
  not_started: number;
  started_incomplete_rate: number;
};
type FrictionResponse = {
  hotspots?: FrictionItem[];
  minimum_started_for_hotspot?: number;
  course_sample_capped?: boolean;
  progress_sample_capped?: boolean;
  definitions?: Record<string,string>;
};
type Staff = { roles?: string[] };

const number = (value: number | undefined) => Number(value || 0).toLocaleString();
const ratioWidth = (value: number, max: number) => max > 0 ? Math.max(2, Math.min(100, value / max * 100)) : 0;

export default function AnalyticsPage() {
  const [me, setMe] = useState<Staff | null>(null);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [friction, setFriction] = useState<FrictionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [windowDays, setWindowDays] = useState(30);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [result, frictionResult] = await Promise.all([
        request<AnalyticsResponse>("/operations/analytics/overview?window_days=" + windowDays),
        request<FrictionResponse>("/operations/analytics/learning-friction"),
      ]);
      setData(result);
      setFriction(frictionResult);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Platform analytics could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [windowDays]);

  useEffect(() => {
    let active = true;
    const initialise = async () => {
      setLoading(true);
      setError("");
      try {
        const [account, [overview, frictionResult]] = await Promise.all([
          teamMe(),
          Promise.all([
            request<AnalyticsResponse>("/operations/analytics/overview?window_days=" + windowDays),
            request<FrictionResponse>("/operations/analytics/learning-friction"),
          ]),
        ]);
        if (!active) return;
        setMe(account);
        setData(overview);
        setFriction(frictionResult);
      } catch (reason: unknown) {
        if (active) setError(reason instanceof Error ? reason.message : "Platform analytics could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void initialise();
    return () => { active = false; };
  }, [windowDays]);

  useEffect(() => {
    if (!data) return;
    publishStaffAssistantContext("Platform analytics", JSON.stringify({
      reporting_window_days: data.window_days || 30,
      metrics: data.metrics || {},
      top_learning_friction_signals: (friction?.hotspots || []).slice(0, 5).map(item => ({
        course: item.course_title,
        module: item.module_title,
        lesson: item.lesson_title,
        eligible_learners: item.eligible_learners,
        started: item.started_learners,
        completed: item.completed_learners,
        started_not_completed: item.started_not_completed,
        started_incomplete_rate_percent: item.started_incomplete_rate,
      })),
      sample_warnings: {
        trend_sample_capped: data.trend_sample_capped || false,
        course_sample_capped: friction?.course_sample_capped || false,
        progress_sample_capped: friction?.progress_sample_capped || false,
      },
      page_error: error || null,
    }));
  }, [data, friction, error]);

  const metrics = data?.metrics || {};
  const cards: Array<{ key: keyof Metrics; label: string; suffix?: string; icon: typeof Users; description: string }> = [
    { key: "individual_learners", label: "Learner accounts", icon: Users, description: "All accounts with the normal learner role." },
    { key: "new_individual_learners", label: "New learners", suffix: String(data?.window_days || windowDays) + " days", icon: GraduationCap, description: "Learner accounts created during the selected reporting window." },
    { key: "published_learnora_courses", label: "Published courses", icon: BookOpen, description: "Published courses owned by Learnora." },
    { key: "published_global_tracks", label: "Published tracks", icon: Route, description: "Published global learning tracks." },
    { key: "active_course_enrolments", label: "Active enrolments", icon: Activity, description: "Course enrolments currently marked active." },
    { key: "completed_course_enrolments", label: "Completed enrolments", icon: CheckCircle2, description: "Course enrolments marked completed." },
    { key: "active_learners", label: "Active learners", suffix: String(data?.window_days || windowDays) + " days", icon: Users, description: "Distinct learners with a lesson-progress record accessed in this period." },
    { key: "lesson_completions", label: "Lesson completions", suffix: String(data?.window_days || windowDays) + " days", icon: CheckCircle2, description: "Lesson-progress records completed in this period." },
  ];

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
        <label className="flex items-center gap-2 border border-white/[.1] px-3 py-2 text-xs text-slate-500">Reporting window
          <select value={windowDays} onChange={event => setWindowDays(Number(event.target.value))} className="bg-transparent text-slate-200 outline-none">
            <option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option><option value={180}>180 days</option><option value={365}>365 days</option>
          </select>
        </label>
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

      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><p className="section-kicker">Activity over time</p><h2 className="mt-1 text-xl font-semibold text-slate-100">{data.window_days || windowDays}-day learning pulse</h2><p className="mt-2 text-xs text-slate-500">Daily UTC trends for new learner registrations, learners with saved lesson activity and lesson completions across the selected reporting window.</p></div>
          <span className="border border-white/[.1] px-3 py-2 text-[10px] uppercase tracking-[.12em] text-slate-500">Daily · UTC</span>
        </div>
        <div className="grid gap-3 xl:grid-cols-3">
          <TrendChart title="New learners" description="Account registrations" points={(data.trend||[]).map(point=>({date:point.date,value:point.registrations}))}/>
          <TrendChart title="Active learners" description="Distinct learners with lesson activity" points={(data.trend||[]).map(point=>({date:point.date,value:point.active_learners}))}/>
          <TrendChart title="Lesson completions" description="Completed progress records" points={(data.trend||[]).map(point=>({date:point.date,value:point.lesson_completions}))}/>
        </div>
        {data.trend_sample_capped&&<p role="status" className="mt-3 text-xs leading-5 text-amber-200/80">At least one daily trend reached its 10,000-record source cap. The corresponding trend may undercount activity; exact daily aggregates need a database-side reporting function.</p>}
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
          <div><p className="section-kicker">Learning experience diagnostics</p><h2 className="mt-1 text-lg font-semibold text-slate-100">Lessons with progression friction</h2><p className="mt-2 max-w-2xl text-xs leading-6 text-slate-500">Ranked by the share of learners who started a lesson but have no completed progress record. Lessons need at least five started learners to appear.</p></div>
          <AlertTriangle size={19} className="text-amber-200/70"/>
        </div>
        {friction?.hotspots?.length ? <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead><tr className="border-b border-white/[.08] text-[10px] uppercase tracking-[.12em] text-slate-600"><th className="py-3 pr-4 font-medium">Course / lesson</th><th className="px-3 py-3 text-right font-medium">Started</th><th className="px-3 py-3 text-right font-medium">Completed</th><th className="px-3 py-3 text-right font-medium">Not completed</th><th className="px-3 py-3 text-right font-medium">Friction rate</th><th className="py-3 pl-3"/></tr></thead>
            <tbody>{friction.hotspots.map((item,index)=><tr key={item.lesson_id} className="border-b border-white/[.05] last:border-0">
              <td className="py-4 pr-4"><p className="text-[10px] text-slate-600">{item.course_title} · {item.module_title}</p><p className="mt-1 text-sm font-medium text-slate-200">{index+1}. {item.lesson_title}</p></td>
              <td className="px-3 py-4 text-right text-sm tabular-nums text-slate-300">{number(item.started_learners)}</td>
              <td className="px-3 py-4 text-right text-sm tabular-nums text-slate-300">{number(item.completed_learners)}</td>
              <td className="px-3 py-4 text-right text-sm tabular-nums text-slate-300">{number(item.started_not_completed)}</td>
              <td className="px-3 py-4 text-right"><span className="text-sm font-semibold tabular-nums text-amber-100">{item.started_incomplete_rate.toFixed(1)}%</span></td>
              <td className="py-4 pl-3 text-right"><Link href={`/courses/${encodeURIComponent(item.course_id)}/lessons/${encodeURIComponent(item.lesson_id)}`} className="whitespace-nowrap text-xs font-semibold text-[var(--gold2)] hover:text-white">Inspect <ArrowRight size={13} className="ml-1 inline"/></Link></td>
            </tr>)}</tbody>
          </table>
        </div>:<div className="mt-5 border border-white/[.07] bg-white/[.02] p-5"><p className="text-sm font-medium text-slate-300">No lesson hotspots meet the minimum sample threshold.</p><p className="mt-2 text-xs leading-5 text-slate-600">This can mean there are not yet five learners with saved progress on a lesson, or that all sufficiently sampled lessons have no started-but-incomplete learners.</p></div>}
        {(friction?.course_sample_capped||friction?.progress_sample_capped)&&<p role="status" className="mt-4 text-xs leading-5 text-amber-200/80">The platform-wide friction scan reached a source-record cap. Results may be incomplete; a database-side aggregate is needed for exact reporting at larger scale.</p>}
        <p className="mt-4 border-l border-white/[.1] pl-3 text-[11px] leading-5 text-slate-600">This is a progression friction signal, not a confirmed dropout. A time-based stalled-learner classification requires a defined inactivity window and historical event timestamps.</p>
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


function TrendChart({title,description,points}:{title:string;description:string;points:Array<{date:string;value:number}>}) {
  const width=320, height=132, left=8, right=8, top=12, bottom=20;
  const max=Math.max(1,...points.map(point=>point.value));
  const coords=points.map((point,index)=>{
    const x=points.length>1?left+index/(points.length-1)*(width-left-right):width/2;
    const y=top+(1-point.value/max)*(height-top-bottom);
    return {x,y,...point};
  });
  const path=coords.map((point,index)=>`${index===0?"M":"L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
  const area=coords.length?`${path} L ${coords[coords.length-1].x.toFixed(1)} ${height-bottom} L ${coords[0].x.toFixed(1)} ${height-bottom} Z`:"";
  const total=points.reduce((sum,point)=>sum+point.value,0);
  const peak=Math.max(0,...points.map(point=>point.value));
  return <article className="rounded-xl border border-white/[.08] bg-[#0e1319] p-5">
    <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold text-slate-100">{title}</h3><p className="mt-1 text-[11px] text-slate-600">{description}</p></div><div className="text-right"><p className="text-lg font-semibold tabular-nums text-slate-100">{number(total)}</p><p className="text-[10px] text-slate-600">30-day total</p></div></div>
    <div className="mt-4">
      {points.length?<svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title} daily trend over the last 30 days. Peak daily value ${peak}.`} className="h-36 w-full overflow-visible">
        {[0,0.5,1].map(tick=><line key={tick} x1={left} x2={width-right} y1={top+tick*(height-top-bottom)} y2={top+tick*(height-top-bottom)} stroke="rgba(255,255,255,.08)" strokeDasharray="3 5"/>)}
        <path d={area} fill="rgba(203,169,104,.09)"/>
        <path d={path} fill="none" stroke="var(--gold2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        {coords.filter((_,index)=>index===0||index===coords.length-1||index%7===0).map((point,index)=><circle key={point.date+index} cx={point.x} cy={point.y} r="3" fill="var(--gold2)"/>)}
      </svg>:<div className="grid h-36 place-items-center text-xs text-slate-600">No trend data returned.</div>}
      <div className="mt-1 flex justify-between text-[10px] text-slate-600"><span>{points[0]?.date||"—"}</span><span>Peak daily: {number(peak)}</span><span>{points[points.length-1]?.date||"—"}</span></div>
    </div>
  </article>;
}
