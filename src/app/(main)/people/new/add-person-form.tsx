"use client";

import Link from "next/link";
import { useActionState } from "react";
import { fieldErrorClass, inputClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/components/form-styles";
import { InputWithIcon } from "@/components/ui/field";
import { PersonIcon } from "@/components/ui/icons";
import { SectionCard } from "@/components/ui/section-card";
import { NAME_MAX_LENGTH } from "@/lib/profile/validation";
import { addPerson, type PeopleActionState } from "../actions";

const INITIAL: PeopleActionState = { error: null };

export function AddPersonForm() {
  const [state, action, pending] = useActionState(addPerson, INITIAL);
  return (
    <form action={action} className="space-y-4">
      <SectionCard tone="primary" label="Step 1 of 4">
        <label htmlFor="person-name" className={labelClass}>
          Their name
        </label>
        <InputWithIcon icon={<PersonIcon className="size-5" />}>
          <input
            id="person-name"
            name="name"
            type="text"
            required
            maxLength={NAME_MAX_LENGTH}
            autoComplete="off"
            aria-describedby={state.error ? "person-name-error" : "person-name-hint"}
            className={inputClass}
          />
        </InputWithIcon>
        <p id="person-name-hint" className="mt-2 text-sm text-muted">
          Shown on their emergency card. Next: their allergies, an emergency contact and medications.
        </p>
        {state.error && (
          <p id="person-name-error" role="alert" className={fieldErrorClass}>
            {state.error}
          </p>
        )}
      </SectionCard>
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Adding…" : "Continue"}
      </button>
      <Link href="/profile#people" className={secondaryButtonClass}>
        Cancel
      </Link>
    </form>
  );
}
