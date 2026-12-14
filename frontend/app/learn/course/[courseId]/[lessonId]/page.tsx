import LearnerCoursePage from "@/components/LearnerCoursePage";

export default async function Page({ params }: { params: Promise<{ courseId: string; lessonId: string }> }) {
  const { courseId, lessonId } = await params;
  return <LearnerCoursePage courseId={courseId} lessonId={lessonId} />;
}
