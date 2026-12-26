import { json, preflight } from "@/lib/oauth/http";
import { authorizationServerMetadata } from "@/lib/oauth/server";

export const GET = () => json(authorizationServerMetadata(), 200, { "Cache-Control": "public, max-age=3600" });
export const OPTIONS = preflight;
