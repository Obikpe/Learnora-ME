"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, LoaderCircle, Plus, RefreshCw, Save, Sparkles, Video } from "lucide-react";
import Shell from "../../components/Shell";
import { request, teamMe } from "../../lib/api";
import { publishStaffAssistantContext } from "../../lib/staff-assistant-context";

type LessonFormat = "narrated_visual" | "demonstration" | "text_practice" | "mixed";
type VideoSource = "ai" | "human";
type GeneratedLesson = { title: string; description: string; learning_objective: string; lesson_format: LessonFormat; estimated_minutes: number };
type GeneratedModule = { title: string; description: string; lessons: GeneratedLesson[] };
type Curriculum = { course_title: string; short_description: string; course_description: string; learning_outcomes: string[]; prerequisites: string[]; modules: GeneratedModule[]; quality_review: string[] };
type GenerationJob = { id: string; status: string; created_course_id?: string | null; course_title: string; course_slug?: string; curriculum_data: Curriculum };
type ProductionPackage = { id: string; module_order: number; lesson_order: number; version: number; status: string; lesson_title: string; teaching_script: string; estimated_duration_seconds: number; concise_note: string; practice_activity?: string | null; knowledge_check: Array<{ question: string; options: string[]; correct_option: number; explanation: string }>; video_plan: Array<{ narration: string; visual_direction: string; on_screen_text: string[]; visual_type: string }>; video_source: VideoSource; fact_check_notes: string[] };
type RenderJob = { id: string; status: string; attempt_count?: number; max_attempts?: number; error_summary?: string | null };
type VideoPreview = { id: string; lesson_id: string; lesson_title: string; module_title: string; title: string; duration_seconds: number; signed_url: string | null };
type CourseLessonStatus = { lesson_id: string; lesson_title: string; module_title: string; module_order: number; lesson_order: number; lesson_format?: LessonFormat; video_source: VideoSource; has_ready_video: boolean };
type JobResponse = { job: GenerationJob; packages: ProductionPackage[]; render_jobs: RenderJob[] };
type Programme = { id: string; title: string; slug: string; status: string };
type AITestResult = { success: boolean; provider?: string | null; model?: string | null; latency_ms?: number | null; fallback_used?: boolean; error?: string | null };
type Staff = { name?: string; roles?: string[] };
type StudioAccess = { staff: Staff; ai: { enabled: boolean; provider?: string | null; model?: string | null; credentials_configured: boolean; ready: boolean }; media_storage: { r2_configured: boolean }; database_schema_ready: boolean };

const blankCurriculum: Curriculum = { course_title: "", short_description: "", course_description: "", learning_outcomes: [""], prerequisites: [], modules: [{ title: "", description: "", lessons: [{ title: "", description: "", learning_objective: "", lesson_format: "mixed", estimated_minutes: 3 }] }], quality_review: [] };
const inputClass = "w-full rounded-lg border border-white/[.12] bg-[#0b0f14] px-3 py-2.5 text-sm text-slate-200 outline-none placeholder:text-slate-600 focus:border-[var(--gold)]";
const panelClass = "border border-white/[.1] bg-[#11171e] p-5";

export default function CourseStudioPage() {
  const [staff, setStaff] = useState<Staff | null>(null);
  const [canGenerate, setCanGenerate] = useState(false);
  const [canPublish, setCanPublish] = useState(false);
  const [aiStatus, setAiStatus] = useState<StudioAccess["ai"] | null>(null);
  const [aiTestResult, setAiTestResult] = useState<AITestResult | null>(null);
  const [testingAI, setTestingAI] = useState(false);
  const [mediaStorageReady, setMediaStorageReady] = useState(false);
  const [databaseSchemaReady, setDatabaseSchemaReady] = useState(false);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [curriculum, setCurriculum] = useState<Curriculum>(blankCurriculum);
  const [targetProgrammeId, setTargetProgrammeId] = useState("");
  const [level, setLevel] = useState("beginner");
  const [audience, setAudience] = useState("");
  const [prerequisitesText, setPrerequisitesText] = useState("");
  const [outcomesText, setOutcomesText] = useState("");
  const [outlineModules, setOutlineModules] = useState<Array<{ title: string; lessons: string }>>([{ title: "Foundations", lessons: "" }]);
  const [jobId, setJobId] = useState("");
  const [job, setJob] = useState<GenerationJob | null>(null);
  const [packages, setPackages] = useState<ProductionPackage[]>([]);
  const [renderJobs, setRenderJobs] = useState<RenderJob[]>([]);
  const [videoPreviews, setVideoPreviews] = useState<VideoPreview[]>([]);
  const [courseLessonStatuses, setCourseLessonStatuses] = useState<CourseLessonStatus[]>([]);
  const [editingPackage, setEditingPackage] = useState<ProductionPackage | null>(null);
  const [factNotesText, setFactNotesText] = useState("");
  const [savingPackage, setSavingPackage] = useState(false);
  const [curriculumDirty, setCurriculumDirty] = useState(false);
  const [videoSources, setVideoSources] = useState<Record<string, VideoSource>>({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [generatingLesson, setGeneratingLesson] = useState("");
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [generationInfo, setGenerationInfo] = useState<{ provider?: string; model?: string; latency_ms?: number; fallback_used?: boolean } | null>(null);

  useEffect(() => {
    const countStatuses = (rows: Array<{ status: string }>) => rows.reduce<Record<string, number>>((counts, row) => {
      const status = String(row.status || "unknown");
      counts[status] = (counts[status] || 0) + 1;
      return counts;
    }, {});
    publishStaffAssistantContext("AI Course Studio", JSON.stringify({
      page_data_loading: loading,
      readiness: {
        ai_ready: Boolean(aiStatus?.ready),
        provider: aiStatus?.provider || null,
        model: aiStatus?.model || null,
        ai_test_passed: Boolean(aiTestResult?.success),
        database_schema_ready: databaseSchemaReady,
        media_storage_ready: mediaStorageReady,
      },
      available_programmes: programmes.map(programme => ({ id: programme.id, title: programme.title })), 
      selected_project: job ? {
        title: job.course_title,
        status: job.status,
        module_count: job.curriculum_data?.modules?.length || 0,
        lesson_count: (job.curriculum_data?.modules || []).reduce((total, module) => total + (module.lessons?.length || 0), 0),
      } : null,
      lesson_package_status_counts: countStatuses(packages),
      video_render_status_counts: countStatuses(renderJobs),
      video_previews_ready: videoPreviews.length,
      lesson_video_readiness: {
        total_lessons: courseLessonStatuses.length,
        ready_video: courseLessonStatuses.filter(lesson => lesson.has_ready_video).length,
        without_ready_video: courseLessonStatuses.filter(lesson => !lesson.has_ready_video).length,
      },
      generation_provider: generationInfo?.provider || null,
      generation_fallback_used: generationInfo?.fallback_used ?? null,
      note: "No learner identities, private scripts or provider credentials are included.",
    }));
  }, [aiStatus, aiTestResult, databaseSchemaReady, mediaStorageReady, programmes, job, packages, renderJobs, videoPreviews, courseLessonStatuses, generationInfo, loading]);

  const refreshJob = useCallback(async (id: string) => {
    const result = await request<JobResponse>("/course-studio/jobs/" + encodeURIComponent(id));
    setJob(result.job);
    setCurriculum(result.job.curriculum_data);
    setCurriculumDirty(false);
    setPackages(result.packages || []);
    setRenderJobs(result.render_jobs || []);
    setJobId(id);
    if (typeof window !== "undefined") sessionStorage.setItem("learnora_course_studio_job", id);
    if (result.job.created_course_id) {
      try {
        const previews = await request<{ videos: VideoPreview[]; lessons: CourseLessonStatus[] }>("/course-studio/jobs/" + encodeURIComponent(id) + "/videos");
        setVideoPreviews(previews.videos || []);
        setCourseLessonStatuses(previews.lessons || []);
      } catch {
        setVideoPreviews([]);
        setCourseLessonStatuses([]);
      }
    } else {
      setVideoPreviews([]);
      setCourseLessonStatuses([]);
    }
    return result;
  }, []);

  useEffect(() => {
    let active = true;
    teamMe()
      .then(async account => {
        if (!active) return;
        setStaff(account);
        const access = await request<StudioAccess>("/course-studio/access");
        if (!active) return;
        setCanGenerate(true);
        setStaff({ ...account, roles: access.staff.roles || account.roles });
        setAiStatus(access.ai);
        setMediaStorageReady(Boolean(access.media_storage?.r2_configured));
        setDatabaseSchemaReady(Boolean(access.database_schema_ready));
        const [programmeResult, publicationAccess] = await Promise.all([
          request<{ programmes: Programme[] }>("/course-studio/programmes"),
          request<{ can_publish: boolean }>("/course-studio/publish-access").catch(() => ({ can_publish: false })),
        ]);
        if (!active) return;
        setProgrammes(programmeResult.programmes || []);
        if (!targetProgrammeId && programmeResult.programmes?.length) setTargetProgrammeId(programmeResult.programmes[0].id);
        setCanPublish(Boolean(publicationAccess.can_publish));
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Course Studio access could not be verified.");
      })
      .finally(() => { if (active) setLoading(false); });
    const requestedJob = typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("job")
      : null;
    const savedJob = requestedJob || (typeof window !== "undefined" ? sessionStorage.getItem("learnora_course_studio_job") : null);
    if (savedJob) {
      Promise.resolve().then(() => refreshJob(savedJob)).catch((reason: unknown) => {
        if (typeof window !== "undefined" && !requestedJob) sessionStorage.removeItem("learnora_course_studio_job");
        if (active) setError(reason instanceof Error ? reason.message : "The selected production project could not be opened.");
      });
    }
    return () => { active = false; };
  }, [refreshJob]);

  const packageMap = useMemo(() => new Map(packages.map(item => [item.module_order + ":" + item.lesson_order, item])), [packages]);
  const lessonCount = curriculum.modules.reduce((total, module) => total + module.lessons.length, 0);
  const generatedCount = curriculum.modules.reduce((total, module, moduleIndex) => total + module.lessons.filter((_, lessonIndex) => packageMap.has(moduleIndex + ":" + lessonIndex)).length, 0);
  const renderComplete = renderJobs.every(item => item.status === "completed");
  const renderFailed = renderJobs.filter(item => item.status === "failed");
  const playableVideoLessonIds = new Set(videoPreviews.filter(item => Boolean(item.signed_url)).map(item => item.lesson_id));
  const missingRequiredVideos = courseLessonStatuses.filter(item => item.lesson_format !== "text_practice" && (!item.has_ready_video || !playableVideoLessonIds.has(item.lesson_id)));
  const hasVideoLessons = courseLessonStatuses.some(item => item.lesson_format !== "text_practice");
  const allRequiredVideosReady = courseLessonStatuses.length > 0 && missingRequiredVideos.length === 0 && (!hasVideoLessons || mediaStorageReady);
  const hasDraft = Boolean(job?.created_course_id);
  const productionReady = Boolean(aiStatus?.ready && databaseSchemaReady && aiTestResult?.success === true);
  const canManageAI = Boolean(staff?.roles?.includes("super_admin") || staff?.roles?.includes("platform_admin"));
  const editingLesson = editingPackage ? curriculum.modules[editingPackage.module_order]?.lessons[editingPackage.lesson_order] : null;
  const editingNeedsVideoPlan = Boolean(editingLesson && editingLesson.lesson_format !== "text_practice" && editingPackage?.video_source === "ai");

  function updateModule(index: number, patch: Partial<GeneratedModule>) {
    setCurriculumDirty(true);
    setCurriculum(current => ({ ...current, modules: current.modules.map((module, i) => i === index ? { ...module, ...patch } : module) }));
  }
  function updateLesson(moduleIndex: number, lessonIndex: number, patch: Partial<GeneratedLesson>) {
    setCurriculumDirty(true);
    setCurriculum(current => ({ ...current, modules: current.modules.map((module, i) => i !== moduleIndex ? module : { ...module, lessons: module.lessons.map((lesson, j) => j === lessonIndex ? { ...lesson, ...patch } : lesson) }) }));
  }
  function updateOutline(index: number, patch: Partial<{ title: string; lessons: string }>) {
    setOutlineModules(current => current.map((module, i) => i === index ? { ...module, ...patch } : module));
  }
  function parseOutline() {
    return outlineModules.map(module => ({ title: module.title.trim(), lessons: module.lessons.split("\n").map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean) })).filter(module => module.title && module.lessons.length);
  }

  async function testAIProvider() {
    setTestingAI(true); setError(""); setNotice(""); setAiTestResult(null);
    try {
      const result = await request<AITestResult>("/course-studio/test-ai", { method: "POST" });
      setAiTestResult(result);
      setNotice("Live AI provider test passed. Course Studio received and validated a structured response.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The content-generation AI provider test failed.");
    } finally { setTestingAI(false); }
  }

  async function generateCurriculum(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setNotice(""); setGenerating(true);
    const outline = parseOutline();
    if (!outline.length) { setError("Add at least one module with one lesson title."); setGenerating(false); return; }
    try {
      const result = await request<{ job_id: string; curriculum: Curriculum; generation: { provider?: string; model?: string; latency_ms?: number; fallback_used?: boolean } }>("/course-studio/curriculum", {
        method: "POST",
        body: JSON.stringify({
          course_title: curriculum.course_title.trim(),
          course_description: curriculum.course_description.trim(),
          level,
          target_audience: audience.trim(),
          prerequisites: prerequisitesText.split("\n").map(value => value.trim()).filter(Boolean),
          learning_outcomes: outcomesText.split("\n").map(value => value.trim()).filter(Boolean),
          outline,
          target_programme_id: targetProgrammeId,
        }),
      });
      setJobId(result.job_id);
      setCurriculum(result.curriculum);
      setCurriculumDirty(false);
      setGenerationInfo(result.generation);
      setPackages([]);
      setRenderJobs([]);
      setJob({ id: result.job_id, status: "draft", course_title: result.curriculum.course_title, curriculum_data: result.curriculum });
      if (typeof window !== "undefined") sessionStorage.setItem("learnora_course_studio_job", result.job_id);
      setNotice("Curriculum generated and saved as a private draft proposal. Review every module and lesson before generating packages.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Curriculum generation failed.");
    } finally { setGenerating(false); }
  }

  async function saveCurriculum() {
    if (!jobId) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await request("/course-studio/jobs/" + encodeURIComponent(jobId) + "/curriculum", { method: "PUT", body: JSON.stringify({ curriculum }) });
      await refreshJob(jobId);
      setCurriculumDirty(false);
      setNotice("Curriculum changes saved. Previously generated packages were archived and must be generated again.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Curriculum could not be saved.");
    } finally { setSaving(false); }
  }

  async function generatePackage(moduleIndex: number, lessonIndex: number) {
    if (!jobId) return;
    const key = moduleIndex + ":" + lessonIndex;
    const lesson = curriculum.modules[moduleIndex]?.lessons[lessonIndex];
    const source = lesson?.lesson_format === "text_practice" ? "ai" : videoSources[key] || packageMap.get(key)?.video_source || "ai";
    setGeneratingLesson(key); setError(""); setNotice("");
    try {
      await request("/course-studio/lesson-package", { method: "POST", body: JSON.stringify({ job_id: jobId, module_order: moduleIndex, lesson_order: lessonIndex, video_source: source }) });
      await refreshJob(jobId);
      setNotice("Lesson production package generated and saved for review.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Lesson generation failed.");
    } finally { setGeneratingLesson(""); }
  }

  async function generateAllPackages() {
    if (!jobId || curriculumDirty) return;
    setGenerating(true); setError(""); setNotice("");
    try {
      for (let moduleIndex = 0; moduleIndex < curriculum.modules.length; moduleIndex++) {
        for (let lessonIndex = 0; lessonIndex < curriculum.modules[moduleIndex].lessons.length; lessonIndex++) {
          const key = moduleIndex + ":" + lessonIndex;
          if (packageMap.has(key)) continue;
          setGeneratingLesson(key);
          const lesson = curriculum.modules[moduleIndex].lessons[lessonIndex];
          const source = lesson.lesson_format === "text_practice" ? "ai" : videoSources[key] || "ai";
          await request("/course-studio/lesson-package", { method: "POST", body: JSON.stringify({ job_id: jobId, module_order: moduleIndex, lesson_order: lessonIndex, video_source: source }) });
          await refreshJob(jobId);
        }
      }
      setNotice("All lesson production packages have been generated. Review the scripts, notes, checks and video plans before creating the course draft.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Lesson package generation stopped. You can resume from the remaining lessons.");
    } finally { setGenerating(false); setGeneratingLesson(""); }
  }

  function beginPackageEdit(production: ProductionPackage) {
    setEditingPackage({
      ...production,
      knowledge_check: (production.knowledge_check || []).map(item => ({ ...item, options: [...item.options] })),
      video_plan: (production.video_plan || []).map(scene => ({ ...scene, on_screen_text: [...scene.on_screen_text] })),
    });
    setFactNotesText((production.fact_check_notes || []).join("\n"));
  }

  function updateQuestion(index: number, patch: Partial<ProductionPackage["knowledge_check"][number]>) {
    setEditingPackage(current => current ? ({
      ...current,
      knowledge_check: current.knowledge_check.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item),
    }) : current);
  }

  function updateQuestionOption(questionIndex: number, optionIndex: number, value: string) {
    setEditingPackage(current => current ? ({
      ...current,
      knowledge_check: current.knowledge_check.map((item, itemIndex) => itemIndex === questionIndex ? {
        ...item,
        options: item.options.map((option, index) => index === optionIndex ? value : option),
      } : item),
    }) : current);
  }

  function addQuestion() {
    setEditingPackage(current => current && current.knowledge_check.length < 4 ? ({
      ...current,
      knowledge_check: [...current.knowledge_check, { question: "", options: ["", ""], correct_option: 0, explanation: "" }],
    }) : current);
  }

  function removeQuestion(index: number) {
    setEditingPackage(current => current && current.knowledge_check.length > 2 ? ({
      ...current,
      knowledge_check: current.knowledge_check.filter((_, itemIndex) => itemIndex !== index),
    }) : current);
  }

  function addQuestionOption(questionIndex: number) {
    setEditingPackage(current => current ? ({
      ...current,
      knowledge_check: current.knowledge_check.map((item, itemIndex) => itemIndex === questionIndex && item.options.length < 5
        ? { ...item, options: [...item.options, ""] }
        : item),
    }) : current);
  }

  function removeQuestionOption(questionIndex: number, optionIndex: number) {
    setEditingPackage(current => current ? ({
      ...current,
      knowledge_check: current.knowledge_check.map((item, itemIndex) => {
        if (itemIndex !== questionIndex || item.options.length <= 2) return item;
        const nextCorrect = optionIndex < item.correct_option ? item.correct_option - 1 : optionIndex === item.correct_option ? 0 : item.correct_option;
        return { ...item, options: item.options.filter((_, index) => index !== optionIndex), correct_option: nextCorrect };
      }),
    }) : current);
  }

  function updateVideoScene(index: number, patch: Partial<ProductionPackage["video_plan"][number]>) {
    setEditingPackage(current => current ? ({
      ...current,
      video_plan: current.video_plan.map((scene, sceneIndex) => sceneIndex === index ? { ...scene, ...patch } : scene),
    }) : current);
  }

  function addVideoScene() {
    setEditingPackage(current => current && current.video_plan.length < 8 ? ({
      ...current,
      video_plan: [...current.video_plan, { narration: "", visual_direction: "", on_screen_text: [], visual_type: "slides" }],
    }) : current);
  }

  function removeVideoScene(index: number) {
    setEditingPackage(current => current ? ({
      ...current,
      video_plan: current.video_plan.filter((_, sceneIndex) => sceneIndex !== index),
    }) : current);
  }

  async function savePackage() {
    if (!jobId || !editingPackage) return;
    setSavingPackage(true); setError(""); setNotice("");
    try {
      const knowledgeCheck = editingPackage.knowledge_check || [];
      const videoPlan = editingPackage.video_plan || [];
      if (editingPackage.teaching_script.trim().length < 80 || editingPackage.teaching_script.length > 7000) {
        throw new Error("The teaching script must contain at least 80 characters and stay within 7,000 characters.");
      }
      if (editingPackage.teaching_script.trim().split(/\s+/).length > 700) {
        throw new Error("Keep the teaching script within 700 words.");
      }
      if (editingPackage.concise_note.trim().length < 10 || editingPackage.concise_note.length > 700) {
        throw new Error("The concise lesson note must be between 10 and 700 characters.");
      }
      if (editingPackage.estimated_duration_seconds < 30 || editingPackage.estimated_duration_seconds > 300) {
        throw new Error("Lesson duration must be between 30 and 300 seconds.");
      }
      if (knowledgeCheck.length < 2 || knowledgeCheck.length > 4) {
        throw new Error("Each lesson needs between two and four knowledge-check questions.");
      }
      for (const question of knowledgeCheck) {
        if (question.question.trim().length < 5 || question.explanation.trim().length < 5 ||
            question.options.length < 2 || question.options.length > 5 ||
            question.correct_option < 0 || question.correct_option >= question.options.length ||
            question.options.some(option => !option.trim())) {
          throw new Error("Each knowledge-check question needs a question, two to five non-empty options, a valid correct answer and an explanation.");
        }
      }
      const lesson = curriculum.modules[editingPackage.module_order]?.lessons[editingPackage.lesson_order];
      const requiresVideoPlan = lesson?.lesson_format !== "text_practice" && editingPackage.video_source === "ai";
      if (requiresVideoPlan) {
        if (videoPlan.length < 2 || videoPlan.length > 8) {
          throw new Error("AI video lessons need between two and eight scenes.");
        }
        const tokens = (value: string) => value.toLocaleLowerCase().match(/\b[\w'-]+\b/g) || [];
        const scriptTokens = tokens(editingPackage.teaching_script);
        const sceneTokens = tokens(videoPlan.map(scene => scene.narration).join(" "));
        if (scriptTokens.length !== sceneTokens.length || scriptTokens.some((token, index) => token !== sceneTokens[index])) {
          throw new Error("Scene narration must contain the complete teaching script in the same order. Update the scene narration before saving.");
        }
        if (videoPlan.some(scene => scene.narration.trim().length < 5 || scene.visual_direction.trim().length < 5)) {
          throw new Error("Every video scene needs narration and a visual direction.");
        }
      } else if (videoPlan.length > 0) {
        throw new Error("Text-practice and human-video lessons must not contain an AI video scene plan.");
      }
      const factCheckNotes = factNotesText.split("\n").map(value => value.trim()).filter(Boolean);
      if (factCheckNotes.length > 10) throw new Error("Keep fact-check notes to ten items or fewer.");

      await request("/course-studio/jobs/" + encodeURIComponent(jobId) + "/packages/" + encodeURIComponent(editingPackage.id), {
        method: "PUT",
        body: JSON.stringify({
          teaching_script: editingPackage.teaching_script,
          estimated_duration_seconds: editingPackage.estimated_duration_seconds,
          concise_note: editingPackage.concise_note,
          practice_activity: editingPackage.practice_activity || null,
          knowledge_check: knowledgeCheck,
          video_plan: videoPlan,
          fact_check_notes: factCheckNotes,
        }),
      });
      setEditingPackage(null);
      await refreshJob(jobId);
      setNotice("Edited lesson package saved as a draft. Review it again before accepting the course.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The lesson package could not be saved.");
    } finally { setSavingPackage(false); }
  }

  async function createDraft() {
    if (!jobId || curriculumDirty) return;
    setCreating(true); setError(""); setNotice("");
    try {
      const result = await request<{ course_id: string; render_jobs_queued: number }>("/course-studio/jobs/" + encodeURIComponent(jobId) + "/create-draft", { method: "POST" });
      await refreshJob(jobId);
      setNotice("Course draft created. " + result.render_jobs_queued + " lesson video render job(s) queued. The learner catalogue remains unchanged until publication.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The course draft could not be created.");
    } finally { setCreating(false); }
  }

  async function publishCourse() {
    if (!jobId) return;
    setPublishing(true); setError(""); setNotice("");
    try {
      await request("/course-studio/jobs/" + encodeURIComponent(jobId) + "/publish", { method: "POST" });
      await refreshJob(jobId);
      setNotice("Course published. It can now appear in the Learnora ME learner catalogue.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Course publication failed.");
    } finally { setPublishing(false); }
  }

  async function startNewProposal() {
    setJobId(""); setJob(null); setPackages([]); setRenderJobs([]); setVideoPreviews([]); setCourseLessonStatuses([]); setGenerationInfo(null); setCurriculum(blankCurriculum); setCurriculumDirty(false);
    setTargetProgrammeId(programmes[0]?.id || ""); setAudience(""); setPrerequisitesText(""); setOutcomesText(""); setVideoSources({}); setOutlineModules([{ title: "Foundations", lessons: "" }]);
    if (typeof window !== "undefined") sessionStorage.removeItem("learnora_course_studio_job");
    setError(""); setNotice("");
  }

  if (loading) return <div className="p-10 text-slate-400">Loading secure Course Studio…</div>;
  if (!staff) return <main className="min-h-screen bg-[var(--bg)] p-8 text-slate-300"><p role="alert">{error || "Course Studio access is unavailable."}</p><Link className="mt-4 inline-flex text-sm text-[var(--gold2)]" href="/login">Return to sign in</Link></main>;
  if (!canGenerate) return <main className="min-h-screen bg-[var(--bg)] p-8 text-slate-300"><p className="section-kicker">Learnora Teams</p><h1 className="mt-3 text-2xl font-semibold">Course Studio access required</h1><p role="alert" className="mt-3 max-w-xl text-sm leading-6 text-slate-400">{error || "Your staff account does not have the content.generate permission. Ask a workspace administrator to assign the curriculum-production role."}</p><Link className="mt-5 inline-flex text-sm text-[var(--gold2)]" href="/">Return to workspace</Link></main>;

  return <Shell roles={staff.roles || []} active="course-studio">
    <header className="border-b border-white/[.1] pb-7">
      <p className="section-kicker">Learnora Teams / AI production</p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4"><div><h1 className="font-display text-4xl tracking-tight sm:text-5xl">AI Course Studio</h1><p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">Design a curriculum, generate short lesson packages, review production and publish approved courses to Learnora ME.</p></div><div className="flex flex-wrap gap-2"><Link href="/production-queue" className="inline-flex min-h-10 items-center gap-2 border border-white/[.12] px-3 text-xs text-slate-300 hover:border-[var(--gold)]">Production queue <ArrowRight size={14}/></Link><Link href="/courses" className="inline-flex min-h-10 items-center gap-2 border border-white/[.12] px-3 text-xs text-slate-300 hover:border-[var(--gold)]"><ArrowLeft size={14}/> Course library</Link></div></div>
    </header>
    {error && <div role="alert" className="mt-5 border border-red-300/20 bg-red-300/[.04] p-4 text-sm text-red-200">{error}</div>}
    {notice && <div role="status" className="mt-5 border border-emerald-300/20 bg-emerald-300/[.04] p-4 text-sm text-emerald-200">{notice}</div>}
    <section aria-label="Course production progress" className="mt-5 grid gap-2 sm:grid-cols-5">
      {[
        ["Brief", Boolean(job)],
        ["Curriculum", Boolean(job)],
        ["Lesson packages", Boolean(job && generatedCount === lessonCount && lessonCount > 0)],
        ["Video production", Boolean(hasDraft && renderComplete && allRequiredVideosReady)],
        ["Publication", job?.status === "published"],
      ].map(([label, complete], index) => <div key={String(label)} className="border border-white/[.09] bg-[#11171e] px-3 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[.12em] text-slate-500">0{index + 1} · {label}</span>
          <span className={"size-1.5 rounded-full " + (complete ? "bg-emerald-300" : "bg-slate-700")} />
        </div>
        <p className={"mt-2 text-xs " + (complete ? "text-emerald-200" : "text-slate-600")}>{complete ? "Complete" : "Not complete"}</p>
      </div>)}
    </section>
    <section className="mt-5 grid gap-3 lg:grid-cols-2">
      <div className="border border-amber-300/20 bg-amber-300/[.04] p-4">
        <h2 className="text-sm font-semibold text-amber-100">Video rendering readiness</h2>
        <p className="mt-2 text-xs leading-6 text-amber-100/80">Video rendering is an asynchronous server-side step. The GitHub Actions worker uses Kokoro TTS and FFmpeg to create the lesson MP4, then uploads it to private Cloudflare R2. This page cannot inspect GitHub Actions secret values, so a queued render job does not prove the worker is ready. Verify the worker workflow and its latest run before starting a production render.</p>
        <p className="mt-2 text-xs leading-6 text-amber-100/80">Add these repository Actions secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, R2_ACCOUNT_ID, R2_BUCKET_NAME, R2_WORKER_ACCESS_KEY_ID and R2_WORKER_SECRET_ACCESS_KEY. Keep the worker token separate from the backend R2 token. Never paste secrets into this page or browser code.</p>
        <p className="mt-2 text-xs leading-6 text-amber-100/80">Backend media storage: {mediaStorageReady?"configured":"not configured"}. The backend also needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET_NAME in its server-only environment.</p>
        <p className="mt-2 text-xs leading-6 text-amber-100/80">Course Studio database schema: {databaseSchemaReady?"ready":"pending"}. {databaseSchemaReady?"The required production-job and lesson-package tables are present in the active Supabase project.":"The required Course Studio tables are not detected. Apply the approved additive Course Studio migrations through the normal migration process before generating content."}</p>
        <a href="https://github.com/Obikpe/Learnora-ME/settings/secrets/actions" target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-9 items-center text-xs font-semibold text-amber-100 underline underline-offset-4">Open repository Actions secrets</a>
      </div>
      <div className="border border-white/[.1] bg-[#11171e] p-4">
        <h2 className="text-sm font-semibold text-slate-100">Content-generation AI readiness</h2>
        <p className="mt-2 text-xs leading-6 text-slate-400">Profile: {aiStatus?.enabled?"enabled":"disabled"} · Provider: {aiStatus?.provider||"not set"} · Model: {aiStatus?.model||"not set"} · Credentials: {aiStatus?.credentials_configured?"configured":"missing"}.</p>
        <p className="mt-2 text-xs leading-6 text-slate-400">{aiStatus?.ready?(aiTestResult?.success?"The live provider test passed. AI generation is available when the database schema is ready.":aiTestResult?"The live provider test failed. Check the provider key and model in AI Operations, then run the test again.":"The profile appears configured, but it has not passed a live connection test in this session. Run the test before generating production content."):"The server cannot currently confirm an AI provider credential. The content_generation profile needs its server-side provider key (OPENROUTER_API_KEY for OpenRouter) before generation will work."} Credentials remain server-side and are never sent to the browser.</p>
        {canManageAI&&<Link href="/ai-operations" className="mt-3 inline-flex min-h-9 items-center text-xs font-semibold text-[var(--gold2)] underline underline-offset-4">Open AI Operations</Link>}<div className="mt-3 flex flex-wrap items-center gap-3"><button type="button" onClick={testAIProvider} disabled={testingAI||!aiStatus?.ready} className="inline-flex min-h-9 items-center gap-2 border border-white/[.15] px-3 text-xs text-slate-200 disabled:opacity-40">{testingAI?<LoaderCircle size={13} className="animate-spin"/>:<Sparkles size={13}/>} {testingAI?"Testing provider…":"Run live AI test"}</button>{aiTestResult&&<span role="status" className={"text-[10px] "+(aiTestResult.success?"text-emerald-200":"text-red-200")}>{aiTestResult.success?"Passed":"Failed"} · {aiTestResult.provider||"provider unavailable"} / {aiTestResult.model||"model unavailable"}{aiTestResult.latency_ms?" · "+aiTestResult.latency_ms+" ms":""}{aiTestResult.error?" · "+aiTestResult.error:""}</span>}</div>
      </div>
    </section>
    {!job && <form onSubmit={generateCurriculum} className="mt-6 grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
      <section className={panelClass}>
        <div className="flex items-center gap-3"><Sparkles className="text-[var(--gold2)]"/><div><h2 className="text-lg font-semibold">Course brief</h2><p className="mt-1 text-xs text-slate-500">The brief guides curriculum design; AI output is always a draft.</p></div></div>
        <div className="mt-5 grid gap-4">
          <label className="text-xs text-slate-400">Course title<input className={inputClass+" mt-2"} value={curriculum.course_title} onChange={event=>{setCurriculum(value=>({...value,course_title:event.target.value}));setCurriculumDirty(true);}} required minLength={3} maxLength={180} placeholder="e.g. Practical Data Analysis with Excel"/></label>
          <label className="text-xs text-slate-400">Course description<textarea className={inputClass+" mt-2 min-h-28"} value={curriculum.course_description} onChange={event=>{setCurriculum(value=>({...value,course_description:event.target.value}));setCurriculumDirty(true);}} required minLength={20} maxLength={3000} placeholder="What will learners understand and be able to do by the end?"/></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs text-slate-400">Level<select className={inputClass+" mt-2"} value={level} onChange={event=>setLevel(event.target.value)}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option><option value="mixed">Mixed</option></select></label>
            <label className="text-xs text-slate-400">Programme (required before publication)<select className={inputClass+" mt-2"} value={targetProgrammeId} onChange={event=>setTargetProgrammeId(event.target.value)} required><option value="">Select a Programme</option>{programmes.map(programme=><option key={programme.id} value={programme.id}>{programme.title} · {programme.status}</option>)}</select></label>
          </div>
          <label className="text-xs text-slate-400">Target learners<textarea className={inputClass+" mt-2 min-h-20"} value={audience} onChange={event=>setAudience(event.target.value)} required minLength={3} maxLength={800} placeholder="Who is this course for? What do they already know?"/></label>
          <label className="text-xs text-slate-400">Prerequisites (one per line)<textarea className={inputClass+" mt-2 min-h-20"} value={prerequisitesText} onChange={event=>setPrerequisitesText(event.target.value)} placeholder="Basic computer literacy"/></label>
          <label className="text-xs text-slate-400">Learning outcomes (one per line)<textarea className={inputClass+" mt-2 min-h-24"} value={outcomesText} onChange={event=>setOutcomesText(event.target.value)} required placeholder="Clean a dataset in Excel&#10;Summarise data with pivot tables"/></label>
        </div>
      </section>
      <section className={panelClass}>
        <div><h2 className="text-lg font-semibold">Your starting outline</h2><p className="mt-1 text-xs leading-6 text-slate-500">Add the module and lesson titles you want preserved. The AI may recommend additions, but will flag them for your review.</p></div>
        <div className="mt-5 space-y-4">
          {outlineModules.map((module,index)=><div key={index} className="border border-white/[.08] p-4">
            <div className="flex items-center justify-between gap-3"><span className="text-[10px] uppercase tracking-widest text-[var(--gold2)]">Module {index+1}</span><button type="button" disabled={outlineModules.length===1} onClick={()=>setOutlineModules(items=>items.filter((_,i)=>i!==index))} className="text-xs text-slate-500 hover:text-red-300">Remove</button></div>
            <input className={inputClass+" mt-3"} value={module.title} onChange={event=>updateOutline(index,{title:event.target.value})} placeholder="Module title"/>
            <textarea className={inputClass+" mt-2 min-h-32"} value={module.lessons} onChange={event=>updateOutline(index,{lessons:event.target.value})} placeholder={"Lesson 1\nLesson 2\nLesson 3"} />
          </div>)}
          <button type="button" onClick={()=>setOutlineModules(items=>[...items,{title:"",lessons:""}])} className="inline-flex min-h-10 items-center gap-2 border border-dashed border-white/[.18] px-3 text-xs text-slate-300 hover:border-[var(--gold)]"><Plus size={14}/> Add module</button>
        </div>
        <button disabled={generating||!productionReady} className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[var(--gold)] px-4 text-sm font-bold text-[#17140d] disabled:opacity-50">{generating?<><LoaderCircle className="animate-spin" size={16}/> Designing curriculum…</>:<><Sparkles size={16}/> Generate curriculum</>}</button>
      </section>
    </form>}
    {job && <div className="mt-6 space-y-5">
      <section className={panelClass}>
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-[10px] uppercase tracking-[.17em] text-[var(--gold2)]">Private proposal · {job.status}</p><h2 className="mt-2 font-display text-3xl">{curriculum.course_title}</h2><p className="mt-2 text-xs text-slate-500">Job {job.id} · {curriculum.modules.length} modules · {lessonCount} lessons</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>refreshJob(jobId).catch(reason=>setError(reason.message))} className="inline-flex min-h-10 items-center gap-2 border border-white/[.12] px-3 text-xs text-slate-300"><RefreshCw size={14}/> Refresh</button><button type="button" onClick={startNewProposal} className="inline-flex min-h-10 items-center gap-2 border border-white/[.12] px-3 text-xs text-slate-300">New proposal</button></div></div>
        {generationInfo&&<p className="mt-3 text-xs text-slate-500">Generated by {generationInfo.provider||"configured AI provider"}{generationInfo.model?" · "+generationInfo.model:""}{generationInfo.latency_ms?" · "+generationInfo.latency_ms+" ms":""}{generationInfo.fallback_used?" · fallback provider used":""}</p>}
        <div className="mt-5 grid gap-3 sm:grid-cols-3"><Metric label="Lesson packages" value={generatedCount+" / "+lessonCount}/><Metric label="Video renders" value={renderJobs.length?renderJobs.filter(item=>item.status==="completed").length+" / "+renderJobs.length+" complete":"Not queued yet"}/><Metric label="Publication" value={job.status==="published"?"Published":hasDraft?"Draft created":"Not published"}/></div>
      </section>
      {!hasDraft && <section className={panelClass}>
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Review curriculum</h2><p className="mt-1 text-xs text-slate-500">Edit titles, descriptions, learning objectives and lesson lengths before production.</p></div><button type="button" onClick={saveCurriculum} disabled={saving||!curriculumDirty} className="inline-flex min-h-10 items-center gap-2 border border-white/[.15] px-3 text-xs text-slate-200 disabled:opacity-50"><Save size={14}/>{saving?"Saving…":curriculumDirty?"Save curriculum changes":"Saved"}</button></div>
        <label className="mt-5 block text-xs text-slate-400">Short catalogue description<input className={inputClass+" mt-2"} value={curriculum.short_description} onChange={event=>{setCurriculum(value=>({...value,short_description:event.target.value}));setCurriculumDirty(true);}}/></label>
        <label className="mt-4 block text-xs text-slate-400">Full course description<textarea className={inputClass+" mt-2 min-h-24"} value={curriculum.course_description} onChange={event=>{setCurriculum(value=>({...value,course_description:event.target.value}));setCurriculumDirty(true);}}/></label>
        <label className="mt-4 block text-xs text-slate-400">Learning outcomes (one per line)<textarea className={inputClass+" mt-2 min-h-24"} value={curriculum.learning_outcomes.join("\n")} onChange={event=>{setCurriculum(value=>({...value,learning_outcomes:event.target.value.split("\n").map(x=>x.trim()).filter(Boolean)}));setCurriculumDirty(true);}}/></label>
        {curriculumDirty&&<p role="status" className="mt-4 border border-amber-300/20 bg-amber-300/[.04] p-3 text-xs text-amber-100">You have unsaved curriculum edits. Save them before generating or accepting lesson packages. Saving archives old packages so the updated lessons can be regenerated.</p>}
        {curriculum.quality_review?.length>0&&<div className="mt-5 border border-amber-300/20 bg-amber-300/[.04] p-4"><h3 className="text-sm font-semibold text-amber-200">AI review notes — staff decision required</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-6 text-amber-100/80">{curriculum.quality_review.map((item,index)=><li key={index}>{item}</li>)}</ul></div>}
        <div className="mt-5 space-y-4">
          {curriculum.modules.map((module,moduleIndex)=><article key={moduleIndex} className="border border-white/[.1] p-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]"><label className="text-xs text-slate-400">Module {moduleIndex+1}<input className={inputClass+" mt-2"} value={module.title} onChange={event=>updateModule(moduleIndex,{title:event.target.value})}/></label><span className="self-end pb-3 text-xs text-slate-500">{module.lessons.length} lessons</span></div>
            <label className="mt-3 block text-xs text-slate-400">Module description<textarea className={inputClass+" mt-2 min-h-16"} value={module.description} onChange={event=>updateModule(moduleIndex,{description:event.target.value})}/></label>
            <div className="mt-4 space-y-3">
              {module.lessons.map((lesson,lessonIndex)=>{const key=moduleIndex+":"+lessonIndex;const production=packageMap.get(key);return <div key={lessonIndex} className="border border-white/[.07] bg-black/10 p-3">
                <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-[10px] uppercase tracking-wider text-[var(--gold2)]">Lesson {moduleIndex+1}.{lessonIndex+1}</span><span className="text-[10px] text-slate-500">{production?"Package v"+production.version+" · "+production.status:"Not generated"}</span></div>
                <input className={inputClass+" mt-2"} value={lesson.title} onChange={event=>updateLesson(moduleIndex,lessonIndex,{title:event.target.value})}/>
                <textarea className={inputClass+" mt-2 min-h-16"} value={lesson.description} onChange={event=>updateLesson(moduleIndex,lessonIndex,{description:event.target.value})} placeholder="Lesson description"/>
                <textarea className={inputClass+" mt-2 min-h-16"} value={lesson.learning_objective} onChange={event=>updateLesson(moduleIndex,lessonIndex,{learning_objective:event.target.value})} placeholder="What will the learner be able to do?"/>
                <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_7rem_auto]">
                  <select className={inputClass} value={lesson.lesson_format} onChange={event=>updateLesson(moduleIndex,lessonIndex,{lesson_format:event.target.value as LessonFormat})}><option value="narrated_visual">Narrated visual</option><option value="demonstration">Demonstration</option><option value="text_practice">Text practice</option><option value="mixed">Mixed</option></select>
                  <select className={inputClass} value={videoSources[key]||production?.video_source||"ai"} onChange={event=>setVideoSources(value=>({...value,[key]:event.target.value as VideoSource}))} disabled={lesson.lesson_format==="text_practice"}><option value="ai">AI-produced video</option><option value="human">Human-produced video</option></select>
                  <label className="text-[10px] text-slate-500">Minutes<input type="number" min="1" max="5" value={lesson.estimated_minutes} onChange={event=>updateLesson(moduleIndex,lessonIndex,{estimated_minutes:Math.max(1,Math.min(5,Number(event.target.value)||1))})} className={inputClass+" mt-1"}/></label><button type="button" disabled={Boolean(generatingLesson)||generating||hasDraft||curriculumDirty||!productionReady} onClick={()=>generatePackage(moduleIndex,lessonIndex)} className="inline-flex min-h-10 items-center justify-center gap-2 border border-[var(--gold)]/50 px-3 text-xs text-[var(--gold2)] disabled:opacity-40">{generatingLesson===key?<LoaderCircle size={14} className="animate-spin"/>:<Sparkles size={14}/>} Generate</button>
                </div>
                {production&&<details className="mt-3"><summary className="cursor-pointer text-xs text-slate-300">Review generated teaching package</summary><div className="mt-3 space-y-3 text-xs leading-6 text-slate-400"><button type="button" disabled={hasDraft} onClick={()=>beginPackageEdit(production)} className="inline-flex min-h-9 items-center border border-white/[.15] px-3 text-xs text-slate-200 disabled:opacity-40">Edit lesson package</button><div><strong className="text-slate-200">Teaching script</strong><p className="mt-1 whitespace-pre-wrap">{production.teaching_script}</p></div><div><strong className="text-slate-200">Concise lesson note</strong><p className="mt-1 whitespace-pre-wrap">{production.concise_note}</p></div>{production.practice_activity&&<div><strong className="text-slate-200">Practice</strong><p className="mt-1 whitespace-pre-wrap">{production.practice_activity}</p></div>}<div><strong className="text-slate-200">Knowledge check</strong>{production.knowledge_check.map((question,index)=><div key={index} className="mt-2 border-l border-white/10 pl-3"><p>{question.question}</p><p className="mt-1 text-emerald-200">Correct: {question.options[question.correct_option]}</p><p>{question.explanation}</p></div>)}</div><div><strong className="text-slate-200">Video plan</strong><p className="mt-1">{production.video_plan.length} scene(s) · {production.video_source==="ai"?"AI render":"Human video"}</p>{production.video_plan.map((scene,index)=><p key={index} className="mt-2 border-l border-white/10 pl-3">{index+1}. {scene.visual_type}: {scene.visual_direction}</p>)}</div>{production.fact_check_notes.length>0&&<div className="text-amber-200">Fact-check before publication: {production.fact_check_notes.join(" · ")}</div>}</div></details>}
                {production&&editingPackage?.id===production.id&&<div className="mt-3 space-y-3 border border-[var(--gold)]/30 bg-black/20 p-4">
                  <h4 className="text-xs font-semibold text-[var(--gold2)]">Edit production package</h4>
                  <label className="block text-xs text-slate-400">Full teaching script<textarea className={inputClass+" mt-2 min-h-40"} value={editingPackage.teaching_script} onChange={event=>setEditingPackage(value=>value?({...value,teaching_script:event.target.value}):value)}/></label>
                  <label className="block text-xs text-slate-400">Concise lesson note<textarea className={inputClass+" mt-2 min-h-20"} value={editingPackage.concise_note} onChange={event=>setEditingPackage(value=>value?({...value,concise_note:event.target.value}):value)}/></label>
                  <label className="block text-xs text-slate-400">Practice activity<textarea className={inputClass+" mt-2 min-h-20"} value={editingPackage.practice_activity||""} onChange={event=>setEditingPackage(value=>value?({...value,practice_activity:event.target.value}):value)}/></label>
                  <label className="block text-xs text-slate-400">Estimated duration (seconds)<input type="number" min="30" max="300" className={inputClass+" mt-2"} value={editingPackage.estimated_duration_seconds} onChange={event=>setEditingPackage(value=>value?({...value,estimated_duration_seconds:Number(event.target.value)}):value)}/></label>
                  <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2"><h5 className="text-xs font-semibold text-slate-200">Knowledge checks</h5><button type="button" onClick={addQuestion} disabled={editingPackage.knowledge_check.length>=4} className="min-h-8 border border-white/[.15] px-2.5 text-[10px] text-slate-300 disabled:opacity-40">Add question</button></div>
                    {editingPackage.knowledge_check.map((question,questionIndex)=><div key={questionIndex} className="space-y-3 border border-white/[.08] p-3">
                      <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--gold2)]">Question {questionIndex+1}</span><button type="button" onClick={()=>removeQuestion(questionIndex)} disabled={editingPackage.knowledge_check.length<=2} className="text-[10px] text-slate-500 hover:text-red-200 disabled:opacity-30">Remove</button></div>
                      <label className="block text-xs text-slate-400">Question<input className={inputClass+" mt-1"} value={question.question} onChange={event=>updateQuestion(questionIndex,{question:event.target.value})}/></label>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {question.options.map((option,optionIndex)=><div key={optionIndex} className="flex items-end gap-2"><label className="min-w-0 flex-1 text-[10px] text-slate-500">Option {optionIndex+1}<input className={inputClass+" mt-1"} value={option} onChange={event=>updateQuestionOption(questionIndex,optionIndex,event.target.value)}/></label><button type="button" onClick={()=>removeQuestionOption(questionIndex,optionIndex)} disabled={question.options.length<=2} aria-label={"Remove option "+(optionIndex+1)} className="mb-0.5 min-h-10 px-2 text-slate-500 hover:text-red-200 disabled:opacity-30">×</button></div>)}
                      </div>
                      <div className="flex flex-wrap items-end gap-3"><button type="button" onClick={()=>addQuestionOption(questionIndex)} disabled={question.options.length>=5} className="min-h-9 border border-dashed border-white/[.15] px-3 text-[10px] text-slate-400 disabled:opacity-30">Add option</button><label className="min-w-40 flex-1 text-[10px] text-slate-500">Correct answer<select className={inputClass+" mt-1"} value={question.correct_option} onChange={event=>updateQuestion(questionIndex,{correct_option:Number(event.target.value)})}>{question.options.map((_,optionIndex)=><option key={optionIndex} value={optionIndex}>Option {optionIndex+1}</option>)}</select></label></div>
                      <label className="block text-xs text-slate-400">Explanation<textarea className={inputClass+" mt-1 min-h-16"} value={question.explanation} onChange={event=>updateQuestion(questionIndex,{explanation:event.target.value})}/></label>
                    </div>)}
                  </section>
                  {editingNeedsVideoPlan ? <section className="space-y-3 border-t border-white/[.08] pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2"><h5 className="text-xs font-semibold text-slate-200">Video scene plan</h5><button type="button" onClick={addVideoScene} disabled={editingPackage.video_plan.length>=8} className="min-h-8 border border-white/[.15] px-2.5 text-[10px] text-slate-300 disabled:opacity-40">Add scene</button></div>
                    <p className="text-[10px] leading-5 text-slate-500">Scene narration must reproduce the complete teaching script in the same order. Each scene also needs a visual direction. Learnora checks this before saving.</p>
                    {editingPackage.video_plan.map((scene,sceneIndex)=><div key={sceneIndex} className="space-y-3 border border-white/[.08] p-3">
                      <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--gold2)]">Scene {sceneIndex+1}</span><button type="button" onClick={()=>removeVideoScene(sceneIndex)} disabled={editingPackage.video_plan.length<=2} className="text-[10px] text-slate-500 hover:text-red-200 disabled:opacity-30">Remove</button></div>
                      <label className="block text-xs text-slate-400">Narration<textarea className={inputClass+" mt-1 min-h-20"} value={scene.narration} onChange={event=>updateVideoScene(sceneIndex,{narration:event.target.value})}/></label>
                      <label className="block text-xs text-slate-400">Visual direction<textarea className={inputClass+" mt-1 min-h-16"} value={scene.visual_direction} onChange={event=>updateVideoScene(sceneIndex,{visual_direction:event.target.value})}/></label>
                      <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-400">Visual type<select className={inputClass+" mt-1"} value={scene.visual_type} onChange={event=>updateVideoScene(sceneIndex,{visual_type:event.target.value})}><option value="slides">Slides</option><option value="diagram">Diagram</option><option value="table">Table</option><option value="screen_demo">Screen demonstration</option><option value="code_demo">Code demonstration</option><option value="equation">Equation</option><option value="illustration">Illustration</option><option value="text">Text</option></select></label><label className="text-xs text-slate-400">On-screen text (one item per line, up to five)<textarea className={inputClass+" mt-1 min-h-16"} value={scene.on_screen_text.join("\n")} onChange={event=>updateVideoScene(sceneIndex,{on_screen_text:event.target.value.split("\n").map(value=>value.trim()).filter(Boolean).slice(0,5)})}/></label></div>
                    </div>)}
                  </section> : <div className="border-t border-white/[.08] pt-4 text-xs leading-6 text-slate-500">This lesson uses a text-practice or human-video format. An AI video scene plan is not required.</div>}
                  <label className="block text-xs text-slate-400">Fact-check notes (one per line)<textarea className={inputClass+" mt-2 min-h-16"} value={factNotesText} onChange={event=>setFactNotesText(event.target.value)}/></label>
                  <div className="flex flex-wrap gap-2"><button type="button" onClick={savePackage} disabled={savingPackage} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--gold)] px-3 text-xs font-bold text-[#17140d] disabled:opacity-50">{savingPackage?<LoaderCircle className="animate-spin" size={14}/>:<Save size={14}/>} Save package</button><button type="button" onClick={()=>setEditingPackage(null)} className="min-h-10 border border-white/[.15] px-3 text-xs text-slate-300">Cancel</button></div>
                </div>}
              </div>})}
            </div>
          </article>)}
        </div>
        <div className="mt-5 flex flex-wrap gap-2"><button type="button" onClick={generateAllPackages} disabled={generating||lessonCount===0||hasDraft||curriculumDirty||!productionReady} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--gold)] px-4 text-xs font-bold text-[#17140d] disabled:opacity-50">{generating?<LoaderCircle className="animate-spin" size={15}/>:<Sparkles size={15}/>} {generating?"Generating lesson "+(generatingLesson||"packages")+"…":"Generate all remaining lesson packages"}</button><button type="button" onClick={createDraft} disabled={creating||generatedCount!==lessonCount||lessonCount===0||curriculumDirty} className="inline-flex min-h-11 items-center gap-2 border border-emerald-300/30 px-4 text-xs text-emerald-200 disabled:opacity-40">{creating?<LoaderCircle className="animate-spin" size={15}/>:<CheckCircle2 size={15}/>} Accept packages & create course draft</button></div>
        <p className="mt-3 text-xs leading-6 text-slate-500">Creating the course draft is the explicit acceptance step. It approves the latest saved lesson packages and materialises the course in the private catalogue. It does not publish it to learners.</p>
      </section>}
      {hasDraft&&<section className={panelClass}>
        <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-lg font-semibold">Production and publication</h2><p className="mt-1 text-xs text-slate-500">Course ID: {job.created_course_id}</p></div><button type="button" onClick={()=>refreshJob(jobId).catch(reason=>setError(reason.message))} className="inline-flex min-h-10 items-center gap-2 border border-white/[.12] px-3 text-xs text-slate-300"><RefreshCw size={14}/> Check render status</button></div>
        <div className="mt-4 space-y-2">{renderJobs.map((render,index)=><div key={render.id} className="flex flex-wrap items-center justify-between gap-3 border border-white/[.07] p-3 text-xs"><span className="flex items-center gap-2 text-slate-300"><Video size={14}/> Video render {index+1}</span><span className={render.status==="completed"?"text-emerald-200":render.status==="failed"?"text-red-300":"text-amber-200"}>{render.status}{render.attempt_count!=null?" · attempt "+render.attempt_count+"/"+(render.max_attempts||"—"):""}</span>{render.error_summary&&<span className="w-full text-red-300">{render.error_summary}</span>}</div>)}</div>
        {renderJobs.length===0&&<p className="mt-4 text-xs text-slate-500">No video renders were queued. This can happen when all lessons are text-practice lessons or use human-produced videos.</p>}
        {videoPreviews.length>0&&<div className="mt-5 grid gap-4 md:grid-cols-2">{videoPreviews.map(video=><div key={video.id} className="border border-white/[.08] p-3"><p className="mb-2 text-xs font-semibold text-slate-200">{video.module_title} · {video.lesson_title}</p>{video.signed_url?<video controls preload="metadata" src={video.signed_url} className="aspect-video w-full bg-black"/>:<p className="border border-amber-300/20 p-3 text-xs text-amber-200">The private video exists, but the backend cannot create a playback link. Check R2 storage configuration.</p>}<p className="mt-2 text-[10px] text-slate-500">Private preview link · {Math.round(video.duration_seconds/60*10)/10} min</p></div>)}</div>}
        {courseLessonStatuses.length>0&&<div className="mt-5 border-t border-white/[.08] pt-4"><h3 className="text-sm font-semibold">Lesson media checklist</h3><div className="mt-3 space-y-2">{courseLessonStatuses.map(lesson=><div key={lesson.lesson_id} className="flex flex-wrap items-center justify-between gap-2 border border-white/[.07] px-3 py-2 text-xs"><span className="text-slate-300">{lesson.module_title} · {lesson.lesson_title}</span><span className={lesson.lesson_format==="text_practice"||lesson.has_ready_video?"text-emerald-200":"text-amber-200"}>{lesson.lesson_format==="text_practice"?"No video required":playableVideoLessonIds.has(lesson.lesson_id)?"Private video ready":lesson.has_ready_video?"Private video playback unavailable":lesson.video_source==="human"?"Human video upload required":"AI video not ready"}</span></div>)}</div>{missingRequiredVideos.some(item=>item.video_source==="human")&&<Link href="/content" className="mt-3 inline-flex min-h-9 items-center text-xs font-semibold text-[var(--gold2)] underline underline-offset-4">Open Learning Content to attach human-produced videos</Link>}</div>}
        {renderFailed.length>0&&<p className="mt-4 text-xs text-red-200">One or more video renders failed. Resolve the render job before publishing.</p>}
        <div className="mt-5 flex flex-wrap items-center gap-3">{canPublish?<button type="button" disabled={publishing||job.status==="published"||!renderComplete||renderFailed.length>0||!allRequiredVideosReady} onClick={publishCourse} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--gold)] px-4 text-xs font-bold text-[#17140d] disabled:opacity-40">{publishing?<LoaderCircle className="animate-spin" size={15}/>:<CheckCircle2 size={15}/>} {job.status==="published"?"Published":"Publish course to learners"}</button>:<p className="text-xs text-amber-200">Publishing requires the content.manage permission. A super-admin must complete publication after review.</p>}<span className="text-xs text-slate-500">{job.status==="published"?"This course is published.":renderComplete?"All required renders are complete.":"Publication is locked until every required lesson video is ready and private media storage is configured."}</span></div>
        <div className="mt-5 border-t border-white/[.08] pt-4"><Link href={"/courses"} className="inline-flex items-center gap-2 text-xs text-[var(--gold2)]">Open course library <ArrowRight size={14}/></Link></div>
      </section>}
    </div>}
  </Shell>;
}

function Metric({label,value}:{label:string;value:string}) {
  return <div className="border border-white/[.08] p-3"><p className="text-[10px] uppercase tracking-widest text-slate-500">{label}</p><p className="mt-2 text-lg font-semibold tabular-nums text-slate-100">{value}</p></div>;
}
