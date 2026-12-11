import "server-only";
import type { BookSummary } from "@/lib/openlibrary/parse";
import { getAdminSupabase } from "@/lib/supabase/admin";

/**
 * Saves verified Open Library works to the shared `books` table. Only the
 * server can write there (it uses the secret key), so every row is a book the
 * server itself fetched from Open Library, never data sent by a browser.
 */
function toRow(book: BookSummary) {
  return {
    key: book.key,
    title: book.title,
    authors: book.authors,
    author_keys: book.authorKeys,
    cover_id: book.coverId,
    first_publish_year: book.firstPublishYear,
    subjects: book.subjects,
    page_count: book.pageCount,
    fetched_at: new Date().toISOString(),
  };
}

export async function cacheBooks(books: BookSummary[]): Promise<void> {
  if (books.length === 0) return;
  // Leaves `description` untouched, so a description fetched earlier is kept.
  const { error } = await getAdminSupabase().from("books").upsert(books.map(toRow), { onConflict: "key" });
  if (error) throw new Error(`Couldn't save the book: ${error.message}`);
}

/** Like cacheBooks, but also stores each book's Open Library description (or null). */
export async function cacheBooksWithDescriptions(
  entries: { book: BookSummary; description: string | null }[],
): Promise<void> {
  if (entries.length === 0) return;
  const rows = entries.map(({ book, description }) => ({ ...toRow(book), description }));
  const { error } = await getAdminSupabase().from("books").upsert(rows, { onConflict: "key" });
  if (error) throw new Error(`Couldn't save the recommended books: ${error.message}`);
}
