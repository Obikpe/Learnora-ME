"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, Route } from "lucide-react";
import PublicNav from "../../../components/public/PublicNav";
import PublicFooter from "../../../components/public/PublicFooter";
import EmptyState from "../../../components/feedback/EmptyState";
import Skeleton from "../../../components/feedback/Skeleton";
import { request } from "../../../lib/api/client";
import { currentUser } from "../../../lib/api";

export default function TrackDetailClient({params,initialTrack}:{params:{id:string};initialTrack?:any}) {
  const [track, setTrack] = useState<any>(initialTrack || null);
  const [loading, setLoading] = useState(!initialTrack);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    request<any>("/public/tracks/" + encodeURIComponent(params.id))
      .then(result => {
        if (active) setTrack(result.track || result);
      })
      .catch((e:any) => {
        if (active && !initialTrack) setError(e.message || "Track could not be loaded.");
      })
      .finally(() => { if (active) setLoading(false); });

    currentUser().then(me => {
      if (!active) return;
      const memberships = me.organisation_memberships || [];
      const assignedLearner = Boolean(
        me.account_type === "cohort" ||
        (me.account_type === "learner" && me.role !== "normal") ||
        me.cohort_id || me.organisation_id ||
        ["member", "learner"].includes(me.organisation_role) ||
        memberships.some((membership:any) => ["learner", "member"].includes(membership.role) && membership.status === "active")
      );
      if (assignedLearner) window.location.replace(me.account_type === "cohort" ? "/dashboard/cohort" : "/dashboard");
    }).catch(() => {});
    return () => { active = false; };
  }, [params.id, initialTrack]);

  const publishedCourses = useMemo(() => (track?.courses || []).filter((item:any) =>
    item?.course?.status === "published" && item?.course?.id
  ), [track]);

  if (loading) return <><PublicNav/><main id="main-content" className="track-detail-page mx-auto max-w-7xl px-5 pb-24 pt-32 lg:px-8"><Skeleton variant="course" label="Loading track"/></main><PublicFooter/></>;
  if (error && !track) return <><PublicNav/><main id="main-content" className="track-detail-page mx-auto max-w-5xl px-5 pb-24 pt-36"><EmptyState title="Track unavailable" message={error}/><Link href="/tracks" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold gold"><ArrowLeft size={15}/>Back to tracks</Link></main><PublicFooter/></>;

  return <>
    <PublicNav/>
    <main id="main-content" className="track-detail-page mx-auto max-w-7xl px-5 pb-24 pt-32 lg:px-8">
      <Link href="/tracks" className="inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 transition-colors hover:text-slate-200"><ArrowLeft size={14}/>All tracks</Link>
      <header className="mt-8 border-b border-white/[.1] pb-10">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] gold"><Route size={15}/>Learning track</div>
        <h1 className="mt-4 max-w-4xl font-display text-5xl leading-[1.02] tracking-[-.04em] sm:text-6xl">{track?.name}</h1>
        <p className="mt-5 max-w-3xl text-base leading-8 text-slate-400">{track?.description || "Explore a collection of related courses grouped around this topic."}</p>
        <p className="mt-5 inline-flex items-center gap-2 text-sm text-slate-500"><BookOpen size={16}/>{publishedCourses.length} {publishedCourses.length === 1 ? "published course" : "published courses"}</p>
      </header>

      <section className="mt-10" aria-labelledby="track-courses-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h2 id="track-courses-heading" className="font-display text-3xl">Explore related courses</h2><p className="mt-2 text-sm leading-6 text-slate-500">Choose and enrol in each course individually.</p></div>
        </div>
        {publishedCourses.length ? <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {publishedCourses.map((item:any) => <article key={item.id || item.course.id} className="flex min-w-0 flex-col border border-white/[.1] bg-[#0e1319] p-6 transition-colors hover:border-[var(--gold)]/50">
            <span className="text-[10px] font-bold uppercase tracking-[.16em] gold">{item.course.level || "Course"}</span>
            <h3 className="mt-4 font-display text-xl leading-snug text-slate-100">{item.course.title}</h3>
            <p className="mt-3 line-clamp-3 text-sm leading-7 text-slate-400">{item.course.short_description || item.course.description || "Explore the course outline and available learning access."}</p>
            <div className="mt-auto pt-6"><Link href={"/courses/" + encodeURIComponent(item.course.id)} className="inline-flex min-h-11 items-center gap-2 border border-white/[.15] px-4 text-sm font-semibold text-slate-100 transition-colors hover:border-[var(--gold)] hover:text-[var(--gold)]">View course <ArrowRight size={15}/></Link></div>
          </article>)}
        </div> : <div className="mt-6"><EmptyState title="Courses are being prepared" message="Published courses will appear here when they are ready to explore. Unpublished course details are not displayed."/></div>}
      </section>
    </main>
    <PublicFooter/>
  </>;
}
