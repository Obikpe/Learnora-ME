import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import DashboardSessionGuard from "../../components/dashboard/DashboardSessionGuard";
import { getServerCurrentUser } from "../../lib/server/auth";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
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
