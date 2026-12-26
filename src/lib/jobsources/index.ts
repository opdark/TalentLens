import "server-only";
import type { JobSource } from "./types";
import { arbeitnow } from "./sources/arbeitnow";
import { remotive } from "./sources/remotive";
import { himalayas } from "./sources/himalayas";

export type { JobSource, Listing } from "./types";

/** Every public job feed TalentLens can read. Admins switch each one on or off. */
export const SOURCES: JobSource[] = [remotive, himalayas, arbeitnow];

export const sourceById = (id: string) => SOURCES.find((s) => s.id === id) ?? null;

/** The system organisation that owns web and pasted jobs (created by migration 20261226001100). */
export const WEB_ORG_ID = "0000000a-0000-4000-8000-000000000001";
