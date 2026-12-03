"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity, ArrowRight, BrainCircuit, Clock3, LoaderCircle,
  RefreshCw, Save, ShieldCheck, Sparkles, XCircle,
} from "lucide-react";
import Shell from "../../components/Shell";
import { aiHealth, aiProfiles, teamMe, updateAiProfile, testAiProfile } from "../../lib/api";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";

type StaffUser = { name?: string; roles?: string[] };
type AIProfile = {
  profile_key: string;
  display_name: string;
  description?: string;
  provider_key: string;
  model: string;
  fallback_provider_key?: string | null;
  fallback_model?: string | null;
  temperature: number;
  max_output_tokens: number;
  enabled: boolean;
  provider_configured?: boolean;
  validation_errors?: string[];
  provider_supported?: boolean;
};
type TestState = {
  status: string;
  success?: boolean;
  latency_ms?: number;
  provider?: string;
  model?: string;
  fallback_used?: boolean;
  fallback_reason?: string;
  error?: string;
  errors?: string[];
};
type HealthSummary = {
  profiles: number;
  enabled_profiles: number;
  providers: number;
  enabled_providers: number;
  recent_requests: number;
  recent_failures: number;
  average_latency_ms: number | null;
};
type HealthProvider = { provider_key: string; display_name: string; enabled: boolean; api_key_configured: boolean };
type HealthLimit = { requests_per_day?: number | null; requests_per_month?: number | null; max_input_chars?: number; max_output_tokens?: number };
type AIHealth = { summary?: HealthSummary; providers?: HealthProvider[]; limits?: HealthLimit[] };

const inputClass = "mt-1 min-h-11 w-full rounded-lg border border-white/[.1] bg-[#0b0f14] px-3 py-2 text-sm text-slate-200 outline-none focus:border-[var(--gold)]";

export default function AIOperations() {
  const router = useRouter();
  const [user, setUser] = useState<StaffUser | null>(null);
  const [profiles, setProfiles] = useState<AIProfile[]>([]);
  const [health, setHealth] = useState<AIHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState("");
  const [testing, setTesting] = useState("");
  const [tests, setTests] = useState<Record<string, TestState>>({});
  const [error, setError] = useState("");

  const load = useCallback(async (isActive: () => boolean = () => true, refresh = false) => {
    if (!isActive()) return;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const [account, profileResult, healthResult] = await Promise.all([teamMe(), aiProfiles(), aiHealth()]);
      if (!isActive()) return;
      setUser(account);
      setProfiles(profileResult.profiles || []);
      setHealth(healthResult);
    } catch (reason: unknown) {
      if (!isActive()) return;
      const status = (reason as { status?: number })?.status;
      if (status === 401) {
        router.replace("/login");
        return;
      }
      setError(reason instanceof Error ? reason.message : "AI operations could not be loaded. Please retry.");
    } finally {
      if (isActive()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) void load(() => active); });
    return () => { active = false; };
  }, [load]);

  const save = async (profile: AIProfile) => {
    setSaving(profile.profile_key);
    setError("");
    try {
      const result = await updateAiProfile(profile.profile_key, {
        model: profile.model.trim(),
        provider_key: profile.provider_key.trim(),
        fallback_provider_key: profile.fallback_provider_key?.trim() || null,
        fallback_model: profile.fallback_model?.trim() || null,
        temperature: Number(profile.temperature),
        max_output_tokens: Number(profile.max_output_tokens),
        enabled: Boolean(profile.enabled),
      });
      setProfiles(current => current.map(item => item.profile_key === profile.profile_key
        ? { ...result.profile, validation_errors: result.profile.validation_errors || [] }
        : item));
      const latestHealth = await aiHealth();
      setHealth(latestHealth);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Unable to save this AI profile.");
    } finally {
      setSaving("");
    }
  };

  const test = async (profile: AIProfile) => {
    setTesting(profile.profile_key);
    setError("");
    try {
      const result = await testAiProfile(profile.profile_key);
      setTests(current => ({ ...current, [profile.profile_key]: result }));
      setHealth(await aiHealth());
    } catch (reason: unknown) {
      setTests(current => ({
        ...current,
        [profile.profile_key]: { status: "error", error: reason instanceof Error ? reason.message : "The live provider test failed." },
      }));
    } finally {
      setTesting("");
    }
  };

  const updateProfile = (key: string, patch: Partial<AIProfile>) => {
    setProfiles(current => current.map(profile => profile.profile_key === key ? { ...profile, ...patch } : profile));
  };

  useEffect(() => {
    publishStaffAssistantContext("AI operations", JSON.stringify({
      page_data_loading: loading,
      refreshing,
      health_summary: health?.summary || null,
      providers: (health?.providers || []).map(provider => ({
        provider_key: provider.provider_key,
        display_name: provider.display_name,
        enabled: provider.enabled,
        api_key_configured: provider.api_key_configured,
      })),
      profiles: profiles.map(profile => ({
        profile_key: profile.profile_key,
        display_name: profile.display_name,
        provider_key: profile.provider_key,
        model: profile.model,
        enabled: profile.enabled,
        provider_configured: profile.provider_configured,
        provider_supported: profile.provider_supported,
        validation_error_count: profile.validation_errors?.length || 0,
      })),
      recent_profile_tests: Object.entries(tests).map(([profileKey, result]) => ({
        profile_key: profileKey,
        status: result.status,
        success: result.success ?? false,
        provider: result.provider || null,
        model: result.model || null,
        latency_ms: result.latency_ms || null,
        fallback_used: result.fallback_used ?? null,
        error_present: Boolean(result.error || result.errors?.length),
      })),
      currently_testing_profile: testing || null,
      currently_saving_profile: saving || null,
      note: "Provider credentials and secret values are never included in this page context.",
    }));
  }, [health, profiles, tests, testing, saving, loading, refreshing]);

  if (loading) {
    return <div className="grid min-h-screen place-items-center bg-[var(--bg)] text-sm text-slate-500"><span className="inline-flex items-center gap-2"><LoaderCircle size={16} className="animate-spin" /> Loading AI operations…</span></div>;
  }

  if (!user || !(user.roles || []).some(role => ["super_admin", "platform_admin"].includes(role))) {
    return (
      <main className="grid min-h-screen place-items-center bg-[var(--bg)] px-5 text-[var(--text)]">
        <section className="w-full max-w-lg border border-white/[.1] bg-[#11171e] p-7">
          <ShieldCheck size={22} className="text-[var(--gold2)]" />
          <h1 className="mt-4 font-display text-3xl">AI operations access unavailable</h1>
          <p role="alert" className="mt-3 text-sm leading-6 text-slate-400">{error || "This workspace is restricted to platform administrators."}</p>
          <div className="mt-6 flex flex-wrap gap-3"><button type="button" onClick={() => void load()} className="action">Retry</button><Link href="/" className="inline-flex min-h-10 items-center border border-white/[.15] px-3 text-xs text-slate-300">Return to workspace</Link></div>
        </section>
      </main>
    );
  }

  const summary = health?.summary;

  return (
    <Shell roles={user.roles || []} active="ai-operations">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="section-kicker">Platform controls / Intelligence</p>
          <h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">AI operations</h1>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">Manage the provider profiles that power Learnora&apos;s AI workflows. Configuration changes stay server-side and are tested before production use.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void load(() => true, true)} disabled={refreshing} className="inline-flex min-h-10 items-center gap-2 border border-white/[.14] px-3 text-xs text-slate-300 hover:border-white/[.25] disabled:opacity-50">
            {refreshing ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />} Refresh status
          </button>
          <Link href="/course-studio" className="action inline-flex min-h-10 items-center gap-2 px-3 text-xs"><Sparkles size={14} /> Course Studio <ArrowRight size={14} /></Link>
        </div>
      </header>

      {error && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 border border-red-300/20 bg-red-300/[.04] p-4 text-sm text-red-200"><span>{error}</span><button type="button" onClick={() => void load()} className="min-h-9 border border-red-200/20 px-3 text-xs">Retry</button></div>}

      {summary && <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Metric label="AI profiles" value={summary.profiles + " total · " + summary.enabled_profiles + " enabled"} icon={BrainCircuit} />
        <Metric label="Providers" value={summary.providers + " total · " + summary.enabled_providers + " enabled"} icon={Activity} />
        <Metric label="Recent requests" value={String(summary.recent_requests)} icon={Sparkles} />
        <Metric label="Recent failures" value={String(summary.recent_failures)} icon={XCircle} />
        <Metric label="Average latency" value={summary.average_latency_ms == null ? "Unavailable" : summary.average_latency_ms + " ms"} icon={Clock3} />
      </section>}

      <section className="mb-6 border border-white/[.1] bg-[#11171e] p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-200"><ShieldCheck size={16} className="text-[var(--gold2)]" /> AI control path</div>
        <p className="mt-2 text-sm text-slate-400">Learnora feature → AI profile → provider → model → gateway → language model.</p>
        <div className="mt-4 grid gap-3 text-xs leading-6 text-slate-500 md:grid-cols-3">
          <p>Provider credentials remain in server-side environment variables. They are never displayed or sent to the browser.</p>
          <p>Connection tests use a fixed harmless prompt and report the provider, model, latency and fallback result.</p>
          <p>Course creators use Course Studio; they do not need to configure providers or manage API credentials.</p>
        </div>
        {health?.providers?.length ? <div className="mt-4 flex flex-wrap gap-2">
          {health.providers.map(provider => <span key={provider.provider_key} className={"inline-flex items-center gap-2 border px-3 py-2 text-xs " + (provider.enabled && provider.api_key_configured ? "border-emerald-300/20 text-emerald-200" : "border-amber-300/20 text-amber-100")}>
            <span className={"size-1.5 rounded-full " + (provider.enabled && provider.api_key_configured ? "bg-emerald-300" : "bg-amber-300")} />
            {provider.display_name}: {provider.enabled ? provider.api_key_configured ? "key configured" : "key missing" : "disabled"}
          </span>)}
        </div> : <p className="mt-4 text-xs text-slate-600">Provider readiness is unavailable until the health endpoint responds.</p>}
        {health?.limits?.[0] && <p className="mt-4 border-t border-white/[.08] pt-3 text-xs text-slate-500">
          Active global limit: {health.limits[0].requests_per_day ?? "—"} requests/day{health.limits[0].requests_per_month != null ? " · " + health.limits[0].requests_per_month + " requests/month" : ""} · max {health.limits[0].max_input_chars ?? "—"} input characters · max {health.limits[0].max_output_tokens ?? "—"} output tokens.
        </p>}
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3"><div><p className="section-kicker">Configuration profiles</p><h2 className="mt-2 font-display text-3xl">AI capabilities</h2></div><span className="text-xs text-slate-600">{profiles.length} profile(s)</span></div>
        {profiles.length === 0 ? <div className="border border-white/[.1] bg-[#11171e] p-7 text-sm text-slate-500">No AI profiles were returned. Refresh the workspace or check the AI profile service.</div> : profiles.map(profile => {
          const validation = profile.validation_errors || [];
          const testResult = tests[profile.profile_key];
          const healthy = testResult?.success === true;
          return (
            <article key={profile.profile_key} className="border border-white/[.1] bg-[#11171e] p-5 sm:p-6">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <div className="min-w-0"><h3 className="text-lg font-semibold text-slate-100">{profile.display_name}</h3><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">{profile.description}</p><p className="mt-2 text-[10px] uppercase tracking-[.15em] text-slate-600">{profile.profile_key}</p></div>
                <div className="flex flex-wrap gap-2 text-[10px] font-semibold uppercase tracking-wider">
                  <span className={"border px-2.5 py-1 " + (profile.provider_configured ? "border-emerald-300/20 text-emerald-200" : "border-amber-300/20 text-amber-100")}>{profile.provider_configured ? "Provider key configured" : "Provider key missing"}</span>
                  <span className={"border px-2.5 py-1 " + (validation.length ? "border-red-300/20 text-red-200" : "border-emerald-300/20 text-emerald-200")}>{validation.length ? validation.length + " config issue(s)" : "Configuration valid"}</span>
                  {testResult && <span className={"border px-2.5 py-1 " + (healthy ? "border-emerald-300/20 text-emerald-200" : "border-red-300/20 text-red-200")}>{healthy ? "Connection healthy" : "Test failed"}</span>}
                </div>
              </div>

              <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                <label className="text-xs text-slate-400">Provider key<input value={profile.provider_key || ""} onChange={event => updateProfile(profile.profile_key, { provider_key: event.target.value })} className={inputClass} /></label>
                <label className="text-xs text-slate-400">Primary model<input value={profile.model || ""} onChange={event => updateProfile(profile.profile_key, { model: event.target.value })} className={inputClass} /></label>
                <label className="text-xs text-slate-400">Fallback provider<input value={profile.fallback_provider_key || ""} onChange={event => updateProfile(profile.profile_key, { fallback_provider_key: event.target.value })} placeholder="Optional" className={inputClass} /></label>
                <label className="text-xs text-slate-400">Fallback model<input value={profile.fallback_model || ""} onChange={event => updateProfile(profile.profile_key, { fallback_model: event.target.value })} placeholder="Optional" className={inputClass} /></label>
                <label className="text-xs text-slate-400">Temperature<input type="number" min="0" max="2" step="0.1" value={profile.temperature ?? 0.3} onChange={event => updateProfile(profile.profile_key, { temperature: Number(event.target.value) })} className={inputClass} /></label>
                <label className="text-xs text-slate-400">Maximum output tokens<input type="number" min="100" max="16000" value={profile.max_output_tokens ?? 1200} onChange={event => updateProfile(profile.profile_key, { max_output_tokens: Number(event.target.value) })} className={inputClass} /></label>
              </div>

              <label className="mt-4 inline-flex min-h-10 items-center gap-3 text-xs text-slate-300"><input type="checkbox" checked={Boolean(profile.enabled)} onChange={event => updateProfile(profile.profile_key, { enabled: event.target.checked })} className="size-4 accent-[var(--gold)]" /> Enable this AI capability</label>

              {validation.length > 0 && <div className="mt-4 border border-red-300/20 bg-red-300/[.04] p-3 text-xs leading-6 text-red-200">{validation.join(" ")}</div>}
              {testResult && <div className="mt-4 border border-white/[.1] bg-[#0c1015] p-4 text-xs leading-6 text-slate-400">
                <p>Status: {testResult.status}{testResult.provider ? " · " + testResult.provider : ""}{testResult.model ? " · " + testResult.model : ""}{testResult.latency_ms != null ? " · " + testResult.latency_ms + " ms" : ""}</p>
                {testResult.fallback_used && <p className="mt-1 text-amber-200">The primary provider failed; the configured fallback succeeded{testResult.fallback_reason ? " (" + testResult.fallback_reason + ")" : ""}.</p>}
                {testResult.error && <p className="mt-1 text-red-200">{testResult.error}</p>}
                {testResult.errors?.map((message,index) => <p key={index} className="mt-1 text-red-200">{message}</p>)}
              </div>}

              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" disabled={saving === profile.profile_key || testing === profile.profile_key} onClick={() => void save(profile)} className="action inline-flex min-h-10 items-center gap-2 px-4 text-xs disabled:opacity-50">{saving === profile.profile_key ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />} Save profile</button>
                <button type="button" disabled={saving === profile.profile_key || testing === profile.profile_key || !profile.enabled} onClick={() => void test(profile)} className="inline-flex min-h-10 items-center gap-2 border border-white/[.14] px-4 text-xs text-slate-200 hover:border-[var(--gold)] disabled:opacity-40">{testing === profile.profile_key ? <LoaderCircle size={14} className="animate-spin" /> : <Activity size={14} />} Test live connection</button>
              </div>
            </article>
          );
        })}
      </section>
    </Shell>
  );
}

function Metric({ label, value, icon: Icon }: { label: string; value: string; icon: typeof BrainCircuit }) {
  return <div className="flex min-h-24 items-center justify-between border border-white/[.1] bg-[#11171e] px-4 py-4"><div><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-slate-600">{label}</p><p className="mt-2 text-lg font-semibold tabular-nums text-slate-100">{value}</p></div><Icon size={18} className="text-[var(--gold2)]" /></div>;
}
