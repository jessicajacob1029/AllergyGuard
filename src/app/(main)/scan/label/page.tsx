import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { frameClass } from "@/components/ui/frame";
import { HeaderBand } from "@/components/ui/header-band";
import { APP_NAME } from "@/lib/constants";
import { loadSelectedProfile } from "@/lib/profile/selected-person";
import { createClient } from "@/lib/supabase/server";
import { LabelCapture } from "./label-capture";

export const metadata: Metadata = { title: `Label photo · ${APP_NAME}` };

export default async function LabelPhotoPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login?next=/scan/label");
  const { bundle } = await loadSelectedProfile(supabase);
  if (!bundle || bundle.profile.onboarding_completed_at === null) redirect("/onboarding");

  return (
    <main className="flex flex-1 flex-col">
      <HeaderBand
        eyebrow="Label photo"
        title="Photo of the label"
        subtitle={
          <>
            {/* Phase 10: who this check is for, before taking the photo. */}
            <span data-testid="checking-for" className="block font-bold text-ink">
              For {bundle.profile.name}
              {bundle.profile.is_self ? " (you)" : ""}
            </span>
            Checks an ingredients list against {bundle.profile.is_self ? "your" : `${bundle.profile.name}'s`} allergies.
          </>
        }
      />
      <div className={`${frameClass()} pb-6 desk:pb-12`}>
        <LabelCapture />
      </div>
    </main>
  );
}
