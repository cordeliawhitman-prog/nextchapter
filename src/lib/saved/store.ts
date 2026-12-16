import type { SupabaseClient } from "@supabase/supabase-js";
import { rowToBook } from "@/lib/books/read";
import type { BookSummary } from "@/lib/openlibrary/parse";

/**
 * Saved books for the current browser's anonymous user. Pass the visitor's own
 * Supabase client: row-level security only shows and changes their own rows.
 */
export type SavedBook = { book: BookSummary; savedAt: string };

const SELECT = `created_at,
  books ( key, title, authors, author_keys, cover_id, first_publish_year, page_count, subjects, description )`;

type Row = {
  created_at: string;
  books: Parameters<typeof rowToBook>[0] | null;
};

/** Read: newest first. */
export async function listSaved(supabase: SupabaseClient): Promise<SavedBook[]> {
  const { data, error } = await supabase.from("saved_picks").select(SELECT).order("created_at", { ascending: false });
  if (error) throw new Error(`Couldn't load your saved books: ${error.message}`);
  return (data as unknown as Row[])
    .filter((row) => row.books !== null)
    .map((row) => ({ book: rowToBook(row.books!), savedAt: row.created_at }));
}

/** Just the saved book keys, for marking picks on the results page. */
export async function listSavedKeys(supabase: SupabaseClient): Promise<string[]> {
  const { data, error } = await supabase.from("saved_picks").select("book_key");
  if (error) throw new Error(`Couldn't load your saved books: ${error.message}`);
  return (data as { book_key: string }[]).map((row) => row.book_key);
}

/** Create. Saving a book that's already saved is not an error. */
export async function saveBook(supabase: SupabaseClient, bookKey: string, sessionId: string | null): Promise<void> {
  const { error } = await supabase
    .from("saved_picks")
    .upsert({ book_key: bookKey, session_id: sessionId }, { onConflict: "user_id,book_key", ignoreDuplicates: true });
  if (error) throw new Error(`Couldn't save that book: ${error.message}`);
}

/** Delete one saved book. */
export async function removeSaved(supabase: SupabaseClient, bookKey: string): Promise<void> {
  const { error } = await supabase.from("saved_picks").delete().eq("book_key", bookKey);
  if (error) throw new Error(`Couldn't remove that book: ${error.message}`);
}
