"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck, Sparkles } from "lucide-react";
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
      ? "You were signed out after a period of inactivity. Sign in to continue."
      : reason === "logout-unconfirmed"
        ? "Your sign-out request could not be confirmed by the server. Sign in again to establish a fresh session."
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
      if (!result?.token && !result?.access_token) {
        throw new Error("Learnora could not establish a staff session. Please try again.");
      }
      setToken();
      const currentUser = await teamMe();
      if (!currentUser?.staff_id || !Array.isArray(currentUser?.roles)) {
        throw new Error("Your staff profile could not be verified. Contact your workspace administrator.");
      }
      router.replace(hasRole(currentUser.roles, "super_admin") ? "/super-admin" : "/");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "We could not sign you in. Check your details and try again.";
      setError(message);
      setPassword("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#090b0e] text-[var(--text)]">
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 -top-48 size-[34rem] rounded-full bg-[radial-gradient(circle,rgba(213,177,91,.12),transparent_68%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-56 -right-32 size-[36rem] rounded-full bg-[radial-gradient(circle,rgba(83,105,129,.12),transparent_68%)]" />
      <div className="relative mx-auto grid min-h-screen w-full max-w-[1440px] lg:grid-cols-[1.05fr_.95fr]">
        <section className="hidden flex-col justify-between border-r border-white/[.08] px-12 py-10 lg:flex xl:px-20">
          <div>
            <div className="text-2xl font-semibold tracking-tight">Learnora <span className="text-[var(--gold2)]">Teams</span></div>
            <p className="mt-2 text-[10px] font-semibold uppercase tracking-[.24em] text-slate-600">Internal production workspace</p>
          </div>
          <div className="max-w-xl py-14">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[var(--gold)]/25 bg-[var(--gold)]/[.07] px-3 py-1.5 text-[11px] font-medium text-[var(--gold2)]">
              <Sparkles size={14} /> Build learning that moves people forward
            </div>
            <h1 className="font-display text-5xl leading-[1.08] tracking-tight xl:text-6xl">From the first brief to a <span className="text-[var(--gold2)]">learning experience</span> worth publishing.</h1>
            <p className="mt-6 max-w-lg text-sm leading-7 text-slate-400">Create structured curricula, develop lesson packages, review teaching content, produce video and publish approved courses for Learnora learners.</p>
            <div className="mt-10 grid max-w-lg grid-cols-4 gap-2">
              {["Brief", "Curriculum", "Production", "Publish"].map((step, index) => (
                <div key={step} className="border-t border-[var(--gold)]/45 pt-3">
                  <span className="text-[10px] text-slate-600">0{index + 1}</span>
                  <p className="mt-1 text-xs font-medium text-slate-300">{step}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <ShieldCheck size={15} className="text-[var(--gold2)]" />
            Private access for authorised Learnora staff
          </div>
        </section>

        <section className="flex min-h-screen items-center justify-center px-5 py-12 sm:px-8">
          <div className="w-full max-w-[430px]">
            <div className="mb-12 lg:hidden">
              <div className="text-2xl font-semibold tracking-tight">Learnora <span className="text-[var(--gold2)]">Teams</span></div>
              <p className="mt-2 text-[10px] font-semibold uppercase tracking-[.2em] text-slate-600">Internal production workspace</p>
            </div>
            <div className="mb-8">
              <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[var(--gold2)]">Staff sign in</p>
              <h2 className="mt-3 font-display text-4xl tracking-tight sm:text-[2.8rem]">Welcome back.</h2>
              <p className="mt-3 text-sm leading-6 text-slate-400">Sign in with the staff account assigned to you.</p>
            </div>

            {notice && <div role="status" className="mb-5 border border-[var(--gold)]/20 bg-[var(--gold)]/[.06] px-4 py-3 text-sm leading-6 text-amber-100/90">{notice}</div>}
            {error && <div role="alert" className="mb-5 border border-red-400/25 bg-red-400/[.06] px-4 py-3 text-sm leading-6 text-red-200">{error}</div>}

            <form onSubmit={submit} className="grid gap-5">
              <label className="grid gap-2 text-xs font-medium text-slate-300">
                Work email
                <input
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  type="email"
                  name="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  maxLength={254}
                  disabled={busy}
                  placeholder="you@learnora..."
                  className="field min-h-12"
                />
              </label>
              <label className="grid gap-2 text-xs font-medium text-slate-300">
                Password
                <span className="relative block">
                  <input
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    required
                    maxLength={256}
                    disabled={busy}
                    className="field min-h-12 pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(value => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 grid w-12 place-items-center text-slate-500 transition-colors hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </span>
              </label>
              <button
                type="submit"
                disabled={busy || !email.trim() || !password}
                className="action mt-2 flex min-h-12 items-center justify-center gap-2 text-sm disabled:cursor-not-allowed"
              >
                {busy ? "Verifying staff access…" : "Sign in to Teams"}
                {!busy && <ArrowRight size={16} />}
              </button>
            </form>

            <div className="mt-8 border-t border-white/[.08] pt-5">
              <div className="flex items-start gap-3 text-xs leading-6 text-slate-500">
                <LockKeyhole size={15} className="mt-1 shrink-0 text-slate-600" />
                <p>This workspace is restricted to authorised staff. If you cannot access your account, you can <Link href="/forgot-password" className="font-semibold text-[var(--gold2)] underline underline-offset-4 hover:text-white">request a password reset</Link> or contact your Learnora workspace administrator.</p>
              </div>
            </div>
            <p className="mt-10 text-center text-[10px] text-slate-700">Learnora Teams · Secure internal access</p>
          </div>
        </section>
      </div>
    </main>
  );
}
