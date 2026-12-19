"use client";

import { Sparkles } from "lucide-react";

export default function AIThinkingStatus({ context = "general" }: { context?: "lesson" | "general" }) {
  const label = context === "lesson"
    ? "Pheonix is working through your question"
    : "Pheonix is preparing your response";
  const detail = context === "lesson"
    ? "Using this lesson and its context to shape a clear explanation."
    : "Working through the details of your request.";

  return (
    <div
      className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] px-3 py-3"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--primary-tint)] text-[var(--primary)]">
        <Sparkles size={16} className="animate-pulse" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[var(--text-heading)]">{label}<span className="ai-thinking-dots ml-1"><i/><i/><i/></span></p>
        <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{detail}</p>
      </div>
    </div>
  );
}
