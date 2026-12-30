"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, LoaderCircle, MessageSquareText, ShieldCheck } from "lucide-react";
import { request } from "../../lib/api/client";

export default function AccountAppealPage() {
  const [token, setToken] = useState("");
  const [appealText, setAppealText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const value = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token") || "";
    setToken(value);
    if (value) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || busy || appealText.trim().length < 30) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<any>("/account-moderation/appeals", {
        method: "POST",
        body: JSON.stringify({ token, appeal_text: appealText.trim() }),
      });
      setSubmitted(true);
      setToken("");
      setAppealText("");
      try { sessionStorage.removeItem("learnora_account_restriction_notice"); } catch {}
    } catch (cause: any) {
      setError(cause?.message || "Your appeal could not be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--bg)] px-4 py-12 text-[var(--text-body)]">
      <section className="w-full max-w-2xl rounded-3xl border border-[var(--border)] bg-[var(--card)] p-7 sm:p-10">
        <Link href="/" className="font-display text-2xl text-[var(--text-heading)]">Learnora <span className="gold">ME</span></Link>
        {submitted ? <>
          <CheckCircle2 className="mt-10 text-[var(--success)]" size={36}/>
          <h1 className="mt-4 font-display text-3xl text-[var(--text-heading)]">Your appeal has been submitted</h1>
          <p className="mt-3 text-sm leading-7 text-[var(--text-muted)]">The Learnora team has received your appeal. Your account will remain restricted while your case is reviewed. We will email you when a decision has been made.</p>
          <Link href="/login" className="mt-6 inline-flex min-h-11 items-center rounded-xl border border-[var(--border)] px-5 py-3 text-sm text-[var(--text-body)]">Return to sign in</Link>
        </> : <>
          <div className="mt-10 flex size-12 items-center justify-center rounded-2xl border border-[var(--border)] text-[var(--primary)]"><MessageSquareText size={23}/></div>
          <h1 className="mt-5 font-display text-3xl text-[var(--text-heading)]">Submit an appeal</h1>
          <p className="mt-3 text-sm leading-7 text-[var(--text-muted)]">Explain why you believe the restriction should be reviewed. Include relevant context and any information that may help the Learnora team assess your case.</p>
          {token ? <form onSubmit={submit} className="mt-6 grid gap-4">
            <label htmlFor="appeal-text" className="grid gap-2 text-xs font-medium text-[var(--text-body)]">Your appeal
              <textarea id="appeal-text" required minLength={30} maxLength={5000} rows={8} value={appealText} onChange={event => setAppealText(event.target.value)} className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] px-4 py-3 text-sm leading-6 text-[var(--text-heading)] outline-none focus:border-[var(--primary)]" placeholder="Write your appeal here. The minimum length is 30 characters."/>
            </label>
            <p className="text-right text-[11px] text-[var(--text-muted)]">{appealText.length.toLocaleString()} / 5,000</p>
            {error && <p role="alert" className="rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] p-3 text-sm text-[var(--error)]">{error}</p>}
            <button type="submit" disabled={busy || appealText.trim().length < 30} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin"/> : <ShieldCheck size={16}/>}{busy ? "Submitting…" : "Submit appeal"}</button>
          </form> : <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--warning-tint)] p-4">
            <p className="text-sm font-semibold text-[var(--warning)]">A secure appeal link is required</p>
            <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">Open the appeal link in the restriction email, or sign in with your account credentials to open the appeal form securely.</p>
            <Link href="/login" className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-body)]">Return to sign in</Link>
          </div>}
        </>}
        <p className="mt-8 text-xs text-[var(--text-muted)]">For further assistance, contact Learnora support.</p>
      </section>
    </main>
  );
}
