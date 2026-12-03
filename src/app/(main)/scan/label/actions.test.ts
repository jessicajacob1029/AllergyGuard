import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileBundle } from "@/lib/profile/types";

// Phase 10: a label check uses the SELECTED person's allergies and is saved for them.
const inserted = vi.hoisted(() => [] as Record<string, unknown>[]);
const selected = vi.hoisted(() => ({ bundle: null as ProfileBundle | null }));

vi.mock("@/lib/profile/selected-person", () => ({
  loadSelectedProfile: async () => ({ bundle: selected.bundle, people: [] }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "u1" } } }) },
    from: () => ({
      insert: (row: Record<string, unknown>) => {
        inserted.push(row);
        return { select: () => ({ single: async () => ({ data: { id: "scan-1" }, error: null }) }) };
      },
    }),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
}));

import { checkLabel } from "./actions";

const person = (id: string, name: string, is_self: boolean, allergens: ProfileBundle["allergens"]): ProfileBundle => ({
  profile: {
    id,
    name,
    is_self,
    disclaimer_accepted_at: "2026-11-01T00:00:00Z",
    onboarding_step: 6,
    onboarding_completed_at: "2026-11-01T00:00:00Z",
  },
  allergens,
  primaryContact: null,
  medications: [],
});
const ME = person("p-me", "Jessica", true, [{ id: "a1", kind: "predefined", code: "peanut", severity: "severe" }]);
const AARAV = person("p-kid", "Aarav", false, [{ id: "a2", kind: "predefined", code: "milk", severity: "severe" }]);

const paste = (text: string) => ({ source: "paste", text });

beforeEach(() => {
  inserted.length = 0;
});

describe("checkLabel: the selected person (Phase 10)", () => {
  it("checks against the selected person's allergies and saves the scan for them", async () => {
    selected.bundle = AARAV;
    await expect(checkLabel(paste("Ingredients: sugar, whey powder, salt"))).rejects.toMatchObject({ url: "/scans/scan-1" });
    expect(inserted[0]).toMatchObject({ profile_id: "p-kid", input: "paste", verdict: "unsafe" });
  });

  it("the same text is Safe for someone without that allergy", async () => {
    selected.bundle = ME;
    await expect(checkLabel(paste("Ingredients: sugar, whey powder, salt"))).rejects.toMatchObject({ url: "/scans/scan-1" });
    expect(inserted[0]).toMatchObject({ profile_id: "p-me", verdict: "safe" });
  });

  it("a photo check is saved for the selected person too", async () => {
    selected.bundle = AARAV;
    const text = "Ingredients: sugar, milk solids";
    await expect(
      checkLabel({ source: "photo", text, ocrText: text, ocrConfidence: 92, textChecked: false }),
    ).rejects.toMatchObject({ url: "/scans/scan-1" });
    expect(inserted[0]).toMatchObject({ profile_id: "p-kid", input: "photo", verdict: "unsafe" });
  });

  it("someone whose setup isn't finished is sent to finish it", async () => {
    selected.bundle = { ...AARAV, profile: { ...AARAV.profile, onboarding_completed_at: null, onboarding_step: 3 } };
    await expect(checkLabel(paste("Ingredients: sugar, salt, rice"))).rejects.toMatchObject({ url: "/onboarding" });
    expect(inserted).toEqual([]);
  });
});
