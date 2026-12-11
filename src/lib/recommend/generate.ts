import "server-only";
import { getWorkDescription, OpenLibraryError, searchCandidates } from "@/lib/openlibrary/client";
import { isMostlyLatin, type Candidate } from "@/lib/openlibrary/parse";
import {
  MIN_PICKS,
  poolCandidates,
  rankCandidates,
  selectPicks,
  type Scored,
} from "@/lib/recommend/engine";
import { explain } from "@/lib/recommend/explain";
import type { Profile } from "@/lib/recommend/profile";
import { buildFallbackQueries, buildQueries } from "@/lib/recommend/queries";
import type { Recommendation } from "@/lib/recommend/types";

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

  const descriptions = await Promise.allSettled(picks.map((p) => getWorkDescription(p.candidate.book.key)));
  return picks.map((scored, index) => {
    const description = descriptions[index];
    return {
      rank: index + 1,
      book: scored.candidate.book,
      // A description in another language is treated as missing (the page says so).
      description:
        description.status === "fulfilled" && description.value && isMostlyLatin(description.value)
          ? description.value
          : null,
      explanation: explain(profile, scored),
      source: "rules",
    };
  });
}
