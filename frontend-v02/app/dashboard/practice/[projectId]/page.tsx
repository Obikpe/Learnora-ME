"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Send } from "lucide-react";
import { request } from "../../../../lib/api/client";
import { useDashboardSession } from "../../../../components/dashboard/DashboardSessionGuard";
import Shell from "../../../../components/dashboard/Shell";
import MarkdownMessage from "../../../../components/common/MarkdownMessage";

function parseCsvRow(line: string): string[] {
  const values: string[] = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) {
      values.push(value.trim());
      value = "";
    } else value += char;
  }
  values.push(value.trim());
  return values;
}

// Practice instructions sometimes contain CSV-style datasets. Convert only
// explicitly labelled DATA sections into Markdown tables before rendering.
function formatChallengeInstructions(value: string): string {
  const lines = value.replace(/\r\n?/g, "\n").split("\n");
  const output: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const heading = lines[i].trim();
    if (/^(YOUR TASK|DELIVERABLES|REVIEW EXPECTATIONS|SCENARIO)$/i.test(heading)) {
      output.push("", `**${heading}**`, "");
      continue;
    }
    if (/^DATA\s+[A-Z]\b/i.test(heading) && i + 1 < lines.length) {
      const headers = parseCsvRow(lines[i + 1]);
      const rows: string[][] = [];
      let cursor = i + 2;
      if (headers.length > 1) {
        while (cursor < lines.length && lines[cursor].trim()) {
          const row = parseCsvRow(lines[cursor]);
          if (row.length !== headers.length) break;
          rows.push(row);
          cursor++;
        }
        if (rows.length) {
          output.push(
            "## " + heading,
            "",
            "| " + headers.join(" | ") + " |",
            "| " + headers.map(() => "---").join(" | ") + " |",
          );
          for (const row of rows) {
            output.push("| " + row.map((cell) => cell.replace(/\|/g, "\\|")).join(" | ") + " |");
          }
          i = cursor - 1;
          continue;
        }
      }
    }
    output.push(lines[i]);
  }
  return output.join("\n");
}

export default function PracticeChallengePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const router = useRouter();
  const { user } = useDashboardSession();
  const [project, setProject] = useState<any>(null);
  const [submission, setSubmission] = useState<any>(null);
  const [summary, setSummary] = useState("");
  const [repo, setRepo] = useState("");
  const [live, setLive] = useState("");
  const [link, setLink] = useState("");
  const [uploads, setUploads] = useState<any[]>([]);
  const [draftReady, setDraftReady] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [available, mine, uploadResult] = await Promise.all([
        request<any>("/evidence/projects"),
        request<any>("/evidence/projects/me"),
        request<any>("/evidence/projects/" + encodeURIComponent(projectId) + "/uploads"),
      ]);
      const found = (available.projects || []).find((item: any) => String(item.id) === String(projectId));
      if (!found) throw new Error("This practice challenge is unavailable or you are not enrolled in its course.");
      setProject(found);
      const latest = (mine.submissions || []).find((row: any) => String(row.project_id) === String(projectId));
      setSubmission(latest || null);
      setUploads(uploadResult.uploads || []);
    } catch (cause: any) { setError(cause?.message || "The practice challenge could not be loaded."); }
    finally { setLoading(false); }
  }, [projectId]);

  useEffect(() => { if (user && projectId) void load(); }, [load, projectId, user]);

  useEffect(() => {
    if (!user || !projectId) return;
    const key = "learnora:practice-draft:" + String(user.id || "learner") + ":" + String(projectId);
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const draft = JSON.parse(saved);
        setSummary(typeof draft.summary === "string" ? draft.summary : "");
        setRepo(typeof draft.repo === "string" ? draft.repo : "");
        setLive(typeof draft.live === "string" ? draft.live : "");
        setLink(typeof draft.link === "string" ? draft.link : "");
      }
    } catch { /* Ignore invalid local drafts. */ }
    setDraftReady(true);
  }, [projectId, user]);

  useEffect(() => {
    if (!draftReady || !user || !projectId) return;
    const key = "learnora:practice-draft:" + String(user.id || "learner") + ":" + String(projectId);
    try {
      if (summary || repo || live || link) localStorage.setItem(key, JSON.stringify({ summary, repo, live, link }));
      else localStorage.removeItem(key);
    } catch { /* Draft persistence is best-effort. */ }
  }, [draftReady, link, live, projectId, repo, summary, user]);

  useEffect(() => {
    if (!user || !projectId) return;
    const timer = window.setInterval(() => {
      request<any>("/evidence/projects/" + encodeURIComponent(projectId) + "/uploads")
        .then(result => setUploads(result.uploads || []))
        .catch(() => { /* Existing status remains visible during temporary network failures. */ });
    }, 10000);
    return () => window.clearInterval(timer);
  }, [projectId, user]);

  async function openAttachment(attachmentId: string) {
    if (!submission?.id) return;
    try {
      const result = await request<any>("/evidence/submissions/" + encodeURIComponent(submission.id) + "/attachments/" + encodeURIComponent(attachmentId));
      if (result.url) window.open(result.url, "_blank", "noopener,noreferrer");
      else setError("The attachment download link is unavailable.");
    } catch (cause: any) {
      setError(cause?.message || "The attachment could not be opened.");
    }
  }

  async function uploadSelectedFiles(chosen: File[]) {
    const currentCount = uploads.length;
    if (currentCount + chosen.length > 10) {
      setError("You can attach up to 10 files.");
      return;
    }
    if (chosen.some(file => file.size <= 0 || file.size > 50 * 1024 * 1024)) {
      setError("Each attachment must be larger than zero and 50 MB or smaller.");
      return;
    }
    setError("");
    setUploading(true);
    for (const file of chosen) {
      const localKey = "local-" + crypto.randomUUID();
      setUploads(current => [...current, {
        id: localKey, file_name: file.name, byte_size: file.size,
        scan_status: "uploading", rejection_reason: null,
      }]);
      try {
        const intent = await request<any>("/evidence/projects/" + encodeURIComponent(project.id) + "/uploads", {
          method: "POST",
          body: JSON.stringify({ filename: file.name, size: file.size, content_type: file.type || null }),
        });
        const transferred = await fetch(intent.upload.signed_url, {
          method: "PUT",
          headers: { "Content-Type": intent.upload.content_type },
          body: file,
        });
        if (!transferred.ok) throw new Error("The file could not be transferred to secure storage.");
        const completed = await request<any>(
          "/evidence/projects/" + encodeURIComponent(project.id) + "/uploads/" + encodeURIComponent(intent.upload.id) + "/complete",
          { method: "POST" },
        );
        setUploads(current => current.map(item => item.id === localKey ? {
          id: intent.upload.id, file_name: file.name, byte_size: file.size,
          scan_status: completed.status || "queued", rejection_reason: null,
        } : item));
      } catch (cause: any) {
        setUploads(current => current.map(item => item.id === localKey ? {
          ...item, scan_status: "rejected",
          rejection_reason: cause?.message || "The upload could not be completed. Please try again.",
        } : item));
      }
    }
    setUploading(false);
    try {
      const result = await request<any>("/evidence/projects/" + encodeURIComponent(project.id) + "/uploads");
      setUploads(result.uploads || []);
    } catch { /* The upload confirmation already came from the backend. */ }
  }

  async function removeUpload(uploadId: string) {
    if (uploadId.startsWith("local-")) {
      setUploads(current => current.filter(item => item.id !== uploadId));
      return;
    }
    try {
      await request("/evidence/projects/" + encodeURIComponent(project.id) + "/uploads/" + encodeURIComponent(uploadId), { method: "DELETE" });
      setUploads(current => current.filter(item => item.id !== uploadId));
    } catch (cause: any) {
      setError(cause?.message || "The file could not be removed.");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!project) return;
    const waiting = uploads.some(item => ["uploading", "pending", "queued", "scanning"].includes(item.scan_status));
    if (waiting) {
      setError("Your files are safely uploaded and still being scanned. You can leave this page and return when the scan is complete.");
      return;
    }
    const attachments = uploads.filter(item => item.scan_status === "clean").map(item => ({
      id: item.id, path: item.storage_path, name: item.file_name, size: item.byte_size,
      content_type: item.content_type, sha256: item.sha256, scan_status: "clean",
    }));
    setBusy(true); setError("");
    try {
      await request("/evidence/projects/" + encodeURIComponent(project.id) + "/submissions", {
        method: "POST",
        body: JSON.stringify({ title: project.title, description: summary, repository_url: repo || null, live_url: live || null, submission_url: link || null, attachments }),
      });
      try { localStorage.removeItem("learnora:practice-draft:" + String(user?.id || "learner") + ":" + String(projectId)); } catch {}
      router.replace("/dashboard/practice");
    } catch (cause: any) { setError(cause?.message || "Your submission could not be saved."); }
    finally { setBusy(false); }
  }

  return <Shell active="practice">
    <button type="button" onClick={() => router.push("/dashboard/practice")} className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400"><ArrowLeft size={16}/> Back to Practice Lab</button>
    {loading ? <p className="py-12 text-sm text-slate-400">Loading practice challenge…</p> : !project ? <section className="rounded-2xl border border-white/10 bg-[#0e1319] p-6"><h1 className="text-xl font-semibold">Practice challenge unavailable</h1><p className="mt-3 text-sm text-slate-400">{error}</p></section> : <div className="mx-auto max-w-4xl">
      <header className="border-b border-white/[.08] pb-6">
        <p className="text-xs uppercase tracking-[.16em] text-slate-500">{project.course?.title || "Practice challenge"}</p>
        <h1 className="mt-3 font-display text-3xl sm:text-4xl">{project.title}</h1>
        {project.description && <p className="mt-3 text-sm leading-7 text-slate-400">{project.description}</p>}
        <div className="mt-4 flex flex-wrap gap-2">{(project.skill_records || []).map((skill: any) => <span key={skill.id} className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-400">{skill.name}</span>)}</div>
      </header>
      <section className="mt-7 rounded-2xl border border-white/[.08] bg-[#0e1319] p-5 sm:p-7">
        <h2 className="font-semibold">Challenge instructions</h2>
        <div className="mt-5 text-sm leading-7 text-slate-300"><MarkdownMessage content={formatChallengeInstructions(project.instructions || "")}/></div>
      </section>
      {submission && <section className="mt-6 rounded-2xl border border-white/[.08] bg-[#0e1319] p-5 sm:p-7">
        <h2 className="font-semibold">Your submission</h2><p className="mt-2 text-sm text-slate-400">Status: {submission.status.replaceAll("_", " ")}</p>
        {(submission.attachments || []).length > 0 && <div className="mt-4"><p className="text-xs font-medium text-slate-300">Attached files</p><ul className="mt-2 space-y-2">{submission.attachments.map((file: any) => <li key={file.path}><button type="button" onClick={() => void openAttachment(file.id)} className="text-left text-xs text-amber-300 underline underline-offset-4">{file.name} · {(Number(file.size || 0) / 1024 / 1024).toFixed(2)} MB</button></li>)}</ul></div>}
        {submission.score != null && <p className="mt-2 text-sm gold">Score: {submission.score}%</p>}
        {submission.feedback && <p className="mt-4 rounded-xl bg-white/[.03] p-4 text-sm leading-6 text-slate-300">{submission.feedback}</p>}
        {submission.status === "approved" && <p className="mt-4 text-sm font-medium text-emerald-300">Challenge passed. You can continue to open and review this challenge, but another submission is not available.</p>}
        {["returned", "failed"].includes(submission.status) && <p className="mt-4 text-sm font-medium text-amber-300">This challenge has been reopened for resubmission. Review the feedback above and submit your updated work below.</p>}
      </section>}
      {(!submission || ["returned", "failed"].includes(submission.status)) && <form onSubmit={submit} className="practice-submission-form mt-6 rounded-2xl border border-white/[.08] bg-[#0e1319] p-5 sm:p-7">
        <h2 className="font-semibold">Submit your work</h2><p className="mt-2 text-xs leading-6 text-slate-500">Explain your approach and result, then add links to your work where available.</p>
        <div className="mt-5 space-y-4">
          <label className="block text-xs text-slate-400">What did you build? Explain your approach and result<textarea required maxLength={10000} value={summary} onChange={e => setSummary(e.target.value)} className="field mt-2 min-h-36 w-full" placeholder="Describe your solution, decisions and what you learned."/></label>
          <label className="block text-xs text-slate-400">Repository URL (optional)<input type="url" value={repo} onChange={e => setRepo(e.target.value)} className="field mt-2 w-full" placeholder="https://github.com/…"/></label>
          <label className="block text-xs text-slate-400">Live demo URL (optional)<input type="url" value={live} onChange={e => setLive(e.target.value)} className="field mt-2 w-full" placeholder="https://…"/></label>
          <label className="block text-xs text-slate-400">Other submission link (optional)<input type="url" value={link} onChange={e => setLink(e.target.value)} className="field mt-2 w-full" placeholder="https://…"/></label>
          <div className="block text-xs text-slate-400">
            <label htmlFor="practice-files" className="font-medium text-slate-200">Attach your work</label>
            <p className="mt-1 leading-5 text-slate-500">Upload spreadsheets, CSV files, Python scripts, Jupyter notebooks, documents, PDFs, images, ZIP files or supported text/code files. Files upload directly to private quarantine and are checked before reviewers can access them. Up to 10 files, 50 MB each.</p>
            <label htmlFor="practice-files" className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-[var(--primary)] bg-[var(--primary-tint)] px-4 py-2 text-sm font-semibold text-[var(--text-heading)] hover:border-[var(--primary-hover)]"><span aria-hidden="true">＋</span>Select files</label><input id="practice-files" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ods,.ppt,.pptx,.py,.ipynb,.txt,.json,.zip,.png,.jpg,.jpeg,.webp,.gif,.md,.sql" onChange={e => { const chosen = Array.from(e.currentTarget.files || []); if (chosen.length) void uploadSelectedFiles(chosen); e.currentTarget.value = ""; }} className="sr-only" aria-label="Select files to attach"/>
            {uploads.length > 0 && <ul className="mt-3 space-y-2">{uploads.map((file:any)=><li key={file.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white/[.04] px-3 py-2"><span className="min-w-0 flex-1 truncate text-xs text-slate-300">{file.file_name} <span className="text-slate-500">({(Number(file.byte_size || 0) / 1024 / 1024).toFixed(2)} MB)</span><span className="ml-2 font-semibold">{file.scan_status === "clean" ? "· Security check passed" : file.scan_status === "infected" || file.scan_status === "rejected" ? "· Rejected" : file.scan_status === "scanning" ? "· Scanning" : file.scan_status === "queued" ? "· Scan queued" : file.scan_status === "uploading" ? "· Uploading" : ""}</span>{(file.scan_status === "rejected" || file.scan_status === "infected") && file.rejection_reason && <span className="mt-1 block text-red-300">{file.rejection_reason}</span>}</span><button type="button" onClick={() => void removeUpload(file.id)} disabled={file.scan_status === "scanning"} className="text-xs text-slate-400 hover:text-white disabled:opacity-40">Remove</button></li>)}</ul>}
            {uploading && <p className="mt-2 text-xs text-slate-500">Uploading files to secure storage…</p>}
            {uploads.some((file:any) => ["queued","scanning"].includes(file.scan_status)) && <p className="mt-2 text-xs text-amber-300">Upload successful. Security scanning continues in the background. You can leave this page and return later.</p>}
          </div>

        </div>
        {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
        <button type="submit" disabled={busy || summary.trim().length === 0} className="btn-primary mt-5 inline-flex min-h-11 items-center gap-2 px-5 py-2.5 font-semibold disabled:cursor-not-allowed disabled:opacity-60"><Send size={14}/>{busy ? "Submitting…" : "Submit for review"}</button>
      </form>}
    </div>}
  </Shell>;
}
