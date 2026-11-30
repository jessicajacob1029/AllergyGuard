import { AppBar } from "@/components/ui/app-bar";
import { BottomTabs } from "@/components/ui/bottom-tabs";
import { loadPeople, pickActive, type Person } from "@/lib/profile/people";
import { readSelectedPersonId } from "@/lib/profile/selected-person";
import { createClient } from "@/lib/supabase/server";

// Every page except /emergency and /~offline. Reading the auth cookies here
// makes these pages render per request; keeping it out of the root layout lets
// /emergency be a static page the service worker precaches.
export default async function MainLayout({ children }: LayoutProps<"/">) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);

  // Phase 10: everyone the user manages, for the person switcher and the
  // offline cards. A failed read only hides the switcher; pages load their own data.
  let people: Person[] = [];
  let selected: Person | null = null;
  if (signedIn) {
    try {
      people = await loadPeople(supabase);
      selected = pickActive(people, await readSelectedPersonId());
    } catch (error) {
      console.error("Could not load people for the header", error);
    }
  }

  return (
    <>
      <AppBar signedIn={signedIn} people={people} selectedId={selected?.id ?? null} />
      {children}
      {signedIn && <BottomTabs />}
    </>
  );
}
