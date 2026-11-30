# Phase 10: Family and caregiver profiles (plan, 2026-11-30)

**Status: plan only, waiting for the user's approval. Nothing is built yet.**
Branch `phase-10`, from the fork's `main` (`9457070`). Phase 5 is still on `phase-5`, waiting for the phone test.

From `docs/PLAN.md`: "The data model already supports multiple profiles per owner. Add a profile switcher, and
make `/emergency` offline data cover every profile the user manages."

## What's already there (checked 2026-11-30)

- **Database:** nothing limits an owner to one profile.
  - `profiles.owner_id` has an index, not a unique rule.
  - Row Level Security (RLS) is by owner on `profiles` and on every child table (through `profile_id`).
  - No live account has more than one profile yet.
- **Offline card:** Dexie `emergencyCards` is already keyed by `profileId`, but `syncEmergencyCard()` only writes the
  first profile.
- **App code:** `loadOwnProfile()` picks "the first profile" (oldest). It is used by Home, Scan, Scan history,
  Diary, Profile, Onboarding, the scan Server Action and the Google sign-in callback.
- **Scan history, Home and the diary** rely on RLS alone (everything the owner can see), so with two people they
  would mix everyone's scans and reactions. Each query must also filter by the selected person.
- **Reminders and alerts (Phases 7 and 8)** already know each row's `profile_id`, but the messages say "Your
  EpiPen…", which is wrong for a child's medicine.

## Plan

1. **The selected person.**
   - A cookie (`ag_profile`) holds the id of the person the app is working for. It is not a secret: the profile is
     loaded through RLS, so an id the user doesn't own loads nothing, and the app falls back to their own profile.
   - `loadOwnProfile()` becomes `loadActiveProfile()` (same bundle), used by every caller above.
   - "Your own profile" stays the oldest one, as today, so no new column is needed.
2. **Switcher.**
   - The app bar shows the selected person's name ("For Aarav ▾"), beside the red Emergency pill, which stays as
     it is.
   - Tapping it opens a list of everyone you manage, plus **Add a person**. Switching is one tap and reloads the
     page's data.
   - Scan, label and result screens say who they're checking for. A result says "Unsafe for Aarav", so a switch in
     another tab can never leave you unsure whose allergies were used.
3. **Add a person.**
   - The onboarding wizard is reused for the new profile: name, allergies, emergency contact, medications.
   - The disclaimer step is skipped, because the owner has already accepted it. The new profile records the time
     it was created.
   - Up to **10 people** per account: a database rule in one migration, which you run in the SQL Editor.
4. **Manage people** (on `/profile`).
   - "People you manage" shows each person's name and allergies, with Edit (switch to them, then the usual profile
     page) and **Remove**.
   - Remove asks for confirmation and deletes that person's allergies, contacts, medications, scans and diary
     entries.
   - Your own profile can't be removed here; account deletion stays as it is.
5. **Everything per person.**
   - Home, Scan, Scan history, a scan's result, the diary and the Phase 8 "watching" list show and save only the
     selected person's data (explicit `profile_id` filters).
   - Saving a scan or reaction uses the selected person.
6. **Offline `/emergency`.**
   - The sync writes one card per person in one transaction and removes cards of people who were removed.
   - `/emergency` (still static, reading only Dexie) shows every card, with the selected person first and a short
     "jump to" row of names at the top. Each card has its own **Call** button (`tel:` link). It is still one tap from
     anywhere.
   - With one person it looks exactly as it does today.
7. **Reminders and alerts name the person** when it isn't you: "Aarav's EpiPen expires tomorrow", "A product Aarav
   scanned changed".
   - This needs the profile name added to the SQL functions `due_medication_reminders`, `due_product_checks` and
     `product_alerts_to_retry` (same migration as step 3) and the Edge Functions redeployed.
8. **Checks before merging.**
   - Unit tests: choosing the selected person, the cookie fallback, the card sync for several people, the
     `/emergency` view with several cards, and per-person filters.
   - Lint, type checks and build.
   - The two-user RLS script, extended: user A can't read, switch to or remove user B's family profile.
   - The **offline `/emergency` test** (network fully cut) at 390 and 1440 px with two people.
   - Then a preview for your phone test.

About 25–30 files change, mostly small: every `loadOwnProfile()` caller plus the new switcher and people screens.

**When Phase 5 is merged**, its label check (`scan/label/actions.ts`, only on `phase-5`) must also use the selected
person. Whichever branch reaches `main` second takes that change.

## Questions before building (my recommendation first)

1. **Which allergies does a scan check?** The selected person's (recommended; simple and clear). Alternative:
   everyone at once ("Safe for you, Unsafe for Aarav"), which is a bigger change better left for later.
2. **Limit:** 10 people per account?
3. **`/emergency` order:** the selected person first, then everyone else (recommended), or always you first?
4. **Removing a person deletes their scan history and diary.** OK, or keep a "removed" state instead?
5. **Step 7 (naming the person in reminders and alerts)** in this phase (recommended), or a follow-up?
