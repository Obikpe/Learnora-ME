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
      <section className="w-full max-w-2xl rounded-3xl border border-white/10 bg-[#0e1319] p-7 sm:p-10">
        <Link href="/" className="font-display text-2xl text-[var(--text-heading)]">Learnora <span className="gold">ME</span></Link>
        {submitted ? <>
          <CheckCircle2 className="mt-10 text-emerald-300" size={36}/>
          <h1 className="mt-4 font-display text-3xl text-[var(--text-heading)]">Your appeal has been submitted</h1>
          <p className="mt-3 text-sm leading-7 text-slate-400">The Learnora team has received your appeal. Your account will remain restricted while your case is reviewed. We will email you when a decision has been made.</p>
          <Link href="/login" className="mt-6 inline-flex min-h-11 items-center rounded-xl border border-white/15 px-5 py-3 text-sm text-slate-200">Return to sign in</Link>
        </> : <>
          <div className="mt-10 flex size-12 items-center justify-center rounded-2xl border border-white/10 text-[var(--accent)]"><MessageSquareText size={23}/></div>
          <h1 className="mt-5 font-display text-3xl text-[var(--text-heading)]">Submit an appeal</h1>
          <p className="mt-3 text-sm leading-7 text-slate-400">Explain why you believe the restriction should be reviewed. Include relevant context and any information that may help the Learnora team assess your case.</p>
          {token ? <form onSubmit={submit} className="mt-6 grid gap-4">
            <label htmlFor="appeal-text" className="grid gap-2 text-xs font-medium text-slate-300">Your appeal
              <textarea id="appeal-text" required minLength={30} maxLength={5000} rows={8} value={appealText} onChange={event => setAppealText(event.target.value)} className="w-full resize-y rounded-xl border border-white/10 bg-[#090e13] px-4 py-3 text-sm leading-6 text-slate-100 outline-none focus:border-white/25" placeholder="Write your appeal here. The minimum length is 30 characters."/>
            </label>
            <p className="text-right text-[11px] text-slate-600">{appealText.length.toLocaleString()} / 5,000</p>
            {error && <p role="alert" className="rounded-xl border border-red-300/20 bg-red-300/[.04] p-3 text-sm text-red-200">{error}</p>}
            <button type="submit" disabled={busy || appealText.trim().length < 30} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin"/> : <ShieldCheck size={16}/ >}{busy ? "Submitting…" : "Submit appeal"}</button>
          </form> : <div className="mt-6 rounded-xl border border-amber-300/20 bg-amber-300/[.04] p-4">
            <p className="text-sm font-semibold text-amber-100">A secure appeal link is required</p>
            <p className="mt-2 text-sm leading-6 text-slate-400">Open the appeal link in the restriction email, or sign in with your account credentials to open the appeal form securely.</p>
            <Link href="/login" className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-200">Return to sign in</Link>
          </div>}
        </>}
        <p className="mt-8 text-xs text-slate-500">Need help? <a href="mailto:learnorame@gmail.com" className="underline underline-offset-4">Contact Learnora support</a>.</p>
      </section>
    </main>
  );
}
