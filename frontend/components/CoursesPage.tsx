"use client";

import { useEffect, useMemo, useState } from "react";
import Header from "./Header";
import MarketingFooter from "./MarketingFooter";
import { ArrowRight, BookOpen, Clock3, Search, SlidersHorizontal } from "lucide-react";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "https://learnora-backend.vercel.app").replace(/\/$/, "");
type CatalogueCourse = { id:string; title:string; slug?:string; short_description?:string; level?:string; thumbnail_url?:string; estimated_hours?:number; topics?:string[]; required?:boolean };
type Track = { id:string; title:string; slug:string };
type Programme = { id:string; title:string; slug:string; short_description?:string; description?:string; intended_audience?:string; level?:string; estimated_hours?:number; skills?:string[]; tools?:string[]; tracks:Track[]; courses:CatalogueCourse[]; matched_courses?:CatalogueCourse[]; course_count:number };

export default function CoursesPage() {
  const [items,setItems] = useState<Programme[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [query,setQuery] = useState("");
  const [level,setLevel] = useState("all");
  const [track,setTrack] = useState("all");

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch(API_BASE + "/api/public/programmes", { cache: "no-store" });
      const body = await response.json().catch(()=>({}));
      if (!response.ok) throw new Error(typeof body.detail === "string" ? body.detail : "The published programme catalogue is unavailable.");
      setItems(body.programmes || []);
    } catch(e:any) { setError(e?.message || "The published programme catalogue is unavailable."); }
    finally { setLoading(false); }
  }
  useEffect(()=>{ void load(); },[]);
  const levels = useMemo(()=>["all",...Array.from(new Set(items.map(p=>String(p.level||"").trim()).filter(Boolean)))],[items]);
  const tracks = useMemo(()=>["all",...Array.from(new Set(items.flatMap(p=>p.tracks||[]).map(t=>t.title).filter(Boolean))).sort((a,b)=>a.localeCompare(b))],[items]);
  const filtered = useMemo(()=>items.filter(p=>{
    const searchable = [p.title,p.short_description,p.description,p.intended_audience,p.level,p.skills,p.tools,...(p.courses||[]).flatMap(c=>[c.title,c.short_description,c.level,c.topics])].flat().filter(Boolean).join(" ").toLowerCase();
    return searchable.includes(query.trim().toLowerCase()) && (level==="all"||String(p.level||"")===level) && (track==="all"||(p.tracks||[]).some(t=>t.title===track));
  }),[items,query,level,track]);

  return <main className="learnora-home min-h-screen antialiased"><Header/>
    <section className="learnora-hero relative overflow-hidden border-b border-white/[.08]"><div aria-hidden="true" className="learnora-hero-grid absolute inset-0"/><div className="relative mx-auto max-w-[82rem] px-5 pb-14 pt-20 sm:px-8 sm:pb-20 sm:pt-24 lg:px-10 lg:py-24">
      <p className="learnora-kicker">Published learning</p><h1 className="learnora-display mt-5 max-w-4xl text-5xl leading-[1.02] tracking-[-.05em] sm:text-6xl lg:text-7xl">Build skills with a clear direction.</h1><p className="mt-6 max-w-2xl text-base leading-8 text-slate-300 sm:text-lg">Explore curated Programmes, see the Courses included in each learning journey, and enrol in individual Courses that fit your goals.</p>
      <div className="mt-8 flex flex-wrap items-center gap-3 text-xs text-slate-500"><span className="inline-flex items-center gap-2"><BookOpen size={15} className="text-[#f2d477]"/>Programme-led catalogue</span><span className="h-1 w-1 rounded-full bg-slate-700"/><span>Courses remain independently accessible and certifiable</span></div>
    </div></section>
    <section className="learnora-section"><div className="mx-auto max-w-[82rem] px-5 sm:px-8 lg:px-10">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center"><label className="flex min-h-12 flex-1 items-center gap-3 border border-white/10 bg-[#10151b] px-4 focus-within:border-[#d7ad35]/60"><Search size={17} className="shrink-0 text-slate-500"/><input aria-label="Search programmes and courses" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search programmes, courses, skills or topics" className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-slate-600"/></label>
      <label className="flex min-h-12 items-center gap-3 border border-white/10 bg-[#10151b] px-4"><SlidersHorizontal size={16} className="text-slate-500"/><span className="text-xs text-slate-500">Level</span><select aria-label="Filter by level" value={level} onChange={e=>setLevel(e.target.value)} className="max-w-40 bg-transparent py-3 text-sm text-slate-200 outline-none">{levels.map(x=><option key={x} value={x} className="bg-[#10151b]">{x==="all"?"All levels":x}</option>)}</select></label>
      <label className="flex min-h-12 items-center gap-3 border border-white/10 bg-[#10151b] px-4"><span className="text-xs text-slate-500">Track</span><select aria-label="Filter by track" value={track} onChange={e=>setTrack(e.target.value)} className="max-w-52 bg-transparent py-3 text-sm text-slate-200 outline-none">{tracks.map(x=><option key={x} value={x} className="bg-[#10151b]">{x==="all"?"All tracks":x}</option>)}</select></label>
      <span aria-live="polite" className="min-w-24 text-xs tabular-nums text-slate-500">{loading?"Loading…":filtered.length+" "+(filtered.length===1?"programme":"programmes")}</span></div>
      {(query||level!=="all"||track!=="all")&&!loading&&<button type="button" onClick={()=>{setQuery("");setLevel("all");setTrack("all");}} className="mt-4 text-xs font-semibold text-[#f2d477] hover:text-white">Clear filters</button>}
      <div className="mt-8" aria-live="polite">{loading?<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0,1,2].map(i=><div key={i} className="animate-pulse border border-white/[.08] bg-[#10151b] p-6"><div className="h-3 w-24 bg-white/[.07]"/><div className="mt-5 h-6 w-3/4 bg-white/[.07]"/><div className="mt-4 h-12 bg-white/[.04]"/></div>)}</div>
      :error?<div className="border border-white/10 bg-[#10151b] p-8"><h2 className="text-lg font-semibold text-white">Catalogue unavailable</h2><p className="mt-3 text-sm leading-6 text-slate-400">{error}</p><button type="button" onClick={()=>void load()} className="mt-5 border border-white/15 px-4 py-2.5 text-sm font-semibold hover:border-[#d7ad35]/50">Try again</button></div>
      :filtered.length?<div className="grid gap-px border border-white/10 bg-white/10 md:grid-cols-2 xl:grid-cols-3">{filtered.map((p,i)=><a key={p.id} href={"/programmes/"+encodeURIComponent(p.id)} className="group min-w-0 bg-[#0b0f14] transition-colors hover:bg-[#10151b]">
        <div className="relative h-48 overflow-hidden bg-[#151c24]">{p.courses?.[0]?.thumbnail_url?<img src={p.courses[0].thumbnail_url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"/>:<div className="flex h-full items-end justify-between p-5"><span className="font-mono text-5xl text-white/10">{String(i+1).padStart(2,"0")}</span><span className="text-[10px] uppercase tracking-[.16em] text-[#f2d477]">Learnora Programme</span></div>}<span className="absolute left-4 top-4 border border-white/15 bg-[#080a0d] px-3 py-1.5 text-[10px] uppercase tracking-[.12em] text-slate-200">{p.level||"All levels"}</span></div>
        <div className="p-5 sm:p-6"><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#f2d477]">{(p.tracks||[]).map(t=>t.title).join(" · ")||"Learning Programme"}</p><h2 className="learnora-display mt-3 text-2xl leading-snug text-white">{p.title}</h2><p className="mt-3 min-h-12 text-sm leading-6 text-slate-400">{p.short_description||p.description||"Explore this curated learning journey."}</p><div className="mt-5 border-t border-white/[.08] pt-4"><p className="text-[10px] font-bold uppercase tracking-[.12em] text-slate-500">Includes {p.course_count} {p.course_count===1?"Course":"Courses"}</p><p className="mt-2 text-sm leading-6 text-slate-300">{(query.trim()&&p.matched_courses?.length?p.matched_courses:(p.courses||[])).slice(0,3).map(c=>c.title).join(" · ")}{p.course_count>3?" · and more":""}</p></div><div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[.08] pt-4 text-xs text-slate-500"><span className="inline-flex items-center gap-2"><Clock3 size={14}/>{p.estimated_hours?p.estimated_hours+" hours":"Self-paced"}</span><span className="inline-flex items-center gap-2 font-semibold text-[#f2d477]">View Programme <ArrowRight size={14}/></span></div></div>
      </a>)}</div>:<div className="border border-white/10 bg-[#10151b] p-8"><BookOpen className="text-[#f2d477]" size={22}/><h2 className="mt-4 text-lg font-semibold text-white">{query||level!=="all"||track!=="all"?"No programmes match those filters":"No published Programmes yet"}</h2><p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">{query||level!=="all"||track!=="all"?"Try a broader search, another level or a different Track.":"Learnora has not returned published Programmes from the backend. Draft content is intentionally not shown as available learning."}</p></div>}</div>
    </div></section><MarketingFooter/></main>;
}
