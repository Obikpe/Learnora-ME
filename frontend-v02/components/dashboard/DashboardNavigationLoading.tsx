"use client";

import { useEffect, useState } from "react";
import Skeleton from "../../components/feedback/Skeleton";

export default function DashboardNavigationLoading({ myLearning = false }: { myLearning?: boolean }) {
  const [showPreparation, setShowPreparation] = useState(false);

  useEffect(() => {
    if (!myLearning) return;
    const epoch = sessionStorage.getItem("phx_session_epoch") || "implicit";
    const key = "learnora_my_learning_prepared:" + epoch;
    if (sessionStorage.getItem(key) === "1") return;
    sessionStorage.setItem(key, "1");
    sessionStorage.setItem(key + ":pending", "1");
    setShowPreparation(true);
  }, [myLearning]);

  if (!myLearning) return <Skeleton label="Loading your page" />;
  if (!showPreparation) return null;

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--bg)] px-5 py-10">
      <section role="status" aria-live="polite" className="w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="size-2 animate-pulse rounded-full bg-[var(--primary)]" />
          <h1 className="text-base font-semibold text-[var(--text-heading)]">Preparing your learning process</h1>
        </div>
        <p className="mt-3 text-sm leading-7 text-[var(--text-muted)]">We’re getting your learning activity and progress ready.</p>
        <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-[var(--bg-soft)]"><div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--primary)]" /></div>
      </section>
    </main>
  );
}
