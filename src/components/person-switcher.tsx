"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { selectPerson } from "@/app/(main)/people/actions";
import { ChevronRightIcon, PersonIcon } from "@/components/ui/icons";
import { PEOPLE_LIMIT, type Person } from "@/lib/profile/people";

/**
 * "For Aarav ▾" in the top bar (Phase 10): who the app is checking for. Only
 * shown when the user manages two or more people. Choosing someone is one tap;
 * the page reloads its data for them.
 */
export function PersonSwitcher({ people, selectedId }: { people: readonly Person[]; selectedId: string | null }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const selected = people.find((p) => p.id === selectedId) ?? people.find((p) => p.is_self) ?? people[0];

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function choose(person: Person) {
    setError(null);
    if (person.id === selected?.id) {
      setOpen(false);
      return;
    }
    startTransition(async () => {
      const result = await selectPerson(person.id);
      if (result.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
    });
  }

  if (!selected) return null;

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 max-w-[10.5rem] items-center gap-1 rounded-[12px] border border-ink/15 bg-white/75 pl-3 pr-2 text-[13px] font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span className="truncate">
          <span className="font-semibold text-muted">For</span> {selected.name}
        </span>
        <ChevronRightIcon className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? "-rotate-90" : "rotate-90"}`} />
      </button>

      {open && (
        <div
          id={menuId}
          className="glass absolute right-0 top-[52px] z-30 w-[min(18rem,calc(100vw-2rem))] rounded-card p-2 shadow-[0_16px_40px_rgb(31_27_36/0.18)]"
        >
          <p className="eyebrow px-3 pb-1 pt-2">Checking for</p>
          <ul aria-label="People you manage">
            {people.map((person) => {
              const current = person.id === selected.id;
              return (
                <li key={person.id}>
                  <button
                    type="button"
                    onClick={() => choose(person)}
                    disabled={pending}
                    aria-current={current ? "true" : undefined}
                    className={`flex min-h-11 w-full items-center gap-2.5 rounded-[12px] px-3 text-left text-[15px] font-bold disabled:opacity-60 ${
                      current ? "bg-band text-primary-ink" : "text-ink hover:bg-white/70"
                    }`}
                  >
                    <PersonIcon className="size-5 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{person.name}</span>
                    {person.is_self && <span className="text-xs font-semibold text-muted">You</span>}
                    {!person.is_self && person.onboarding_completed_at === null && (
                      <span className="text-xs font-semibold text-muted">Not finished</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {error && (
            <p role="alert" className="px-3 py-2 text-sm font-semibold text-unsafe-ink">
              {error}
            </p>
          )}
          <div className="mt-1 border-t border-line pt-1">
            {people.length < PEOPLE_LIMIT && (
              <Link
                href="/people/new"
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-[12px] px-3 text-[15px] font-bold text-primary-ink hover:bg-white/70"
              >
                Add a person
              </Link>
            )}
            <Link
              href="/profile#people"
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center rounded-[12px] px-3 text-[15px] font-bold text-primary-ink hover:bg-white/70"
            >
              Manage people
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
