"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Send, X } from "lucide-react";
import { askAIStream } from "../../lib/api/ai";
import MarkdownMessage from "../common/MarkdownMessage";
import AIThinkingStatus from "../common/AIThinkingStatus";

type ChatMessage = { role: "user" | "assistant"; content: string; courses?: any[] };
type InterruptedRequest = { question: string; partial: string };

export default function LearnerAssistant({ courses, goal, learning = [] }: { courses: any[]; goal?: string; learning?: any[] }) {
  const [open, setOpen] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: "Hi, I'm Pheonix, Learnora's AI assistant. What would you like help with today?" },
  ]);
  const [conversationId, setConversationId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [interruptedRequest, setInterruptedRequest] = useState<InterruptedRequest | null>(null);

  useEffect(() => {
    if (!open || !shouldAutoScrollRef.current) return;
    const container = messagesContainerRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [messages, busy, error, open]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function closeAssistant() {
    abortRef.current?.abort();
    abortRef.current = null;
    setOpen(false);
    setMessages(current => {
      const last = current[current.length - 1];
      return last?.role === "assistant" && !last.content ? current.slice(0, -1) : current;
    });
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

  async function send(value?: string, displayQuestion?: string | null, recoveryQuestion?: string) {
    const message = (value ?? draft).trim();
    const visibleQuestion = displayQuestion === undefined ? message : displayQuestion;
    if (!message || busy) return;

    setDraft("");
    setError("");
    setInterruptedRequest(null);
    shouldAutoScrollRef.current = true;

    if (/^(hi|hello|hey|hiya|good morning|good afternoon|good evening|howdy)[!.?,\s]*$/i.test(message)) {
      setMessages(current => [...current, ...(visibleQuestion ? [{ role: "user" as const, content: visibleQuestion }] : []), {
        role: "assistant",
        content: "Hi! I’m Pheonix. Welcome back to Learnora. What would you like help with today?",
      }]);
      return;
    }

    const needsLearningContext = /\b(course|catalogue|catalog|recommend|enrol|enroll|progress|study|learn|learning|plan|goal|finish|complete)\b/i.test(message);
    const catalogue = (needsLearningContext ? courses.slice(0, 12) : []).map(course => [
      `ID: ${course.id}`,
      `Course: ${course.title}`,
      course.level ? `Level: ${course.level}` : "",
      course.estimated_hours ? `Duration: ${course.estimated_hours} hours` : "",
      String(course.short_description || course.description || "").slice(0, 180),
      Array.isArray(course.settings?.topics) && course.settings.topics.length ? `Topics: ${course.settings.topics.slice(0, 5).join(", ")}` : "",
    ].filter(Boolean).join(" | ")).join("\n");
    const currentLearning = (needsLearningContext ? learning.slice(0, 8) : []).map(row => [
      `Course: ${row.course?.title || "Untitled course"}`,
      `Progress: ${Math.max(0, Math.min(100, Number(row.progress_percent) || 0))}%`,
      row.completed || row.enrolment?.status === "completed" ? "Status: completed" : "Status: in progress",
      row.next_item?.title ? `Next item: ${row.next_item.title}` : "",
    ].filter(Boolean).join(" | ")).join("\n");
    const prompt = [
      needsLearningContext && goal ? `Learner's stated goal: ${goal}` : "",
      needsLearningContext && currentLearning ? `Current enrolled learning:\n${currentLearning}` : "",
      needsLearningContext ? "Use only the published catalogue and enrolled-learning facts when the learner asks about courses, progress or study planning. Never invent course details. Do not volunteer unrelated learner history." : "Answer the learner’s actual question directly. Do not introduce course history, catalogue reviews, study plans or personal goals unless requested. Keep simple conversational replies brief.",
      needsLearningContext ? (catalogue ? `Published course catalogue:\n${catalogue}` : "The published course catalogue is currently empty.") : "",
      `Learner's message: ${message}`,
    ].filter(Boolean).join("\n\n");

    const controller = new AbortController();
    abortRef.current = controller;
    let streamedContent = "";
    setMessages(current => [...current, ...(visibleQuestion ? [{ role: "user" as const, content: visibleQuestion }] : []), {
      role: "assistant",
      content: "",
    }]);
    setBusy(true);

    try {
      const result = await askAIStream(
        prompt,
        "coach",
        conversationId,
        undefined,
        token => {
          streamedContent += token;
          setMessages(current => {
            const last = current[current.length - 1];
            if (last?.role !== "assistant") return current;
            return [...current.slice(0, -1), { ...last, content: last.content + token }];
          });
        },
        controller.signal,
        meta => { if (meta?.conversation_id) setConversationId(meta.conversation_id); },
      );
      setConversationId(result.conversation_id || conversationId);
      const response = streamedContent;
      const matches = courses.slice(0, 15).filter(course =>
        course.title && response.toLowerCase().includes(String(course.title).toLowerCase())
      ).slice(0, 3);
      setMessages(current => {
        const last = current[current.length - 1];
        return last?.role === "assistant"
          ? [...current.slice(0, -1), { ...last, courses: matches }]
          : current;
      });
    } catch (reason: any) {
      if (!controller.signal.aborted) {
        if (!streamedContent) {
          setMessages(current => {
            const last = current[current.length - 1];
            return last?.role === "assistant" && !last.content ? current.slice(0, -1) : current;
          });
        }
        setInterruptedRequest({ question: recoveryQuestion ?? message, partial: streamedContent });
        setError(streamedContent
          ? "The connection stopped before Pheonix finished. Your partial answer is still here."
          : reason?.message || "The assistant could not respond. Try again.");
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  }

  return <>
    {open && typeof document !== "undefined" && createPortal(<section className="learner-assistant-panel flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-2xl" role="dialog" aria-label="Pheonix AI assistant">
      <header className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <div className="flex items-center gap-2"><span className={"ai-bot " + (busy ? "is-thinking" : "")} aria-hidden="true"><span className="ai-bot-face"><i className="ai-bot-eye"/><i className="ai-bot-eye"/></span></span><div><h2 className="text-sm font-bold text-[var(--text-heading)]">Pheonix</h2><p className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]"><span className="size-1.5 rounded-full bg-[var(--success)]"/>{busy ? "Responding…" : "Ready to help"}</p></div></div>
        <button type="button" aria-label="Close assistant" onClick={closeAssistant} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-[var(--bg-soft)]"><X size={17}/></button>
      </header>
      <div
        ref={messagesContainerRef}
        onScroll={event => {
          const element = event.currentTarget;
          shouldAutoScrollRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
        }}
        className="flex flex-1 min-h-0 flex-col items-stretch gap-3 overflow-y-auto p-4"
        aria-live="polite"
      >
        {messages.filter(message => message.role === "user" || Boolean(message.content)).map((message, index) => <div key={index} className={"min-w-0 rounded-xl px-3 py-2.5 text-sm leading-6 break-words " + (message.role === "user" ? "self-end w-fit max-w-[85%] bg-[var(--primary)] text-[var(--on-primary)]" : "self-start w-full max-w-full bg-[var(--bg-soft)] text-[var(--text-body)]")}>
          {message.content && <MarkdownMessage content={message.content} removeSvg/>}
          {message.courses?.map(course => {
            const free = course.settings?.is_free === true || course.settings?.access_type === "free";
            const href = "/courses/" + encodeURIComponent(course.id) + (free ? "?enrol=1" : "");
            return <a key={course.id} href={href} className="mt-2 block font-semibold text-[var(--primary)] underline">{course.title} <span aria-hidden="true">→</span></a>;
          })}
        </div>)}
        {busy && !messages[messages.length - 1]?.content && <AIThinkingStatus/>}
        {error && <div role="alert" className="self-start max-w-full rounded-lg border border-[var(--border)] bg-[var(--bg-soft)] px-3 py-3 text-xs text-[var(--warning)]">
          <p>{error}</p>
          {interruptedRequest && !busy && <button type="button" onClick={() => {
            const recovery = interruptedRequest.partial
              ? ["Continue the answer below from exactly where it stopped. Do not repeat the completed part.", "Original learner question:", interruptedRequest.question, "Partial answer already shown:", interruptedRequest.partial].join("\n\n")
              : interruptedRequest.question;
            void send(recovery, null, interruptedRequest.question);
          }} className="mt-2 rounded-lg border border-[var(--border)] px-3 py-1.5 font-semibold text-[var(--text-heading)]">
            {interruptedRequest.partial ? "Continue response" : "Try again"}
          </button>}
        </div>}
        {messages.length === 1 && <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" onClick={() => void send("Plan my week using my enrolled courses and suggest realistic study sessions.")} className="rounded-full border border-[var(--border)] px-3 py-2 text-xs text-[var(--primary)]">Plan my week</button>
          <button type="button" onClick={() => void send("What should I finish first based on my enrolled courses and progress?")} className="rounded-full border border-[var(--border)] px-3 py-2 text-xs text-[var(--primary)]">What should I finish first?</button>
          <button type="button" onClick={() => void send("Recommend a course for my learning goal.")} className="rounded-full border border-[var(--border)] px-3 py-2 text-xs text-[var(--primary)]">Recommend a course</button>
        </div>}
      </div>
      <form onSubmit={event => { event.preventDefault(); void send(); }} className="flex items-end gap-2 border-t border-[var(--border)] p-3">
        <textarea value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!busy && draft.trim()) void send(); } }} aria-label="Message Pheonix" rows={3} maxLength={4000} placeholder="Ask anything…" className="max-h-40 min-h-16 flex-1 resize-y rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--text-body)] outline-none focus:border-[var(--primary)]"/>
        {busy
          ? <button type="button" onClick={cancelResponse} aria-label="Cancel response" title="Cancel response" className="grid size-9 shrink-0 place-items-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--bg-soft)]"><X size={15}/></button>
          : <button type="submit" disabled={!draft.trim()} aria-label="Send message" className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--primary)] text-[var(--on-primary)] disabled:opacity-40"><Send size={15}/></button>}
      </form>
    </section>, document.body)}
    <button id="aib" type="button" onClick={() => setOpen(value => !value)} aria-label={open ? "Close Pheonix" : "Open Pheonix AI assistant"} aria-expanded={open} className={"grid size-10 place-items-center rounded-lg border border-[var(--border)] transition " + (open ? "bg-[var(--primary-tint)] text-[var(--primary)]" : "bg-[var(--card)] text-[var(--text-body)] hover:bg-[var(--bg-soft)]")}>
      {open ? <X size={19}/> : <span className="ai-bot" aria-hidden="true"><span className="ai-bot-face"><i className="ai-bot-eye"/><i className="ai-bot-eye"/></span></span>}
    </button>
  </>;
}
