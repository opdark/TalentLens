import { sessionRoute, num } from "@/lib/interview/http";
import { mcqAnswer } from "@/lib/interview/engine";

export const POST = sessionRoute((l, b) => mcqAnswer(l, { position: num(b.position, -1), index: num(b.index, -1), choice: typeof b.choice === "number" ? b.choice : null }));
