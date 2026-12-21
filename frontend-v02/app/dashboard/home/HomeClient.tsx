"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, Clock3, Compass, GraduationCap, Search, Sparkles } from "lucide-react";
import Shell from "../../../components/dashboard/Shell";
import Skeleton from "../../../components/feedback/Skeleton";
import { currentUser } from "../../../lib/api";
import { useDashboardSession } from "../../../components/dashboard/DashboardSessionGuard";

type Programme = {
  id: string;
  title: string;
  short_description?: string | null;
  description?: string | null;
  level?: string | null;
  estimated_hours?: number | null;
  course_count?: number;
  courses?: { id: string; estimated_hours?: number | null }[];
  tracks?: { title?: string; name?: string }[];
  skills?: string[];
  thumbnail_url?: string | null;
};

function hours(programme: Programme) {
  const durations = (programme.courses || []).map(course => Number(course.estimated_hours));
  if (durations.length && durations.every(value => Number.isFinite(value) && value > 0)) {
    return durations.reduce((sum, value) => sum + value, 0);
  }
  return Number(programme.estimated_hours || 0);
}

export default function HomeClient({ initialProgrammes, initialError }: { initialProgrammes: Programme[]; initialError?: string | null }) {
  const router = useRouter();
  const { user: sessionUser } = useDashboardSession();
  const [user, setUser] = useState<any>(sessionUser);
  const [checking, setChecking] = useState(!sessionUser);
  const [sessionError, setSessionError] = useState("");
  const [timeGreeting, setTimeGreeting] = useState("");
  const [seasonalGreeting, setSeasonalGreeting] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState(initialError || "");

  useEffect(() => {
    let active = true;
    const applyUser = (me: any) => {
      if (!active) return;
      setUser(me);
      if (me.account_type === "admin") {
        window.location.replace("https://teamslearnora.vercel.app/login");
        return;
      }
      if (me.account_type === "cohort") {
        window.location.replace("/dashboard/cohort");
        return;
      }
      if (me.role === "organisation_prospect") {
        window.location.replace("/organisation-portal");
        return;
      }
      const memberships = (me.organisation_memberships || []).filter((item: any) => item.status === "active");
      const privileged = memberships.find((item: any) => ["owner", "admin"].includes(item.role));
      const assigned = Boolean(me.role !== "normal" || me.cohort_id || me.organisation_id || me.organisation_role || memberships.length);
      if (assigned) {
        window.location.replace(privileged ? "/dashboard/organisation" : "/dashboard");
        return;
      }
      setChecking(false);
      setSessionError("");
    };

    if (sessionUser) {
      applyUser(sessionUser);
    } else {
      currentUser().then(applyUser).catch((cause: any) => {
        if (!active) return;
        const status = Number(cause?.status || 0);
        if (status === 401) {
          window.location.replace("/login?next=%2Fdashboard%2Fhome");
          return;
        }
        setSessionError("We couldn’t verify your session. Please try again when the connection recovers.");
        setChecking(false);
      });
    }
    return () => { active = false; };
  }, [sessionUser]);

  const featured = useMemo(() => initialProgrammes.slice(0, 6), [initialProgrammes]);
  const firstName = String(user?.name || "").trim().split(/\s+/)[0] || "there";

  useEffect(() => {
    const now = new Date();
    const hour = now.getHours();
    const month = now.getMonth();
    const day = now.getDate();

    if (hour >= 21 || hour < 5) setTimeGreeting("Good evening, Night Owl");
    else if (hour < 12) setTimeGreeting("Good morning");
    else if (hour < 17) setTimeGreeting("Good afternoon");
    else setTimeGreeting("Good evening");

    const isChristmasSeason = (month === 11 && day >= 20) || (month === 0 && day <= 5);
    setSeasonalGreeting(isChristmasSeason ? "Compliments of the season!" : "");
  }, []);

  function searchProgrammes(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    router.push(value ? "/programmes?search=" + encodeURIComponent(value) : "/programmes");
  }

  if (checking) return <main className="min-h-screen bg-[var(--bg)] p-6"><div className="mx-auto max-w-6xl pt-10"><Skeleton label="Preparing your Learnora home"/></div></main>;
  if (!user) return <Shell active="home" wide><main className="mx-auto max-w-3xl py-12"><section role="alert" className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6"><h1 className="text-lg font-bold text-[var(--text-heading)]">Your home is temporarily unavailable</h1><p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">{sessionError || "We could not verify your Learnora session."}</p><a href="/login?next=%2Fdashboard%2Fhome" className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)]">Sign in again</a></section></main></Shell>;

  return <Shell active="home" wide>
    <main id="main-content" className="space-y-10">
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-9 lg:p-12">
        <div className="pointer-events-none absolute -right-20 -top-28 size-80 rounded-full bg-[var(--primary)] opacity-[.08] blur-3xl"/>
        <div className="relative max-w-3xl">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.16em] text-[var(--primary)]"><Sparkles size={14}/> Your learning starts here</p>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-[var(--text-heading)] sm:text-4xl">{timeGreeting ? (timeGreeting.endsWith("Night Owl") ? `${timeGreeting}.` : `${timeGreeting}, ${firstName}.`) : `Welcome back, ${firstName}.`}</h1>
          {seasonalGreeting && <p className="mt-2 text-sm font-semibold text-[var(--primary)]">{seasonalGreeting}</p>}
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--text-muted)] sm:text-base">Explore a new subject, build a practical skill or find a structured programme to guide your next step.</p>
          <form onSubmit={searchProgrammes} role="search" className="mt-7 flex max-w-2xl items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2 focus-within:border-[var(--primary)]">
            <Search size={18} className="ml-2 shrink-0 text-[var(--text-muted)]"/>
            <input aria-label="Search programmes and skills" value={query} onChange={event => setQuery(event.target.value)} placeholder="What would you like to learn?" className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-[var(--text-body)] outline-none placeholder:text-[var(--text-muted)]"/>
            <button className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)] hover:bg-[var(--primary-hover)]">Search <ArrowRight size={15}/></button>
          </form>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/programmes" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text-heading)] hover:bg-[var(--bg-soft)]">Explore all programmes <Compass size={15}/></Link>
            <Link href="/dashboard" className="inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-[var(--primary)] hover:bg-[var(--primary-tint)]">Go to My Learning <BookOpen size={15}/></Link>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[var(--primary)]">A good place to start</p><h2 className="mt-2 text-xl font-bold text-[var(--text-heading)] sm:text-2xl">Explore learning programmes</h2><p className="mt-1 text-sm text-[var(--text-muted)]">Structured journeys made up of connected courses.</p></div>
          <Link href="/programmes" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)] hover:underline">View all programmes <ArrowRight size={15}/></Link>
        </div>
        {error && <p role="status" className="mb-4 rounded-lg border border-[var(--border)] p-4 text-sm text-[var(--text-muted)]">{error}</p>}
        {featured.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {featured.map(programme => <article key={programme.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] transition hover:-translate-y-0.5 hover:shadow-lg">
            <div className="flex min-h-28 items-end bg-gradient-to-br from-[var(--primary-tint)] via-[var(--bg-soft)] to-[var(--card)] p-5"><span className="grid size-11 place-items-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--primary)]"><GraduationCap size={22}/></span></div>
            <div className="flex flex-1 flex-col p-5">
              <div className="flex flex-wrap gap-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"><span>{programme.level || "All levels"}</span>{(programme.tracks || []).slice(0,1).map((track,index)=><span key={index}>· {track.title || track.name}</span>)}</div>
              <h3 className="mt-2 break-words text-base font-bold leading-6 text-[var(--text-heading)] [overflow-wrap:anywhere]">{programme.title}</h3>
              <p className="mt-2 line-clamp-3 flex-1 text-sm leading-6 text-[var(--text-muted)]">{programme.short_description || programme.description || "Explore this structured learning programme and the courses it contains."}</p>
              <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[var(--text-muted)]"><span className="inline-flex items-center gap-1.5"><BookOpen size={13}/>{programme.course_count ?? programme.courses?.length ?? 0} courses</span>{hours(programme) > 0 && <span className="inline-flex items-center gap-1.5"><Clock3 size={13}/>{hours(programme).toFixed(1)} hours</span>}</div>
              <Link href={"/programmes/" + encodeURIComponent(programme.id)} className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text-heading)] hover:border-[var(--primary)] hover:text-[var(--primary)]">View programme <ArrowRight size={15}/></Link>
            </div>
          </article>)}
        </div> : <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-8 text-center"><p className="text-sm text-[var(--text-muted)]">Published programmes will appear here when the catalogue is available.</p><Link href="/programmes" className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[var(--primary)]">Open programme catalogue <ArrowRight size={14}/></Link></div>}
      </section>

      <section className="grid gap-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
        <div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[var(--primary)]">Your learning space</p><h2 className="mt-2 text-xl font-bold text-[var(--text-heading)]">Ready to continue learning?</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-muted)]">Your enrolled courses, progress, certificates and learning activity are organised in My Learning.</p></div>
        <Link href="/dashboard" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--on-primary)] hover:bg-[var(--primary-hover)]">Open My Learning <ArrowRight size={15}/></Link>
      </section>
    </main>
  </Shell>;
}
