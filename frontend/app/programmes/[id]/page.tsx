import type { Metadata } from "next";
import ProgrammeDetailPage from "../../../components/ProgrammeDetailPage";

type PageProps = { params: { id: string } };

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "https://learnora-backend.vercel.app").replace(/\/$/, "");

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  try {
    const response = await fetch(API_BASE + "/api/public/programmes/" + encodeURIComponent(params.id), { cache: "no-store" });
    if (response.ok) {
      const body = await response.json();
      const programme = body.programme || {};
      return {
        title: programme.title || "Programme details",
        description: programme.short_description || programme.description || "Explore this Learnora learning Programme.",
      };
    }
  } catch {
    // Metadata must still render if the public API is temporarily unavailable.
  }
  return { title: "Programme details", description: "Explore a published Learnora Programme." };
}

export default function Page({ params }: PageProps) {
  return <ProgrammeDetailPage programmeId={params.id} />;
}
