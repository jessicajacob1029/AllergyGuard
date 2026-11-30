import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { nameFromMetadata } from "@/lib/auth/oauth";
import { APP_NAME } from "@/lib/constants";
import { loadSelectedProfile } from "@/lib/profile/selected-person";
import { resumeStep } from "@/lib/profile/onboarding";
import { createClient } from "@/lib/supabase/server";
import { OnboardingWizard } from "./wizard";

export const metadata: Metadata = {
  title: `Set up your profile · ${APP_NAME}`,
};

export default async function OnboardingPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login?next=/onboarding");

  // The selected person: you on first sign-up, or someone you've just added (Phase 10).
  const { bundle } = await loadSelectedProfile(supabase);
  const forSomeoneElse = bundle !== null && !bundle.profile.is_self;
  const step = resumeStep({
    profile: bundle?.profile ?? null,
    allergenCount: bundle?.allergens.length ?? 0,
  });
  if (step === 6) redirect("/");

  return (
    <main className="flex flex-1 flex-col bg-page">
      {forSomeoneElse && (
        <p role="status" className="mx-auto mt-4 w-full max-w-sm rounded-[14px] bg-band px-4 py-3 text-[15px] font-bold text-primary-ink desk:max-w-xl">
          You&apos;re setting up {bundle.profile.name}&apos;s profile. Answer for them, not for yourself.
        </p>
      )}
      {/* Google accounts come with a name: start the name step with it (editable). */}
      <OnboardingWizard
        initialStep={step}
        bundle={bundle}
        suggestedName={forSomeoneElse ? "" : nameFromMetadata(data.claims.user_metadata)}
      />
    </main>
  );
}
