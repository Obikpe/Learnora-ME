import type { Metadata } from "next";
import ProgrammeDetailClient from "./ProgrammeDetailClient";
import { getPublicProgramme, getSiteUrl } from "../../../lib/server/catalogue";

export const revalidate = 60;

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { item } = await getPublicProgramme<any>(id);
  if (!item) {
    return {
      title: "Programme unavailable",
      description: "This Learnora programme could not be found or is no longer published.",
      alternates: { canonical: "/programmes/" + encodeURIComponent(id) },
      robots: { index: false, follow: true },
    };
  }
  const title = String(item.title || "Learnora programme");
  const description = String(item.short_description || item.description || "Explore this Learnora learning programme.").slice(0, 300);
  const canonical = "/programmes/" + encodeURIComponent(id);
  const image = "/og?title=" + encodeURIComponent(title) + "&kind=" + encodeURIComponent("Learnora programme");
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { type: "article", url: canonical, title: title + " | Learnora ME", description, images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function ProgrammeOverviewPage({ params }: Props) {
  const { id } = await params;
  const { item, error } = await getPublicProgramme<any>(id);
  const siteUrl = getSiteUrl();
  const jsonLd = item ? {
    "@context": "https://schema.org",
    "@type": "EducationalOccupationalProgram",
    name: item.title,
    description: item.short_description || item.description || undefined,
    provider: { "@type": "Organization", name: "Learnora ME", url: siteUrl },
    url: siteUrl + "/programmes/" + encodeURIComponent(String(item.id)),
    educationalProgramMode: "online",
    timeToComplete: item.estimated_hours ? "PT" + Number(item.estimated_hours) + "H" : undefined,
  } : null;
  return <>
    {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
    <ProgrammeDetailClient initialProgramme={item} initialError={error} programmeId={id} />
  </>;
}
