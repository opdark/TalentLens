import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { env } from "@/lib/env";
import type { Database } from "@/lib/database.types";

/** Cookie-bound client: use ONLY for auth (who is signed in). Tables are locked by RLS. */
export async function supabaseAuth() {
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy refreshes cookies instead.
        }
      },
    },
  });
}

let admin: ReturnType<typeof createClient<Database>> | null = null;

/**
 * Service-role client for all table access. Call it only after checking the user's
 * permissions in server code (see src/lib/auth.ts). Never import into client components.
 */
export function db() {
  if (!admin) {
    admin = createClient<Database>(env.supabaseUrl, env.supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}
