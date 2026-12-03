// The selected person (Phase 10), remembered per device in a cookie. Server
// code only (next/headers). The cookie is a preference, not a key: every read
// still goes through RLS, so an id the user doesn't manage just falls back to
// the user themselves (pickActive()).

import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { UUID } from "@/lib/products/product-alerts";
import { loadActiveProfile, type ActiveProfile } from "./people";

export const SELECTED_PERSON_COOKIE = "ag_person";

/** The cookie's profile id, or null if missing or not a UUID. */
export async function readSelectedPersonId(): Promise<string | null> {
  const value = (await cookies()).get(SELECTED_PERSON_COOKIE)?.value;
  return value && UUID.test(value) ? value : null;
}

/** The selected person's profile and everyone the user manages. */
export async function loadSelectedProfile(supabase: SupabaseClient): Promise<ActiveProfile> {
  return loadActiveProfile(supabase, await readSelectedPersonId());
}

/** Server Actions only. Null forgets the choice (back to "me"). */
export async function writeSelectedPersonId(id: string | null): Promise<void> {
  const jar = await cookies();
  if (id === null) {
    jar.delete(SELECTED_PERSON_COOKIE);
    return;
  }
  jar.set(SELECTED_PERSON_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
  });
}
