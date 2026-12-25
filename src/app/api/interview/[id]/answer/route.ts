import { sessionRoute, num } from "@/lib/interview/http";
import { answer } from "@/lib/interview/engine";

export const POST = sessionRoute((l, b) => answer(l, { position: num(b.position, -1), text: typeof b.text === "string" ? b.text : "", skip: b.skip === true }));
