// Keeps the Dexie emergency card in step with Supabase, and reads it back for
// /emergency. Every write path (profile saves and the app-load sync) goes
// through syncEmergencyCard(), so the card is always a full fresh snapshot.

import type { SupabaseClient } from "@supabase/supabase-js";
import { orderCards } from "./card-format";
import { loadContacts, loadProfileBundle } from "@/lib/profile/load";
import { loadPeople } from "@/lib/profile/people";
import type { ContactRow, ProfileBundle } from "@/lib/profile/types";
import { offlineDb, type EmergencyCard } from "./db";

/** Pure: the card for one profile, from rows already loaded from Supabase. */
export function buildEmergencyCard(
  ownerId: string,
  bundle: ProfileBundle,
  contacts: readonly ContactRow[],
  syncedAt: Date,
  position = 0,
): EmergencyCard {
  return {
    profileId: bundle.profile.id,
    isSelf: bundle.profile.is_self,
    position,
    ownerId,
    name: bundle.profile.name,
    allergens: [...bundle.allergens],
    // loadContacts() already orders primary first; sort again so the card
    // never depends on query order.
    contacts: [...contacts].sort((a, b) => Number(b.is_primary) - Number(a.is_primary)),
    medications: [...bundle.medications],
    syncedAt: syncedAt.toISOString(),
  };
}

/**
 * Re-reads everyone the signed-in user manages from Supabase and replaces
 * their cards (Phase 10: one card per person, in one transaction). Removes the
 * cards of people no longer on the account, and cards that belong to anyone
 * else (e.g. a previous user whose session expired without an explicit
 * sign-out). A family member whose setup isn't finished gets no card yet.
 *
 * `selectedProfileId`, when given, is remembered so /emergency can show that
 * person first offline; saves that don't know it leave the remembered one.
 *
 * Never throws: a failed mirror must not turn a successful save into an
 * error. It returns false instead, and the next app load retries.
 *
 * Does nothing (returns false) when there is no session, so an expired
 * session or an offline read never clears the existing card.
 */
export async function syncEmergencyCard(
  supabase: SupabaseClient,
  { selectedProfileId, now = () => new Date() }: { selectedProfileId?: string | null; now?: () => Date } = {},
): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getClaims();
    const ownerId = data?.claims?.sub;
    if (!ownerId) return false;

    const people = (await loadPeople(supabase)).filter((p) => p.is_self || p.onboarding_completed_at !== null);
    if (people.length === 0) return false;
    const syncedAt = now();
    const cards: EmergencyCard[] = [];
    for (const [position, person] of people.entries()) {
      const [bundle, contacts] = await Promise.all([
        loadProfileBundle(supabase, person.id),
        loadContacts(supabase, person.id),
      ]);
      // Removed between the two reads: leave them out, the next sync settles it.
      if (bundle) cards.push(buildEmergencyCard(ownerId, bundle, contacts, syncedAt, position));
    }
    if (cards.length === 0) return false;
    const keep = cards.map((c) => c.profileId);

    await offlineDb.transaction("rw", offlineDb.emergencyCards, offlineDb.settings, async () => {
      await offlineDb.emergencyCards.where("ownerId").notEqual(ownerId).delete();
      await offlineDb.emergencyCards.where("profileId").noneOf(keep).delete();
      await offlineDb.emergencyCards.bulkPut(cards);
      if (selectedProfileId) await offlineDb.settings.put({ key: "selectedProfileId", value: selectedProfileId });
    });
    await requestPersistentStorage();
    return true;
  } catch (error) {
    console.error("Emergency card sync failed", error);
    return false;
  }
}

/**
 * Asks the browser not to evict our storage under pressure. Only called after
 * a card has been written, so the permission is tied to data worth keeping.
 * Browsers may say no (Safari often does); that is not an error.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/**
 * All cards on this device, the selected person first (Phase 10). Reads Dexie
 * only, never the network.
 */
export async function readEmergencyCards(): Promise<EmergencyCard[]> {
  const [cards, selected] = await Promise.all([
    offlineDb.emergencyCards.toArray(),
    offlineDb.settings.get("selectedProfileId"),
  ]);
  return orderCards(cards, selected?.value ?? null);
}

/** A removed person's card (Phase 10), straight away on this device. */
export async function deleteEmergencyCard(profileId: string): Promise<void> {
  await offlineDb.emergencyCards.delete(profileId);
}

/** Explicit sign-out only (CLAUDE.md + Phase 2 decision): wipes every card. */
export async function clearEmergencyCards(): Promise<void> {
  await offlineDb.transaction("rw", offlineDb.emergencyCards, offlineDb.settings, async () => {
    await offlineDb.emergencyCards.clear();
    await offlineDb.settings.clear();
  });
}
