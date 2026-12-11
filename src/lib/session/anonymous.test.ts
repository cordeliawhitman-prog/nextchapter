import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { ensureAnonymousSession } from "@/lib/session/anonymous";

function fakeClient(options: { existingUserId?: string; signInError?: string } = {}) {
  let userId = options.existingUserId;
  const signInAnonymously = vi.fn(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (options.signInError) return { data: { user: null }, error: { message: options.signInError } };
    userId = `anon-${signInAnonymously.mock.calls.length}`;
    return { data: { user: { id: userId } }, error: null };
  });
  const getSession = vi.fn(async () => ({
    data: { session: userId ? { user: { id: userId } } : null },
  }));
  const client = { auth: { getSession, signInAnonymously } } as unknown as SupabaseClient;
  return { client, signInAnonymously };
}

describe("ensureAnonymousSession", () => {
  it("reuses an existing session without signing in again", async () => {
    const { client, signInAnonymously } = fakeClient({ existingUserId: "returning-user" });
    await expect(ensureAnonymousSession(client)).resolves.toBe("returning-user");
    expect(signInAnonymously).not.toHaveBeenCalled();
  });

  it("creates only one anonymous user when called twice at once", async () => {
    const { client, signInAnonymously } = fakeClient();
    const [first, second] = await Promise.all([
      ensureAnonymousSession(client),
      ensureAnonymousSession(client),
    ]);
    expect(first).toBe(second);
    expect(signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it("explains how to fix disabled anonymous sign-ins", async () => {
    const { client } = fakeClient({ signInError: "Anonymous sign-ins are disabled" });
    await expect(ensureAnonymousSession(client)).rejects.toThrow(/Sign In \/ Providers/);
  });

  it("can try again after a failure", async () => {
    const { client, signInAnonymously } = fakeClient({ signInError: "network down" });
    await expect(ensureAnonymousSession(client)).rejects.toThrow(/network down/);
    await expect(ensureAnonymousSession(client)).rejects.toThrow();
    expect(signInAnonymously).toHaveBeenCalledTimes(2);
  });
});
