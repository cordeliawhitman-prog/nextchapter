import type { SupabaseClient } from "@supabase/supabase-js";
import type { BookSummary } from "@/lib/openlibrary/parse";

type BookRow = {
  key: string;
  title: string;
  authors: string[] | null;
  author_keys: string[] | null;
  cover_id: number | null;
  first_publish_year: number | null;
  page_count: number | null;
  subjects: string[] | null;
};

export function rowToBook(row: BookRow): BookSummary {
  return {
    key: row.key,
    title: row.title,
    authors: row.authors ?? [],
    authorKeys: row.author_keys ?? [],
    coverId: row.cover_id,
    firstPublishYear: row.first_publish_year,
    pageCount: row.page_count,
    subjects: row.subjects ?? [],
  };
}

/**
 * Reads cached books in the order given. Keys with no cached row are left
 * out (the reader can search for them again), never invented.
 */
export async function loadBooksByKeys(supabase: SupabaseClient, keys: string[]): Promise<BookSummary[]> {
  if (keys.length === 0) return [];
  const { data, error } = await supabase
    .from("books")
    .select("key, title, authors, author_keys, cover_id, first_publish_year, page_count, subjects")
    .in("key", keys);
  if (error) throw new Error(`Couldn't load your favorite books: ${error.message}`);
  const byKey = new Map((data as BookRow[]).map((row) => [row.key, rowToBook(row)]));
  return keys.map((key) => byKey.get(key)).filter((book): book is BookSummary => Boolean(book));
}
