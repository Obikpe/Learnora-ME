"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, KeyRound, LoaderCircle } from "lucide-react";
import { teamAcceptInvitation } from "../../lib/api";

function subscribeToHashChange(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function getTokenFromHash() {
  return new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token") || "";
}

export default function ActivateStaffAccountPage() {
  const token = useSyncExternalStore(subscribeToHashChange, getTokenFromHash, () => "");
  const ready = useSyncExternalStore(subscribeToHashChange, () => true, () => false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !token) return;
    setBusy(true);
    setError("");
    try {
      await teamAcceptInvitation({ token, new_password: password, confirm_password: confirmPassword });
      setComplete(true);
      setPassword("");
      setConfirmPassword("");
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Your invitation could not be accepted. Request a new invitation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-[#090b0e] px-5 py-12 text-[var(--text)]">
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-40 size-[30rem] rounded-full bg-[radial-gradient(circle,rgba(213,177,91,.10),transparent_68%)]" />
      <section className="relative w-full max-w-[480px] border border-white/[.1] bg-[#11171e] p-6 sm:p-9">
        <Link href="/login" className="inline-flex items-center gap-2 text-xs text-slate-500 transition-colors hover:text-white"><ArrowLeft size={14} /> Back to staff sign in</Link>
        <div className="mt-9 flex size-11 items-center justify-center border border-[var(--gold)]/25 bg-[var(--gold)]/[.06] text-[var(--gold2)]"><KeyRound size={20} /></div>
        <p className="mt-6 text-[10px] font-bold uppercase tracking-[.2em] text-[var(--gold2)]">Staff invitation</p>
        <h1 className="mt-2 font-display text-4xl tracking-tight">Activate your account</h1>
        {error && <div role="alert" className="mt-6 border border-red-300/20 bg-red-300/[.04] p-3 text-sm leading-6 text-red-200">{error}</div>}
        {complete ? (
          <div role="status" className="mt-6 grid justify-items-center gap-4 border border-emerald-300/20 bg-emerald-300/[.04] p-6">
            <CheckCircle2 size={24} className="text-emerald-200" />
            <p className="text-center text-sm leading-6 text-slate-300">Your work email is verified and your Learnora Teams account is active. You can now sign in using the password you created.</p>
            <Link href="/login" className="inline-flex min-h-10 items-center border border-white/[.15] px-4 text-xs text-slate-200 hover:border-[var(--gold)]">Continue to sign in</Link>
          </div>
        ) : !ready ? (
          <p className="mt-7 text-sm text-slate-500">Checking your invitation…</p>
        ) : !token ? (
          <div className="mt-7 border border-amber-300/20 bg-amber-300/[.04] p-4 text-sm leading-6 text-amber-100">This invitation link is incomplete. Open the full link from your email or ask your workspace administrator to resend it.</div>
        ) : (
          <form onSubmit={submit} className="mt-7 grid gap-4">
            <p className="text-sm leading-6 text-slate-400">Verify your work email and choose a secure password to activate your staff account.</p>
            <label className="grid gap-2 text-xs font-medium text-slate-300">New password
              <input type="password" required minLength={12} maxLength={72} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} disabled={busy} className="field min-h-12" />
            </label>
            <label className="grid gap-2 text-xs font-medium text-slate-300">Confirm password
              <input type="password" required minLength={12} maxLength={72} autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} disabled={busy} className="field min-h-12" />
            </label>
            <p className="text-[11px] leading-5 text-slate-500">Use at least 12 characters. Your password will be checked against known compromised passwords.</p>
            <button type="submit" disabled={busy || password.length < 12 || confirmPassword.length < 12} className="action inline-flex min-h-12 items-center justify-center gap-2 text-sm disabled:opacity-50">
              {busy ? <><LoaderCircle size={15} className="animate-spin" /> Activating account…</> : "Verify email and activate"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
