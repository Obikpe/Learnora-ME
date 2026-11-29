"use client";

import Link from "next/link";
import { useEffect } from "react";
import PublicNav from "../components/public/PublicNav";
import PublicFooter from "../components/public/PublicFooter";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Learnora page error", { digest: undefined });
  }, []);

  return (
    <>
      <PublicNav />
      <main id="main-content" tabIndex={-1} className="mx-auto grid min-h-[65vh] max-w-2xl place-content-center gap-5 px-5 pb-16 pt-32 text-center">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-[var(--primary)]">Something went wrong</p>
        <h1 className="font-display text-3xl leading-tight sm:text-4xl">We couldn’t load this page.</h1>
        <p className="text-base leading-7 text-[var(--text-muted)]">Your connection may have been interrupted, or one of our services may be temporarily unavailable. Please try again. If you were submitting work, check whether it was saved before submitting it again.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => reset()} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">Try again</button>
          <Link className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border)] px-5 text-sm font-semibold text-[var(--text-heading)]" href="/help">Get help</Link>
          <Link className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border)] px-5 text-sm font-semibold text-[var(--text-heading)]" href="/">Go home</Link>
        </div>
      </main>
      <PublicFooter />
    </>
  );
}
