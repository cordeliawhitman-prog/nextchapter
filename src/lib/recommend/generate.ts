import "server-only";
import { getWorkDescription, OpenLibraryError, searchCandidates } from "@/lib/openlibrary/client";
import { isMostlyLatin, type BookSummary, type Candidate } from "@/lib/openlibrary/parse";
import {
  MIN_PICKS,
  poolCandidates,
  rankCandidates,
  selectPicks,
  type Scored,
  type Steer,
} from "@/lib/recommend/engine";
import { explain } from "@/lib/recommend/explain";
import type { Profile } from "@/lib/recommend/profile";
import { buildFallbackQueries, buildLikeQueries, buildQueries } from "@/lib/recommend/queries";
import { MORE_LIKE_THIS_COUNT, type Feedback, type Recommendation } from "@/lib/recommend/types";

const CANDIDATES_PER_QUERY = 30;

/** One search, retried once if Open Library is slow or briefly unavailable. */
async function searchWithRetry(query: string): Promise<Candidate[]> {
  try {
    return await searchCandidates(query, CANDIDATES_PER_QUERY);
  } catch (error) {
    const retryable = error instanceof OpenLibraryError && (error.kind === "timeout" || error.kind === "unavailable");
    if (!retryable) throw error;
    return searchCandidates(query, CANDIDATES_PER_QUERY);
  }
}

/** Runs searches (the shared throttle spaces them out); a search that still fails is skipped. */
async function gather(queries: string[]): Promise<{ lists: Candidate[][]; failures: unknown[] }> {
  const settled = await Promise.allSettled(queries.map(searchWithRetry));
  const lists: Candidate[][] = [];
  const failures: unknown[] = [];
  for (const result of settled) {
    if (result.status === "fulfilled") lists.push(result.value);
    else failures.push(result.reason);
  }
  return { lists, failures };
}

/**
 * Builds 3 to 5 rule-based recommendations from live Open Library data.
 * Steps: search → filter → score → choose → fetch descriptions → explain.
 * If too few books survive, the length rule is relaxed, then broader searches
 * are added. The skip list is never relaxed.
 */
export async function generateRuleBased(profile: Profile, exclude: Set<string> = new Set()): Promise<Recommendation[]> {
  const main = await gather(buildQueries(profile));
  if (main.lists.length === 0) {
    throw main.failures[0] instanceof OpenLibraryError
      ? main.failures[0]
      : new OpenLibraryError("unavailable", "Couldn't reach Open Library.");
  }

  let pool = poolCandidates(main.lists);
  let picks: Scored[] = selectPicks(profile, rankCandidates(profile, pool, { exclude }));
  if (picks.length < MIN_PICKS) {
    picks = selectPicks(profile, rankCandidates(profile, pool, { exclude, relaxLength: true }));
  }
  if (picks.length < MIN_PICKS) {
    const fallback = await gather(buildFallbackQueries(profile));
    pool = poolCandidates([...main.lists, ...fallback.lists]);
    picks = selectPicks(profile, rankCandidates(profile, pool, { exclude, relaxLength: true }));
  }

  return finish(profile, picks, 1);
}

/** Fetches descriptions for the chosen books and writes their explanations. */
async function finish(profile: Profile, picks: Scored[], round: number): Promise<Recommendation[]> {
  const descriptions = await Promise.allSettled(picks.map((p) => getWorkDescription(p.candidate.book.key)));
  return picks.map((scored, index) => {
    const description = descriptions[index];
    return {
      round,
      rank: index + 1,
      book: scored.candidate.book,
      // A description in another language is treated as missing (the page says so).
      description:
        description.status === "fulfilled" && description.value && isMostlyLatin(description.value)
          ? description.value
          : null,
      explanation: explain(profile, scored),
      source: "rules",
      feedback: null,
    };
  });
}

export type RefineInput = {
  action: Feedback;
  /** The book the reader reacted to. */
  target: BookSummary;
  /** Every book already shown for this quiz, including ones marked "Not for me". */
  shown: Recommendation[];
  round: number;
};

/**
 * "More like this" adds up to 3 books that share the target's author or
 * specific subjects. "Not for me" adds 1 replacement, leaving out that
 * book's author and marking down books with a lot in common with it. The
 * quiz answers stay as they were; no book is repeated within a quiz.
 */
export async function generateRefinement(profile: Profile, input: RefineInput): Promise<Recommendation[]> {
  const more = input.action === "more_like_this";
  const disliked = input.shown.filter((r) => r.feedback === "not_for_me").map((r) => r.book);
  if (!more && !disliked.some((b) => b.key === input.target.key)) disliked.push(input.target);
  const steer: Steer = {
    target: more ? input.target : undefined,
    disliked,
    shown: input.shown.map((r) => r.book),
  };
  const exclude = new Set(input.shown.map((r) => r.book.key));
  // Avoid the authors and series of books still on the page. For "More like
  // this", one more book by the same author (or in the same series) is welcome.
  const taken = input.shown
    .filter((r) => r.feedback !== "not_for_me" && !(more && r.book.key === input.target.key))
    .map((r) => r.book);
  const count = more ? MORE_LIKE_THIS_COUNT : 1;

  // A book with no distinctive tags and no known author falls back to the
  // usual searches; only books that really resemble it are kept below.
  const likeQueries = more ? buildLikeQueries(profile, input.target) : [];
  const main = await gather(likeQueries.length > 0 ? likeQueries : buildQueries(profile));
  if (main.lists.length === 0) {
    throw main.failures[0] instanceof OpenLibraryError
      ? main.failures[0]
      : new OpenLibraryError("unavailable", "Couldn't reach Open Library.");
  }

  const choose = (lists: Candidate[][], relaxLength: boolean) => {
    let ranked = rankCandidates(profile, poolCandidates(lists), {
      exclude,
      relaxLength,
      steer,
    });
    // "More like this" picks must actually resemble the book.
    if (more)
      ranked = ranked.filter((s) => s.reasons.some((r) => r.kind === "likeAuthor" || r.kind === "likeSubjects"));
    return selectPicks(profile, ranked, count, { taken, byInterest: false });
  };

  let picks = choose(main.lists, false);
  if (picks.length < count) picks = choose(main.lists, true);
  if (picks.length === 0 && !more) {
    const fallback = await gather(buildFallbackQueries(profile));
    picks = choose([...main.lists, ...fallback.lists], true);
  }
  return finish(profile, picks, input.round);
}
