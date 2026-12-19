import type { Metadata } from "next";
import PublicNav from "../components/public/PublicNav";
import PublicFooter from "../components/public/PublicFooter";
import LandingPage from "../components/public/LandingPage";
import { getPublicCourses, getPublicTracks, getPublicProgrammes, getSiteUrl } from "../lib/server/catalogue";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Start, switch or advance your career",
  description: "Explore practical courses and structured learning journeys on Learnora ME. Build useful skills, practise and create projects you can put to work.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    title: "Start, switch or advance your career | Learnora ME",
    description: "Build practical skills through courses, guided learning and projects you can put to work.",
    images: [{ url: "/og?title=Start%2C%20switch%20or%20advance%20your%20career&kind=Learnora%20ME", width: 1200, height: 630, alt: "Learnora ME — Start, switch or advance your career" }],
  },
  twitter: { card: "summary_large_image", title: "Start, switch or advance your career | Learnora ME", description: "Build practical skills through courses, guided learning and projects you can put to work.", images: ["/og?title=Start%2C%20switch%20or%20advance%20your%20career&kind=Learnora%20ME"] },
};

export default async function Home() {
  const [courseResult, trackResult, programmeResult] = await Promise.all([getPublicCourses(), getPublicTracks(), getPublicProgrammes()]);
  const initialError = courseResult.error && trackResult.error
    ? "The course and track catalogues are temporarily unavailable."
    : courseResult.error || trackResult.error;
  const siteUrl = getSiteUrl();
  const organizationJsonLd = { "@context": "https://schema.org", "@type": "Organization", name: "Learnora ME", url: siteUrl };
  const faqJsonLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [
    { "@type": "Question", name: "What makes Learnora different from a course library?", acceptedAnswer: { "@type": "Answer", text: "A course is one part of the journey. Learnora connects lessons with practice, projects, feedback and a record of what you have demonstrated." } },
    { "@type": "Question", name: "Can I browse programmes before creating an account?", acceptedAnswer: { "@type": "Answer", text: "Yes. You can browse published programmes and open the individual courses within them before creating an account. You will need an account to enrol and save your progress." } },
    { "@type": "Question", name: "Do I need to pay to get started?", acceptedAnswer: { "@type": "Answer", text: "Many courses are free to start. If a course has a fee, you will see its price before you enrol." } },
    { "@type": "Question", name: "Does completing a course mean a skill is verified?", acceptedAnswer: { "@type": "Answer", text: "Not automatically. Course progress, assessment results and instructor-reviewed evidence are different things." } },
  ] };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c") }} />
      <PublicNav hideBrand={false} />
      <LandingPage initialCourses={courseResult.items} initialTracks={trackResult.items} initialProgrammes={programmeResult.items} initialError={initialError} />
      <PublicFooter />
    </>
  );
}
