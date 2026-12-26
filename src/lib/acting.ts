import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Profile } from "@/lib/auth";

/**
 * Runs server code as a given user without a browser session (MCP calls authenticated by key or
 * OAuth token). getProfile() returns this profile inside `actingAs`, so every existing action keeps
 * its own checks (role, organisation, approval, limits) and audit trail.
 */
const store = new AsyncLocalStorage<Profile>();
export const actingAs = <T>(p: Profile, fn: () => Promise<T>): Promise<T> => store.run(p, fn);
export const actingProfile = (): Profile | null => store.getStore() ?? null;
