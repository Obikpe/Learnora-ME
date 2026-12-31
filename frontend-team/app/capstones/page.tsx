"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FileUp, RefreshCw, Save, ShieldCheck, ClipboardCheck, Plus, Trash2, ExternalLink } from "lucide-react";
import Shell from "../../components/Shell";
import { request, teamMe } from "../../lib/api";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";

type Course = { id: string; title: string; status?: string };
type Criterion = { criterion_key: string; title: string; description: string; weight: number; order_index: number; scoring_guide?: Record<string, unknown>; evidence_requirements?: unknown[] };
type Resource = { id: string; title: string; description?: string | null; resource_type: string; file_name: string; byte_size: number; download_url?: string | null };
type Version = { id: string; version: number; title: string; brief_markdown: string; project_type: string; passing_score: number; is_published: boolean; rubric: Criterion[]; resources: Resource[] };
type Submission = { id: string; status: string; submission_number: number; submitted_at: string; text_response?: string | null; repository_url?: string | null; live_url?: string | null; source_commit_sha?: string | null; capstone_title: string; capstone_brief?: string | null; submission_requirements?: Record<string, unknown>; passing_score?: number; project_type: string; version?: number; course?: { title: string }; rubric: Criterion[]; ai_assessment?: { score?: number | null; confidence?: number | null; criterion_results?: Array<{ criterion_key?: string; title?: string; score?: number; evidence?: string[] | string; feedback?: string }>; feedback?: string | null; limitations?: string[] | null; status?: string; created_at?: string }; attachments: Array<{ id: string; file_name: string; byte_size: number; scan_status: string; download_url?: string | null }> };

const panel = "rounded-2xl border border-white/[.09] bg-[#11171e] p-5";
const field = "w-full rounded-xl border border-white/[.12] bg-[#0b1016] px-3 py-2.5 text-sm text-slate-200 outline-none focus:border-[var(--gold)]";
const button = "inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--gold)] px-4 py-2.5 text-xs font-semibold text-[#17140e] disabled:opacity-50";
const secondary = "inline-flex items-center justify-center gap-2 rounded-xl border border-white/[.12] px-3 py-2 text-xs text-slate-300 hover:bg-white/[.04] disabled:opacity-50";

export default function CapstonesWorkspace() {
  const [me, setMe] = useState<any>(null);
  const [tab, setTab] = useState<"author" | "review">("author");
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState("");
  const [versions, setVersions] = useState<Version[]>([]);
  const [versionId, setVersionId] = useState("");
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [projectType, setProjectType] = useState("data_analytics");
  const [passingScore, setPassingScore] = useState("70");
  const [criteria, setCriteria] = useState<Criterion[]>([
    { criterion_key: "problem", title: "Problem understanding", description: "Defines the problem and intended outcome.", weight: 25, order_index: 0 },
    { criterion_key: "method", title: "Method and process", description: "Uses an appropriate and explainable method.", weight: 25, order_index: 1 },
    { criterion_key: "execution", title: "Execution and accuracy", description: "Produces accurate, complete work.", weight: 30, order_index: 2 },
    { criterion_key: "communication", title: "Communication", description: "Explains findings and limitations clearly.", weight: 20, order_index: 3 },
  ]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [resourceTitle, setResourceTitle] = useState("");
  const [resourceDescription, setResourceDescription] = useState("");
  const [resourceType, setResourceType] = useState("dataset");
  const [resourceFile, setResourceFile] = useState<File | null>(null);
  const [queue, setQueue] = useState<Submission[]>([]);
  const [reviewScores, setReviewScores] = useState<Record<string, Record<string, string>>>({});
  const [reviewEvidence, setReviewEvidence] = useState<Record<string, Record<string, string>>>({});
  const [reviewFeedback, setReviewFeedback] = useState<Record<string, string>>({});
  const [reviewReason, setReviewReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedVersion = useMemo(() => versions.find(v => v.id === versionId) || null, [versions, versionId]);
  const loadCourses = useCallback(async () => {
    const result = await request<{ courses: Course[] }>("/content/courses");
    const rows = (result.courses || []).filter((course: any) => course.ownership === "learnora" && !course.organisation_id);
    setCourses(rows);
    if (!courseId && rows.length) setCourseId(rows[0].id);
  }, [courseId]);

  const loadAuthoring = useCallback(async (id: string) => {
    if (!id) { setVersions([]); setVersionId(""); return; }
    const result = await request<{ versions: Version[] }>("/capstones/courses/" + encodeURIComponent(id));
    setVersions(result.versions || []);
    const current = (result.versions || []).find(v => v.id === versionId) || (result.versions || [])[0];
    if (current) {
      setVersionId(current.id); setTitle(current.title); setBrief(current.brief_markdown);
      setProjectType(current.project_type); setPassingScore(String(current.passing_score));
      setCriteria(current.rubric || []); setResources(current.resources || []);
    } else {
      setVersionId(""); setTitle(""); setBrief(""); setResources([]);
    }
  }, [versionId]);

  const loadQueue = useCallback(async () => {
    const result = await request<{ submissions: Submission[] }>("/capstones/review-queue");
    setQueue(result.submissions || []);
  }, []);

  const refresh = useCallback(async () => {
    setError("");
    await Promise.all([loadCourses(), loadQueue()]);
    if (courseId) await loadAuthoring(courseId);
  }, [courseId, loadCourses, loadQueue, loadAuthoring]);

  useEffect(() => {
    let active = true;
    // Defer the initial fetch orchestration so state updates happen in
    // asynchronous request callbacks rather than synchronously in this effect.
    void Promise.resolve().then(() => Promise.all([teamMe(), loadCourses(), loadQueue()]))
      .then(([user]) => { if (active) setMe(user.staff || user); if (active && courseId) return loadAuthoring(courseId); })
      .catch((reason: any) => { if (active) setError(reason?.message || "Capstone workspace could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadCourses, loadQueue, loadAuthoring, courseId]);

  useEffect(() => {
    publishStaffAssistantContext("Course Capstones", JSON.stringify({
      selected_course: courses.find(c => c.id === courseId)?.title || null,
      selected_version: selectedVersion ? { version: selectedVersion.version, published: selectedVersion.is_published, project_type: selectedVersion.project_type } : null,
      review_queue_count: queue.length,
      note: "No learner submission text or private file contents are shared with the staff assistant.",
    }));
  }, [courses, courseId, selectedVersion, queue.length]);

  async function createDraft() {
    if (!courseId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await request<{ version: Version }>("/capstones/courses/" + encodeURIComponent(courseId) + "/versions", {
        method: "POST",
        body: JSON.stringify({ title: "New course capstone", brief_markdown: "## Project brief\n\nDescribe the project, the problem to solve, the expected deliverables and how learners should submit their work.", project_type: "general", submission_requirements: {}, passing_score: 70 }),
      });
      await loadAuthoring(courseId);
      setVersionId(result.version.id); setTitle(result.version.title); setBrief(result.version.brief_markdown);
      setNotice("A new draft version has been created.");
    } catch (e: any) { setError(e.message || "Draft could not be created."); }
    finally { setBusy(false); }
  }

  async function saveDraft() {
    if (!selectedVersion || selectedVersion.is_published) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await request("/capstones/versions/" + encodeURIComponent(versionId), {
        method: "PATCH",
        body: JSON.stringify({ title, brief_markdown: brief, project_type: projectType, passing_score: Number(passingScore) }),
      });
      await request("/capstones/versions/" + encodeURIComponent(versionId) + "/rubric", {
        method: "PUT",
        body: JSON.stringify({ criteria: criteria.map((item, index) => ({ ...item, weight: Number(item.weight), order_index: index, scoring_guide: item.scoring_guide || {}, evidence_requirements: item.evidence_requirements || [] })) }),
      });
      await loadAuthoring(courseId);
      setNotice("Capstone brief and rubric saved. Rubric weights must total 100.");
      return true;
    } catch (e: any) { setError(e.message || "The draft could not be saved."); return false; }
    finally { setBusy(false); }
  }

  async function publishDraft() {
    if (!selectedVersion || selectedVersion.is_published) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const saved = await saveDraft();
      if (saved !== true) return;
      await request("/capstones/versions/" + encodeURIComponent(versionId) + "/publish", { method: "POST" });
      await loadAuthoring(courseId);
      setNotice("Capstone version published. It is now immutable; create a new version for future changes.");
    } catch (e: any) { setError(e.message || "The capstone version could not be published."); }
    finally { setBusy(false); }
  }

  async function uploadResource() {
    if (!selectedVersion || selectedVersion.is_published || !resourceFile) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const intent = await request<any>("/capstones/versions/" + encodeURIComponent(versionId) + "/resources/upload-intent", {
        method: "POST", body: JSON.stringify({ filename: resourceFile.name, size: resourceFile.size }),
      });
      const upload = intent.upload;
      const response = await fetch(upload.signed_url, { method: "PUT", headers: { "Content-Type": upload.content_type, "x-upsert": "false" }, body: resourceFile });
      if (!response.ok) throw new Error("The file could not be uploaded to secure storage.");
      await request("/capstones/versions/" + encodeURIComponent(versionId) + "/resources", {
        method: "POST",
        body: JSON.stringify({ upload_id: upload.id, storage_path: upload.storage_path, title: resourceTitle || resourceFile.name, description: resourceDescription || null, resource_type: resourceType }),
      });
      setNotice("Resource uploaded. Security verification is in progress.");
      let verifiedResource = null;
      for (let attempt = 0; attempt < 240; attempt += 1) {
        await new Promise(resolve => setTimeout(resolve, 2000));
        const status = await request<any>("/capstones/versions/" + encodeURIComponent(versionId) + "/resources/uploads/" + encodeURIComponent(upload.id));
        if (status.status === "clean" && status.resource) {
          verifiedResource = status.resource;
          break;
        }
        if (status.status === "rejected" || status.status === "error") {
          throw new Error(status.reason || "The resource did not pass security verification.");
        }
      }
      if (!verifiedResource) throw new Error("Security verification is taking longer than expected. Refresh the page to check the resource status.");
      setResourceFile(null); setResourceTitle(""); setResourceDescription("");
      await loadAuthoring(courseId);
      setNotice("Resource verified and added to the draft capstone.");
    } catch (e: any) { setError(e.message || "Resource upload failed."); }
    finally { setBusy(false); }
  }

  async function removeResource(resourceId: string) {
    if (!selectedVersion || selectedVersion.is_published) return;
    setBusy(true); setError("");
    try {
      await request("/capstones/versions/" + encodeURIComponent(versionId) + "/resources/" + encodeURIComponent(resourceId), { method: "DELETE" });
      await loadAuthoring(courseId); setNotice("Resource removed.");
    } catch (e: any) { setError(e.message || "Resource could not be removed."); }
    finally { setBusy(false); }
  }

  async function submitReview(item: Submission) {
    setBusy(true); setError(""); setNotice("");
    try {
      const criterion_results = item.rubric.map(criterion => ({
        criterion_key: criterion.criterion_key,
        score: Number(reviewScores[item.id]?.[criterion.criterion_key] ?? 0),
        evidence: (reviewEvidence[item.id]?.[criterion.criterion_key] || "").split("\n").map(x => x.trim()).filter(Boolean),
      }));
      await request("/capstones/submissions/" + encodeURIComponent(item.id) + "/review", {
        method: "POST",
        body: JSON.stringify({ criterion_results, feedback: reviewFeedback[item.id] || "", override_reason: reviewReason[item.id] || "" }),
      });
      await loadQueue(); setNotice("Review saved and learner outcome updated.");
    } catch (e: any) { setError(e.message || "Review could not be saved."); }
    finally { setBusy(false); }
  }

  const weightTotal = criteria.reduce((sum, item) => sum + Number(item.weight || 0), 0);

  return <Shell roles={me?.roles || []} active="capstones">
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 md:px-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[var(--gold2)]">Assessment operations</p><h1 className="mt-2 text-2xl font-semibold text-white">Course capstones</h1><p className="mt-1 max-w-2xl text-sm text-slate-400">Create versioned project briefs, manage verified resources and assess submissions against published rubrics.</p></div>
        <button className={secondary} onClick={() => void refresh()} disabled={busy}><RefreshCw size={14}/> Refresh</button>
      </header>
      {error && <div role="alert" className="rounded-xl border border-red-400/20 bg-red-400/[.06] p-3 text-sm text-red-200">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-400/20 bg-emerald-400/[.06] p-3 text-sm text-emerald-200">{notice}</div>}
      <div className="flex gap-2 border-b border-white/[.08]">
        <button className={"px-4 py-3 text-xs " + (tab === "author" ? "border-b-2 border-[var(--gold)] text-[var(--gold2)]" : "text-slate-400")} onClick={() => setTab("author")}>Authoring and resources</button>
        <button className={"px-4 py-3 text-xs " + (tab === "review" ? "border-b-2 border-[var(--gold)] text-[var(--gold2)]" : "text-slate-400")} onClick={() => setTab("review")}>Review queue <span className="ml-1 rounded-full bg-white/[.08] px-2 py-0.5">{queue.length}</span></button>
      </div>
      {loading ? <div className={panel + " text-sm text-slate-400"}>Loading capstone workspace…</div> : tab === "author" ? <>
        <section className={panel}>
          <div className="grid gap-3 md:grid-cols-[1fr_auto_auto] md:items-end">
            <label className="grid gap-2 text-xs text-slate-400">Global course<select className={field} value={courseId} onChange={e => setCourseId(e.target.value)}>{courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
            <label className="grid gap-2 text-xs text-slate-400">Capstone version<select className={field} value={versionId} onChange={e => { const v=versions.find(x=>x.id===e.target.value);setVersionId(e.target.value);if(v){setTitle(v.title);setBrief(v.brief_markdown);setProjectType(v.project_type);setPassingScore(String(v.passing_score));setCriteria(v.rubric||[]);setResources(v.resources||[]);} }}><option value="">No capstone version</option>{versions.map(v=><option key={v.id} value={v.id}>v{v.version} · {v.title}{v.is_published?" · Published":" · Draft"}</option>)}</select></label>
            <button className={button} onClick={() => void createDraft()} disabled={busy || !courseId}><Plus size={14}/> New version</button>
          </div>
          {selectedVersion && <p className="mt-3 text-xs text-slate-500">{selectedVersion.is_published ? "Published versions are read-only. Create a new version to make changes." : "Draft changes are not visible to learners until published."}</p>}
        </section>
        {selectedVersion && <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,.65fr)]">
          <section className={panel + " grid gap-4"}>
            <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-white">Capstone brief</h2>{selectedVersion.is_published && <span className="text-[10px] text-emerald-300">Published v{selectedVersion.version}</span>}</div>
            <label className="grid gap-2 text-xs text-slate-400">Project title<input className={field} value={title} disabled={selectedVersion.is_published} onChange={e=>setTitle(e.target.value)}/></label>
            <label className="grid gap-2 text-xs text-slate-400">Project type<select className={field} value={projectType} disabled={selectedVersion.is_published} onChange={e=>setProjectType(e.target.value)}>{["data_analytics","web_development","software","written","general"].map(x=><option key={x} value={x}>{x.replaceAll("_"," ")}</option>)}</select></label>
            <label className="grid gap-2 text-xs text-slate-400">Learner brief (Markdown)<textarea className={field+" min-h-[320px] font-mono text-xs leading-6"} value={brief} disabled={selectedVersion.is_published} onChange={e=>setBrief(e.target.value)}/></label>
            <label className="grid gap-2 text-xs text-slate-400">Passing score<input className={field} type="number" min="70" max="100" value={passingScore} disabled={selectedVersion.is_published} onChange={e=>setPassingScore(e.target.value)}/></label>
            <div className="flex flex-wrap gap-2">{!selectedVersion.is_published && <><button className={button} onClick={() => void saveDraft()} disabled={busy}><Save size={14}/> Save draft</button><button className={secondary} onClick={() => void publishDraft()} disabled={busy || weightTotal !== 100 || !title.trim() || brief.trim().length < 20}><ShieldCheck size={14}/> Publish version</button></>}</div>
          </section>
          <div className="grid content-start gap-5">
            <section className={panel}>
              <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-white">Assessment rubric</h2><span className={"text-xs "+(weightTotal===100?"text-emerald-300":"text-amber-300")}>{weightTotal}% / 100%</span></div>
              <div className="mt-3 grid gap-3">{criteria.map((item,index)=><div key={item.criterion_key} className="rounded-xl border border-white/[.08] p-3"><div className="grid grid-cols-[1fr_76px] gap-2"><input className={field} value={item.title} disabled={selectedVersion.is_published} onChange={e=>setCriteria(v=>v.map((c,i)=>i===index?{...c,title:e.target.value}:c))}/><input className={field} type="number" min="1" max="100" value={item.weight} disabled={selectedVersion.is_published} onChange={e=>setCriteria(v=>v.map((c,i)=>i===index?{...c,weight:Number(e.target.value)}:c))}/></div><textarea className={field+" mt-2"} value={item.description} disabled={selectedVersion.is_published} onChange={e=>setCriteria(v=>v.map((c,i)=>i===index?{...c,description:e.target.value}:c))}/>{!selectedVersion.is_published&&<button className="mt-2 text-[11px] text-red-300" onClick={()=>setCriteria(v=>v.filter((_,i)=>i!==index))}>Remove criterion</button>}</div>)}</div>
              {!selectedVersion.is_published&&<button className={secondary+" mt-3 w-full"} onClick={()=>setCriteria(v=>[...v,{criterion_key:"criterion_"+(v.length+1),title:"New criterion",description:"Describe the evidence required.",weight:10,order_index:v.length}])}><Plus size={13}/> Add criterion</button>}
              <p className="mt-3 text-[11px] leading-5 text-slate-500">Each criterion is scored from 0–100 and weighted to a final score. The total weight must equal exactly 100 before publishing.</p>
            </section>
            <section className={panel}>
              <h2 className="text-sm font-semibold text-white">Project resources</h2>
              <p className="mt-1 text-xs text-slate-500">Datasets, dictionaries, starter files and references are scanned before they become available.</p>
              <div className="mt-3 grid gap-2">{resources.map(resource=><div key={resource.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/[.08] p-3"><div className="min-w-0"><p className="truncate text-xs text-slate-200">{resource.download_url ? <a href={resource.download_url} target="_blank" rel="noreferrer" className="underline">{resource.title}</a> : resource.title}</p><p className="text-[10px] text-slate-500">{resource.file_name} · {(resource.byte_size/1048576).toFixed(2)} MB · {resource.resource_type.replaceAll("_"," ")}</p></div>{!selectedVersion.is_published&&<button aria-label="Remove resource" className="text-red-300" onClick={()=>void removeResource(resource.id)}><Trash2 size={14}/></button>}</div>)}</div>
              {!selectedVersion.is_published&&<div className="mt-4 grid gap-2 border-t border-white/[.08] pt-4"><input className={field} placeholder="Resource title" value={resourceTitle} onChange={e=>setResourceTitle(e.target.value)}/><input className={field} placeholder="Description (optional)" value={resourceDescription} onChange={e=>setResourceDescription(e.target.value)}/><select className={field} value={resourceType} onChange={e=>setResourceType(e.target.value)}>{["dataset","data_dictionary","starter_file","reference","brief_asset"].map(x=><option key={x} value={x}>{x.replaceAll("_"," ")}</option>)}</select><input className={field} type="file" onChange={e=>setResourceFile(e.target.files?.[0]||null)}/><button className={button+" w-full"} disabled={busy||!resourceFile} onClick={()=>void uploadResource()}><FileUp size={14}/> Upload and scan resource</button></div>}
            </section>
          </div>
        </div>}
        {!selectedVersion && <div className={panel+" text-sm text-slate-400"}>There is no capstone version for this course yet. Create a draft version to begin.</div>}
      </> : <section className="grid gap-4">
        {queue.length===0 && <div className={panel+" text-sm text-slate-400"}>The staff review queue is clear.</div>}
        {queue.map(item=><article key={item.id} className={panel}>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-white">{item.capstone_title}</h2><p className="mt-1 text-xs text-slate-400">{item.course?.title||"Course"} · {item.project_type?.replaceAll("_"," ")} · Attempt {item.submission_number}</p></div><span className="rounded-full border border-amber-300/20 px-3 py-1 text-[10px] text-amber-200">{item.status}</span></div>
          <p className="mt-3 text-[10px] text-slate-500">Version {item.version ?? "—"} · Passing score {item.passing_score ?? 70}% · Submitted {new Date(item.submitted_at).toLocaleString()} · Submission {item.id}</p>
          {item.capstone_brief && <details className="mt-3 rounded-xl border border-white/[.08] p-3"><summary className="cursor-pointer text-xs font-semibold text-slate-200">Review the original project brief and requirements</summary><div className="mt-3 whitespace-pre-wrap text-xs leading-6 text-slate-300">{item.capstone_brief}</div>{item.submission_requirements && Object.keys(item.submission_requirements).length > 0 && <div className="mt-3 border-t border-white/[.08] pt-3"><p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Required submission fields</p><pre className="overflow-auto whitespace-pre-wrap text-[11px] leading-5 text-slate-400">{JSON.stringify(item.submission_requirements, null, 2)}</pre></div>}</details>}
          {item.text_response&&<div className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-black/20 p-4 text-xs leading-6 text-slate-300">{item.text_response}</div>}
          <div className="mt-3 flex flex-wrap gap-3 text-xs">{item.repository_url&&<a className="inline-flex items-center gap-1 text-[var(--gold2)] underline" href={item.repository_url} target="_blank" rel="noreferrer">Repository <ExternalLink size={12}/></a>}{item.live_url&&<a className="inline-flex items-center gap-1 text-[var(--gold2)] underline" href={item.live_url} target="_blank" rel="noreferrer">Live project <ExternalLink size={12}/></a>}</div>
          {item.attachments?.length>0&&<div className="mt-3 rounded-xl border border-white/[.08] p-3"><p className="text-[10px] uppercase tracking-wider text-slate-500">Submitted files</p><p className="mt-2 text-[11px] leading-5 text-amber-200">Files marked Not malware-scanned have only passed browser-side format checks. They have not been checked for malware; use a protected review environment when opening them.</p><div className="mt-2 grid gap-2">{item.attachments.map(file=><div key={file.id} className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="text-slate-300">{file.file_name} · {(file.byte_size/1048576).toFixed(2)} MB · {file.scan_status === "queued" ? "Not malware-scanned" : file.scan_status === "clean" ? "Isolated scan passed" : file.scan_status}</span>{file.download_url&&<a className="text-[var(--gold2)] underline" href={file.download_url} target="_blank" rel="noreferrer">{file.scan_status === "queued" ? "Download unscanned file" : "Download inspected file"}</a>}</div>)}</div></div>}
          {item.ai_assessment && <section className="mt-4 rounded-xl border border-sky-300/15 bg-sky-300/[.04] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-xs font-semibold text-sky-100">AI preliminary assessment</h3><span className="text-[10px] text-sky-200">Advisory only · {item.ai_assessment.status || "needs_review"}</span></div><div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-300"><span>Preliminary score: {item.ai_assessment.score ?? "Not available"}</span><span>Confidence: {item.ai_assessment.confidence == null ? "Not stated" : Math.round(item.ai_assessment.confidence * 100) + "%"}</span>{item.ai_assessment.created_at && <span>Assessed {new Date(item.ai_assessment.created_at).toLocaleString()}</span>}</div>{item.ai_assessment.feedback && <p className="mt-3 whitespace-pre-wrap text-xs leading-5 text-slate-300">{item.ai_assessment.feedback}</p>}{item.ai_assessment.criterion_results?.length ? <div className="mt-3 grid gap-2">{item.ai_assessment.criterion_results.map((result,index)=><div key={result.criterion_key || index} className="rounded-lg border border-white/[.07] p-3"><p className="text-[11px] font-medium text-slate-200">{result.title || result.criterion_key || "Criterion"}{result.score != null ? " · " + result.score + "/100" : ""}</p>{result.feedback && <p className="mt-1 text-[11px] text-slate-400">{result.feedback}</p>}{result.evidence && <p className="mt-1 whitespace-pre-wrap text-[11px] text-slate-500">Evidence: {Array.isArray(result.evidence) ? result.evidence.join(" · ") : result.evidence}</p>}</div>)}</div> : null}{item.ai_assessment.limitations?.length ? <div className="mt-3"><p className="text-[10px] font-semibold uppercase tracking-wider text-amber-200">Limitations for human reviewer</p><ul className="mt-1 list-disc pl-4 text-[11px] leading-5 text-slate-400">{item.ai_assessment.limitations.map((limitation,index)=><li key={index}>{limitation}</li>)}</ul></div> : null}<p className="mt-3 text-[10px] text-slate-500">This assessment does not determine the learner outcome. Review the original submission and rubric, then record the final human decision below.</p></section>}
          <div className="mt-4 grid gap-3 border-t border-white/[.08] pt-4">{item.rubric.map(criterion=><div key={criterion.criterion_key} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_90px]"><div><p className="text-xs font-medium text-slate-200">{criterion.title} <span className="text-slate-500">({criterion.weight}%)</span></p><p className="text-[11px] text-slate-500">{criterion.description}</p>{(criterion.scoring_guide && Object.keys(criterion.scoring_guide).length > 0) || (criterion.evidence_requirements && criterion.evidence_requirements.length > 0) ? <details className="mt-2 text-[11px] text-slate-400"><summary className="cursor-pointer">Scoring guidance and expected evidence</summary>{criterion.scoring_guide && Object.keys(criterion.scoring_guide).length > 0 && <pre className="mt-2 overflow-auto whitespace-pre-wrap rounded-lg bg-black/20 p-2">{JSON.stringify(criterion.scoring_guide, null, 2)}</pre>}{criterion.evidence_requirements && criterion.evidence_requirements.length > 0 && <ul className="mt-2 list-disc pl-4">{criterion.evidence_requirements.map((requirement,index)=><li key={index}>{typeof requirement === "string" ? requirement : JSON.stringify(requirement)}</li>)}</ul>}</details> : null}<textarea className={field+" mt-2"} placeholder="Evidence: cite exact learner work, observed behaviour or verified artefact" value={reviewEvidence[item.id]?.[criterion.criterion_key]||""} onChange={e=>setReviewEvidence(v=>({...v,[item.id]:{...v[item.id],[criterion.criterion_key]:e.target.value}}))}/></div><label className="grid content-start gap-1 text-[10px] text-slate-500">Score / 100<input className={field} type="number" min="0" max="100" value={reviewScores[item.id]?.[criterion.criterion_key]??""} onChange={e=>setReviewScores(v=>({...v,[item.id]:{...v[item.id],[criterion.criterion_key]:e.target.value}}))}/></label></div>)}
            <textarea className={field+" min-h-20"} placeholder="Feedback for the learner (required)" value={reviewFeedback[item.id]||""} onChange={e=>setReviewFeedback(v=>({...v,[item.id]:e.target.value}))}/>
            <input className={field} placeholder="Reason for staff override / human review (required)" value={reviewReason[item.id]||""} onChange={e=>setReviewReason(v=>({...v,[item.id]:e.target.value}))}/>
            <button className={button+" justify-self-start"} disabled={busy||!item.rubric?.length||item.rubric.some(c=>reviewScores[item.id]?.[c.criterion_key]==null||!reviewEvidence[item.id]?.[c.criterion_key]?.trim())||!reviewFeedback[item.id]?.trim()||!reviewReason[item.id]?.trim()} onClick={()=>void submitReview(item)}><ClipboardCheck size={14}/> Finalise human review</button>
          </div>
        </article>)}
      </section>}
    </div>
  </Shell>;
}
