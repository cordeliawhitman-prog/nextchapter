/**
 * Phase 6 acceptance check: "More like this" and "Not for me" add new,
 * verified books for the same quiz without repeating any book, and the quiz
 * answers (the profile) are left exactly as they were.
 */
// These checks cover the matching rules on their own; tests/live/ai.live.ts covers the local AI.
process.env.AI_ENABLED = "false";

import { beforeAll, describe, expect, it } from "vitest";
import { WORK_KEY_PATTERN } from "@/lib/openlibrary/parse";
import { getActiveQuestions } from "@/lib/quiz/questions";
import type { Answers } from "@/lib/quiz/engine";
import type { Question } from "@/lib/quiz/types";
import { findAnyTag, indexSubjects } from "@/lib/recommend/match";
import { generateRefinement, generateRecommendations } from "@/lib/recommend/generate";
import { buildProfile } from "@/lib/recommend/profile";
import { MORE_LIKE_THIS_COUNT, type Recommendation } from "@/lib/recommend/types";

const PROFILES: { name: string; answers: Answers }[] = [
  { name: "Cozy fantasy", answers: { format: "fiction", fiction_genres: ["fantasy"], mood: ["cozy"], pace: "steady", reading_time: "some", length: "medium", audience: "adult", avoid: ["none"] } },
  { name: "Thrillers, skip violence", answers: { format: "fiction", fiction_genres: ["thriller", "mystery"], mood: ["gripped"], pace: "fast", reading_time: "lots", length: "any", audience: "adult", avoid: ["graphic_violence"] } },
  { name: "YA romance, skip explicit content", answers: { format: "fiction", fiction_genres: ["romance"], mood: ["moved"], pace: "steady", reading_time: "some", length: "any", audience: "ya", avoid: ["sexual_content"] } },
  { name: "Nonfiction history and science", answers: { format: "nonfiction", nonfiction_topics: ["history", "science"], mood: ["thoughtful"], pace: "steady", reading_time: "some", length: "medium", audience: "adult", avoid: ["none"] } },
];

let questions: Question[];

beforeAll(async () => {
  questions = await getActiveQuestions();
});

function show(label: string, recs: Recommendation[]) {
  console.log(
    `  ${label}\n` +
      recs.map((r) => `    - ${r.book.title} / ${r.book.authors[0]} ${r.book.key}\n      ${r.explanation}`).join("\n"),
  );
}

describe("refinement (live Open Library)", () => {
  for (const testProfile of PROFILES) {
    it(testProfile.name, async () => {
      const profile = buildProfile(questions, testProfile.answers, []);
      const before = JSON.stringify(profile);
      const first = await generateRecommendations(profile);
      expect(first.length).toBeGreaterThanOrEqual(3);
      console.log(`\n${testProfile.name}`);
      show("first picks", first);

      // More like this on the top pick.
      const liked = first[0];
      const more = await generateRefinement(profile, {
        action: "more_like_this",
        target: liked.book,
        shown: first,
        round: 2,
      });
      show(`more like ${liked.book.title}`, more);
      expect(more.length).toBeGreaterThanOrEqual(1);
      expect(more.length).toBeLessThanOrEqual(MORE_LIKE_THIS_COUNT);
      for (const rec of more) {
        expect(rec.round).toBe(2);
        expect(rec.explanation.startsWith(`You asked for more like ${liked.book.title}:`)).toBe(true);
      }

      // Not for me on the second pick, after the "more like this" books were added.
      const shown = [...first.map((r, i) => (i === 0 ? { ...r, feedback: "more_like_this" as const } : r)), ...more];
      const rejected = first[1];
      const replacement = await generateRefinement(profile, {
        action: "not_for_me",
        target: rejected.book,
        shown,
        round: 3,
      });
      show(`instead of ${rejected.book.title}`, replacement);
      expect(replacement.length).toBe(1);
      const newBook = replacement[0].book;
      expect(newBook.authorKeys.some((k) => rejected.book.authorKeys.includes(k))).toBe(false);

      // Nothing repeats, every key is a real work key, and skip tags stay out.
      const all = [...shown, ...replacement];
      const keys = all.map((r) => r.book.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const rec of [...more, ...replacement]) {
        expect(rec.book.key).toMatch(WORK_KEY_PATTERN);
        const subjects = indexSubjects(rec.book.subjects);
        for (const group of profile.avoid) expect(findAnyTag(subjects, group.tags)).toBeNull();
      }

      // The quiz answers were not changed by refining.
      expect(JSON.stringify(profile)).toBe(before);
    });
  }
});
