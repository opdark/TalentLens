import { sessionRoute } from "@/lib/interview/http";
import { prepare } from "@/lib/interview/engine";

/** Writing every question before the start can take a while with a real model. */
export const maxDuration = 120;

/** Prepares the interview (questions, MCQs, scenarios) before it starts. Safe to call repeatedly. */
export const POST = sessionRoute((l) => prepare(l), { heartbeat: false });
