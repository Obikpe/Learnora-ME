"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowUpRight, BookOpen, Building2, BrainCircuit, Network, ShieldCheck, Users } from "lucide-react";
import Shell from "../../components/Shell";
import { aiHealth, departments, staff, teamMe, teams } from "../../lib/api";
import { contentCourses } from "../../lib/content";
import { organisations } from "../../lib/operations";

export default function PlatformGovernancePage() {
  const [user, setUser] = useState<any>(null);
  const [summary, setSummary] = useState({ organisations: 0, staff: 0, departments: 0, teams: 0, courses: 0, aiProfiles: 0, enabledAiProfiles: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [account, organisationResult, staffResult, departmentResult, teamResult, courseResult, healthResult] = await Promise.all([
        teamMe(), organisations(), staff(), departments(), teams(), contentCourses(), aiHealth(),
      ]);
      setUser(account);
      const profiles = healthResult.profiles || [];
      setSummary({
        organisations: (organisationResult.organisations || []).length,
        staff: (staffResult.staff || []).length,
        departments: (departmentResult.departments || []).length,
        teams: (teamResult.teams || []).length,
        courses: (courseResult.courses || []).length,
        aiProfiles: healthResult.summary?.profiles ?? profiles.length,
        enabledAiProfiles: healthResult.summary?.enabled_profiles ?? profiles.filter((profile: any) => profile.enabled).length,
      });
    } catch (reason: unknown) {
      const status = (reason as { status?: number })?.status;
      if (status === 401 && typeof window !== "undefined") window.location.assign("/login");
      setError(reason instanceof Error ? reason.message : "Platform governance data could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (loading && !user) return <div className="grid min-h-screen place-items-center bg-[var(--bg)] text-sm text-slate-500">Loading platform governance…</div>;
  if (!user || !(user.roles || []).includes("super_admin")) {
    return <main className="grid min-h-screen place-items-center bg-[var(--bg)] p-6 text-slate-300"><section className="max-w-lg border border-white/[.1] bg-[#11171e] p-7"><ShieldCheck size={24} className="text-[var(--gold2)]"/><h1 className="mt-4 text-2xl font-semibold">Platform governance access restricted</h1><p className="mt-3 text-sm text-slate-500">This workspace requires the internal super-administrator role.</p><Link href="/" className="mt-5 inline-flex text-sm text-[var(--gold2)]">Return to command centre</Link></section></main>;
  }

  const cards = [
    { label: "Organisations", value: summary.organisations, href: "/organisations", icon: Building2 },
    { label: "Internal staff", value: summary.staff, href: "/staff", icon: Users },
    { label: "Departments", value: summary.departments, href: "/departments", icon: Network },
    { label: "Internal teams", value: summary.teams, href: "/teams", icon: Users },
    { label: "Courses", value: summary.courses, href: "/courses", icon: BookOpen },
    { label: "Enabled AI profiles", value: summary.enabledAiProfiles + " / " + summary.aiProfiles, href: "/ai-operations", icon: BrainCircuit },
  ];

  return (
    <Shell roles={user.roles || []} active="super-admin">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[.1] pb-6">
        <div><p className="section-kicker">Platform governance</p><h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">Super-administrator overview</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">A live index of the platform areas governed by your internal staff permissions. Changes are made in their dedicated workspaces and audited by the backend.</p></div>
        <button type="button" onClick={() => void load()} disabled={loading} className="mini min-h-10 px-3 text-xs disabled:opacity-50">{loading ? "Refreshing…" : "Refresh overview"}</button>
      </header>
      {error && <p role="alert" className="mt-5 border border-red-300/20 p-3 text-sm text-red-200">{error}</p>}
      <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(card => { const Icon = card.icon; return <Link key={card.href} href={card.href} className="border border-white/[.1] bg-[#11171e] p-5 transition hover:border-[var(--gold)]/40"><div className="flex items-center justify-between"><Icon size={18} className="text-[var(--gold2)]"/><ArrowUpRight size={15} className="text-slate-600"/></div><p className="mt-4 text-xs text-slate-500">{card.label}</p><p className="mt-1 text-3xl font-semibold tabular-nums text-slate-100">{card.value}</p></Link>; })}
      </section>
      <section className="mt-6 grid gap-4 lg:grid-cols-2">
        <article className="border border-white/[.1] bg-[#11171e] p-5"><div className="flex items-center gap-2"><ShieldCheck size={17} className="text-[var(--gold2)]"/><h2 className="text-sm font-semibold text-white">Access and accountability</h2></div><p className="mt-3 text-sm leading-6 text-slate-400">Staff roles and effective permission keys are enforced by the internal API. The workspace navigation is not the security boundary.</p><div className="mt-4 flex flex-wrap gap-2"><Link href="/staff" className="action px-3 py-2 text-xs">Manage staff roles</Link><Link href="/activity" className="inline-flex min-h-9 items-center border border-white/[.15] px-3 text-xs text-slate-300">View activity</Link><Link href="/security" className="inline-flex min-h-9 items-center border border-white/[.15] px-3 text-xs text-slate-300">Security matrix</Link><Link href="/settings" className="inline-flex min-h-9 items-center border border-white/[.15] px-3 text-xs text-slate-300">Workspace readiness</Link></div></article>
        <article className="border border-white/[.1] bg-[#11171e] p-5"><div className="flex items-center gap-2"><Activity size={17} className="text-[var(--gold2)]"/><h2 className="text-sm font-semibold text-white">AI and production</h2></div><p className="mt-3 text-sm leading-6 text-slate-400">Course generation, review and publication are separate permission-gated stages. AI operations provides provider and profile controls.</p><div className="mt-4 flex flex-wrap gap-2"><Link href="/ai-operations" className="action px-3 py-2 text-xs">AI operations</Link><Link href="/course-studio" className="inline-flex min-h-9 items-center border border-white/[.15] px-3 text-xs text-slate-300">Course Studio</Link></div></article>
      </section>
    </Shell>
  );
}
