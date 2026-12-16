/**
 * Turns quiz answers into a reader profile: the labels and Open Library tags
 * behind each choice, ready for the recommendation rules.
 */
import { normalizeText, type BookSummary } from "@/lib/openlibrary/parse";
import { pruneAnswers, type Answers } from "@/lib/quiz/engine";
import type { Question } from "@/lib/quiz/types";
import { AVOID_EXTRA_TAGS, NONFICTION_INTEREST_VALUES } from "@/lib/recommend/vocabulary";

/** One chosen answer and the subject tags that represent it. */
export type TagGroup = {
  value: string;
  label: string;
  tags: string[];
  /** Subjects containing these words don't count as a match (e.g. "fiction" for true topics). */
  unless?: string[];
};

export type Profile = {
  format: "fiction" | "nonfiction" | "both";
  interests: TagGroup[];
  moods: TagGroup[];
  pace: "slow" | "steady" | "fast" | null;
  readingTime: "little" | "some" | "lots" | null;
  length: "short" | "medium" | "long" | "any";
  audience: "adult" | "ya" | "either";
  avoid: TagGroup[];
  favorites: BookSummary[];
  /**
   * Every genre, topic and mood tag the quiz offers (normalized). Two books
   * sharing one of these is not a sign they are alike, so "More like this"
   * and "Not for me" look past them.
   */
  broadTags: string[];
};

const INTEREST_QUESTIONS = ["fiction_genres", "nonfiction_topics", "mixed_interests"];

function chosen(answers: Answers, id: string): string[] {
  const value = answers[id];
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

function single<T extends string>(answers: Answers, id: string, allowed: readonly T[], fallback: T): T;
function single<T extends string>(answers: Answers, id: string, allowed: readonly T[], fallback: null): T | null;
function single<T extends string>(answers: Answers, id: string, allowed: readonly T[], fallback: T | null) {
  const value = chosen(answers, id)[0];
  return value !== undefined && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function groups(questions: Question[], answers: Answers, ids: string[], extra: Record<string, string[]> = {}) {
  const result: TagGroup[] = [];
  for (const id of ids) {
    const question = questions.find((q) => q.id === id);
    if (!question) continue;
    for (const value of chosen(answers, id)) {
      const option = question.options.find((o) => o.value === value);
      if (!option || option.exclusive) continue;
      const tags = [...(option.tags ?? []), ...(extra[value] ?? [])];
      if (tags.length === 0) continue;
      const trueTopic = INTEREST_QUESTIONS.includes(id) && NONFICTION_INTEREST_VALUES.includes(value);
      result.push(trueTopic ? { value, label: option.label, tags, unless: ["fiction"] } : { value, label: option.label, tags });
    }
  }
  return result;
}

export function buildProfile(questions: Question[], rawAnswers: Answers, favorites: BookSummary[]): Profile {
  const answers = pruneAnswers(questions, rawAnswers);
  return {
    format: single(answers, "format", ["fiction", "nonfiction", "both"] as const, "both"),
    interests: groups(questions, answers, INTEREST_QUESTIONS),
    moods: groups(questions, answers, ["mood"]),
    pace: single(answers, "pace", ["slow", "steady", "fast"] as const, null),
    readingTime: single(answers, "reading_time", ["little", "some", "lots"] as const, null),
    length: single(answers, "length", ["short", "medium", "long", "any"] as const, "any"),
    audience: single(answers, "audience", ["adult", "ya", "either"] as const, "either"),
    avoid: groups(questions, answers, ["avoid"], AVOID_EXTRA_TAGS),
    favorites,
    broadTags: [
      ...new Set(
        questions
          .filter((q) => [...INTEREST_QUESTIONS, "mood"].includes(q.id))
          .flatMap((q) => q.options.flatMap((o) => o.tags ?? []))
          .map(normalizeText),
      ),
    ],
  };
}
