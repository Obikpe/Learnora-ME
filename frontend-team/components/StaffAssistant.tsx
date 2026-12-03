"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ArrowUp, Bot, LoaderCircle, MessageCircle, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import { staffAssistantAsk } from "../lib/api";
import { getStaffAssistantContext, subscribeStaffAssistantContext } from "../lib/staff-assistant-context";

type Turn = { role: "user" | "assistant"; content: string };

function formatContextTime(value: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function renderInline(text: string) {
  const codeMarker = String.fromCharCode(96);
  return text.split(/(\*\*[^*]+\*\*|\x60[^\x60]+\x60)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index} className="font-semibold text-slate-50">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith(codeMarker) && part.endsWith(codeMarker)) {
      return <code key={index} className="rounded bg-black/25 px-1 py-0.5 font-mono text-[.92em] text-[var(--gold2)]">{part.slice(1, -1)}</code>;
    }
    return <span key={index}>{part}</span>;
  });
}

function AssistantReport({ content }: { content: string }) {
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let listKind: "ul" | "ol" | null = null;
  const flushList = () => {
    if (!listKind || !listItems.length) return;
    const items = listItems;
    const kind = listKind;
    const className = kind === "ul"
      ? "list-disc space-y-1 pl-5 marker:text-[var(--gold2)]"
      : "list-decimal space-y-1 pl-5 marker:text-[var(--gold2)]";
    const children = items.map((item, index) => <li key={index}>{renderInline(item)}</li>);
    blocks.push(kind === "ul"
      ? <ul key={blocks.length} className={className}>{children}</ul>
      : <ol key={blocks.length} className={className}>{children}</ol>);
    listItems = [];
    listKind = null;
  };

  content.split("\n").forEach(line => {
    const bullet = line.match(/^\s*[-*]\s+(.+)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (bullet || numbered) {
      const nextKind = bullet ? "ul" : "ol";
      if (listKind && listKind !== nextKind) flushList();
      listKind = nextKind;
      listItems.push((bullet || numbered)![1]);
      return;
    }
    flushList();
    if (!line.trim()) {
      blocks.push(<div key={blocks.length} className="h-1" />);
      return;
    }
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      blocks.push(<h3 key={blocks.length} className="pt-1 text-sm font-semibold text-white">{renderInline(heading[2])}</h3>);
      return;
    }
    if (line.startsWith("> ")) {
      blocks.push(<blockquote key={blocks.length} className="border-l-2 border-[var(--gold)]/40 pl-3 text-slate-400">{renderInline(line.slice(2))}</blockquote>);
      return;
    }
    blocks.push(<p key={blocks.length}>{renderInline(line)}</p>);
  });
  flushList();
  return <div className="space-y-2 text-xs leading-6">{blocks}</div>;
}

const pageTitles: Record<string, string> = {
  "/": "Command centre",
  "/course-studio": "AI Course Studio",
  "/production-queue": "Production queue",
  "/courses": "Course library",
  "/tracks": "Learning tracks",
  "/content": "Lesson content",
  "/projects": "Practice Lab",
  "/assessments": "Assessments",
  "/staff": "People and access",
  "/departments": "Departments",
  "/teams": "Internal teams",
  "/organisations": "Organisation workspace",
  "/learners": "Learners",
  "/creators": "Creators",
  "/commerce": "Commerce",
  "/analytics": "Platform analytics",
  "/ai-operations": "AI operations",
  "/certificates": "Certificates",
  "/notifications": "Notifications",
  "/super-admin": "Platform administration",
};

export default function StaffAssistant() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [context, setContext] = useState(getStaffAssistantContext());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [contextSource, setContextSource] = useState("");
  const [contextUpdatedAt, setContextUpdatedAt] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const title = useMemo(() => {
    const sectionPath = "/" + pathname.split("/").filter(Boolean)[0];
    const raw = pageTitles[pathname] || pageTitles[sectionPath] || sectionPath;
    return raw === "/" ? "Command centre" : raw.replaceAll("-", " ").replace(/\b\w/g, character => character.toUpperCase());
  }, [pathname]);
  const pageKey = pathname === "/" ? "overview" : pathname.replace(/^\//, "").split("/")[0] || "overview";

  useEffect(() => {
    if (pathname === "/login" || pathname === "/forgot-password") setOpen(false);
  }, [pathname]);

  useEffect(() => subscribeStaffAssistantContext(setContext), []);

  useEffect(() => {
    setContextSource("");
    setContextUpdatedAt("");
  }, [pathname]);

  const autoBriefedPath = useRef("");

  useEffect(() => {
    if (pathname === "/login" || pathname === "/forgot-password" || autoBriefedPath.current === pathname) return;
    autoBriefedPath.current = pathname;
    let active = true;
    setOpen(true);
    setBusy(true);
    setError("");
    setContextSource("");
    setContextUpdatedAt("");
    staffAssistantAsk({
      message: "Give me a concise live briefing for this workspace page. Explain the most important current operational signals available to my role, anything that needs attention, and the next useful action. Use only the permission-checked server snapshot and clearly identify unavailable or sampled data. If this page has no verified snapshot, say so and explain what you can and cannot infer. Do not invent figures or claim to have monitored events in real time.",
      page_key: pageKey,
      page_title: title,
      history: [],
    }).then(result => {
      if (!active) return;
      setContextSource(result.context_source || "");
      setContextUpdatedAt(result.context_updated_at || "");
      setTurns(current => [...current, {
        role: "assistant",
        content: result.content || "I could not prepare a page briefing. You can ask me about this workspace.",
      }]);
      if (result.fallback_used) setError("The live AI provider is unavailable. This is limited fallback guidance, not a live model briefing.");
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Pheonix could not prepare the page briefing.");
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [pathname, pageKey, title]);

  useEffect(() => {
    const openAssistant = () => setOpen(true);
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("learnora:open-assistant", openAssistant);
    window.addEventListener("keydown", onShortcut);
    return () => {
      window.removeEventListener("learnora:open-assistant", openAssistant);
      window.removeEventListener("keydown", onShortcut);
    };
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, busy, open]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    const nextTurns = [...turns, { role: "user" as const, content: message }];
    setTurns(nextTurns);
    setDraft("");
    setError("");
    setBusy(true);
    try {
      const result = await staffAssistantAsk({
        message,
        page_key: pageKey,
        page_title: title,
        page_context: context.title === title ? context.summary : "",
        history: turns.slice(-8),
      });
      setContextSource(result.context_source || "");
      setContextUpdatedAt(result.context_updated_at || "");
      setTurns(current => [...current, {
        role: "assistant",
        content: result.content || "I could not prepare a response. Please try again.",
      }]);
      if (result.fallback_used) {
        setError("AI provider is currently unavailable; this response is limited guidance, not a live model analysis.");
      }
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Pheonix could not respond. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(draft);
  }

  if (pathname === "/login" || pathname === "/forgot-password") return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-label={open ? "Close Pheonix AI copilot" : "Open Pheonix AI copilot"}
        aria-expanded={open}
        className="fixed bottom-5 right-5 z-[70] inline-flex min-h-12 items-center gap-2.5 rounded-full border border-[var(--gold)]/40 bg-[#171b20] px-4 text-sm font-semibold text-white shadow-[0_18px_55px_rgba(0,0,0,.45)] transition hover:border-[var(--gold2)] hover:bg-[#20262d] focus-visible:outline-offset-4"
      >
        <span className="grid size-7 place-items-center rounded-full bg-[var(--gold)] text-[#17140e]"><Sparkles size={15} /></span>
        <span>Pheonix AI</span>
        <span className="size-1.5 rounded-full bg-[var(--gold2)]" />
      </button>

      {open && (
        <section
          aria-label="Pheonix AI staff copilot"
          className="fixed inset-x-3 bottom-[5.2rem] z-[70] flex max-h-[min(720px,calc(100dvh-7rem))] flex-col overflow-hidden rounded-2xl border border-white/[.12] bg-[#10151b] shadow-[0_28px_90px_rgba(0,0,0,.65)] sm:inset-x-auto sm:right-5 sm:w-[min(440px,calc(100vw-2.5rem))]"
        >
          <header className="flex items-center justify-between border-b border-white/[.08] bg-[#151c23] px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--gold)]/25 bg-[var(--gold)]/[.09] text-[var(--gold2)]"><Bot size={19} /></div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">Pheonix <span className="font-normal text-[var(--gold2)]">· Teams AI</span></p>
                <p className="mt-0.5 truncate text-[10px] text-slate-500">Workspace copilot · {title}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => void send("Refresh the operational briefing for this page using the latest permission-checked server snapshot. Compare it with the previous briefing where possible, identify what changed only when the evidence supports that comparison, and state the time of the current snapshot.")} disabled={busy} aria-label="Refresh workspace briefing" title="Refresh workspace briefing" className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-white/[.06] hover:text-[var(--gold2)] disabled:opacity-40"><RefreshCw size={15} className={busy ? "animate-spin" : ""} /></button>
              <button type="button" onClick={() => setTurns([])} aria-label="Clear conversation" title="Clear conversation" className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-white/[.06] hover:text-slate-200"><Trash2 size={15} /></button>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close copilot" className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-white/[.06] hover:text-white"><X size={17} /></button>
            </div>
          </header>

          <div ref={scrollRef} className="min-h-64 flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {turns.length === 0 && (
              <div className="py-3">
                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--gold)]/20 bg-[var(--gold)]/[.05] px-3 py-1.5 text-[10px] text-[var(--gold2)]"><Sparkles size={11} /> Context-aware workspace assistant</div>
                <h2 className="font-display text-2xl text-white">What should we look at?</h2>
                <p className="mt-2 text-xs leading-6 text-slate-400">I can explain the current workspace, interpret the page summary, prepare an operational briefing, identify gaps and recommend what to investigate next.</p>
                <div className="mt-5 grid gap-2">
                  {[
                    "Prepare an operations report from this page.",
                    "What should I pay attention to here?",
                    "Explain the next steps in this workflow.",
                  ].map(prompt => <button key={prompt} type="button" onClick={() => void send(prompt)} className="flex min-h-10 items-center justify-between rounded-lg border border-white/[.08] px-3 text-left text-xs text-slate-300 transition hover:border-[var(--gold)]/35 hover:bg-white/[.03]">{prompt}<MessageCircle size={13} className="shrink-0 text-[var(--gold2)]" /></button>)}
                </div>
              </div>
            )}
            {turns.map((turn, index) => (
              <div key={index} className={turn.role === "user" ? "ml-8 rounded-xl rounded-br-sm bg-[#28313a] px-3.5 py-3 text-xs leading-6 text-slate-100" : "mr-4 rounded-xl rounded-bl-sm border border-white/[.08] bg-[#171f27] px-3.5 py-3 text-xs leading-6 text-slate-200"}>
                {turn.role === "assistant" && <p className="mb-1.5 flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[.15em] text-[var(--gold2)]"><Sparkles size={11} /> Pheonix</p>}
                {turn.role === "assistant" ? <AssistantReport content={turn.content} /> : <p className="whitespace-pre-wrap">{turn.content}</p>}
              </div>
            ))}
            {busy && <div className="mr-10 flex items-center gap-2 rounded-xl border border-white/[.08] bg-[#171f27] px-3.5 py-3 text-xs text-slate-400"><LoaderCircle size={14} className="animate-spin text-[var(--gold2)]" /> Pheonix is reviewing the context…</div>}
            {error && <p role="status" className="rounded-lg border border-amber-300/15 bg-amber-300/[.04] px-3 py-2 text-[10px] leading-5 text-amber-100/80">{error}</p>}
          </div>

          <div className="border-t border-white/[.08] bg-[#0d1217] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[9px] text-slate-600"><span>Read-only assistance · Human approval required for changes</span>{contextSource && <span className="text-[var(--gold2)]">{contextSource === "permission-checked server snapshot" ? `Live server context${formatContextTime(contextUpdatedAt) ? ` · ${formatContextTime(contextUpdatedAt)}` : ""}` : contextSource === "UI-supplied summary" ? "Page summary context" : "Route only"}</span>}</div>
            <form onSubmit={submit} className="flex items-end gap-2 rounded-xl border border-white/[.12] bg-[#151c23] p-2 focus-within:border-[var(--gold)]/50">
              <textarea value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(draft); } }} rows={2} maxLength={4000} placeholder="Ask Pheonix about this workspace…" className="max-h-28 min-h-11 flex-1 resize-y bg-transparent px-2 py-2 text-xs leading-5 text-white outline-none placeholder:text-slate-600" aria-label="Message Pheonix" />
              <button type="submit" disabled={busy || !draft.trim()} aria-label="Send message to Pheonix" className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--gold)] text-[#17140e] transition hover:bg-[var(--gold2)] disabled:cursor-not-allowed disabled:opacity-40"><ArrowUp size={17} /></button>
            </form>
          </div>
        </section>
      )}
    </>
  );
}
