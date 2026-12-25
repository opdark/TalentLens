import { sessionRoute, num } from "@/lib/interview/http";
import { videoDone } from "@/lib/interview/engine";

export const POST = sessionRoute((l, b) => videoDone(l, num(b.position, -1)));
