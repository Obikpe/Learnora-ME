import LearnerCoursePage from "@/components/LearnerCoursePage";

type PageProps = { params: { courseId: string; lessonId: string } };

export default function Page({ params }: PageProps) {
  return <LearnerCoursePage courseId={params.courseId} lessonId={params.lessonId} />;
}
