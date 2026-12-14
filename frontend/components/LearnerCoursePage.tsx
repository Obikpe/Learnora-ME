"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import MarketingFooter from "@/components/MarketingFooter";
import RichContent from "@/components/course/RichContent";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "https://learnora-backend.vercel.app").replace(/\/$/, "");

function cleanLessonContent(raw?: string | null) {
  return String(raw || "").split("\n").filter(line => {
    const value = line.trim();
    if (/^#\s+Lesson\b/i.test(value)) return false;
    if (value.includes("**Course:**")) return false;
    if (value.includes("Course:") && value.includes("ID:")) return false;
    if (value.startsWith("**ID:**") || value.startsWith("ID:")) return false;
    return true;
  }).join("\n").trim();
}

type Lesson = {
  id: string;
  module_id: string;
  title: string;
  description?: string | null;
  order_index: number;
  duration_minutes?: number | null;
  status?: string;
  progress?: { completed?: boolean; progress_percent?: number } | null;
};
type Module = {
  id: string;
  title: string;
  description?: string | null;
  order_index: number;
  lessons: Lesson[];
  locked?: boolean;
};

export default function LearnerCoursePage({ courseId, lessonId }: { courseId: string; lessonId?: string }) {
  const tokenRef = useRef("");
  const [course, setCourse] = useState<any>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [lesson, setLesson] = useState<any>(null);
  const [progress, setProgress] = useState<any>(null);
  const [savingProgress, setSavingProgress] = useState(false);
  const [progressError, setProgressError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      const saved = localStorage.getItem("phx_token") || "";
      tokenRef.current = saved;
      if (!saved) {
        await Promise.resolve();
        if (active) setLoading(false);
        return;
      }
      const headers = { Authorization: "Bearer " + saved };
      try {
        const response = await fetch(API_BASE + "/api/course-content/courses/" + encodeURIComponent(courseId) + "/structure", { headers, cache: "no-store" });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(typeof body.detail === "string" ? body.detail : "This course is not available to your account.");
        const nextModules: Module[] = Array.isArray(body.modules) ? body.modules : [];
        const progressResponse = await fetch(API_BASE + "/api/progress/courses/" + encodeURIComponent(courseId), { headers, cache: "no-store" });
        const progressBody = await progressResponse.json().catch(() => ({}));
        if (!progressResponse.ok) throw new Error(typeof progressBody.detail === "string" ? progressBody.detail : "Course progress could not be verified.");
        const courseProgress = progressBody.progress || null;
        const progressModules = Array.isArray(courseProgress?.modules) ? courseProgress.modules : [];
        const progressMap = new Map(progressModules.map((item: any) => [String(item.id), item]));
        const mergedModules = nextModules.map(module => {
          const progressModule: any = progressMap.get(String(module.id));
          const progressLessons = new Map((progressModule?.lessons || []).map((item: any) => [String(item.id), item]));
          return {
            ...module,
            locked: Boolean(progressModule?.locked),
            lessons: (module.lessons || []).map(item => ({
              ...item,
              progress: (progressLessons.get(String(item.id)) as any)?.progress || null,
            })),
          };
        });
        if (active) {
          setCourse(body.course || null);
          setModules(mergedModules);
          setProgress(courseProgress);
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
    void Promise.resolve().then(() => load());
    return () => { active = false; };
  }, [courseId, lessonId]);

  const orderedLessons = useMemo(
    () => modules.flatMap(module => (module.lessons || []).map(item => ({ ...item, moduleTitle: module.title, moduleLocked: Boolean(module.locked) }))),
    [modules]
  );
  const currentIndex = orderedLessons.findIndex(item => item.id === lessonId);
  const previous = currentIndex > 0 ? [...orderedLessons.slice(0, currentIndex)].reverse().find(item => !item.moduleLocked) || null : null;
  const next = currentIndex >= 0 ? orderedLessons.slice(currentIndex + 1).find(item => !item.moduleLocked) || null : orderedLessons.find(item => !item.moduleLocked) || null;
  const currentLessonProgress = lessonId ? orderedLessons.find(item => item.id === lessonId)?.progress : null;
  const courseProgressPercent = Number(progress?.progress_percent || 0);

  async function markLessonComplete() {
    if (!tokenRef.current || !lessonId || savingProgress) return;
    setSavingProgress(true);
    setProgressError("");
    try {
      const response = await fetch(API_BASE + "/api/progress/lessons/" + encodeURIComponent(lessonId), {
        method: "PUT",
        headers: { Authorization: "Bearer " + tokenRef.current, "Content-Type": "application/json" },
        body: JSON.stringify({ progress_percent: 100, completed: true, last_position_seconds: 0 }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Lesson progress could not be saved.");
      const summaryResponse = await fetch(API_BASE + "/api/progress/courses/" + encodeURIComponent(courseId), {
        headers: { Authorization: "Bearer " + tokenRef.current }, cache: "no-store",
      });
      const summaryBody = await summaryResponse.json().catch(() => ({}));
      if (!summaryResponse.ok) throw new Error(typeof summaryBody.detail === "string" ? summaryBody.detail : "Updated course progress could not be loaded.");
      setProgress(summaryBody.progress || null);
      setModules(current => current.map(module => ({
        ...module,
        lessons: module.lessons.map(item => item.id === lessonId
          ? { ...item, progress: { ...(item.progress || {}), completed: true, progress_percent: 100 } }
          : item),
      })));
    } catch (e: any) {
      setProgressError(e?.message || "Lesson progress could not be saved.");
    } finally {
      setSavingProgress(false);
    }
  }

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
          {progress && <div className="mt-5 max-w-xl"><div className="flex items-center justify-between text-xs text-slate-300"><span>Course progress</span><span>{courseProgressPercent}% · {progress.completed_lessons || 0}/{progress.total_lessons || 0} lessons</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-400" style={{ width: courseProgressPercent + "%" }} /></div></div>}
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          {loading ? (
            <p className="py-12 text-sm text-slate-500">Loading your course…</p>
          ) : !tokenRef.current ? (
            <div className="py-10 text-center">
              <h2 className="text-xl font-bold">Sign in to continue</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">Your course access is checked against your Learnora account and enrolment.</p>
              <button onClick={requestLogin} className="mt-5 rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white">Sign in</button>
            </div>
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
              <RichContent content={cleanLessonContent(lesson.content)} />
              <div className="mt-8 border-t border-slate-200 pt-6">
                {progressError ? <p className="mb-3 text-sm text-rose-600">{progressError}</p> : null}
                <button type="button" onClick={() => void markLessonComplete()} disabled={savingProgress || Boolean(currentLessonProgress?.completed)} className="rounded-lg border border-emerald-700/20 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 disabled:cursor-not-allowed disabled:opacity-60">
                  {savingProgress ? "Saving progress…" : currentLessonProgress?.completed ? "Lesson completed ✓" : "Mark lesson as complete"}
                </button>
              </div>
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
                {module.description ? <p className="mt-1 text-xs leading-5 text-slate-500">{module.description}</p> : null}{module.locked ? <p className="mt-2 text-xs text-amber-700">Complete the required assessment in the previous Module to unlock this section.</p> : null}
                <ol className="mt-2 space-y-1">
                  {(module.lessons || []).map(item => (
                    <li key={item.id}>
                      {module.locked ? <span className="block rounded-lg px-3 py-2 text-xs leading-5 text-slate-400">{item.title}</span> : <Link href={"/learn/course/" + courseId + "/" + item.id} className={"flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs leading-5 " + (item.id === lessonId ? "bg-amber-50 font-bold text-amber-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-950")}>
                        <span>{item.title}</span><span>{item.progress?.completed ? "✓" : ""}</span>
                      </Link>}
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
