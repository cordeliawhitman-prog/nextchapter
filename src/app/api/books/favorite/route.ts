import {
  favoriteRequestSchema,
  OPEN_LIBRARY_MESSAGES,
  type ApiError,
  type FavoriteResponse,
} from "@/lib/books/api";
import { cacheBooks } from "@/lib/books/cache";
import { getBookByKey, OpenLibraryError } from "@/lib/openlibrary/client";
import { getServerSupabase } from "@/lib/supabase/server";

const fail = (error: string, status: number) => Response.json({ error } satisfies ApiError, { status });

/**
 * POST /api/books/favorite  { "key": "/works/OL66554W" }
 * Called when a reader chooses a favorite. The browser sends only the work
 * key; the server confirms the book with Open Library and saves the verified
 * details to the books cache. Book details from the browser are never trusted.
 */
export async function POST(request: Request) {
  const supabase = await getServerSupabase();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return fail("Your quiz session has ended. Reload the page to continue.", 401);

  const body = favoriteRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("That isn't an Open Library book.", 400);

  try {
    const book = await getBookByKey(body.data.key, request.signal);
    if (!book) return fail("Open Library doesn't have that book anymore. Try searching again.", 404);
    await cacheBooks([book]);
    return Response.json({ book } satisfies FavoriteResponse);
  } catch (error) {
    if (error instanceof OpenLibraryError) {
      const status = error.kind === "timeout" ? 504 : 502;
      return fail(OPEN_LIBRARY_MESSAGES[error.kind], status);
    }
    console.error("[books/favorite]", (error as Error).message);
    return fail("Couldn't add that book. Try again, or skip this step.", 500);
  }
}
