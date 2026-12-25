"use client";
import { createBrowserClient } from "@supabase/ssr";

/** Browser client for auth flows only (sign in/out, session). Tables are not readable from the browser. */
export function supabaseBrowser() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}
