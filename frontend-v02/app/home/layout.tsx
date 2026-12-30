import { redirect } from "next/navigation";
import { getServerCurrentUser } from "../../lib/server/auth";
import DashboardSessionGuard from "../../components/dashboard/DashboardSessionGuard";

export const metadata = { robots: { index: false, follow: false } };

export default async function LearnerHomeLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerCurrentUser();
  if (session.status === "anonymous") redirect("/login?next=%2Fhome");

  return (
    <DashboardSessionGuard
      initialUser={session.status === "authenticated" ? session.user : null}
      initialUnavailable={session.status === "unavailable"}
    >
      {children}
    </DashboardSessionGuard>
  );
}
