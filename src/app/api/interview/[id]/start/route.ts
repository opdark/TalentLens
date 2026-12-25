import { sessionRoute } from "@/lib/interview/http";
import { start } from "@/lib/interview/engine";

export const POST = sessionRoute((l) => start(l));
