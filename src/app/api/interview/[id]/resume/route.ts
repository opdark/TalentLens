import { sessionRoute, num } from "@/lib/interview/http";
import { resume } from "@/lib/interview/engine";

// No heartbeat before resume: it needs the last heartbeat to bound the credited gap.
export const POST = sessionRoute((l, b) => resume(l, num(b.offlineMs)), { heartbeat: false });
