import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import DashboardSessionGuard from "../../components/dashboard/DashboardSessionGuard";
import { getServerCurrentUser } from "../../lib/server/auth";

export const metadata: Metadata = { robots: { index: false, follow: false } };

function DashboardLoading() {
  return (
    <main className="min-h-screen bg-[var(--bg)] px-5 py-8">
      <section role="status" className="mx-auto mt-16 max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="size-2 animate-pulse rounded-full bg-[var(--primary)]" />
          <h1 className="text-base font-semibold text-[var(--text-heading)]">Preparing your learning workspace</h1>
        </div>
        <p className="mt-3 text-sm leading-7 text-[var(--text-muted)]">We’re restoring this page and checking your secure session.</p>
        <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-[var(--bg-soft)]"><div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--primary)]" /></div>
      </section>
    </main>
  );
}

async function DashboardSessionBootstrap({ children }: { children: React.ReactNode }) {
  const session = await getServerCurrentUser();
  if (session.status === "anonymous") {
    const requestHeaders = await headers();
    const requestedPath = requestHeaders.get("x-learnora-path") || "/dashboard";
    redirect("/login?next=" + encodeURIComponent(requestedPath));
  }

  return (
    <DashboardSessionGuard
      initialUser={session.status === "authenticated" ? session.user : null}
      initialUnavailable={session.status === "unavailable"}
    >
      {children}
    </DashboardSessionGuard>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardSessionBootstrap>{children}</DashboardSessionBootstrap>
    </Suspense>
  );
}
