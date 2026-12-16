import { describe, expect, it } from "vitest";
import { buildUserPrompt, matchedTerms, responseSchema, type AiCandidate, type AiTask } from "@/lib/ai/prompt";
import { noteProblem, parseAiPicks } from "@/lib/ai/validate";
import type { BookSummary } from "@/lib/openlibrary/parse";
import type { Profile } from "@/lib/recommend/profile";

function book(n: number, extra: Partial<BookSummary> = {}): BookSummary {
  return {
    key: `/works/OL${n}W`,
    title: `Book ${n}`,
    authors: [`Author ${n}`],
    authorKeys: [],
    coverId: null,
    firstPublishYear: 2001,
    pageCount: 320,
    subjects: ["Fantasy", "Friendship"],
    ...extra,
  };
}

const candidates: AiCandidate[] = [1, 2, 3, 4].map((n) => ({
  id: `B${n}`,
  book: book(n),
  description: n === 1 ? "A retired orc opens a coffee shop." : null,
  matched: ["Fantasy"],
}));

const profile: Profile = {
  format: "fiction",
  interests: [{ value: "fantasy", label: "Fantasy", tags: ["fantasy"] }],
  moods: [{ value: "cozy", label: "Cozy and comforted", tags: ["cozy"] }],
  pace: "steady",
  readingTime: "some",
  length: "medium",
  audience: "adult",
  avoid: [],
  favorites: [],
  broadTags: ["fantasy", "cozy"],
};

const first: AiTask = { kind: "first", min: 3, max: 3 };
const note = "A cozy fantasy about friendship, at the medium length you asked for.";

describe("AI prompt", () => {
  it("lists only verified books by id and restricts the answer to those ids", () => {
    const prompt = buildUserPrompt(profile, candidates, first);
    expect(prompt).toContain('B1: "Book 1" by Author 1 (first published 2001, about 320 pages)');
    expect(prompt).toContain("About: A retired orc opens a coffee shop.");
    expect(prompt).toContain("Interests: Fantasy");
    const schema = responseSchema(candidates, first);
    expect(schema.properties.picks.items.properties.id.enum).toEqual(["B1", "B2", "B3", "B4"]);
    expect(schema.properties.picks.minItems).toBe(3);
    expect(schema.properties.picks.maxItems).toBe(3);
  });

  it("names the liked or rejected book in refinement requests", () => {
    expect(buildUserPrompt(profile, candidates, { kind: "more", likeTitle: "Legends & Lattes", min: 2, max: 2 })).toContain(
      'liked "Legends & Lattes"',
    );
    expect(
      buildUserPrompt(profile, candidates, { kind: "replace", rejectedTitle: "The Spellshop", min: 1, max: 1 }),
    ).toContain('"The Spellshop" was not for them');
  });

  it("describes rule matches as tags and authors only", () => {
    expect(
      matchedTerms([
        { kind: "interest", label: "Fantasy", tag: "fantasy", subject: "Fantasy fiction" },
        { kind: "popular", readers: 900 },
        { kind: "likeAuthor", title: "Legends & Lattes", author: "Travis Baldree" },
        { kind: "interest", label: "Fantasy", tag: "fantasy", subject: "Fantasy fiction" },
      ]),
    ).toEqual(["Fantasy fiction", 'same author as "Legends & Lattes"']);
  });
});

describe("AI answer checks", () => {
  const answer = (picks: unknown) => JSON.stringify({ picks });

  it("accepts known ids in the AI's order", () => {
    const result = parseAiPicks(
      answer([
        { id: "B3", why: note },
        { id: "B1", why: note },
        { id: "B2", why: note },
      ]),
      candidates,
      first,
    );
    expect(result.ok && result.picks.map((p) => p.candidate.id)).toEqual(["B3", "B1", "B2"]);
  });

  it("skips unknown and repeated ids, and fails when too few are left", () => {
    const result = parseAiPicks(
      answer([
        { id: "B9", why: note },
        { id: "B1", why: note },
        { id: "B1", why: note },
        { id: "B2", why: note },
      ]),
      candidates,
      first,
    );
    expect(result).toEqual({ ok: false, reason: "only 2 usable picks" });
  });

  it("fails on broken JSON or a missing list", () => {
    expect(parseAiPicks("{picks:", candidates, first).ok).toBe(false);
    expect(parseAiPicks("{}", candidates, first).ok).toBe(false);
  });

  it("keeps a pick but drops a note that fails the checks", () => {
    const result = parseAiPicks(
      answer([
        { id: "B1", why: note },
        { id: "B2", why: "Won 3 awards." },
        { id: "B3", why: note },
      ]),
      candidates,
      first,
    );
    expect(result.ok && result.picks.map((p) => p.why)).toEqual([note, null, note]);
  });
});

describe("AI note checks", () => {
  const candidate = candidates[0];

  it("allows notes built from the book's own data", () => {
    expect(noteProblem("A cozy fantasy from 2001 at about 320 pages, the steady pace you asked for.", candidate)).toBeNull();
  });

  it("rejects invented numbers", () => {
    expect(noteProblem("A cozy fantasy that won 3 awards and fits the steady pace you asked for.", candidate)).toMatch(/number/);
  });

  it("rejects promises that a book avoids a topic", () => {
    expect(noteProblem("A cozy fantasy that is completely safe and free of violence, as you asked.", candidate)).toMatch(
      /avoids a topic/,
    );
  });

  it("rejects praise the data can't support", () => {
    expect(noteProblem("A must-read cozy fantasy that keeps you guessing to the last page.", candidate)).not.toBeNull();
    expect(noteProblem("This cozy fantasy about friendship is a perfect match for you.", candidate)).not.toBeNull();
  });

  it("rejects ids, links and very short notes", () => {
    expect(noteProblem("B2 is the better match for the cozy mood you chose.", candidate)).not.toBeNull();
    expect(noteProblem("See https://example.com for this cozy fantasy story.", candidate)).not.toBeNull();
    expect(noteProblem("Cozy.", candidate)).toBe("too short");
  });
});
