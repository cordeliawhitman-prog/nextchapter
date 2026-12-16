import type { SupabaseClient } from "@supabase/supabase-js";
import { rowToBook } from "@/lib/books/read";
import type { Feedback, Recommendation } from "@/lib/recommend/types";

/**
 * Recommendation storage. Pass the visitor's own Supabase client: row-level
 * security only allows reading and adding recommendations for quiz sessions
 * the visitor owns, and changing only their feedback.
 */
const SELECT = `round, rank, explanation, source, feedback,
  books ( key, title, authors, author_keys, cover_id, first_publish_year, page_count, subjects, description )`;

type Row = {
  round: number;
  rank: number;
  explanation: string;
  source: string;
  feedback: string | null;
  books: (Parameters<typeof rowToBook>[0] & { description: string | null }) | null;
};

/** Every pick for a quiz session (all rounds, including "Not for me"), in the order added. */
export async function readRecommendations(supabase: SupabaseClient, sessionId: string): Promise<Recommendation[]> {
  const { data, error } = await supabase
    .from("recommendations")
    .select(SELECT)
    .eq("session_id", sessionId)
    .order("round")
    .order("rank");
  if (error) throw new Error(`Couldn't load your recommendations: ${error.message}`);
  return (data as unknown as Row[])
    .filter((row) => row.books !== null)
    .map((row) => ({
      round: row.round,
      rank: row.rank,
      book: rowToBook(row.books!),
      description: row.books!.description,
      explanation: row.explanation,
      source: row.source === "ai" ? "ai" : "rules",
      feedback: row.feedback === "more_like_this" || row.feedback === "not_for_me" ? row.feedback : null,
    }));
}

/** Stores picks (Create). Re-saving the same book for a session is ignored, not an error. */
export async function saveRecommendations(
  supabase: SupabaseClient,
  sessionId: string,
  recommendations: Recommendation[],
): Promise<void> {
  const rows = recommendations.map((r) => ({
    session_id: sessionId,
    book_key: r.book.key,
    round: r.round,
    rank: r.rank,
    explanation: r.explanation,
    source: r.source,
  }));
  const { error } = await supabase.from("recommendations").upsert(rows, {
    onConflict: "session_id,book_key",
    ignoreDuplicates: true,
  });
  if (error) throw new Error(`Couldn't save your recommendations: ${error.message}`);
}

/** Records "More like this" or "Not for me" (Update). Null clears it, for Undo. */
export async function setFeedback(
  supabase: SupabaseClient,
  sessionId: string,
  bookKey: string,
  feedback: Feedback | null,
): Promise<void> {
  const { error } = await supabase
    .from("recommendations")
    .update({ feedback })
    .eq("session_id", sessionId)
    .eq("book_key", bookKey);
  if (error) throw new Error(`Couldn't update that pick: ${error.message}`);
}
