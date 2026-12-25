import { sessionRoute } from "@/lib/interview/http";
import { recordProctor } from "@/lib/interview/engine";

export const POST = sessionRoute(
  (l, b) => recordProctor(l, String(b.kind ?? ""), typeof b.detail === "object" && b.detail ? (b.detail as Record<string, unknown>) : {}),
  { view: false },
);
