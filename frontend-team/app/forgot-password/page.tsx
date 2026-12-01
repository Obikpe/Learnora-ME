"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, KeyRound, LoaderCircle, ShieldCheck } from "lucide-react";
import { teamForgotPassword } from "../../lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setSent(false);
    try {
      await teamForgotPassword(email.trim());
      setSent(true);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "We could not request a password reset. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-[#090b0e] px-5 py-12 text-[var(--text)]">
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-40 size-[30rem] rounded-full bg-[radial-gradient(circle,rgba(213,177,91,.10),transparent_68%)]" />
      <section className="relative w-full max-w-[460px] border border-white/[.1] bg-[#11171e] p-6 sm:p-9">
        <Link href="/login" className="inline-flex items-center gap-2 text-xs text-slate-500 transition-colors hover:text-white"><ArrowLeft size={14} /> Back to staff sign in</Link>
        <div className="mt-9 flex size-11 items-center justify-center border border-[var(--gold)]/25 bg-[var(--gold)]/[.06] text-[var(--gold2)]"><KeyRound size={20} /></div>
        <p className="mt-6 text-[10px] font-bold uppercase tracking-[.2em] text-[var(--gold2)]">Account recovery</p>
        <h1 className="mt-2 font-display text-4xl tracking-tight">Reset your password</h1>
        <p className="mt-3 text-sm leading-7 text-slate-400">Enter the work email associated with your Learnora staff account. If an account can be recovered, we will send a secure, time-limited reset link.</p>

        {error && <div role="alert" className="mt-6 border border-red-300/20 bg-red-300/[.04] p-3 text-sm leading-6 text-red-200">{error}</div>}
        {sent ? (
          <div role="status" className="mt-6 border border-emerald-300/20 bg-emerald-300/[.04] p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200"><CheckCircle2 size={16} /> Request received</div>
            <p className="mt-2 text-xs leading-6 text-slate-300">If an account exists for this email, a password reset email has been sent. Open the link in that email, complete the reset, then return to Learnora Teams to sign in.</p>
            <Link href="/login" className="mt-4 inline-flex min-h-10 items-center border border-white/[.15] px-3 text-xs text-slate-200 hover:border-[var(--gold)]">Return to sign in</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-7 grid gap-4">
            <label className="grid gap-2 text-xs font-medium text-slate-300">
              Work email
              <input type="email" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={event => setEmail(event.target.value)} disabled={busy} className="field min-h-12" placeholder="you@learnora..." />
            </label>
            <button type="submit" disabled={busy || !email.trim()} className="action inline-flex min-h-12 items-center justify-center gap-2 text-sm disabled:opacity-50">
              {busy ? <><LoaderCircle size={15} className="animate-spin" /> Sending request…</> : "Send password reset link"}
            </button>
          </form>
        )}

        <div className="mt-7 flex items-start gap-3 border-t border-white/[.08] pt-5 text-xs leading-6 text-slate-500">
          <ShieldCheck size={15} className="mt-1 shrink-0 text-slate-600" />
          <p>For security, this page does not reveal whether an email address belongs to a Learnora account. Reset links expire and can only be used once.</p>
        </div>
        <p className="mt-8 text-center text-[10px] text-slate-700">Learnora Teams · Secure internal access</p>
      </section>
    </main>
  );
}
