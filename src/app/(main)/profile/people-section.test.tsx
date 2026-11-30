// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Person } from "@/lib/profile/people";

const actions = vi.hoisted(() => ({ removePerson: vi.fn(), selectPerson: vi.fn() }));
const offline = vi.hoisted(() => ({ deleteEmergencyCard: vi.fn(), syncEmergencyCard: vi.fn() }));
vi.mock("../people/actions", () => actions);
vi.mock("@/lib/offline/emergency-card", () => offline);
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

import { PeopleSection } from "./people-section";

const me: Person = { id: "11111111-1111-4111-8111-111111111111", name: "Jessica", is_self: true, onboarding_completed_at: "2026-10-01" };
const aarav: Person = { id: "22222222-2222-4222-8222-222222222222", name: "Aarav", is_self: false, onboarding_completed_at: "2026-11-30" };

beforeEach(() => {
  actions.removePerson.mockReset().mockResolvedValue({ ok: true });
  actions.selectPerson.mockReset().mockResolvedValue({ error: null });
  offline.deleteEmergencyCard.mockReset().mockResolvedValue(undefined);
  offline.syncEmergencyCard.mockReset().mockResolvedValue(true);
  window.scrollTo = vi.fn();
});
afterEach(cleanup);

describe("PeopleSection", () => {
  it("lists everyone; you can't be removed; others can be switched to", () => {
    render(<PeopleSection people={[me, aarav]} selectedId={me.id} />);
    const [mine, theirs] = screen.getAllByRole("listitem");
    expect(mine.textContent).toContain("Jessica (you)");
    expect(within(mine).queryByRole("button", { name: "Remove" })).toBeNull();
    expect(within(theirs).getByRole("button", { name: "Remove" })).toBeTruthy();
    expect(within(theirs).getByRole("button", { name: "Switch to Aarav" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add a person" }).getAttribute("href")).toBe("/people/new");
  });

  it("Remove asks for their name; the button works only once it's typed", async () => {
    const user = userEvent.setup();
    render(<PeopleSection people={[me, aarav]} selectedId={me.id} />);
    await user.click(screen.getByRole("button", { name: "Remove" }));
    const group = screen.getByRole("group", { name: "Remove Aarav" });
    expect(group.textContent).toMatch(/deletes Aarav's allergies, emergency contacts, medications and their reminders, scan history/);
    const confirm = within(group).getByRole("button", { name: "Remove Aarav" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    await user.type(within(group).getByLabelText("Type Aarav to confirm"), "Aar");
    expect(confirm.disabled).toBe(true);
    await user.type(within(group).getByLabelText("Type Aarav to confirm"), "av");
    expect(confirm.disabled).toBe(false);

    await user.click(confirm);
    expect(actions.removePerson).toHaveBeenCalledWith(aarav.id, "Aarav");
    // Their offline card goes from this device, then the cards are re-synced.
    expect(offline.deleteEmergencyCard).toHaveBeenCalledWith(aarav.id);
    expect(offline.syncEmergencyCard).toHaveBeenCalled();
    expect(await screen.findByText("Aarav was removed.")).toBeTruthy();
  });

  it("a refused removal shows why and keeps the offline card", async () => {
    actions.removePerson.mockResolvedValue({ ok: false, error: "Something went wrong. Check your connection and try again." });
    const user = userEvent.setup();
    render(<PeopleSection people={[me, aarav]} selectedId={me.id} />);
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.type(screen.getByLabelText("Type Aarav to confirm"), "Aarav");
    await user.click(screen.getByRole("button", { name: "Remove Aarav" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Something went wrong/);
    expect(offline.deleteEmergencyCard).not.toHaveBeenCalled();
  });

  it("Switch to selects them", async () => {
    const user = userEvent.setup();
    render(<PeopleSection people={[me, aarav]} selectedId={me.id} />);
    await user.click(screen.getByRole("button", { name: "Switch to Aarav" }));
    expect(actions.selectPerson).toHaveBeenCalledWith(aarav.id);
  });
});
