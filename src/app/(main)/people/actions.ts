"use server";

// Phase 10: choose, add and remove the people an account manages. Every write
// runs as the signed-in user, so RLS limits it to their own profiles, and the
// database itself refuses an 11th person and the removal of "me".

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { UUID } from "@/lib/products/product-alerts";
import { PROFILE_COLUMNS } from "@/lib/profile/load";
import { LIMIT_MESSAGE, PEOPLE_LIMIT, removalConfirmed } from "@/lib/profile/people";
import { readSelectedPersonId, writeSelectedPersonId } from "@/lib/profile/selected-person";
import type { ProfileRow } from "@/lib/profile/types";
import { validateProfileName } from "@/lib/profile/validation";
import { createClient } from "@/lib/supabase/server";

export type PeopleActionState = { error: string | null };

const TRY_AGAIN = "Something went wrong. Check your connection and try again.";

async function signedInClient(next: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect(`/login?next=${encodeURIComponent(next)}`);
  return supabase;
}

/** The switcher: work for this person from now on (on this device). */
export async function selectPerson(profileId: string): Promise<PeopleActionState> {
  if (!UUID.test(profileId)) return { error: TRY_AGAIN };
  const supabase = await signedInClient("/");
  // Only someone the user manages (RLS): never trust the id on its own.
  const { data, error } = await supabase.from("profiles").select("id").eq("id", profileId).maybeSingle();
  if (error) return { error: TRY_AGAIN };
  if (!data) return { error: "That person isn't on your account any more. Reload the page." };
  await writeSelectedPersonId(profileId);
  revalidatePath("/", "layout");
  return { error: null };
}

/**
 * "Add a person": creates their profile (the owner has already accepted the
 * disclaimer), selects them, and continues with the usual setup from the
 * allergies step.
 */
export async function addPerson(_prev: PeopleActionState, formData: FormData): Promise<PeopleActionState> {
  const name = formData.get("name");
  if (typeof name !== "string") return { error: TRY_AGAIN };
  const invalid = validateProfileName(name);
  if (invalid) return { error: invalid };

  const supabase = await signedInClient("/people/new");
  const { count } = await supabase.from("profiles").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= PEOPLE_LIMIT) return { error: LIMIT_MESSAGE };

  const { data, error } = await supabase
    .from("profiles")
    .insert({ name: name.trim(), disclaimer_accepted_at: new Date().toISOString(), onboarding_step: 2 })
    .select(PROFILE_COLUMNS)
    .single<ProfileRow>();
  if (error || !data) {
    if (error?.message.includes("at most")) return { error: LIMIT_MESSAGE };
    console.error("Could not add a person", error);
    return { error: TRY_AGAIN };
  }
  await writeSelectedPersonId(data.id);
  revalidatePath("/", "layout");
  redirect("/onboarding");
}

export type RemoveResult = { ok: true } | { ok: false; error: string };

/**
 * Removes a person the user manages, after they typed the person's name. The
 * database deletes everything that belongs to them (allergies, contacts,
 * medications and their reminders, scans, diary, watched products, alerts).
 * The caller then removes their offline card (Dexie) on this device.
 */
export async function removePerson(profileId: string, typedName: string): Promise<RemoveResult> {
  if (!UUID.test(profileId)) return { ok: false, error: TRY_AGAIN };
  const supabase = await signedInClient("/profile");
  const { data: person, error: readError } = await supabase
    .from("profiles")
    .select("id, name, is_self")
    .eq("id", profileId)
    .maybeSingle<{ id: string; name: string; is_self: boolean }>();
  if (readError) return { ok: false, error: TRY_AGAIN };
  if (!person) return { ok: false, error: "That person isn't on your account any more. Reload the page." };
  if (person.is_self) return { ok: false, error: "You can't remove your own profile." };
  if (!removalConfirmed(person.name, typedName)) {
    return { ok: false, error: `Type ${person.name.trim()} to confirm.` };
  }

  const { data: deleted, error } = await supabase.from("profiles").delete().eq("id", profileId).select("id");
  if (error || !deleted || deleted.length === 0) {
    console.error("Could not remove a person", error);
    return { ok: false, error: TRY_AGAIN };
  }
  if ((await readSelectedPersonId()) === profileId) await writeSelectedPersonId(null);
  revalidatePath("/", "layout");
  return { ok: true };
}
