"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, BookOpen, CheckCircle2, CirclePlay, Users } from "lucide-react";
import Shell from "../../../components/Shell";
import { request, teamMe } from "../../../lib/api";
import { courseStructure } from "../../../lib/content";
import { publishStaffAssistantContext } from "../../../lib/staff-assistant-context";

type LessonMetric = {
  lesson_id: string;
  lesson_title: string;
  module_id: string;
  module_title: string;
  module_order: number;
  lesson_order: number;
  eligible_learners: number;
  started_learners: number;
  completed_learners: number;
  started_not_completed: number;
  not_started: number;
};
type CourseStructure = {
  course?: { id: string; title: string; description?: string; status?: string };
  modules?: Array<{ id: string; title: string; order_index?: number; status?: string; lessons?: Array<{ id: string; title: string; status?: string; order_index?: number }> }>;
  module_count?: number;
  lesson_count?: number;
};
type Performance = { count?: number; lesson_progress?: LessonMetric[]; learners?: unknown[]; lesson_progress_definition?: string };

const fmt = (value: number) => Number(value || 0).toLocaleString();
const pct = (value: number, total: number) => total > 0 ? Math.round(value / total * 100) : 0;

export default function CourseAnalyticsDetail() {
  const params = useParams<{courseId:string}>();
  const router = useRouter();
  const courseId = params.courseId;
  const [roles,setRoles]=useState<string[]>([]);
  const [structure,setStructure]=useState<CourseStructure|null>(null);
  const [performance,setPerformance]=useState<Performance|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");

  useEffect(()=>{
    let active=true;
    Promise.all([
      teamMe(),
      courseStructure(courseId) as Promise<CourseStructure>,
      request<Performance>(`/assessments/courses/${encodeURIComponent(courseId)}/performance`),
    ]).then(([me,course,results])=>{
      if(!active)return;
      setRoles(me.roles||[]);
      setStructure(course);
      setPerformance(results);
    }).catch((reason:unknown)=>{
      if(!active)return;
      const status=(reason as {status?:number})?.status;
      if(status===401){router.replace("/login");return;}
      setError(reason instanceof Error?reason.message:"Course performance could not be loaded.");
    }).finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[courseId,router]);

  const metricMap=useMemo(()=>new Map((performance?.lesson_progress||[]).map(item=>[item.lesson_id,item])),[performance]);
  const modules=structure?.modules||[];
  const totalEligible=performance?.count||0;
  const lessonCount=structure?.lesson_count||0;
  const completedLessonRows=(performance?.lesson_progress||[]).reduce((sum,row)=>sum+row.completed_learners,0);
  const averageCompletion=performance?.lesson_progress?.length
    ? Math.round(performance.lesson_progress.reduce((sum,row)=>sum+pct(row.completed_learners,row.eligible_learners),0)/performance.lesson_progress.length)
    : 0;

  useEffect(() => {
    if (!structure) return;
    publishStaffAssistantContext("Course library", JSON.stringify({
      selected_course: structure.course ? {
        title: structure.course.title,
        description: structure.course.description || null,
        status: structure.course.status || null,
      } : null,
      module_count: structure.module_count || 0,
      lesson_count: structure.lesson_count || 0,
      curriculum: (structure.modules || []).map(module => ({
        title: module.title,
        status: module.status || null,
        lessons: (module.lessons || []).map(lesson => ({ title: lesson.title, status: lesson.status || null })),
      })),
      learner_performance: (performance?.lesson_progress || []).slice(0, 30),
      performance_definition: performance?.lesson_progress_definition || null,
      reporting_sample_count: performance?.count || 0,
      note: "Performance rows are aggregates; no learner identities are included.",
    }));
  }, [structure, performance]);

  return <Shell roles={roles} active="courses">
    <div className="mb-6"><Link href="/courses" className="inline-flex items-center gap-2 text-xs text-slate-500 hover:text-[var(--gold2)]"><ArrowLeft size={14}/>Course library</Link></div>
    {error&&<div role="alert" className="notice error">{error}</div>}
    {loading?<div className="grid gap-3 sm:grid-cols-3"><div className="h-28 animate-pulse bg-[#11171e]"/><div className="h-28 animate-pulse bg-[#11171e]"/><div className="h-28 animate-pulse bg-[#11171e]"/></div>:structure&&<>
      <header className="border-b border-white/[.1] pb-7">
        <p className="section-kicker">Learning analytics / Course detail</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div><h1 className="font-display text-4xl tracking-tight sm:text-5xl">{structure.course?.title||"Course performance"}</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">{structure.course?.description||"Review learner progress across this course, its modules and individual lessons."}</p></div>
          <div className="flex flex-wrap gap-2"><span className="border border-white/[.12] px-3 py-2 text-[10px] uppercase tracking-[.12em] text-slate-400">{structure.course?.status||"Status unavailable"}</span><Link href={`/content?course=${encodeURIComponent(courseId)}`} className="inline-flex min-h-10 items-center gap-2 border border-white/[.14] px-3 text-xs font-semibold text-slate-200 hover:border-[var(--gold)]">Manage course <ArrowUpRight size={13}/></Link></div>
        </div>
      </header>

      <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Enrolled learners" value={fmt(totalEligible)} icon={Users}/>
        <Metric label="Modules" value={fmt(structure.module_count||0)} icon={BookOpen}/>
        <Metric label="Lessons" value={fmt(lessonCount)} icon={CirclePlay}/>
        <Metric label="Average lesson completion" value={`${averageCompletion}%`} icon={CheckCircle2}/>
      </section>

      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="section-kicker">Curriculum performance</p><h2 className="mt-1 text-xl font-semibold text-slate-100">Module and lesson progression</h2><p className="mt-2 text-xs text-slate-500">Lesson completion is based on explicit saved progress records, not video views.</p></div><span className="text-xs tabular-nums text-slate-500">{fmt(completedLessonRows)} completion records across published lessons</span></div>
        <div className="space-y-4">
          {modules.map((module,index)=>{
            const lessonItems=module.lessons||[];
            const activeLessons=lessonItems.filter(lesson=>lesson.status==="published");
            const completed=activeLessons.reduce((sum,lesson)=>sum+(metricMap.get(lesson.id)?.completed_learners||0),0);
            const denominator=activeLessons.length*totalEligible;
            const modulePct=pct(completed,denominator);
            return <article key={module.id} className="overflow-hidden rounded-xl border border-white/[.09] bg-[#0e1319]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.07] px-5 py-4">
                <div><p className="text-[10px] uppercase tracking-[.14em] text-slate-600">Module {index+1}</p><h3 className="mt-1 text-base font-semibold text-slate-100">{module.title||"Untitled module"}</h3></div>
                <span className="text-xs tabular-nums text-slate-500">{activeLessons.length} published lessons · {modulePct}% average progress</span>
              </div>
              {activeLessons.length?<div className="divide-y divide-white/[.06]">
                {activeLessons.map((lesson,lessonIndex)=>{
                  const metric=metricMap.get(lesson.id);
                  const eligible=metric?.eligible_learners??totalEligible;
                  const started=metric?.started_learners??0;
                  const completedCount=metric?.completed_learners??0;
                  const completion=pct(completedCount,eligible);
                  return <Link key={lesson.id} href={`/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lesson.id)}`} className="grid gap-3 px-5 py-4 transition-colors hover:bg-white/[.025] sm:grid-cols-[minmax(0,1fr)_repeat(3,minmax(5rem,.45fr))] sm:items-center">
                    <div className="min-w-0"><p className="text-[10px] text-slate-600">Lesson {lessonIndex+1}</p><p className="mt-1 truncate text-sm font-medium text-slate-200">{lesson.title||"Untitled lesson"}</p><div className="mt-2 h-1.5 max-w-xs overflow-hidden rounded-full bg-white/[.06]"><div className="h-full rounded-full bg-[var(--gold2)]" style={{width:`${completion}%`}}/></div></div>
                    <SmallMetric label="Started" value={fmt(started)}/>
                    <SmallMetric label="Completed" value={fmt(completedCount)}/>
                    <div className="flex items-center justify-between sm:justify-end sm:gap-3"><div className="text-right"><p className="text-[10px] text-slate-600">Completion</p><p className="mt-1 text-sm font-semibold tabular-nums text-slate-100">{completion}%</p></div><ArrowUpRight size={15} className="text-slate-600"/></div>
                  </Link>;
                })}
              </div>:<p className="px-5 py-6 text-xs text-slate-600">No published lessons in this module.</p>}
            </article>;
          })}
        </div>
      </section>
      <p className="mt-6 border-l border-white/[.12] px-4 py-2 text-xs leading-6 text-slate-500">{performance?.lesson_progress_definition||"Lesson counts are sourced from saved learner progress. A start is a progress record; completion is an explicitly completed progress record."} The denominator is learners with an active or completed enrolment in this course.</p>
    </>}
  </Shell>;
}

function Metric({label,value,icon:Icon}:{label:string;value:string;icon:typeof BookOpen}) {
  return <article className="flex min-h-24 items-center justify-between rounded-xl border border-white/[.08] bg-[#0e1319] p-5"><div><p className="text-[10px] font-semibold uppercase tracking-[.13em] text-slate-500">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums text-slate-100">{value}</p></div><Icon size={19} className="text-[var(--gold2)]"/></article>;
}
function SmallMetric({label,value}:{label:string;value:string}) {
  return <div><p className="text-[10px] text-slate-600">{label}</p><p className="mt-1 text-sm font-semibold tabular-nums text-slate-200">{value}</p></div>;
}
