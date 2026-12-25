import { redirect } from "next/navigation";

// A job's candidates live on the jobs board, with the job selected.
export default async function JobCandidatesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/employer?job=${encodeURIComponent(id)}`);
}
