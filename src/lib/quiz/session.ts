import type { SupabaseClient } from "@supabase/supabase-js";
import type { Answers } from "@/lib/quiz/engine";

/**
 * Quiz session storage in Supabase. Row-level security limits every query
 * to the signed-in anonymous user's own rows, so no user_id filter is needed
 * for safety (the filter below just makes intent clear).
 */
export type QuizSession = {
  id: string;
  answers: Answers;
  status: "in_progress" | "completed";
};

const COLUMNS = "id, answers, status";

function toSession(row: { id: string; answers: unknown; status: string }): QuizSession {
  const answers =
    row.answers && typeof row.answers === "object" && !Array.isArray(row.answers)
      ? (row.answers as Answers)
      : {};
  return { id: row.id, answers, status: row.status === "completed" ? "completed" : "in_progress" };
}

// One in-flight load per user, so two simultaneous callers (for example React
// running an effect twice in development) can't each create a session.
const pendingLoads = new Map<string, Promise<QuizSession>>();

/** Resumes this user's latest unfinished quiz, or starts a new one (Create/Read). */
export function loadOrCreateSession(supabase: SupabaseClient, userId: string): Promise<QuizSession> {
  const inFlight = pendingLoads.get(userId);
  if (inFlight) return inFlight;
  const attempt = findOrCreate(supabase, userId).finally(() => pendingLoads.delete(userId));
  pendingLoads.set(userId, attempt);
  return attempt;
}

async function findOrCreate(supabase: SupabaseClient, userId: string): Promise<QuizSession> {
  const existing = await supabase
    .from("quiz_sessions")
    .select(COLUMNS)
    .eq("user_id", userId)
    .eq("status", "in_progress")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing.error) throw new Error(`Couldn't load your quiz: ${existing.error.message}`);
  if (existing.data) return toSession(existing.data);

  return createSession(supabase);
}

export async function createSession(supabase: SupabaseClient): Promise<QuizSession> {
  const created = await supabase.from("quiz_sessions").insert({ answers: {} }).select(COLUMNS).single();
  if (created.error) throw new Error(`Couldn't start your quiz: ${created.error.message}`);
  return toSession(created.data);
}

/** Saves the current answers (Update). */
export async function saveAnswers(
  supabase: SupabaseClient,
  sessionId: string,
  answers: Answers,
): Promise<void> {
  const { error } = await supabase.from("quiz_sessions").update({ answers }).eq("id", sessionId);
  if (error) throw new Error(`Couldn't save your answers: ${error.message}`);
}

/** Marks the quiz finished (Update). */
export async function completeSession(
  supabase: SupabaseClient,
  sessionId: string,
  answers: Answers,
): Promise<void> {
  const { error } = await supabase
    .from("quiz_sessions")
    .update({ answers, status: "completed" })
    .eq("id", sessionId);
  if (error) throw new Error(`Couldn't finish your quiz: ${error.message}`);
}

/** Starts over: deletes the unfinished session and creates a fresh one (Delete + Create). */
export async function restartSession(
  supabase: SupabaseClient,
  sessionId: string,
): Promise<QuizSession> {
  const { error } = await supabase.from("quiz_sessions").delete().eq("id", sessionId);
  if (error) throw new Error(`Couldn't start over: ${error.message}`);
  return createSession(supabase);
}

// The screen the reader was on, so a refresh returns them to the same place.
const screenKey = (sessionId: string) => `nextchapter:quiz:${sessionId}:screen`;

export function rememberScreen(sessionId: string, screenId: string): void {
  try {
    localStorage.setItem(screenKey(sessionId), screenId);
  } catch {
    // Storage can be unavailable (private mode); resuming falls back to the
    // first unanswered screen.
  }
}

export function recallScreen(sessionId: string): string | null {
  try {
    return localStorage.getItem(screenKey(sessionId));
  } catch {
    return null;
  }
}

export function forgetScreen(sessionId: string): void {
  try {
    localStorage.removeItem(screenKey(sessionId));
  } catch {
    // ignore
  }
}
