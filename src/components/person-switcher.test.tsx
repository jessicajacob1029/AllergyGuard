// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Person } from "@/lib/profile/people";

const selectPerson = vi.hoisted(() => vi.fn());
vi.mock("@/app/(main)/people/actions", () => ({ selectPerson }));
vi.mock("@/components/emergency-card-sync", () => ({ EmergencyCardSync: () => null }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

import { AppBar } from "@/components/ui/app-bar";
import { PersonSwitcher } from "./person-switcher";

const me: Person = { id: "11111111-1111-4111-8111-111111111111", name: "Jessica", is_self: true, onboarding_completed_at: "2026-10-01" };
const aarav: Person = { id: "22222222-2222-4222-8222-222222222222", name: "Aarav", is_self: false, onboarding_completed_at: "2026-11-30" };

beforeEach(() => selectPerson.mockReset().mockResolvedValue({ error: null }));
afterEach(cleanup);

describe("PersonSwitcher", () => {
  it("says who the app is checking for, and switches with one tap", async () => {
    const user = userEvent.setup();
    render(<PersonSwitcher people={[me, aarav]} selectedId={me.id} />);
    const toggle = screen.getByRole("button", { name: /For Jessica/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    await user.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: /Jessica/, current: true })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add a person" }).getAttribute("href")).toBe("/people/new");
    expect(screen.getByRole("link", { name: "Manage people" }).getAttribute("href")).toBe("/profile#people");

    await user.click(screen.getByRole("button", { name: /^Aarav/ }));
    expect(selectPerson).toHaveBeenCalledWith(aarav.id);
  });

  it("shows an error and stays open if the switch fails", async () => {
    selectPerson.mockResolvedValue({ error: "That person isn't on your account any more. Reload the page." });
    const user = userEvent.setup();
    render(<PersonSwitcher people={[me, aarav]} selectedId={me.id} />);
    await user.click(screen.getByRole("button", { name: /For Jessica/ }));
    await user.click(screen.getByRole("button", { name: /^Aarav/ }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/isn't on your account/);
  });

  it("hides Add a person at 10 people", async () => {
    const user = userEvent.setup();
    const ten = Array.from({ length: 10 }, (_, i) => ({ ...aarav, id: `id-${i}`, name: `P${i}`, is_self: i === 0 }));
    render(<PersonSwitcher people={ten} selectedId="id-0" />);
    await user.click(screen.getByRole("button", { name: /For P0/ }));
    expect(screen.queryByRole("link", { name: "Add a person" })).toBeNull();
  });
});

describe("AppBar with people", () => {
  it("one person: no switcher, the header is as before", () => {
    render(<AppBar signedIn people={[me]} selectedId={me.id} />);
    expect(screen.queryByRole("button", { name: /For / })).toBeNull();
    expect(screen.getByRole("link", { name: "Emergency" }).getAttribute("href")).toBe("/emergency");
  });

  it("two or more: the switcher sits beside the red Emergency button, which stays a plain link", () => {
    render(<AppBar signedIn people={[me, aarav]} selectedId={aarav.id} />);
    expect(screen.getByRole("button", { name: /For Aarav/ })).toBeTruthy();
    const emergency = screen.getByRole("link", { name: "Emergency" });
    expect(emergency.getAttribute("href")).toBe("/emergency");
    expect(emergency.className).toContain("bg-emergency");
  });
});
