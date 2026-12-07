"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { clearToken, setToken, teamMe, token } from "../lib/api";

const IDLE_LIMIT_MS = 10 * 60 * 1000;

export default function SessionGuard() {
  const pathname = usePathname();
  const router = useRouter();
  const [retryCount, setRetryCount] = useState(0);
  const [sessionIssue, setSessionIssue] = useState("");

  useEffect(() => {
    if (pathname === "/login" || pathname === "/forgot-password") return;
    let active = true;
    let timer: number | undefined;
    const events = ["pointerdown", "keydown", "mousemove", "touchstart", "scroll"];
    let lastWrite = 0;

    const markActivity = () => {
      if (!token()) return;
      const now = Date.now();
      if (now - lastWrite >= 5000) {
        sessionStorage.setItem("learnora_team_last_activity", String(now));
        lastWrite = now;
      }
    };

    const checkIdle = () => {
      if (!token()) {
        router.replace("/login");
        return;
      }
      const raw = sessionStorage.getItem("learnora_team_last_activity");
      const last = raw ? Number(raw) : Date.now();
      if (!Number.isFinite(last) || Date.now() - last >= IDLE_LIMIT_MS) {
        void clearToken().then(() => router.replace("/login?reason=idle"));
      }
    };

    const restoreCookieSession = async () => {
      try {
        const account = await teamMe();
        if (!active) return;
        if (account?.status === "pending_activation" && pathname !== "/account") {
          router.replace("/account?required=1");
          return;
        }
        setSessionIssue("");
        if (!token()) setToken();
        if (!sessionStorage.getItem("learnora_team_last_activity")) {
          sessionStorage.setItem("learnora_team_last_activity", String(Date.now()));
        }
        markActivity();
        checkIdle();
        timer = window.setInterval(checkIdle, 15000);
        events.forEach(event => window.addEventListener(event, markActivity, { passive: true }));
        document.addEventListener("visibilitychange", checkIdle);
      } catch (reason: unknown) {
        if (!active) return;
        const status = (reason as { status?: number })?.status;
        if (status === 401) {
          sessionStorage.removeItem("learnora_team_token");
          sessionStorage.removeItem("learnora_team_last_activity");
          sessionStorage.removeItem("learnora_team_session_epoch");
          router.replace("/login");
          return;
        }
        setSessionIssue(reason instanceof Error
          ? reason.message
          : "We could not verify your Teams session because the service is temporarily unavailable.");
      }
    };

    void restoreCookieSession();
    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
      events.forEach(event => window.removeEventListener(event, markActivity));
      document.removeEventListener("visibilitychange", checkIdle);
    };
  }, [pathname, retryCount, router]);

  if (!sessionIssue || pathname === "/login" || pathname === "/forgot-password") return null;

  return (
    <div role="alert" className="fixed inset-x-0 top-0 z-[100] flex flex-wrap items-center justify-center gap-3 border-b border-amber-300/20 bg-[#241d10] px-4 py-3 text-xs text-amber-100 shadow-xl">
      <span>{sessionIssue}</span>
      <button type="button" onClick={() => setRetryCount(value => value + 1)} className="min-h-8 border border-amber-100/25 px-3 font-semibold hover:bg-white/[.06]">
        Retry session check
      </button>
    </div>
  );
}
