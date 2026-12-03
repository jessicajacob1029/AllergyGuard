import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));
const jar = vi.hoisted(() => ({ delete: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => jar }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
}));

import { signOut } from "./actions";

beforeEach(() => auth.signOut.mockReset().mockResolvedValue({ error: null }));

describe("signOut", () => {
  it("ends only this device's session, then goes to login", async () => {
    await expect(signOut()).rejects.toMatchObject({ url: "/login?logged_out=1" });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("forgets the selected person (Phase 10), so the next sign-in starts with their own profile", async () => {
    await expect(signOut()).rejects.toMatchObject({ url: "/login?logged_out=1" });
    expect(jar.delete).toHaveBeenCalledWith("ag_person");
  });
});
