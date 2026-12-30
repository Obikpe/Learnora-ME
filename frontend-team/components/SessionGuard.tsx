"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { setToken, teamMe, token } from "../lib/api";

export default function SessionGuard() {
  const pathname = usePathname();
  const router = useRouter();
  const [retryCount, setRetryCount] = useState(0);
  const [sessionIssue, setSessionIssue] = useState("");

  useEffect(() => {
    if (pathname === "/login" || pathname === "/forgot-password") return;
    let active = true;

    const restoreCookieSession = async () => {
      try {
        const account = await teamMe();
        if (!active) return;
        if (account?.status === "pending_activation" && pathname !== "/account") {
          router.replace("/account?required=1");
          return;
        }
        setSessionIssue("");
        // The HttpOnly cookie is shared across tabs. The sessionStorage marker
        // is only a per-tab convenience; it is never used to decide auth.
        if (!token()) setToken();
      } catch (reason: unknown) {
        if (!active) return;
        const status = (reason as { status?: number })?.status;
        if (status === 401) {
          sessionStorage.removeItem("learnora_team_token");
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
