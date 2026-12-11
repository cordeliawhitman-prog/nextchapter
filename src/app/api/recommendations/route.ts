import { z } from "zod";
import { OPEN_LIBRARY_MESSAGES, type ApiError } from "@/lib/books/api";
import { cacheBooksWithDescriptions } from "@/lib/books/cache";
import { loadBooksByKeys } from "@/lib/books/read";
import { OpenLibraryError } from "@/lib/openlibrary/client";
import { getActiveQuestions } from "@/lib/quiz/questions";
import { cleanFavoriteKeys } from "@/lib/quiz/session";
import { generateRuleBased } from "@/lib/recommend/generate";
import { buildProfile } from "@/lib/recommend/profile";
import { readRecommendations, saveRecommendations } from "@/lib/recommend/store";
import type { RecommendationsResponse } from "@/lib/recommend/types";
import type { Answers } from "@/lib/quiz/engine";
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

  // Row-level security returns nothing if this session belongs to someone else.
  const { data: session, error: sessionError } = await supabase
    .from("quiz_sessions")
    .select("id, answers, favorite_book_keys, status")
    .eq("id", sessionId)
    .maybeSingle();
  if (sessionError) return fail("Couldn't load your quiz. Try again in a moment.", 500);
  if (!session) return fail("That quiz couldn't be found.", 404);
  if (session.status !== "completed") return fail("Finish the quiz first, then we'll find your books.", 409);

  try {
    const [questions, favorites] = await Promise.all([
      getActiveQuestions(),
      loadBooksByKeys(supabase, cleanFavoriteKeys(session.favorite_book_keys)),
    ]);
    const profile = buildProfile(questions, (session.answers ?? {}) as Answers, favorites);
    const skipped = profile.avoid.map((group) => group.label);

    const existing = await readRecommendations(supabase, sessionId);
    if (existing.length > 0) {
      return Response.json({ recommendations: existing, skipped } satisfies RecommendationsResponse);
    }

    const picks = await generateRuleBased(profile);
    if (picks.length === 0) {
      return fail(
        "We couldn't find books on Open Library that fit all of those answers. Try the quiz again with a few more interests, or fewer things to skip.",
        422,
      );
    }
    await cacheBooksWithDescriptions(picks);
    await saveRecommendations(supabase, sessionId, picks);
    const saved = await readRecommendations(supabase, sessionId);
    return Response.json({ recommendations: saved, skipped } satisfies RecommendationsResponse);
  } catch (error) {
    if (error instanceof OpenLibraryError) {
      return fail(OPEN_LIBRARY_MESSAGES[error.kind], error.kind === "timeout" ? 504 : 502);
    }
    console.error("[recommendations]", (error as Error).message);
    return fail("Something went wrong while finding your books. Try again in a moment.", 500);
  }
}
