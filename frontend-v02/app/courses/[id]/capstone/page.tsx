import CapstoneWorkspace from "../../../../../components/course/CapstoneWorkspace";

type Props = { params: Promise<{ id: string }> };

export default async function CourseCapstonePage({ params }: Props) {
  const { id } = await params;
  return <CapstoneWorkspace courseId={id} />;
}
