import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { APP_NAME } from "@/lib/constants";
import { loadUnseenAlerts } from "@/lib/products/product-alerts";
import { loadScansWithCurrentVerdict } from "@/lib/products/scan-history";
import { parseVerdictFilter } from "@/lib/products/scan-list";
import { loadSelectedProfile } from "@/lib/profile/selected-person";
import { createClient } from "@/lib/supabase/server";
import { SCAN_HISTORY_LIMIT, ScanHistoryView } from "./scan-history-view";

export const metadata: Metadata = { title: `Scan history · ${APP_NAME}` };

export default async function ScanHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ verdict?: string | string[] }>;
}) {
  const verdict = parseVerdictFilter((await searchParams).verdict);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect(verdict ? `/login?next=${encodeURIComponent(`/scans?verdict=${verdict}`)}` : "/login?next=/scans");

  const { bundle } = await loadSelectedProfile(supabase);
  if (!bundle || bundle.profile.onboarding_completed_at === null) redirect("/onboarding");

  // RLS limits rows to the user's own profiles; the profile filter picks this one.
  // Filters use today's verdict (re-checked when allergies changed since), so
  // they're applied after loading a wider window of the latest scans.
  const [scans, alerts] = await Promise.all([
    loadScansWithCurrentVerdict(supabase, bundle.profile.id, { verdict, limit: SCAN_HISTORY_LIMIT, scanWindow: 300 }),
    loadUnseenAlerts(supabase, bundle.profile.id),
  ]);
  return <ScanHistoryView scans={scans} verdict={verdict} alerts={alerts} />;
}
