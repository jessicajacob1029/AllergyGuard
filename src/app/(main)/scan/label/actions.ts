"use server";

import { redirect } from "next/navigation";
import { checkLabelText, parseLabelCheckInput, SAVE_FAILED } from "@/lib/ocr/check-label";
import { toLabelScanInsert, toPasteScanInsert } from "@/lib/products/scan-record";
import { loadSelectedProfile } from "@/lib/profile/selected-person";
import { createClient } from "@/lib/supabase/server";

export type CheckLabelResult = { error: string };

/**
 * Checks the text from a label photo or pasted text with checkAllergens()
 * (via checkLabelText), saves the snapshot and opens the result. It receives
 * only text (and the photo's confidence); a photo never leaves the phone.
 */
export async function checkLabel(value: unknown): Promise<CheckLabelResult> {
  const parsed = parseLabelCheckInput(value);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login?next=/scan/label");

  // Phase 10: the selected person's allergies, and the scan is saved for them.
  const { bundle } = await loadSelectedProfile(supabase);
  if (!bundle || bundle.profile.onboarding_completed_at === null) redirect("/onboarding");

  const { input } = parsed;
  const result = checkLabelText(input, bundle.allergens);
  const profileId = bundle.profile.id;
  const row =
    input.source === "photo"
      ? toLabelScanInsert({
          profileId,
          text: input.text,
          ocrText: input.ocrText,
          ocrConfidence: input.ocrConfidence,
          textChecked: input.textChecked,
          result,
        })
      : toPasteScanInsert({ profileId, text: input.text, result });
  const { data: saved, error } = await supabase.from("scans").insert(row).select("id").single();
  if (error || !saved) {
    console.error("Could not save label scan", error);
    return { error: SAVE_FAILED };
  }
  redirect(`/scans/${saved.id}`);
}
