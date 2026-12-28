"use client";
import {useCallback,useEffect,useState,type FormEvent} from "react";
import {useRouter} from "next/navigation";
import {ArrowUpRight,CheckCircle2,Code2,FlaskConical,Send} from "lucide-react";
import {request} from "../../../lib/api/client";
import { useDashboardSession } from "../../../components/dashboard/DashboardSessionGuard";
import Shell from "../../../components/dashboard/Shell";
import EmptyState from "../../../components/feedback/EmptyState";
import MarkdownMessage from "../../../components/common/MarkdownMessage";

function parseCsvRow(line:string):string[]{
 const values:string[]=[];let value="";let quoted=false;
 for(let i=0;i<line.length;i++){const char=line[i];if(char==='"'){if(quoted&&line[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(char===','&&!quoted){values.push(value.trim());value="";}else value+=char;}
 values.push(value.trim());return values;
}
function formatChallengeInstructions(value:string):string{
 const lines=value.replace(/\r\n?/g,"\n").split("\n");const output:string[]=[];
 for(let i=0;i<lines.length;i++){
  const heading=lines[i].trim();
  if(/^DATA\s+[A-Z]\b/i.test(heading)&&i+1<lines.length){
   const headers=parseCsvRow(lines[i+1]);const rows:string[][]=[];let cursor=i+2;
   if(headers.length>1){
    while(cursor<lines.length&&lines[cursor].trim()){
     const row=parseCsvRow(lines[cursor]);if(row.length!==headers.length)break;rows.push(row);cursor++;
    }
    if(rows.length){
     output.push("## "+heading,"","| "+headers.join(" | ")+" |","| "+headers.map(()=>"---").join(" | ")+" |");
     for(const row of rows)output.push("| "+row.map(cell=>cell.replace(/\|/g,"\\\|")).join(" | ")+" |");
     i=cursor-1;continue;
    }
   }
  }
  output.push(lines[i]);
 }
 return output.join("\n");
}

export default function PracticeLabPage(){
 const router=useRouter();
 const { user: sessionUser } = useDashboardSession();
 const [projects,setProjects]=useState<any[]>([]),[selected,setSelected]=useState<any>(null),[mine,setMine]=useState<any[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[assignedLearner,setAssignedLearner]=useState(false);
 const [summary,setSummary]=useState(""),[repo,setRepo]=useState(""),[live,setLive]=useState(""),[link,setLink]=useState("");
 const load=useCallback(async()=>{setLoading(true);setError("");try{const [p,m]=await Promise.all([request<any>("/evidence/projects"),request<any>("/evidence/projects/me")]);setProjects(p.projects||[]);setMine(m.submissions||[]);}catch(e:any){setError(e.message||"Practice Lab could not be loaded.");}finally{setLoading(false);}},[]);
 useEffect(()=>{if(!sessionUser)return;const memberships=sessionUser.organisation_memberships||[];setAssignedLearner(Boolean(sessionUser.account_type==="cohort"||sessionUser.role==="witstart"||sessionUser.cohort_id||sessionUser.organisation_id||sessionUser.organisation_role==="learner"||sessionUser.organisation_role==="member"||memberships.some((membership:any)=>["learner","member"].includes(membership.role)&&membership.status==="active")));void load();},[load,sessionUser]);
 async function submit(e:FormEvent){e.preventDefault();if(!selected)return;setBusy(true);setError("");setNotice("");try{await request("/evidence/projects/"+encodeURIComponent(selected.id)+"/submissions",{method:"POST",body:JSON.stringify({title:selected.title,description:summary,repository_url:repo||null,live_url:live||null,submission_url:link||null})});setSummary("");setRepo("");setLive("");setLink("");setSelected(null);setNotice("Your project has been submitted for review.");await load();}catch(e:any){setError(e.message||"Submission could not be saved.");}finally{setBusy(false);}}
 const submitted=new Set(mine.filter(x=>["submitted","reviewed","approved"].includes(x.status)).map(x=>String(x.project_id)));
 return <Shell active="practice" restricted={assignedLearner}><header className="border-b border-white/[.08] pb-6"><h1 className="mt-3 font-display text-4xl sm:text-5xl">Practice Lab</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Practical challenges connected to your enrolled courses.</p></header>
 {error&&<div role="alert" className="mt-5 rounded-xl border border-red-400/20 bg-red-400/[.04] p-4 text-sm text-red-200">{error}</div>}{notice&&<div role="status" className="mt-5 rounded-xl border border-emerald-400/20 bg-emerald-400/[.04] p-4 text-sm text-emerald-200">{notice}</div>}
 {loading?<p className="mt-8 text-sm text-slate-500">Loading practical challenges…</p>:<div className="mt-7 grid gap-6 xl:grid-cols-[1fr_.9fr]"><section><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Available challenges</h2></div><div className="mt-4 space-y-3">{projects.map(p=><article key={p.id} className="rounded-xl border border-white/[.08] bg-[#0e1319] p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[.16em] text-slate-500">{p.course?.title||"Open practice challenge"}</p><h3 className="mt-2 font-semibold">{p.title}</h3></div>{submitted.has(String(p.id))?<span className="text-[10px] text-emerald-200">Submitted</span>:<FlaskConical className="gold" size={18}/>}</div><p className="mt-3 text-sm leading-6 text-slate-400">{p.description||p.instructions}</p><div className="mt-3 flex flex-wrap gap-2">{(p.skill_records||[]).map((s:any)=><span key={s.id} className="rounded-full border border-white/[.1] px-2.5 py-1 text-[10px] text-slate-400">{s.name}</span>)}</div><button type="button" disabled={submitted.has(String(p.id))} onClick={()=>router.push("/dashboard/practice/"+encodeURIComponent(p.id))} className="mini mt-4 inline-flex items-center gap-2 disabled:opacity-40">{submitted.has(String(p.id))?"Submission already active":"Open challenge"} <ArrowUpRight size={13}/></button></article>)}{!projects.length&&<EmptyState title="No practice challenges available" message="There are no practice challenges available right now."/>}</div></section>
 {projects.length > 0 && <section className="rounded-xl border border-white/[.08] bg-[#0e1319] p-5 sm:p-6"><div className="flex items-center gap-2"><Code2 className="gold" size={19}/><h2 className="font-semibold">{selected?selected.title:"Your submission workspace"}</h2></div>{selected?<><div className="mt-3 text-sm leading-7 text-slate-300"><MarkdownMessage content={formatChallengeInstructions(selected.instructions||"")}/></div><form onSubmit={submit} className="mt-5 space-y-3"><label className="block text-xs text-slate-500">What did you build? Explain your approach and result<textarea required minLength={20} maxLength={10000} value={summary} onChange={e=>setSummary(e.target.value)} className="field mt-2 min-h-32 w-full" placeholder="Describe your solution, decisions and what you learned."/></label><label className="block text-xs text-slate-500">Repository URL<input type="url" value={repo} onChange={e=>setRepo(e.target.value)} className="field mt-2 w-full" placeholder="https://github.com/…"/></label><label className="block text-xs text-slate-500">Live demo URL<input type="url" value={live} onChange={e=>setLive(e.target.value)} className="field mt-2 w-full" placeholder="https://…"/></label><label className="block text-xs text-slate-500">Other submission link (optional)<input type="url" value={link} onChange={e=>setLink(e.target.value)} className="field mt-2 w-full" placeholder="https://…"/></label><div className="flex flex-wrap gap-2"><button disabled={busy||summary.trim().length<20} className="action inline-flex items-center gap-2"><Send size={14}/>{busy?"Submitting…":"Submit for review"}</button><button type="button" onClick={()=>setSelected(null)} className="mini">Cancel</button></div></form></>:<div className="py-12 text-center"><CheckCircle2 className="mx-auto text-slate-600" size={28}/><p className="mt-4 text-sm font-medium">Choose a challenge to begin</p><p className="mt-2 text-xs leading-6 text-slate-500">Your submitted work and staff feedback will be saved to your project record.</p></div>}</section>}</div>}
 {mine.length > 0 && <section className="mt-8 rounded-xl border border-white/[.08] bg-[#0e1319] p-5"><h2 className="font-semibold">Your recent submissions</h2><div className="mt-4 divide-y divide-white/[.07]">{mine.slice(0,8).map(row=><article key={row.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0"><div><p className="text-sm font-medium">{row.project?.title||row.title||"Project"}</p><p className="mt-1 text-xs text-slate-500">{row.status} · {row.submitted_at?new Date(row.submitted_at).toLocaleDateString():"—"}</p>{row.feedback&&<p className="mt-2 text-xs leading-5 text-slate-400">{row.feedback}</p>}</div>{row.score!=null&&<span className="text-sm font-semibold gold">{row.score}%</span>}</article>)}{!mine.length&&<p className="py-5 text-xs text-slate-600">No submissions yet.</p>}</div></section>}
 </Shell>;
}
