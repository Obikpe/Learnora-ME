"use client";

import { useEffect, useState } from "react";
import Header from "./Header";
import MarketingFooter from "./MarketingFooter";
import { ArrowRight, BookOpen, Clock3 } from "lucide-react";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "https://learnora-backend.vercel.app").replace(/\/$/, "");

export default function ProgrammeDetailPage({ programmeId }: { programmeId:string }) {
  const [programme,setProgramme] = useState<any>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  useEffect(()=>{
    let active=true;
    fetch(API_BASE+"/api/public/programmes/"+encodeURIComponent(programmeId),{cache:"no-store"})
      .then(async response=>{const body=await response.json().catch(()=>({}));if(!response.ok)throw new Error(typeof body.detail==="string"?body.detail:"Programme details could not be loaded.");return body;})
      .then(body=>{if(active)setProgramme(body.programme||null);})
      .catch(e=>{if(active)setError(e?.message||"Programme could not be loaded.");})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[programmeId]);

  return <main className="learnora-home min-h-screen antialiased"><Header/>
    <section className="learnora-hero relative overflow-hidden border-b border-white/[.08]"><div aria-hidden="true" className="learnora-hero-grid absolute inset-0"/><div className="relative mx-auto max-w-[82rem] px-5 pb-14 pt-20 sm:px-8 sm:pb-20 sm:pt-24 lg:px-10 lg:py-24">
      <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-2 text-xs text-slate-600"><a href="/" className="hover:text-slate-300">Home</a><span>/</span><a href="/courses" className="hover:text-slate-300">Programmes</a><span>/</span><span className="text-slate-400">Details</span></nav>
      {loading?<p className="py-16 text-sm text-slate-500">Loading Programme…</p>:error?<div className="max-w-2xl border border-white/10 bg-[#10151b] p-7"><h1 className="learnora-display text-3xl text-white">Programme unavailable</h1><p className="mt-3 text-sm leading-6 text-slate-400">{error}</p><a href="/courses" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#f2d477]">Back to Programmes <ArrowRight size={14}/></a></div>:programme&&<div className="max-w-5xl">
        <p className="learnora-kicker">{(programme.tracks||[]).map((t:any)=>t.title).join(" · ")||"Learnora Programme"}</p>
        <h1 className="learnora-display mt-6 text-5xl leading-[1.02] tracking-[-.05em] text-white sm:text-6xl lg:text-7xl">{programme.title}</h1>
        <p className="mt-7 max-w-3xl text-lg leading-8 text-slate-300">{programme.description||programme.short_description}</p>
        <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 border-y border-white/[.1] py-5 text-sm text-slate-400"><span className="inline-flex items-center gap-2"><BookOpen size={16} className="text-[#f2d477]"/>{programme.course_count} Courses</span><span className="inline-flex items-center gap-2"><Clock3 size={16} className="text-[#f2d477]"/>{programme.estimated_hours?programme.estimated_hours+" estimated hours":"Self-paced"}</span><span>{programme.level||"Flexible level"}</span></div>
      </div>}
    </div></section>
    {programme&&<section className="learnora-section"><div className="mx-auto grid max-w-[82rem] gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:px-10">
      <div className="space-y-10">
        {programme.intended_audience&&<section><h2 className="learnora-display text-3xl text-white">Who this Programme is for</h2><p className="mt-4 max-w-3xl text-sm leading-7 text-slate-400">{programme.intended_audience}</p></section>}
        {Array.isArray(programme.learning_outcomes)&&programme.learning_outcomes.length>0&&<section><h2 className="learnora-display text-3xl text-white">What you will learn</h2><ul className="mt-4 grid gap-3 sm:grid-cols-2">{programme.learning_outcomes.map((x:string,i:number)=><li key={i} className="border border-white/10 bg-[#10151b] p-4 text-sm leading-6 text-slate-300">{x}</li>)}</ul></section>}
        <section><h2 className="learnora-display text-3xl text-white">Courses in this Programme</h2><div className="mt-5 divide-y divide-white/[.1] border-y border-white/[.1]">{(programme.courses||[]).map((course:any,i:number)=><a key={course.id} href={"/courses/"+encodeURIComponent(course.id)} className="group flex items-start gap-4 py-5"><span className="font-mono text-xs text-[#d7ad35]">0{i+1}</span><span className="min-w-0 flex-1"><span className="block font-semibold text-slate-100 group-hover:text-[#f2d477]">{course.title}</span>{course.short_description&&<span className="mt-2 block text-sm leading-6 text-slate-400">{course.short_description}</span>}{Array.isArray(course.learning_outcomes)&&course.learning_outcomes.length>0&&<span className="mt-2 block text-xs leading-5 text-slate-500">Outcomes: {course.learning_outcomes.slice(0,3).join(" · ")}</span>}<span className="mt-2 block text-xs text-slate-600">{course.level||"Flexible level"}{course.estimated_hours?" · "+course.estimated_hours+" hours":""}</span></span><ArrowRight size={16} className="mt-1 text-[#f2d477]"/></a>)}</div></section>
      </div>
      <aside className="h-fit border border-white/[.12] bg-[#11171e] p-6"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-slate-500">Programme overview</p><dl className="mt-5 space-y-4 text-sm">{programme.recommended_experience&&<div><dt className="text-xs text-slate-500">Recommended experience</dt><dd className="mt-1 text-slate-200">{programme.recommended_experience}</dd></div>}{programme.weekly_effort&&<div><dt className="text-xs text-slate-500">Weekly effort</dt><dd className="mt-1 text-slate-200">{programme.weekly_effort}</dd></div>}{programme.language&&<div><dt className="text-xs text-slate-500">Language</dt><dd className="mt-1 text-slate-200">{programme.language}</dd></div>}{Array.isArray(programme.skills)&&programme.skills.length>0&&<div><dt className="text-xs text-slate-500">Skills</dt><dd className="mt-1 text-slate-200">{programme.skills.join(", ")}</dd></div>}{Array.isArray(programme.tools)&&programme.tools.length>0&&<div><dt className="text-xs text-slate-500">Tools</dt><dd className="mt-1 text-slate-200">{programme.tools.join(", ")}</dd></div>}</dl><p className="mt-6 border-t border-white/[.08] pt-4 text-xs leading-6 text-slate-500">A Programme organises related Courses. Enrolment and course completion remain managed at the individual Course level.</p></aside>
    </div></section>}
    <MarketingFooter/></main>;
}
