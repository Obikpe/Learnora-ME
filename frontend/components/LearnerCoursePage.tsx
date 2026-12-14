"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import MarketingFooter from "@/components/MarketingFooter";
import RichContent from "@/components/course/RichContent";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "https://learnora-backend.vercel.app").replace(/\/$/, "");

type Lesson = {
  id: string;
  module_id: string;
  title: string;
  description?: string | null;
  order_index: number;
  duration_minutes?: number | null;
  status?: string;
};
type Module = {
  id: string;
  title: string;
  description?: string | null;
  order_index: number;
  lessons: Lesson[];
};

export default function LearnerCoursePage({ courseId, lessonId }: { courseId: string; lessonId?: string }) {
  const [token, setToken] = useState("");
  const [course, setCourse] = useState<any>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [lesson, setLesson] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const saved = localStorage.getItem("phx_token") || "";
    setToken(saved);
    if (!saved) {
      setLoading(false);
      return;
    }
    let active = true;
    const headers = { Authorization: "Bearer " + saved };
    async function load() {
      try {
        const response = await fetch(API_BASE + "/api/course-content/courses/" + encodeURIComponent(courseId) + "/structure", { headers, cache: "no-store" });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(typeof body.detail === "string" ? body.detail : "This course is not available to your account.");
        const nextModules: Module[] = Array.isArray(body.modules) ? body.modules : [];
        if (active) {
          setCourse(body.course || null);
          setModules(nextModules);
        }
        if (lessonId) {
          const visible = nextModules.some(module => (module.lessons || []).some(item => item.id === lessonId));
          if (!visible) throw new Error("This lesson is not available in your enrolled course.");
          const lessonResponse = await fetch(API_BASE + "/api/course-content/lessons/" + encodeURIComponent(lessonId), { headers, cache: "no-store" });
          const lessonBody = await lessonResponse.json().catch(() => ({}));
          if (!lessonResponse.ok) throw new Error(typeof lessonBody.detail === "string" ? lessonBody.detail : "Lesson content could not be loaded.");
          if (active) setLesson(lessonBody.lesson || null);
        }
      } catch (e: any) {
        if (active) setError(e?.message || "Course content could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [courseId, lessonId]);

  const orderedLessons = useMemo(
    () => modules.flatMap(module => (module.lessons || []).map(item => ({ ...item, moduleTitle: module.title }))),
    [modules]
  );
  const currentIndex = orderedLessons.findIndex(item => item.id === lessonId);
  const previous = currentIndex > 0 ? orderedLessons[currentIndex - 1] : null;
  const next = currentIndex >= 0 && currentIndex < orderedLessons.length - 1 ? orderedLessons[currentIndex + 1] : null;

  function requestLogin() {
    window.dispatchEvent(new CustomEvent("open-auth", { detail: { mode: "login" } }));
  }

  return (
    <main className="min-h-screen bg-[#f5f6f8] text-slate-900">
      <Header />
      <section className="border-b border-slate-200 bg-slate-950 text-white">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
          <Link href="/courses" className="text-xs font-semibold text-amber-300 hover:text-amber-200">← Course catalogue</Link>
          <p className="mt-6 text-xs font-bold uppercase tracking-[.18em] text-amber-300">Data Science Foundations</p>
          <h1 className="mt-3 max-w-4xl text-3xl font-extrabold tracking-tight sm:text-5xl">{course?.title || "Your course"}</h1>
          {lesson && <p className="mt-4 text-sm text-slate-300">{lesson.title}</p>}
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          {!token ? (
            <div className="py-10 text-center">
              <h2 className="text-xl font-bold">Sign in to continue</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">Your course access is checked against your Learnora account and enrolment.</p>
              <button onClick={requestLogin} className="mt-5 rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white">Sign in</button>
            </div>
          ) : loading ? (
            <p className="py-12 text-sm text-slate-500">Loading your course…</p>
          ) : error ? (
            <div className="py-10">
              <h2 className="text-xl font-bold">Course content unavailable</h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">{error}</p>
              <Link href="/courses" className="mt-5 inline-block text-sm font-semibold text-amber-700">Return to catalogue</Link>
            </div>
          ) : lesson ? (
            <>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700">{orderedLessons[currentIndex]?.moduleTitle || "Course lesson"}</p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">{lesson.title}</h2>
              {lesson.duration_minutes ? <p className="mt-2 text-xs text-slate-500">{lesson.duration_minutes} minutes</p> : null}
              <RichContent content={lesson.content} />
              <div className="mt-10 flex items-center justify-between gap-4 border-t border-slate-200 pt-6">
                {previous ? <Link href={"/learn/course/" + courseId + "/" + previous.id} className="text-sm font-semibold text-slate-700 hover:text-amber-700">← Previous lesson</Link> : <Link href={"/learn/course/" + courseId} className="text-sm font-semibold text-slate-700 hover:text-amber-700">← Course overview</Link>}
                {next ? <Link href={"/learn/course/" + courseId + "/" + next.id} className="rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white">Next lesson →</Link> : <Link href={"/learn/course/" + courseId} className="rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white">Back to course</Link>}
              </div>
            </>
          ) : (
            <>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700">Course overview</p>
              <h2 className="mt-2 text-2xl font-extrabold text-slate-950">Continue learning</h2>
              <p className="mt-3 text-sm leading-7 text-slate-600">{course?.description || course?.short_description || "Work through the published Modules and Lessons below."}</p>
              {orderedLessons[0] ? <Link href={"/learn/course/" + courseId + "/" + orderedLessons[0].id} className="mt-6 inline-flex rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white">Start first lesson →</Link> : <p className="mt-6 text-sm text-slate-500">There are no published lessons available yet.</p>}
            </>
          )}
        </section>

        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">Course curriculum</h2>
          <div className="mt-4 space-y-5">
            {modules.map(module => (
              <div key={module.id}>
                <h3 className="text-sm font-bold text-slate-900">{module.title}</h3>
                {module.description ? <p className="mt-1 text-xs leading-5 text-slate-500">{module.description}</p> : null}
                <ol className="mt-2 space-y-1">
                  {(module.lessons || []).map(item => (
                    <li key={item.id}>
                      <Link href={"/learn/course/" + courseId + "/" + item.id} className={"block rounded-lg px-3 py-2 text-xs leading-5 " + (item.id === lessonId ? "bg-amber-50 font-bold text-amber-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-950")}>
                        {item.title}
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </aside>
      </div>
      <MarketingFooter />
    </main>
  );
}
