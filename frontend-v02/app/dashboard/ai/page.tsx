"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BrainCircuit, CheckCircle2, MessageSquarePlus, Send, X } from "lucide-react";
import Shell from "../../../components/dashboard/Shell";
import { askAIStream, conversation, conversations } from "../../../lib/api/ai";
import { isQuizActiveInThisTab } from "../../../lib/quiz-session";
import AIThinkingStatus from "../../../components/common/AIThinkingStatus";
import MarkdownMessage from "../../../components/common/MarkdownMessage";

type InterruptedRequest = { question: string; partial: string };

export default function AIPage() {
  const [q, setQ] = useState("");
  const [messages, setMessages] = useState<any[]>([]);
  const [cid, setCid] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [contextMeta, setContextMeta] = useState<any>(null);
  const [quizActive, setQuizActive] = useState(false);
  const [interruptedRequest, setInterruptedRequest] = useState<InterruptedRequest | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);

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
      try {
        const result = await conversations();
        if (!active || hasContext) return;
        const latestConversation = (result.conversations || []).find((item: any) => item.feature === "tutor");
        if (!latestConversation) return;
        const detail = await conversation(latestConversation.id);
        if (!active) return;
        setCid(latestConversation.id);
        setMessages(detail.messages || []);
      } catch {
        // Chat remains available even if transcript restoration is temporarily unavailable.
      }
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
      setErr("Pheonix is unavailable while a graded assessment is active. Submit the assessment before using AI chat.");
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
        "tutor",
        cid,
        contextMeta || undefined,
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
          : reason?.message || "Pheonix could not respond. Please try again.");
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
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

  return <Shell active="ai">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="mt-3 font-display text-4xl sm:text-5xl">Pheonix</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Your Learnora AI assistant. Ask questions, learn concepts, generate practice quizzes, plan your learning, summarise material or get help with projects — all in one chat.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/dashboard/ai/memory" className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#0e1319] px-3 py-3 text-xs text-slate-300 hover:border-[#d7ad35]/30"><BrainCircuit size={15} className="gold"/> Manage memory</Link>
        <button type="button" onClick={startNewConversation} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-[#d7ad35] px-3 py-3 text-xs font-semibold text-black disabled:opacity-50"><MessageSquarePlus size={15}/> New chat</button>
      </div>
    </div>

    <section className="mt-7 overflow-hidden rounded-3xl border border-white/[.07] bg-[#0e1319]">
      <div className="flex items-center justify-between gap-3 border-b border-white/[.07] px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold">AI chat</h2>
          <p className="mt-1 text-xs text-slate-500">One assistant for your learning and practice.</p>
        </div>
        <span className="rounded-full border border-[#d7ad35]/20 bg-[#d7ad35]/[.06] px-3 py-1 text-[11px] text-[#e4bd50]">Pheonix</span>
      </div>

      {contextMeta && <div className="border-b border-[#d7ad35]/15 bg-[#d7ad35]/[.035] px-5 py-3 text-xs text-[#f2d477]">Lesson context attached · Pheonix can use the published lesson and your authorised learning context.</div>}
      {quizActive && <div role="alert" className="border-b border-amber-400/20 bg-amber-400/[.06] px-5 py-3 text-sm text-amber-200">AI chat is paused while a graded assessment is active. Submit the assessment before returning to Pheonix.</div>}

      <div
        ref={messagesRef}
        onScroll={event => {
          const element = event.currentTarget;
          shouldAutoScrollRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
        }}
        aria-live="polite"
        className="min-h-[380px] max-h-[620px] space-y-4 overflow-y-auto p-5 sm:p-7"
      >
        {messages.length ? messages.filter(message => message.role === "user" || Boolean(message.content)).map((message, index) => <div key={message.id || index} className={"max-w-3xl rounded-2xl p-4 text-sm leading-7 " + (message.role === "user" ? "ml-auto border border-[#d7ad35]/20 bg-[#d7ad35]/[.08] text-[#f2d477]" : "mr-auto border border-white/[.06] bg-black/20 text-slate-300")}>
          {message.content ? <MarkdownMessage content={message.content} removeSvg/> : null}
        </div>) : <div className="mx-auto flex max-w-xl flex-col items-center py-20 text-center">
          <span className="grid size-14 place-items-center rounded-2xl border border-[#d7ad35]/20 bg-[#d7ad35]/[.07]"><BrainCircuit size={27} className="gold"/></span>
          <p className="mt-5 text-lg font-semibold">Hi, I&apos;m Pheonix.</p>
          <p className="mt-2 text-sm leading-6 text-slate-500">What would you like to work on today? Ask me to explain a concept, create a practice quiz, help plan your studies, summarise notes or guide a project. You can move naturally from one task to another in this same chat.</p>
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
        <label htmlFor="ai-prompt" className="sr-only">Message Pheonix</label>
        <div className="flex items-end gap-2">
          <textarea id="ai-prompt" disabled={quizActive} value={q} onChange={event => setQ(event.target.value)} onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!busy && q.trim()) void ask();
            }
          }} rows={3} className="min-h-20 min-w-0 flex-1 resize-y rounded-xl border border-white/10 bg-black/20 p-4 text-sm outline-none focus:border-[#d7ad35]/40 disabled:opacity-50" placeholder="Ask Pheonix anything about your learning..."/>
          {busy
            ? <button type="button" onClick={cancelResponse} aria-label="Cancel response" title="Cancel response" className="grid h-12 w-11 shrink-0 place-items-center rounded-xl border border-white/15 text-slate-300 hover:bg-white/[.05]"><X size={16}/></button>
            : <button type="submit" disabled={quizActive || !q.trim()} className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#d7ad35] px-4 font-semibold text-black disabled:opacity-50"><Send size={15}/>Send</button>}
        </div>
        <p className="mt-3 text-xs text-slate-600">Avoid sharing passwords, private personal information or confidential organisational data. Shift + Enter adds a new line.</p>
      </form>
    </section>

    <div className="mt-5 flex items-start gap-3 rounded-xl border border-emerald-400/10 bg-emerald-400/[.03] p-4"><CheckCircle2 className="mt-0.5 shrink-0 text-emerald-300" size={17}/><p className="text-xs leading-6 text-slate-500">Use AI feedback as guidance. Official assessments and verified learning progress continue to follow Learnora&apos;s assessment rules.</p></div>
  </Shell>;
}
