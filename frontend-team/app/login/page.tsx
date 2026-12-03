"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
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
      // Teams uses an HttpOnly cookie session. The backend deliberately omits
      // the raw JWT from JSON when that cookie has been issued.
      const cookieSessionEstablished =
        result?.status === "success" &&
        result?.staff &&
        typeof result.staff === "object";
      const bearerSessionEstablished = Boolean(result?.token || result?.access_token);
      if (!cookieSessionEstablished && !bearerSessionEstablished) {
        throw new Error("Learnora could not establish a staff session. Please try again.");
      }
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
      <div className="relative mx-auto grid min-h-screen w-full max-w-[1500px] lg:grid-cols-1">
        <section className="flex min-h-screen items-center justify-center px-5 py-12 sm:px-8">
          <div className="w-full max-w-[440px]">
            <Link href="/login" className="mb-12 flex items-center gap-3 lg:hidden">
              <span className="grid size-10 place-items-center rounded-xl border border-[var(--gold)]/25 bg-[var(--gold)]/[.09] font-display text-xl text-[var(--gold2)]">L</span>
              <span className="text-xl font-semibold tracking-tight text-white">Learnora <span className="text-[var(--gold2)]">Teams</span></span>
            </Link>

            <div className="mb-8">
              <h2 className="font-display text-4xl tracking-tight text-white sm:text-[3.15rem]">Sign in</h2>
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

          </div>
        </section>
      </div>
    </main>
  );
}
