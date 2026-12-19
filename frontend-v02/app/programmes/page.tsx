import type { Metadata } from "next";
import ProgrammesClient from "./ProgrammesClient";
import { getPublicProgrammes } from "../../lib/server/catalogue";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Programmes | Learnora ME",
  description: "Discover structured learning programmes on Learnora ME. Explore the courses included in each programme, enrol in the full programme or choose an individual course.",
  alternates: { canonical: "/programmes" },
  openGraph: {
    type: "website",
    url: "/programmes",
    title: "Discover programmes | Learnora ME",
    description: "Explore structured learning programmes and the individual courses within them.",
    images: [{ url: "/og?title=Discover%20learning%20programmes&kind=Learnora%20programmes", width: 1200, height: 630, alt: "Discover programmes on Learnora ME" }],
  },
  twitter: { card: "summary_large_image", images: ["/og?title=Discover%20learning%20programmes&kind=Learnora%20programmes"] },
};

export default async function ProgrammesPage() {
  const result = await getPublicProgrammes<any>();
  return <ProgrammesClient initialProgrammes={result.items} initialError={result.error} />;
}
