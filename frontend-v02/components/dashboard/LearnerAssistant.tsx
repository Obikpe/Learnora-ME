"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Send, X } from "lucide-react";
import { askAI } from "../../lib/api/ai";



function renderInline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    return part;
  });
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.replace(/\r/g, "").split("\n");
  const blocks: React.ReactNode[] = [];
  let paragraph: string[] = [];
  let items: string[] = [];
  let ordered = false;
  const flushParagraph = () => { if (paragraph.length) { blocks.push(<p key={blocks.length} className="mb-2 last:mb-0">{renderInline(paragraph.join(" "))}</p>); paragraph = []; } };
  const flushList = () => { if (items.length) { const children = items.map((item, index) => <li key={index}>{renderInline(item)}</li>); blocks.push(ordered ? <ol key={blocks.length} className="mb-2 list-decimal space-y-1 pl-5">{children}</ol> : <ul key={blocks.length} className="mb-2 list-disc space-y-1 pl-5">{children}</ul>); items = []; } };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { flushParagraph(); flushList(); continue; }
    const heading = line.match(/^#{1,3}\s+(.+)$/);
    const bullet = line.match(/^(?:[-*•])\s+(.+)$/);
    const number = line.match(/^\d+[.)]\s+(.+)$/);
    if (heading) { flushParagraph(); flushList(); blocks.push(<p key={blocks.length} className="mb-2 font-semibold">{renderInline(heading[1])}</p>); continue; }
    if (bullet || number) { flushParagraph(); if (items.length && ordered !== Boolean(number)) flushList(); ordered = Boolean(number); items.push((bullet || number)![1]); continue; }
    flushList(); paragraph.push(line);
  }
  flushParagraph(); flushList();
  return <div className="space-y-1">{blocks}</div>;
}

type ChatMessage = { role: "user" | "assistant"; content: string; courses?: any[] };

export default function LearnerAssistant({ courses, goal, learning = [] }: { courses: any[]; goal?: string; learning?: any[] }) {
  const [open, setOpen] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: "Hi, I'm Pheonix, Learnora's AI assistant. What would you like help with today?" },
  ]);
  const [conversationId, setConversationId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
  }, [messages, busy, error, open]);

  async function send(value?: string) {
    const message = (value ?? draft).trim();
    if (!message || busy) return;
    setDraft("");
    setError("");
    setMessages(current => [...current, { role: "user", content: message }]);

    if (/^(hi|hello|hey|hiya|good morning|good afternoon|good evening|howdy)[!.?,\s]*$/i.test(message)) {
      setMessages(current => [...current, { role: "assistant", content: "Hi! I’m Pheonix. Welcome back to Learnora. What would you like help with today?" }]);
      return;
    }

    setBusy(true);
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
    try {
      const result = await askAI(prompt, "coach", conversationId);
      setConversationId(result.conversation_id || conversationId);
      const response = result.content || result.message || "I couldn't generate a response just now.";
      const matches = courses.slice(0, 15).filter(course => course.title && response.toLowerCase().includes(String(course.title).toLowerCase())).slice(0, 3);
      setMessages(current => [...current, { role: "assistant", content: response, courses: matches }]);
    } catch (e: any) {
      setError(e?.message || "The assistant could not respond. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    {open && typeof document !== "undefined" && createPortal(<section className="learner-assistant-panel flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-2xl" role="dialog" aria-label="Pheonix AI assistant">
      <header className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <div className="flex items-center gap-2"><span className={"ai-bot " + (busy ? "is-thinking" : "")} aria-hidden="true"><span className="ai-bot-face"><i className="ai-bot-eye"/><i className="ai-bot-eye"/></span></span><div><h2 className="text-sm font-bold text-[var(--text-heading)]">Pheonix</h2><p className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]"><span className="size-1.5 rounded-full bg-[var(--success)]"/>{busy ? "Thinking through your question" : "Ready to help"}</p></div></div>
        <button type="button" aria-label="Close assistant" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-lg hover:bg-[var(--bg-soft)]"><X size={17}/></button>
      </header>
      <div ref={messagesContainerRef} className="flex-1 space-y-3 overflow-y-auto p-4 scroll-smooth" aria-live="polite">
        {messages.map((message, index) => <div key={index} className={"max-w-[90%] rounded-xl px-3 py-2.5 text-sm leading-6 " + (message.role === "user" ? "ml-auto bg-[var(--primary)] text-[var(--on-primary)]" : "bg-[var(--bg-soft)] text-[var(--text-body)]")}><FormattedMessage content={message.content}/>{message.courses?.map(course => { const free = course.settings?.is_free === true || course.settings?.access_type === "free"; const href = "/courses/" + encodeURIComponent(course.id) + (free ? "?enrol=1" : ""); return <a key={course.id} href={href} className="mt-2 block font-semibold text-[var(--primary)] underline">{course.title} <span aria-hidden="true">→</span></a>; })}</div>)}
        {busy && <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]" role="status" aria-label="Pheonix is thinking"><span className="ai-bot is-thinking size-7"><span className="ai-bot-face"><i className="ai-bot-eye"/><i className="ai-bot-eye"/></span></span><span>Thinking <span className="ai-thinking-dots"><i/><i/><i/></span></span></div>}
        {error && <p role="alert" className="text-xs text-[var(--warning)]">{error}</p>}
        {messages.length === 1 && <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" onClick={() => void send("Plan my week using my enrolled courses and suggest realistic study sessions.")} className="rounded-full border border-[var(--border)] px-3 py-2 text-xs text-[var(--primary)]">Plan my week</button>
          <button type="button" onClick={() => void send("What should I finish first based on my enrolled courses and progress?")} className="rounded-full border border-[var(--border)] px-3 py-2 text-xs text-[var(--primary)]">What should I finish first?</button>
          <button type="button" onClick={() => void send("Recommend a course for my learning goal.")} className="rounded-full border border-[var(--border)] px-3 py-2 text-xs text-[var(--primary)]">Recommend a course</button>
        </div>}
      </div>
      <form onSubmit={event => { event.preventDefault(); void send(); }} className="flex items-end gap-2 border-t border-[var(--border)] p-3">
        <textarea value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!busy && draft.trim()) void send(); } }} aria-label="Message Pheonix" rows={2} maxLength={4000} placeholder="Ask anything… (Enter to send, Shift+Enter for a new line)" className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--text-body)] outline-none focus:border-[var(--primary)]"/>
        <button type="submit" disabled={!draft.trim() || busy} aria-label="Send message" className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--primary)] text-[var(--on-primary)] disabled:opacity-40"><Send size={16}/></button>
      </form>
    </section>, document.body)}
    <button id="aib" type="button" onClick={() => setOpen(value => !value)} aria-label={open ? "Close Pheonix" : "Open Pheonix AI assistant"} aria-expanded={open} className={"grid size-10 place-items-center rounded-lg border border-[var(--border)] transition " + (open ? "bg-[var(--primary-tint)] text-[var(--primary)]" : "bg-[var(--card)] text-[var(--text-body)] hover:bg-[var(--bg-soft)]")}>
      {open ? <X size={19}/> : <span className="ai-bot" aria-hidden="true"><span className="ai-bot-face"><i className="ai-bot-eye"/><i className="ai-bot-eye"/></span></span>}
    </button>
  </>;
}
