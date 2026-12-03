import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HeaderBand } from "@/components/ui/header-band";
import { frameClass } from "@/components/ui/frame";
import { secondaryButtonClass } from "@/components/form-styles";
import { APP_NAME } from "@/lib/constants";
import { LIMIT_MESSAGE, loadPeople, PEOPLE_LIMIT } from "@/lib/profile/people";
import { createClient } from "@/lib/supabase/server";
import { AddPersonForm } from "./add-person-form";

export const metadata: Metadata = { title: `Add a person · ${APP_NAME}` };

// Phase 10: the start of a family or caregiver profile. After the name, the
// usual setup continues (allergies, emergency contact, medications).
export default async function AddPersonPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login?next=/people/new");
  const people = await loadPeople(supabase);
  if (!people.some((p) => p.is_self && p.onboarding_completed_at !== null)) redirect("/onboarding");
  const full = people.length >= PEOPLE_LIMIT;

  return (
    <main className="flex flex-1 flex-col">
      <HeaderBand
        width="narrow"
        eyebrow="Family and caregivers"
        title="Add a person"
        subtitle="Check food and keep an emergency card for someone you look after, like a child or a parent."
      />
      <div className={`${frameClass("narrow")} space-y-4 pb-6 desk:pb-12`}>
        {full ? (
          <>
            <p role="status" className="glass rounded-card p-5 text-[15px] font-bold text-ink">
              {LIMIT_MESSAGE} Remove someone on your profile page to add another.
            </p>
            <Link href="/profile#people" className={secondaryButtonClass}>
              Manage people
            </Link>
          </>
        ) : (
          <AddPersonForm />
        )}
      </div>
    </main>
  );
}
