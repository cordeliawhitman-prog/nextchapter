/**
 * Phase 5 acceptance check: 10 reader profiles each get 3–5 verified,
 * unique Open Library books with working links, using rules only (no AI).
 */
// These checks cover the matching rules on their own; tests/live/ai.live.ts covers the local AI.
process.env.AI_ENABLED = "false";

import { beforeAll, describe, expect, it } from "vitest";
import { getBookByKey } from "@/lib/openlibrary/client";
import { WORK_KEY_PATTERN, workUrl, type BookSummary } from "@/lib/openlibrary/parse";
import { getActiveQuestions } from "@/lib/quiz/questions";
import type { Answers } from "@/lib/quiz/engine";
import type { Question } from "@/lib/quiz/types";
import { findAnyTag, indexSubjects } from "@/lib/recommend/match";
import { generateRecommendations } from "@/lib/recommend/generate";
import { buildProfile } from "@/lib/recommend/profile";
import { OPEN_LIBRARY_APP_ID } from "@/lib/site";

type TestProfile = { name: string; answers: Answers; favorites?: string[] };

const PROFILES: TestProfile[] = [
  { name: "Cozy fantasy, medium, adult", answers: { format: "fiction", fiction_genres: ["fantasy"], mood: ["cozy"], pace: "steady", reading_time: "some", length: "medium", audience: "adult", avoid: ["none"] } },
  { name: "Fast thrillers, skip violence", answers: { format: "fiction", fiction_genres: ["thriller", "mystery"], mood: ["gripped"], pace: "fast", reading_time: "lots", length: "any", audience: "adult", avoid: ["graphic_violence"] } },
  { name: "YA romance, skip explicit content", answers: { format: "fiction", fiction_genres: ["romance"], mood: ["moved"], pace: "steady", reading_time: "some", length: "any", audience: "ya", avoid: ["sexual_content"] } },
  { name: "Short literary, slow, little time", answers: { format: "fiction", fiction_genres: ["literary", "historical"], mood: ["thoughtful"], pace: "slow", reading_time: "little", length: "short", audience: "adult", avoid: ["none"] } },
  { name: "Science fiction, long, skip war", answers: { format: "fiction", fiction_genres: ["science_fiction"], mood: ["swept_away"], pace: "steady", reading_time: "lots", length: "long", audience: "either", avoid: ["war"] } },
  { name: "Nonfiction history and science", answers: { format: "nonfiction", nonfiction_topics: ["history", "science"], mood: ["thoughtful"], pace: "steady", reading_time: "some", length: "medium", audience: "adult", avoid: ["none"] } },
  { name: "True crime, page-turner", answers: { format: "nonfiction", nonfiction_topics: ["true_crime"], mood: ["gripped"], pace: "fast", reading_time: "some", length: "any", audience: "adult", avoid: ["none"] } },
  { name: "Memoir and self-growth, skip religion", answers: { format: "nonfiction", nonfiction_topics: ["memoir", "self_growth"], mood: ["inspired"], pace: "steady", reading_time: "little", length: "short", audience: "adult", avoid: ["religion"] } },
  { name: "Surprise me, funny, with favorites", answers: { format: "both", mixed_interests: ["fantasy", "science"], mood: ["laughing"], pace: "steady", reading_time: "some", length: "any", audience: "either", avoid: ["death_grief"] }, favorites: ["/works/OL27482W", "/works/OL50565W"] },
  { name: "Horror and humor, several skips", answers: { format: "fiction", fiction_genres: ["horror", "humor"], mood: ["laughing", "gripped"], pace: "fast", reading_time: "some", length: "medium", audience: "adult", avoid: ["abuse", "animal_harm", "sexual_content"] } },
];

let questions: Question[];

beforeAll(async () => {
  questions = await getActiveQuestions();
});

async function favoriteBooks(keys: string[] = []): Promise<BookSummary[]> {
  // Retry once: Open Library is occasionally slow.
  const lookup = (key: string) => getBookByKey(key).catch(() => getBookByKey(key));
  const books = await Promise.all(keys.map(lookup));
  return books.filter((b): b is BookSummary => b !== null);
}

describe("rule-based recommendations (live Open Library)", () => {
  for (const testProfile of PROFILES) {
    it(testProfile.name, async () => {
      const favorites = await favoriteBooks(testProfile.favorites);
      const profile = buildProfile(questions, testProfile.answers, favorites);
      const picks = await generateRecommendations(profile);

      console.log(
        `\n${testProfile.name}\n` +
          picks
            .map((p) => `  ${p.rank}. ${p.book.title} / ${p.book.authors[0]} (${p.book.pageCount ?? "?"} pp) ${p.book.key}\n     ${p.explanation}`)
            .join("\n"),
      );

      expect(picks.length).toBeGreaterThanOrEqual(3);
      expect(picks.length).toBeLessThanOrEqual(5);
      const keys = picks.map((p) => p.book.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const pick of picks) {
        expect(pick.book.key).toMatch(WORK_KEY_PATTERN);
        expect(pick.source).toBe("rules");
        expect(pick.explanation.length).toBeGreaterThan(20);
        expect(favorites.map((f) => f.key)).not.toContain(pick.book.key);
        // Skip list honored, as far as the tags we have can tell.
        for (const group of profile.avoid) {
          expect(findAnyTag(indexSubjects(pick.book.subjects), group.tags), `${pick.book.title} vs ${group.label}`).toBeNull();
        }
      }

      // Every link works: the work page exists on Open Library.
      for (const key of keys) {
        const response = await fetch(`${workUrl(key)}.json`, { headers: { "User-Agent": OPEN_LIBRARY_APP_ID } });
        expect(response.status, workUrl(key)).toBe(200);
        await new Promise((r) => setTimeout(r, 400));
      }
    });
  }
});
