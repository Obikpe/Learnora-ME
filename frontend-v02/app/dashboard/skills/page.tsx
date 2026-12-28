"use client";
import {useEffect,useState} from "react";
import {Award,BarChart3,ShieldCheck,Sparkles} from "lucide-react";
import {request} from "../../../lib/api/client";
import Shell from "../../../components/dashboard/Shell";
import EmptyState from "../../../components/feedback/EmptyState";

export default function SkillsPage(){
 const [data,setData]=useState<any>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 useEffect(()=>{request<any>("/evidence/me").then(setData).catch(e=>setError(e.message||"Skills could not be loaded.")).finally(()=>setLoading(false));},[]);
 const skills=data?.skills||[];
 const badges=data?.badges||[];
 const earnedSkills=skills.filter((skill:any)=>skill.status&&skill.status!=="not_started");
 const verified=(data?.evidence||[]).filter((x:any)=>x.verification_state==="verified").length;
 return <Shell active="skills"><header className="border-b border-white/[.08] pb-6"><h1 className="mt-3 font-display text-4xl sm:text-5xl">Your skills</h1></header>
 {error&&<div role="alert" className="mt-5 text-sm text-red-200">{error}</div>}{loading?<p className="mt-8 text-sm text-slate-500">Calculating verified skill evidence…</p>:<><div className="mt-7 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-white/[.08] bg-[#0e1319] p-4"><Sparkles className="gold" size={18}/><p className="mt-3 text-2xl font-semibold tabular-nums">{earnedSkills.length}</p><p className="text-xs text-slate-500">Skills demonstrated</p></div><div className="rounded-xl border border-white/[.08] bg-[#0e1319] p-4"><ShieldCheck className="text-emerald-300" size={18}/><p className="mt-3 text-2xl font-semibold tabular-nums">{verified}</p><p className="text-xs text-slate-500">Verified evidence records</p></div><div className="rounded-xl border border-white/[.08] bg-[#0e1319] p-4"><Award className="gold" size={18}/><p className="mt-3 text-2xl font-semibold tabular-nums">{badges.length}</p><p className="text-xs text-slate-500">Course and learning badges</p></div></div>
 {badges.length>0&&<section className="mt-7"><h2 className="font-semibold">Earned badges</h2><div className="mt-4 grid gap-3 md:grid-cols-2">{badges.map((badge:any)=><article key={badge.id} className="flex items-start gap-3 rounded-xl border border-[#d7ad35]/20 bg-[#d7ad35]/[.05] p-4"><Award className="gold mt-0.5" size={20}/><div><h3 className="text-sm font-semibold">{badge.name||"Learning achievement"}</h3><p className="mt-1 text-xs leading-5 text-slate-400">{badge.description||"Achievement awarded by Learnora."}</p></div></article>)}</div></section>}
 <section className="mt-7"><div className="flex items-center gap-2"><BarChart3 className="gold" size={19}/><h2 className="font-semibold">Demonstrated skills</h2></div><div className="mt-4 grid gap-3 md:grid-cols-2">{skills.map((skill:any)=><article key={skill.skill_id||skill.id} className="rounded-xl border border-white/[.08] bg-[#0e1319] p-5"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">{skill.skill_name||skill.name}</h3><p className="mt-1 text-xs text-slate-500">{skill.category||"Skill"}</p></div><span className="rounded-full border border-white/[.1] px-2.5 py-1 text-[10px] capitalize text-slate-400">{String(skill.status||"").replace("_"," ")}</span></div><div className="mt-5 h-2 overflow-hidden rounded-full bg-white/[.08]"><div className="h-full rounded-full bg-[#d7ad35]" style={{width:Math.max(0,Math.min(100,Number(skill.proficiency)||0))+"%"}}/></div><div className="mt-2 flex justify-between text-[10px] text-slate-500"><span>{skill.verified_evidence_count||0} verified items</span><span>{Number(skill.proficiency)||0}%</span></div></article>)}</div>{!skills.length&&<EmptyState title="No demonstrated skills yet" message="Skills will appear here when you meet the required score in a course final examination."/>}</section>
 </>}
 </Shell>;
}
