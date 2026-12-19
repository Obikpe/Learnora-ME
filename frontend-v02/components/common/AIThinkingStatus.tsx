"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

const stages = [
  "Understanding your question",
  "Reviewing the relevant learning context",
  "Putting together a clear explanation",
];

export default function AIThinkingStatus({ context = "general" }: { context?: "lesson" | "general" }) {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    setStage(0);
    const interval = window.setInterval(() => {
      setStage(current => (current + 1) % stages.length);
    }, 2800);
    return () => window.clearInterval(interval);
  }, []);

  const label = context === "lesson" && stage === 1
    ? "Reviewing this lesson and your learning context"
    : stages[stage];

  return (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] px-3 py-3" role="status" aria-live="polite" aria-label={label}>
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--primary-tint)] text-[var(--primary)]">
        <Sparkles size={16} className="animate-pulse" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[var(--text-heading)]">{label}<span className="ai-thinking-dots ml-1"><i/><i/><i/></span></p>
        <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">Preparing a helpful response</p>
      </div>
    </div>
  );
}
