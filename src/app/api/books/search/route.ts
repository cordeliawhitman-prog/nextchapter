import type { NextRequest } from "next/server";
import {
  OPEN_LIBRARY_MESSAGES,
  SEARCH_RESULT_LIMIT,
  searchQuerySchema,
  type ApiError,
  type SearchResponse,
} from "@/lib/books/api";
import { OpenLibraryError, searchBooks } from "@/lib/openlibrary/client";

/**
 * GET /api/books/search?q=...
 * Book search for the favorites question. The browser calls this route
 * instead of Open Library directly, so every request goes through the
 * server's throttle and cache.
 */
export async function GET(request: NextRequest) {
  const query = searchQuerySchema.safeParse(request.nextUrl.searchParams.get("q") ?? "");
  if (!query.success) {
    return Response.json({ error: query.error.issues[0].message } satisfies ApiError, { status: 400 });
  }

  try {
    const results = await searchBooks(query.data, SEARCH_RESULT_LIMIT, request.signal);
    return Response.json({ results } satisfies SearchResponse);
  } catch (error) {
    const kind = error instanceof OpenLibraryError ? error.kind : "unavailable";
    if (kind !== "cancelled") console.warn(`[books/search] ${kind}:`, (error as Error).message);
    const status = kind === "timeout" ? 504 : kind === "cancelled" ? 499 : 502;
    return Response.json({ error: OPEN_LIBRARY_MESSAGES[kind] } satisfies ApiError, { status });
  }
}
