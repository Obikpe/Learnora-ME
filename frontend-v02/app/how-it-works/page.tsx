import { publicPageMetadata } from "../../lib/seo";

export const metadata = publicPageMetadata("How Learnora ME works", "See how Learnora ME connects structured courses, practice, assessment, guidance and evidence of skills.", "/how-it-works");

import Image from "next/image";
import PublicNav from "../../components/public/PublicNav";
import PublicFooter from "../../components/public/PublicFooter";
import Journey from "../../components/public/Journey";
import { IMAGES } from "../../lib/constants";
import { ArrowRight, BookOpenCheck, BriefcaseBusiness, CheckCircle2, ClipboardCheck, Compass, Users } from "lucide-react";

const capabilities=[
  {icon:BookOpenCheck,title:"Learning",body:"Courses and lessons provide structure, concepts and clear objectives."},
  {icon:ClipboardCheck,title:"Assessment",body:"Exercises and practical work create opportunities to demonstrate understanding."},
  {icon:Users,title:"Guidance",body:"Instructors, peers and AI support can help people reflect and improve."},
  {icon:BriefcaseBusiness,title:"Evidence",body:"Projects, feedback and assessment records give skills context."}
];

export default function Page() {
  return <>
    <PublicNav/>
    <main id="main-content" className="public-static-page pt-20">
      <section className="landing-wrap landing-hero border-b border-white/[.1]" aria-label="How Learnora ME works">
        <div className="landing-hero-copy">
          <p className="landing-kicker"><span/> LEARNORA ME</p>
          <h1>Turn learning into <span className="landing-accent">work you can show.</span></h1>
          <p className="landing-hero-description">Learnora ME connects learning material with practice, projects, assessment and feedback—helping people decide what they can do now and what to work on next.</p>
          <div className="landing-actions">
            <a href="/programmes" className="landing-button landing-button-outline">Find programmes <ArrowRight size={16}/></a>
          </div>
          <div className="landing-hero-points">
            <span><BookOpenCheck size={17}/> Learn clearly</span>
            <span><Compass size={17}/> Practise deeply</span>
            <span><CheckCircle2 size={17}/> Show your work</span>
          </div>
        </div>
        <div className="landing-hero-visual">
          <div className="landing-hero-image">
            <Image src={IMAGES.practice} alt="A learner working through practical digital learning materials" fill sizes="(max-width: 768px) 100vw, 45vw" priority className="object-cover"/>
            <div className="landing-image-caption">
              <span>LEARN · PRACTISE · GROW</span>
              <strong>A connected journey from learning to practical evidence.</strong>
            </div>
          </div>
        </div>
      </section>
      <Journey/>
      <section className="border-y border-white/[.1] bg-[#0c1015] py-16 sm:py-20">
        <div className="mx-auto max-w-[82rem] px-5 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-[.8fr_1.2fr] lg:items-end"><div></div><p className="max-w-xl text-sm leading-7 text-slate-400 lg:justify-self-end">The experience can include courses, assessment, human guidance and evidence. The tools available to you depend on your account type and learning programme.</p></div>
          <div className="mt-10 grid gap-0 border-y border-white/[.12] sm:grid-cols-2 xl:grid-cols-4">{capabilities.map(({icon:Icon,title,body})=><article key={title} className="border-b border-white/[.1] py-6 sm:px-5 xl:border-b-0 xl:odd:border-r xl:first:pl-0 xl:last:pr-0"><Icon className="mt-5 gold" size={21} strokeWidth={1.7}/><h3 className="mt-4 font-display text-2xl">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-400">{body}</p></article>)}</div>
        </div>
      </section>
      <section className="mx-auto max-w-[82rem] px-5 py-16 sm:py-20 lg:px-8">
        <div className="grid gap-8 border border-white/[.12] bg-[#11171e] p-7 sm:p-10 lg:grid-cols-[.8fr_1.2fr] lg:items-start">
          <div></div>
          <div><p className="text-sm leading-7 text-slate-300">Learnora ME should not turn an unfinished feature into a promise, course completion into a verified skill, or an AI suggestion into a human review. Dashboards and reports should use live records and clearly distinguish what is self-reported, automatically assessed or instructor-reviewed.</p><a href="/about" className="mt-7 inline-flex min-h-11 items-center gap-2 text-sm font-semibold gold hover:underline">Read our principles <ArrowRight size={16}/></a></div>
        </div>
      </section>
    </main>
    <PublicFooter/>
  </>;
}
