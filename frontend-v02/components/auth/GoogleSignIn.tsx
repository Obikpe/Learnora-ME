"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { currentUser, setToken } from "../../lib/api";
import { request } from "../../lib/api/client";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: Record<string, unknown>) => void;
          renderButton: (element: HTMLElement, options: Record<string, unknown>) => void;
          prompt: (callback?: (notification: any) => void) => void;
          disableAutoSelect?: () => void;
        };
      };
    };
  }
}

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";

function safeNextPath() {
  if (typeof window === "undefined") return "/dashboard/home";
  const value = new URLSearchParams(window.location.search).get("next") || "";
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/dashboard/home";
  try {
    const url = new URL(value, window.location.origin);
    return url.origin === window.location.origin ? url.pathname + url.search + url.hash : "/dashboard/home";
  } catch {
    return "/dashboard/home";
  }
}

export default function GoogleSignIn() {
  const router = useRouter();
  const buttonRef = useRef<HTMLDivElement | null>(null);
  const initialised = useRef(false);
  const initialising = useRef(false);
  const [credential, setCredential] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [truthConfirmed, setTruthConfirmed] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [profileRequired, setProfileRequired] = useState(false);
  const [accountDeactivated, setAccountDeactivated] = useState(false);

  const finishSignIn = useCallback(async () => {
    setToken("cookie-session");
    try {
      await currentUser();
      localStorage.removeItem("learnora_google_auto_select_disabled");
      router.replace(safeNextPath());
      router.refresh();
    } catch {
      setError("Google verified your account, but Learnora could not confirm the new session. Please try again.");
    }
  }, [router]);

  const submitCredential = useCallback(async (idToken: string, profile?: boolean) => {
    setBusy(true);
    setError("");
    try {
      const result = await request<any>("/auth/google", {
        method: "POST",
        body: JSON.stringify({
          credential: idToken,
          ...(profile ? {
            date_of_birth: dateOfBirth,
            age_13_plus_confirmed: ageConfirmed,
            age_information_truthful: truthConfirmed,
            terms_accepted: termsAccepted,
            timezone_name: Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lagos",
          } : {}),
        }),
      });
      if (result?.status === "account_deactivated") {
        setCredential(idToken);
        setAccountDeactivated(true);
        return;
      }
      if (result?.status === "profile_required") {
        setCredential(idToken);
        setProfileRequired(true);
        return;
      }
      if (result?.status !== "success") throw new Error("Google sign-in could not be completed.");
      await finishSignIn();
    } catch (cause: any) {
      const message = cause?.message || "Google sign-in could not be completed. Please try again.";
      if (message.startsWith("ACCOUNT_RESTRICTED:")) {
        try {
          const notice = JSON.parse(message.slice("ACCOUNT_RESTRICTED:".length));
          sessionStorage.setItem("learnora_account_restriction_notice", JSON.stringify(notice));
          router.push("/account-restricted");
          return;
        } catch {
          setError("This account has been restricted. Open the appeal link sent to your email to submit an appeal.");
        }
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  }, [ageConfirmed, dateOfBirth, finishSignIn, termsAccepted, truthConfirmed]);

  const reactivateWithGoogle = useCallback(async () => {
    if (!credential || busy) return;
    setBusy(true);
    setError("");
    try {
      await request("/account-lifecycle/reactivate-with-google", {
        method: "POST",
        body: JSON.stringify({ credential }),
      });
      const result = await request<any>("/auth/google", {
        method: "POST",
        body: JSON.stringify({ credential }),
      });
      if (result?.status !== "success") throw new Error("Your account was reactivated, but Google sign-in could not be completed. Please try again.");
      setAccountDeactivated(false);
      await finishSignIn();
    } catch (cause: any) {
      setError(cause?.message || "Your account could not be reactivated. Please try again.");
    } finally {
      setBusy(false);
    }
  }, [busy, credential, finishSignIn]);

  const initialise = useCallback(async () => {
    if (!CLIENT_ID || !buttonRef.current || !window.google?.accounts?.id || initialised.current || initialising.current) return;
    initialising.current = true;
    try {
      const challenge = await request<{ nonce?: string }>("/auth/google/nonce", { method: "POST" });
      if (!challenge?.nonce || !buttonRef.current || !window.google?.accounts?.id) {
        throw new Error("Google sign-in could not be prepared. Please reload and try again.");
      }
      const explicitlyLoggedOut = localStorage.getItem("learnora_google_auto_select_disabled") === "1";
      if (explicitlyLoggedOut) {
        // Respect Learnora's logout state: never let One Tap silently restore this session.
        window.google.accounts.id.disableAutoSelect?.();
      }

      initialised.current = true;
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        nonce: challenge.nonce,
        callback: (response: { credential?: string }) => {
          if (response?.credential) void submitCredential(response.credential);
          else setError("Google did not return a sign-in credential. Please try again.");
        },
        auto_select: !explicitlyLoggedOut,
        cancel_on_tap_outside: true,
        context: "signin",
        ux_mode: "popup",
        itp_support: true,
        use_fedcm_for_prompt: true,
      });
      window.google.accounts.id.renderButton(buttonRef.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        logo_alignment: "left",
        width: Math.min(360, Math.max(240, buttonRef.current.clientWidth || 320)),
      });

      // Offer the browser's Google account prompt on return visits, but only
      // while Learnora has no explicit signed-out marker.
      if (!explicitlyLoggedOut) {
        window.google.accounts.id.prompt();
      }
    } catch (cause: any) {
      setError(cause?.message || "Google sign-in could not be loaded. Please reload and try again.");
    } finally {
      initialising.current = false;
    }
  }, [submitCredential]);

  useEffect(() => {
    if (window.google?.accounts?.id) initialise();
  }, [initialise]);

  const maxBirthDate = (() => {
    const date = new Date();
    date.setFullYear(date.getFullYear() - 13);
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  })();

  if (!CLIENT_ID) return null;

  return <div className="grid gap-4">
    <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onLoad={initialise}/>
    <div className="flex min-h-11 justify-center" ref={buttonRef} aria-label="Continue with Google"/>
    {busy && <p className="text-center text-xs text-slate-400">Verifying your Google account…</p>}
    {accountDeactivated && <section role="status" className="rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] p-4">
      <h3 className="text-sm font-semibold text-[var(--text-heading)]">Your account is temporarily deactivated</h3>
      <p className="mt-2 text-xs leading-6 text-[var(--text-muted)]">You can restore your account and learning history within 30 days. Select Reactivate account to continue. After the recovery period, your sign-in account and live operational records will be permanently deleted, while the permanent learner-history archive will be retained.</p>
      <button type="button" onClick={() => void reactivateWithGoogle()} disabled={busy} className="mt-4 min-h-11 w-full rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">{busy ? "Reactivating…" : "Reactivate account"}</button>
    </section>}
    {profileRequired && <form onSubmit={event => { event.preventDefault(); if (!dateOfBirth || !ageConfirmed || !truthConfirmed || !termsAccepted) { setError("Complete the required profile confirmations before creating your account."); return; } void submitCredential(credential, true); }} className="grid gap-3 rounded-xl border border-white/10 bg-white/[.03] p-4">
      <div><h3 className="text-sm font-semibold text-slate-200">Complete your Learnora profile</h3><p className="mt-1 text-xs leading-5 text-slate-400">Google has verified your email. We still need a few details required for every new Learnora account.</p></div>
      <label className="grid gap-1.5 text-xs text-slate-300">Date of birth<input type="date" required value={dateOfBirth} max={maxBirthDate} onChange={event => setDateOfBirth(event.target.value)} className="field"/></label>
      <label className="flex items-start gap-2 text-xs leading-5 text-slate-400"><input type="checkbox" checked={ageConfirmed} onChange={event => setAgeConfirmed(event.target.checked)} className="mt-1 accent-[#d5b15b]"/>I confirm that I am at least 13 years old.</label>
      <label className="flex items-start gap-2 text-xs leading-5 text-slate-400"><input type="checkbox" checked={truthConfirmed} onChange={event => setTruthConfirmed(event.target.checked)} className="mt-1 accent-[#d5b15b]"/>I confirm that my date of birth and registration information are accurate.</label>
      <label className="flex items-start gap-2 text-xs leading-5 text-slate-400"><input type="checkbox" checked={termsAccepted} onChange={event => setTermsAccepted(event.target.checked)} className="mt-1 accent-[#d5b15b]"/>I agree to the <a href="/terms" target="_blank" rel="noreferrer" className="gold underline">Terms of Use</a> and acknowledge the <a href="/privacy" target="_blank" rel="noreferrer" className="gold underline">Privacy Policy</a>.</label>
      <button disabled={busy} className="min-h-11 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">{busy ? "Creating account…" : "Complete Google sign-up"}</button>
    </form>}
    {error && <p role="alert" className="flex items-start gap-2 text-xs leading-5 text-red-400"><AlertCircle size={15} className="mt-0.5 shrink-0"/>{error}</p>}
  </div>;
}
