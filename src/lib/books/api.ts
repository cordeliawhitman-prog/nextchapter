/**
 * Shared shapes and messages for the /api/books routes, used by both the
 * server routes and the browser code that calls them.
 */
import { z } from "zod";
import type { BookSummary } from "@/lib/openlibrary/parse";
import { WORK_KEY_PATTERN } from "@/lib/openlibrary/parse";

export const SEARCH_MIN_LENGTH = 3;
export const SEARCH_MAX_LENGTH = 100;
export const SEARCH_RESULT_LIMIT = 8;

export const searchQuerySchema = z
  .string()
  .trim()
  .min(SEARCH_MIN_LENGTH, `Type at least ${SEARCH_MIN_LENGTH} characters.`)
  .max(SEARCH_MAX_LENGTH, "That search is too long.");

export const favoriteRequestSchema = z.object({
  key: z.string().regex(WORK_KEY_PATTERN, "That isn't an Open Library work."),
});

export type SearchResponse = { results: BookSummary[] };
export type FavoriteResponse = { book: BookSummary };
export type ApiError = { error: string };

/** Friendly wording for Open Library problems, by error kind. */
export const OPEN_LIBRARY_MESSAGES = {
  timeout: "Open Library is slow to respond right now. Try again in a moment, or skip this step.",
  unavailable: "Book search isn't available right now. Try again in a moment, or skip this step.",
  bad_response: "Open Library sent something unexpected. Try a different search, or skip this step.",
  cancelled: "The search was cancelled.",
} as const;
