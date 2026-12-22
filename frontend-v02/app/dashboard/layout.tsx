import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import DashboardNavigationLoading from "../../components/dashboard/DashboardNavigationLoading";
import DashboardSessionGuard from "../../components/dashboard/DashboardSessionGuard";
import { getServerCurrentUser } from "../../lib/server/auth";

export const metadata: Metadata = { robots: { index: false, follow: false } };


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

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers();
  const requestedPath = (requestHeaders.get("x-learnora-path") || "/dashboard").split("?")[0];
  const isMyLearning = requestedPath === "/dashboard" || requestedPath === "/dashboard/";

  return (
    <Suspense fallback={<DashboardNavigationLoading myLearning={isMyLearning} />}>
      <DashboardSessionBootstrap>{children}</DashboardSessionBootstrap>
    </Suspense>
  );
}
