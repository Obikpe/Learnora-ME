"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, Layers3, Route } from "lucide-react";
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

  const programmes = useMemo(() => track?.programmes || [], [track]);
  const publishedCourses = useMemo(() => programmes.flatMap((programme:any) =>
    (programme.courses || []).filter((course:any) => course?.status === "published" && course?.id)
  ), [programmes]);

  if (loading) return <><PublicNav/><main id="main-content" className="track-detail-page mx-auto max-w-7xl px-5 pb-24 pt-32 lg:px-8"><Skeleton variant="course" label="Loading track"/></main><PublicFooter/></>;
  if (error && !track) return <><PublicNav/><main id="main-content" className="track-detail-page mx-auto max-w-5xl px-5 pb-24 pt-36"><EmptyState title="Track unavailable" message={error}/><Link href="/tracks" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold gold"><ArrowLeft size={15}/>Back to tracks</Link></main><PublicFooter/></>;

  return <>
    <PublicNav/>
    <main id="main-content" className="track-detail-page mx-auto max-w-7xl px-5 pb-24 pt-32 lg:px-8">
      <Link href="/tracks" className="inline-flex min-h-11 items-center gap-2 text-xs text-slate-500 transition-colors hover:text-slate-200"><ArrowLeft size={14}/>All tracks</Link>
      <header className="mt-8 border-b border-white/[.1] pb-10">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] gold"><Route size={15}/>Learning track</div>
        <h1 className="mt-4 max-w-4xl font-display text-5xl leading-[1.02] tracking-[-.04em] sm:text-6xl">{track?.title || track?.name}</h1>
        <p className="mt-5 max-w-3xl text-base leading-8 text-slate-400">{track?.description || "Explore learning journeys grouped around this topic or skill area."}</p>
        <div className="mt-5 flex flex-wrap gap-5 text-sm text-slate-500">
          <span className="inline-flex items-center gap-2"><Layers3 size={16}/>{programmes.length} {programmes.length === 1 ? "learning journey" : "learning journeys"}</span>
          <span className="inline-flex items-center gap-2"><BookOpen size={16}/>{publishedCourses.length} {publishedCourses.length === 1 ? "published course" : "published courses"}</span>
        </div>
      </header>

      <section className="mt-10" aria-labelledby="track-programmes-heading">
        <div><h2 id="track-programmes-heading" className="font-display text-3xl">Explore learning journeys</h2><p className="mt-2 text-sm leading-6 text-slate-500">Choose a course within a learning journey and enrol in it individually.</p></div>
        {programmes.length ? <div className="mt-6 grid gap-5">
          {programmes.map((programme:any) => {
            const courses = (programme.courses || []).filter((course:any) => course?.status === "published" && course?.id);
            return <article key={programme.id} className="border border-white/[.1] bg-[#0e1319] p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-[10px] font-bold uppercase tracking-[.16em] gold">Learning journey</span><span className="text-xs text-slate-500">{courses.length} {courses.length === 1 ? "published course" : "published courses"}</span></div>
              <h3 className="mt-3 font-display text-2xl leading-snug text-slate-100">{programme.title}</h3>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">{programme.short_description || programme.description || "A structured learning journey made up of related courses."}</p>
              {courses.length ? <ul className="mt-6 divide-y divide-white/[.08] border-y border-white/[.08]">
                {courses.map((course:any) => <li key={course.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div className="min-w-0"><p className="font-semibold text-slate-100">{course.title}</p><p className="mt-1 text-xs text-slate-500">{course.level || "Course"}{course.estimated_hours ? " · " + course.estimated_hours + " hours" : ""}</p></div>
                  <Link href={"/courses/" + encodeURIComponent(course.id)} className="inline-flex min-h-11 shrink-0 items-center gap-2 border border-white/[.15] px-4 text-sm font-semibold text-slate-100 transition-colors hover:border-[var(--gold)] hover:text-[var(--primary)]">View course <ArrowRight size={15}/></Link>
                </li>)}
              </ul> : <p className="mt-5 border-l-2 border-[var(--gold)] bg-[var(--bg-soft)] px-4 py-3 text-sm leading-6 text-slate-400">Courses are being prepared. Unpublished course details are not displayed.</p>}
            </article>;
          })}
        </div> : <div className="mt-6"><EmptyState title="Learning journeys are being prepared" message="Published learning journeys will appear here when they are ready to explore."/></div>}
      </section>
    </main>
    <PublicFooter/>
  </>;
}
