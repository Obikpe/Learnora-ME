"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Download, ExternalLink, FileText, LoaderCircle, Upload } from "lucide-react";
import RichContent from "./RichContent";
import { request } from "../../lib/api/client";
import { validateCapstoneFileInBrowser } from "../../lib/capstone-file-check";

const statusLabel: Record<string, string> = {
  pending: "Waiting for upload",
  queued: "Not malware-scanned · awaiting staff review",
  scanning: "Security scan in progress",
  clean: "Inspected and ready",
  rejected: "File rejected",
  error: "Could not verify file",
  submitted: "Received",
  processing: "Being assessed",
  needs_review: "Awaiting human review",
  passed: "Passed",
  failed: "Not passed",
  returned: "Changes requested",
};

export default function CapstoneWorkspace({ courseId }: { courseId: string }) {
  const [data, setData] = useState<any>(null);
  const [uploads, setUploads] = useState<any[]>([]);
  const [selectedUploadIds, setSelectedUploadIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [textResponse, setTextResponse] = useState("");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [liveUrl, setLiveUrl] = useState("");
  const [commitSha, setCommitSha] = useState("");
  const submissionKey = useRef("");
  const hasLoaded = useRef(false);
  const selectionInitialized = useRef(false);

  const load = useCallback(async (silent = false) => {
    if (!silent && !hasLoaded.current) setLoading(true);
    try {
      const result = await request<any>("/capstones/courses/" + encodeURIComponent(courseId));
      setData(result);
      hasLoaded.current = true;
      setLoadError("");
      try {
        const uploadResult = await request<any>("/capstones/courses/" + encodeURIComponent(courseId) + "/uploads");
        const rows = uploadResult.uploads || [];
        setUploads(rows);
        setSelectedUploadIds((previous) => {
          const cleanIds = rows.filter((item: any) => item.scan_status === "queued" || (item.scan_status === "clean" && item.inspection_ready === true)).map((item: any) => String(item.id));
          if (!selectionInitialized.current) {
            selectionInitialized.current = true;
            return cleanIds;
          }
          return previous.filter((id) => cleanIds.includes(id));
        });
      } catch {
        setUploads([]);
      }
    } catch (error: any) {
      setLoadError(error?.message || "The capstone could not be loaded. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!uploads.some((item) => ["pending", "scanning"].includes(item.scan_status))) return;
    const timer = window.setInterval(() => { void load(true); }, 15000);
    return () => window.clearInterval(timer);
  }, [uploads, load]);

  const capstone = data?.capstone;
  const latest = data?.latest_submission;
  const evaluation = data?.final_evaluation;
  const requirements = capstone?.submission_requirements || {};
  const requiredFields: string[] = Array.isArray(requirements.required_fields) ? requirements.required_fields : [];
  const activeSubmission = Boolean(latest && ["submitted", "queued", "processing", "needs_review"].includes(latest.status));
  const alreadyPassed = latest?.status === "passed" && evaluation?.passed === true;
  const attachableUploads = uploads.filter((item) => (item.scan_status === "queued" || (item.scan_status === "clean" && item.inspection_ready === true)) && selectedUploadIds.includes(String(item.id)));
  const optionalFields: string[] = Array.isArray(requirements.optional_fields) ? requirements.optional_fields : [];
  const filesRequired = requiredFields.includes("files");
  const textRequired = requiredFields.includes("text_response");
  const repositoryRequired = requiredFields.includes("repository_url");
  const liveUrlRequired = requiredFields.includes("live_url");
  const showTextResponse = !requiredFields.length || textRequired || optionalFields.includes("text_response");
  const showRepositoryUrl = repositoryRequired || optionalFields.includes("repository_url") || ["web_development", "software"].includes(capstone?.project_type);
  const showLiveUrl = liveUrlRequired || optionalFields.includes("live_url") || capstone?.project_type === "web_development";
  const showFileUpload = filesRequired || optionalFields.includes("files") || requirements.allow_files === true || !requiredFields.length;
  const requiredFieldLabels: string[] = requiredFields.map((field) => ({
    text_response: "written response",
    repository_url: "GitHub repository URL",
    live_url: "live website URL",
    files: "project file",
  } as Record<string, string>)[field] || field);

  useEffect(() => {
    if (!latest || !["submitted", "queued", "processing"].includes(latest.status)) return;
    const timer = window.setInterval(() => { void load(true); }, 30000);
    return () => window.clearInterval(timer);
  }, [latest?.status, load]);

  async function uploadFile(event: any) {
    const files = Array.from(event.target.files || []) as File[];
    event.target.value = "";
    if (!files.length) return;
    for (const file of files) {
      const issue = await validateCapstoneFileInBrowser(file);
      if (issue) {
        setActionError(file.name + ": " + issue);
        return;
      }
    }
    if (uploads.length + files.length > 20) {
      setActionError("You can keep up to 20 project files in the upload list. Remove or wait for older uploads to expire before adding more.");
      return;
    }
    setUploadBusy(true);
    setActionError("");
    setNotice("");
    let uploadedCount = 0;
    try {
      for (const file of files) {
        const intent = await request<any>("/capstones/courses/" + encodeURIComponent(courseId) + "/uploads", {
          method: "POST",
          body: JSON.stringify({ filename: file.name, size: file.size, content_type: file.type || null }),
        });
        const upload = intent.upload;
        const response = await fetch(upload.signed_url, {
          method: "PUT",
          headers: { "Content-Type": upload.content_type },
          body: file,
        });
        if (!response.ok) throw new Error("Secure storage did not confirm the upload for " + file.name + ".");
        await request("/capstones/courses/" + encodeURIComponent(courseId) + "/uploads/" + encodeURIComponent(upload.id) + "/complete", { method: "POST" });
        uploadedCount += 1;
      }
      setNotice(uploadedCount + (uploadedCount === 1 ? " file passed the browser checks and was uploaded." : " files passed the browser checks and were uploaded.") + " They have not been malware-scanned and will be available to the team for review.");
      await load(true);
    } catch (error: any) {
      setActionError((error?.message || "The files could not be uploaded.") + (uploadedCount ? " " + uploadedCount + " file(s) uploaded successfully; refresh the list to check their scan status." : ""));
      await load(true);
    } finally {
      setUploadBusy(false);
    }
  }

  async function submitCapstone(event: any) {
    event.preventDefault();
    setSubmitBusy(true);
    setActionError("");
    setNotice("");
    if (repositoryUrl.trim() && !commitSha.trim()) {
      setActionError("Add the full commit SHA for the GitHub repository you are submitting.");
      setSubmitBusy(false);
      return;
    }
    const missingRequired: string[] = [];
    if (textRequired && !textResponse.trim()) missingRequired.push("written response");
    if (repositoryRequired && !repositoryUrl.trim()) missingRequired.push("GitHub repository URL");
    if (liveUrlRequired && !liveUrl.trim()) missingRequired.push("live website URL");
    if (filesRequired && attachableUploads.length === 0) missingRequired.push("at least one uploaded project file");
    if (missingRequired.length) {
      setActionError("Complete the required project deliverables: " + missingRequired.join(", ") + ".");
      setSubmitBusy(false);
      return;
    }
    if (!textResponse.trim() && !repositoryUrl.trim() && !liveUrl.trim() && attachableUploads.length === 0) {
      setActionError("Add at least one project deliverable before submitting.");
      setSubmitBusy(false);
      return;
    }
    if (!submissionKey.current) submissionKey.current = window.crypto.randomUUID();
    const payload: any = {
      idempotency_key: submissionKey.current,
      upload_ids: attachableUploads.map((item) => String(item.id)),
    };
    if (textResponse.trim()) payload.text_response = textResponse.trim();
    if (repositoryUrl.trim()) payload.repository_url = repositoryUrl.trim();
    if (liveUrl.trim()) payload.live_url = liveUrl.trim();
    if (commitSha.trim()) payload.source_commit_sha = commitSha.trim();

    try {
      const result = await request<any>("/capstones/courses/" + encodeURIComponent(courseId) + "/submissions", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      submissionKey.current = "";
      setNotice(result.message || "Your capstone submission has been received. Receipt does not mean it has passed.");
      await load(true);
    } catch (error: any) {
      setActionError(error?.message || "Your submission could not be confirmed. Refresh the page before retrying.");
    } finally {
      setSubmitBusy(false);
    }
  }

  async function downloadUpload(uploadId: string) {
    try {
      const result = await request<any>("/capstones/uploads/" + encodeURIComponent(uploadId) + "/download");
      if (result.url) window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (error: any) {
      setActionError(error?.message || "The verified file could not be opened.");
    }
  }

  if (loading) return <main className="mx-auto max-w-5xl px-5 py-12"><div className="animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8"><div className="h-3 w-28 rounded bg-[var(--bg-soft)]"/><div className="mt-5 h-8 w-2/3 rounded bg-[var(--bg-soft)]"/><div className="mt-8 h-32 rounded bg-[var(--bg-soft)]"/></div></main>;
  if (loadError || !capstone) return <main className="mx-auto max-w-4xl px-5 py-12"><a href={"/courses/" + encodeURIComponent(courseId)} className="inline-flex items-center gap-2 text-sm text-[var(--primary)]"><ArrowLeft size={16}/> Back to course</a><div className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6"><h1 className="text-xl font-bold text-[var(--text-heading)]">{/programme courses|programme capstone|enrol in the programme/i.test(loadError) ? "Programme Capstone locked" : "Capstone unavailable"}</h1><p className="mt-3 text-sm leading-6 text-[var(--text-muted)]">{loadError || "This course does not have a published capstone yet."}</p>{/sign in|session has expired/i.test(loadError) && <a href={"/login?next=" + encodeURIComponent("/courses/" + courseId + "/capstone")} className="mt-4 inline-flex rounded-lg bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-[var(--on-primary)]">Sign in to continue</a>}<button type="button" onClick={() => void load()} className="mt-5 rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm font-semibold">Try again</button></div></main>;

  return <main className="mx-auto max-w-5xl px-4 py-6 pb-20 sm:px-6 lg:py-10">
    <a href={"/courses/" + encodeURIComponent(courseId)} className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)] hover:underline"><ArrowLeft size={16}/> Back to course</a>
    <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--text-muted)]">Practical course assessment · Version {capstone.version}</p><h1 className="mt-2 break-words font-display text-3xl font-bold text-[var(--text-heading)] sm:text-4xl">{capstone.title}</h1><p className="mt-3 text-sm text-[var(--text-muted)]">Pass mark: {capstone.passing_score}%</p></div>
      {alreadyPassed ? <span className="inline-flex items-center gap-2 rounded-full border border-[var(--success)] bg-[var(--success-tint)] px-3 py-2 text-xs font-semibold text-[var(--success)]"><CheckCircle2 size={15}/> Capstone passed</span> : latest ? <span className="rounded-full border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--text-body)]">{statusLabel[latest.status] || latest.status}</span> : <span className="rounded-full border border-[var(--border)] px-3 py-2 text-xs text-[var(--text-muted)]">Not submitted</span>}
    </div>

    {actionError && <p role="alert" className="mt-5 rounded-xl border border-[var(--error)]/30 bg-[var(--error-tint)] p-4 text-sm text-[var(--error)]">{actionError}</p>}
    {notice && <p role="status" className="mt-5 rounded-xl border border-[var(--success)]/30 bg-[var(--success-tint)] p-4 text-sm text-[var(--success)]">{notice}</p>}

    <section className="mt-8 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-7">
      <div className="flex items-center gap-2"><FileText size={18} className="text-[var(--primary)]"/><h2 className="text-lg font-bold text-[var(--text-heading)]">Project brief</h2></div>
      <div className="mt-4"><RichContent content={capstone.brief_markdown}/></div>
      {capstone.resources?.length > 0 && <div className="mt-8 border-t border-[var(--border)] pt-5"><h3 className="font-semibold text-[var(--text-heading)]">Project resources</h3><div className="mt-3 grid gap-2 sm:grid-cols-2">{capstone.resources.map((resource: any) => <a key={resource.id} href={resource.download_url || undefined} target="_blank" rel="noreferrer" aria-disabled={!resource.download_url} className="flex min-w-0 items-center gap-3 rounded-xl border border-[var(--border)] p-3 text-sm text-[var(--text-body)] hover:bg-[var(--bg-soft)] aria-disabled:pointer-events-none aria-disabled:opacity-50"><Download size={16} className="shrink-0 text-[var(--primary)]"/><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{resource.title}</span><span className="mt-1 block text-xs text-[var(--text-muted)]">{resource.file_name} · {Math.max(1, Math.round(Number(resource.byte_size || 0) / 1024))} KB</span></span><ExternalLink size={14}/></a>)}</div></div>}
    </section>

    <section className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-7">
      <h2 className="text-lg font-bold text-[var(--text-heading)]">Assessment rubric</h2><p className="mt-1 text-sm text-[var(--text-muted)]">Your work is assessed against these criteria. The weights total 100 points.</p><p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">Learnora uses AI-assisted rubric assessment when your written evidence or uploaded project files can be reliably inspected. Some submissions, including live websites, repository links, unsupported file types and work requiring visual judgement, are referred to a staff reviewer. Uploaded code is inspected without being executed.</p>
      <div className="mt-4 divide-y divide-[var(--border)]">{(capstone.rubric || []).map((criterion: any) => <div key={criterion.criterion_key} className="py-4 first:pt-0 last:pb-0"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-semibold text-[var(--text-heading)]">{criterion.title}</h3><span className="rounded-full bg-[var(--bg-soft)] px-3 py-1 text-xs font-bold tabular-nums">{criterion.weight} points</span></div><p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">{criterion.description}</p>{criterion.scoring_guide && Object.keys(criterion.scoring_guide).length > 0 && <details className="mt-2 text-xs text-[var(--text-muted)]"><summary className="cursor-pointer font-semibold">How this criterion is scored</summary><pre className="mt-2 whitespace-pre-wrap rounded-lg bg-[var(--bg-soft)] p-3">{JSON.stringify(criterion.scoring_guide, null, 2)}</pre></details>}</div>)}</div>
    </section>

    {latest && <section className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold text-[var(--text-heading)]">Latest submission</h2><span className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-semibold">{statusLabel[latest.status] || latest.status}</span></div>
      <p className="mt-2 text-xs text-[var(--text-muted)]">Attempt {latest.submission_number} · Received {latest.submitted_at ? new Date(latest.submitted_at).toLocaleString() : "recently"}</p>
      {activeSubmission && <div className="mt-4 rounded-xl border border-[var(--primary)]/25 bg-[var(--primary-tint)] p-4 text-sm leading-6 text-[var(--text-body)]">{latest.status === "needs_review" ? "Your submission has been sent for human review. You will see the result here when the review is complete." : "Your submission has been received. Assessment is still in progress. You can leave this page; Learnora will keep processing it."}</div>}
      {latest.status === "error" && <p className="mt-4 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-tint)] p-4 text-sm leading-6 text-[var(--text-body)]">A technical issue interrupted assessment. This is not a failed result. You can submit again or contact support if the issue continues.</p>}
      {evaluation && <div className="mt-5 rounded-xl border border-[var(--border)] p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs text-[var(--text-muted)]">Final score</p><p className="mt-1 text-3xl font-bold tabular-nums text-[var(--text-heading)]">{evaluation.score}%</p></div><span className={"rounded-full px-3 py-2 text-xs font-bold " + (evaluation.passed ? "bg-[var(--success-tint)] text-[var(--success)]" : "bg-[var(--warning-tint)] text-[var(--warning)]")}>{evaluation.passed ? "Passed" : "Not passed"}</span></div>{evaluation.feedback && <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-[var(--text-body)]">{evaluation.feedback}</p>}{evaluation.criterion_results?.length > 0 && <div className="mt-4 divide-y divide-[var(--border)]">{evaluation.criterion_results.map((item: any) => <div key={item.criterion_key} className="py-3"><div className="flex justify-between gap-3 text-sm"><span className="font-semibold text-[var(--text-heading)]">{item.title || item.criterion_key}</span><span className="font-bold tabular-nums">{item.score}/100</span></div>{item.feedback && <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{item.feedback}</p>}</div>)}</div>}</div>}
    </section>}

    {!alreadyPassed && !activeSubmission && <form onSubmit={submitCapstone} className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-7">
      <h2 className="text-lg font-bold text-[var(--text-heading)]">{latest ? "Submit a new attempt" : "Submit your capstone"}</h2><p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">Complete the required fields and attach any files requested in the brief. Your submission is not marked as passed until a final result is recorded.</p>
      <div className="mt-5 grid gap-4">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] p-4">
          <p className="text-sm font-semibold text-[var(--text-heading)]">Required project deliverables</p>
          <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">{requiredFields.length ? "This project requires: " + requiredFieldLabels.join(", ") + "." : "Follow the project brief and provide the deliverables that demonstrate your work."} {filesRequired ? "Use the project file upload below to attach the required artefact. Files receive browser-side format checks and are made available to the team for review." : ""}</p>
        </div>
        {showTextResponse && <label className="block text-sm font-semibold text-[var(--text-heading)]">Written response {textRequired && <span className="text-[var(--error)]">*</span>}<textarea required={textRequired} value={textResponse} onChange={(event) => setTextResponse(event.target.value)} rows={7} maxLength={20000} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-sm font-normal leading-6 text-[var(--text-body)] outline-none focus:border-[var(--primary)]" placeholder="Explain your approach, decisions, findings and recommendations."/></label>}
        {showRepositoryUrl && <label className="block text-sm font-semibold text-[var(--text-heading)]">GitHub repository URL {repositoryRequired && <span className="text-[var(--error)]">*</span>}<input required={repositoryRequired} type="url" value={repositoryUrl} onChange={(event) => setRepositoryUrl(event.target.value)} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-sm font-normal text-[var(--text-body)] outline-none focus:border-[var(--primary)]" placeholder="https://github.com/owner/repository"/></label>}
        {repositoryUrl.trim() && <label className="block text-sm font-semibold text-[var(--text-heading)]">Full commit SHA<input required value={commitSha} onChange={(event) => setCommitSha(event.target.value)} maxLength={64} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-sm font-normal text-[var(--text-body)] outline-none focus:border-[var(--primary)]" placeholder="40-character commit SHA"/></label>}
        {showLiveUrl && <label className="block text-sm font-semibold text-[var(--text-heading)]">Live website URL {liveUrlRequired && <span className="text-[var(--error)]">*</span>}<input required={liveUrlRequired} type="url" value={liveUrl} onChange={(event) => setLiveUrl(event.target.value)} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-sm font-normal text-[var(--text-body)] outline-none focus:border-[var(--primary)]" placeholder="https://your-project.example"/></label>}
        {showFileUpload && <div><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold text-[var(--text-heading)]">{filesRequired ? "Upload required project file(s)" : "Project files"} {filesRequired && <span className="text-[var(--error)]">*</span>}</h3><p className="mt-1 text-xs text-[var(--text-muted)]">{filesRequired ? "This project requires a file submission. Upload the deliverable requested in the brief." : "Attach supporting project files when the brief asks for them."} Files are checked in your browser for supported format, size and basic file structure. They are not malware-scanned at this time and will be reviewed by the team. Maximum 50 MB per file; attach up to 10 files to one submission.</p></div><label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2.5 text-xs font-semibold text-[var(--text-body)] hover:bg-[var(--bg-soft)]"><Upload size={15}/>{uploadBusy ? "Uploading…" : "Upload project file"}<input type="file" multiple className="sr-only" disabled={uploadBusy || alreadyPassed || activeSubmission} onChange={uploadFile}/></label></div>
          {uploads.length > 0 && <div className="mt-3 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">{uploads.map((item) => <div key={item.id} className="flex flex-wrap items-center gap-3 p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-[var(--text-heading)]">{item.file_name}</p><p className="mt-1 text-xs text-[var(--text-muted)]">{statusLabel[item.scan_status] || item.scan_status} · {Math.max(1, Math.round(Number(item.byte_size || 0) / 1024))} KB</p>{item.rejection_reason && <p className="mt-1 text-xs text-[var(--error)]">{item.rejection_reason}</p>}</div>{(item.scan_status === "queued" || (item.scan_status === "clean" && item.inspection_ready === true)) && <><label className="inline-flex items-center gap-2 text-xs text-[var(--text-body)]"><input type="checkbox" checked={selectedUploadIds.includes(String(item.id))} disabled={!selectedUploadIds.includes(String(item.id)) && selectedUploadIds.length >= 10} onChange={(event) => setSelectedUploadIds((current) => event.target.checked ? [...current, String(item.id)] : current.filter((id) => id !== String(item.id)))}/> Attach</label><button type="button" onClick={() => void downloadUpload(String(item.id))} className="rounded-lg border border-[var(--border)] p-2" aria-label={"Download " + item.file_name}><Download size={15}/></button></>}</div>)}</div>}
        </div>}
      </div>
      {filesRequired && attachableUploads.length === 0 && <p className="mt-3 text-xs text-[var(--warning)]">Upload at least one supported project file before submitting.</p>}
      <button type="submit" disabled={submitBusy || activeSubmission || alreadyPassed || (filesRequired && attachableUploads.length === 0)} className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-5 py-3 text-sm font-bold text-[var(--on-primary)] disabled:cursor-not-allowed disabled:opacity-50">{submitBusy ? <LoaderCircle size={16} className="animate-spin"/> : <CheckCircle2 size={16}/>}{submitBusy ? "Submitting…" : "Submit for assessment"}</button>
      <p className="mt-3 text-xs leading-5 text-[var(--text-muted)]">A receipt confirms that Learnora saved your submission. It does not mean you have passed the capstone.</p>
    </form>}
  </main>;
}
