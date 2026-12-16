import { z } from "zod";
import { OPEN_LIBRARY_MESSAGES, type ApiError } from "@/lib/books/api";
import { cacheBooksWithDescriptions } from "@/lib/books/cache";
import { OpenLibraryError } from "@/lib/openlibrary/client";
import { WORK_KEY_PATTERN } from "@/lib/openlibrary/parse";
import { generateRefinement } from "@/lib/recommend/generate";
import { loadSessionContext } from "@/lib/recommend/session-context";
import { readRecommendations, saveRecommendations, setFeedback } from "@/lib/recommend/store";
import { MAX_SESSION_BOOKS, type RefineResponse } from "@/lib/recommend/types";
import { getServerSupabase } from "@/lib/supabase/server";

const bodySchema = z.object({
  sessionId: z.uuid(),
  bookKey: z.string().regex(WORK_KEY_PATTERN),
  action: z.enum(["more_like_this", "not_for_me"]),
});
const fail = (error: string, status: number) => Response.json({ error } satisfies ApiError, { status });

/**
 * POST /api/recommendations/refine  { sessionId, bookKey, action }
 * Records "More like this" or "Not for me" on one pick, then adds new picks
 * for the same quiz: up to 3 similar books, or 1 replacement. The quiz
 * answers are never changed, and no book repeats within a quiz.
 */
export async function POST(request: Request) {
  const supabase = await getServerSupabase();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return fail("Your quiz session has ended. Take the quiz again to get new picks.", 401);

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("That request didn't look right. Reload the page and try again.", 400);
  const { sessionId, bookKey, action } = body.data;

  try {
    const context = await loadSessionContext(supabase, sessionId);
    if (!context.ok) return fail(context.error, context.status);

    const shown = await readRecommendations(supabase, sessionId);
    const target = shown.find((r) => r.book.key === bookKey);
    if (!target) return fail("That book isn't one of this quiz's picks.", 404);

    // Record the reader's choice first, so it counts even if no new book is found.
    await setFeedback(supabase, sessionId, bookKey, action);
    target.feedback = action;

    if (shown.length >= MAX_SESSION_BOOKS) {
      return Response.json({
        added: [],
        canRefine: false,
        message: `This quiz has shown ${MAX_SESSION_BOOKS} books, the most it can. Retake the quiz to start fresh.`,
      } satisfies RefineResponse);
    }

    const round = Math.max(...shown.map((r) => r.round)) + 1;
    const picks = (
      await generateRefinement(context.profile, {
        action,
        target: target.book,
        shown,
        round,
      })
    ).slice(0, MAX_SESSION_BOOKS - shown.length);
    if (picks.length > 0) {
      await cacheBooksWithDescriptions(picks);
      await saveRecommendations(supabase, sessionId, picks);
    }
    const all = await readRecommendations(supabase, sessionId);
    const added = all.filter((r) => r.round === round);
    const message =
      added.length > 0
        ? null
        : action === "more_like_this"
          ? `We couldn't find more books like ${target.book.title} that fit your answers. Try another book.`
          : "We couldn't find a new book that fits your answers. Try “More like this” on a book you liked.";
    return Response.json({
      added,
      canRefine: all.length < MAX_SESSION_BOOKS,
      message,
    } satisfies RefineResponse);
  } catch (error) {
    if (error instanceof OpenLibraryError) {
      return fail(OPEN_LIBRARY_MESSAGES[error.kind], error.kind === "timeout" ? 504 : 502);
    }
    console.error("[recommendations/refine]", (error as Error).message);
    return fail("Something went wrong while finding more books. Try again in a moment.", 500);
  }
}
