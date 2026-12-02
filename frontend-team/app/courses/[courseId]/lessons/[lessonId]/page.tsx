"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, BookOpen, CheckCircle2, Clock3, Users, CirclePlay } from "lucide-react";
import Shell from "../../../../../components/Shell";
import { request, teamMe } from "../../../../../lib/api";
import { courseStructure } from "../../../../../lib/content";

type LessonMetric = {
  lesson_id: string;
  lesson_title: string;
  module_title: string;
  eligible_learners: number;
  started_learners: number;
  completed_learners: number;
  started_not_completed: number;
  not_started: number;
  learners_started_not_completed?: Array<{user_id:string;name:string;email?:string|null;progress_percent:number;last_accessed_at?:string|null}>;
};
type Performance = { lesson_progress?: LessonMetric[]; lesson_progress_definition?: string };
type Structure = {course?:{title:string};modules?:Array<{id:string;title:string;lessons?:Array<{id:string;title:string;status?:string;duration_minutes?:number}>}>};

const fmt=(value:number)=>Number(value||0).toLocaleString();
const percent=(value:number,total:number)=>total>0?Math.round(value/total*100):0;

export default function LessonAnalyticsDetail(){
  const params=useParams<{courseId:string;lessonId:string}>();
  const router=useRouter();
  const {courseId,lessonId}=params;
  const [roles,setRoles]=useState<string[]>([]);
  const [structure,setStructure]=useState<Structure|null>(null);
  const [metric,setMetric]=useState<LessonMetric|null>(null);
  const [definition,setDefinition]=useState("");
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");

  useEffect(()=>{
    let active=true;
    Promise.all([
      teamMe(),
      courseStructure(courseId) as Promise<Structure>,
      request<Performance>(`/assessments/courses/${encodeURIComponent(courseId)}/performance`),
    ]).then(([me,course,performance])=>{
      if(!active)return;
      setRoles(me.roles||[]);
      setStructure(course);
      const selected=(performance.lesson_progress||[]).find(item=>item.lesson_id===lessonId);
      setMetric(selected||{
        lesson_id:lessonId,
        lesson_title:"",
        module_title:"",
        eligible_learners:0,
        started_learners:0,
        completed_learners:0,
        started_not_completed:0,
        not_started:0,
        learners_started_not_completed:[],
      });
      setDefinition(performance.lesson_progress_definition||"Progress counts are based on saved learner progress records.");
    }).catch((reason:unknown)=>{
      if(!active)return;
      const status=(reason as {status?:number})?.status;
      if(status===401){router.replace("/login");return;}
      setError(reason instanceof Error?reason.message:"Lesson analytics could not be loaded.");
    }).finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[courseId,lessonId,router]);

  const lesson=useMemo(()=>{
    for(const module of structure?.modules||[]){
      const found=(module.lessons||[]).find(item=>item.id===lessonId);
      if(found)return {lesson:found,module};
    }
    return null;
  },[structure,lessonId]);

  const completePct=percent(metric?.completed_learners||0,metric?.eligible_learners||0);
  const startedPct=percent(metric?.started_learners||0,metric?.eligible_learners||0);
  const stalled=metric?.learners_started_not_completed||[];

  return <Shell roles={roles} active="courses">
    <div className="mb-6 flex flex-wrap items-center gap-3 text-xs">
      <Link href="/courses" className="text-slate-500 hover:text-[var(--gold2)]">Course library</Link><span className="text-slate-700">/</span>
      <Link href={`/courses/${encodeURIComponent(courseId)}`} className="text-slate-500 hover:text-[var(--gold2)]">{structure?.course?.title||"Course"}</Link>
      <span className="text-slate-700">/</span><span className="text-slate-300">Lesson analytics</span>
    </div>
    {error&&<div role="alert" className="notice error">{error}</div>}
    {loading?<div className="h-48 animate-pulse rounded-xl bg-[#11171e]"/>:metric&&lesson?<>
      <header className="border-b border-white/[.1] pb-7">
        <p className="section-kicker">Lesson performance / {lesson.module.title}</p>
        <h1 className="mt-3 max-w-4xl font-display text-4xl tracking-tight sm:text-5xl">{lesson.lesson.title}</h1>
        <p className="mt-3 text-sm text-slate-500">Learner progress across this published lesson, using current active and completed course enrolments as the denominator.</p>
        <div className="mt-5 flex flex-wrap gap-2"><Link href={`/courses/${encodeURIComponent(courseId)}`} className="inline-flex min-h-10 items-center gap-2 border border-white/[.14] px-3 text-xs text-slate-300 hover:border-[var(--gold)]"><ArrowLeft size={14}/>Back to course</Link><Link href={`/content?course=${encodeURIComponent(courseId)}&lesson=${encodeURIComponent(lessonId)}`} className="inline-flex min-h-10 items-center gap-2 border border-white/[.14] px-3 text-xs text-slate-300 hover:border-[var(--gold)]"><BookOpen size={14}/>Edit lesson content</Link></div>
      </header>

      <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Eligible learners" value={fmt(metric.eligible_learners)} icon={Users}/>
        <Metric label="Started lesson" value={fmt(metric.started_learners)} icon={CirclePlay}/>
        <Metric label="Completed lesson" value={fmt(metric.completed_learners)} icon={CheckCircle2}/>
        <Metric label="Started, not completed" value={fmt(metric.started_not_completed)} icon={Clock3}/>
      </section>

      <section className="mt-7 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <article className="rounded-xl border border-white/[.08] bg-[#0e1319] p-5">
          <p className="section-kicker">Lesson reach</p><h2 className="mt-1 text-lg font-semibold text-slate-100">Learner funnel</h2>
          <div className="mt-6 space-y-5">
            <FunnelRow label="Started" value={metric.started_learners} total={metric.eligible_learners} percentValue={startedPct}/>
            <FunnelRow label="Completed" value={metric.completed_learners} total={metric.eligible_learners} percentValue={completePct}/>
            <FunnelRow label="Not started" value={metric.not_started} total={metric.eligible_learners} percentValue={percent(metric.not_started,metric.eligible_learners)}/>
          </div>
          <p className="mt-5 text-[11px] leading-5 text-slate-600">A lesson start means a saved lesson-progress record exists. Completion means at least one record is explicitly marked completed. These figures do not represent verified video watch-time.</p>
        </article>
        <article className="rounded-xl border border-white/[.08] bg-[#0e1319] p-5">
          <p className="section-kicker">Progression signal</p><h2 className="mt-1 text-lg font-semibold text-slate-100">Learners who may need attention</h2>
          <p className="mt-2 text-xs leading-6 text-slate-500">These learners have a saved start record but no completed progress record for this lesson. This is a review list, not a confirmed drop-out classification.</p>
          <div className="mt-5 space-y-2">
            {stalled.length?stalled.map(learner=><div key={learner.user_id} className="flex flex-wrap items-center justify-between gap-3 border border-white/[.07] p-3">
              <div className="min-w-0"><p className="truncate text-sm font-medium text-slate-200">{learner.name}</p><p className="mt-1 truncate text-[11px] text-slate-600">{learner.email||"Email unavailable"}</p></div>
              <div className="text-right"><p className="text-sm font-semibold tabular-nums text-slate-200">{learner.progress_percent}%</p><p className="mt-1 text-[10px] text-slate-600">{learner.last_accessed_at?new Date(learner.last_accessed_at).toLocaleString():"Last activity unavailable"}</p></div>
            </div>):<p className="border border-white/[.07] p-4 text-xs leading-6 text-slate-500">No started-but-incomplete learner records were returned for this lesson.</p>}
          </div>
        </article>
      </section>
      <p className="mt-6 border-l border-white/[.12] px-4 py-2 text-xs leading-6 text-slate-600">{definition}</p>
    </>:<div className="rounded-xl border border-white/[.08] bg-[#0e1319] p-6"><h2 className="text-lg font-semibold text-slate-200">Lesson analytics unavailable</h2><p className="mt-2 text-sm leading-6 text-slate-500">This lesson may not be published, may not belong to the selected course, or has no eligible learner population yet.</p><Link href={`/courses/${encodeURIComponent(courseId)}`} className="mt-4 inline-flex text-xs text-[var(--gold2)]">Return to course analytics</Link></div>}
  </Shell>;
}

function Metric({label,value,icon:Icon}:{label:string;value:string;icon:typeof Users}){
  return <article className="flex min-h-24 items-center justify-between rounded-xl border border-white/[.08] bg-[#0e1319] p-5"><div><p className="text-[10px] font-semibold uppercase tracking-[.13em] text-slate-500">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums text-slate-100">{value}</p></div><Icon size={19} className="text-[var(--gold2)]"/></article>;
}
function FunnelRow({label,value,total,percentValue}:{label:string;value:number;total:number;percentValue:number}){
  return <div><div className="mb-2 flex items-center justify-between gap-3"><span className="text-sm text-slate-300">{label}</span><span className="text-xs tabular-nums text-slate-400">{fmt(value)} <span className="text-slate-600">/ {fmt(total)} · {percentValue}%</span></span></div><div className="h-2 overflow-hidden rounded-full bg-white/[.06]"><div className="h-full rounded-full bg-[var(--gold2)]" style={{width:`${percentValue}%`}}/></div></div>;
}
