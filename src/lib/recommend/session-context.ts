import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadBooksByKeys } from "@/lib/books/read";
import type { Answers } from "@/lib/quiz/engine";
import { getActiveQuestions } from "@/lib/quiz/questions";
import { cleanFavoriteKeys } from "@/lib/quiz/session";
import { buildProfile, type Profile } from "@/lib/recommend/profile";

export type SessionContext =
  { ok: true; profile: Profile; skipped: string[] } | { ok: false; status: number; error: string };

/**
 * Loads a finished quiz as the visitor (row-level security hides other
 * people's sessions) and turns its saved answers into a reader profile.
 * Refinements always start from these original answers.
 */
export async function loadSessionContext(supabase: SupabaseClient, sessionId: string): Promise<SessionContext> {
  const { data: session, error } = await supabase
    .from("quiz_sessions")
    .select("id, answers, favorite_book_keys, status")
    .eq("id", sessionId)
    .maybeSingle();
  if (error)
    return {
      ok: false,
      status: 500,
      error: "Couldn't load your quiz. Try again in a moment.",
    };
  if (!session) return { ok: false, status: 404, error: "That quiz couldn't be found." };
  if (session.status !== "completed") {
    return {
      ok: false,
      status: 409,
      error: "Finish the quiz first, then we'll find your books.",
    };
  }

  const [questions, favorites] = await Promise.all([
    getActiveQuestions(),
    loadBooksByKeys(supabase, cleanFavoriteKeys(session.favorite_book_keys)),
  ]);
  const profile = buildProfile(questions, (session.answers ?? {}) as Answers, favorites);
  return {
    ok: true,
    profile,
    skipped: profile.avoid.map((group) => group.label),
  };
}
