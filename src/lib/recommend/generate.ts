import "server-only";
import { aiChoose, type ShortlistItem } from "@/lib/ai/rank";
import type { AiTask } from "@/lib/ai/prompt";
import { getWorkDescription, OpenLibraryError, searchCandidates } from "@/lib/openlibrary/client";
import { isMostlyLatin, type BookSummary, type Candidate } from "@/lib/openlibrary/parse";
import {
  MAX_PICKS,
  MIN_PICKS,
  poolCandidates,
  rankCandidates,
  selectPicks,
  type Scored,
  type SelectOptions,
  type Steer,
} from "@/lib/recommend/engine";
import { explain } from "@/lib/recommend/explain";
import type { Profile } from "@/lib/recommend/profile";
import { buildFallbackQueries, buildLikeQueries, buildQueries } from "@/lib/recommend/queries";
import { MORE_LIKE_THIS_COUNT, type Feedback, type Recommendation } from "@/lib/recommend/types";

const CANDIDATES_PER_QUERY = 30;
/** How many rule-approved books the local AI chooses from. */
const SHORTLIST_SIZE = 8;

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
 * Builds 3 to 5 recommendations from live Open Library data.
 * Steps: search → filter → score (matching rules) → choose → fetch
 * descriptions → explain. The local AI, when it's running, chooses and
 * explains from the rules' shortlist; otherwise the rules do. If too few books
 * survive, the length rule is relaxed, then broader searches are added. The
 * skip list is never relaxed.
 */
export async function generateRecommendations(profile: Profile, exclude: Set<string> = new Set()): Promise<Recommendation[]> {
  const main = await gather(buildQueries(profile));
  if (main.lists.length === 0) {
    throw main.failures[0] instanceof OpenLibraryError
      ? main.failures[0]
      : new OpenLibraryError("unavailable", "Couldn't reach Open Library.");
  }

  let pool = poolCandidates(main.lists);
  let ranked = rankCandidates(profile, pool, { exclude });
  if (selectPicks(profile, ranked).length < MIN_PICKS) {
    ranked = rankCandidates(profile, pool, { exclude, relaxLength: true });
  }
  if (selectPicks(profile, ranked).length < MIN_PICKS) {
    const fallback = await gather(buildFallbackQueries(profile));
    pool = poolCandidates([...main.lists, ...fallback.lists]);
    ranked = rankCandidates(profile, pool, { exclude, relaxLength: true });
  }

  const count = selectPicks(profile, ranked, MAX_PICKS).length;
  return finish(profile, ranked, { count, select: {}, task: { kind: "first", min: count, max: count } }, 1);
}

type FinishPlan = {
  /** How many books the rules would pick; the AI is asked for the same number. */
  count: number;
  select: SelectOptions;
  task: AiTask;
};

/** A description in another language is treated as missing (the page says so). */
async function describe(picks: Scored[]): Promise<ShortlistItem[]> {
  const descriptions = await Promise.allSettled(picks.map((p) => getWorkDescription(p.candidate.book.key)));
  return picks.map((scored, index) => {
    const result = descriptions[index];
    const text = result.status === "fulfilled" ? result.value : null;
    return { scored, description: text && isMostlyLatin(text) ? text : null };
  });
}

/**
 * Chooses the final books and writes their explanations. The rules' top
 * `count` books are always a subset of the shortlist, so if the AI is off or
 * its answer can't be used, those are shown instead. An AI note that fails
 * the checks is replaced by the rule-based explanation for that book.
 */
async function finish(profile: Profile, ranked: Scored[], plan: FinishPlan, round: number): Promise<Recommendation[]> {
  if (plan.count === 0) return [];
  const shortlist = await describe(selectPicks(profile, ranked, Math.max(SHORTLIST_SIZE, plan.count), plan.select));
  const rulePicks = new Set(selectPicks(profile, ranked, plan.count, plan.select));

  const ai = await aiChoose(profile, shortlist, plan.task);
  const chosen = ai.used
    ? ai.picks.map((p) => ({ ...p.item, note: p.note }))
    : shortlist.filter((item) => rulePicks.has(item.scored)).map((item) => ({ ...item, note: null }));

  return chosen.map((item, index) => ({
    round,
    rank: index + 1,
    book: item.scored.candidate.book,
    description: item.description,
    explanation: item.note ?? explain(profile, item.scored),
    source: ai.used ? "ai" : "rules",
    feedback: null,
  }));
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

  const select: SelectOptions = { taken, byInterest: false };
  const rank = (lists: Candidate[][], relaxLength: boolean) => {
    const ranked = rankCandidates(profile, poolCandidates(lists), {
      exclude,
      relaxLength,
      steer,
    });
    // "More like this" picks must actually resemble the book.
    return more
      ? ranked.filter((s) => s.reasons.some((r) => r.kind === "likeAuthor" || r.kind === "likeSubjects"))
      : ranked;
  };
  const found = (ranked: Scored[]) => selectPicks(profile, ranked, count, select).length;

  let ranked = rank(main.lists, false);
  if (found(ranked) < count) ranked = rank(main.lists, true);
  if (found(ranked) === 0 && !more) {
    const fallback = await gather(buildFallbackQueries(profile));
    ranked = rank([...main.lists, ...fallback.lists], true);
  }

  const n = found(ranked);
  const task: AiTask = more
    ? { kind: "more", likeTitle: input.target.title, min: n, max: n }
    : { kind: "replace", rejectedTitle: input.target.title, min: n, max: n };
  return finish(profile, ranked, { count: n, select, task }, input.round);
}
