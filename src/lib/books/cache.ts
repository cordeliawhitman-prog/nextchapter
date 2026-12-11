import "server-only";
import type { BookSummary } from "@/lib/openlibrary/parse";
import { getAdminSupabase } from "@/lib/supabase/admin";

/**
 * Saves verified Open Library works to the shared `books` table. Only the
 * server can write there (it uses the secret key), so every row is a book the
 * server itself fetched from Open Library, never data sent by a browser.
 */
export async function cacheBooks(books: BookSummary[]): Promise<void> {
  if (books.length === 0) return;
  const rows = books.map((book) => ({
    key: book.key,
    title: book.title,
    authors: book.authors,
    author_keys: book.authorKeys,
    cover_id: book.coverId,
    first_publish_year: book.firstPublishYear,
    subjects: book.subjects,
    page_count: book.pageCount,
    fetched_at: new Date().toISOString(),
  }));
  // Upsert leaves `description` untouched, so a description fetched later is kept.
  const { error } = await getAdminSupabase().from("books").upsert(rows, { onConflict: "key" });
  if (error) throw new Error(`Couldn't save the book: ${error.message}`);
}
