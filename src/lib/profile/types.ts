// Row shapes for the Phase 1 tables (see supabase/migrations).

import type { SavedAllergen } from "./allergen-selection";

export type ProfileRow = {
  id: string;
  name: string;
  /** The account holder's own profile ("me"). Set by the database, never by the app (Phase 10). */
  is_self: boolean;
  disclaimer_accepted_at: string | null;
  onboarding_step: number;
  onboarding_completed_at: string | null;
};

export type ContactRow = {
  id: string;
  name: string;
  phone: string;
  relationship: string | null;
  is_primary: boolean;
};

export type MedicationRow = {
  id: string;
  name: string;
  dose: string | null;
  expiry_date: string | null; // YYYY-MM-DD
};

/** Everything the app needs about one person's profile. */
export type ProfileBundle = {
  profile: ProfileRow;
  allergens: SavedAllergen[];
  primaryContact: ContactRow | null;
  medications: MedicationRow[];
};
