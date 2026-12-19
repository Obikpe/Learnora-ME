"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bell, BellRing, CheckCheck, ExternalLink, RefreshCw } from "lucide-react";
import Shell from "../../../components/dashboard/Shell";
import EmptyState from "../../../components/feedback/EmptyState";
import { request } from "../../../lib/api/client";

type Notice = {
  id: string;
  notification_type: string;
  title: string;
  body: string;
  action_url?: string | null;
  data?: Record<string, unknown>;
  read_at?: string | null;
  created_at: string;
};

function relativeTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  if (seconds < 365 * 86400) return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const years = Math.floor(seconds / (365 * 86400));
  return years === 1 ? "a year ago" : `${years} years ago`;
}

function relatedDestination(item: Notice) {
  const type = String(item.notification_type || "").toLowerCase();
  const target = String(item.action_url || "").trim();
  const data = item.data && typeof item.data === "object" ? item.data : {};
  const courseId = String(data.course_id || data.courseId || "").trim();

  // Course and learning-event notifications should open the course itself
  // whenever the notification carries a course reference.
  if (courseId && (
    type.startsWith("course_") ||
    ["course_enrolled", "course_completed", "lesson_completed", "quiz_completed", "assignment_submitted"].includes(type) ||
    target.includes("/courses/") ||
    target === "/dashboard/courses"
  )) return "/courses/" + encodeURIComponent(courseId);

  // /dashboard/courses is a legacy destination; the actual learner route is
  // /dashboard/learning. Keep old notifications useful instead of opening
  // the generic dashboard section fallback.
  if (target === "/dashboard/courses" || target.startsWith("/dashboard/courses/")) {
    return "/dashboard/learning";
  }

  if (type === "certificate_issued" || target.includes("certificate") || target.includes("accomplishment")) {
    return "/dashboard/certificates";
  }
  if (type === "account_update" || type === "security_alert" || target.includes("/settings")) {
    return "/dashboard/settings";
  }

  if (target.startsWith("/") && !target.startsWith("//")) return target;
  if (["course_enrolled", "course_completed", "lesson_completed", "quiz_completed", "assignment_submitted"].includes(type) || type.startsWith("course_")) {
    return "/dashboard/learning";
  }
  return "/dashboard/notifications";
}

function actionLabel(item: Notice) {
  const type = String(item.notification_type || "").toLowerCase();
  const destination = relatedDestination(item).toLowerCase();
  if (destination.includes("certificate")) return "View your accomplishments";
  if (destination.startsWith("/courses/")) return "Go to course";
  if (destination === "/dashboard/learning" && (type.startsWith("course_") || ["lesson_completed", "quiz_completed", "assignment_submitted"].includes(type))) return "View my learning";
  if (destination.includes("lesson") || destination.includes("video")) return "Go to first video";
  return "View update";
}

export default function NotificationsPage() {
  const [items, setItems] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [busyId, setBusyId] = useState("");
  const [markingAll, setMarkingAll] = useState(false);
  const [desktopStatus, setDesktopStatus] = useState("checking");

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setDesktopStatus("unsupported");
      return;
    }
    const permission = Notification.permission;
    setDesktopStatus(permission);
    if (permission === "granted" && localStorage.getItem("learnora_desktop_notifications") === "enabled") setDesktopStatus("enabled");
  }, []);

  async function enableDesktopAlerts() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setDesktopStatus("unsupported");
      return;
    }
    try {
      const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
      if (permission === "granted") {
        localStorage.setItem("learnora_desktop_notifications", "enabled");
        localStorage.setItem("learnora_last_notification_ids", JSON.stringify(items.map(item => item.id)));
        setDesktopStatus("enabled");
      } else {
        localStorage.removeItem("learnora_desktop_notifications");
        setDesktopStatus(permission);
      }
    } catch {
      setDesktopStatus("unsupported");
    }
  }

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const result = await request<{ notifications?: Notice[] }>("/notifications/me?limit=100");
      setItems(Array.isArray(result.notifications) ? result.notifications : []);
    } catch (e: any) {
      if (e?.status === 401 || e?.status === 403 || /401|unauthori[sz]ed|not authenticated|session has expired/i.test(e?.message || "")) {
        if (typeof window !== "undefined") window.location.replace("/login?next=" + encodeURIComponent(window.location.pathname + window.location.search));
        return;
      }
      setError("Notifications are temporarily unavailable. Please try again.");
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 15000);
    const onFocus = () => { if (document.visibilityState === "visible") void load(true); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [load]);

  const unreadCount = useMemo(() => items.filter(item => !item.read_at).length, [items]);
  const visible = useMemo(() => filter === "unread" ? items.filter(item => !item.read_at) : items, [filter, items]);

  async function markRead(item: Notice) {
    if (item.read_at || busyId) return;
    setBusyId(item.id);
    try {
      await request(`/notifications/${encodeURIComponent(item.id)}/read`, { method: "PATCH" });
      setItems(old => old.map(n => n.id === item.id ? { ...n, read_at: new Date().toISOString() } : n));
    } catch {
      setError("This notification could not be marked as read. Please try again.");
    } finally {
      setBusyId("");
    }
  }

  async function markAllRead() {
    if (!unreadCount || markingAll) return;
    setMarkingAll(true);
    setError("");
    try {
      await request("/notifications/read-all", { method: "POST" });
      const now = new Date().toISOString();
      setItems(old => old.map(item => item.read_at ? item : { ...item, read_at: now }));
    } catch {
      setError("Notifications could not be marked as read. Please try again.");
    } finally {
      setMarkingAll(false);
    }
  }

  function toggleExpanded(id: string) {
    setExpanded(old => old.includes(id) ? old.filter(value => value !== id) : [...old, id]);
  }

  function openRelatedPage(item: Notice) {
    window.location.assign(relatedDestination(item));
  }

  return <Shell active="notifications" wide>
    <section className="border-b border-[var(--border)] pb-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-[var(--primary)]">Your Learnora inbox</p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight text-[var(--text-heading)] sm:text-5xl">Updates</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--text-muted)]">Course announcements, learning milestones and important updates from Learnora.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={enableDesktopAlerts} disabled={desktopStatus === "unsupported" || desktopStatus === "enabled"} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--text-body)] hover:bg-[var(--bg-soft)] disabled:opacity-50">
            <BellRing size={15}/>{desktopStatus === "enabled" ? "Desktop alerts on" : desktopStatus === "unsupported" ? "Alerts unavailable" : desktopStatus === "denied" ? "Alerts blocked" : "Enable alerts"}
          </button>
          <button type="button" onClick={() => void load()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold text-[var(--text-body)] hover:bg-[var(--bg-soft)]"><RefreshCw size={14}/>Refresh</button>
          <button type="button" onClick={markAllRead} disabled={!unreadCount || markingAll} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-xs font-semibold text-[var(--on-primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40"><CheckCheck size={14}/>{markingAll ? "Updating…" : "Mark all read"}</button>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--card)] p-1" aria-label="Notification filter">
          <button type="button" onClick={() => setFilter("all")} aria-pressed={filter === "all"} className={`min-h-9 rounded-md px-4 text-xs font-semibold ${filter === "all" ? "bg-[var(--primary-tint)] text-[var(--primary)]" : "text-[var(--text-muted)]"}`}>All updates <span className="ml-1 tabular-nums">{items.length}</span></button>
          <button type="button" onClick={() => setFilter("unread")} aria-pressed={filter === "unread"} className={`min-h-9 rounded-md px-4 text-xs font-semibold ${filter === "unread" ? "bg-[var(--primary-tint)] text-[var(--primary)]" : "text-[var(--text-muted)]"}`}>Unread <span className="ml-1 tabular-nums">{unreadCount}</span></button>
        </div>
        <p className="text-xs text-[var(--text-muted)]">{unreadCount} unread {unreadCount === 1 ? "notification" : "notifications"}</p>
      </div>
    </section>

    {error && <div role="alert" className="mt-5 rounded-lg border border-[var(--error)]/25 bg-[var(--error)]/5 px-4 py-3 text-sm text-[var(--error)]">{error}</div>}
    {loading ? <div className="mt-6 space-y-4" aria-label="Loading updates">{[1,2,3].map(n => <div key={n} className="h-40 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]"/>)}</div>
    : visible.length === 0 ? <div className="mt-7 rounded-xl border border-[var(--border)] bg-[var(--card)] p-8 sm:p-12"><EmptyState title={filter === "unread" ? "You are all caught up" : "No updates yet"} message={filter === "unread" ? "There are no unread notifications." : "Course announcements, learning milestones and other updates will appear here."}/><Link href="/courses" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)]">Explore courses <ExternalLink size={14}/></Link></div>
    : <section className="mt-6 space-y-4" aria-label="All updates">
        {visible.map(item => {
          const isExpanded = expanded.includes(item.id);
          const longBody = (item.body || "").length > 260;
          return <article key={item.id} className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[.14em] text-[var(--primary)]"><Bell size={14}/> Notification!</p>
              <p className="text-xs text-[var(--text-muted)]">{relativeTime(item.created_at)}</p>
            </div>
            <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
              <h2 className="max-w-4xl text-lg font-bold leading-7 text-[var(--text-heading)] sm:text-xl">{item.title}</h2>
              {!item.read_at && <span className="rounded-full bg-[var(--primary-tint)] px-2.5 py-1 text-[10px] font-semibold text-[var(--primary)]">New</span>}
            </div>
            <p className="mt-3 max-w-5xl whitespace-pre-wrap text-sm leading-7 text-[var(--text-body)]">{isExpanded || !longBody ? item.body : item.body.slice(0,260).trimEnd() + "…"}</p>
            <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-[var(--border)] pt-4">
              {longBody && <button type="button" onClick={() => toggleExpanded(item.id)} className="text-xs font-semibold text-[var(--primary)] hover:underline">{isExpanded ? "Show less" : "More"}</button>}
              {item.action_url && <button type="button" onClick={() => openRelatedPage(item)} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--on-primary)] hover:bg-[var(--primary-hover)]">{actionLabel(item)} <ExternalLink size={13}/></button>}
              {!item.read_at && <button type="button" disabled={busyId === item.id} onClick={() => void markRead(item)} className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-heading)]">{busyId === item.id ? "Updating…" : "Mark as read"}</button>}
            </div>
          </article>;
        })}
      </section>}
  </Shell>;
}
