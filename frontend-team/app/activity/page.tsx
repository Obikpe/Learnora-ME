"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Shell from "../../components/Shell";
import { request, teamMe } from "../../lib/api";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";

type AuditEvent = {
  id: string;
  actor_staff_id?: string | null;
  action: string;
  resource_type?: string | null;
  resource_id?: string | null;
  organisation_id?: string | null;
  success?: boolean | null;
  created_at: string;
};

export default function ActivityPage() {
  const [user, setUser] = useState<any>(null);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (nextOffset = 0, append = false) => {
    try {
      const [account, result] = await Promise.all([
        teamMe(),
        request<any>("/operations/activity?limit=50&offset=" + nextOffset),
      ]);
      setUser(account);
      const rows = Array.isArray(result.events) ? result.events : [];
      setEvents(current => append ? [...current, ...rows] : rows);
      setOffset(nextOffset);
      setHasMore(Boolean(result.pagination?.has_more));
    } catch (reason: unknown) {
      const status = (reason as { status?: number })?.status;
      if (status === 401 && typeof window !== "undefined") window.location.assign("/login");
      setError(reason instanceof Error ? reason.message : "Platform activity could not be loaded.");
    } finally {
      setLoading(false);
      setBusy(false);
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(() => load()); }, [load]);

  const loadMore = async () => { setBusy(true); setError(""); await load(offset + 50, true); };

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return events;
    return events.filter(event => [event.action, event.resource_type, event.resource_id, event.actor_staff_id]
      .filter(Boolean).join(" ").toLowerCase().includes(needle));
  }, [events, query]);

  useEffect(() => {
    publishStaffAssistantContext("Activity", JSON.stringify({
      audit_events_loaded: events.length,
      visible_events: filtered.length,
      failed_events: events.filter(event => event.success === false).length,
      latest_event_at: events[0]?.created_at || null,
      actions: events.slice(0, 12).map(event => ({
        action: event.action,
        resource_type: event.resource_type || null,
        success: event.success ?? null,
        created_at: event.created_at,
      })),
      note: "Permission-checked internal audit metadata only. IP addresses, user agents and event metadata are not sent to the copilot.",
    }));
  }, [events, filtered]);

  if (!user && loading) return <div className="grid min-h-screen place-items-center bg-[var(--bg)] text-sm text-slate-500">Loading activity…</div>;
  if (user && !(user.permissions || []).includes("platform.activity")) {
    return <Shell roles={user.roles || []} active="activity"><p className="border border-amber-300/20 p-4 text-sm text-amber-100">Your staff role does not have permission to view platform activity.</p></Shell>;
  }

  return (
    <Shell roles={user?.roles || []} active="activity">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[.1] pb-6">
        <div><p className="section-kicker">Platform governance</p><h1 className="mt-3 font-display text-4xl tracking-tight">Activity log</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">A permission-checked record of internal platform actions. Personal network details and raw audit metadata are intentionally excluded.</p></div>
        <button type="button" onClick={() => void load(0, false)} disabled={busy} className="mini min-h-10 px-3 text-xs disabled:opacity-50">{busy ? "Refreshing…" : "Refresh"}</button>
      </header>
      {error && <p role="alert" className="mt-5 border border-red-300/20 p-3 text-sm text-red-200">{error}</p>}
      <section className="mt-6">
        <label className="block max-w-lg text-xs text-slate-500">Search action or resource<input className="mt-2 w-full border border-white/[.12] bg-[#11171e] px-3 py-3 text-sm text-slate-200 outline-none" value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. course published, organisation, staff role" /></label>
        <p className="mt-3 text-xs text-slate-500">{filtered.length} matching events · {events.length} loaded</p>
      </section>
      <section className="mt-4 overflow-hidden border border-white/[.1] bg-[#11171e]">
        {loading ? <p className="p-5 text-sm text-slate-500">Loading audit events…</p> : filtered.length ? (
          <div className="divide-y divide-white/[.07]">{filtered.map(event => (
            <article key={event.id} className="grid gap-2 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
              <div><p className="break-words text-sm font-semibold text-slate-200">{event.action.replaceAll("_", " ")}</p><p className="mt-1 text-xs text-slate-500">{event.resource_type || "Platform action"}{event.resource_id ? " · " + event.resource_id : ""}</p></div>
              <p className="break-all text-xs text-slate-500">{event.actor_staff_id ? "Staff " + event.actor_staff_id : "System or external actor"}</p>
              <div className="text-left sm:text-right"><p className={"text-xs " + (event.success === false ? "text-red-200" : "text-emerald-200")}>{event.success === false ? "Failed" : event.success === true ? "Succeeded" : "Status not recorded"}</p><p className="mt-1 text-[10px] text-slate-600">{new Date(event.created_at).toLocaleString("en-GB")}</p></div>
            </article>
          ))}</div>
        ) : <p className="p-5 text-sm text-slate-500">No audit events match this search.</p>}
      </section>
      {hasMore && <button type="button" disabled={busy} onClick={() => void loadMore()} className="mt-4 min-h-10 border border-white/[.15] px-4 text-xs text-slate-300 disabled:opacity-50">{busy ? "Loading…" : "Load more activity"}</button>}
    </Shell>
  );
}
