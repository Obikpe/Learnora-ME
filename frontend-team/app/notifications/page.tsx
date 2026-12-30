"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Bell, CheckCheck, RefreshCw } from "lucide-react";
import Shell from "../../components/Shell";
import EmptyState from "../../components/EmptyState";
import {
  markAllStaffNotificationsRead,
  markStaffNotificationRead,
  staffNotifications,
  staffUnreadNotificationCount,
  teamMe,
} from "../../lib/api";

function internalHref(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return null;
  return value;
}

function formatDate(value: unknown): string {
  if (typeof value !== "string" || !value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function NotificationsPage() {
  const [user, setUser] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const router = useRouter();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [inbox, count] = await Promise.all([
        staffNotifications(50, unreadOnly),
        staffUnreadNotificationCount(),
      ]);
      setNotifications(inbox.notifications || []);
      setUnreadCount(Number(count.unread_count || 0));
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Notifications could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    let active = true;
    teamMe().then(result => {
      if (active) setUser(result);
    }).catch(() => {
      if (active) router.replace("/login");
    });
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    if (user) void Promise.resolve().then(() => load());
  }, [user, load]);

  async function markRead(id: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await markStaffNotificationRead(id);
      window.dispatchEvent(new Event("learnora:notifications-updated"));
      setNotice("Notification marked as read.");
      await load();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "The notification could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  async function markAllRead() {
    if (!unreadCount || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await markAllStaffNotificationsRead();
      window.dispatchEvent(new Event("learnora:notifications-updated"));
      setNotice("All notifications have been marked as read.");
      await load();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Notifications could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  if (!user) return <div className="grid min-h-screen place-items-center bg-[var(--bg)] text-sm text-slate-500">Loading secure workspace…</div>;

  return (
    <Shell roles={user.roles || []} active="notifications">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[.1] pb-6">
        <div>
          <p className="section-kicker">Operational centre / Signals</p>
          <h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">Notifications</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Review role changes and other operational updates sent to your staff account.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex min-h-10 items-center gap-2 border border-white/[.1] px-3 text-xs text-slate-300">
            <Bell size={14} className="text-[var(--gold2)]" /> {unreadCount} unread
          </span>
          <button type="button" onClick={() => void load()} disabled={loading || busy} className="inline-flex min-h-10 items-center gap-2 border border-white/[.15] px-3 text-xs text-slate-300 hover:border-[var(--gold)] disabled:opacity-50">
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
          <button type="button" onClick={() => void markAllRead()} disabled={!unreadCount || busy} className="inline-flex min-h-10 items-center gap-2 border border-white/[.15] px-3 text-xs text-slate-300 hover:border-[var(--gold)] disabled:opacity-50">
            <CheckCheck size={13} /> Mark all read
          </button>
        </div>
      </header>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setUnreadOnly(false)} aria-pressed={!unreadOnly} className={"min-h-9 border px-3 text-xs " + (!unreadOnly ? "border-[var(--gold)]/50 bg-[var(--gold)]/[.07] text-[var(--gold2)]" : "border-white/[.12] text-slate-400 hover:text-white")}>All notifications</button>
        <button type="button" onClick={() => setUnreadOnly(true)} aria-pressed={unreadOnly} className={"min-h-9 border px-3 text-xs " + (unreadOnly ? "border-[var(--gold)]/50 bg-[var(--gold)]/[.07] text-[var(--gold2)]" : "border-white/[.12] text-slate-400 hover:text-white")}>Unread only</button>
      </div>

      {error && <p role="alert" className="mt-5 border border-red-300/20 bg-red-300/[.04] p-3 text-sm text-red-200">{error}</p>}
      {notice && <p role="status" className="mt-5 border border-emerald-300/20 bg-emerald-300/[.04] p-3 text-sm text-emerald-100">{notice}</p>}

      {loading ? (
        <div className="mt-6 space-y-3" aria-label="Loading notifications">
          <div className="h-28 animate-pulse border border-white/[.08] bg-[#11171e] motion-reduce:animate-none" />
          <div className="h-28 animate-pulse border border-white/[.08] bg-[#11171e] motion-reduce:animate-none" />
        </div>
      ) : notifications.length ? (
        <section className="mt-6 divide-y divide-white/[.08] border border-white/[.1] bg-[#11171e]">
          {notifications.map(item => {
            const href = internalHref(item.action_url);
            const unread = !item.read_at;
            return (
              <article key={item.id} className={"flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5 " + (unread ? "bg-white/[.025]" : "")}>
                <div className="flex min-w-0 gap-3">
                  <span className={"mt-1 grid size-9 shrink-0 place-items-center border " + (unread ? "border-[var(--gold)]/25 bg-[var(--gold)]/[.07] text-[var(--gold2)]" : "border-white/[.1] text-slate-500")}>
                    <Bell size={15} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="break-words text-sm font-semibold text-slate-100">{item.title}</h2>
                      {unread && <span className="size-1.5 rounded-full bg-[var(--gold2)]" aria-label="Unread" />}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-400">{item.body}</p>
                    <p className="mt-2 text-[10px] text-slate-600">{formatDate(item.created_at)} · {String(item.notification_type || "update").replaceAll("_", " ")}</p>
                    {href && <Link href={href} onClick={() => { if (unread) void markRead(item.id); }} className="mt-3 inline-flex items-center gap-1.5 text-xs text-[var(--gold2)] hover:underline">Open related workspace <ArrowUpRight size={13} /></Link>}
                  </div>
                </div>
                {unread && <button type="button" disabled={busy} onClick={() => void markRead(item.id)} className="ml-12 min-h-9 shrink-0 self-start border border-white/[.14] px-3 text-xs text-slate-300 hover:border-[var(--gold)] disabled:opacity-50 sm:ml-0">Mark as read</button>}
              </article>
            );
          })}
        </section>
      ) : (
        <div className="mt-6">
          <EmptyState
            title={unreadOnly ? "No unread notifications" : "You're all caught up"}
            message={unreadOnly ? "There are no unread staff notifications at the moment." : "Staff role and operational updates will appear here when they are recorded for your account."}
          />
        </div>
      )}
    </Shell>
  );
}
