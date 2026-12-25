import { sessionRoute } from "@/lib/interview/http";
import { endInterview } from "@/lib/interview/engine";

export const POST = sessionRoute((l) => endInterview(l));
