"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, ChevronRight, Clock3, Send, Sparkles } from "lucide-react";
import PublicNav from "../../../components/public/PublicNav";
import PublicFooter from "../../../components/public/PublicFooter";
import EmptyState from "../../../components/feedback/EmptyState";
import MarkdownMessage from "../../../components/common/MarkdownMessage";
import { currentUser } from "../../../lib/api";
import { request } from "../../../lib/api/client";
import { askAI } from "../../../lib/api/ai";
import Shell from "../../../components/dashboard/Shell";

type ProgrammeCourse = {
  id: string;
  title: string;
  short_description?: string | null;
  description?: string | null;
  learning_outcomes?: string[];
  level?: string | null;
  estimated_hours?: number | null;
  required?: boolean;
  order_index?: number;
  settings?: { is_free?: boolean; access_type?: string; price?: number | null };
};

type Programme = {
  id: string;
  title: string;
  slug?: string;
  short_description?: string | null;
  description?: string | null;
  intended_audience?: string | null;
  learning_outcomes?: string[];
  skills?: string[];
  tools?: string[];
  recommended_experience?: string | null;
  level?: string | null;
  estimated_hours?: number | null;
  weekly_effort?: string | null;
  language?: string | null;
  delivery_details?: string | null;
  tracks?: { id?: string; title?: string; slug?: string }[];
  courses?: ProgrammeCourse[];
  course_count?: number;
};

type ChatMessage = { role: "user" | "assistant"; content: string; courses?: ProgrammeCourse[] };

export default function ProgrammeDetailClient({ initialProgramme, initialError, programmeId }: { initialProgramme: Programme | null; initialError?: string | null; programmeId: string }) {
  const programme = initialProgramme;
  const error = initialError || "";
  const [user, setUser] = useState<any>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [enrolError, setEnrolError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: "Hello, I’m Pheonix. Ask me about this programme, its courses, the skills covered or whether it matches what you want to learn." },
  ]);
  const [conversationId, setConversationId] = useState<string>();
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState("");
  const messagesRef = useRef<HTMLDivElement>(null);
  const autoEnrolStarted = useRef(false);

  const courses = useMemo(() => [...(programme?.courses || [])].sort((a,b) => Number(a.order_index || 0) - Number(b.order_index || 0)), [programme]);
  const canEnrol = Boolean(programme);
  const totalHours = courses.length && courses.every(course => Number.isFinite(Number(course.estimated_hours)) && Number(course.estimated_hours) > 0)
    ? courses.reduce((total, course) => total + Number(course.estimated_hours), 0)
    : Number(programme?.estimated_hours || 0);
  const totalCourseCount = Number(programme?.course_count ?? courses.length);
  const pendingCourseCount = Math.max(0, totalCourseCount - courses.length);

  useEffect(() => {
    let active = true;
    currentUser().then(me => {
      if (active) setUser(me);
    }).catch(() => {
      if (active) setUser(null);
    }).finally(() => {
      if (active) setAuthResolved(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!authResolved || !user || !programme) return;
    let active = true;
    request<any>("/courses/programmes/" + encodeURIComponent(programmeId) + "/enrolment")
      .then(result => {
        if (active) setIsEnrolled(Boolean(result.enrolled));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [authResolved, user, programme, programmeId]);

  const enrolProgramme = useCallback(async () => {
    if (!programme || enrolling) return;
    setEnrolError("");
    setNotice("");
    if (!user) {
      const next = "/programmes/" + encodeURIComponent(programmeId) + "?enrol=1";
      window.location.assign("/login?next=" + encodeURIComponent(next));
      return;
    }
    if (!canEnrol) {
      setEnrolError("This programme is not currently available for self-enrolment. You can still open an individual course to review its access options.");
      return;
    }
    setEnrolling(true);
    try {
      const result = await request<any>("/courses/programmes/" + encodeURIComponent(programmeId) + "/enrol", { method: "POST" });
      setIsEnrolled(true);
      setNotice("You’re enrolled in this programme. Published courses are in My Learning; draft courses will be added automatically when published.");
      if (typeof window !== "undefined") window.history.replaceState(null, "", "/programmes/" + encodeURIComponent(programmeId) + "?enrolled=1");
      return result;
    } catch (e: any) {
      setEnrolError(e?.message || "Programme enrolment could not be completed. Please try again or open an individual course.");
    } finally {
      setEnrolling(false);
    }
  }, [programme, programmeId, user, enrolling, canEnrol]);

  useEffect(() => {
    if (!authResolved || !programme || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("enrol") !== "1" || autoEnrolStarted.current) return;
    autoEnrolStarted.current = true;
    if (!user) {
      const next = "/programmes/" + encodeURIComponent(programmeId) + "?enrol=1";
      window.location.replace("/login?next=" + encodeURIComponent(next));
      return;
    }
    void enrolProgramme();
  }, [authResolved, user, programme, programmeId, enrolProgramme]);

  useEffect(() => {
    if (!messagesRef.current) return;
    messagesRef.current.scrollTo({ top: messagesRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, chatBusy, chatError]);

  async function sendMessage(value?: string) {
    const message = (value ?? draft).trim();
    if (!message || chatBusy || !programme) return;
    if (!user) {
      setChatError("Sign in to chat with Pheonix about this programme.");
      return;
    }
    setDraft("");
    setChatError("");
    setMessages(current => [...current, { role: "user", content: message }]);
    setChatBusy(true);
    const programmeContext = [
      "Programme: " + programme.title,
      "Description: " + String(programme.short_description || programme.description || "Not provided"),
      "Level: " + String(programme.level || "Not specified"),
      "Estimated hours: " + String(totalHours || "Not specified"),
      "Recommended experience: " + String(programme.recommended_experience || "Not specified"),
      "Intended audience: " + String(programme.intended_audience || "Not specified"),
      "Learning outcomes: " + (programme.learning_outcomes || []).join("; "),
      "Skills: " + (programme.skills || []).join(", "),
      "Tools: " + (programme.tools || []).join(", "),
      "Courses: " + courses.map(course => [
        "ID " + course.id,
        course.title,
        course.short_description || course.description || "",
        "Level " + (course.level || "not specified"),
        "Hours " + (course.estimated_hours ?? "not specified"),
        "Outcomes " + (course.learning_outcomes || []).join("; "),
      ].join(" | ")).join("\n"),
    ].join("\n");
    const prompt = [
      "You are Pheonix, Learnora's AI learning adviser. The learner is viewing one specific programme and is deciding whether to enrol.",
      "Answer questions about this programme and its included courses using only the programme context below. Do not invent course content, duration, prerequisites, outcomes, prices, certificates, job guarantees or learner statistics. If a detail is not provided, say it is not specified.",
      "Explain clearly that a Programme is the structured learning journey and Courses are its individual components. Learners may choose the full programme or open an individual Course.",
      "When recommending a course, use its exact title. Be balanced and honest about suitability. Keep the answer clear and reasonably concise.",
      "Programme context:\n" + programmeContext,
      "Learner question: " + message,
    ].join("\n\n");
    try {
      const result = await askAI(prompt, "coach", conversationId);
      setConversationId(result.conversation_id || conversationId);
      const response = result.content || result.message || "I couldn’t generate a response just now.";
      const matches = courses.filter(course => course.title && response.toLowerCase().includes(course.title.toLowerCase())).slice(0, 4);
      setMessages(current => [...current, { role: "assistant", content: response, courses: matches }]);
    } catch (e: any) {
      setChatError(e?.message || "Pheonix could not respond. Please try again.");
    } finally {
      setChatBusy(false);
    }
  }

  if (error || !programme) {
    return <div className="min-h-screen"><PublicNav/><main id="main-content" className="mx-auto max-w-5xl px-5 pb-24 pt-32"><EmptyState title="Programme unavailable" message={error || "This programme could not be found or is no longer published."}/><Link href="/programmes" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#f2d477]">Back to programmes<ArrowRight size={14}/></Link></main><PublicFooter/></div>;
  }

  const trackNames = (programme.tracks || []).map(track => track.title).filter(Boolean);
  const page = <main id="main-content" className={"programme-detail-page mx-auto max-w-[90rem] px-5 pb-24 " + (user ? "pt-8" : "pt-32") + " lg:px-8"}>
    <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-2 text-xs text-[var(--text-body)]">
      <Link href="/" className="hover:text-[var(--text-body)]">Home</Link><ChevronRight size={12}/><Link href="/programmes" className="hover:text-[var(--text-body)]">Programmes</Link><ChevronRight size={12}/><span className="max-w-[22rem] truncate text-[var(--text-body)]">{programme.title}</span>
    </nav>

    <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-12">
      <div className="min-w-0">
        <section className="border-b border-white/[.1] pb-9">
          <div className="flex flex-wrap items-center gap-3">
            <span className="border border-[#d7ad35]/35 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-[#f2d477]">Learnora Programme</span>
            <span className="text-xs uppercase tracking-[.12em] text-[var(--text-body)]">{programme.level || "Flexible level"}</span>
            {trackNames.length > 0 && <span className="text-xs text-[var(--text-body)]">{trackNames.join(" · ")}</span>}
          </div>
          <h1 className="mt-6 max-w-5xl font-display text-4xl leading-[1.05] tracking-[-.045em] text-[var(--text-heading)] sm:text-5xl lg:text-6xl">{programme.title}</h1>
          <p className="mt-6 max-w-4xl text-base leading-8 text-[var(--text-body)] sm:text-lg">{programme.description || programme.short_description || "Explore the courses and learning outcomes in this structured programme."}</p>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 border-y border-white/[.1] py-5 text-sm text-[var(--text-body)]">
            <span className="inline-flex items-center gap-2"><BookOpen size={16} className="text-[#f2d477]"/>{totalCourseCount} {totalCourseCount === 1 ? "course" : "courses"}</span>
            <span className="inline-flex items-center gap-2"><Clock3 size={16} className="text-[#f2d477]"/>{totalHours ? totalHours.toLocaleString("en-GB", { maximumFractionDigits: 1 }) + " estimated learning hours" : "Self-paced"}</span>
            <span>{programme.level || "Flexible level"}</span>
            {programme.language && <span>{programme.language}</span>}
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            {isEnrolled ? <Link href="/dashboard" className="inline-flex min-h-12 items-center gap-2 bg-[var(--accent)] px-6 text-sm font-bold text-[var(--on-accent)]">Go to My Learning<ArrowRight size={16}/></Link>
              : canEnrol ? <button type="button" onClick={() => void enrolProgramme()} disabled={enrolling || !authResolved} className="inline-flex min-h-12 items-center gap-2 bg-[var(--accent)] px-6 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">{enrolling ? "Enrolling…" : "Enrol in programme"}<ArrowRight size={16}/></button>
              : <Link href="/get-started" className="inline-flex min-h-12 items-center gap-2 bg-[var(--accent)] px-6 text-sm font-bold text-[var(--on-accent)]">Request programme access<ArrowRight size={16}/></Link>}
            <span className="text-xs text-[var(--text-body)]">Enrol in the published Programme. Published courses are added now; draft courses are added when published.</span>
          </div>
          {enrolError && <p role="alert" className="mt-4 text-sm text-[var(--error)]">{enrolError}</p>}
          {notice && <p role="status" className="mt-4 inline-flex items-center gap-2 text-sm text-[var(--success)]"><CheckCircle2 size={16}/>{notice}</p>}
        </section>

        {programme.learning_outcomes?.length ? <section className="border-b border-white/[.08] py-9">
          <h2 className="font-display text-3xl text-[var(--text-heading)]">What you’ll learn</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">{programme.learning_outcomes.map((outcome, index) => <li key={index} className="flex gap-3 border border-white/[.08] bg-[#10151b] p-4 text-sm leading-6 text-[var(--text-body)]"><CheckCircle2 size={16} className="mt-1 shrink-0 text-[#d7ad35]"/>{outcome}</li>)}</ul>
        </section> : null}

        {programme.intended_audience && <section className="border-b border-white/[.08] py-9">
          <h2 className="font-display text-3xl text-[var(--text-heading)]">Who this programme is for</h2>
          <p className="mt-4 max-w-4xl text-sm leading-7 text-[var(--text-body)]">{programme.intended_audience}</p>
        </section>}

        {(programme.skills?.length || programme.tools?.length) ? <section className="border-b border-white/[.08] py-9">
          <div className="grid gap-8 sm:grid-cols-2">
            {programme.skills?.length ? <div><h2 className="text-lg font-semibold text-[var(--text-heading)]">Skills you’ll develop</h2><div className="mt-4 flex flex-wrap gap-2">{programme.skills.map(skill => <span key={skill} className="border border-white/[.12] px-3 py-2 text-xs text-[var(--text-body)]">{skill}</span>)}</div></div> : null}
            {programme.tools?.length ? <div><h2 className="text-lg font-semibold text-[var(--text-heading)]">Tools you’ll use</h2><div className="mt-4 flex flex-wrap gap-2">{programme.tools.map(tool => <span key={tool} className="border border-white/[.12] px-3 py-2 text-xs text-[var(--text-body)]">{tool}</span>)}</div></div> : null}
          </div>
        </section> : null}

        <section className="py-9">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#f2d477]">Programme curriculum</p><h2 className="mt-2 font-display text-3xl text-[var(--text-heading)]">Courses in this programme</h2></div>
            <span className="text-xs text-[var(--text-body)]">{courses.length} published of {totalCourseCount} {totalCourseCount === 1 ? "course" : "courses"}</span>
          </div>
          {pendingCourseCount > 0 && <p className="mt-4 border border-white/[.08] bg-[#10151b] px-4 py-3 text-sm leading-6 text-[var(--text-body)]">{pendingCourseCount} {pendingCourseCount === 1 ? "additional course is" : "additional courses are"} not yet available. They will appear here and be added to your learning when published.</p>}
          <div className="mt-5 divide-y divide-white/[.08] border-y border-white/[.08]">
            {courses.map((course, index) => <Link key={course.id} href={"/courses/" + encodeURIComponent(course.id)} scroll={true} className="group flex items-start gap-4 py-5 transition-colors hover:bg-white/[.02]">
              <span className="grid size-9 shrink-0 place-items-center border border-[#d7ad35]/30 font-mono text-xs text-[#f2d477]">{String(index + 1).padStart(2, "0")}</span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2"><span className="font-semibold text-[var(--text-heading)] group-hover:text-[#f2d477]">{course.title}</span>{course.required === false && <span className="border border-white/[.12] px-2 py-0.5 text-[9px] uppercase tracking-[.12em] text-[var(--text-body)]">Optional</span>}</span>
                {course.short_description && <span className="mt-2 block text-sm leading-6 text-[var(--text-body)]">{course.short_description}</span>}
                <span className="mt-2 block text-xs text-[var(--text-body)]">{course.level || "Flexible level"}{course.estimated_hours ? " · " + course.estimated_hours + " hours" : ""}</span>
              </span>
              <span className="mt-1 inline-flex shrink-0 items-center gap-2 text-xs font-semibold text-[#f2d477]">View course<ArrowRight size={14}/></span>
            </Link>)}
            {courses.length === 0 && totalCourseCount > 0 && <p className="py-6 text-sm leading-7 text-[var(--text-body)]">This Programme is open for enrolment. Its Courses will appear here as they are published.</p>}
          </div>
        </section>
      </div>

      <aside className="space-y-5 xl:sticky xl:top-24">
        <section className="border border-white/[.12] bg-[#11171e] p-5 sm:p-6">
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[var(--text-body)]">Programme details</p>
          <dl className="mt-5 space-y-4 text-sm">
            {programme.recommended_experience && <div><dt className="text-xs text-[var(--text-body)]">Recommended experience</dt><dd className="mt-1 leading-6 text-[var(--text-heading)]">{programme.recommended_experience}</dd></div>}
            {programme.weekly_effort && <div><dt className="text-xs text-[var(--text-body)]">Weekly effort</dt><dd className="mt-1 text-[var(--text-heading)]">{programme.weekly_effort}</dd></div>}
            {programme.delivery_details && <div><dt className="text-xs text-[var(--text-body)]">Learning format</dt><dd className="mt-1 leading-6 text-[var(--text-heading)]">{programme.delivery_details}</dd></div>}
            {programme.language && <div><dt className="text-xs text-[var(--text-body)]">Language</dt><dd className="mt-1 text-[var(--text-heading)]">{programme.language}</dd></div>}
          </dl>
          <div className="mt-6 border-t border-white/[.08] pt-4 text-xs leading-6 text-[var(--text-body)]">Enrolling in this Programme adds all currently published Courses to My Learning. Additional Courses are added automatically when they are published.</div>
        </section>

        <section className="flex h-[660px] min-h-[540px] flex-col overflow-hidden border border-white/[.12] bg-[#0e1319]" aria-label="Ask Pheonix about this programme">
          <header className="flex items-center justify-between border-b border-white/[.1] px-4 py-4">
            <div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full border border-[#d7ad35]/35 bg-[#d7ad35]/10 text-[#f2d477]"><Sparkles size={17}/></span><div><h2 className="text-sm font-bold text-[var(--text-heading)]">Ask Pheonix</h2><p className="mt-1 text-[10px] text-[var(--text-body)]">AI programme adviser</p></div></div>
            <span className="size-2 rounded-full bg-emerald-400" aria-label="Assistant panel available"/>
          </header>
          <div ref={messagesRef} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {messages.map((message, index) => <div key={index} className={"max-w-[95%] rounded-xl px-3 py-3 text-sm leading-6 " + (message.role === "user" ? "ml-auto bg-[#d7ad35] text-[#17130a]" : "bg-[#171e27] text-[var(--text-heading)]")}>
              <MarkdownMessage content={message.content}/>
              {message.courses?.map(course => <Link key={course.id} href={"/courses/" + encodeURIComponent(course.id)} className="mt-2 block font-semibold text-[#f2d477] underline">{course.title} <span aria-hidden="true">→</span></Link>)}
            </div>)}
            {chatBusy && <p role="status" className="text-xs text-[var(--text-body)]">Pheonix is thinking…</p>}
            {chatError && <p role="alert" className="text-xs text-[var(--error)]">{chatError}</p>}
            {!user && authResolved && <div className="border border-white/[.08] p-3"><p className="text-xs leading-5 text-[var(--text-body)]">Sign in to ask Pheonix questions about this programme and its courses.</p><Link href={"/login?next=" + encodeURIComponent("/programmes/" + programmeId)} className="mt-3 inline-flex min-h-9 items-center gap-2 text-xs font-semibold text-[#f2d477]">Sign in to ask<ArrowRight size={13}/></Link></div>}
            {messages.length === 1 && user && <div className="flex flex-wrap gap-2 pt-1">
              {["What will I learn in this programme?","Is this programme suitable for a beginner?","Can I take just one course?"].map(prompt => <button key={prompt} type="button" onClick={() => void sendMessage(prompt)} className="rounded-full border border-white/[.12] px-3 py-2 text-[11px] text-[var(--text-body)] hover:border-[#d7ad35]/50">{prompt}</button>)}
            </div>}
          </div>
          <form onSubmit={event => { event.preventDefault(); void sendMessage(); }} className="flex items-end gap-2 border-t border-white/[.1] p-3">
            <textarea value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!chatBusy && draft.trim()) void sendMessage(); } }} rows={2} maxLength={3000} aria-label="Ask Pheonix about this programme" placeholder={user ? "Ask about this programme…" : "Sign in to ask a question"} disabled={!user || chatBusy} className="min-h-11 max-h-28 flex-1 resize-none border border-white/[.12] bg-[#090d12] px-3 py-2.5 text-xs text-[var(--text-heading)] outline-none placeholder:text-[var(--text-body)] focus:border-[#d7ad35]/50 disabled:opacity-50"/>
            <button type="submit" disabled={!user || !draft.trim() || chatBusy} aria-label="Send question" className="grid size-11 shrink-0 place-items-center bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-40"><Send size={15}/></button>
          </form>
        </section>
      </aside>
    </div>
  </main>;

  return user ? <Shell active="discover" wide>{page}</Shell> : <div className="min-h-screen"><PublicNav/>{page}<PublicFooter/></div>;
}
