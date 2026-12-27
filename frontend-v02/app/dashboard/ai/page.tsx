"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Archive, BrainCircuit, BookOpen, CheckCircle2, ClipboardList, FileText, Lightbulb, MessageSquarePlus, Send, Sparkles, Trash2, X } from "lucide-react";
import Shell from "../../../components/dashboard/Shell";
import { askAIStream, conversation, conversations, archiveConversation, deleteConversation } from "../../../lib/api/ai";
import { isQuizActiveInThisTab } from "../../../lib/quiz-session";
import AIThinkingStatus from "../../../components/common/AIThinkingStatus";
import MarkdownMessage from "../../../components/common/MarkdownMessage";

const modes = [
  { key: "tutor", label: "Learn with a tutor", description: "Understand concepts through explanations and examples.", icon: BookOpen, placeholder: "What concept would you like to understand?" },
  { key: "coach", label: "Learning coach", description: "Turn a goal into a realistic study plan.", icon: Lightbulb, placeholder: "What are you trying to learn or achieve?" },
  { key: "practice", label: "Practice generator", description: "Create exercises and get hints before solutions.", icon: ClipboardList, placeholder: "What topic and difficulty should we practise?" },
  { key: "project", label: "Project guidance", description: "Plan, debug and improve practical work.", icon: BrainCircuit, placeholder: "Describe your project and where you are stuck." },
  { key: "summarise", label: "Lesson summariser", description: "Summarise lesson material you provide.", icon: FileText, placeholder: "Paste lesson text or notes, then tell me the summary format you need." },
];

type InterruptedRequest = { question: string; partial: string };

export default function AIPage() {
  const [mode, setMode] = useState("tutor");
  const [q, setQ] = useState("");
  const [messages, setMessages] = useState<any[]>([]);
  const [cid, setCid] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [history, setHistory] = useState<any[]>([]);
  const [contextMeta, setContextMeta] = useState<any>(null);
  const [quizActive, setQuizActive] = useState(false);
  const [interruptedRequest, setInterruptedRequest] = useState<InterruptedRequest | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);
  const selected = useMemo(() => modes.find(m => m.key === mode) || modes[0], [mode]);

  useEffect(() => {
    setQuizActive(isQuizActiveInThisTab());
  }, []);

  useEffect(() => {
    let active = true;
    async function initialise() {
      const context = sessionStorage.getItem("learnora_ai_context");
      const meta = sessionStorage.getItem("learnora_ai_context_meta");
      let hasContext = false;
      if (context) {
        setQ(context);
        sessionStorage.removeItem("learnora_ai_context");
      }
      if (meta) {
        hasContext = true;
        try { setContextMeta(JSON.parse(meta)); } catch { setContextMeta(null); }
        sessionStorage.removeItem("learnora_ai_context_meta");
      }
      conversations().then(async result => {
        const rows = result.conversations || [];
        if (!active) return;
        setHistory(rows);
        if (!hasContext) {
          const selectedConversation = rows.find((item: any) => item.feature === "tutor");
          if (selectedConversation) {
            setCid(selectedConversation.id);
            const detail = await conversation(selectedConversation.id);
            if (active) setMessages(detail.messages || []);
          }
        }
      }).catch(() => {});
    }
    void initialise();
    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!shouldAutoScrollRef.current) return;
    const container = messagesRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [messages, busy, err]);

  async function changeMode(key: string) {
    if (busy) return;
    setMode(key);
    setMessages([]);
    setCid(undefined);
    setErr("");
    setInterruptedRequest(null);
    shouldAutoScrollRef.current = true;
    if (key !== "tutor") setContextMeta(null);
    try {
      const rows = (await conversations()).conversations || [];
      setHistory(rows);
      if (!(key === "tutor" && contextMeta)) {
        const existing = rows.find((item: any) => item.feature === key);
        if (existing) {
          setCid(existing.id);
          const detail = await conversation(existing.id);
          setMessages(detail.messages || []);
        }
      }
    } catch {}
  }

  function cancelResponse() {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    setMessages(current => {
      const last = current[current.length - 1];
      return last?.role === "assistant" && !last.content ? current.slice(0, -1) : current;
    });
  }

  async function ask(value?: string, displayQuestion?: string | null, recoveryQuestion?: string) {
    if (quizActive) {
      setErr("Tutor unavailable during quizzes. Submit the quiz before using AI again.");
      return;
    }
    const text = (value ?? q).trim();
    const visibleQuestion = displayQuestion === undefined ? text : displayQuestion;
    if (!text || busy) return;
    setQ("");
    setErr("");
    setInterruptedRequest(null);
    shouldAutoScrollRef.current = true;

    const controller = new AbortController();
    abortRef.current = controller;
    let streamedContent = "";
    setMessages(current => [...current, ...(visibleQuestion ? [{ role: "user", content: visibleQuestion }] : []), { role: "assistant", content: "" }]);
    setBusy(true);

    try {
      const result = await askAIStream(
        text,
        mode,
        cid,
        mode === "tutor" && contextMeta ? contextMeta : undefined,
        token => {
          streamedContent += token;
          setMessages(current => {
            const last = current[current.length - 1];
            if (last?.role !== "assistant") return current;
            return [...current.slice(0, -1), { ...last, content: last.content + token }];
          });
        },
        controller.signal,
        meta => { if (meta?.conversation_id) setCid(meta.conversation_id); },
      );
      setCid(result.conversation_id || cid);
      conversations().then(result => setHistory(result.conversations || [])).catch(() => {});
    } catch (reason: any) {
      if (!controller.signal.aborted) {
        if (!streamedContent) {
          setMessages(current => {
            const last = current[current.length - 1];
            return last?.role === "assistant" && !last.content ? current.slice(0, -1) : current;
          });
        }
        setInterruptedRequest({ question: recoveryQuestion ?? text, partial: streamedContent });
        setErr(streamedContent
          ? "The connection stopped before Pheonix finished. Your partial answer is still here."
          : reason?.message || "The AI response could not be generated. Please try again.");
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  }

  async function archive() {
    if (!cid || busy) return;
    try {
      await archiveConversation(cid);
      setCid(undefined);
      setMessages([]);
      setHistory(items => items.filter(item => item.id !== cid));
    } catch (reason: any) {
      setErr(reason.message || "Conversation could not be archived.");
    }
  }

  async function openConversation(id: string) {
    if (busy) return;
    setErr("");
    try {
      const detail = await conversation(id);
      const feature = detail?.conversation?.feature;
      if (!modes.some(item => item.key === feature)) return;
      setMode(feature);
      setCid(id);
      setMessages(detail.messages || []);
      setContextMeta(null);
      setInterruptedRequest(null);
    } catch (reason: any) {
      setErr(reason?.message || "This conversation could not be opened.");
    }
  }

  function startNewConversation() {
    if (busy) return;
    setCid(undefined);
    setMessages([]);
    setErr("");
    setInterruptedRequest(null);
    setContextMeta(null);
    shouldAutoScrollRef.current = true;
  }

  async function removeConversation() {
    if (!cid || busy || !window.confirm("Delete this conversation and its saved transcript? Pheonix memory items saved separately will remain.")) return;
    const removedId = cid;
    try {
      await deleteConversation(removedId);
      setCid(undefined);
      setMessages([]);
      setHistory(items => items.filter(item => item.id !== removedId));
      setErr("");
    } catch (reason: any) {
      setErr(reason?.message || "This conversation could not be deleted.");
    }
  }

  return <Shell active="ai">
    <div className="flex flex-wrap items-start justify-between gap-5">
      <div>
        <h1 className="mt-3 font-display text-4xl sm:text-5xl">AI assistant</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Choose the kind of support you need. AI can help you think and practise; it does not replace an instructor&apos;s review or verify a skill by itself.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/dashboard/ai/memory" className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#0e1319] px-3 py-3 text-xs text-slate-300 hover:border-[#d7ad35]/30"><BrainCircuit size={15} className="gold"/> Manage memory</Link>
        <button type="button" onClick={startNewConversation} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-[#d7ad35] px-3 py-3 text-xs font-semibold text-black disabled:opacity-50"><MessageSquarePlus size={15}/> New conversation</button>
      </div>
    </div>

    {history.filter(item => modes.some(mode => mode.key === item.feature)).length > 0 && <section className="mt-6 rounded-2xl border border-white/[.07] bg-[#0e1319] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div><h2 className="text-sm font-semibold">Your conversations</h2><p className="mt-1 text-xs text-slate-500">Open an earlier chat to continue where you left off.</p></div>
        <span className="text-xs text-slate-600">{history.filter(item => modes.some(mode => mode.key === item.feature)).length} saved</span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {history.filter(item => modes.some(mode => mode.key === item.feature)).map(item => <button key={item.id} type="button" onClick={() => void openConversation(item.id)} disabled={busy} className={"min-w-52 max-w-64 rounded-xl border px-3 py-3 text-left disabled:opacity-50 " + (cid === item.id ? "border-[#d7ad35]/40 bg-[#d7ad35]/[.08]" : "border-white/[.08] bg-black/10 hover:border-white/20")}>
          <span className="block truncate text-xs font-semibold text-slate-200">{item.title || "Untitled conversation"}</span>
          <span className="mt-1 block text-[10px] text-slate-500">{modes.find(mode => mode.key === item.feature)?.label || item.feature} · {new Date(item.updated_at).toLocaleDateString()}</span>
        </button>)}
      </div>
    </section>}

    <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {modes.map(({ key, label, description, icon: Icon }) => <button key={key} onClick={() => void changeMode(key)} disabled={quizActive || busy} aria-pressed={mode === key} className={"rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50 " + (mode === key ? "border-[#d7ad35]/40 bg-[#d7ad35]/[.08]" : "border-white/[.08] bg-[#0e1319] hover:border-white/20")}>
        <Icon className={mode === key ? "gold" : "text-slate-500"} size={20}/>
        <p className="mt-4 text-sm font-semibold">{label}</p>
        <p className="mt-2 text-xs leading-5 text-slate-500">{description}</p>
      </button>)}
    </div>

    <section className="mt-6 overflow-hidden rounded-3xl border border-white/[.07] bg-[#0e1319]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.07] p-5">
        <div><h2 className="font-semibold">{selected.label}</h2><p className="mt-1 text-xs text-slate-500">{selected.description}</p></div>
        <div className="flex items-center gap-3">
          {history.length > 0 && <span className="text-xs text-slate-600">{history.filter(item => item.feature === mode).length} saved in this mode</span>}
          {cid && <button onClick={() => void archive()} disabled={busy} className="inline-flex items-center gap-2 text-xs text-slate-500 hover:text-white disabled:opacity-40"><Archive size={14}/> Archive</button>}
          {cid && <button onClick={() => void removeConversation()} disabled={busy} className="inline-flex items-center gap-2 text-xs text-red-300/70 hover:text-red-200 disabled:opacity-40"><Trash2 size={14}/> Delete</button>}
        </div>
      </div>

      {contextMeta && mode === "tutor" && <div className="border-b border-[#d7ad35]/15 bg-[#d7ad35]/[.035] px-5 py-3 text-xs text-[#f2d477]">Lesson context attached · Learnora verifies your enrolment and retrieves the lesson from the course record.</div>}
      {quizActive && <div role="alert" className="border-b border-amber-400/20 bg-amber-400/[.06] px-5 py-3 text-sm text-amber-200">Tutor unavailable during quizzes. Submit the quiz before using Learnora AI again.</div>}

      <div
        ref={messagesRef}
        onScroll={event => {
          const element = event.currentTarget;
          shouldAutoScrollRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
        }}
        aria-live="polite"
        className="min-h-[340px] max-h-[560px] space-y-4 overflow-y-auto p-5 sm:p-7"
      >
        {messages.length ? messages.filter(message => message.role === "user" || Boolean(message.content)).map((message, index) => <div key={message.id || index} className={"max-w-3xl rounded-2xl p-4 text-sm leading-7 " + (message.role === "user" ? "ml-auto border border-[#d7ad35]/20 bg-[#d7ad35]/[.08] text-[#f2d477]" : "mr-auto border border-white/[.06] bg-black/20 text-slate-300")}>
          {message.content ? <MarkdownMessage content={message.content} removeSvg/> : null}
        </div>) : <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
          <selected.icon size={28} className="gold"/>
          <p className="mt-5 font-semibold">{selected.label}</p>
          <p className="mt-2 text-sm leading-6 text-slate-500">{mode === "summarise" ? "Paste the lesson text you want summarised. The assistant should only summarise material you provide." : "Tell Learnora what you are working on. You can ask follow-up questions as you go."}</p>
        </div>}
        {busy && !messages[messages.length - 1]?.content && <AIThinkingStatus/>}
        {err && <div role="alert" className="max-w-3xl rounded-xl border border-red-300/15 bg-red-300/[.04] p-3 text-sm text-red-200">
          <p>{err}</p>
          {interruptedRequest && !busy && <button type="button" onClick={() => {
            const recovery = interruptedRequest.partial
              ? ["Continue the answer below from exactly where it stopped. Do not repeat the completed part.", "Original learner question:", interruptedRequest.question, "Partial answer already shown:", interruptedRequest.partial].join("\n\n")
              : interruptedRequest.question;
            void ask(recovery, null, interruptedRequest.question);
          }} className="mt-2 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-100">
            {interruptedRequest.partial ? "Continue response" : "Try again"}
          </button>}
        </div>}
      </div>

      <form onSubmit={event => { event.preventDefault(); void ask(); }} className="border-t border-white/[.07] p-4 sm:p-5">
        <label htmlFor="ai-prompt" className="sr-only">Message Learnora AI</label>
        <div className="flex items-end gap-2">
          <textarea id="ai-prompt" disabled={quizActive} value={q} onChange={event => setQ(event.target.value)} onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!busy && q.trim()) void ask();
            }
          }} rows={3} className="min-h-20 min-w-0 flex-1 resize-y rounded-xl border border-white/10 bg-black/20 p-4 text-sm outline-none focus:border-[#d7ad35]/40 disabled:opacity-50" placeholder={selected.placeholder}/>
          {busy
            ? <button type="button" onClick={cancelResponse} aria-label="Cancel response" title="Cancel response" className="grid h-12 w-11 shrink-0 place-items-center rounded-xl border border-white/15 text-slate-300 hover:bg-white/[.05]"><X size={16}/></button>
            : <button type="submit" disabled={quizActive || !q.trim()} className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#d7ad35] px-4 font-semibold text-black disabled:opacity-50"><Send size={15}/>Send</button>}
        </div>
        <p className="mt-3 text-xs text-slate-600">Avoid sharing passwords, private personal information or confidential organisational data.</p>
      </form>
    </section>

    <div className="mt-5 flex items-start gap-3 rounded-xl border border-emerald-400/10 bg-emerald-400/[.03] p-4"><CheckCircle2 className="mt-0.5 shrink-0 text-emerald-300" size={17}/><p className="text-xs leading-6 text-slate-500">Use AI feedback as guidance. Skills, assessments and project evidence should be reviewed against appropriate criteria before being represented as verified.</p></div>
  </Shell>;
}
