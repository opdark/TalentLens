import { sessionRoute } from "@/lib/interview/http";
import { setLanguage } from "@/lib/interview/engine";

export const maxDuration = 60;

/** Picks or switches the interview language; translates what's prepared and on screen. */
export const POST = sessionRoute((l, b) => setLanguage(l, typeof b.language === "string" ? b.language : ""), { heartbeat: false });
