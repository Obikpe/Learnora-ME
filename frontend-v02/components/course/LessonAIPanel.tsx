"use client";

import { useEffect, useRef, useState } from "react";
import { X, Send, Sparkles } from "lucide-react";
import { askAIStream, conversation } from "../../lib/api/ai";
import MarkdownMessage from "../common/MarkdownMessage";
import AIThinkingStatus from "../common/AIThinkingStatus";

type Props = {
  courseId: string;
  lessonId: string;
  lessonTitle: string;
  notes: string;
  onClose: () => void;
};

type ChatMessage = { role: "user" | "assistant"; content: string };
type InterruptedRequest = { question: string; partial: string };

function removeRepeatedLessonHeading(content: string, lessonTitle: string) {
  const lines = content.split("\n");
  const firstContentLine = lines.findIndex(line => line.trim());
  if (firstContentLine < 0 || !lessonTitle.trim()) return content;
  const heading = lines[firstContentLine]
    .trim()
    .replace(/^#{1,6}\s*/, "")
    .replace(/[\*_\x60]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase();
  const expected = lessonTitle.trim().replace(/\s+/g, " ").toLocaleLowerCase();
  if (heading !== expected) return content;
  lines.splice(firstContentLine, 1);
  while (lines[firstContentLine] !== undefined && !lines[firstContentLine].trim()) {
    lines.splice(firstContentLine, 1);
  }
  return lines.join("\n").trimStart();
}

function quickReply(message: string): string | null {
  const normalised = message
    .trim()
    .toLocaleLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const greetings = new Set([
    "hi", "hello", "hey", "hiya", "hello there", "hi there", "hey there",
    "good morning", "good afternoon", "good evening",
  ]);
  if (greetings.has(normalised)) {
    return "Hi! I'm Pheonix, Learnora's AI assistant. What would you like to learn or work through today?";
  }

  if (new Set([
    "who are you", "what is your name", "whats your name",
    "what's your name", "who am i talking to", "are you pheonix",
  ]).has(normalised)) {
    return "I'm Pheonix, Learnora's AI assistant. I can help explain the ideas in your lesson, work through examples, give hints and help you check your understanding.";
  }

  if (new Set([
    "what can you do", "how can you help", "how can you help me",
    "what do you do", "what are you able to do",
  ]).has(normalised)) {
    return "I can explain lesson concepts in simpler terms, walk through examples step by step, give you hints, help you practise, and check your reasoning. Ask me about anything in this lesson.";
  }

  if (new Set(["are you human", "are you a person", "are you an ai", "are you ai"]).has(normalised)) {
    return "I'm an AI assistant called Pheonix, built into Learnora. I'm not a human, but I can help you understand your lessons and practise what you're learning.";
  }

  return null;
}

export default function LessonAIPanel({ courseId, lessonId, lessonTitle, notes, onClose }: Props) {
  const [prompt, setPrompt] = useState("");
  const messagesRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [restoring, setRestoring] = useState(true);
  const conversationStorageKey = "learnora_lesson_ai_conversation:" + encodeURIComponent(courseId) + ":" + encodeURIComponent(lessonId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [interruptedRequest, setInterruptedRequest] = useState<InterruptedRequest | null>(null);

  useEffect(() => {
    const container = messagesRef.current;
    if (container && shouldAutoScrollRef.current) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, busy, error]);

  useEffect(() => {
    let active = true;
    setMessages([]);
    setConversationId(undefined);
    setRestoring(true);
    let savedId = "";
    try { savedId = sessionStorage.getItem(conversationStorageKey) || ""; } catch {}
    if (!savedId) {
      setRestoring(false);
      return () => { active = false; };
    }
    conversation(savedId).then(result => {
      if (!active) return;
      const record = result?.conversation;
      if (!record || record.feature !== "tutor" || record.status !== "active") {
        try { sessionStorage.removeItem(conversationStorageKey); } catch {}
        return;
      }
      const restoredMessages = (Array.isArray(result.messages) ? result.messages : [])
        .filter((item: any) => ["user", "assistant"].includes(item?.role) && typeof item?.content === "string")
        .map((item: any) => ({ role: item.role as "user" | "assistant", content: item.content }));
      setConversationId(savedId);
      setMessages(restoredMessages);
    }).catch((cause: any) => {
      if (!active) return;
      if ([403, 404, 409].includes(Number(cause?.status))) {
        try { sessionStorage.removeItem(conversationStorageKey); } catch {}
      }
    }).finally(() => {
      if (active) setRestoring(false);
    });
    return () => { active = false; };
  }, [conversationStorageKey]);

  useEffect(() => () => abortRef.current?.abort(), []);

  function closePanel() {
    abortRef.current?.abort();
    abortRef.current = null;
    onClose();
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

  async function send(event?: any, overrideQuestion?: string, displayQuestion?: string | null, recoveryQuestion?: string) {
    event?.preventDefault?.();
    const question = (overrideQuestion ?? prompt).trim();
    const visibleQuestion = displayQuestion === undefined ? question : displayQuestion;
    if (!question || busy || restoring) return;

    const immediateReply = quickReply(question);
    shouldAutoScrollRef.current = true;
    setPrompt("");
    setError("");
    setInterruptedRequest(null);

    if (immediateReply) {
      setMessages(old => [
        ...old,
        ...(visibleQuestion ? [{ role: "user" as const, content: visibleQuestion }] : []),
        { role: "assistant", content: immediateReply },
      ]);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setMessages(old => [
      ...old,
      ...(visibleQuestion ? [{ role: "user" as const, content: visibleQuestion }] : []),
      { role: "assistant", content: "" },
    ]);
    setBusy(true);

    const learnerNotes = notes.trim()
      ? "My current lesson notes (may include unsaved edits):\n" + notes.slice(0, 2500) + "\n\n"
      : "";

    let streamedContent = "";
    try {
      const result = await askAIStream(
        learnerNotes + question,
        "tutor",
        conversationId,
        { course_id: courseId, lesson_id: lessonId },
        token => {
          streamedContent += token;
          setMessages(old => {
            const last = old[old.length - 1];
            if (!last || last.role !== "assistant") return old;
            return [...old.slice(0, -1), { ...last, content: last.content + token }];
          });
        },
        controller.signal,
        meta => {
          if (meta?.conversation_id) {
            setConversationId(meta.conversation_id);
            try { sessionStorage.setItem(conversationStorageKey, meta.conversation_id); } catch {}
          }
        },
      );
      const completedConversationId = result.conversation_id || conversationId;
      setConversationId(completedConversationId);
      if (completedConversationId) {
        try { sessionStorage.setItem(conversationStorageKey, completedConversationId); } catch {}
      }
    } catch (e: any) {
      if (!controller.signal.aborted) {
        const partial = streamedContent;
        if (!partial) {
          setMessages(old => {
            const last = old[old.length - 1];
            return last?.role === "assistant" && !last.content ? old.slice(0, -1) : old;
          });
        }
        setInterruptedRequest({
          question: recoveryQuestion ?? question,
          partial,
        });
        setError(
          partial
            ? "Pheonix couldn’t finish that answer. The text received so far is still here."
            : (e?.message || "Pheonix couldn’t finish that answer. Your message is still here. Please try again.")
        );
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  }

  const waitingForFirstToken = busy && messages[messages.length - 1]?.role === "assistant"
    && !messages[messages.length - 1]?.content;

  return (
    <aside
      aria-label="Lesson AI assistant"
      className="lesson-ai-panel fixed inset-x-0 bottom-0 z-[70] flex h-[min(68dvh,36rem)] min-h-[18rem] min-w-0 w-full flex-col rounded-t-2xl rounded-b-none border border-[var(--border)] bg-[var(--card)] pb-[env(safe-area-inset-bottom)] shadow-2xl xl:sticky xl:inset-auto xl:bottom-auto xl:top-[5.5rem] xl:z-auto xl:h-[calc(100vh-6.5rem)] xl:min-h-[34rem] xl:rounded-xl xl:pb-0"
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--primary-tint)] text-[var(--primary)]">
            <Sparkles size={18} />
          </span>
          <h2 className="text-sm font-bold text-[var(--text-heading)]">Ask about this lesson</h2>
        </div>
        <button
          type="button"
          onClick={closePanel}
          aria-label="Close AI assistant"
          className="grid size-8 shrink-0 place-items-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--bg-soft)]"
        >
          <X size={17} />
        </button>
      </header>

      <div
        ref={messagesRef}
        onScroll={event => {
          const element = event.currentTarget;
          shouldAutoScrollRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
        }}
        className="flex min-h-0 flex-1 flex-col items-stretch gap-3 overflow-y-auto p-4"
        aria-live="polite"
      >
        {restoring && <p className="px-2 py-2 text-xs text-[var(--text-muted)]">Restoring your lesson conversation…</p>}
        {!restoring && !messages.length && (
          <p className="rounded-xl border border-[var(--border)] p-4 text-sm leading-6 text-[var(--text-muted)]">
            Ask for an explanation, an example, or a hint.
          </p>
        )}

        {messages.map((message, index) => {
          if (message.role === "assistant" && !message.content) return null;
          return (
          <div
            key={index}
            className={
              "min-w-0 break-words rounded-xl text-sm leading-6 " +
              (message.role === "user"
                ? "self-end w-fit max-w-[88%] bg-[var(--primary-tint)] px-3 py-2.5 text-[var(--text-heading)]"
                : "self-start w-full max-w-full bg-[var(--bg-soft)] px-3 py-3 text-[var(--text-body)]")
            }
          >
            {message.content ? (
              <MarkdownMessage content={message.role === "assistant" ? removeRepeatedLessonHeading(message.content, lessonTitle) : message.content} removeSvg />
            ) : null}
          </div>
          );
        })}

        {waitingForFirstToken && <AIThinkingStatus context="lesson" />}
        {error && (
          <div role="alert" className="rounded-lg border border-[var(--error)]/20 bg-[var(--bg-soft)] px-3 py-3">
            <p className="text-xs leading-5 text-[var(--error)]">{error}</p>
            {interruptedRequest && !busy && (
              <button
                type="button"
                onClick={() => {
                  const recovery = interruptedRequest.partial
                    ? [
                        "Continue the answer below from exactly where it stopped. Do not repeat the completed part. If a point is unclear, explain it briefly before continuing.",
                        "Original learner question:",
                        interruptedRequest.question,
                        "Partial answer already shown to the learner:",
                        interruptedRequest.partial,
                      ].join("\n\n")
                    : interruptedRequest.question;
                  void send(
                    undefined,
                    recovery,
                    null,
                    interruptedRequest.question,
                  );
                }}
                className="mt-2 inline-flex items-center rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--text-heading)] hover:bg-[var(--card)]"
              >
                {interruptedRequest.partial ? "Continue response" : "Try again"}
              </button>
            )}
          </div>
        )}
      </div>

      <form onSubmit={send} className="shrink-0 border-t border-[var(--border)] p-3">
        <div className="flex items-end gap-2">
          <textarea
            value={prompt}
            onChange={event => setPrompt(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (!busy && prompt.trim()) void send();
              }
            }}
            rows={3}
            maxLength={4000}
            placeholder="Ask a question about what you’re learning…"
            aria-label="Message Learnora AI"
            className="max-h-40 min-h-20 min-w-0 flex-1 resize-y rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-sm leading-5 text-[var(--text-body)] outline-none focus:border-[var(--primary)]"
          />
          {busy ? (
            <button
              type="button"
              onClick={cancelResponse}
              aria-label="Cancel response"
              title="Cancel response"
              className="grid size-9 shrink-0 place-items-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--bg-soft)]"
            >
              <X size={15} />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!prompt.trim() || restoring}
              aria-label="Send message"
              title="Send message"
              className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--primary)] text-[var(--on-primary)] disabled:opacity-50"
            >
              <Send size={15} />
            </button>
          )}
        </div>
        <p className="mt-2 px-1 text-[10px] text-[var(--text-muted)]">Enter to send · Shift+Enter for a new line</p>
      </form>
    </aside>
  );
}
