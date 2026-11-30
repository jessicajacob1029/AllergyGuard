"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { emergencyButtonClass, inputClass, labelClass, secondaryButtonClass, tertiaryButtonClass } from "@/components/form-styles";
import { deleteEmergencyCard, syncEmergencyCard } from "@/lib/offline/emergency-card";
import { LIMIT_MESSAGE, PEOPLE_LIMIT, removalConfirmed, type Person } from "@/lib/profile/people";
import { createClient } from "@/lib/supabase/client";
import { removePerson, selectPerson } from "../people/actions";
import { Section } from "./section";

/**
 * "People you manage" on /profile (Phase 10): everyone on the account, with
 * Switch, Remove (not for yourself) and Add a person.
 */
export function PeopleSection({ people, selectedId }: { people: readonly Person[]; selectedId: string }) {
  const [removing, setRemoving] = useState<Person | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function switchTo(person: Person) {
    setError(null);
    setStatus(null);
    startTransition(async () => {
      const result = await selectPerson(person.id);
      if (result.error) setError(result.error);
      else window.scrollTo({ top: 0 });
    });
  }

  return (
    <Section
      id="people"
      title="People you manage"
      description="Check food and keep an emergency card for family members or people you care for."
      status={status}
      error={error}
    >
      <ul className="space-y-2">
        {people.map((person) => (
          <li key={person.id} className="rounded-[14px] border border-line bg-white/60 p-3">
            <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2">
              <span className="min-w-0 flex-1 text-base font-bold text-ink">
                {person.name}
                {person.is_self && <span className="font-semibold text-muted"> (you)</span>}
                {!person.is_self && person.onboarding_completed_at === null && (
                  <span className="block text-sm font-semibold text-muted">Setup not finished</span>
                )}
              </span>
              {person.id === selectedId ? (
                <span className="text-sm font-bold text-primary-ink">Showing now</span>
              ) : (
                <button
                  type="button"
                  onClick={() => switchTo(person)}
                  disabled={pending}
                  className="min-h-11 rounded-[12px] px-3 text-sm font-bold text-primary-ink underline underline-offset-2 disabled:opacity-60"
                >
                  Switch to {person.name}
                </button>
              )}
              {!person.is_self && (
                <button
                  type="button"
                  onClick={() => {
                    setRemoving(person);
                    setError(null);
                    setStatus(null);
                  }}
                  disabled={pending}
                  className="min-h-11 rounded-[12px] px-3 text-sm font-bold text-unsafe-ink underline underline-offset-2 disabled:opacity-60"
                >
                  Remove
                </button>
              )}
            </div>
            {removing?.id === person.id && (
              <RemoveConfirm
                person={person}
                onCancel={() => setRemoving(null)}
                onRemoved={() => {
                  setRemoving(null);
                  setStatus(`${person.name} was removed.`);
                }}
              />
            )}
          </li>
        ))}
      </ul>
      {people.length < PEOPLE_LIMIT ? (
        <Link href="/people/new" className={secondaryButtonClass}>
          Add a person
        </Link>
      ) : (
        <p className="text-sm font-bold text-muted">{LIMIT_MESSAGE}</p>
      )}
    </Section>
  );
}

/** Removing someone deletes everything of theirs, so their name must be typed first. */
function RemoveConfirm({ person, onCancel, onRemoved }: { person: Person; onCancel: () => void; onRemoved: () => void }) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputId = useId();
  const confirmed = removalConfirmed(person.name, typed);

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await removePerson(person.id, typed);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Their offline card goes from this device now; the full sync also tidies the rest.
      try {
        await deleteEmergencyCard(person.id);
      } catch (e) {
        console.error("Could not remove the offline card", e);
      }
      await syncEmergencyCard(createClient());
      onRemoved();
    });
  }

  return (
    <div role="group" aria-label={`Remove ${person.name}`} className="mt-3 space-y-3 rounded-[12px] border-2 border-[#b82222] bg-[#fff3f1] p-4">
      <p className="text-[15px] font-bold text-[#7b1515]">Remove {person.name}?</p>
      <p className="text-sm text-[#5b2020]">
        This deletes {person.name}&apos;s allergies, emergency contacts, medications and their reminders, scan history,
        diary and emergency card, on every device. It can&apos;t be undone.
      </p>
      <div>
        <label htmlFor={inputId} className={labelClass}>
          Type {person.name} to confirm
        </label>
        <input
          id={inputId}
          type="text"
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          className={inputClass}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-unsafe-ink">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={onCancel} disabled={pending} className={tertiaryButtonClass}>
          Cancel
        </button>
        <button type="button" onClick={remove} disabled={!confirmed || pending} className={emergencyButtonClass}>
          {pending ? "Removing…" : `Remove ${person.name}`}
        </button>
      </div>
    </div>
  );
}
