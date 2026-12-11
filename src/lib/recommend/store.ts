import type { SupabaseClient } from "@supabase/supabase-js";
import { rowToBook } from "@/lib/books/read";
import type { Recommendation } from "@/lib/recommend/types";

/**
 * Recommendation storage. Pass the visitor's own Supabase client: row-level
 * security only allows reading and adding recommendations for quiz sessions
 * the visitor owns.
 */
const SELECT = `rank, explanation, source,
  books ( key, title, authors, author_keys, cover_id, first_publish_year, page_count, subjects, description )`;

type Row = {
  rank: number;
  explanation: string;
  source: string;
  books: {
    key: string;
    title: string;
    authors: string[] | null;
    author_keys: string[] | null;
    cover_id: number | null;
    first_publish_year: number | null;
    page_count: number | null;
    subjects: string[] | null;
    description: string | null;
  } | null;
};

export async function readRecommendations(
  supabase: SupabaseClient,
  sessionId: string,
  round = 1,
): Promise<Recommendation[]> {
  const { data, error } = await supabase
    .from("recommendations")
    .select(SELECT)
    .eq("session_id", sessionId)
    .eq("round", round)
    .order("rank");
  if (error) throw new Error(`Couldn't load your recommendations: ${error.message}`);
  return (data as unknown as Row[])
    .filter((row) => row.books !== null)
    .map((row) => ({
      rank: row.rank,
      book: rowToBook(row.books!),
      description: row.books!.description,
      explanation: row.explanation,
      source: row.source === "ai" ? "ai" : "rules",
    }));
}

/** Stores picks (Create). Re-saving the same book for a session is ignored, not an error. */
export async function saveRecommendations(
  supabase: SupabaseClient,
  sessionId: string,
  recommendations: Recommendation[],
  round = 1,
): Promise<void> {
  const rows = recommendations.map((r) => ({
    session_id: sessionId,
    book_key: r.book.key,
    round,
    rank: r.rank,
    explanation: r.explanation,
    source: r.source,
  }));
  const { error } = await supabase
    .from("recommendations")
    .upsert(rows, { onConflict: "session_id,book_key", ignoreDuplicates: true });
  if (error) throw new Error(`Couldn't save your recommendations: ${error.message}`);
}
