"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, Users, BookOpen, CheckCircle2, Clock3, ChevronLeft, ChevronRight, MailCheck, KeyRound, Trash2, ShieldAlert, MessageSquareText } from "lucide-react";
import Shell from "../../components/Shell";
import { request, teamMe } from "../../lib/api";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";

type Learner = {
  id: string;
  name?: string | null;
  email: string;
  role: string;
  email_verified_at?: string | null;
  created_at?: string | null;
  sub_status?: string | null;
  account_status?: string | null;
  account_deactivation_until?: string | null;
  account_restriction_reason?: string | null;
  account_restriction_details?: string | null;
  account_restricted_at?: string | null;
  appeal_status?: string | null;
  learning_summary?: {
    enrolled_courses: number;
    completed_courses: number;
    tracked_lessons: number;
    completed_lessons: number;
  };
};

const PAGE_SIZE = 25;
const RESTRICTION_LABELS: Record<string, string> = {
  terms_violation: "Violation of Learnora's Terms and Conditions",
  fraudulent_activity: "Fraudulent or deceptive activity",
  harassment_or_abuse: "Harassment or abusive conduct",
  academic_integrity: "Academic integrity violation",
  spam_or_misuse: "Spam or misuse of Learnora services",
  security_or_privacy: "Security or privacy violation",
  other_policy_violation: "Other policy violation",
};

export default function LearnersPage() {
  const [me, setMe] = useState<any>(null);
  const [items, setItems] = useState<Learner[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [restrictionReason, setRestrictionReason] = useState("terms_violation");
  const [restrictionDetails, setRestrictionDetails] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (nextOffset: number, search: string) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(nextOffset) });
      if (search.trim()) params.set("q", search.trim());
      const result = await request<any>("/operations/learners?" + params.toString());
      setItems(result.learners || []);
      setHasMore(Boolean(result.pagination?.has_more));
      setOffset(nextOffset);
    } catch (e: any) {
      setError(e.message || "Learner records could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    teamMe().then(setMe).catch(e => setError(e.message || "Your staff session could not be loaded."));
    void Promise.resolve().then(() => load(0, ""));
  }, [load]);

  async function openLearner(id: string) {
    setSelected(null);
    setDetailLoading(true);
    setError("");
    try {
      const result = await request<any>("/operations/learners/" + encodeURIComponent(id));
      setSelected(result);
    } catch (e: any) {
      setError(e.message || "Learner details could not be loaded.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function runSupportAction(action: "resend-verification" | "password-reset" | "restrict" | "restore" | "permanently-delete") {
    const learner = selected?.learner;
    if (!learner?.id) return;
    if (action === "permanently-delete") {
      const confirmed = window.confirm(
        "Permanently delete this learner account and its associated learner records? This cannot be undone."
      );
      if (!confirmed) return;
    }
    setActionLoading(action);
    setActionMessage("");
    setError("");
    try {
      const endpoint = action === "restrict"
        ? "/account-moderation/learners/" + encodeURIComponent(learner.id) + "/restrict"
        : action === "restore"
          ? "/account-moderation/learners/" + encodeURIComponent(learner.id) + "/restore"
          : action === "permanently-delete"
            ? "/account-moderation/learners/" + encodeURIComponent(learner.id) + "/permanently-delete"
            : "/operations/learners/" + encodeURIComponent(learner.id) + "/" + action;
      const body = action === "restrict"
        ? { reason: restrictionReason, details: restrictionDetails }
        : action === "restore" || action === "permanently-delete"
          ? { review_note: reviewNote }
          : undefined;
      const result = await request<any>(endpoint, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      setActionMessage(result.message || "The support action was processed.");
      if (action === "restrict") {
        setRestrictionDetails("");
        setRestrictionReason("terms_violation");
      }
      if (action === "restore" || action === "permanently-delete") setReviewNote("");
      if (action === "permanently-delete") {
        setSelected(null);
        await load(offset, submittedQuery);
      } else {
        await Promise.all([openLearner(learner.id), load(offset, submittedQuery)]);
      }
    } catch (e: any) {
      setError(e.message || "The support action could not be completed.");
    } finally {
      setActionLoading("");
    }
  }

  useEffect(() => {
    const summary = selected?.learning_summary;
    const enrolmentStatuses = (selected?.enrolments || []).reduce((counts: Record<string, number>, enrolment: any) => {
      const value = String(enrolment.status || "unknown");
      counts[value] = (counts[value] || 0) + 1;
      return counts;
    }, {});
    publishStaffAssistantContext("Learners", JSON.stringify({
      page_data_loading: loading,
      learner_detail_loading: detailLoading,
      learner_records_on_page: items.length,
      has_more_records: hasMore,
      selected_learner_progress: selected ? {
        enrolled_courses: summary?.enrolled_courses || 0,
        completed_courses: summary?.completed_courses || 0,
        tracked_lessons: summary?.tracked_lessons || 0,
        completed_lessons: summary?.completed_lessons || 0,
        progress_rows_limited: Boolean(summary?.progress_rows_limited),
        enrolment_status_counts: enrolmentStatuses,
        course_titles: (selected.enrolments || []).map((enrolment: any) => enrolment.course?.title).filter(Boolean).slice(0, 20),
      } : null,
      note: "Selected learner name, email and account identifiers are deliberately excluded from the AI context.",
    }));
  }, [items, hasMore, selected, loading, detailLoading]);

  if (!me) return <div className="p-10 text-slate-400">Loading secure workspace…</div>;

  return <Shell roles={me.roles || []} active="learners">
    <header className="border-b border-white/[.1] pb-6">
      <p className="section-kicker">Platform oversight / Customer support</p>
      <h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">Customer support</h1>
      <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Select an individual learner account to review its learning record, provide support, or manage an account restriction and appeal.</p>
    </header>

    {error && <div role="alert" className="notice error mt-5">{error}</div>}
    {actionMessage && <div role="status" className="notice success mt-5">{actionMessage}</div>}

    <section className="mt-6 flex flex-col gap-3 sm:flex-row">
      <form className="flex min-w-0 flex-1 gap-2" onSubmit={e => { e.preventDefault(); setSubmittedQuery(query); void load(0, query); }}>
        <label className="flex min-h-11 flex-1 items-center gap-3 border border-white/10 bg-[#10151b] px-4">
          <Search size={16} className="text-slate-500"/>
          <input aria-label="Search learner email" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name or email address" className="w-full bg-transparent py-2 text-sm outline-none placeholder:text-slate-600"/>
        </label>
        <button className="action" type="submit" disabled={loading}>Search</button>
      </form>
      <div className="flex items-center gap-2 text-xs text-slate-500"><Users size={15}/>{items.length} learner records on this page</div>
    </section>

    <section className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,.72fr)]">
      <div className="min-w-0 overflow-hidden rounded-xl border border-white/[.08] bg-[#0e1319]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-white/[.08] bg-white/[.025] text-[10px] uppercase tracking-[.15em] text-slate-500">
              <tr><th className="px-4 py-3">Learner</th><th className="px-4 py-3">Account</th><th className="px-4 py-3">Courses</th><th className="px-4 py-3">Lessons completed</th><th className="px-4 py-3">Joined</th></tr>
            </thead>
            <tbody className="divide-y divide-white/[.06]">
              {items.map(learner => <tr
                key={learner.id}
                tabIndex={0}
                role="button"
                aria-label={`Open support record for ${learner.name || learner.email}`}
                aria-pressed={selected?.learner?.id === learner.id}
                onClick={() => { setActionMessage(""); void openLearner(learner.id); }}
                onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setActionMessage(""); void openLearner(learner.id); } }}
                className={`cursor-pointer transition hover:bg-white/[.045] focus:outline-none focus-visible:bg-white/[.06] ${selected?.learner?.id === learner.id ? "bg-white/[.06]" : ""}`}
              >
                <td className="px-4 py-4"><span className="block font-medium text-slate-100">{learner.name || "Unnamed learner"}</span><span className="mt-1 block text-xs text-slate-500">{learner.email}</span></td>
                <td className="px-4 py-4"><span className="capitalize text-slate-300">{learner.account_status === "restricted_pending_appeal" ? "Restricted · awaiting appeal" : learner.account_status === "appealed_pending_review" ? "Appeal under review" : String(learner.account_status || "active").replaceAll("_", " ")}</span><span className="mt-1 block text-[11px] text-slate-500">{learner.email_verified_at ? "Email verified" : "Email not verified"}</span></td>
                <td className="px-4 py-4 tabular-nums text-slate-300">{learner.learning_summary?.completed_courses || 0} / {learner.learning_summary?.enrolled_courses || 0}</td>
                <td className="px-4 py-4 tabular-nums text-slate-300">{learner.learning_summary?.completed_lessons || 0} / {learner.learning_summary?.tracked_lessons || 0}</td>
                <td className="px-4 py-4 text-xs text-slate-500">{learner.created_at ? new Date(learner.created_at).toLocaleDateString() : "—"}</td>
              </tr>)}
              {!loading && !items.length && <tr><td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-500">No learner account records matched this search.</td></tr>}
              {loading && <tr><td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-500">Loading learner records…</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-white/[.08] px-4 py-3">
          <span className="text-xs text-slate-600">Page {Math.floor(offset / PAGE_SIZE) + 1}</span>
          <div className="flex gap-2">
            <button type="button" disabled={offset === 0 || loading} onClick={() => void load(Math.max(0, offset - PAGE_SIZE), submittedQuery)} className="mini inline-flex items-center gap-1 disabled:opacity-30"><ChevronLeft size={14}/>Previous</button>
            <button type="button" disabled={!hasMore || loading} onClick={() => void load(offset + PAGE_SIZE, submittedQuery)} className="mini inline-flex items-center gap-1 disabled:opacity-30">Next<ChevronRight size={14}/></button>
          </div>
        </div>
      </div>

      <aside className="min-w-0 rounded-xl border border-white/[.08] bg-[#0e1319] p-5">
        {detailLoading ? <p className="text-sm text-slate-500">Loading learner details…</p> : selected ? <>
          <p className="section-kicker">Learner record</p>
          <h2 className="mt-3 break-words text-xl font-semibold">{selected.learner?.name || "Unnamed learner"}</h2>
          <p className="mt-1 break-all text-xs text-slate-500">{selected.learner?.email}</p>
          <div className="mt-3 space-y-1 text-xs text-slate-500"><p>Created: {selected.learner?.created_at ? new Date(selected.learner.created_at).toLocaleString() : "—"}</p><p>Verification: {selected.learner?.email_verified_at ? "Verified" : "Pending"}</p><p>Account status: {selected.learner?.account_status === "restricted_pending_appeal" ? "Restricted · awaiting appeal" : selected.learner?.account_status === "appealed_pending_review" ? "Appeal under review" : String(selected.learner?.account_status || "active").replaceAll("_", " ")}</p>{selected.learner?.account_deactivation_until && <p>Appeal deadline: {new Date(selected.learner.account_deactivation_until).toLocaleString()}</p>}</div>
          {selected.learner?.account_restriction_reason && <div className="mt-4 rounded-lg border border-red-300/15 bg-red-300/[.035] p-3"><p className="text-[10px] font-semibold uppercase tracking-[.13em] text-red-200/70">Restriction reason</p><p className="mt-2 text-sm text-slate-200">{RESTRICTION_LABELS[selected.learner.account_restriction_reason] || "Policy violation"}</p>{selected.learner.account_restriction_details && <p className="mt-2 text-xs leading-5 text-slate-400">{selected.learner.account_restriction_details}</p>}</div>}
          {selected.appeal && <div className="mt-4 rounded-lg border border-amber-300/20 bg-amber-300/[.035] p-3"><div className="flex items-center gap-2 text-amber-100"><MessageSquareText size={15}/><p className="text-xs font-semibold uppercase tracking-[.12em]">Learner appeal · {selected.appeal.status === "pending_review" ? "Awaiting review" : selected.appeal.status}</p></div><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-200">{selected.appeal.appeal_text}</p><p className="mt-2 text-[11px] text-slate-500">Submitted: {selected.appeal.submitted_at ? new Date(selected.appeal.submitted_at).toLocaleString() : "—"}</p></div>}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Summary icon={BookOpen} label="Courses" value={selected.learning_summary?.enrolled_courses || 0}/>
            <Summary icon={CheckCircle2} label="Completed" value={selected.learning_summary?.completed_courses || 0}/>
            <Summary icon={Clock3} label="Lessons tracked" value={selected.learning_summary?.tracked_lessons || 0}/>
            <Summary icon={CheckCircle2} label="Lessons done" value={selected.learning_summary?.completed_lessons || 0}/>
          </div>
          {((me.permissions || []).includes("users.support") || (me.permissions || []).includes("users.delete")) && <section className="mt-6 border-t border-white/[.08] pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-[.15em] text-slate-500">Account support</h3>
            <div className="mt-3 grid gap-2">
              {!selected.learner?.email_verified_at && <button type="button" disabled={!!actionLoading || selected.learner?.sub_status !== "pending"} onClick={() => void runSupportAction("resend-verification")} className="mini inline-flex min-h-10 items-center justify-center gap-2 disabled:opacity-40"><MailCheck size={14}/>{actionLoading === "resend-verification" ? "Sending…" : "Resend verification email"}</button>}
              <button type="button" disabled={!!actionLoading} onClick={() => void runSupportAction("password-reset")} className="mini inline-flex min-h-10 items-center justify-center gap-2 disabled:opacity-40"><KeyRound size={14}/>{actionLoading === "password-reset" ? "Sending…" : "Send password reset link"}</button>
              {(me.permissions || []).includes("users.delete") && selected.learner?.account_status === "active" && <div className="mt-4 grid gap-3 rounded-lg border border-red-300/15 p-3">
                <div><h4 className="text-xs font-semibold text-slate-200">Delete account</h4><p className="mt-1 text-[11px] leading-5 text-slate-500">Sign-in is blocked immediately. The learner receives the selected reason and has 30 days to appeal before permanent deletion.</p></div>
                <label className="grid gap-1.5 text-xs text-slate-400">Reason for deletion<select value={restrictionReason} onChange={event => setRestrictionReason(event.target.value)} className="min-h-10 w-full border border-white/10 bg-[#0a0f14] px-3 text-sm text-slate-200"><option value="terms_violation">Violation of Terms and Conditions</option><option value="fraudulent_activity">Fraudulent or deceptive activity</option><option value="harassment_or_abuse">Harassment or abusive conduct</option><option value="academic_integrity">Academic integrity violation</option><option value="spam_or_misuse">Spam or misuse of Learnora services</option><option value="security_or_privacy">Security or privacy violation</option><option value="other_policy_violation">Other policy violation</option></select></label>
                <label className="grid gap-1.5 text-xs text-slate-400">Additional details {restrictionReason === "other_policy_violation" ? "(required)" : "(optional)"}<textarea required={restrictionReason === "other_policy_violation"} rows={3} maxLength={1200} value={restrictionDetails} onChange={event => setRestrictionDetails(event.target.value)} className="w-full resize-y border border-white/10 bg-[#0a0f14] px-3 py-2 text-sm text-slate-200 outline-none focus:border-red-300/30" placeholder="Add details the learner should see with the reason."/></label>
                <button type="button" disabled={!!actionLoading} onClick={() => void runSupportAction("restrict")} className="mini inline-flex min-h-10 items-center justify-center gap-2 border-red-300/25 text-red-100 hover:border-red-300/50 disabled:opacity-40"><ShieldAlert size={14}/>{actionLoading === "restrict" ? "Restricting…" : "Delete account and send notice"}</button>
              </div>}
              {(me.permissions || []).includes("users.delete") && selected.learner?.account_status === "restricted_pending_appeal" && <div className="mt-4 rounded-lg border border-amber-300/15 p-3"><p className="text-xs font-semibold text-amber-100">Awaiting learner appeal</p><p className="mt-1 text-[11px] leading-5 text-slate-500">The account remains restricted. If no appeal is submitted by the deadline, it will be permanently deleted automatically.</p></div>}
              {(me.permissions || []).includes("users.delete") && selected.learner?.account_status === "appealed_pending_review" && <div className="mt-4 grid gap-3 rounded-lg border border-amber-300/20 p-3">
                <div><h4 className="text-xs font-semibold text-slate-100">Review appeal</h4><p className="mt-1 text-[11px] leading-5 text-slate-500">Restore the account if the appeal is accepted, or permanently delete it if the appeal is rejected.</p></div>
                <label className="grid gap-1.5 text-xs text-slate-400">Internal review note (optional)<textarea rows={2} maxLength={1200} value={reviewNote} onChange={event => setReviewNote(event.target.value)} className="w-full resize-y border border-white/10 bg-[#0a0f14] px-3 py-2 text-sm text-slate-200 outline-none focus:border-white/20" placeholder="Record the decision rationale."/></label>
                <div className="grid grid-cols-2 gap-2"><button type="button" disabled={!!actionLoading} onClick={() => void runSupportAction("restore")} className="mini inline-flex min-h-10 items-center justify-center gap-2 border-emerald-300/20 text-emerald-100 hover:border-emerald-300/40 disabled:opacity-40">{actionLoading === "restore" ? "Restoring…" : "Restore account"}</button><button type="button" disabled={!!actionLoading} onClick={() => void runSupportAction("permanently-delete")} className="mini inline-flex min-h-10 items-center justify-center gap-2 border-red-300/20 text-red-100 hover:border-red-300/40 disabled:opacity-40"><Trash2 size={14}/>{actionLoading === "permanently-delete" ? "Deleting…" : "Permanently delete"}</button></div>
              </div>}
            </div>
          </section>}
          <h3 className="mt-7 text-xs font-semibold uppercase tracking-[.15em] text-slate-500">Enrolments</h3>
          <div className="mt-3 divide-y divide-white/[.06]">
            {(selected.enrolments || []).map((enrolment: any) => <div key={enrolment.id} className="py-3"><p className="text-sm text-slate-200">{enrolment.course?.title || "Course record"}</p><p className="mt-1 text-xs capitalize text-slate-500">{enrolment.status} · {enrolment.enrolled_at ? new Date(enrolment.enrolled_at).toLocaleDateString() : "date unavailable"}</p></div>)}
            {!selected.enrolments?.length && <p className="py-4 text-sm text-slate-500">No course enrolments recorded.</p>}
          </div>
          {selected.learning_summary?.progress_rows_limited && <p className="mt-3 text-xs leading-5 text-amber-200/70">Lesson history is capped at the most recent 500 records in this view.</p>}
        </> : <div className="py-10 text-center"><Users size={24} className="mx-auto text-slate-600"/><h2 className="mt-4 text-sm font-semibold text-slate-300">Select a learner</h2><p className="mt-2 text-xs leading-6 text-slate-500">Choose a record to inspect its enrolments and saved learning progress.</p></div>}
      </aside>
    </section>
  </Shell>;
}

function Summary({icon: Icon,label,value}:{icon:any;label:string;value:number}) {
  return <div className="rounded-lg border border-white/[.07] p-3"><Icon size={15} className="text-[var(--gold2)]"/><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-[10px] uppercase tracking-[.12em] text-slate-600">{label}</p></div>;
}
