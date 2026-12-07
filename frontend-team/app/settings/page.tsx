"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, BrainCircuit, Database, HardDrive, ShieldCheck } from "lucide-react";
import Shell from "../../components/Shell";
import { aiHealth, request, teamMe } from "../../lib/api";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";

type StudioAccess = {
  ai?: { enabled?: boolean; provider?: string | null; model?: string | null; credentials_configured?: boolean; ready?: boolean };
  media_storage?: { r2_configured?: boolean };
  database_schema_ready?: boolean;
};

export default function WorkspaceSettingsPage() {
  const [user, setUser] = useState<any>(null);
  const [studio, setStudio] = useState<StudioAccess | null>(null);
  const [publishAccess, setPublishAccess] = useState<any>(null);
  const [health, setHealth] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [account, studioResult, publishResult, healthResult] = await Promise.all([
        teamMe(),
        request<StudioAccess>("/course-studio/access"),
        request<any>("/course-studio/publish-access"),
        aiHealth(),
      ]);
      setUser(account);
      setStudio(studioResult);
      setPublishAccess(publishResult);
      setHealth(healthResult);
    } catch (reason: unknown) {
      if ((reason as { status?: number })?.status === 401) window.location.assign("/login");
      setError(reason instanceof Error ? reason.message : "Workspace readiness could not be loaded.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const aiReady = Boolean(studio?.ai?.enabled && studio?.ai?.credentials_configured && studio?.ai?.ready);
  const r2Ready = Boolean(studio?.media_storage?.r2_configured);
  const dbReady = Boolean(studio?.database_schema_ready);
  const cards = [
    { label: "Internal session", value: user ? "Verified" : "Not verified", detail: user?.status || "No staff session", icon: ShieldCheck, ready: Boolean(user) },
    { label: "AI configuration", value: aiReady ? "Configured" : "Needs configuration", detail: [studio?.ai?.provider, studio?.ai?.model].filter(Boolean).join(" · ") || "Provider configuration unavailable", icon: BrainCircuit, ready: aiReady },
    { label: "Video storage", value: r2Ready ? "Configured" : "Not configured", detail: r2Ready ? "Cloudflare R2 connection is available" : "R2 credentials and bucket configuration are required", icon: HardDrive, ready: r2Ready },
    { label: "Course database", value: dbReady ? "Ready" : "Not ready", detail: dbReady ? "Course Studio schema checks passed" : "Course Studio schema check did not pass", icon: Database, ready: dbReady },
    { label: "Publishing access", value: publishAccess?.can_publish ? "Granted" : "Not granted", detail: publishAccess?.reason || "Permission and production requirements", icon: Activity, ready: Boolean(publishAccess?.can_publish) },
  ];

  useEffect(() => {
    publishStaffAssistantContext("Workspace settings", JSON.stringify({
      api_base_url: process.env.NEXT_PUBLIC_API_URL || "same-origin default",
      staff_status: user?.status || null,
      roles: user?.roles || [],
      ai: studio?.ai || null,
      r2_configured: r2Ready,
      database_schema_ready: dbReady,
      can_publish: Boolean(publishAccess?.can_publish),
      ai_provider_configuration: (health?.providers || []).map((provider:any)=>({provider_key:provider.provider_key,enabled:provider.enabled,api_key_configured:provider.api_key_configured,default_model:provider.default_model})),
      note: "Read-only readiness status. Secret values are never exposed in this workspace.",
    }));
  }, [user, studio, r2Ready, dbReady, publishAccess, health]);

  if (loading && !user) return <div className="grid min-h-screen place-items-center bg-[var(--bg)] text-sm text-slate-500">Checking workspace configuration…</div>;
  if (user && !["platform.view","content.generate","content.manage","ai.manage"].every((permission:string)=>(user.permissions||[]).includes(permission))) {
    return <Shell roles={user.roles || []} active="settings"><p className="border border-amber-300/20 p-4 text-sm text-amber-100">Your staff role cannot view workspace configuration.</p></Shell>;
  }

  return (
    <Shell roles={user?.roles || []} active="settings">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[.1] pb-6"><div><p className="section-kicker">Platform governance</p><h1 className="mt-3 font-display text-4xl tracking-tight">Workspace settings</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Read-only configuration and readiness checks. API secrets and provider credentials are managed in the deployment environment and are never displayed here.</p></div><button type="button" onClick={() => void load()} disabled={loading} className="mini min-h-10 px-3 text-xs disabled:opacity-50">{loading?"Refreshing…":"Refresh readiness"}</button></header>
      {error && <p role="alert" className="mt-5 border border-red-300/20 p-3 text-sm text-red-200">{error}</p>}
      <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cards.map(card=>{const Icon=card.icon;return <article key={card.label} className="border border-white/[.1] bg-[#11171e] p-5"><div className="flex items-center justify-between"><Icon size={18} className="text-[var(--gold2)]"/><span className={"text-[10px] uppercase tracking-wider "+(card.ready?"text-emerald-200":"text-amber-200")}>{card.ready?"Ready":"Attention"}</span></div><p className="mt-4 text-xs text-slate-500">{card.label}</p><p className="mt-1 text-xl font-semibold text-slate-100">{card.value}</p><p className="mt-2 text-xs leading-5 text-slate-500">{card.detail}</p></article>;})}</section>
      <section className="mt-6 border border-white/[.1] bg-[#11171e] p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-sm font-semibold text-white">AI provider configuration</h2><p className="mt-1 text-xs text-slate-500">Configured provider flags and credential presence; this is not a live provider request.</p></div><p className="text-xs text-slate-400">{health?.summary?.enabled_profiles||0} enabled profiles · {health?.summary?.profiles||0} total profiles</p></div><div className="mt-3 grid gap-2 sm:grid-cols-2">{(health?.providers||[]).map((provider:any)=><div key={provider.provider_key} className="flex items-center justify-between gap-3 border border-white/[.08] px-3 py-3"><div><p className="text-xs font-medium text-slate-200">{provider.provider_key}</p><p className="mt-1 text-[10px] text-slate-500">{provider.default_model||"No default model"}</p></div><div className="text-right"><p className="text-[10px] text-slate-400">{provider.enabled?"Enabled":"Disabled"}</p><p className={"mt-1 text-[10px] "+(provider.api_key_configured?"text-emerald-200":"text-amber-200")}>{provider.api_key_configured?"Credential configured":"Credential missing"}</p></div></div>)}</div><p className="mt-3 text-[10px] text-slate-600">{health?.summary?.recent_failures||0} recent failures · {health?.summary?.recent_fallbacks||0} fallbacks · average latency {health?.summary?.average_latency_ms||0} ms</p></section>
      <p className="mt-4 text-xs leading-5 text-slate-600">This screen reports current configuration; it does not edit deployment secrets or database schema. Video publication remains blocked until the configured storage and renderer requirements are satisfied.</p>
    </Shell>
  );
}
