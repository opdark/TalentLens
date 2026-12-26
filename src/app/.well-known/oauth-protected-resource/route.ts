import { json, preflight } from "@/lib/oauth/http";
import { protectedResourceMetadata } from "@/lib/oauth/server";

export const GET = () => json(protectedResourceMetadata(), 200, { "Cache-Control": "public, max-age=3600" });
export const OPTIONS = preflight;
