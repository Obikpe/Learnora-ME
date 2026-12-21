"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, CheckCircle2, Clock3, Search, SlidersHorizontal } from "lucide-react";
import PublicNav from "../../components/public/PublicNav";
import PublicFooter from "../../components/public/PublicFooter";
import EmptyState from "../../components/feedback/EmptyState";
import { currentUser } from "../../lib/api";
import { request } from "../../lib/api/client";
import Shell from "../../components/dashboard/Shell";

type ProgrammeCourse = {
  id: string;
  title: string;
  short_description?: string | null;
  description?: string | null;
  level?: string | null;
  estimated_hours?: number | null;
  required?: boolean;
  topics?: string[];
  settings?: { is_free?: boolean; access_type?: string; price?: number | null };
};

type Programme = {
  id: string;
  title: string;
  slug?: string;
  short_description?: string | null;
  description?: string | null;
  level?: string | null;
  estimated_hours?: number | null;
  course_count?: number;
  tracks?: { id?: string; title?: string; name?: string }[];
  courses?: ProgrammeCourse[];
  skills?: string[];
  tools?: string[];
  status?: string;
};

function programmeHours(programme: Programme) {
  const courses = programme.courses || [];
  const durations = courses.map(course => Number(course.estimated_hours));
  if (courses.length && durations.every(hours => Number.isFinite(hours) && hours > 0)) {
    return durations.reduce((total, hours) => total + hours, 0);
  }
  return Number(programme.estimated_hours || 0);
}

function canEnrolProgramme(programme: Programme) {
  // Public catalogue results contain published Programmes only. Course
  // publication and individual Course pricing do not gate Programme enrolment.
  return programme.status === "published";
}

function programmeHasFreeRequiredCourses(programme: Programme) {
  const required = (programme.courses || []).filter(course => course.required !== false);
  return required.length > 0 && required.every(course =>
    course.settings?.is_free === true ||
    course.settings?.access_type === "free" ||
    course.settings?.price === 0
  );
}

export default function ProgrammesClient({ initialProgrammes, initialError }: { initialProgrammes: Programme[]; initialError?: string | null }) {
  const router = useRouter();
  const [programmes] = useState(initialProgrammes);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState(initialError || "");
  const [query, setQuery] = useState("");

  useEffect(() => { setQuery(new URLSearchParams(window.location.search).get("search") || ""); }, []);
  const [level, setLevel] = useState("all");
  const [track, setTrack] = useState("all");
  const [topic, setTopic] = useState("all");
  const [duration, setDuration] = useState("all");
  const [price, setPrice] = useState("all");
  const [sort, setSort] = useState("newest");
  const [enrollingId, setEnrollingId] = useState("");
  const [enrolledProgrammeIds, setEnrolledProgrammeIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    currentUser().then(me => {
      if (!active) return;
      const memberships = me.organisation_memberships || [];
      const assignedLearner = Boolean(
        me.account_type === "cohort" ||
        (me.account_type === "learner" && me.role !== "normal") ||
        me.cohort_id || me.organisation_id ||
        me.organisation_role === "learner" ||
        me.organisation_role === "member" ||
        memberships.some((membership: any) => ["learner", "member"].includes(membership.role) && membership.status === "active")
      );
      if (assignedLearner) {
        window.location.replace(me.account_type === "cohort" ? "/dashboard/cohort" : "/dashboard");
        return;
      }
      setSignedIn(true);
      request<any>("/courses/programmes/enrolments")
        .then(result => {
          if (active) setEnrolledProgrammeIds(Array.isArray(result?.programme_ids) ? result.programme_ids.map(String) : []);
        })
        .catch(() => {
          if (active) setEnrolledProgrammeIds([]);
        });
    }).catch(() => {
      if (active) setSignedIn(false);
    });
    return () => { active = false; };
  }, []);

  const levels = useMemo(() => ["all", ...Array.from(new Set(programmes.map(p => String(p.level || "").trim()).filter(Boolean))).sort((a,b) => a.localeCompare(b))], [programmes]);
  const tracks = useMemo(() => ["all", ...Array.from(new Set(programmes.flatMap(p => (p.tracks || []).map(t => String(t.title || t.name || "").trim()).filter(Boolean)))).sort((a,b) => a.localeCompare(b))], [programmes]);
  const topics = useMemo(() => ["all", ...Array.from(new Set(programmes.flatMap(p => (p.courses || []).flatMap(course => course.topics || []).map(value => String(value).trim()).filter(Boolean)))).sort((a,b) => a.localeCompare(b))], [programmes]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const result = programmes.filter(programme => {
      const courses = programme.courses || [];
      const programmeText = [
        programme.title, programme.short_description, programme.description, programme.level,
        programme.skills, programme.tools, ...(programme.tracks || []).map(t => t.title || t.name),
        ...courses.flatMap(course => [course.title, course.short_description, course.description, course.level, course.topics]),
      ].flat().filter(Boolean).join(" ").toLowerCase();
      const hours = programmeHours(programme);
      const hasFreeRequired = programmeHasFreeRequiredCourses(programme);
      const hasPaidRequired = courses.some(course => course.required !== false && !(
        course.settings?.is_free === true || course.settings?.access_type === "free" || course.settings?.price === 0
      ));
      const durationMatches = duration === "all" ||
        (duration === "under-2" && hours > 0 && hours < 2) ||
        (duration === "2-5" && hours >= 2 && hours <= 5) ||
        (duration === "over-5" && hours > 5);
      const priceMatches = price === "all" ||
        (price === "free" && hasFreeRequired) ||
        (price === "paid" && hasPaidRequired);
      return programmeText.includes(term) &&
        (level === "all" || String(programme.level || "").toLowerCase() === level.toLowerCase()) &&
        (track === "all" || (programme.tracks || []).some(t => String(t.title || t.name || "") === track)) &&
        (topic === "all" || courses.some(course => (course.topics || []).includes(topic))) &&
        durationMatches && priceMatches;
    });
    if (sort === "title") return result.sort((a,b) => String(a.title || "").localeCompare(String(b.title || "")));
    if (sort === "shortest") return result.sort((a,b) => programmeHours(a) - programmeHours(b));
    if (sort === "longest") return result.sort((a,b) => programmeHours(b) - programmeHours(a));
    return result;
  }, [programmes, query, level, track, topic, duration, price, sort]);

  async function enrol(programme: Programme) {
    setError("");
    setEnrollingId(programme.id);
    try {
      const user = await currentUser().catch(() => null);
      if (!user) {
        window.location.assign("/login?next=" + encodeURIComponent("/programmes/" + programme.id + "?enrol=1"));
        return;
      }
      await request<any>("/courses/programmes/" + encodeURIComponent(programme.id) + "/enrol", { method: "POST" });
      router.push("/programmes/" + encodeURIComponent(programme.id) + "?enrolled=1");
    } catch (e: any) {
      setError(e?.message || "We couldn't enrol you in this programme. Please open the programme overview for access details.");
    } finally {
      setEnrollingId("");
    }
  }

  function clearFilters() {
    setQuery(""); setLevel("all"); setTrack("all"); setTopic("all"); setDuration("all"); setPrice("all"); setSort("newest");
  }

  const catalogue = <main id="main-content" className="mx-auto max-w-[82rem] px-5 pb-24 pt-32 lg:px-8">
    <section className="grid gap-10 border-b border-white/[.1] pb-12 lg:grid-cols-[1fr_.6fr] lg:items-end">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#f2d477]">Learnora learning catalogue</p>
        <h1 className="mt-4 font-display text-4xl tracking-tight sm:text-5xl">Discover programmes</h1>
        <p className="mt-5 max-w-2xl text-base leading-8 text-slate-400 sm:text-lg">Explore structured learning programmes designed to build skills in a clear sequence. Open a programme to review its course sequence and learning outcomes, then enrol in that programme.</p>
      </div>
      <div className="border-l border-[#d7ad35]/50 pl-5">
        <BookOpen size={22} className="text-[#f2d477]"/>
        <p className="mt-4 text-lg font-semibold text-white">Programmes organise related courses</p>
        <p className="mt-2 text-sm leading-6 text-slate-500">Each programme brings related courses together into one structured learning journey. Review the programme before choosing how to begin.</p>
      </div>
    </section>

    <section className="mt-8" aria-label="Programme search and filters">
      <div className="flex flex-col flex-wrap gap-3 md:flex-row md:items-center">
        <label className="flex min-h-12 flex-1 items-center gap-3 border border-white/10 bg-[#10151b] px-4 focus-within:border-[#d7ad35]/60">
          <Search size={17} className="shrink-0 text-slate-500"/>
          <input aria-label="Search programmes, skills or course topics" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search programmes, skills or course topics" className="w-full bg-transparent py-3 text-sm text-white outline-none placeholder:text-slate-600"/>
        </label>
        <label className="flex min-h-12 items-center gap-3 border border-white/10 bg-[#10151b] px-4">
          <SlidersHorizontal size={16} className="text-slate-500"/><span className="text-xs text-slate-500">Level</span>
          <select aria-label="Filter by level" value={level} onChange={e => setLevel(e.target.value)} className="max-w-40 bg-transparent py-3 text-sm text-slate-200 outline-none">
            {levels.map(value => <option key={value} value={value} className="bg-[#10151b]">{value === "all" ? "All levels" : value}</option>)}
          </select>
        </label>
        <label className="flex min-h-12 items-center gap-3 border border-white/10 bg-[#10151b] px-4">
          <span className="text-xs text-slate-500">Track</span>
          <select aria-label="Filter by track" value={track} onChange={e => setTrack(e.target.value)} className="max-w-48 bg-transparent py-3 text-sm text-slate-200 outline-none">
            {tracks.map(value => <option key={value} value={value} className="bg-[#10151b]">{value === "all" ? "All tracks" : value}</option>)}
          </select>
        </label>
        <label className="flex min-h-12 items-center gap-3 border border-white/10 bg-[#10151b] px-4">
          <span className="text-xs text-slate-500">Topic</span>
          <select aria-label="Filter by topic" value={topic} onChange={e => setTopic(e.target.value)} className="max-w-40 bg-transparent py-3 text-sm text-slate-200 outline-none">
            {topics.map(value => <option key={value} value={value} className="bg-[#10151b]">{value === "all" ? "All topics" : value}</option>)}
          </select>
        </label>
        <label className="flex min-h-12 items-center gap-3 border border-white/10 bg-[#10151b] px-4">
          <span className="text-xs text-slate-500">Duration</span>
          <select aria-label="Filter by programme duration" value={duration} onChange={e => setDuration(e.target.value)} className="max-w-40 bg-transparent py-3 text-sm text-slate-200 outline-none">
            <option value="all">Any length</option><option value="under-2">Under 2 hours</option><option value="2-5">2–5 hours</option><option value="over-5">Over 5 hours</option>
          </select>
        </label>
        <label className="flex min-h-12 items-center gap-3 border border-white/10 bg-[#10151b] px-4">
          <span className="text-xs text-slate-500">Price</span>
          <select aria-label="Filter by programme access" value={price} onChange={e => setPrice(e.target.value)} className="max-w-32 bg-transparent py-3 text-sm text-slate-200 outline-none">
            <option value="all">Any access</option><option value="free">Free</option><option value="paid">Paid / restricted</option>
          </select>
        </label>
        <label className="flex min-h-12 items-center gap-3 border border-white/10 bg-[#10151b] px-4">
          <span className="text-xs text-slate-500">Sort</span>
          <select aria-label="Sort programmes" value={sort} onChange={e => setSort(e.target.value)} className="max-w-40 bg-transparent py-3 text-sm text-slate-200 outline-none">
            <option value="newest">Featured</option><option value="title">Title</option><option value="shortest">Shortest</option><option value="longest">Longest</option>
          </select>
        </label>
        <span className="text-xs tabular-nums text-slate-500" aria-live="polite">{filtered.length} {filtered.length === 1 ? "programme" : "programmes"}</span>
        {(query || level !== "all" || track !== "all" || topic !== "all" || duration !== "all" || price !== "all" || sort !== "newest") &&
          <button type="button" onClick={clearFilters} className="min-h-11 text-xs font-semibold text-[#f2d477] hover:text-white">Clear filters</button>}
      </div>
    </section>

    {error && <div role="alert" className="mt-6 border border-red-400/20 bg-red-400/[.06] px-4 py-3 text-sm text-red-200">{error}</div>}

    <section className="mt-8" aria-live="polite">
      {filtered.length > 0 ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((programme, index) => {
          const courses = programme.courses || [];
          const canEnrol = canEnrolProgramme(programme);
          const isEnrolled = enrolledProgrammeIds.includes(String(programme.id));
          const trackNames = (programme.tracks || []).map(t => t.title || t.name).filter(Boolean);
          return <article key={programme.id} className="group flex min-w-0 flex-col overflow-hidden border border-white/[.1] bg-[#0e1319] transition-colors hover:border-[#d7ad35]/45">
            <Link href={"/programmes/" + encodeURIComponent(programme.id)} className="flex flex-1 flex-col outline-none focus-visible:ring-2 focus-visible:ring-[#f2d477]">
              <div className="relative flex h-48 items-end justify-between overflow-hidden bg-[radial-gradient(ellipse_at_80%_20%,rgba(215,173,53,.2),transparent_55%),linear-gradient(135deg,#18212b,#0b0f14)] p-5">
                <span className="font-mono text-6xl tracking-tight text-white/[.08]">{String(index + 1).padStart(2, "0")}</span>
                <span className="border border-white/15 bg-[#080a0d]/80 px-3 py-1.5 text-[10px] uppercase tracking-[.16em] text-[#f2d477]">Learnora Programme</span>
                <span className="absolute left-4 top-4 border border-white/15 bg-[#080a0d] px-3 py-1.5 text-[10px] uppercase tracking-[.15em] text-slate-200">{programme.level || "All levels"}</span>
              </div>
              <div className="flex flex-1 flex-col p-5 sm:p-6">
                {trackNames.length > 0 && <p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#f2d477]">{trackNames.join(" · ")}</p>}
                <h2 className="mt-3 font-display text-2xl leading-snug text-white">{programme.title}</h2>
                <p className="mt-3 text-sm leading-6 text-slate-400">{programme.short_description || programme.description || "Explore this structured learning programme."}</p>
                <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/[.08] pt-5 mt-6 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-2"><BookOpen size={14}/>{programme.course_count ?? courses.length} {(programme.course_count ?? courses.length) === 1 ? "course" : "courses"}</span>
                  <span className="inline-flex items-center gap-2"><Clock3 size={14}/>{programmeHours(programme) ? programmeHours(programme).toLocaleString("en-GB", { maximumFractionDigits: 1 }) + " learning hours" : "Self-paced"}</span>
                </div>
              </div>
            </Link>
            <div className="flex items-center justify-between gap-3 border-t border-white/[.08] px-5 py-4 sm:px-6">
              {isEnrolled ? <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--success)]"><CheckCircle2 size={15}/>Enrolled</span> : <span className="text-xs text-slate-500">{canEnrol ? "Enrol in the full programme" : "Review programme details"}</span>}
              {isEnrolled ? <Link href={"/programmes/" + encodeURIComponent(programme.id)} className="inline-flex min-h-10 shrink-0 items-center gap-2 border border-white/15 px-4 text-xs font-semibold text-slate-200 hover:border-[#d7ad35]/50">View programme<ArrowRight size={14}/></Link>
                : canEnrol ? <button type="button" disabled={enrollingId === programme.id} onClick={() => void enrol(programme)} aria-label={"Enrol in " + programme.title} className="inline-flex min-h-10 shrink-0 items-center gap-2 bg-[var(--accent)] px-4 text-xs font-bold text-[var(--on-accent)] disabled:opacity-50">{enrollingId === programme.id ? "Enrolling…" : "Enrol"}<ArrowRight size={14}/></button>
                : <Link href={"/programmes/" + encodeURIComponent(programme.id)} className="inline-flex min-h-10 shrink-0 items-center gap-2 border border-white/15 px-4 text-xs font-semibold text-slate-200 hover:border-[#d7ad35]/50">Explore programme<ArrowRight size={14}/></Link>}
            </div>
          </article>;
        })}
      </div> : <div className="border border-white/10 bg-[#10151b] p-8">
        <EmptyState title={query || level !== "all" || track !== "all" || topic !== "all" || duration !== "all" || price !== "all" ? "No programmes match those filters" : "No published programmes yet"} message="Try a broader search or another filter. Individual courses are shown inside their published programmes."/>
      </div>}
    </section>
  </main>;

  return signedIn ? <Shell active="discover">{catalogue}</Shell> : <div className="min-h-screen"><PublicNav/>{catalogue}<PublicFooter/></div>;
}
