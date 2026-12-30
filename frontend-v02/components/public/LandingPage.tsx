"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, BookOpen, CheckCircle2, GraduationCap, Layers3, RefreshCw, Search } from "lucide-react";
import { request } from "../../lib/api/client";
import { IMAGES } from "../../lib/constants";

type ProgrammeCourse = {
  id: string;
  title: string;
  status?: string;
  estimated_hours?: number | null;
  required?: boolean;
};
type PublicProgramme = {
  id: string;
  title: string;
  short_description?: string | null;
  description?: string | null;
  level?: string | null;
  estimated_hours?: number | null;
  courses?: ProgrammeCourse[];
  tracks?: Array<{ id?: string; title?: string; name?: string }>;
  skills?: string[];
  tools?: string[];
};

const heroSlides = [
  {
    title: <>Learn data, design and tech skills. <span className="landing-accent">Build real projects.</span></>,
    body: "Follow a structured programme, practise with guided work and build projects that show what you can do.",
  },
  {
    title: <>Turn what you learn into <span className="landing-accent">work you can show.</span></>,
    body: "Apply ideas, build something meaningful and reflect on what the work taught you.",
  },
  {
    title: <>Keep moving from curiosity to <span className="landing-accent">capability.</span></>,
    body: "Explore a clear learning journey, practise deliberately and keep a record of your progress.",
  },
];

function publishedCourses(programme: PublicProgramme) {
  return (programme.courses || []).filter(course => course?.id && course.status === "published");
}

function programmeHours(programme: PublicProgramme) {
  if (Number(programme.estimated_hours) > 0) return Number(programme.estimated_hours);
  const courses = publishedCourses(programme);
  const durations = courses.map(course => Number(course.estimated_hours));
  return durations.length && durations.every(value => Number.isFinite(value) && value > 0)
    ? durations.reduce((sum, value) => sum + value, 0)
    : 0;
}

export default function LandingPage({ initialProgrammes, initialError }: {
  initialProgrammes: PublicProgramme[];
  initialError?: string | null;
}) {
  const [programmes, setProgrammes] = useState<PublicProgramme[]>(initialProgrammes);
  const [error, setError] = useState(initialError || "");
  const [retrying, setRetrying] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setActiveSlide(value => (value + 1) % heroSlides.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    let refreshing = false;
    const refresh = async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        const result = await request<{ success: boolean; programmes: PublicProgramme[] }>("/public/programmes");
        if (active) setProgrammes(Array.isArray(result.programmes) ? result.programmes : []);
      } catch {
        // Keep the server-rendered programme catalogue visible if refresh fails.
      } finally {
        refreshing = false;
      }
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = window.setInterval(refreshWhenVisible, 30000);
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);

  async function loadCatalogue() {
    setRetrying(true);
    setError("");
    try {
      const result = await request<{ success: boolean; programmes: PublicProgramme[] }>("/public/programmes");
      setProgrammes(Array.isArray(result.programmes) ? result.programmes : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The programme catalogue could not be loaded.");
    } finally {
      setRetrying(false);
    }
  }

  const availableProgrammes = useMemo(
    () => programmes.filter(programme => publishedCourses(programme).length > 0),
    [programmes],
  );
  const featuredProgramme = availableProgrammes[0];

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = search.trim();
    window.location.href = value ? "/programmes?search=" + encodeURIComponent(value) : "/programmes";
  }

  const slide = heroSlides[activeSlide];

  return (
    <main id="main-content" className="landing-page">
      <section className="landing-wrap landing-hero landing-hero-motion" aria-label="Discover Learnora ME">
        <div className="landing-hero-copy min-w-0">
          <p className="landing-kicker"><span/> LEARNORA ME</p>
          <h1 key={"title-" + activeSlide} className="landing-slide-copy">{slide.title}</h1>
          <p key={"body-" + activeSlide} className="landing-hero-description">{slide.body}</p>
          <div className="landing-actions flex-wrap">
            <Link className="landing-button landing-button-outline" href="/how-it-works">How Learnora ME works <ArrowUpRight size={16}/></Link>
            <Link className="landing-button landing-button-primary" href="/programmes">Explore programmes <ArrowRight size={16}/></Link>
          </div>
          <form className="landing-search w-full min-w-0 max-w-full" onSubmit={submitSearch}>
            <Search size={18} aria-hidden="true"/>
            <input className="min-w-0 flex-1" aria-label="Search programmes" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search programmes"/>
            <button type="submit">Find programmes</button>
          </form>
          <div className="landing-hero-points">
            <span><BookOpen size={17}/> Learn clearly</span>
            <span><Layers3 size={17}/> Follow a programme</span>
            <span><CheckCircle2 size={17}/> Show your work</span>
          </div>
          <div className="landing-slide-controls" aria-label="Featured messages">
            <div>
              {heroSlides.map((_, index) => <button key={index} type="button" className={activeSlide === index ? "active" : ""} aria-label={"Show featured message " + (index + 1)} aria-pressed={activeSlide === index} onClick={() => setActiveSlide(index)} />)}
            </div>
          </div>
        </div>
        <div className="landing-hero-visual" data-tilt="4" aria-label="A preview of programmes on Learnora ME">
          <div className="landing-hero-product min-w-0">
            {featuredProgramme ? <>
              <div className="landing-hero-product-top"><span>Featured programme</span><span>Guided learning</span></div>
              <div className="landing-hero-product-icon"><Layers3 size={28}/></div>
              <p className="landing-hero-product-kicker">{featuredProgramme.level || "Learning programme"}</p>
              <h2 className="break-words [overflow-wrap:anywhere]">{featuredProgramme.title}</h2>
              <p className="landing-hero-product-description">{featuredProgramme.short_description || featuredProgramme.description || "A structured learning journey designed to build practical skills."}</p>
              <div className="landing-hero-product-footer">
                <span>{publishedCourses(featuredProgramme).length} {publishedCourses(featuredProgramme).length === 1 ? "course" : "courses"} in programme</span>
                <span>{programmeHours(featuredProgramme) ? programmeHours(featuredProgramme) + " hours" : "Self-paced"}</span>
                <Link href={"/programmes/" + encodeURIComponent(featuredProgramme.id)}>View programme <ArrowRight size={15}/></Link>
              </div>
            </> : <>
              <div className="landing-hero-product-icon"><Layers3 size={28}/></div>
              <p className="landing-hero-product-kicker">Structured learning</p>
              <h2>Explore Learnora ME programmes</h2>
              <p className="landing-hero-product-description">Published programmes will appear here when they are available.</p>
              <Link href="/programmes">Browse programmes <ArrowRight size={15}/></Link>
            </>}
          </div>
        </div>
      </section>

      <section className="landing-organisation-banner landing-wrap landing-reveal">
        <div><p className="landing-kicker"><span/> FOR ORGANISATIONS</p><h2>Drive your business forward and empower your talent.</h2><p>Build your team's capabilities with practical learning shaped around your organisation's goals.</p></div>
        <Link className="landing-button landing-button-primary" href="/for-organisations">Explore team learning <ArrowRight size={16}/></Link>
      </section>

      <section className="landing-section landing-soft-section landing-reveal">
        <div className="landing-wrap min-w-0">
          <div className="landing-section-heading">
            <div><h2>Explore programmes</h2><p>Choose a structured learning journey and see what it includes.</p></div>
            <Link className="landing-text-link" href="/programmes">Browse programmes <ArrowRight size={15}/></Link>
          </div>
          {error && <div role="alert" className="landing-error"><span>{error}</span><button type="button" disabled={retrying} onClick={() => void loadCatalogue()}><RefreshCw size={14}/> {retrying ? "Retrying…" : "Try again"}</button></div>}
          {availableProgrammes.length > 0 ? (
            <div className="landing-course-grid">
              {availableProgrammes.slice(0, 6).map((programme) => {
                const count = publishedCourses(programme).length;
                const hours = programmeHours(programme);
                const tracks = (programme.tracks || []).map(track => track.title || track.name).filter(Boolean);
                return <article key={programme.id} className="landing-course-card catalogue-programme-card min-w-0 overflow-hidden">
                  <Link href={"/programmes/" + encodeURIComponent(programme.id)} className="landing-course-image catalogue-programme-art" aria-label={"View " + programme.title}>
                    <div className="catalogue-programme-art-inner"><Layers3 size={42}/><span>LEARNORA PROGRAMME</span></div>
                    <span className="landing-free-label">{programme.level || "All levels"}</span>
                  </Link>
                  <div className="landing-course-copy min-w-0">
                    {tracks.length > 0 && <span className="landing-course-overline break-words [overflow-wrap:anywhere]">{tracks.join(" · ")}</span>}
                    <h3 className="break-words [overflow-wrap:anywhere]"><Link href={"/programmes/" + encodeURIComponent(programme.id)}>{programme.title}</Link></h3>
                    <p className="break-words [overflow-wrap:anywhere]">{programme.short_description || programme.description || "A structured learning journey designed to build practical skills."}</p>
                    <div className="landing-meta"><span><BookOpen size={14}/>{count} {count === 1 ? "course included" : "courses included"}</span>{hours > 0 && <span>{hours} learning hours</span>}</div>
                    <Link className="landing-text-link" href={"/programmes/" + encodeURIComponent(programme.id)}>View programme <ArrowRight size={15}/></Link>
                  </div>
                </article>;
              })}
            </div>
          ) : !error ? <div className="landing-empty"><Layers3 size={24}/><h3>No published programmes yet</h3><p>New learning programmes will appear here when they are ready to explore.</p></div> : null}
        </div>
      </section>

      <section className="landing-image-band landing-reveal">
        <div className="landing-wrap landing-image-band-inner">
          <div className="landing-evidence-preview" aria-label="How Learnora ME distinguishes learning progress, assessment and reviewed evidence">
            <article><div><strong>Learning progress</strong><p>Records lessons and learning activity.</p></div><span className="landing-evidence-type">Learning record</span></article>
            <article><div><strong>Assessment result</strong><p>Records performance against an assessment.</p></div><span className="landing-evidence-type">Assessment</span></article>
            <article><div><strong>Reviewed evidence</strong><p>Records work that has been reviewed by an instructor.</p></div><span className="landing-evidence-type">Human review</span></article>
          </div>
          <div><h2>Learning progress and evidence</h2><p>Following a programme gives your learning structure. Practice, projects, assessment and feedback help show what you can do.</p><Link className="landing-button landing-button-light" href="/how-it-works">See how it works <ArrowRight size={16}/></Link></div>
        </div>
      </section>

      <section className="landing-wrap landing-principles-section landing-reveal">
        <div className="landing-principles-grid">
          <article><h3>Practice matters</h3><p>Understanding grows when people use ideas, make decisions and learn from feedback.</p></article>
          <article><h3>Evidence should be honest</h3><p>Learning progress, assessment results and instructor-reviewed evidence are different things.</p></article>
          <article><h3>People learn together</h3><p>Tutors, peers and teams can make learning more supported and connected to real needs.</p></article>
        </div>
      </section>

      <section className="landing-wrap landing-audience-section landing-reveal">
        <div className="landing-audience-grid">
          <Link href="/for-learners"><Image src={IMAGES.learners} alt="Learners working together" width={700} height={500} quality={75} sizes="(max-width: 768px) 100vw, 33vw"/><div><GraduationCap size={20}/><h3>For learners</h3><p>Build useful skills through structured programmes, practice and projects.</p><span>Explore this path <ArrowRight size={14}/></span></div></Link>
          <Link href="/for-instructors"><Image src={IMAGES.instructors} alt="An instructor supporting a class" width={700} height={500} quality={75} sizes="(max-width: 768px) 100vw, 33vw"/><div><BookOpen size={20}/><h3>For instructors</h3><p>Create practical learning, support learners and review work.</p><span>Explore this path <ArrowRight size={14}/></span></div></Link>
          <Link href="/for-organisations"><Image src={IMAGES.organisations} alt="Colleagues collaborating in a meeting" width={700} height={500} quality={75} sizes="(max-width: 768px) 100vw, 33vw"/><div><Layers3 size={20}/><h3>For organisations</h3><p>Shape learning around your people, programmes, teams and agreed outcomes.</p><span>Explore this path <ArrowRight size={14}/></span></div></Link>
        </div>
      </section>

      <section className="landing-wrap landing-faq-section landing-reveal">
        <div className="landing-faq-intro"><h2>Frequently asked questions</h2><p>Find answers about programmes and learning on Learnora ME.</p></div>
        <div className="landing-faq-list">
          <details><summary>What is a programme on Learnora ME?</summary><p>A programme is a structured learning journey made up of related courses. Open a programme to review its content and learning sequence.</p></details>
          <details><summary>Can I browse programmes before creating an account?</summary><p>Yes. You can explore published programmes before creating an account. You will need an account to enrol and save your progress.</p></details>
          <details><summary>Do I need to pay to get started?</summary><p>Programme access options are shown before you enrol. Some learning may be available at no cost.</p></details>
          <details><summary>Does completing a programme mean a skill is verified?</summary><p>Not automatically. Learning progress, assessment results and instructor-reviewed evidence are different things. Learnora ME keeps that distinction clear.</p></details>
          <details><summary>Can my school or organisation use Learnora ME?</summary><p>Organisations can enquire about a workspace shaped around their people, programmes and agreed outcomes.</p></details>
          <details><summary>I teach or have expertise to share. Can I contribute?</summary><p>Instructors and creators can explore the teaching pathway and apply to contribute. Access to creator tools follows the approval and permission process.</p></details>
        </div>
      </section>

      <section className="landing-wrap landing-final-cta landing-reveal">
        <div><p>Explore a structured programme and take the next step in your learning.</p></div>
        <div className="landing-final-actions"><Link className="landing-button landing-button-primary" href="/programmes">Explore programmes <ArrowRight size={16}/></Link><Link className="landing-button landing-button-outline" href="/get-started">Choose your path <ArrowUpRight size={16}/></Link></div>
      </section>
    </main>
  );
}
