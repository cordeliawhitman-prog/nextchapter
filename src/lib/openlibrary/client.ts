import "server-only";
import {
  buildSearchQuery,
  OpenLibraryDataError,
  parseSearchResponse,
  SEARCH_FIELDS,
  type BookSummary,
} from "@/lib/openlibrary/parse";
import { AbortedError, createThrottle } from "@/lib/openlibrary/throttle";
import { TtlCache } from "@/lib/openlibrary/ttl-cache";
import { OPEN_LIBRARY_APP_ID } from "@/lib/site";

/**
 * The only code that talks to Open Library. Every request:
 * - identifies the app (no personal details),
 * - waits its turn (at most one start every 400 ms, under Open Library's limit),
 * - gives up after 5 seconds,
 * and repeat searches are answered from memory for an hour.
 */
const BASE_URL = "https://openlibrary.org";
const TIMEOUT_MS = 5000;
const schedule = createThrottle(400);
const searchCache = new TtlCache<BookSummary[]>(60 * 60 * 1000, 300);
// Books recently returned by a search, so choosing one doesn't need a new request.
const recentBooks = new TtlCache<BookSummary>(60 * 60 * 1000, 2000);

export type OpenLibraryErrorKind = "timeout" | "unavailable" | "bad_response" | "cancelled";

export class OpenLibraryError extends Error {
  constructor(
    readonly kind: OpenLibraryErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "OpenLibraryError";
  }
}

async function getJson(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<unknown> {
  const url = new URL(path, BASE_URL);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);

  try {
    return await schedule(async () => {
      const timeout = AbortSignal.timeout(TIMEOUT_MS);
      const response = await fetch(url, {
        headers: { "User-Agent": OPEN_LIBRARY_APP_ID, Accept: "application/json" },
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        cache: "no-store", // our own caches decide what to reuse
      });
      if (!response.ok) {
        throw new OpenLibraryError("unavailable", `Open Library responded with status ${response.status}.`);
      }
      return response.json();
    }, signal);
  } catch (error) {
    if (error instanceof OpenLibraryError) throw error;
    if (signal?.aborted || error instanceof AbortedError) {
      throw new OpenLibraryError("cancelled", "The search was cancelled.");
    }
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new OpenLibraryError("timeout", "Open Library took too long to respond.");
    }
    if (error instanceof SyntaxError) {
      throw new OpenLibraryError("bad_response", "Open Library sent a response we couldn't read.");
    }
    throw new OpenLibraryError("unavailable", "Couldn't reach Open Library.");
  }
}

function remember(books: BookSummary[]): void {
  for (const book of books) recentBooks.set(book.key, book);
}

/** Searches by title or author. Returns up to `limit` unique works. */
export async function searchBooks(query: string, limit = 8, signal?: AbortSignal): Promise<BookSummary[]> {
  const q = buildSearchQuery(query);
  if (!q) return [];
  const cacheKey = `${limit}:${q}`;
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  // Ask for extra results so removing duplicates still leaves `limit` books.
  const raw = await getJson(
    "/search.json",
    { q, fields: SEARCH_FIELDS, limit: String(limit * 2) },
    signal,
  );
  let books: BookSummary[];
  try {
    books = parseSearchResponse(raw, limit);
  } catch (error) {
    if (error instanceof OpenLibraryDataError) throw new OpenLibraryError("bad_response", error.message);
    throw error;
  }
  searchCache.set(cacheKey, books);
  remember(books);
  return books;
}

/**
 * Looks up one work by its key (for example "/works/OL66554W"), using a
 * recent search result when there is one. Returns null if Open Library has
 * no such work.
 */
export async function getBookByKey(key: string, signal?: AbortSignal): Promise<BookSummary | null> {
  const recent = recentBooks.get(key);
  if (recent) return recent;

  const raw = await getJson("/search.json", { q: `key:${key}`, fields: SEARCH_FIELDS, limit: "1" }, signal);
  let books: BookSummary[];
  try {
    books = parseSearchResponse(raw, 1);
  } catch (error) {
    if (error instanceof OpenLibraryDataError) throw new OpenLibraryError("bad_response", error.message);
    throw error;
  }
  const book = books.find((b) => b.key === key) ?? null;
  if (book) remember([book]);
  return book;
}
