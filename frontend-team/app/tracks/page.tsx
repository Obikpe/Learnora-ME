"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { Archive, ArrowDown, ArrowUp, BookOpen, Plus, Route, Save, Trash2 } from "lucide-react";
import Shell from "../../components/Shell";
import { request, teamMe } from "../../lib/api";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";

type Programme = { id:string; title:string; slug:string; status:string; short_description?:string|null };
type Track = { id:string; title:string; slug:string; description?:string|null; status:string; programme_count:number };

export default function TracksWorkspace() {
  const [me,setMe]=useState<any>(null);
  const [tracks,setTracks]=useState<Track[]>([]);
  const [programmes,setProgrammes]=useState<Programme[]>([]);
  const [selectedId,setSelectedId]=useState("");
  const [detail,setDetail]=useState<any>(null);
  const [title,setTitle]=useState("");
  const [slug,setSlug]=useState("");
  const [description,setDescription]=useState("");
  const [programmeId,setProgrammeId]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const load=useCallback(async()=>{
    try{
      const [trackResult,programmeResult]=await Promise.all([request<any>("/tracks"),request<any>("/tracks/programmes")]);
      setTracks(trackResult.tracks||[]);
      setProgrammes(programmeResult.programmes||[]);
    }catch(e:any){setError(e.message||"Catalogue Tracks could not be loaded.");}
    finally{setLoading(false);}
  },[]);

  const loadTrack=useCallback(async(id:string)=>{
    if(!id)return;
    try{const result=await request<any>("/tracks/"+encodeURIComponent(id));setDetail(result.track);}
    catch(e:any){setError(e.message||"Track details could not be loaded.");}
  },[]);

  useEffect(()=>{teamMe().then(setMe).catch(e=>setError(e.message||"Your staff session could not be loaded."));void Promise.resolve().then(()=>load());},[load]);
  useEffect(()=>{if(selectedId)void Promise.resolve().then(()=>loadTrack(selectedId));},[selectedId,loadTrack]);

  const linkedIds=useMemo(()=>new Set((detail?.programmes||[]).map((x:any)=>String(x.programme_id))),[detail]);
  const available=programmes.filter(p=>!linkedIds.has(String(p.id))&&p.status!=="archived");

  async function createTrack(e:FormEvent){
    e.preventDefault();setError("");setNotice("");setSaving(true);
    try{const result=await request<any>("/tracks",{method:"POST",body:JSON.stringify({title,slug,description})});await load();setSelectedId(result.track.id);setTitle("");setSlug("");setDescription("");setNotice("Draft Track created.");}
    catch(e:any){setError(e.message||"Track could not be created.");}finally{setSaving(false);}
  }
  async function saveTrack(){
    if(!detail)return;setError("");setNotice("");setSaving(true);
    try{await request<any>("/tracks/"+encodeURIComponent(detail.id),{method:"PATCH",body:JSON.stringify({title:detail.title,slug:detail.slug,description:detail.description})});await load();await loadTrack(detail.id);setNotice("Track details saved.");}
    catch(e:any){setError(e.message||"Track details could not be saved.");}finally{setSaving(false);}
  }
  async function setStatus(status:"published"|"draft"|"archived"){
    if(!detail)return;setError("");setNotice("");setSaving(true);
    try{await request<any>("/tracks/"+encodeURIComponent(detail.id),{method:"PATCH",body:JSON.stringify({status})});await load();await loadTrack(detail.id);setNotice(status==="published"?"Track published.":status==="archived"?"Track archived.":"Track returned to draft.");}
    catch(e:any){setError(e.message||"Track status could not be changed.");}finally{setSaving(false);}
  }
  async function addProgramme(e:FormEvent){
    e.preventDefault();if(!detail||!programmeId)return;setError("");setNotice("");setSaving(true);
    try{await request<any>("/tracks/"+encodeURIComponent(detail.id)+"/programmes",{method:"POST",body:JSON.stringify({programme_id:programmeId})});setProgrammeId("");await loadTrack(detail.id);await load();setNotice("Programme added to Track.");}
    catch(e:any){setError(e.message||"Programme could not be added.");}finally{setSaving(false);}
  }
  async function moveProgramme(index:number,direction:-1|1){
    if(!detail)return;const items=[...(detail.programmes||[])];const next=index+direction;if(next<0||next>=items.length)return;
    [items[index],items[next]]=[items[next],items[index]];
    setSaving(true);setError("");setNotice("");
    try{await request<any>("/tracks/"+encodeURIComponent(detail.id)+"/programmes/reorder",{method:"PATCH",body:JSON.stringify(items.map((x:any,i:number)=>({id:x.id,order_index:i})))});await loadTrack(detail.id);setNotice("Programme order updated.");}
    catch(e:any){setError(e.message||"Programme order could not be updated.");}finally{setSaving(false);}
  }
  async function removeProgramme(programme_id:string){
    if(!detail)return;setSaving(true);setError("");setNotice("");
    try{await request<any>("/tracks/"+encodeURIComponent(detail.id)+"/programmes/"+encodeURIComponent(programme_id),{method:"DELETE"});await loadTrack(detail.id);setNotice("Programme removed from Track. Its Courses and learner records were preserved.");}
    catch(e:any){setError(e.message||"Programme could not be removed.");}finally{setSaving(false);}
  }

  useEffect(()=>{publishStaffAssistantContext("Catalogue Tracks",JSON.stringify({
    selected_track:detail?{title:detail.title,slug:detail.slug,status:detail.status,programmes:(detail.programmes||[]).map((x:any)=>({title:x.programme?.title,status:x.programme?.status}))}:null,
    track_count:tracks.length,programme_count:programmes.length,
    note:"Global discovery grouping only. Track does not enrol learners, grant access, define completion or issue credentials."
  }));},[detail,tracks.length,programmes.length]);

  if(!me)return <div className="p-10 text-slate-400">Loading secure workspace…</div>;
  return <Shell roles={me.roles||[]} active="tracks">
    <header className="border-b border-white/[.1] pb-6"><p className="section-kicker">Content operations / Global catalogue</p><div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">Catalogue Tracks</h1><p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">Group related Programmes for discovery. A Track is not an enrolment, access entitlement, curriculum requirement or credential.</p></div><Link href="/programmes" className="inline-flex min-h-10 items-center gap-2 border border-white/[.12] px-3 text-xs text-slate-300 hover:border-[var(--gold)]"><BookOpen size={14}/>Manage Programmes</Link></div></header>
    {error&&<div role="alert" className="notice error mt-5">{error}</div>}{notice&&<div role="status" className="notice success mt-5">{notice}</div>}
    <section className="mt-7 grid gap-6 xl:grid-cols-[minmax(260px,.65fr)_minmax(0,1.35fr)]">
      <div className="space-y-5">
        <form onSubmit={createTrack} className="border border-white/[.08] bg-[#0e1319] p-5"><p className="section-kicker">New Track</p><h2 className="mt-2 text-lg font-semibold">Create a draft</h2>
          <label className="mt-5 block text-xs text-slate-500">Title<input required minLength={2} maxLength={160} value={title} onChange={e=>{setTitle(e.target.value);if(!slug||slug===slugify(title))setSlug(slugify(e.target.value));}} className="field mt-2 w-full" placeholder="e.g. Data Science"/></label>
          <label className="mt-4 block text-xs text-slate-500">URL slug<input required minLength={2} maxLength={180} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={e=>setSlug(e.target.value)} className="field mt-2 w-full" placeholder="data-science"/></label>
          <label className="mt-4 block text-xs text-slate-500">Description<textarea maxLength={5000} value={description} onChange={e=>setDescription(e.target.value)} className="field mt-2 min-h-24 w-full" placeholder="What area of learning does this Track group?"/></label>
          <button disabled={saving||!title.trim()||!slug.trim()} className="action mt-5 inline-flex items-center gap-2"><Plus size={15}/>Create draft</button>
        </form>
        <div className="border border-white/[.08] bg-[#0e1319] p-5"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">All Tracks</h2><span className="text-xs text-slate-600">{tracks.length}</span></div>
          {loading?<p className="py-8 text-sm text-slate-500">Loading Tracks…</p>:<div className="mt-3 divide-y divide-white/[.06]">{tracks.map(t=><button type="button" key={t.id} onClick={()=>{setDetail(null);setSelectedId(t.id);}} className={"w-full py-3 text-left "+(selectedId===t.id?"text-[var(--gold2)]":"text-slate-300 hover:text-white")}><span className="flex items-center justify-between gap-3"><span className="font-medium">{t.title}</span><span className="text-[9px] uppercase tracking-[.14em] text-slate-600">{t.status}</span></span><span className="mt-1 block text-xs text-slate-600">{t.programme_count} Programmes · {t.slug}</span></button>)}{!tracks.length&&<p className="py-8 text-sm text-slate-500">No global Tracks yet.</p>}</div>}
        </div>
      </div>
      <div className="min-w-0 border border-white/[.08] bg-[#0e1319] p-5 sm:p-7">
        {!detail?<div className="py-16 text-center"><Route size={26} className="mx-auto text-slate-600"/><h2 className="mt-4 font-semibold">Select a Track to manage</h2><p className="mt-2 text-sm text-slate-500">Create a draft or choose an existing Track.</p></div>:<>
          <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="section-kicker">Track editor</p><h2 className="mt-2 text-2xl font-semibold">{detail.title}</h2><p className="mt-1 text-xs text-slate-600">{detail.slug} · {detail.programme_count} Programmes</p></div><span className="border border-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[.14em] text-slate-400">{detail.status}</span></div>
          <div className="mt-6 grid gap-4 md:grid-cols-2"><label className="text-xs text-slate-500">Title<input value={detail.title||""} onChange={e=>setDetail((v:any)=>({...v,title:e.target.value}))} className="field mt-2 w-full"/></label><label className="text-xs text-slate-500">Slug<input value={detail.slug||""} onChange={e=>setDetail((v:any)=>({...v,slug:e.target.value}))} className="field mt-2 w-full"/></label><label className="text-xs text-slate-500 md:col-span-2">Description<textarea value={detail.description||""} onChange={e=>setDetail((v:any)=>({...v,description:e.target.value}))} className="field mt-2 min-h-24 w-full"/></label></div>
          <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={saving} onClick={()=>void saveTrack()} className="action inline-flex items-center gap-2"><Save size={14}/>Save details</button>{detail.status==="published"?<button type="button" disabled={saving} onClick={()=>void setStatus("draft")} className="mini">Unpublish</button>:detail.status==="archived"?<button type="button" disabled={saving} onClick={()=>void setStatus("draft")} className="mini">Restore draft</button>:<button type="button" disabled={saving||!detail.programmes?.some((x:any)=>x.programme?.status==="published")} onClick={()=>void setStatus("published")} className="mini">Publish Track</button>}{detail.status!=="archived"&&<button type="button" disabled={saving} onClick={()=>void setStatus("archived")} className="mini inline-flex items-center gap-2"><Archive size={14}/>Archive</button>}</div>
          <div className="mt-9 border-t border-white/[.08] pt-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="section-kicker">Discovery composition</p><h3 className="mt-2 text-lg font-semibold">Ordered Programmes</h3></div><span className="text-xs text-slate-600">{(detail.programmes||[]).length} linked</span></div>
            <div className="mt-4 divide-y divide-white/[.06]">{(detail.programmes||[]).map((item:any,index:number)=><div key={item.id} className="flex flex-wrap items-center gap-3 py-3"><span className="grid size-8 shrink-0 place-items-center border border-white/[.1] text-xs tabular-nums text-slate-500">{index+1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-200">{item.programme?.title||"Missing Programme"}</p><p className="mt-1 text-[10px] uppercase tracking-[.12em] text-slate-600">{item.programme?.status||"unknown"}</p></div><button type="button" disabled={saving||index===0} onClick={()=>void moveProgramme(index,-1)} className="mini-icon disabled:opacity-30" aria-label="Move Programme up"><ArrowUp size={14}/></button><button type="button" disabled={saving||index===(detail.programmes||[]).length-1} onClick={()=>void moveProgramme(index,1)} className="mini-icon disabled:opacity-30" aria-label="Move Programme down"><ArrowDown size={14}/></button><button type="button" disabled={saving} onClick={()=>void removeProgramme(item.programme_id)} className="mini-icon text-red-300" aria-label="Remove Programme"><Trash2 size={14}/></button></div>)}{!detail.programmes?.length&&<p className="py-7 text-sm text-slate-500">No Programmes linked to this Track.</p>}</div>
            <form onSubmit={addProgramme} className="mt-5 flex flex-col gap-2 sm:flex-row"><select required value={programmeId} onChange={e=>setProgrammeId(e.target.value)} className="field min-h-11 flex-1"><option value="">Choose a Programme</option>{available.map(p=><option key={p.id} value={p.id}>{p.title} · {p.status}</option>)}</select><button type="submit" disabled={saving||!programmeId} className="mini inline-flex min-h-11 items-center justify-center gap-2"><Plus size={14}/>Add Programme</button></form>
            <p className="mt-3 text-[11px] leading-5 text-slate-600">A Programme may appear under multiple Tracks. Removing this association does not delete the Programme, its Courses, learner enrolments or progress. Tracks never create enrolments or completion requirements.</p>
          </div>
        </>}
      </div>
    </section>
  </Shell>;
}

function slugify(value:string){return value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");}
