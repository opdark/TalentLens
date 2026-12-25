import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { loadSession } from "@/lib/interview/context";
import { sync, viewOf } from "@/lib/interview/engine";
import { Room } from "@/components/interview/Room";

export const metadata: Metadata = { title: "Interview" };

export default async function InterviewRoomPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mode?: string }> }) {
  const { id } = await params;
  const { mode } = await searchParams;
  const profile = await requireRole("candidate", `/interview/${id}`);
  const l = await loadSession(id);
  if (!l || l.session.candidate_id !== profile.id) notFound();
  if (l.session.status === "completed" || l.session.status === "abandoned") redirect(`/interview/${id}/feedback`);
  if (l.session.kind === "live" && !l.session.proctoring_verified_at) redirect(`/interview/${id}/check`);
  await sync(l, { heartbeat: false });
  if ((l.session.status as string) === "completed") redirect(`/interview/${id}/feedback`);
  const view = await viewOf(l);
  return <Room initial={view} textMode={mode === "text"} />;
}
