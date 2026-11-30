import { beforeEach, describe, expect, it, vi } from "vitest";

// A tiny stand-in for the profiles table as the signed-in user sees it (RLS:
// only their own rows). The real rules (limit, "me" can't be deleted) are in
// the database and tested by the migration checks and scripts/rls-two-user.mjs.
type Row = { id: string; name: string; is_self: boolean };
const db = vi.hoisted(() => ({
  rows: [] as Row[],
  deleted: [] as string[],
  inserted: [] as Record<string, unknown>[],
  insertError: null as null | { message: string },
}));
const jar = vi.hoisted(() => ({ value: null as string | null, get: vi.fn(), set: vi.fn(), delete: vi.fn() }));
const revalidatePath = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "ag_person" && jar.value ? { value: jar.value } : undefined),
    set: (name: string, value: string) => {
      jar.set(name, value);
      jar.value = value;
    },
    delete: (name: string) => {
      jar.delete(name);
      jar.value = null;
    },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "u1" } } }) },
    from: () => {
      let op: "select" | "delete" | "insert" = "select";
      let id: string | null = null;
      let row: Record<string, unknown> = {};
      let head = false;
      const q = {
        select: (_cols?: string, opts?: { head?: boolean }) => {
          if (op === "select") head = Boolean(opts?.head);
          return q;
        },
        eq: (_col: string, value: string) => {
          id = value;
          return q;
        },
        delete: () => {
          op = "delete";
          return q;
        },
        insert: (r: Record<string, unknown>) => {
          op = "insert";
          row = r;
          return q;
        },
        maybeSingle: async () => ({ data: db.rows.find((r) => r.id === id) ?? null, error: null }),
        single: async () => {
          if (db.insertError) return { data: null, error: db.insertError };
          const created = { id: "44444444-4444-4444-8444-444444444444", is_self: false, ...row };
          db.inserted.push(created);
          return { data: created, error: null };
        },
        then: (resolve: (v: unknown) => void) => {
          if (op === "delete") {
            const hit = db.rows.filter((r) => r.id === id && !r.is_self);
            db.deleted.push(...hit.map((r) => r.id));
            db.rows = db.rows.filter((r) => !hit.includes(r));
            return resolve({ data: hit.map((r) => ({ id: r.id })), error: null });
          }
          return resolve(head ? { count: db.rows.length, error: null } : { data: db.rows, error: null });
        },
      };
      return q;
    },
  }),
}));

import { addPerson, removePerson, selectPerson } from "./actions";

const ME = "11111111-1111-4111-8111-111111111111";
const AARAV = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  db.rows = [
    { id: ME, name: "Jessica", is_self: true },
    { id: AARAV, name: "Aarav", is_self: false },
  ];
  db.deleted = [];
  db.inserted = [];
  db.insertError = null;
  jar.value = null;
  jar.set.mockClear();
  jar.delete.mockClear();
  revalidatePath.mockClear();
});

describe("selectPerson", () => {
  it("remembers someone the user manages and refreshes the pages", async () => {
    expect(await selectPerson(AARAV)).toEqual({ error: null });
    expect(jar.set).toHaveBeenCalledWith("ag_person", AARAV);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("refuses an id that isn't one of theirs, or isn't an id", async () => {
    expect((await selectPerson("99999999-9999-4999-8999-999999999999")).error).toMatch(/isn't on your account/);
    expect((await selectPerson("not-an-id")).error).toBeTruthy();
    expect(jar.set).not.toHaveBeenCalled();
  });
});

describe("addPerson", () => {
  const form = (name: string) => {
    const f = new FormData();
    f.set("name", name);
    return f;
  };

  it("creates them (disclaimer already accepted by the owner), selects them, and continues setup", async () => {
    await expect(addPerson({ error: null }, form("  Aarav Jr "))).rejects.toMatchObject({ url: "/onboarding" });
    expect(db.inserted[0]).toMatchObject({ name: "Aarav Jr", onboarding_step: 2 });
    expect(db.inserted[0].disclaimer_accepted_at).toEqual(expect.any(String));
    // Never sends is_self: the database decides it.
    expect(db.inserted[0]).not.toHaveProperty("owner_id");
    expect(jar.set).toHaveBeenCalledWith("ag_person", "44444444-4444-4444-8444-444444444444");
  });

  it("needs a name", async () => {
    expect((await addPerson({ error: null }, form("   "))).error).toBeTruthy();
    expect(db.inserted).toEqual([]);
  });

  it("stops at 10 people", async () => {
    db.rows = Array.from({ length: 10 }, (_, i) => ({ id: `${i}`, name: `P${i}`, is_self: i === 0 }));
    expect(await addPerson({ error: null }, form("Eleven"))).toEqual({ error: "You can manage up to 10 people." });
    expect(db.inserted).toEqual([]);
  });

  it("shows the limit message when the database refuses (two adds at once)", async () => {
    db.insertError = { message: "An account can have at most 10 people" };
    expect(await addPerson({ error: null }, form("Eleven"))).toEqual({ error: "You can manage up to 10 people." });
  });
});

describe("removePerson", () => {
  it("removes someone after their name is typed, and forgets them if they were selected", async () => {
    jar.value = AARAV;
    expect(await removePerson(AARAV, "aarav")).toEqual({ ok: true });
    expect(db.deleted).toEqual([AARAV]);
    expect(jar.delete).toHaveBeenCalledWith("ag_person");
  });

  it("keeps the selection when someone else was selected", async () => {
    jar.value = ME;
    expect(await removePerson(AARAV, "Aarav")).toEqual({ ok: true });
    expect(jar.delete).not.toHaveBeenCalled();
  });

  it("refuses without the right name typed", async () => {
    expect(await removePerson(AARAV, "Aar")).toEqual({ ok: false, error: "Type Aarav to confirm." });
    expect(db.deleted).toEqual([]);
  });

  it("can't remove your own profile", async () => {
    expect(await removePerson(ME, "Jessica")).toEqual({ ok: false, error: "You can't remove your own profile." });
    expect(db.deleted).toEqual([]);
  });

  it("refuses someone not on the account", async () => {
    expect((await removePerson("99999999-9999-4999-8999-999999999999", "x")).ok).toBe(false);
  });
});
