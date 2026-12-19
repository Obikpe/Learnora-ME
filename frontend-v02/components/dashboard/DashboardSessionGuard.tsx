"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { request } from "../../lib/api/client";

type DashboardSessionValue = { user: any | null };

const DashboardSessionContext = createContext<DashboardSessionValue>({ user: null });

export function useDashboardSession() {
  return useContext(DashboardSessionContext);
}

function hasLocalLogoutMarker(): boolean {
  try {
    return sessionStorage.getItem("phx_logged_out") === "1" || localStorage.getItem("phx_logged_out") === "1";
  } catch {
    return false;
  }
}

function apiErrorStatus(error: unknown): number {
  return typeof error === "object" && error !== null && "status" in error
    ? Number((error as { status?: unknown }).status || 0)
    : 0;
}

function apiErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Your account needs attention before you can continue.";
}

async function verifySessionWithRetry() {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await request<any>("/auth/me");
    } catch (error: unknown) {
      lastError = error;
      const status = apiErrorStatus(error);
      if ([401, 403, 409].includes(status) || attempt === 2) break;
      await new Promise(resolve => window.setTimeout(resolve, attempt === 0 ? 350 : 900));
    }
  }
  throw lastError;
}

export default function DashboardSessionGuard({
  children,
  initialUser = null,
  initialUnavailable = false,
}: {
  children: React.ReactNode;
  initialUser?: any;
  initialUnavailable?: boolean;
}) {
  const [sessionUser, setSessionUser] = useState<any>(initialUser);
  const [authorised, setAuthorised] = useState(Boolean(initialUser));
  const [checking, setChecking] = useState(!initialUser);
  const [error, setError] = useState("");
  const [retryable, setRetryable] = useState(initialUnavailable);

  const signIn = useCallback(() => {
    const next = window.location.pathname + window.location.search + window.location.hash;
    window.location.replace("/login?next=" + encodeURIComponent(next || "/dashboard"));
  }, []);

  const validate = useCallback(async () => {
    setChecking(true);
    try {
      const user = await verifySessionWithRetry();
      setSessionUser(user);
      setAuthorised(true);
      setError("");
      setRetryable(false);
    } catch (cause: unknown) {
      const status = apiErrorStatus(cause);
      if (status === 401 || status === 403) {
        setSessionUser(null);
        setAuthorised(false);
        setRetryable(false);
        signIn();
        return;
      }
      if (status === 409) {
        setSessionUser(null);
        setAuthorised(false);
        setRetryable(false);
        setError(apiErrorMessage(cause));
        return;
      }
      setError("We could not verify your Learnora session just now. Your current page is being kept open while we retry.");
      setRetryable(true);
    } finally {
      setChecking(false);
    }
  }, [signIn]);

  useEffect(() => {
    let active = true;
    const runValidation = async () => {
      try {
        const user = await verifySessionWithRetry();
        if (active) {
          setSessionUser(user);
          setAuthorised(true);
          setError("");
          setRetryable(false);
        }
      } catch (cause: unknown) {
        if (!active) return;
        const status = apiErrorStatus(cause);
        if (status === 401 || status === 403) {
          setSessionUser(null);
          setAuthorised(false);
          setRetryable(false);
          signIn();
          return;
        }
        if (status === 409) {
          setSessionUser(null);
          setAuthorised(false);
          setRetryable(false);
          setError(apiErrorMessage(cause));
          return;
        }
        setError("We’re having trouble verifying your session. Your current page is being kept open while we retry.");
        setRetryable(true);
      } finally {
        if (active) setChecking(false);
      }
    };

    if (hasLocalLogoutMarker()) signIn();
    else if (!initialUser) void runValidation();
    const onPageShow = () => {
      if (hasLocalLogoutMarker()) signIn();
      else void runValidation();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === "phx_logged_out" && event.newValue === "1") signIn();
    };
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("storage", onStorage);
    };
  }, [initialUser, signIn]);

  useEffect(() => {
    if (checking || !retryable) return;
    const timer = window.setTimeout(() => { void validate(); }, 8000);
    return () => window.clearTimeout(timer);
  }, [checking, retryable, validate]);

  if (!authorised) {
    return (
      <main className="min-h-screen bg-[var(--bg)] p-6">
        <div className="mx-auto max-w-5xl pt-12">
          {checking ? (
            <section role="status" className="mx-auto max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
              <div className="flex items-center gap-3">
                <span className="size-2 animate-pulse rounded-full bg-[var(--primary)]" />
                <h1 className="text-base font-semibold text-[var(--text-heading)]">Restoring your learning workspace</h1>
              </div>
              <p className="mt-3 text-sm leading-7 text-[var(--text-muted)]">We’re securely checking your session. Your current page will stay in place.</p>
              <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-[var(--bg-soft)]"><div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--primary)]" /></div>
            </section>
          ) : (
            <section role="alert" className="mx-auto max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
              <h1 className="text-xl font-bold text-[var(--text-heading)]">Your learning workspace is unavailable</h1>
              <p className="mt-3 text-sm leading-7 text-[var(--text-muted)]">{error || "Your session could not be verified."}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button type="button" onClick={signIn} className="inline-flex min-h-10 items-center rounded-lg border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text-heading)]">Sign in</button>
                <a href="mailto:learnorame@gmail.com" className="inline-flex min-h-10 items-center px-2 text-sm font-semibold text-[var(--primary)]">Contact support</a>
              </div>
            </section>
          )}
        </div>
      </main>
    );
  }

  return (
    <DashboardSessionContext.Provider value={{ user: sessionUser }}>
      {children}
      {error && <div role="status" className="fixed bottom-4 right-4 z-[90] max-w-sm rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-xs leading-5 text-[var(--text-muted)] shadow-lg">{error}</div>}
    </DashboardSessionContext.Provider>
  );
}
