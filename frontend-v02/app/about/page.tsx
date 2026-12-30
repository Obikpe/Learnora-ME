import { publicPageMetadata } from "../../lib/seo";

export const metadata = publicPageMetadata("About Learnora ME", "Learn about Learnora ME and its approach to practical learning, projects, feedback and skills evidence.", "/about");

import Image from "next/image";
import PublicNav from "../../components/public/PublicNav";
import PublicFooter from "../../components/public/PublicFooter";
import { IMAGES } from "../../lib/constants";
import { ArrowRight, BookOpenCheck, CheckCircle2, Compass, HeartHandshake, Layers3, ShieldCheck } from "lucide-react";

export default function Page() {
  return <>
    <PublicNav />
    <main id="main-content" className="public-static-page pt-20">
      <section className="landing-wrap landing-hero border-b border-white/[.1]" aria-label="About Learnora ME">
        <div className="landing-hero-copy">
          <p className="landing-kicker"><span/> LEARNORA ME</p>
          <h1>Learning should lead to <span className="landing-accent">work you can show.</span></h1>
          <p className="landing-hero-description">Learnora ME is being built around a simple belief: learning becomes more useful when people can practise what they learn, build something with it, show what they have demonstrated and keep growing from there.</p>
          <div className="landing-actions">
            <a href="/how-it-works" className="landing-button landing-button-outline">See how the journey works <ArrowRight size={16}/></a>
          </div>
          <div className="landing-hero-points">
            <span><BookOpenCheck size={17}/> Learn clearly</span>
            <span><Compass size={17}/> Practise deeply</span>
            <span><CheckCircle2 size={17}/> Show your work</span>
          </div>
        </div>
        <div className="landing-hero-visual">
          <div className="landing-hero-image">
            <Image src={IMAGES.aboutHero} alt="People learning and connecting around a shared table" fill sizes="(max-width: 768px) 100vw, 45vw" priority className="object-cover"/>
            <div className="landing-image-caption">
              <span>LEARN · PRACTISE · GROW</span>
              <strong>A connected path from learning to demonstrated skills.</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-12 px-5 py-20 sm:py-24 lg:grid-cols-[.75fr_1.25fr] lg:px-8">
        <div></div>
        <div className="space-y-5 text-base leading-8 text-slate-400">
          <p>Learning today can happen almost anywhere, but the journey is often fragmented. A lesson lives on one platform, practice files somewhere else, feedback in a message, a project on a drive, and a certificate in an inbox. The learner is left to connect the story alone.</p>
          <p>At the same time, a completed course and a demonstrated skill are not identical. Employers, clients, instructors and teams need context to understand what someone can do; learners need feedback that helps them recognise what they have learned and what they should practise next.</p>
          <p>Learnora ME&apos;s purpose is to make that journey more connected. The platform is designed to bring learning, deliberate practice, practical work, assessment, feedback, skills evidence and a portfolio closer together.</p>
        </div>
      </section>

      <section className="border-y border-white/[.06] bg-[#0b0f14] py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          
          
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {icon:Compass,title:"Learn with purpose",body:"Understand concepts through structured lessons, examples and clear objectives."},
              {icon:Layers3,title:"Practise and build",body:"Apply knowledge in exercises, projects, assignments and practical scenarios."},
              {icon:ShieldCheck,title:"Show what is demonstrated",body:"Keep evidence and feedback, while making the level of review visible and honest."},
              {icon:HeartHandshake,title:"Grow with people",body:"Connect learners with instructors, peers and organisations that support development."},
            ].map(({icon:Icon,title,body},i)=><article key={title} className="rounded-2xl border border-white/[.08] bg-[#10161d] p-6">
              <Icon size={24} className="mt-5 gold"/><h3 className="mt-5 text-lg font-semibold">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-400">{body}</p>
            </article>)}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-20 sm:py-24 lg:grid-cols-2 lg:items-center lg:px-8">
        <div className="relative min-h-[380px] overflow-hidden rounded-[2rem] border border-white/10"><div className="absolute inset-0 bg-cover bg-center opacity-60" style={{backgroundImage:"url("+IMAGES.aboutVision+")"}}/></div>
        <div><p className="mt-6 leading-8 text-slate-400">We want Learnora ME to become a place where learning is not isolated from doing. A learner could build a body of work over time; an instructor could guide and assess practical progress; an organisation could understand its learning programmes and capability gaps; and evidence could help people explain their strengths with more confidence and context.</p><p className="mt-4 leading-8 text-slate-400"></p><a href="/how-it-works" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold gold">Explore how it works <ArrowRight size={16}/></a></div>
      </section>

      <section className="px-5 pb-24 lg:px-8"><div className="mx-auto max-w-7xl rounded-[2rem] border border-[#d7ad35]/20 bg-[#10151b] p-8 sm:p-12"><p className="mt-5 max-w-3xl leading-7 text-slate-400">Learnora ME is being built for learners, instructors and organisations who want education to connect more meaningfully with real capability. The platform will continue to evolve, but the principle should remain: be practical, be honest about evidence, and help people take the next useful step.</p><a href="/get-started" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#d7ad35] px-5 py-3.5 font-bold text-black">Find your path <ArrowRight size={16}/></a></div></section>
    </main>
    <PublicFooter />
  </>;
}