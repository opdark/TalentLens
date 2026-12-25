import { sessionRoute, num } from "@/lib/interview/http";
import { resume } from "@/lib/interview/engine";

export const POST = sessionRoute((l, b) => resume(l, num(b.offlineMs)));
