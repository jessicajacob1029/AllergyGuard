// Family and caregiver profiles (Phase 10): everyone an account manages, and
// which of them the app is working for right now ("the selected person").
// Works with the server or browser client; RLS limits every read to profiles
// the signed-in user owns.

import type { SupabaseClient } from "@supabase/supabase-js";
import { loadProfileBundle } from "./load";
import type { ProfileBundle } from "./types";

/** Most people one account can manage (also enforced by the database). */
export const PEOPLE_LIMIT = 10;
export const LIMIT_MESSAGE = `You can manage up to ${PEOPLE_LIMIT} people.`;

export type Person = {
  id: string;
  name: string;
  /** The account holder ("me"). Exactly one per account, set by the database. */
  is_self: boolean;
  onboarding_completed_at: string | null;
};

/** Everyone the user manages: themselves first, then in the order they were added. */
export async function loadPeople(supabase: SupabaseClient): Promise<Person[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, name, is_self, onboarding_completed_at")
    .order("is_self", { ascending: false })
    .order("created_at", { ascending: true })
    .returns<Person[]>();
  if (error) throw error;
  return data ?? [];
}

/**
 * The selected person: the one the cookie names if the user manages them,
 * otherwise the user themselves (the cookie is only a preference, never trusted
 * for access: the list already came through RLS). Null when there is no profile
 * yet (before onboarding).
 */
export function pickActive(people: readonly Person[], selectedId: string | null | undefined): Person | null {
  return people.find((p) => p.id === selectedId) ?? people.find((p) => p.is_self) ?? people[0] ?? null;
}

export type ActiveProfile = {
  bundle: ProfileBundle | null;
  people: Person[];
};

/** The selected person's full profile, plus everyone the user manages (for the switcher). */
export async function loadActiveProfile(
  supabase: SupabaseClient,
  selectedId: string | null | undefined,
): Promise<ActiveProfile> {
  const people = await loadPeople(supabase);
  const active = pickActive(people, selectedId);
  return { bundle: active ? await loadProfileBundle(supabase, active.id) : null, people };
}

/** "Aarav's", "James's"; "Your" for the user themselves. */
export function possessive(person: Pick<Person, "name" | "is_self">): string {
  return person.is_self ? "Your" : `${person.name.trim()}'s`;
}

/** Removing a person needs their name typed (any case, spaces around ignored). */
export function removalConfirmed(personName: string, typed: string): boolean {
  return typed.trim().toLocaleLowerCase() === personName.trim().toLocaleLowerCase();
}
