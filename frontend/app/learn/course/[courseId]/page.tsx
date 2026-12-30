import LearnerCoursePage from "@/components/LearnerCoursePage";

type PageProps = { params: { courseId: string } };

export default function Page({ params }: PageProps) {
  return <LearnerCoursePage courseId={params.courseId} />;
}
