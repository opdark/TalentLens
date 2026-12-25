import { sessionRoute, num } from "@/lib/interview/http";
import { nextPhase } from "@/lib/interview/engine";

export const POST = sessionRoute((l, b) => nextPhase(l, num(b.from, -1)));
