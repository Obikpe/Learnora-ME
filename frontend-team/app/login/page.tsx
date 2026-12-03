"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck, Sparkles, Workflow, BarChart3, Users2 } from "lucide-react";
import { teamLogin, teamMe, setToken } from "../../lib/api";

function hasRole(roles: unknown, expected: string) {
  return Array.isArray(roles) && roles.some(role =>
    String(typeof role === "string" ? role : (role as { slug?: string; name?: string })?.slug || (role as { name?: string })?.name || "").toLowerCase() === expected
  );
}

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("reason");
    const message = reason === "idle"
      ? "Your session ended after a period of inactivity. Sign in to continue."
      : reason === "logout-unconfirmed"
        ? "We could not confirm the previous sign-out. Sign in again to establish a fresh session."
        : "";
    if (message) void Promise.resolve().then(() => setNotice(message));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await teamLogin(email.trim(), password);
      if (!result?.token && !result?.access_token) throw new Error("Learnora could not establish a staff session. Please try again.");
      setToken();
      const currentUser = await teamMe();
      if (!currentUser?.staff_id || !Array.isArray(currentUser?.roles)) {
        throw new Error("Your staff profile could not be verified. Contact your workspace administrator.");
      }
      const permissions = Array.isArray(currentUser.permissions) ? currentUser.permissions : [];
      const landingPath = hasRole(currentUser.roles, "super_admin")
        ? "/super-admin"
        : permissions.includes("platform.analytics")
          ? "/"
          : permissions.includes("content.generate")
            ? "/course-studio"
            : permissions.includes("organisations.view")
              ? "/organisations"
              : permissions.includes("courses.view")
                ? "/courses"
                : permissions.includes("staff.view")
                  ? "/staff"
                  : permissions.includes("platform.activity")
                    ? "/notifications"
                    : "/";
      router.replace(landingPath);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "We could not sign you in. Check your details and try again.");
      setPassword("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#080c11] text-[var(--text)]">
      <div aria-hidden="true" className="pointer-events-none absolute -left-52 -top-48 size-[38rem] rounded-full bg-[radial-gradient(circle,rgba(213,177,91,.14),transparent_68%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-72 right-0 size-[42rem] rounded-full bg-[radial-gradient(circle,rgba(67,105,140,.13),transparent_68%)]" />
      <div className="relative mx-auto grid min-h-screen w-full max-w-[1500px] lg:grid-cols-[1.1fr_.9fr]">
        <section className="relative hidden flex-col justify-between border-r border-white/[.07] px-10 py-9 lg:flex xl:px-16">
          <Link href="/login" className="flex items-center gap-3" aria-label="Learnora Teams sign in">
            <span className="grid size-11 place-items-center rounded-xl border border-[var(--gold)]/25 bg-[var(--gold)]/[.09] font-display text-2xl text-[var(--gold2)]">L</span>
            <span><span className="block text-xl font-semibold tracking-tight text-white">Learnora <span className="text-[var(--gold2)]">Teams</span></span><span className="mt-0.5 block text-[9px] uppercase tracking-[.2em] text-slate-600">Internal command centre</span></span>
          </Link>

          <div className="max-w-2xl py-12">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[var(--gold)]/25 bg-[var(--gold)]/[.07] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[.13em] text-[var(--gold2)]"><Sparkles size={13} /> Intelligence in the workflow</div>
            <h1 className="font-display text-5xl leading-[1.08] tracking-tight text-white xl:text-[4.25rem]">One workspace. <span className="text-[var(--gold2)]">Every learning operation.</span></h1>
            <p className="mt-6 max-w-xl text-sm leading-7 text-slate-400">Create and review learning experiences, oversee platform performance and work alongside Pheonix, your AI copilot across Learnora Teams.</p>

            <div className="mt-12 grid max-w-xl gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white/[.09] bg-white/[.025] p-4"><Workflow size={18} className="text-[var(--gold2)]" /><p className="mt-4 text-xs font-semibold text-slate-100">Production</p><p className="mt-1 text-[10px] leading-5 text-slate-500">Briefs, curriculum, lessons and review.</p></div>
              <div className="rounded-xl border border-white/[.09] bg-white/[.025] p-4"><BarChart3 size={18} className="text-[var(--gold2)]" /><p className="mt-4 text-xs font-semibold text-slate-100">Intelligence</p><p className="mt-1 text-[10px] leading-5 text-slate-500">Performance, signals and operational reports.</p></div>
              <div className="rounded-xl border border-white/[.09] bg-white/[.025] p-4"><Users2 size={18} className="text-[var(--gold2)]" /><p className="mt-4 text-xs font-semibold text-slate-100">Operations</p><p className="mt-1 text-[10px] leading-5 text-slate-500">People, organisations and platform oversight.</p></div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-white/[.07] pt-5 text-[10px] text-slate-600">
            <span className="inline-flex items-center gap-2"><ShieldCheck size={14} className="text-[var(--gold2)]" /> Private access for authorised Learnora staff</span>
            <span>LEARNORA · INTERNAL</span>
          </div>
        </section>

        <section className="flex min-h-screen items-center justify-center px-5 py-12 sm:px-8">
          <div className="w-full max-w-[440px]">
            <Link href="/login" className="mb-12 flex items-center gap-3 lg:hidden">
              <span className="grid size-10 place-items-center rounded-xl border border-[var(--gold)]/25 bg-[var(--gold)]/[.09] font-display text-xl text-[var(--gold2)]">L</span>
              <span className="text-xl font-semibold tracking-tight text-white">Learnora <span className="text-[var(--gold2)]">Teams</span></span>
            </Link>

            <div className="mb-8">
              <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[var(--gold2)]">Staff authentication</p>
              <h2 className="mt-3 font-display text-4xl tracking-tight text-white sm:text-[3.15rem]">Welcome back.</h2>
              <p className="mt-3 text-sm leading-6 text-slate-400">Sign in with the internal staff account assigned to you.</p>
            </div>

            {notice && <div role="status" className="mb-5 rounded-xl border border-[var(--gold)]/20 bg-[var(--gold)]/[.06] px-4 py-3 text-xs leading-6 text-amber-100/90">{notice}</div>}
            {error && <div role="alert" className="mb-5 rounded-xl border border-red-400/25 bg-red-400/[.06] px-4 py-3 text-xs leading-6 text-red-200">{error}</div>}

            <form onSubmit={submit} className="grid gap-5 rounded-2xl border border-white/[.09] bg-[#10161d]/90 p-5 shadow-[0_24px_70px_rgba(0,0,0,.25)] sm:p-7">
              <label className="grid gap-2 text-xs font-medium text-slate-300">Work email
                <input value={email} onChange={event => setEmail(event.target.value)} type="email" name="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={254} disabled={busy} placeholder="you@learnora.com" className="field min-h-12" />
              </label>
              <label className="grid gap-2 text-xs font-medium text-slate-300">Password
                <span className="relative block">
                  <input value={password} onChange={event => setPassword(event.target.value)} type={showPassword ? "text" : "password"} name="password" autoComplete="current-password" required maxLength={256} disabled={busy} className="field min-h-12 pr-12" />
                  <button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-slate-500 transition-colors hover:text-slate-200">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                </span>
              </label>
              <button type="submit" disabled={busy || !email.trim() || !password} className="action mt-1 flex min-h-12 items-center justify-center gap-2 text-sm disabled:cursor-not-allowed">
                {busy ? "Verifying staff access…" : "Sign in to Teams"} {!busy && <ArrowRight size={16} />}
              </button>
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <Link href="/forgot-password" className="text-slate-500 underline decoration-white/20 underline-offset-4 transition hover:text-[var(--gold2)]">Forgot your password?</Link>
                <span className="inline-flex items-center gap-1.5 text-slate-600"><LockKeyhole size={12} /> Secure staff session</span>
              </div>
            </form>

            <div className="mt-6 rounded-xl border border-[var(--gold)]/15 bg-[var(--gold)]/[.035] p-4">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--gold2)]"><Sparkles size={14} /> Pheonix works alongside your team</div>
              <p className="mt-2 text-[11px] leading-5 text-slate-400">After sign-in, Pheonix prepares a briefing for each workspace you open, explains verified operational signals and helps you decide what needs attention. Staff remain in control of every consequential action.</p>
            </div>
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-white/[.06] px-4 py-3 text-[11px] leading-5 text-slate-500">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-slate-600" />
              <p>This is a private internal workspace. Access is granted by Learnora staff administrators and checked against your active role permissions.</p>
            </div>
            <p className="mt-9 text-center text-[10px] text-slate-700">Learnora Teams · Internal operations</p>
          </div>
        </section>
      </div>
    </main>
  );
}
