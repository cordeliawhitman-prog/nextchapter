import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { cleanFavoriteKeys, loadOrCreateSession } from "@/lib/quiz/session";

/** Minimal stand-in for the Supabase query builder used by session.ts. */
function fakeSupabase(existing: { id: string; answers: unknown; status: string } | null) {
  const rows: { id: string; answers: unknown; status: string }[] = existing ? [existing] : [];
  const insert = vi.fn(() => {
    const row = { id: `new-${insert.mock.calls.length}`, answers: {}, status: "in_progress" };
    rows.push(row);
    return { select: () => ({ single: async () => ({ data: row, error: null }) }) };
  });
  const lookup = {
    eq: () => lookup,
    order: () => lookup,
    limit: () => lookup,
    maybeSingle: async () => {
      await new Promise((r) => setTimeout(r, 5));
      return { data: rows[0] ?? null, error: null };
    },
  };
  const client = {
    from: () => ({ select: () => lookup, insert }),
  } as unknown as SupabaseClient;
  return { client, insert };
}

describe("loadOrCreateSession", () => {
  it("resumes an unfinished session instead of creating one", async () => {
    const { client, insert } = fakeSupabase({
      id: "s1",
      answers: { format: "fiction" },
      status: "in_progress",
    });
    const session = await loadOrCreateSession(client, "user-a");
    expect(session).toEqual({
      id: "s1",
      answers: { format: "fiction" },
      favoriteKeys: [],
      status: "in_progress",
    });
    expect(insert).not.toHaveBeenCalled();
  });

  it("creates exactly one session when called twice at once", async () => {
    const { client, insert } = fakeSupabase(null);
    const [a, b] = await Promise.all([
      loadOrCreateSession(client, "user-b"),
      loadOrCreateSession(client, "user-b"),
    ]);
    expect(a.id).toBe(b.id);
    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("treats malformed stored answers as empty", async () => {
    const { client } = fakeSupabase({ id: "s2", answers: ["not", "an", "object"], status: "in_progress" });
    expect((await loadOrCreateSession(client, "user-c")).answers).toEqual({});
  });
});

describe("cleanFavoriteKeys", () => {
  it("keeps valid unique work keys, at most three", () => {
    expect(
      cleanFavoriteKeys([
        "/works/OL1W",
        "/works/OL1W",
        "not-a-key",
        42,
        "/works/OL2W",
        "/works/OL3W",
        "/works/OL4W",
      ]),
    ).toEqual(["/works/OL1W", "/works/OL2W", "/works/OL3W"]);
    expect(cleanFavoriteKeys(null)).toEqual([]);
  });

  it("is applied when a stored session is loaded", async () => {
    const { client } = fakeSupabase({
      id: "s3",
      answers: {},
      status: "in_progress",
      favorite_book_keys: ["/works/OL9W", "bad"],
    } as never);
    expect((await loadOrCreateSession(client, "user-d")).favoriteKeys).toEqual(["/works/OL9W"]);
  });
});
