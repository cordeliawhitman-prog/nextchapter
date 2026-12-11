/**
 * Turns raw Open Library responses into clean book records. Pure functions
 * (no network), tested against a saved real response. Records only ever
 * contain what Open Library returned: missing data stays null or empty and is
 * never filled in with guesses.
 */
import { z } from "zod";

export const WORK_KEY_PATTERN = /^\/works\/OL[0-9]+W$/;

/** A verified Open Library work, as stored in the books table and shown in the UI. */
export type BookSummary = {
  key: string;
  title: string;
  authors: string[];
  authorKeys: string[];
  coverId: number | null;
  firstPublishYear: number | null;
  pageCount: number | null;
  subjects: string[];
};

/** Fields requested from search.json; keep in sync with searchDocSchema. */
export const SEARCH_FIELDS = [
  "key",
  "title",
  "author_name",
  "author_key",
  "cover_i",
  "first_publish_year",
  "number_of_pages_median",
  "subject",
].join(",");

const MAX_SUBJECTS = 25;

// Lenient: a doc with a bad optional field keeps its other data.
const optionalStrings = z.array(z.unknown()).optional().catch(undefined);
const optionalPositiveInt = z.number().int().positive().optional().catch(undefined);

const searchDocSchema = z.object({
  key: z.string().optional().catch(undefined),
  title: z.string().optional().catch(undefined),
  author_name: optionalStrings,
  author_key: optionalStrings,
  cover_i: optionalPositiveInt,
  first_publish_year: z.number().int().optional().catch(undefined),
  number_of_pages_median: optionalPositiveInt,
  subject: optionalStrings,
});

const searchResponseSchema = z.object({ docs: z.array(z.unknown()) });

export class OpenLibraryDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenLibraryDataError";
  }
}

function cleanStrings(values: unknown[] | undefined): string[] {
  if (!values) return [];
  return values
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter(Boolean);
}

function uniqueCaseInsensitive(values: string[]): string[] {
  const seen = new Set<string>();
  return values.filter((v) => {
    const k = v.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Lowercase, no accents, punctuation or extra spaces; for duplicate detection. */
export function normalizeText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Converts one search result; returns null if it isn't a usable work. */
export function parseSearchDoc(raw: unknown): BookSummary | null {
  const parsed = searchDocSchema.safeParse(raw);
  if (!parsed.success) return null;
  const doc = parsed.data;
  const title = doc.title?.trim();
  if (!doc.key || !WORK_KEY_PATTERN.test(doc.key) || !title) return null;

  const year = doc.first_publish_year;
  return {
    key: doc.key,
    title,
    authors: cleanStrings(doc.author_name),
    authorKeys: cleanStrings(doc.author_key),
    coverId: doc.cover_i ?? null,
    firstPublishYear: year !== undefined && year > 0 && year <= new Date().getFullYear() + 1 ? year : null,
    pageCount: doc.number_of_pages_median ?? null,
    subjects: uniqueCaseInsensitive(cleanStrings(doc.subject)).slice(0, MAX_SUBJECTS),
  };
}

/**
 * Converts a search.json response into unique works, in Open Library's
 * relevance order. Duplicates (same work key, or same title and first author
 * listed as separate works) keep only the first, most relevant one.
 */
export function parseSearchResponse(raw: unknown, limit: number): BookSummary[] {
  const parsed = searchResponseSchema.safeParse(raw);
  if (!parsed.success) throw new OpenLibraryDataError("Open Library sent an unexpected search response.");

  const results: BookSummary[] = [];
  const seenKeys = new Set<string>();
  const seenTitles = new Set<string>();
  for (const rawDoc of parsed.data.docs) {
    const book = parseSearchDoc(rawDoc);
    if (!book || seenKeys.has(book.key)) continue;
    const titleAuthor = `${normalizeText(book.title)}|${normalizeText(book.authors[0] ?? "")}`;
    if (seenTitles.has(titleAuthor)) continue;
    seenKeys.add(book.key);
    seenTitles.add(titleAuthor);
    results.push(book);
    if (results.length >= limit) break;
  }
  return results;
}

/** Open Library descriptions are either a string or { value: string }. */
export function parseDescription(raw: unknown): string | null {
  const value =
    typeof raw === "string"
      ? raw
      : raw && typeof raw === "object" && "value" in raw && typeof raw.value === "string"
        ? raw.value
        : null;
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function isWorkKey(value: unknown): value is string {
  return typeof value === "string" && WORK_KEY_PATTERN.test(value);
}

export type CoverSize = "S" | "M" | "L";

export function coverUrl(coverId: number, size: CoverSize = "M"): string {
  // default=false makes a missing cover return 404 (so we show a placeholder) instead of a blank image.
  return `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg?default=false`;
}

export function workUrl(key: string): string {
  return `https://openlibrary.org${key}`;
}

/**
 * Builds the search.json query from what the reader typed. Characters that
 * Open Library treats as search syntax are removed (so typing a quote or
 * colon can't break the search), and the last word gets a wildcard so results
 * appear while a word is still being typed ("toni morr" finds Toni Morrison).
 */
export function buildSearchQuery(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/[+\-&|!(){}[\]^"~*?:\/]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "";
  const last = words[words.length - 1];
  if (last.length >= 2 && /^[\p{L}\p{N}']+$/u.test(last)) words[words.length - 1] = `${last}*`;
  return words.join(" ");
}
