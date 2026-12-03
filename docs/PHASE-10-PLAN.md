# Phase 10: Family and caregiver profiles (plan, 2026-11-30)

**Status (2026-11-30): approved and built on `phase-10` (local commits, not pushed). Waiting for the user to run the
migration, then the live two-account RLS test, the push and a preview.**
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

## Decided 2026-11-30 (user's approval)

- A scan checks the **selected person only**. The Scan screen says "For <name>" before scanning; results say
  "Checked for <name>" when the account has more than one person.
- **10 people** per account (database rule, plus a friendly message in the app).
- `/emergency`: the selected person first. With more than one person, a row of name buttons at the top jumps to each
  card (plain in-page links, offline). With one person it looks exactly as before.
- **Removing a person:** the user must type their name. It deletes their profile and, through the existing
  `on delete cascade`, their allergies, contacts, medications, **medication reminders**, scans, diary, watched
  products and alerts. Their offline (Dexie) card is deleted on that device straight away, and the full card sync
  tidies the rest. **"Me" can't be removed** (the database refuses, and the app has no button for it).
- Reminders and alerts **name the person** ("Aarav's EpiPen expires tomorrow", "now Unsafe for Aarav") in this
  phase.
- **How the app knows which profile is "me":** a stored flag, `profiles.is_self`, set only by the database. A
  trigger makes an account's first profile "me" and every later one not, whatever the app sends, and an update can
  never change it. A unique index allows one "me" per account. The migration marks each existing account's oldest
  profile as "me" (each has exactly one today).
- Phase 5 stays on `phase-5`. After Phase 10 is merged, `phase-5` is rebased onto `main` and its label check uses
  the selected person.

## How it works

- **Selected person:** cookie `ag_person` (httpOnly, per device, a preference only). Pages load the person through
  RLS, and an id the user doesn't manage falls back to "me" (`pickActive()`). Sign-out forgets it.
- **Code:**
  - `src/lib/profile/people.ts`: `loadPeople`, `pickActive`, `loadActiveProfile`, limit.
  - `src/lib/profile/selected-person.ts`: the cookie.
  - `src/app/(main)/people/actions.ts`: `selectPerson`, `addPerson`, `removePerson`.
  - `/people/new`: the start of a new person's profile.
  - `PersonSwitcher` in the top bar (only with two or more people, beside the unchanged red Emergency button).
  - "People you manage" on `/profile`.
- **Adding a person:** name → profile created with the owner's disclaimer time and `onboarding_step 2` → selected
  → the usual wizard from the allergies step, with "You're setting up <name>'s profile". A family member gets an
  offline card once their setup is finished.
- **Offline cards (Dexie version 2):** one card per person, with `isSelf` and `position`. A `settings` store
  remembers the selected person for `/emergency`. Sign-out clears both.
- **Migration** `supabase/migrations/20261130000000_family_profiles.sql` (run by the user in the SQL Editor):
  - the `is_self` flag, its trigger and unique index
  - the 10-person limit (in the same trigger, with a per-account lock)
  - the delete policy `owner_id = auth.uid() and not is_self`
  - `person_name` added to `due_medication_reminders`, `due_product_checks` and `product_alerts_to_retry`
  - The deployed Edge Functions keep working with it; redeploy them after merging so the messages use the names.

## Checks (2026-11-30)

- **Migration, on a local PostgreSQL 14 copy** with every project migration replayed (the live rolled-back test was
  declined):
  - the oldest profile per account becomes "me"
  - the app can't set or clear "me"
  - "me" can't be deleted; a family member can
  - another account's profile can't be deleted, or added to
  - the 11th person is refused
  - a new account's first profile is "me"
  - the three functions run and return `person_name`
- **Two-account checks on the local copy** (as `authenticated` with each user's id): B can't see, rename, remove or
  add data to A's family member. Removing A's family member also removes their medications, reminders, scans and
  diary.
- **`scripts/rls-two-user.mjs`** has a new Phase 10 section (23 checks). It needs the migration live and
  `SUPABASE_SERVICE_ROLE_KEY` in `.env.rls.local` (not on this machine now), so it hasn't run yet.
- **Unit tests:** 852 tests pass (app and Edge Functions). Lint, `tsc` and the functions type check pass. The production
  build passes.
- **Offline `/emergency`:** production build, service worker, network fully cut, at 390 and 1440 px.
  - One person: no name row.
  - Two people: selected first, name row (44 px buttons), a Call button (`tel:`) on each card, jumping works, no
    sideways scroll, no errors.
  - 18/18 checks pass.
- **Not checked in a browser yet:** the signed-in screens (switcher, Add a person, People you manage, "For" on
  Scan). They read `is_self`, so they need the migration live first.
