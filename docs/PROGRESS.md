# AllergyGuard build progress

Branch: `feature/full-build`, one commit per story/phase, pushed once at the end (no PR until then).
PR text lives in `docs/PR_DESCRIPTION.md`; add each phase's section to it when the phase is finished.
Scope: rest of Phase 1, then Phases 2–8 from `docs/PLAN.md`. Phases 9–10 skipped for now.

To resume in a fresh session: run `/clear`, then say "continue from docs/PROGRESS.md".

## Checklist

### Phase 1: Auth and allergy profile
- [x] US-01 Sign up with email and password (merged in PR #5)
- [x] US-02 Log in and log out
- [x] US-07 Allergen selection: reusable `AllergenPicker` (severity + custom allergens)
- [x] US-03 Onboarding wizard: disclaimer, profile name, allergens, primary emergency contact, medications, resumable
- [x] US-09 Edit profile, incl. `set_primary_contact(contact_id)` Postgres function (single transaction)

### Later phases
- [x] Phase 2: Offline emergency card (Serwist, Dexie, `/emergency`, nav button, manifest). Closed 2026-10-04;
  verified on iPhone. **Android is untested** (no Android phone available).
- [x] Phase 3: Allergen matching engine (`checkAllergens()`). Closed 2026-10-04.
- [ ] Frontend redesign (before Phase 4): see the "Frontend redesign" section below
- [x] Phase 4: Barcode scanning (@zxing/browser, Open Food Facts, `scans` table). Closed 2026-10-28;
  camera scan verified on the user's iPhone (see "Phase 4" below).
  **Do not start Phase 5 until the user has done the phone test.**
- [ ] Phase 5: Ingredient label photo (Tesseract.js OCR). On branch `phase-5` (not merged). 2026-11-03: main merged
  in, v2 screens, OCR worker CSP, "matches the label" tick, debug panel removed, Privacy page updated. Waiting for:
  the user's phone test on the preview (migration run; threshold kept at 70 for now). See
  `docs/PHASE-5-PLAN.md`.
- [x] Phase 6: Reaction diary (`reactions` table, `/diary` list, add, view, edit, delete; log from a scan).
  Closed 2026-10-29: merged into the fork's `main`, phone-tested on production, two-user RLS test passed
  (see "Phase 6" below).
- [x] Redesign v2 (style from the Figma Make file, see "Redesign v2" below), Google login and the desktop layout:
  merged into the fork's `main` on 2026-10-31 (fast-forward to `197e3b2`) and checked on production
  (see "Merge to the fork's main" below).
- [ ] Phase 10: Family and caregiver profiles. Built on `phase-10` (2026-11-30, local commits, not pushed). Waiting
  for: the user to run `20261130000000_family_profiles.sql`, the live two-account RLS test, a push and the preview
  phone test. See `docs/PHASE-10-PLAN.md`.
- [ ] Later: dark mode for v2 (dropped from v2 on 2026-10-29; v2 is light only, including `/emergency`).
- [x] Phase 7: Medication expiry reminders (Web Push + Resend, pg_cron). Built on `phase-7`, email and push tested
  end to end (laptop Chrome and the iPhone Home Screen app), daily job scheduled (08:00 IST), merged into the
  fork's `main` on 2026-11-01; two-user RLS test passed (53/53). Still open: a sending domain before real users
  (see "Phase 7" below).
- [x] Phase 8: Ingredient change alerts (weekly cron). Built on `phase-8`, live-tested (push, email, never twice,
  improvement), merged into the fork's `main` on 2026-11-03 (`86838f3`); weekly job scheduled (Sunday 08:30 IST)
  plus a daily retry; two-user RLS test passed (103/103). H7 (service worker source map) fixed on the same branch.

## Now
**Redesign v2, Google login and the desktop layout are on the fork's `main`** (2026-10-31), checked on
`allergy-guard-nine.vercel.app`. Still open: the user's real Google sign-in on iPhone Safari and the Home Screen app;
the Supabase Site URL set to `https://allergy-guard-nine.vercel.app`; changing the QA account's password.
Phase 6 is closed (2026-10-29). Phase 5 stays paused on `phase-5`.
**Phase 7 is on the fork's `main`** (2026-11-01): reminders by email and push, daily at 08:00 IST. Before real
users: a sending domain in Resend (the test sender lands in spam and only reaches the owner's address). iPhone push
from the Home Screen app works, and the two-user RLS test passed 53/53 (both 2026-11-01).
**Phase 8 is on the fork's `main`** (2026-11-03): product change alerts, weekly on Sundays at 08:30 IST. The same
sending-domain note as Phase 7 applies to its emails.
**Phase 5 resumed on `phase-5`** (2026-11-03): steps 1–3 and 5–7 of `docs/PHASE-5-PLAN.md` done; step 4 measured on
the 5 web images. Next: the user runs `20261103010000_text_checked.sql`, adds phone photos, writes the threshold
rule; then checks, preview and phone test. Next session: run `/clear`, then say "continue from docs/PROGRESS.md".

## Phase 8: Ingredient change alerts (2026-11-03, branch `phase-8`, merged into the fork's `main`)
- **Status (2026-11-03):**
  - **Merged** into the fork's `main` (`86838f3`) after tests (797), lint and build passed. Not pushed to the team repo.
  - **Migration** `20261103000000_product_alerts` run by the user and recorded. Two-user RLS test: **103/103**.
  - **Function** `product-alerts` redeployed from `main`; self-check passed (`checkAllergens` → unsafe, polite
    User-Agent); 403 without the cron secret.
  - **Schedules** (`cron.job`): `product-alerts` `*/15 3 * * 0` (Sunday 08:30–09:15 IST, up to 60 products per
    call) and `product-alerts-retry` `5 3 * * *` (daily 08:35 IST, retries only).
- **Live tests passed** (owner's account, steps in `docs/PHASE-8-SETUP.md`):
  - **Push:** Amul Butter with an older snapshot → "Amul … has changed: now Unsafe for you", delivered on the
    iPhone Home Screen app and laptop Chrome. Wording changed after this test to `It now lists milk (in "butter").
    Product data can be wrong: always check the packet.`
  - **Never twice:** the next run checked 5, all unchanged, nothing sent.
  - **Email** (push off): Maggi → "now lists wheat / gluten (in "wheat")", email arrived with the new wording and
    a product-alerts-only unsubscribe link.
  - **Improvement:** ketchup with a snapshot that declared milk → `improved`, snapshot reset, nothing sent.
  - **Clean-up:** Milk, Wheat / gluten and Egg removed, Kiwi back to mild (checked in the database). The two test
    alerts stay in Scan history.
- **Live site after the merge:** QA account, 390 and 1440 px. Scan result shows the watch box; Profile has the
  "Product change alerts" switch; Privacy has the new section; signed-out `/scans/changes/<id>` redirects to
  login; CSP, HSTS and `X-Frame-Options: DENY` present; no page errors. **Offline `/emergency`** with the network
  fully cut: card, `tel:` link and no sideways scroll at both widths.
- **Stale results (added during testing):** a scan checked before an allergen was added shows the **current**
  verdict (checkAllergens() on the saved ingredients, no lookup, nothing saved), with "Was Safe when scanned" and
  "At the time of scanning" underneath. Label photos and pasted text show "Re-check needed" (listed under Caution).
  Uses `profile_allergens.created_at`; no migration.
- **Still open:** a Resend sending domain before real users (same as Phase 7).
- Plan and decisions: `docs/PHASE-8-PLAN.md`. Setup, SQL and test steps: `docs/PHASE-8-SETUP.md`.
- **Built:**
  - the migration `20261103000000_product_alerts.sql` (run by the user on 2026-11-03). It was first tested on a throwaway local
    Postgres 14 with stand-in Supabase tables: backfill, triggers, RLS, column grants, claims and the unsubscribe;
  - the Edge Function `product-alerts`, deployed with the Supabase CLI (scheduled after the merge). Its self-check passed
    on Supabase: the app's own `checkAllergens()` runs there. Without the cron secret it returns 403;
  - in the app: Scan history banner and badge, Watch / Stop watching on scan results, `/scans/changes/[id]`, the
    Profile → Reminders switch, kind-aware unsubscribe, and a privacy section.
- **Decisions:** contact email in the User-Agent; no alert for missing data; stopped watches stay stopped; a daily
  retry; Sunday 08:30 IST; unsubscribe turns off product alerts only; **safety brake** (more than 20% and at least 5
  products in one run → hold everything and email the owner).
- **Allergen imports:** `src/lib/allergen/` imports now end in `.ts` (`allowImportingTsExtensions`), so Deno can
  import the same `checkAllergens()`. No logic change. Build, 763 tests and lint passed before the deploy.
- **Live test needs** Milk and Wheat / gluten added to the owner's profile for the duration (her only allergen is
  kiwi), then removed. The steps are in the setup doc.

## Demo prep (2026-10-28, on the fork's `main`)
Phase 5 is paused on branch `phase-5` (not merged). Work for the demo happens on local branch `fork-main`
(tracks `fork/main`; push with `git push fork fork-main:main`; never push to `origin`, the team repo).
- QA on production at 390px: signed out fully; signed in on the user's personal account **without changing it**
  (views, forms opened and cancelled, offline card, typed scans, log out). 7 scan rows were added to that account
  by the QA (23:37–23:40 IST), nothing deleted. Results and script: `docs/DEMO.md`.
- Fixed: styled 404 page; confirm link opened in another browser → Log in ("Your email is confirmed"); Log out is
  `scope: "local"` (it ended every session); "Milk-⏎free" fix cherry-picked from `phase-5`.
- Offline testing note: Playwright's `setOffline` and `route` don't cover service-worker fetches in Chromium; use
  `PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS=1` with `context.route("**/*", r => r.abort())` for a real cut-off.
  WebKit can't test offline at all (its offline mode also blocks the service worker).
- **Still to run:** onboarding and profile saves on a fresh confirmed account (the demo account setup covers it);
  camera scan on the phone. Phase 6 waits until these are clean (plan first, separate branch).

## Phase 7: Medication expiry reminders (2026-10-31 to 2026-11-01, branch `phase-7`, merged into the fork's `main`)
Plan: `docs/PHASE-7-PLAN.md`. Setup steps for the owner: `docs/PHASE-7-SETUP.md`.
- **Agreed:** email reminders on by default; Resend's test sender for now (domain later); the user writes
  `reminderStage()`. Also required: IST calendar dates (tests around midnight IST), delete push subscriptions on
  404/410, reject any request without the cron secret, skip medications with no expiry date, long random
  unsubscribe tokens with a page that works without logging in.
- **Database** (`20261031173904_medication_reminders`, **applied**; don't re-run): `pg_cron` and `pg_net` switched on;
  `reminder_settings` (push off, email on, 64-hex unsubscribe token; users can only set the two switches),
  `push_subscriptions` (one per browser, saved via `save_push_subscription()`, which moves a browser to whoever
  subscribed last), `medication_reminders` (unique medication + expiry date + stage = never twice; only the job
  writes). RLS on all three. `unsubscribe_email(token)` for anon; `due_medication_reminders(date)` for the
  service role only. Security advisor: the two intended "security definer callable" warnings only.
- **Edge Functions** (deployed): `medication-reminders` (verify_jwt off, its own constant-time cron secret check,
  403 otherwise; `today`, `dryRun` and `selfCheck` options) and `send-test-push` (signed-in user, own devices only,
  RLS). Logic in `supabase/functions/_shared/` (pure, Vitest): `ist-date`, `reminder-stage` (user's TODO),
  `reminder-message`, `reminder-email`, `run-reminders` (claim first, then push, then email if push wasn't
  delivered; 404/410 devices deleted). `npm run typecheck:functions` typechecks `_shared`; the Deno entry files are
  left out of the Next.js tsconfig and ESLint.
- **App:** Profile → Reminders card (email switch; notifications only after a tap; iPhone-in-Safari, blocked
  and unsupported messages; test notification; turn off on this device). Desktop: under Medications in the left
  column. Log out also turns push off on that device. Home banner (red expired, amber within 30 days, phone's date)
  and the Medication shortcut now opens `/profile#medications`. `/unsubscribe` (confirm button, no login) and
  `/api/unsubscribe` (one-click POST from mail apps; GET goes to the page). Privacy page has a "Medication
  reminders" section. Service worker: `push` and `notificationclick` listeners only.
- **Checks so far:** all tests pass except the 16 `reminderStage()` tests (waiting for the user); lint, build and the
  functions typecheck pass. Functions: `send-test-push` boots (500 "not set up" without VAPID keys, 401 without a
  token); `medication-reminders` returns 403 with no secret, a wrong secret, a GET, and the anon key. Local
  production build: the worker contains both listeners; **offline `/emergency` passed at 1440 and 390** (network
  fully cut); Profile, Home banner (QA account's epipen, 7 days) and `/unsubscribe` at 1440 and 390: no sideways
  scroll, axe 0, no page errors.
- **2026-11-01, after the user's `reminderStage()` (16/16 tests, 683 total) and secrets:** `medication-reminders`
  redeployed. Called from the database with `pg_net`, the secret read from Vault inside the query (never seen):
  - **Self-check:** 200; web-push encrypted (aes128gcm, 172 bytes) and VAPID-signed on Supabase's Deno. Nothing sent.
  - **Dry run:** today = 2026-11-01 (IST); 1 medication checked (only the QA account had one due; checked first
    with a read-only count): the QA epipen, 6 days left → `7d`, push off (no devices), email.
  - **Real run:** the `7d` reminder was claimed and sent by email, but **Resend refused it (403)**: the test sender
    only delivers to the Resend account's own address (`jessicajacob1029@gmail.com`), not the `+qa` address. The
    result is recorded in `medication_reminders.email_result`; by design it isn't retried.
  - **Second run:** nothing sent (no repeat). One `medication_reminders` row in total; one `reminder_settings`
    row (QA account: email on, push off, 64-character token). No other account touched.
  - The functions' version numbers jumped to 20 when the secrets were saved; `send-test-push`'s code fingerprint
    is unchanged, so no code changed.
- **Fix (2026-11-01, user's request): a reminder only counts as sent when a channel delivered it.** Migration
  `20261101000000_reminder_retry.sql` (run by the user in the SQL Editor after two `apply_migration` prompts were
  declined; checked read-only afterwards; recorded in the migration history on 2026-11-01): `medication_reminders.status`
  (sending / delivered / failed), `attempts`, `updated_at`; `claim_medication_reminder()` (one atomic insert or
  re-claim of a FAILED record only, service role only); `due_medication_reminders(date, only_email)` counts
  delivered stages only, and `only_email` limits a test run to one account. All channels failed → recorded with the
  error, retried by the next run while the window lasts; then the next stage takes over. Tests: email fails with
  push off → retried; push delivers and email would fail → not retried; both work → sent once; plus push fails /
  email works, both fail, window passing, another run sending. The QA epipen's earlier failed record was kept
  (the delete was declined) and is retried automatically.
- **End-to-end tests (2026-11-01):**
  - **Email (user's own account):** temporary "Test EpiPen" expiring in 6 days; dry run, then a real run limited to
    that account → 7-day reminder `sent`, record `delivered` on attempt 1. The email arrived **in Gmail spam**
    (resend.dev test sender; the user marked it not spam); content, update link and unsubscribe confirm page all
    correct. Test EpiPen deleted by the user.
  - **Push (user's laptop, Chrome, own account):** turned on and the test notification arrived. It hung at first on
    the protected preview: Vercel Deployment Protection redirected the service worker to Vercel's login. With
    protection off it worked. Fix: "Turn on notifications" now gives up after 15 s with "Notifications aren't
    available here right now. Email reminders still work."
  - The email switch is now green with a check mark when on (grey with a dark outline when off).
- **Daily job:** `cron.schedule('medication-reminders', '30 2 * * *', …)`, job 1, active; `cron.timezone` is GMT,
  so it runs at **08:00 IST**. The secret is read from Vault inside the job. First run: 2026-11-02.
  Check: `select * from cron.job_run_details order by start_time desc limit 5;`
  Stop: `select cron.unschedule('medication-reminders');`
- **Before real users:** verify a sending domain in Resend and change `REMINDER_FROM`. The resend.dev test sender
  only reaches the Resend account's own address and lands in spam. Until then the QA account's email reminders
  fail (403) and are retried daily while their window lasts (harmless, recorded as failed).
- **Merged and checked live (2026-11-01):** fork `main` fast-forwarded to `0253bf2`. On `allergy-guard-nine.vercel.app`
  with the QA account (read only), 1440 and 390: Home banner "Your epipen expires in 6 days (7 Nov 2026)"; Profile
  → Reminders (green email switch, Turn on notifications when the browser allows notifications; "blocked" message
  when it doesn't); `/unsubscribe` confirm page and the bad-link page; no sideways scroll, axe 0, no page errors.
  The live worker has the push listeners; **offline `/emergency` passed at 1440 and 390** (network fully cut).
- **iPhone (2026-11-01, user):** push from the Home Screen app on production works; the test notification arrived.
- **Two-user RLS test (2026-11-01), 53/53 passed:** `scripts/rls-two-user.mjs` (now in the repo; Phase 6's version
  only lived in a scratchpad). It creates two temporary confirmed users (`rls-test-<random>-a/b@example.com`) with
  the service role key from the git-ignored `.env.rls.local`, then uses the REST API with the anon key like the app.
  B could not read, edit, delete or insert A's rows in `reactions`, `reminder_settings`, `push_subscriptions` or
  `medication_reminders`; nobody else could read A's unsubscribe token (B and signed out got 0 rows or 401/403,
  including through `due_medication_reminders()`); users can't write `medication_reminders` or set their own token;
  a guessed or malformed token changed nothing, and A's real token only turned A's email off. Signed-out requests
  saw and changed nothing. A's data was unchanged afterwards. **Both test users were deleted by the script**
  (admin delete 200, lookup afterwards 404; everything they created went with them).
- **Fix found by that test (2026-11-01):** `save_push_subscription()` let any signed-in account take over another
  account's device row if it knew the push address. Migration `20261101010000_push_takeover_guard.sql` (run by the
  user in the SQL Editor; `apply_migration` is blocked by the auto-mode safety check; both SQL Editor migrations
  were then recorded in `supabase_migrations.schema_migrations` by version and name): another account can only
  take a device over with that browser's encryption keys too. The test checks it ("B takes over A's device with
  A's address but other keys: rejected").
- Deploy note: the first `send-test-push` deploy (version 1) went out with a placeholder shared file by mistake and
  was replaced by version 2 within two minutes, before any secrets existed.

## Merge to the fork's main (2026-10-31)
`google-login` (which contains `redesign-v2` and the desktop layout) was fast-forwarded into `fork-main` and pushed
to `fork/main` (`b1e2bba..197e3b2`). Before the merge: 591 tests, lint and build passed. Not pushed to `origin`.

**Production check (`allergy-guard-nine.vercel.app`, Chromium, QA account only, IST), all passed:**
- **Landing, signed out (1440 and 390):** new title, headline and meta description; no sideways scroll; axe 0.
- **Continue with Google:** reaches Google's sign-in page; Supabase is asked to return to
  `https://allergy-guard-nine.vercel.app/auth/callback` with PKCE (S256). A cancelled return and a stray `/?code=…`
  both end on Log in with "Google sign-in didn't finish…". No Google account was signed in by the script.
- **Email login (1440 and 390):** lands on Home ("Hi, Jessica Jacob").
- **Home:** at 1440 the header nav is shown and the bottom bar hidden; at 390 the reverse.
- **A scan:** typed barcode 8901262010016 (Amul butter) gave Unsafe and became the newest row in Scan history.
  This added **one scan row to the QA account**; nothing else was changed or deleted.
- **Diary** (1 reaction) and the reaction page; **Profile** in two columns at 1440 (contacts on the right), one at 390.
- **Offline `/emergency` (network fully cut, service worker included), 1440 and 390:** card with the allergies and
  `tel:+919940015631`; other pages show "You're offline".
- axe-core WCAG 2.2 AA: 0 violations on every screen checked; no page errors.

## Privacy and Terms pages (2026-10-31, on the fork's `main`)
- `/privacy` and `/terms`: public pages in plain English, one glass card per section, 640px column on desktop.
  Shared frame `src/components/legal/legal-page.tsx`; the contact email (`CONTACT_EMAIL`) and "Last updated" date
  (`LEGAL_UPDATED`) live in `src/lib/constants.ts`. Change the date whenever either page changes.
- **Privacy:** what we store (name, email, allergies, contacts, medications, scans, reactions); stored in Supabase,
  no other user can see it (RLS); Google shares name, email, picture link and account ID, we only use name and
  email; barcodes go to Open Food Facts from our server; label photos (**coming soon**, until Phase 5 is merged);
  the emergency card stays on the device until log out; delete your account by emailing `CONTACT_EMAIL`.
- **Terms:** an aid, not medical advice, always read the label; product data can be wrong (Caution, never Safe,
  when unsure); in an emergency call 112; your account; no guarantees (student project).
- Linked from the landing page footer and under Create account on Sign up ("By creating an account you agree to
  our Terms and Privacy policy."). Footer links are 44px tall; links inside sentences are exempt.
- Wording checked against the code first: "only you" became "no other user" (project admins can see data in the
  dashboard), and the Google line lists everything Google shares.
- Checks: 6 tests (`legal-pages.test.tsx`); local production build and production at 1440, 390 and 320px: 200,
  no sideways scroll, axe 0.

## Desktop layout (2026-10-31, from 900px)
- Custom `desk:` breakpoint at 900px (`--breakpoint-desk: 56.25rem`), because the user's laptop window is under 1024px.
- Header: logo left, Home · Scan · Diary · Profile in the middle (`DesktopNav`), Emergency right. The bottom bar
  is phones only. `frameClass()` (`src/components/ui/frame.ts`) gives every page one column so headings and
  cards line up: wide 1120px (Home, Profile), medium 760px (Scan history, Diary as 2 columns), narrow 640px
  (Scan, result, reaction, forms, onboarding, `/emergency`).
- Home: greeting + summary card, scan card (60%) beside Your allergies, Latest scans full width, shortcuts in a row.
- Checked at 1440, 1280, 1024, 960, 900, 899, 768, 390 and 320: no sideways scroll, nav switches exactly at 900,
  axe 0. Phone layout unchanged except headings now line up with the cards (moved 3px).

## Google login (branch `google-login`, from `redesign-v2`; merged into the fork's `main` 2026-10-31)
- "Continue with Google" on Log in and Sign up (official G, Google's grey outline, DM Sans), above an "or" divider;
  email + password unchanged. `signInWithOAuth({ provider: "google", redirectTo: origin + /auth/callback?next=… })`.
- `/auth/callback` exchanges the code for a session (PKCE), then goes to `/onboarding` if there is no finished
  profile, else to a safe `next` (default `/`). Cancelled or failed: `/login?error=google` with a friendly message.
- Supabase links a Google sign-in to an existing account with the same email (same user, same profile). If that email
  account was never confirmed, Supabase drops its password login (account-takeover protection).
- Onboarding's name step starts with the Google name. The emergency card syncs as after any login.
- Supabase settings (done by the user): Google provider on; Redirect URLs `https://*-j-deploys.vercel.app/**`,
  `https://allergy-guard-nine.vercel.app/**`, `http://localhost:3000/**`. **Site URL should be
  `https://allergy-guard-nine.vercel.app`** (the public production domain; `allergy-guard-j-deploys.vercel.app` is the
  same Vercel project's team domain, behind Vercel login).
- Safety net (2026-10-31): the first phone test landed on the Site URL root (`/?code=…`) because the redirect wasn't
  allowed yet. The proxy now forwards any `?code=` (or a Supabase `error` + `error_description` return) on a page other
  than `/auth/callback` or `/auth/confirm` to `/auth/callback`, keeping the page as `next`.
- **To test by the user:** a real Google sign-in on laptop, iPhone Safari and the Home Screen app. If the Home Screen
  app doesn't keep the login, hide the button there with a note (agreed fallback).

## Redesign v2 (2026-10-29, branch `redesign-v2`)
Visual style from Figma Make file `phxBYfmCTg7ukfQ8ktS7HM` ("Flashcard-Study-App", really AllergyGuard). Reference:
`design/figma-reference-v2/` (21 rendered screens, 4 mood images, `STYLE-v2.md`). Features, data, rules and copy
unchanged; the Figma content was placeholder.
- **Foundation:** DM Sans + Space Mono via `next/font` (self-hosted, precached; replaces Nunito; no new
  dependency). v2 colour tokens under the old names, `glass` / `eyebrow` / gradient utilities, dark primary
  buttons, 50px controls, floating glass tab bar (Scan is active on `/scans` too). **Light only.**
- **Emergency button** unchanged in behaviour (plain `<a href="/emergency">`, top right, solid red); only font,
  height (44px) and radius changed. The glass "SOS" version stays parked on local branch `emergency-button`.
- **Screens:** log in / sign up, onboarding, home (summary card, scan hero with the orb in its own corner, allergies,
  **Latest scans**), scan, result, **new `/scans` history** (All / Safe / Caution / Unsafe as links,
  `?verdict=`, latest 100), diary (date tiles; our 9 symptoms and 4 treatments kept), profile, `/emergency`,
  offline, 404.
- **Scan labels:** `scanLabel()` in `src/lib/products/scan-label.ts` (written by the user) names list rows:
  product name + brand; "Unknown product" + "Barcode …"; "Label photo"; "Pasted ingredients". Two Phase 5
  photo rows exist in the database with no barcode; the result page shows them without a product card.
- **Times** in lists and the home date line are drawn on the phone (`LocalTime`), like the diary.
- **QA (dev server + production build, Chromium 390 and 320):** axe-core WCAG 2.2 AA: 0 violations on 23 screens
  at both widths; no text under 11px (12px only for tags and "(optional)"); every tap target ≥ 44px; no sideways
  scroll; home hero text never overlaps the orb (automated box check at 390/360/320). Offline (real network cut,
  service worker included): `/emergency` loads from the worker with the card, `tel:` link, DM Sans and Space Mono;
  other pages show "You're offline".
- **Real data:** checked later with the QA account (3 typed scans and 1 reaction added to it), and again on
  production after the merge (see "Merge to the fork's main").

## Phase 6: Reaction diary (2026-10-29)
Built on branch `phase-6` (pushed to the fork only), merged into the fork's `main` on 2026-10-29.
- **Migration `20261029000000_reactions.sql`:** `reactions` table, `reaction_symptom` and `reaction_treatment`
  enums, severity reuses `allergen_severity`. RLS through `profiles` for select/insert/update/delete; a linked
  `scan_id` must belong to the same profile. **Applied** to the shared project as version `20261029000000`
  (2026-10-29); don't re-run it. Security advisor: nothing new.
- **Rules:** time up to 10 minutes in the future (clock drift), from 1900 onwards (`validateOccurredAt`, written
  by the user); food 1–200 chars; at least one symptom; severity required; treatment optional
  (None / Antihistamine / EpiPen (adrenaline) / Hospital or ER); notes up to 2000 chars.
  `validateReaction()` runs in the form and again in the server action.
- **Screens:** `/diary` (cards as in `design/figma-reference/screens/13-reaction-diary.png`: date pill, severity
  dots with the word, symptom pills), `/diary/new` (also `?scan=<id>` from a scan result's "Log a reaction to
  this"), `/diary/[id]` (Edit, Delete with an in-page confirm), `/diary/[id]/edit`. Diary tab and Home tile are
  live. Online only: nothing changes in the service worker, Dexie or `/emergency`.
- **Times** are converted to ISO on the phone and drawn on the phone (`LocalTime`), because the server is UTC.
  The same fix went to `main` first for the scan result's "Checked … on" time (it was 5½ hours behind in IST).
- **QA (local production build against the shared project, Chromium 390px, Asia/Kolkata):** signed-out redirect,
  add with errors and a future time, save, list card, edit, cancel, from a scan (prefill, link, foreign scan id
  ignored), 404 for foreign/broken ids, offline message, no broken links, delete confirm and Keep it, light and
  dark. Found and fixed: the delete confirm button's label was red on red.
- **Two-user RLS test (2026-10-29), 23/23 passed:** two temporary confirmed users (`rls-a/b-367fae@example.com`)
  signed in with the anon key and used the REST API, like the app. B saw only its own reaction; reading A's
  reaction by id, profile or scan, and A's scan, gave 0 rows; B's edits and deletes of A's reactions (by id and
  by profile, including moving one into B's profile or linking it to B's scan) changed 0 rows; adding a reaction
  to A's profile, linking B's reaction to A's scan (insert and update) and moving B's reaction into A's profile
  were rejected (403, 42501). Signed out: nothing visible, adds rejected, edits and deletes changed nothing.
  A's reaction was unchanged afterwards; controls showed each user can use their own rows. The test users
  were deleted by the user in the SQL Editor; a recount matched the counts from before the test (2 users,
  1 profile, 15 scans, 0 reactions, 1 allergen, 1 contact, 1 medication), so only the user's data is left.
- **Production check after the merge (read only, WebKit 390px, IST):** list, reaction page, Edit and Cancel,
  blank-save messages, "Log a reaction to this" prefill, foreign id → 404, Home tile, scan time 08:50 IST; no
  page errors.
- **Phone test (user, iPhone, on `allergy-guard-nine.vercel.app`, 2026-10-29):** deleted both QA reactions with
  "Yes, delete it" and they disappeared; logged a reaction from a camera scan (product filled in, saved, time in
  IST), then deleted it. Afterwards the live diary showed 0 reactions (checked read only).

## Phase 5: Ingredient label photo
**2026-11-03, finishing round:** see `docs/PHASE-5-PLAN.md` (decisions, measurements, open questions).
- **2026-12-03, rebased onto `main` after Phase 10:**
  - The 16 commits before the 2026-11-03 merge with `main` are folded into one; the 15 after it are replayed as they
    were. The old history is kept on the local branch `phase-5-before-rebase`.
  - The result equals the old `phase-5` plus exactly the Phase 10 changes (one hand-merged file, `verdict-view.tsx`).
  - Label checks now use the **selected person**: their allergies, the scan saved for them, "For <name>" on the label
    screen, and "Checked for <name>" on photo and paste results when the account has more than one person.
  - Checks: 1530 tests, lint, both type checks, build; offline `/emergency` with two people 18/18; no Tesseract files
    in the offline cache.
  - Rebased again onto `main` after the security merge (Next 16.4.6, `4ad09a3`): no conflicts; 1530 tests, lint, both
    type checks, build and offline `/emergency` (18/18) pass again.
- **2026-11-11, phone test 2 (Patanjali, ingredients beside a nutrition table):**
  - **Save failed** ("couldn't save the result"): the user ran `20261103010000_text_checked.sql` again in the SQL
    Editor. Checked read-only: `scans.text_checked` (boolean, not null, default false) and `scans_text_checked_check`
    are live. A test photo row with the tick was accepted inside a transaction that was then undone. No photo or
    paste scan had saved since 2026-10-28. **Recorded in the migration history** (`20261103010000`, `text_checked`).
  - **Columns:** Tesseract ran in its library default, one single block (PSM 6), so columns were read straight
    across. Now automatic layout (PSM 3). Blocks that are clearly a nutrition table are left out of the text, shown
    on the review step, and can be added back. Crop tip: "Box only the ingredients, not the nutrition table."
  - **Save failures keep the text:** the message says what to do, sits above the Check button, and a check that
    never reaches the server no longer replaces the page.
- **2026-11-11, phone test feedback:** a small whole-packet photo (Britannia Milk Bikis, ~570×700, ingredients 3–4 px
  tall) couldn't be read. Text that small isn't found at all at full size, so the enlarged re-read never ran. Now a
  read that finds nothing is also re-read enlarged. If the lines would still be under 14 px enlarged, the app skips the
  read and says "The text is too small to read. Move closer so the ingredients fill the box, or use Paste text
  instead." (with a Paste text button on the crop step). Details in `docs/PHASE-5-PLAN.md`.
- **2026-11-05, step 8:** the user skipped the phone-photo measurement. The rule stays: threshold 70 on the weakest
  line with letters or digits, border/symbol lines ignored; tune it after the phone test. Checks: build, 1422 tests,
  lint, app and functions type checks; precache has no Tesseract files. **Offline `/emergency` passed** at 390 and
  1440 px with the network fully cut (seeded test card, `tel:` link, no sideways scroll). `text_checked` migration
  run by the user (2026-11-04; see 2026-11-11 above: it wasn't live until then). Pushed to the fork's `phase-5` (`6367a9f`). Preview:
  `https://allergy-guard-git-phase-5-j-deploys.vercel.app` (behind Vercel Deployment Protection). Next: the user's
  phone test.
- Merged the fork's `main` into `phase-5` (7 conflicts: scan tile, scan result page, `VerdictView` and its tests,
  docs). The two Phase 5 migrations were already live and were not run again.
- v2 screens (phone and desktop). The debug panel is removed. Privacy section in the present tense.
- CSP: `/tesseract/*` gets its own policy with `'wasm-unsafe-eval'`; the page policy is unchanged. Without this,
  OCR failed on production and hung on "Reading…" (now a 2-minute limit).
- The "I've compared this text with the label and it matches" tick; migration `20261103010000_text_checked.sql`
  **not run yet** (the user runs it in the SQL Editor).
- Checked: 1372 tests (never-weaker corpus also through the ticked photo and paste paths), lint, types, build; real
  OCR under the enforced CSP in Chromium and WebKit with no violations; screens at 390 and 1440 px with no sideways
  scroll.

Built 2026-10-28 on branch `phase-5` (from `feature/full-build`). Plan approved with these decisions:
- **A. Self-hosted OCR files** (not the jsdelivr CDN): `scripts/copy-tesseract.mjs` copies them to `public/tesseract/`
  before `dev`/`build`; git-ignored, lint-ignored and left out of the service-worker precache (`globIgnores`).
- **B. Low confidence is sticky**: the photo's confidence counts even after the user edits the text.
- **C. Phone test on the Vercel preview of `phase-5`** on the fork (`jessicajacob1029/AllergyGuard`), no Vercel CLI.
- **`joinOcrLines()` was written by Jessica.** Rules: join after a comma (only when the next line starts lowercase,
  decided after review: OCR misreads full stops as commas), a letter-hyphen (repaired, except before "free"), or an
  open bracket; join a lowercase line only after a connector word; never across a blank line.
- **Confidence = lowest line confidence**, not the page average (my choice, from real OCR runs): Hindi read with the
  English model gives nonsense lines at 17–29, real lines 74–96 even when blurred. A blurred Maggi label scored 82
  overall while Tesseract silently **dropped the first line**: page confidence can't catch that, which is why the
  review step and "read the label" matter.
- **Hindi typed into the box** counts as incomplete (Caution).
- **Fixed (Phase 3 code, approved):** "Milk-⏎free" split across lines was rejoined to "milkfree", so the free-from
  claim was missed (Safe instead of Caution). Affected barcode text too.
- **Unsafe corpus:** `src/lib/ocr/__fixtures__/unsafe-check-calls.json` holds every Unsafe `checkAllergens()` call
  made by the Phase 3/4 suites (recorded 2026-10-28 with a temporary Vitest setup file that wrapped the function).
  Re-record it if new Unsafe cases are added there.
- **OCR fixtures** (`ocr-samples.json`) are real Tesseract.js 7 output on labels rendered with the exact Open Food
  Facts text (Python/PIL, Arial; Devanagari MT for Hindi).

Checked: 695 tests; lint; build; real OCR in Chromium from the self-hosted files (no requests to other sites, no
uploads, language file fetched once); precache has no Tesseract files; `/emergency` offline still works and
`/scan/label` offline shows "You're offline"; start and review screens at 390px.

**iPhone test 1 (2026-10-28) and second round.** The user reported "almost nothing read correctly". Their
result-page screenshots showed the ingredients panel read almost perfectly; the rest was ~20 lines of junk from the
rest of the pack (logos, other panels, edges), plus `|` from the box border. The junk lines made the lowest-line
confidence low, so the result was always Caution. Diagnosis and fixes (all approved by the user):
- **Debug panel** (preview deployments only, `VERCEL_ENV !== "production"`): image sent to Tesseract, EXIF, sizes,
  crop, steps, reads, per-line confidence and height, raw text. **TEMPORARY: remove before merging to `main`.**
- **EXIF:** WebKit 26 applies the rotation (tested with an orientation-6 JPEG). Safeguard: if a browser ever doesn't,
  `run-ocr.ts` rotates the photo itself (`jpeg-info.ts` reads the EXIF tag and stored size).
- **Shrinking was the second problem:** the old pipeline shrank the whole photo to 2000 px, so small print fell to
  ~7 px letters (stand-in: 11–20% of characters right vs 97% for a full-size crop).
- **Crop step** (`crop-box.tsx`, `crop.ts`): drag a box around the ingredients (corners, move, arrow keys). Crop
  first, from the full-size photo; shrink only above 4000 px or 8 MP; if lines are under 20 px, read again enlarged.
- **Clean-up** (`preprocess.ts`, pure, same code in the browser and in `scripts/measure-ocr.mjs`). Measured on six
  stand-in photos (12 MP, EXIF 6; clean, small print, glare, shadow, curved, faded). The user's original photos
  weren't in `~/AllergyGuard-photos` yet: rerun `node scripts/measure-ocr.mjs <folder>` on them (see the script).

  | accuracy (lowest line) | clean | small | glare | shadow | curved | faded | mean |
  |---|---|---|---|---|---|---|---|
  | old: whole photo shrunk | 100% (63) | 11% (0) | 33% (75) | 98% (56) | 89% (53) | 0% (0) | 55.2% |
  | crop, no steps | 100% (76) | 97% (62) | 41% (57) | 100% (72) | 84% (33) | 0% (0) | 70.4% |
  | **crop + sharpen (default)** | 100% (77) | 98% (64) | 43% (46) | 100% (80) | 88% (51) | 0% (0) | 71.5% |
  | crop + threshold | 99% (67) | 88% (34) | 50% (6) | 100% (75) | 86% (59) | 68% (0) | 81.9% |
  | **crop + sharpen + threshold (Boost)** | 99% (40) | 90% (45) | 53% (6) | 100% (41) | 90% (46) | 81% (17) | 85.5% |
  | crop + contrast + threshold | 86% (13) | 75% (17) | 63% (35) | 95% (18) | 0% (13) | 82% (27) | 66.9% |

  Decision: **sharpen always** (never hurt); **threshold only via "Boost faded or shiny text"** on the review screen
  (faded 0% → 88% in WebKit, but small print 98% → 90% and confidence falls); contrast stretch not used. Glare hides
  words outright ("skimmed ed cocoa": "milk" gone); its low confidence keeps it Caution. Fix is a retake.
- **Model:** keep `best_int` (2.9 MB gz). `fast` is 1.9 MB and ~1 point worse; `best` (float, 12.5 MB) doesn't run
  in Tesseract.js 7's WASM build (crashed: missing float dot product).
- **4b (user's rule):** only lines with no letters and no digits are left out of the weakest-line check. E-number
  lines still count: a misread "E322" (soy) must lower the confidence.
- **4c (user's rule, one safety change):** `tidyOcrText()` (`prepare-text.ts`, runs before `joinOcrLines()`): a `|`
  followed by a letter becomes `l` ("Mi|k", "|ecithin", "Mo||uscs"); every other `|` is removed. Changed from "touching
  letters → l": a `|` with a letter only before it ("gluten|") is removed, because "glutenl" would hide the allergen.
  Passes the never-weaker corpus, also with every corpus "l" misread as "|" plus border bars.
- **Paste text instead:** capture screen button + "On iPhone, open the photo, press and hold the text, then Copy."
  Pasted text goes through `joinOcrLines()` and the same review; judged on the text alone (no OCR confidence);
  Hindi still Caution. Migration `20261028010000_paste_scans.sql` (input `'paste'`, no OCR fields) applied
  2026-10-28 (user approved), version set to `20261028010000`.
- Real-text check: the lines from the user's screenshots give wheat Unsafe (wheat, Maida, gluten), milk Caution
  ("May⏎contain Milk"), peanut Caution ("Nut"), kiwi Safe once the junk is cropped out.
- Checked: 1055 tests, lint, build, precache unchanged (42 entries, no OCR files); WebKit end to end through the real
  UI with the crop dragged by mouse (same accuracy as the Node measurement); screens at 390px.

**Not done yet:**
- [x] Migration `20261028000000_label_scans.sql` applied 2026-10-28 through the Supabase connector (user approved),
  version set to `20261028000000`. Checked: `barcode` nullable, `ocr_text` and `ocr_confidence` added; the 3
  existing barcode rows passed the new check. Security advisor: only the existing "leaked password protection" warning.
- [ ] iPhone test on the `phase-5` preview (steps in "Manual steps for me").

## Phase 4: Barcode scanning
Built 2026-10-26 (commits `969106d`..`e355dbd`). Decisions made with the user:
- **Dependencies:** `@zxing/browser` 0.2.1 + `@zxing/library` 0.23.0 (iPhone Safari has no BarcodeDetector).
  Loaded only when the camera starts (about 120 KB gzipped); it is in the service-worker precache like all app JS.
- **Open Food Facts tags:** `checkAllergens()` takes an optional `declared: { contains, mayContain }`, matched
  with the same synonyms and ambiguous-term rules as the text. A declared allergen is Unsafe, a declared
  trace is Caution. Found live: Nutella's OFF text is "sugar, palm oil" while its tags list milk, nuts and soy.
- **Extra rule (my addition, flag it to the user):** if the product declares an allergen the text never
  mentions, the text is provably incomplete, which gives Caution, never Safe (Nutella for an egg allergy).
- **OFF unreachable:** error with Try again; nothing saved, no verdict.
- Non-English ingredient text or tags, and "ingredients to be completed", mark the data incomplete.
- Results are saved snapshots (`scans`, no update policy) shown at `/scans/[id]`; reloading never re-scans.
- Match positions (`start`/`end`) were added to matches for highlighting.

Checked: unit and component tests; live OFF lookups through the real code (Nutella: Unsafe for milk,
Caution for peanut and egg); `/scan` and the verdict screens at 390px with sample data; blocked camera
message.

**2026-10-27 (close-out session):**
- **Supabase** Active. `20261026000000_scans.sql` applied through the Supabase connector (the Supabase CLI
  isn't installed, so not `db push`); its version was set to `20261026000000` so `list_migrations` matches the
  files: `20260924000000` phase1_profiles, `20260925000000` onboarding_progress, `20260925010000`
  contact_functions, `20261004000000` phone_country_code, `20261026000000` scans. RLS on, 3 policies.
- **The user kept the extra rule** (declared allergen missing from the text → Caution, never Safe).
- **Live verdicts** (real OFF data through `fetchProduct` + `checkAllergens`, same as the Server Function):

  | Barcode | Product | User's real profile (kiwi) | milk + peanut + wheat |
  |---|---|---|---|
  | 3017620422003 | Nutella | Caution (declared milk/nuts/soy missing from text → incomplete) | Unsafe (declared milk; "nuts" may include peanuts) |
  | 8901058851298 | Maggi Masala noodles | Safe | Unsafe (wheat, gluten, "Hydrolyzed peanut protein") |
  | 8901262010016 | Amul butter | Safe | Unsafe (milk: "Butter") |
  | 8901725181222 | Yippee noodles (on OFF, no ingredients) | Caution | Caution |
  | 8901719110016 | Parle-G (not on OFF) | Caution | Caution |

- **Fixed:** the explanation listed the same word twice in different case ("wheat", "Wheat" on Maggi).
  Every match is still kept for highlighting.
- **Fixed:** `/auth/confirm` only accepted `?token_hash=` links. After the project restore, Supabase sent its
  default link (`/verify` → `?code=`), so new users were confirmed but never signed in and landed on
  `/signup?error=confirmation_failed`. It now accepts `?code=` too (same-browser only), with route tests.
- **Deployed:** the user's fork `jessicajacob1029/AllergyGuard` on Vercel (`allergy-guard-nine.vercel.app`).
  `origin/main` (Jenkins/Docker files from teammates) merged into this branch; fork `main` = this branch.
- Claude's test browser couldn't be signed in, and creating a test user directly in `auth.users` was blocked
  by permissions, so the user ran the signed-in checks.

**2026-10-28 (user's test on `allergy-guard-nine.vercel.app`; rows confirmed with SQL):**
- **iPhone camera scan works:** a Nutella jar, `3017624010701`, gave **Safe** for the kiwi-only profile.
  Correct: this OFF entry's text includes hazelnuts, so the declared "nuts" is in the text and the data
  isn't incomplete.
- **Saved rows** (`scans`, all on the user's profile):

  | Time (UTC) | Barcode | Input | Product | Verdict |
  |---|---|---|---|---|
  | 04:02 | 3017620422003 | manual | Nutella | Caution (declared milk, nuts, soybeans; text incomplete) |
  | 04:03 | 8901058851298 | manual | Maggi Masala | Safe |
  | 04:04 | 3017624010701 | camera | Nutella | Safe |
- **Reloads** of `/scans/[id]` showed the same result (user).
- **Fixed:** on the iPhone the Diary tab label was cut off ("Diarv"). "Diary" and its Soon badge shared one
  line; at phone width the badge wrapped under the label and its background covered the "y". The badge now
  sits on the icon's corner and the label is `whitespace-nowrap`. Checked at 390px and 320px, with a test.
- **Not reported (left blank in the user's note):** an Unsafe scan after adding Milk (the profile still only
  has kiwi and there is no such row), Stop camera, Airplane mode on `/scan`, and a barcode not on OFF
  end to end. The not-found → Caution rule is covered by tests and the live check above.

## Next
**Phase 6: reaction diary**, only after Phase 5 passes the phone test and the user asks.

**Frontend redesign:** the only open item is the signed-in click-through of `/`, `/onboarding` and
`/profile` at 390px (see "Manual steps for me").

## Frontend redesign
Plan approved 2026-10-26. Reference: `design/figma-reference/STYLE.md` and `screens/` (style only).
Decisions: dark mode kept through tokens; Log out moves to the bottom of `/profile` (away from Emergency,
since logging out wipes the offline card); Scan, Diary and Medication show a "Coming soon" label you can't
tap, and Restaurants and Travel stay hidden; the password field gets a working show/hide button.
- [x] Tokens (light + dark, all text pairs at least 4.5:1), Nunito, `woff2` added to the precache globs (the
  default Serwist globs left fonts out), `form-styles.ts`. Offline check: `/emergency` reloaded with the
  network off loads Nunito from the service worker (Chromium, `next start`).
- [x] Shared components in `src/components/ui/` (app bar, header band, section card, pill, field icons +
  password eye, bottom tabs, inline SVG icons), with tests.
- [x] App bar + bottom tabs. Below 400px the app bar shows only the icon so Log in and Emergency fit.
- [x] `/emergency` + `/~offline`. Re-tested offline on a production build: card, `tel:` link and Nunito all
  load with the network off; `/profile` offline falls back to "You're offline".
- [x] `/login` + `/signup`
- [x] `/` (signed-in view is `home-dashboard.tsx`, a pure view with tests)
- [x] `/onboarding` + `AllergenPicker` (each step's band takes its section colour)
- [x] `/profile` (`profile-view.tsx`); phone links raised to 44px
- [x] PWA icons: white shield on purple
- [ ] **Signed-in screens not yet checked against real data:** `/`, `/onboarding` and `/profile` were
  checked at 390px (and 320px) with sample data. Supabase is restored (2026-10-27), but Claude couldn't get
  signed in to its test browser; the user does the click-through (see "Manual steps for me").

Deliberate differences from the prototype screens:
- **Emergency (12):** the Call button stays at the top, not the bottom; the title stays "Emergency"; our
  section names (Allergies, Medications, Other contacts).
- **Home (05):** no bell and no "Last scanned" (no data yet). The scan card has a **Start scanning**
  button to `/scan` and the Scan tab is live (since Phase 4). 2×2 tiles: Diary and Medication are marked Coming soon; Restaurants and Travel are hidden.
- **Login (02):** our copy ("Log in", "Welcome back to AllergyGuard."); no "Forgot password" or Terms of
  Service links (not built).
- **Create profile (03/04):** stays a 6-step wizard, not one long form; step bands take the section
  colour; final buttons are green.
- **Profile (11):** initials avatar instead of a photo; our four sections each keep their own Save button;
  Log out at the bottom.
- **All screens:** darker text colours than the prototype (contrast); app bar with the Emergency button
  on every screen; dark mode.
- **Screenshot workaround:** in this Playwright setup, emulating dark mode breaks screenshots. Dark-mode
  checks injected the page's own `prefers-color-scheme: dark` rules instead.

## Done notes
- **Phase 3 (2026-10-04):** see the Phase 3 section of `docs/PR_DESCRIPTION.md`. Decisions made with the user:
  - **Free-from claims** ("dairy-free", "no milk", "without nuts", "contains no peanuts", "non-dairy", "eggless")
    are not ingredient matches but give Caution on their own. A real ingredient elsewhere still gives Unsafe.
  - **Ambiguous terms** (lecithin/E322/INS 322, bare flour, hydrolysed vegetable protein) give Caution. A stated
    source settles them either way: "soy lecithin" → Unsafe, "sunflower lecithin" → not flagged.
  - **Indian label terms:** maida and atta are wheat; besan / gram flour is not wheat.
  - A may-contain span ends at a full stop, `;`, a line break, "contains" or "ingredients". Erring this way
    gives Unsafe rather than hiding an ingredient as may-contain.
  - No allergens in the profile → Caution, not Safe.
  - **Gaps closed 2026-10-25 (`951dc5b`):** bare "nuts" / "mixed nuts" / "nut pieces" → Caution for peanut
    ("The label says “nuts”; this may include peanuts."); a named nut ("cashew nuts", "mixed nuts (almonds)")
    settles it. Worcestershire sauce → Caution for fish unless the label shows it's anchovy-free; that label
    still gives Caution, through the free-from claim rule. Hing / asafoetida → Caution for wheat unless rice
    is the stated base. Added moongphali, malai, chhena, kaju, badam, pista, akhrot, sooji/suji, rava, dalia.
    "Rice rava" and "idli rava" are not wheat (stated source).
  - "Did you mean" box checked in Chromium at 390px (light) and 320px (dark): no overflow, 44px buttons,
    contrast AA. No changes needed.
- **Phase 2 real-phone check (2026-10-04):** passed on **iPhone**, with the app installed to the Home Screen through a
  `cloudflared` tunnel:
  - installed with the AG icon;
  - the offline card opened in Airplane mode;
  - the call button opened the dialer with the right number (`+91 99400 54631`);
  - an edit in `/profile` synced to the card with an updated "Last updated";
  - Log out cleared the card.

  **Android: untested** (no Android phone available). The manifest passes Chrome's installability check on desktop,
  but install, the offline card and the "Emergency card" shortcut have not been tried on an Android device.
- **Phone country code (2026-10-04, `033e3c8`):** emergency contact phones must start with `+` and a country code
  (not starting with 0), with digits, spaces, dots or hyphens and 7–15 digits. Brackets are rejected
  ("+44 (0)20…" would dial +44020…). Same rule in `validatePhone()` and in migration
  `20261004000000_phone_country_code.sql`, which re-validates existing rows.
  - Empty phone fields in onboarding and `/profile` start with `+91 `, with a hint under the field.
  - `telHref()` lives in `src/lib/profile/phone.ts` and is used by both the card and `/profile`, so every call
    link is `+` and digits while the displayed number keeps its spaces.
  - **Migration applied to the remote project on 2026-10-04.** The first `db push` failed safely (nothing changed;
    the old rule was still in place): one stored contact had no country code (`9940054631`). It was fixed by hand
    to `+91 99400 54631`, the check query returned no rows, and the second push applied it.
    `supabase migration list` shows `20261004000000` on local and remote. Do **not** `db push` it again.
- **Phase 2 (2026-10-03):** see the Phase 2 section of `docs/PR_DESCRIPTION.md` for the full list. Key decisions:
  - Header pages moved to `src/app/(main)/` so `/emergency` can be built as a static page (the root layout no longer reads cookies).
  - The service worker precaches only `/emergency`, `/~offline` and static files. Every other page is network-only, so
    no cache holds user content. Serwist's `defaultCache` and `cacheOnNavigation` are deliberately **not** used: both
    would cache signed-in pages.
  - Dexie card = one full snapshot per profile. It is written after every save (`attempt()` in `save.ts`) and once per
    signed-in page load. It is cleared **only** by explicit Log out (`SignOutButton`).
  - Verified with `next start` + Chromium offline. Not yet tested with a real login against Supabase: the save → Dexie
    path is covered by unit tests, and the real-phone check below covers it end to end.
  - Chrome's *hard* reload (Ctrl+Shift+R) skips the service worker by design, so it can't be used for the offline
    "Done when" check. Use a normal reload or reopen the tab.
- **Phase 1 verification (2026-10-03):** both "Done when" items pass on the remote project.
  - Two-user RLS: real users signed in through Supabase Auth and used the REST API; 38/38 checks passed (B can't
    list, read by id, insert, update, delete or call the contact functions on A's rows; anon sees nothing and can't
    call `delete_contact`; A's data unchanged). Test users deleted; the user's real account was not touched.
  - Real signup: account confirmed through the email link and onboarding finished (verified with SQL: confirmed,
    profile at step 6 with disclaimer, 1 custom allergen, 1 primary contact, 1 medication). The account is kept.
- **US-02:** `/login` (email + password, `next` redirect via `safeNextPath`), `signOut` Server Action,
  `SiteHeader` in the root layout (Log in / Log out), shared form styles in `src/components/form-styles.ts`.
- **US-07:** `src/lib/allergen/codes.ts` (codes, labels, severities; a test checks them against the DB enums),
  `src/lib/profile/allergen-selection.ts` (toggle/add/remove/severity, row mapping, `diffAllergens` for saves),
  and the controlled `src/components/allergen-picker.tsx` (no DB access). Component tests use
  @testing-library/react + user-event + jsdom (`// @vitest-environment jsdom` per file).
  Synonyms such as "dairy" or "whey" are stored as custom text (decision: option a).
- **US-03:** migration `20260925000000_onboarding_progress.sql` (applied with `db push`): `disclaimer_accepted_at`,
  `onboarding_step` (check 0–6), `onboarding_completed_at` (set exactly when step = 6). Wizard at `/onboarding`
  (`wizard.tsx` + `steps/`), resume logic `resumeStep()`, validation mirrors DB constraints, all writes in
  `src/lib/profile/save.ts` (browser client, so Phase 2 can add Dexie there). Home redirects unfinished users to
  onboarding and shows an "Add an emergency contact" banner while there is no primary contact.
  **E2E tested** against the real project at 390px: login, disclaimer, name, reload resumes at step 3,
  "at least one allergen" block, Milk (severe) + custom "whey", phone validation, contact save and update via Back
  (still one row), medication with expiry, finish, `/onboarding` → home, banner with no contact, real logout.
  Test user created via SQL (no emails sent) and deleted afterwards; project left with 0 profiles.
- **US-09:** migration `20260925010000_contact_functions.sql` (applied): `set_primary_contact(contact_id)` and
  `delete_contact(contact_id) returns uuid` (promotes the oldest remaining contact when the primary is deleted),
  both `security invoker`, `search_path = ''`, profile row locked `for update`, execute revoked from
  public/anon and granted to authenticated. Tested locally (switch, no-op, delete non-primary, delete primary
  with others, delete last, other user's contact, missing id, anon) and remotely (anon RPC → 401
  "permission denied"). `/profile` page: name, allergies, contacts (add/edit/delete/make primary via `rpc()`),
  medications; each section saves on its own. Medication list and contact fields extracted to
  `src/components/profile/` and shared with onboarding. Header has a Profile link; home banner links to
  `/profile#contacts`. **E2E tested** on the real project (add, make primary, delete primary → "Ravi Test is now
  your primary contact.", delete last, rename, add allergen, add medication, banner link), test user deleted.
- With the real `.env.local`, `/`, `/login`, `/signup` return 200 and Supabase auth health returns 200 (checked after US-07).

## Required in Phase 3 (decided during US-07)
- [x] `checkAllergens()` must map **custom** allergens through the synonym list, so a custom "dairy" or
  "whey" is matched as milk (Unsafe), not only as literal text.
- [x] Vitest case for this: custom allergen "whey" (and "dairy") + ingredients containing milk
  (or casein/whey) → Unsafe, with the matched ingredient shown.
- [x] Once the synonym list exists, add a "Did you mean Milk?" suggestion to `AllergenPicker` when a custom
  entry is a known synonym of a predefined allergen.

## Required in Phase 2 (decided during US-03)
- [x] Mirror every successful write in `src/lib/profile/save.ts` (profile, allergens, contact, medications) into
  Dexie, per CLAUDE.md. US-03 saves go to Supabase only because Dexie doesn't exist yet.

## Follow-ups (not blocking)
- Login: "Resend confirmation email" button for `email_not_confirmed`.

## Manual steps for me
- [ ] **Phase 5 phone retest** on the Vercel preview of `phase-5`
  (`https://allergy-guard-git-phase-5-j-deploys.vercel.app`, Vercel login first):
  1. **Scan** → **Photo of the ingredients** → **Take photo** of the Maggi pack's ingredients panel.
  2. On the crop screen, drag the corners to just the ingredients list → **Read this part**.
  3. Scroll down: screenshot the **Debug** panel (crop size, median line height, line confidences).
  4. Check the text matches the label; **Check ingredients**. Kiwi profile: Safe if every line was read clearly.
  5. Try **Use whole photo** on the same photo to compare (expect Caution: junk lines).
  6. A shiny or faded label: if the text looks wrong, tap **Boost faded or shiny text**.
  7. **Paste text instead**: in Photos, open the label photo, press and hold the text, Copy, paste, Check.
  8. Optional: AirDrop 3–5 original photos to `~/AllergyGuard-photos` for `scripts/measure-ocr.mjs`.
- [x] ~~Phase 4: restore Supabase and apply the scans migration~~ (done 2026-10-27).
- [ ] **Supabase Auth settings** (Dashboard → Authentication):
  - Emails → Confirm signup: link `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email&next=/onboarding`
    (the restore seems to have reset it; without it the link only works in the browser that signed up).
  - URL Configuration: Site URL `https://allergy-guard-nine.vercel.app`; Redirect URLs add `https://*.vercel.app/**`
    and `https://*.trycloudflare.com/**`.
  - The built-in email sender allows only a few emails an hour. Add SMTP (e.g. Resend) before others sign up.
- [ ] **Signed-in click-through at 390px** (laptop, Chrome DevTools device mode, or the phone): `/`, `/profile`
  (each section's Save), `/onboarding` (only reachable for a new account), then `/scan`. Report anything broken.
- [x] ~~Real scan saved and reloaded~~ (2026-10-28: Nutella and Maggi typed, rows confirmed with SQL).
- [x] ~~Phase 4: camera scan on the iPhone~~ (2026-10-28, on the Vercel site; see "Phase 4").
- [ ] **Optional Phase 4 extras (not reported yet):** add Milk to your profile and scan Nutella or Amul butter
  (`8901262010016`): Unsafe with the word highlighted. Type `8901719110016` (Parle-G, not on OFF): Caution.
  On the iPhone: Stop camera mid-scan, and Airplane mode on `/scan` ("You're offline", camera disabled).
- Steps kept for re-testing the camera through a cloudflared tunnel (camera needs HTTPS):
  1. Laptop: `brew install cloudflared` (it's no longer installed), then `npm run build && npm start`.
  2. Second terminal: `cloudflared tunnel --url http://localhost:3000`. Copy the `https://….trycloudflare.com` URL.
     It changes every run, so add `https://*.trycloudflare.com/**` to the Supabase Redirect URLs once.
  3. iPhone Safari: open the URL, log in, tap **Scan** (tab) → **Open camera** → **Allow**.
  4. Point at a barcode (Nutella or Maggi): it should open the result by itself. Try a product not on OFF
     (must be Caution, never Safe).
  5. Tap **Stop camera** mid-scan, and try with camera access denied (Settings → Safari → Camera → Deny):
     the blocked-camera message shows and manual entry still works.
  6. Airplane mode on `/scan`: "You're offline" and Open camera is disabled; the Emergency button still works.
  7. A Home Screen app installed from an old tunnel URL points to that old URL; open the new URL in Safari instead.
  Simpler alternative: the Vercel site is already HTTPS. Do steps 3–6 there.
- [ ] **Security:** `npm audit` reports a critical advisory for `next` 16.0.0–16.4.0 (we have 16.3.6).
  Upgrading is a dependency change: decide whether to upgrade.
- [x] **Offline check on the laptop:** done by Claude with `next start` + Chromium (Playwright) on 2026-10-03, using a
  seeded card. The real-login parts (steps 1, 2, 6) are covered by the iPhone check. Steps kept for re-testing:
  1. `npm run build && npm start` (the service worker is off in `npm run dev`), open `http://localhost:3000`, log in.
  2. Open `/emergency` once while online and check your card shows, with "Last updated".
  3. DevTools → Application → Service workers: `/serwist/sw.js` is "activated and running".
     Cache storage should contain only `serwist-precache-…` and `next-static`.
  4. DevTools → Network → **Offline**. Reload `/emergency` with a *normal* reload (⌘R): the card still shows.
  5. Still offline, open `/profile`: you get "You're offline" with an **Open emergency card** button.
  6. Back online, Log out, open `/emergency`: "No emergency info saved on this device."
- [x] **Real phone check, iPhone:** passed 2026-10-04 (see Done notes).
- [ ] **Real phone check, Android: untested.** Run it if anyone gets an Android phone. A service worker needs HTTPS,
  or `localhost` itself; a LAN IP like `http://192.168…` won't register it:
  - **Android (Chrome), no deploy needed:** plug the phone in by USB with USB debugging on. On the laptop open
    `chrome://inspect/#devices` → Port forwarding → `3000` → `localhost:3000`, then run `npm run build && npm start`.
    On the phone open `http://localhost:3000`.
  - **iPhone (Safari) needs HTTPS:** push the branch and use the Vercel preview URL (the preview needs the Supabase
    env vars). Or use an HTTPS tunnel such as `cloudflared tunnel --url http://localhost:3000` (an extra local tool).
  - Then, on each phone:
    1. Log in with your real account and open the home page once (this syncs the card). Open `/emergency` and check
       your allergies, medications, contact and "Last updated".
    2. Install: Android, Chrome menu → **Install app** (or "Add to Home screen"). iPhone, Safari **Share** →
       **Add to Home Screen** (the blue hint on home and `/emergency` says the same). Check the green "AG" icon.
    3. Open the installed app once while online, then turn on **Airplane mode** and fully close the app.
    4. Open the installed app: you see "You're offline" → tap **Open emergency card** → the card shows.
       Android: long-pressing the icon also offers an "Emergency card" shortcut.
    5. Tap **Call …**: the dialer opens with the right number (cancel the call).
    6. Turn Airplane mode off. Edit something in `/profile`, open `/emergency` and check the change and the new
       "Last updated" time.
    7. Log out → `/emergency` says nothing is saved.
- [x] ~~Restore the paused Supabase project~~ (restored 2026-10-03): Supabase Dashboard →
  project `allergyguard` → **Restore project**. It takes a few minutes. Free-plan projects pause after about a
  week without activity, so expect this again after long breaks.
- [x] ~~Real signup test~~ (done 2026-10-03, verified with SQL):
  1. Check the US-01 dashboard settings are still in place: Authentication → URL Configuration
     (Site URL; Redirect URLs include `http://localhost:3000/**`), Emails → Confirm signup template uses
     `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email&next=/onboarding`, minimum password length 8,
     and **Confirm email turned on**.
  2. `npm run dev`, open `http://localhost:3000/signup`, and sign up with an email address you can read.
  3. Open the confirmation email and tap the link: you should land on `/onboarding`, step 1.
  4. Finish onboarding with at least one allergen.
  5. Tell me the email you used so I can verify the rows with SQL (then delete the account or keep it).
- [x] ~~Fix contacts without a country code, then apply `20261004000000`~~ (done 2026-10-04).
- [x] ~~Fill in `.env.local`~~: done; values set and the file is git-ignored.
- [x] ~~US-01 migration~~: already applied and registered as version `20260924000000`. Do **not** `db push` it again.
- [x] ~~Link the Supabase CLI~~: linked to `vwnwevrwoitvnsspudqe`; `20260925000000` applied with `db push`.
- [x] ~~Test real login/logout~~: covered by the US-03 end-to-end run.
