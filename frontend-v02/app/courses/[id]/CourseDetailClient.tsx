"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, BookOpen, Clock3, LockKeyhole, Check, ChevronDown } from "lucide-react";
import { course, structure } from "../../../lib/api/learning";
import { request } from "../../../lib/api/client";
import { organisationContext } from "../../../lib/api";
import PublicNav from "../../../components/public/PublicNav";
import PublicFooter from "../../../components/public/PublicFooter";
import Shell from "../../../components/dashboard/Shell";
import EmptyState from "../../../components/feedback/EmptyState";
import Skeleton from "../../../components/feedback/Skeleton";
import CourseWorkspace from "../../../components/course/CourseWorkspace";
import { lessonContentToHtml } from "../../../lib/rich-content";

async function verifyCoursePageSession() {
  let lastError: any;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await request<any>("/auth/me");
    } catch (error: any) {
      lastError = error;
      if ([401, 403, 409].includes(Number(error?.status)) || attempt === 2) break;
      await new Promise(resolve => window.setTimeout(resolve, attempt === 0 ? 350 : 900));
    }
  }
  throw lastError;
}

export default function CourseDetailClient({params,searchParams,initialCourse,initialStructure,initialPreview,initialUser,initialAuthResolved,initialEnrolled}:{params:{id:string};searchParams:{enrol?:string};initialCourse?:any;initialStructure?:any;initialPreview?:any;initialUser?:any;initialAuthResolved?:boolean;initialEnrolled?:boolean|null}) {
  const enrolIntent=searchParams?.enrol==="1";
  const [c,setC]=useState<any>(initialCourse),[s,setS]=useState<any>(initialStructure),[structureLoading,setStructureLoading]=useState(!initialStructure||Boolean(initialCourse?.settings?.programme_capstone)),[freeMode,setFreeMode]=useState(false),[user,setUser]=useState<any>(initialUser||null),[authResolved,setAuthResolved]=useState(Boolean(initialAuthResolved)),[authUnavailable,setAuthUnavailable]=useState(false),[hasOrganisationContext,setHasOrganisationContext]=useState(false),[error,setError]=useState(""),[enrolError,setEnrolError]=useState(""),[enrolling,setEnrolling]=useState(false),[enrolled,setEnrolled]=useState(Boolean(initialEnrolled));
  const autoEnrolStarted=useRef(false);
  const [showPreview,setShowPreview]=useState(false),[structureError,setStructureError]=useState(String(initialStructure?.capstone_access?.message||""));
  const [showWorkspace,setShowWorkspace]=useState(Boolean(initialEnrolled&&!initialCourse?.settings?.programme_capstone)),[programmeCapstoneUnlocked,setProgrammeCapstoneUnlocked]=useState(!initialCourse?.settings?.programme_capstone),[enrolmentResolved,setEnrolmentResolved]=useState(typeof initialEnrolled==="boolean");
  const explicitlyFree=Boolean(c?.settings?.is_free===true||c?.settings?.access_type==="free"||c?.settings?.price===0);
  const freeLaunchCourse=Boolean(freeMode&&c?.ownership==="learnora"&&!c?.organisation_id);
  const isFree=freeLaunchCourse||explicitlyFree;
  const assignedLearner=Boolean(user?.account_type==="cohort"||user?.cohort_id||user?.organisation_id||user?.organisation_role||(user?.account_type==="learner"&&user?.role!=="normal")||(user?.organisation_memberships||[]).some((membership:any)=>["learner","member"].includes(membership.role)&&membership.status==="active"));
  const individualLearner=user?.role==="normal"&&user?.account_type==="learner"&&!hasOrganisationContext&&!assignedLearner;
  const isProgrammeCapstone=Boolean(c?.settings?.programme_capstone);const canEnrol=Boolean(user)&&!assignedLearner&&!isProgrammeCapstone&&((freeLaunchCourse&&individualLearner)||(explicitlyFree&&user.role === "normal"));
  useEffect(()=>{let active=true;autoEnrolStarted.current=false;setC(initialCourse||null);setS(initialStructure||null);setStructureLoading(!initialStructure||Boolean(initialCourse?.settings?.programme_capstone));setUser(initialUser||null);setAuthResolved(Boolean(initialAuthResolved));setAuthUnavailable(false);setShowPreview(false);setError("");setStructureError(String(initialStructure?.capstone_access?.message||""));setEnrolError("");setEnrolled(Boolean(initialEnrolled));setShowWorkspace(Boolean(initialEnrolled&&!initialCourse?.settings?.programme_capstone));setProgrammeCapstoneUnlocked(!initialCourse?.settings?.programme_capstone);setEnrolmentResolved(typeof initialEnrolled==="boolean");setHasOrganisationContext(Boolean(organisationContext()));if(initialAuthResolved){setUser(initialUser||null);setAuthResolved(true);if(initialUser?.account_type==="cohort")window.location.replace("/dashboard/cohort");}else{verifyCoursePageSession().then(me=>{if(!active)return;if(me.account_type==="cohort"){setUser(me);window.location.replace("/dashboard/cohort");return;}setUser(me)}).catch((cause:any)=>{if(active){setUser(null);setAuthUnavailable(Number(cause?.status) !== 401);}}).finally(()=>{if(active)setAuthResolved(true)});}if(!initialCourse)course(params.id).then(result=>{if(active)setC(result.course||result)}).catch(x=>{if(active)setError(x.message||"Course could not be loaded.")});request<any>("/access/mode").then(mode=>{if(active)setFreeMode(Boolean(mode.free_access_mode))}).catch(()=>{});if(!initialStructure||initialCourse?.settings?.programme_capstone)structure(params.id).then(result=>{if(active){setS(result);setProgrammeCapstoneUnlocked(result?.capstone_access?.allowed!==false);setStructureError(result?.capstone_access?.allowed===false?String(result.capstone_access.message||"This Programme Capstone is locked until its prerequisites are complete."):"")}}).catch(x=>{if(active)setStructureError(x.message||"The course outline is temporarily unavailable.")}).finally(()=>{if(active)setStructureLoading(false)});return()=>{active=false}},[params.id,initialStructure,initialCourse,initialUser,initialAuthResolved,initialEnrolled]);
  
  const enrol=useCallback(async()=>{setEnrolError("");if(!user){window.location.assign("/login?next="+encodeURIComponent("/courses/"+encodeURIComponent(params.id)+"?enrol=1"));return;}setEnrolling(true);try{await request<any>("/courses/"+encodeURIComponent(params.id)+"/enrol",{method:"POST"});setEnrolled(true);setShowWorkspace(true)}catch(e:any){setEnrolError(e.message||"Enrolment is not available for this course.")}finally{setEnrolling(false)}},[user,params.id]);
  useEffect(()=>{if(!authResolved||user||!enrolIntent||typeof window==="undefined")return;if(authUnavailable){setEnrolError("We couldn’t verify your session just now. Please try again when the connection recovers.");return;}const next="/courses/"+encodeURIComponent(params.id)+"?enrol=1";window.location.replace("/login?next="+encodeURIComponent(next));},[authResolved,user,params.id,enrolIntent,authUnavailable]);
  useEffect(()=>{if(!authResolved||!user||!c)return;let active=true;const applyEnrolment=(existing:boolean)=>{if(!active)return;if(assignedLearner&&!existing){window.location.replace(user?.account_type==="cohort"?"/dashboard/cohort":"/dashboard");return;}setEnrolled(existing);setEnrolmentResolved(true);if(existing){setShowWorkspace(!isProgrammeCapstone||programmeCapstoneUnlocked);return;}if(canEnrol&&enrolIntent&&!autoEnrolStarted.current){autoEnrolStarted.current=true;void enrol();}};if(typeof initialEnrolled==="boolean"){applyEnrolment(initialEnrolled);return()=>{active=false}}request<any>("/progress/me").then(result=>{if(!active)return;const existing=(result.courses||[]).some((row:any)=>String(row.course?.id||row.enrolment?.course_id)===String(params.id));applyEnrolment(existing)}).catch((cause:any)=>{if(!active)return;if(cause?.status===401){const next=window.location.pathname+window.location.search;window.location.replace("/login?next="+encodeURIComponent(next));return;}setEnrolError("We couldn’t verify your course access because the connection is unavailable. Your current page has been kept open; try again when you’re back online.");setEnrolmentResolved(true)});return()=>{active=false}},[authResolved,user,c,params.id,assignedLearner,canEnrol,enrolIntent,enrol,initialEnrolled,isProgrammeCapstone,programmeCapstoneUnlocked]);
  useEffect(()=>{if(isProgrammeCapstone&&programmeCapstoneUnlocked&&enrolled&&user)setShowWorkspace(true)},[isProgrammeCapstone,programmeCapstoneUnlocked,enrolled,user]);
  async function retryStructure(){setStructureLoading(true);setStructureError("");try{const result=await structure(params.id);setS(result);setProgrammeCapstoneUnlocked(result?.capstone_access?.allowed!==false);setStructureError(result?.capstone_access?.allowed===false?String(result.capstone_access.message||"This Programme Capstone is locked until its prerequisites are complete."):"")}catch(e:any){setStructureError(e.message||"The course outline is temporarily unavailable.")}finally{setStructureLoading(false)}}
  const signedIn=Boolean(user);
  if(enrolIntent&&!authResolved)return <main className="min-h-screen bg-[var(--bg)] px-5 pt-28"><div className="mx-auto max-w-[82rem]"><Skeleton variant="course" label="Checking sign-in"/></div></main>;
  if(enrolIntent&&authResolved&&!user&&!authUnavailable)return <main className="min-h-screen bg-[var(--bg)] px-5 pt-28"><div className="mx-auto max-w-[82rem]"><Skeleton variant="course" label="Redirecting to sign-in"/></div></main>;
  if(showWorkspace&&user)return <CourseWorkspace key={params.id} params={{courseId:params.id}} courseTitle={c?.title} initialUser={user}/>;
  const pageContent=error?<main className={`mx-auto max-w-5xl px-5 pb-24 ${signedIn?"pt-12":"pt-36"}`}><EmptyState title="Course unavailable" message={error}/><a href="/programmes" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold gold">Back to programmes <ArrowRight size={15}/></a></main>:!c?<main className="mx-auto max-w-[82rem] px-5 pb-24 pt-12 lg:px-8"><Skeleton variant="course" label="Loading course details"/></main>:null;
  if(!c&&!error)return <main className="min-h-screen bg-[var(--bg)] px-5 pt-28"><div className="mx-auto max-w-[82rem]"><Skeleton variant="course" label="Loading course details"/></div></main>;
  if(pageContent)return signedIn?<Shell active="discover">{pageContent}</Shell>:<><PublicNav/>{pageContent}<PublicFooter/></>;
  const modules=s?.modules||s?.structure?.modules||[];
  const lessonCount=modules.reduce((n:number,m:any)=>n+Number(m.lesson_count ?? (m.lessons||[]).length),0);
  const outcomes=Array.isArray(c?.settings?.learning_outcomes)?c.settings.learning_outcomes:[];
  const requirements=Array.isArray(c?.settings?.requirements)?c.settings.requirements:[];
  const coverCandidate=typeof c?.thumbnail_url==="string"?c.thumbnail_url.trim():"";
  const courseCover=coverCandidate.startsWith("https://images.unsplash.com/")||coverCandidate.startsWith("https://gihfupzvdpyrmynqgukz.supabase.co/")?coverCandidate:"";
  const pageBody=<main id="main-content" className={`course-detail-page mx-auto max-w-[82rem] px-5 pb-24 ${signedIn?"pt-8":"pt-32"} lg:px-8`}>
      <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-2 text-xs text-slate-600"><a href="/" className="hover:text-slate-300">Home</a><span>/</span><a href="/programmes" className="hover:text-slate-300">Programmes</a><span>/</span><span className="max-w-[18rem] truncate text-slate-400">{c.title}</span></nav>
      <section className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_23rem] xl:gap-16">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3"><span className="section-kicker">{c.level||"Learnora course"}</span><span className="h-px w-8 bg-white/20"/><span className="text-xs text-slate-500">{c.ownership==="organisation"?"Organisation course":c.ownership==="creator"?"Creator course":"Learnora course"}</span></div>
          <h1 className="course-detail-title mt-5 max-w-4xl font-display text-[clamp(1.875rem,7vw,2.5rem)] leading-[1.08] tracking-[-.04em] sm:text-5xl lg:text-7xl">{c.title}</h1>
          {initialStructure?.programme?.id && <p className="mt-4 text-sm text-slate-500">Part of <a href={"/programmes/" + encodeURIComponent(initialStructure.programme.id)} className="font-semibold text-[#f2d477] hover:underline">{initialStructure.programme.title}</a></p>}
          <div className="course-mobile-action xl:hidden" role="group" aria-label="Course access action">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0"><p className="text-xs font-semibold text-[var(--text-heading)]">{isFree ? "Free to start" : "Access by arrangement"}</p><p className="mt-1 text-xs text-[var(--text-muted)]">{c.level || "Learnora course"}{c.estimated_hours ? " · " + c.estimated_hours + " hours" : " · Self-paced"}</p></div>
              {isProgrammeCapstone ? <span role="status" className="max-w-[17rem] text-xs leading-5 text-[var(--text-muted)]">{programmeCapstoneUnlocked ? (enrolled ? "Your Programme Capstone is unlocked." : "Enrol in the Programme to add this final project to My Learning.") : (structureError || "Complete the required Programme Courses to unlock this final project.")}</span> : canEnrol && !enrolled ? <button type="button" onClick={enrol} disabled={enrolling} aria-label={"Enrol in " + c.title} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">{enrolling ? "Enrolling…" : "Enrol for free"}<ArrowRight size={15}/></button>
                : canEnrol && enrolled ? <a href={"/courses/" + encodeURIComponent(params.id)} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">Continue learning<ArrowRight size={15}/></a>
                : isFree && !user ? <a href={"/login?next=" + encodeURIComponent("/courses/" + params.id + "?enrol=1")} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">Sign in to enrol<ArrowRight size={15}/></a>
                : freeLaunchCourse && !individualLearner && user?.role === "normal" ? <span role="status" className="text-xs text-[var(--text-muted)]">Your organisation must revoke access and delete this managed account before this email can be used for an individual account.</span>
                : isFree ? <a href="/dashboard" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold">Go to My Learning<ArrowRight size={15}/></a>
                : <a href="/get-started" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold">Request access<ArrowRight size={15}/></a>}
            </div>
            {enrolError && <p role="alert" className="mt-2 text-xs text-[var(--error)]">{enrolError}</p>}
          </div>
          {courseCover && <div className="course-detail-cover mt-5 overflow-hidden border border-white/[.1]"><Image src={courseCover} alt={c.title + " course cover"} width={1400} height={600} sizes="(max-width: 768px) 100vw, 70vw" priority className="h-full w-full object-cover"/></div>}
          <p className="mt-4 max-w-3xl text-base leading-7 text-slate-300 sm:mt-7 sm:text-lg sm:leading-8">{c.description||c.short_description||"Explore the curriculum and course objectives."}</p>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 border-y border-white/[.1] py-5 text-sm text-slate-400">
            <span className="inline-flex items-center gap-2"><Clock3 size={16} className="text-[var(--gold-light)]"/>{c.estimated_hours?c.estimated_hours+" estimated hours":"Self-paced"}</span>
            <span className="inline-flex items-center gap-2"><BookOpen size={16} className="text-[var(--gold-light)]"/>{structureLoading?"…":modules.length} modules</span>
            <span className="inline-flex items-center gap-2"><Check size={16} className="text-[var(--gold-light)]"/>{structureLoading?"…":lessonCount} lessons listed</span>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            <div className="border-l border-[var(--gold)]/60 pl-4"><p className="text-sm font-semibold">Learn with structure</p><p className="mt-2 text-sm leading-6 text-slate-500">Follow the published curriculum in sequence, with clear lesson context.</p></div>
            <div className="border-l border-[var(--gold)]/60 pl-4"><p className="text-sm font-semibold">Build a record of progress</p><p className="mt-2 text-sm leading-6 text-slate-500">Your activity can help you see what you have completed and what comes next.</p></div>
          </div>
        </div>

        <aside className="hidden h-fit border border-white/[.12] bg-[#11171e] xl:sticky xl:top-28 xl:block">
          <div className="border-b border-white/[.1] px-6 py-5"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-slate-500">Course access</p><h2 className="mt-2 font-display text-3xl">{isFree?"Your next step starts here":"Access by arrangement"}</h2></div>
          <div className="p-6">
            <p className="text-sm leading-7 text-slate-400">{isFree?(freeMode&&c.ownership==="learnora"?"This course is available for individual enrolment. Enrol to start learning and keep your progress with your account.":"This published course is marked as free. Enrol to start learning and keep your progress with your account."):"This course is not open for self-enrolment. Request access and the Learnora team will explain the available options."}</p>
            <div className="my-5 border-y border-white/[.09] py-4"><div className="flex items-center justify-between py-1.5 text-sm"><span className="text-slate-500">Modules</span><span className="tabular-nums">{structureLoading?"…":modules.length}</span></div><div className="flex items-center justify-between py-1.5 text-sm"><span className="text-slate-500">Lessons</span><span className="tabular-nums">{structureLoading?"…":lessonCount}</span></div><div className="flex items-center justify-between py-1.5 text-sm"><span className="text-slate-500">Pace</span><span>{c.estimated_hours?c.estimated_hours+" hours":"Flexible"}</span></div></div>
            {isProgrammeCapstone?<div role="status" className="rounded-lg border border-white/[.12] bg-white/[.03] p-4 text-sm leading-6 text-slate-300">{programmeCapstoneUnlocked?(enrolled?"Your Programme Capstone is unlocked.":"Enrol in the Programme to add this final project to My Learning."):(structureError||"Complete the required Programme Courses to unlock this final project.")}</div>:canEnrol&&!enrolled?<button onClick={enrol} disabled={enrolling} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50">{enrolling?"Enrolling…":"Enrol for free"}<ArrowRight size={16}/></button>:canEnrol&&enrolled?<a href={"/courses/"+encodeURIComponent(params.id)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">Continue learning <ArrowRight size={15}/></a>:isFree&&!user?<a href={"/login?next="+encodeURIComponent("/courses/"+params.id+"?enrol=1")} className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">Enrol for free <ArrowRight size={15}/></a>:freeLaunchCourse&&!individualLearner&&user?.role==="normal"?<div role="status" className="rounded-lg border border-white/[.12] bg-white/[.03] p-4 text-sm leading-6 text-slate-300">This account is linked to an organisation. The organisation must revoke access and delete the managed account before this email can be used for an individual Learnora account.</div>:isFree?<a href="/dashboard" className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-white/[.16] px-5 text-sm font-semibold">Go to My Learning <ArrowRight size={15}/></a>:<a href="/get-started" className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-white/[.16] px-5 text-sm font-semibold transition-colors hover:border-white/30 hover:bg-white/[.03]">Ask about access <ArrowRight size={15}/></a>}
            {enrolError&&<div role="alert" className="mt-4 rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3 text-xs leading-5 text-amber-100/80">{enrolError} <button type="button" onClick={()=>window.location.reload()} className="ml-2 font-semibold gold">Retry</button></div>}
          </div>
        </aside>
      </section>

      {(outcomes.length > 0 || requirements.length > 0) && <section className="mt-14 grid gap-8 border-y border-white/[.1] py-10 md:grid-cols-2">
        {outcomes.length > 0 && <div><h2 className="mt-3 font-display text-2xl">What you will learn</h2><ul className="mt-5 space-y-3">{outcomes.map((value:string,index:number)=><li key={index} className="flex gap-3 text-sm leading-6 text-slate-300"><Check size={16} className="mt-1 shrink-0 text-[var(--gold-light)]"/><span>{value}</span></li>)}</ul></div>}
        {requirements.length > 0 && <div><h2 className="mt-3 font-display text-2xl">What you will need</h2><ul className="mt-5 space-y-3">{requirements.map((value:string,index:number)=><li key={index} className="flex gap-3 text-sm leading-6 text-slate-300"><BookOpen size={16} className="mt-1 shrink-0 text-[var(--gold-light)]"/><span>{value}</span></li>)}</ul></div>}
      </section>}

      {initialPreview && <section className="mt-16 border border-white/[.12] bg-[#11171e] p-6 sm:p-8" aria-labelledby="course-preview-heading">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div><h2 id="course-preview-heading" className="mt-3 font-display text-3xl">Preview this course</h2><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Read a published preview lesson before deciding whether to enrol.</p></div>
          <span className="border border-[var(--gold)]/40 px-3 py-1.5 text-xs font-bold uppercase tracking-[.14em] text-[var(--gold-light)]">Free preview</span>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/[.1] pt-5">
          <div><h3 className="text-lg font-semibold">{initialPreview.title}</h3><p className="mt-1 text-xs text-slate-500">{initialPreview.duration_minutes ? initialPreview.duration_minutes + " minutes" : "Preview lesson"} · {initialPreview.lesson_type || "Lesson"}</p>{initialPreview.description && <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">{initialPreview.description}</p>}</div>
          <button type="button" aria-expanded={showPreview} aria-controls="course-preview-content" onClick={()=>setShowPreview(value=>!value)} className="inline-flex min-h-11 items-center gap-2 border border-white/[.18] px-4 text-sm font-semibold hover:border-[var(--gold)]">{showPreview ? "Hide lesson" : "Read preview lesson"} <ChevronDown size={15} className={showPreview ? "rotate-180 transition-transform" : "transition-transform"}/></button>
        </div>
        {showPreview && <article id="course-preview-content" className="rich-content mt-6 border-t border-white/[.1] pt-6" dangerouslySetInnerHTML={{__html:lessonContentToHtml(initialPreview.content)}}/>}
      </section>}

      <section className="mt-20 grid gap-10 lg:grid-cols-[.72fr_1.28fr] lg:gap-16">
        <div><h2 className="mt-4 max-w-md font-display text-4xl leading-tight sm:text-5xl">What you will work through.</h2></div>
        <div className="min-w-0">
          {structureLoading ? <div className="space-y-4 border-y border-white/[.1] py-8"><div className="h-4 w-2/3 animate-pulse bg-white/[.06]"/><div className="h-4 w-full animate-pulse bg-white/[.04]"/><div className="h-4 w-5/6 animate-pulse bg-white/[.04]"/></div> : structureError ? <div className="border-y border-white/[.1] py-8"><EmptyState title={structureError.toLowerCase().includes("programme courses")||structureError.toLowerCase().includes("programme capstone")?"Programme Capstone locked":"Course outline unavailable"} message={structureError}/><button type="button" onClick={retryStructure} className="mt-4 min-h-11 border border-white/15 px-4 text-sm font-semibold hover:border-[var(--gold)]">Try again</button></div> : modules.length? <div className="divide-y divide-white/[.1] border-y border-white/[.1]">{modules.map((m:any)=><details key={m.id} className="group">
            <summary className="flex min-h-20 cursor-pointer list-none items-center justify-between gap-4 py-5 [&::-webkit-details-marker]:hidden"><div className="flex min-w-0 items-start gap-4"><div className="min-w-0"><h3 className="font-semibold text-slate-100">{m.title}</h3><p className="mt-2 text-xs text-slate-600">{Number(m.lesson_count ?? (m.lessons||[]).length)} lessons</p></div></div><ChevronDown size={17} className="shrink-0 text-slate-500 transition-transform group-open:rotate-180"/></summary>
            <div className="pb-5 pl-8 sm:pl-10">{m.description&&<p className="mb-4 max-w-3xl text-sm leading-6 text-slate-400">{m.description}</p>}<div className="divide-y divide-white/[.06]">{(m.lessons||[]).map((l:any)=><div key={l.id} className="flex items-start justify-between gap-4 py-3"><div><p className="text-sm text-slate-300">{l.title}</p>{l.description&&<p className="mt-1 text-xs leading-5 text-slate-500">{l.description}</p>}</div><span className="shrink-0 pt-0.5 text-xs text-slate-600">{l.duration_minutes?l.duration_minutes+" min":l.lesson_type||""}</span></div>)}</div></div>
          </details>)}</div>:<EmptyState title="Curriculum not published" message="This course has no published modules or lessons available yet."/>}
        </div>
      </section>

      
    </main>;
  return signedIn?<Shell active="discover">{pageBody}</Shell>:<><PublicNav/>{pageBody}<PublicFooter/></>;
}
