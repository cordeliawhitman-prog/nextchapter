import type { SupabaseClient } from "@supabase/supabase-js";

// One in-flight sign-in per client. Without this, two callers at the same
// moment (for example React running an effect twice in development) would
// both see "no session" and create two anonymous users.
const pending = new WeakMap<SupabaseClient, Promise<string>>();

/**
 * Makes sure this browser has a Supabase session, signing in anonymously the
 * first time. No personal information is collected. The session lives in
 * cookies, so the same browser keeps the same anonymous user on later visits.
 * Returns the anonymous user's id.
 */
export function ensureAnonymousSession(supabase: SupabaseClient): Promise<string> {
  const inFlight = pending.get(supabase);
  if (inFlight) return inFlight;

  const attempt = signInIfNeeded(supabase).finally(() => pending.delete(supabase));
  pending.set(supabase, attempt);
  return attempt;
}

async function signInIfNeeded(supabase: SupabaseClient): Promise<string> {
  const { data: existing } = await supabase.auth.getSession();
  if (existing.session?.user) return existing.session.user.id;

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user) {
    throw new Error(
      error?.message.includes("Anonymous sign-ins are disabled")
        ? "Anonymous sign-ins are turned off in Supabase. Enable them under Authentication > Sign In / Providers."
        : `Could not start a session: ${error?.message ?? "unknown error"}`,
    );
  }
  return data.user.id;
}
