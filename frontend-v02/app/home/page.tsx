import type { Metadata } from "next";
import HomeClient from "../dashboard/home/HomeClient";
import { getPublicProgrammes } from "../../lib/server/catalogue";

export const metadata: Metadata = {
  title: "Home | Learnora ME",
  description: "Discover structured learning programmes, explore new skills and find your next learning journey.",
  robots: { index: false, follow: false },
};

export const revalidate = 60;

export default async function LearnerHomePage() {
  const result = await getPublicProgrammes<any>();
  return <HomeClient initialProgrammes={result.items} initialError={result.error} />;
}
