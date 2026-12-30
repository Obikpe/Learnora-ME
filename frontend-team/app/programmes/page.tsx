"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { Archive, ArrowDown, ArrowUp, BookOpen, Plus, Save, Trash2 } from "lucide-react";
import Shell from "../../components/Shell";
import { request, teamMe } from "../../lib/api";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";

type Course={id:string;title:string;slug?:string;status:string;ownership:string;organisation_id?:string|null};
type Programme={id:string;title:string;slug:string;short_description?:string|null;description?:string|null;level?:string|null;status:string;course_count:number};

export default function ProgrammesWorkspace(){
  const [me,setMe]=useState<any>(null);
  const [programmes,setProgrammes]=useState<Programme[]>([]);
  const [courses,setCourses]=useState<Course[]>([]);
  const [selectedId,setSelectedId]=useState("");
  const [detail,setDetail]=useState<any>(null);
  const [title,setTitle]=useState("");
  const [slug,setSlug]=useState("");
  const [shortDescription,setShortDescription]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [courseId,setCourseId]=useState("");

  const load=useCallback(async()=>{
    try{
      const [p,c]=await Promise.all([request<any>("/tracks/programmes"),request<any>("/content/courses")]);
      setProgrammes(p.programmes||[]);
      setCourses((c.courses||[]).filter((x:Course)=>x.organisation_id==null&&(x.ownership==="learnora"||x.ownership==="creator")));
    }catch(e:any){setError(e.message||"Programmes could not be loaded.");}
    finally{setLoading(false);}
  },[]);
  const loadProgramme=useCallback(async(id:string)=>{
    if(!id)return;
    try{const result=await request<any>("/tracks/programmes/"+encodeURIComponent(id));setDetail(result.programme);}
    catch(e:any){setError(e.message||"Programme details could not be loaded.");}
  },[]);
  useEffect(()=>{teamMe().then(setMe).catch(e=>setError(e.message||"Your staff session could not be loaded."));void Promise.resolve().then(()=>load());},[load]);
  useEffect(()=>{if(selectedId)void Promise.resolve().then(()=>loadProgramme(selectedId));},[selectedId,loadProgramme]);

  const linkedIds=useMemo(()=>new Set((detail?.courses||[]).map((x:any)=>String(x.course_id))),[detail]);
  const availableCourses=courses.filter(c=>!linkedIds.has(String(c.id)));

  async function createProgramme(e:FormEvent){
    e.preventDefault();setSaving(true);setError("");setNotice("");
    try{const result=await request<any>("/tracks/programmes",{method:"POST",body:JSON.stringify({title,slug,short_description:shortDescription})});await load();setSelectedId(result.programme.id);setTitle("");setSlug("");setShortDescription("");setNotice("Draft Programme created.");}
    catch(e:any){setError(e.message||"Programme could not be created.");}finally{setSaving(false);}
  }
  async function saveProgramme(){
    if(!detail)return;setSaving(true);setError("");setNotice("");
    try{await request<any>("/tracks/programmes/"+encodeURIComponent(detail.id),{method:"PATCH",body:JSON.stringify({
      title:detail.title,slug:detail.slug,short_description:detail.short_description,description:detail.description,
      intended_audience:detail.intended_audience,level:detail.level,recommended_experience:detail.recommended_experience,
      learning_outcomes:detail.learning_outcomes||[],skills:detail.skills||[],tools:detail.tools||[],
      estimated_hours:detail.estimated_hours,weekly_effort:detail.weekly_effort,language:detail.language,delivery_details:detail.delivery_details
    })});await load();await loadProgramme(detail.id);setNotice("Programme details saved.");}
    catch(e:any){setError(e.message||"Programme could not be saved.");}finally{setSaving(false);}
  }
  async function setStatus(status:"published"|"draft"|"archived"){
    if(!detail)return;setSaving(true);setError("");setNotice("");
    try{await request<any>("/tracks/programmes/"+encodeURIComponent(detail.id),{method:"PATCH",body:JSON.stringify({status})});await load();await loadProgramme(detail.id);setNotice(status==="published"?"Programme published.":status==="archived"?"Programme archived.":"Programme returned to draft.");}
    catch(e:any){setError(e.message||"Programme status could not be changed.");}finally{setSaving(false);}
  }
  async function addCourse(e:FormEvent){
    e.preventDefault();if(!detail||!courseId)return;setSaving(true);setError("");setNotice("");
    try{await request<any>("/tracks/programmes/"+encodeURIComponent(detail.id)+"/courses",{method:"POST",body:JSON.stringify({course_id:courseId,required:true})});setCourseId("");await loadProgramme(detail.id);await load();setNotice("Course added to Programme.");}
    catch(e:any){setError(e.message||"Course could not be assigned.");}finally{setSaving(false);}
  }
  async function moveCourse(index:number,direction:-1|1){
    if(!detail)return;const items=[...(detail.courses||[])];const next=index+direction;if(next<0||next>=items.length)return;
    [items[index],items[next]]=[items[next],items[index]];
    setSaving(true);setError("");setNotice("");
    try{await request<any>("/tracks/programmes/"+encodeURIComponent(detail.id)+"/courses/reorder",{method:"PATCH",body:JSON.stringify(items.map((x:any,i:number)=>({id:x.id,order_index:i})))});await loadProgramme(detail.id);setNotice("Course order updated.");}
    catch(e:any){setError(e.message||"Course order could not be updated.");}finally{setSaving(false);}
  }
  async function removeCourse(course_id:string){
    if(!detail)return;setSaving(true);setError("");setNotice("");
    try{await request<any>("/tracks/programmes/"+encodeURIComponent(detail.id)+"/courses/"+encodeURIComponent(course_id),{method:"DELETE"});await loadProgramme(detail.id);setNotice("Course removed from Programme. Its Course and learner history were preserved.");}
    catch(e:any){setError(e.message||"Course could not be removed.");}finally{setSaving(false);}
  }
  useEffect(()=>{publishStaffAssistantContext("Global Programmes",JSON.stringify({
    selected_programme:detail?{title:detail.title,slug:detail.slug,status:detail.status,courses:(detail.courses||[]).map((x:any)=>({title:x.course?.title,status:x.course?.status}))}:null,
    programme_count:programmes.length,eligible_global_course_count:courses.length,
    note:"Programme is a curated learning journey. Individual enrolment and certification remain Course-scoped."
  }));},[detail,programmes.length,courses.length]);

  if(!me)return <div className="p-10 text-slate-400">Loading secure workspace…</div>;
  return <Shell roles={me.roles||[]} active="tracks">
    <header className="border-b border-white/[.1] pb-6"><p className="section-kicker">Content operations / Global catalogue</p><div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">Programmes</h1><p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">Create curated learning journeys and arrange their Courses. A Course belongs to exactly one global Programme; Course enrolment and certification remain independent.</p></div><Link href="/tracks" className="inline-flex min-h-10 items-center gap-2 border border-white/[.12] px-3 text-xs text-slate-300 hover:border-[var(--gold)]">Manage Tracks</Link></div></header>
    {error&&<div role="alert" className="notice error mt-5">{error}</div>}{notice&&<div role="status" className="notice success mt-5">{notice}</div>}
    <section className="mt-7 grid gap-6 xl:grid-cols-[minmax(260px,.65fr)_minmax(0,1.35fr)]">
      <div className="space-y-5">
        <form onSubmit={createProgramme} className="border border-white/[.08] bg-[#0e1319] p-5"><p className="section-kicker">New Programme</p><h2 className="mt-2 text-lg font-semibold">Create a draft</h2>
          <label className="mt-5 block text-xs text-slate-500">Title<input required minLength={2} maxLength={180} value={title} onChange={e=>{setTitle(e.target.value);if(!slug||slug===slugify(title))setSlug(slugify(e.target.value));}} className="field mt-2 w-full" placeholder="e.g. Data Science Foundations"/></label>
          <label className="mt-4 block text-xs text-slate-500">URL slug<input required minLength={2} maxLength={200} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={e=>setSlug(e.target.value)} className="field mt-2 w-full" placeholder="data-science-foundations"/></label>
          <label className="mt-4 block text-xs text-slate-500">Short description<textarea maxLength={700} value={shortDescription} onChange={e=>setShortDescription(e.target.value)} className="field mt-2 min-h-20 w-full" placeholder="What will this learning journey help learners achieve?"/></label>
          <button disabled={saving||!title.trim()||!slug.trim()} className="action mt-5 inline-flex items-center gap-2"><Plus size={15}/>Create draft</button>
        </form>
        <div className="border border-white/[.08] bg-[#0e1319] p-5"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">All Programmes</h2><span className="text-xs text-slate-600">{programmes.length}</span></div>
          {loading?<p className="py-8 text-sm text-slate-500">Loading Programmes…</p>:<div className="mt-3 divide-y divide-white/[.06]">{programmes.map(p=><button type="button" key={p.id} onClick={()=>{setDetail(null);setSelectedId(p.id);}} className={"w-full py-3 text-left "+(selectedId===p.id?"text-[var(--gold2)]":"text-slate-300 hover:text-white")}><span className="flex items-center justify-between gap-3"><span className="font-medium">{p.title}</span><span className="text-[9px] uppercase tracking-[.14em] text-slate-600">{p.status}</span></span><span className="mt-1 block text-xs text-slate-600">{p.course_count} Courses · {p.slug}</span></button>)}{!programmes.length&&<p className="py-8 text-sm text-slate-500">No global Programmes yet.</p>}</div>}
        </div>
      </div>
      <div className="min-w-0 border border-white/[.08] bg-[#0e1319] p-5 sm:p-7">
        {!detail?<div className="py-16 text-center"><BookOpen size={26} className="mx-auto text-slate-600"/><h2 className="mt-4 font-semibold">Select a Programme to manage</h2><p className="mt-2 text-sm text-slate-500">Create a draft or choose an existing Programme.</p></div>:<>
          <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="section-kicker">Programme editor</p><h2 className="mt-2 text-2xl font-semibold">{detail.title}</h2><p className="mt-1 text-xs text-slate-600">{detail.slug} · {(detail.courses||[]).length} Courses</p></div><span className="border border-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[.14em] text-slate-400">{detail.status}</span></div>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <label className="text-xs text-slate-500">Title<input value={detail.title||""} onChange={e=>setDetail((v:any)=>({...v,title:e.target.value}))} className="field mt-2 w-full"/></label>
            <label className="text-xs text-slate-500">Slug<input value={detail.slug||""} onChange={e=>setDetail((v:any)=>({...v,slug:e.target.value}))} className="field mt-2 w-full"/></label>
            <label className="text-xs text-slate-500 md:col-span-2">Short description<textarea value={detail.short_description||""} onChange={e=>setDetail((v:any)=>({...v,short_description:e.target.value}))} className="field mt-2 min-h-20 w-full"/></label>
            <label className="text-xs text-slate-500 md:col-span-2">Full description<textarea value={detail.description||""} onChange={e=>setDetail((v:any)=>({...v,description:e.target.value}))} className="field mt-2 min-h-28 w-full"/></label>
            <label className="text-xs text-slate-500">Intended audience<textarea value={detail.intended_audience||""} onChange={e=>setDetail((v:any)=>({...v,intended_audience:e.target.value}))} className="field mt-2 min-h-20 w-full"/></label>
            <label className="text-xs text-slate-500">Recommended experience<textarea value={detail.recommended_experience||""} onChange={e=>setDetail((v:any)=>({...v,recommended_experience:e.target.value}))} className="field mt-2 min-h-20 w-full"/></label>
            <label className="text-xs text-slate-500">Level<select value={detail.level||""} onChange={e=>setDetail((v:any)=>({...v,level:e.target.value||null}))} className="field mt-2 w-full"><option value="">Not specified</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option><option value="mixed">Mixed</option></select></label>
            <label className="text-xs text-slate-500">Estimated hours<input type="number" min="0" step="0.5" value={detail.estimated_hours??""} onChange={e=>setDetail((v:any)=>({...v,estimated_hours:e.target.value===""?null:Number(e.target.value)}))} className="field mt-2 w-full"/></label>
            <label className="text-xs text-slate-500">Weekly effort<input value={detail.weekly_effort||""} onChange={e=>setDetail((v:any)=>({...v,weekly_effort:e.target.value}))} className="field mt-2 w-full"/></label>
            <label className="text-xs text-slate-500">Language<input value={detail.language||""} onChange={e=>setDetail((v:any)=>({...v,language:e.target.value}))} className="field mt-2 w-full"/></label>
            <label className="text-xs text-slate-500 md:col-span-2">Learning outcomes (one per line)<textarea value={(detail.learning_outcomes||[]).join("\n")} onChange={e=>setDetail((v:any)=>({...v,learning_outcomes:e.target.value.split("\n").map((x:string)=>x.trim()).filter(Boolean)}))} className="field mt-2 min-h-24 w-full"/></label>
            <label className="text-xs text-slate-500">Skills (one per line)<textarea value={(detail.skills||[]).join("\n")} onChange={e=>setDetail((v:any)=>({...v,skills:e.target.value.split("\n").map((x:string)=>x.trim()).filter(Boolean)}))} className="field mt-2 min-h-20 w-full"/></label>
            <label className="text-xs text-slate-500">Tools (one per line)<textarea value={(detail.tools||[]).join("\n")} onChange={e=>setDetail((v:any)=>({...v,tools:e.target.value.split("\n").map((x:string)=>x.trim()).filter(Boolean)}))} className="field mt-2 min-h-20 w-full"/></label>
          </div>
          <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={saving} onClick={()=>void saveProgramme()} className="action inline-flex items-center gap-2"><Save size={14}/>Save details</button>{detail.status==="published"?<button type="button" disabled={saving} onClick={()=>void setStatus("draft")} className="mini">Unpublish</button>:detail.status==="archived"?<button type="button" disabled={saving} onClick={()=>void setStatus("draft")} className="mini">Restore draft</button>:<button type="button" disabled={saving||!(detail.courses||[]).length} onClick={()=>void setStatus("published")} className="mini">Publish Programme</button>}{detail.status!=="archived"&&<button type="button" disabled={saving} onClick={()=>void setStatus("archived")} className="mini inline-flex items-center gap-2"><Archive size={14}/>Archive</button>}</div>
          <div className="mt-9 border-t border-white/[.08] pt-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="section-kicker">Curriculum composition</p><h3 className="mt-2 text-lg font-semibold">Ordered Courses</h3></div><span className="text-xs text-slate-600">{(detail.courses||[]).length} linked</span></div>
            <div className="mt-4 divide-y divide-white/[.06]">{(detail.courses||[]).map((item:any,index:number)=><div key={item.id} className="flex flex-wrap items-center gap-3 py-3"><span className="grid size-8 shrink-0 place-items-center border border-white/[.1] text-xs tabular-nums text-slate-500">{index+1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-200">{item.course?.title||"Missing Course"}</p><p className="mt-1 text-[10px] uppercase tracking-[.12em] text-slate-600">{item.course?.status||"unknown"} · {item.course?.ownership||"unknown"}</p>{item.course_summary&&<p className="mt-1 text-xs leading-5 text-slate-500">{item.course_summary}</p>}</div><button type="button" disabled={saving||index===0} onClick={()=>void moveCourse(index,-1)} className="mini-icon disabled:opacity-30" aria-label="Move Course up"><ArrowUp size={14}/></button><button type="button" disabled={saving||index===(detail.courses||[]).length-1} onClick={()=>void moveCourse(index,1)} className="mini-icon disabled:opacity-30" aria-label="Move Course down"><ArrowDown size={14}/></button><button type="button" disabled={saving} onClick={()=>void removeCourse(item.course_id)} className="mini-icon text-red-300" aria-label="Remove Course"><Trash2 size={14}/></button></div>)}{!detail.courses?.length&&<p className="py-7 text-sm text-slate-500">No Courses linked to this Programme.</p>}</div>
            <form onSubmit={addCourse} className="mt-5 flex flex-col gap-2 sm:flex-row"><select required value={courseId} onChange={e=>setCourseId(e.target.value)} className="field min-h-11 flex-1"><option value="">Choose a global Course</option>{availableCourses.map(c=><option key={c.id} value={c.id}>{c.title} · {c.status}</option>)}</select><button type="submit" disabled={saving||!courseId||detail.status==="archived"} className="mini inline-flex min-h-11 items-center justify-center gap-2"><Plus size={14}/>Add Course</button></form>
            <p className="mt-3 text-[11px] leading-5 text-slate-600">A Course belongs to one Programme only. Moving it here replaces its prior Programme association. Removing a Course from this Programme does not delete it or change learner enrolments, progress or certificates. A published Course must belong to a published Programme.</p>
          </div>
        </>}
      </div>
    </section>
  </Shell>;
}

function slugify(value:string){return value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");}
