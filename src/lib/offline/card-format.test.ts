import { describe, expect, it } from "vitest";
import type { SavedAllergen } from "@/lib/profile/allergen-selection";
import { formatSyncedAt, orderCards, sortAllergensForCard } from "./card-format";

describe("sortAllergensForCard", () => {
  const a = (id: string, severity: SavedAllergen["severity"]): SavedAllergen => ({
    id,
    kind: "custom",
    name: id,
    severity,
  });

  it("lists severe first, then moderate, mild, and not set, keeping added order within each", () => {
    const sorted = sortAllergensForCard([
      a("mild1", "mild"),
      a("none1", null),
      a("severe1", "severe"),
      a("moderate1", "moderate"),
      a("severe2", "severe"),
    ]);
    expect(sorted.map((x) => x.id)).toEqual(["severe1", "severe2", "moderate1", "mild1", "none1"]);
  });

  it("does not mutate its input", () => {
    const input = [a("x", "mild"), a("y", "severe")];
    sortAllergensForCard(input);
    expect(input.map((x) => x.id)).toEqual(["x", "y"]);
  });
});

describe("formatSyncedAt", () => {
  it("formats the sync time for the given locale and zone", () => {
    expect(formatSyncedAt("2026-10-03T09:30:00.000Z", "en-GB", "Europe/London")).toBe(
      "3 Oct 2026, 10:30",
    );
  });
});

describe("orderCards (Phase 10)", () => {
  const me = { profileId: "me", isSelf: true, position: 0 };
  const kid = { profileId: "kid", isSelf: false, position: 1 };
  const mum = { profileId: "mum", isSelf: false, position: 2 };
  const old = { profileId: "old" }; // saved before Phase 10

  it("the selected person first, then me, then as added", () => {
    expect(orderCards([mum, kid, me], "mum").map((c) => c.profileId)).toEqual(["mum", "me", "kid"]);
    expect(orderCards([mum, kid, me], "kid").map((c) => c.profileId)).toEqual(["kid", "me", "mum"]);
  });

  it("no selection: me first, then as added", () => {
    expect(orderCards([mum, kid, me], null).map((c) => c.profileId)).toEqual(["me", "kid", "mum"]);
  });

  it("a card saved before Phase 10 still shows (last)", () => {
    expect(orderCards([old, kid], null).map((c) => c.profileId)).toEqual(["kid", "old"]);
    expect(orderCards([old], null)).toEqual([old]);
  });
});
