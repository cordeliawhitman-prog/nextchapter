import { z } from "zod";
import { OPEN_LIBRARY_MESSAGES, type ApiError } from "@/lib/books/api";
import { cacheBooksWithDescriptions } from "@/lib/books/cache";
import { OpenLibraryError } from "@/lib/openlibrary/client";
import { generateRecommendations } from "@/lib/recommend/generate";
import { loadSessionContext } from "@/lib/recommend/session-context";
import { readRecommendations, saveRecommendations } from "@/lib/recommend/store";
import { MAX_SESSION_BOOKS, type RecommendationsResponse } from "@/lib/recommend/types";
import { getServerSupabase } from "@/lib/supabase/server";

const bodySchema = z.object({ sessionId: z.uuid() });
const fail = (error: string, status: number) => Response.json({ error } satisfies ApiError, { status });

/**
 * POST /api/recommendations  { "sessionId": "<uuid>" }
 * Returns the recommendations for a finished quiz, creating them the first
 * time. Everything runs as the visitor (row-level security), except saving
 * verified books to the shared cache, which uses the server's secret key.
 */
export async function POST(request: Request) {
  const supabase = await getServerSupabase();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return fail("Your quiz session has ended. Take the quiz again to get new picks.", 401);

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("That quiz couldn't be found.", 400);
  const { sessionId } = body.data;

  try {
    const context = await loadSessionContext(supabase, sessionId);
    if (!context.ok) return fail(context.error, context.status);
    const { profile, skipped } = context;

    const existing = await readRecommendations(supabase, sessionId);
    if (existing.length > 0) {
      return Response.json({
        recommendations: existing,
        skipped,
        canRefine: existing.length < MAX_SESSION_BOOKS,
      } satisfies RecommendationsResponse);
    }

    const picks = await generateRecommendations(profile);
    if (picks.length === 0) {
      return fail(
        "We couldn't find books on Open Library that fit all of those answers. Try the quiz again with a few more interests, or fewer things to skip.",
        422,
      );
    }
    await cacheBooksWithDescriptions(picks);
    await saveRecommendations(supabase, sessionId, picks);
    const saved = await readRecommendations(supabase, sessionId);
    return Response.json({
      recommendations: saved,
      skipped,
      canRefine: saved.length < MAX_SESSION_BOOKS,
    } satisfies RecommendationsResponse);
  } catch (error) {
    if (error instanceof OpenLibraryError) {
      return fail(OPEN_LIBRARY_MESSAGES[error.kind], error.kind === "timeout" ? 504 : 502);
    }
    console.error("[recommendations]", (error as Error).message);
    return fail("Something went wrong while finding your books. Try again in a moment.", 500);
  }
}
