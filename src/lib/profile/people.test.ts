import { describe, expect, it } from "vitest";
import { LIMIT_MESSAGE, PEOPLE_LIMIT, pickActive, possessive, removalConfirmed, type Person } from "./people";

const me: Person = { id: "11111111-1111-4111-8111-111111111111", name: "Jessica", is_self: true, onboarding_completed_at: "2026-10-01" };
const aarav: Person = { id: "22222222-2222-4222-8222-222222222222", name: "Aarav", is_self: false, onboarding_completed_at: "2026-11-30" };
const mum: Person = { id: "33333333-3333-4333-8333-333333333333", name: "Mum", is_self: false, onboarding_completed_at: null };

describe("pickActive: the selected person", () => {
  it("is the person the cookie names, when the user manages them", () => {
    expect(pickActive([me, aarav, mum], aarav.id)).toBe(aarav);
    expect(pickActive([me, aarav, mum], mum.id)).toBe(mum);
  });

  it("falls back to the user themselves (the stored flag, not list order) for no cookie or someone else's id", () => {
    expect(pickActive([aarav, me], null)).toBe(me);
    expect(pickActive([aarav, me], undefined)).toBe(me);
    expect(pickActive([aarav, me], "99999999-9999-4999-8999-999999999999")).toBe(me);
  });

  it("is nobody before onboarding", () => expect(pickActive([], aarav.id)).toBeNull());
});

describe("possessive", () => {
  it("'Your' for the user, the name for anyone else", () => {
    expect(possessive(me)).toBe("Your");
    expect(possessive(aarav)).toBe("Aarav's");
    expect(possessive({ name: " James ", is_self: false })).toBe("James's");
  });
});

describe("removalConfirmed: removing someone needs their name typed", () => {
  it.each([
    ["exact", "Aarav", true],
    ["any case", "aarav", true],
    ["spaces around", "  Aarav ", true],
    ["empty", "", false],
    ["part of it", "Aar", false],
    ["someone else", "Mum", false],
  ])("%s", (_name, typed, ok) => expect(removalConfirmed("Aarav", typed)).toBe(ok));
});

it("the limit is 10 people, and the message says so", () => {
  expect(PEOPLE_LIMIT).toBe(10);
  expect(LIMIT_MESSAGE).toBe("You can manage up to 10 people.");
});
