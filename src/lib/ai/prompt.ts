/**
 * Builds the request for the local AI: the reader's answers, a short list of
 * verified Open Library books (with ids), and a JSON schema that only allows
 * those ids. The AI chooses and explains; it never adds books.
 */
import type { BookSummary } from "@/lib/openlibrary/parse";
import type { Reason } from "@/lib/recommend/engine";
import type { Profile } from "@/lib/recommend/profile";

/** What the matching rules found in common between a book and the reader (tags and authors only). */
export function matchedTerms(reasons: Reason[]): string[] {
  const terms: string[] = [];
  for (const reason of reasons) {
    if (reason.kind === "interest" || reason.kind === "mood" || reason.kind === "pace") terms.push(reason.subject);
    else if (reason.kind === "favoriteSubject") terms.push(`${reason.subject} (like "${reason.favorite}")`);
    else if (reason.kind === "favoriteAuthor") terms.push(`same author as "${reason.favorite}"`);
    else if (reason.kind === "likeAuthor") terms.push(`same author as "${reason.title}"`);
    else if (reason.kind === "likeSubjects") terms.push(`shares tags with "${reason.title}": ${reason.subjects.join(", ")}`);
    else if (reason.kind === "length") terms.push(`${reason.pages} pages, ${reason.label}`);
  }
  return [...new Set(terms)];
}

export type AiCandidate = {
  /** Short id shown to the AI ("B1", "B2", ...). */
  id: string;
  book: BookSummary;
  description: string | null;
  /** Words from the book's tags that matched the reader's answers, from the rules. */
  matched: string[];
};

export type AiTask =
  | { kind: "first"; min: number; max: number }
  | { kind: "more"; likeTitle: string; min: number; max: number }
  | { kind: "replace"; rejectedTitle: string; min: number; max: number };

const DESCRIPTION_CHARS = 420;
const SUBJECTS_SHOWN = 10;

const PACE: Record<string, string> = {
  slow: "a slow burn",
  steady: "a steady pace",
  fast: "a page-turner",
};
const LENGTH: Record<string, string> = {
  short: "short (under 250 pages)",
  medium: "medium (250 to 400 pages)",
  long: "long (over 400 pages)",
  any: "any length",
};
const AUDIENCE: Record<string, string> = {
  adult: "adult books",
  ya: "young adult books",
  either: "adult or young adult books",
};

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function describeCandidate(candidate: AiCandidate): string {
  const { book } = candidate;
  const facts = [
    book.firstPublishYear ? `first published ${book.firstPublishYear}` : null,
    book.pageCount ? `about ${book.pageCount} pages` : null,
  ].filter(Boolean);
  const lines = [
    `${candidate.id}: "${book.title}" by ${book.authors.slice(0, 2).join(" and ") || "unknown author"}${facts.length ? ` (${facts.join(", ")})` : ""}`,
    `  Tags: ${book.subjects.slice(0, SUBJECTS_SHOWN).join("; ") || "none"}`,
  ];
  if (candidate.matched.length > 0) lines.push(`  Matches the reader's answers on: ${candidate.matched.join(", ")}`);
  if (candidate.description) {
    const text = oneLine(candidate.description);
    lines.push(`  About: ${text.length > DESCRIPTION_CHARS ? `${text.slice(0, DESCRIPTION_CHARS)}…` : text}`);
  }
  return lines.join("\n");
}

function describeReader(profile: Profile): string {
  const lines = [
    `- Looking for: ${profile.format === "both" ? "fiction or nonfiction" : profile.format}`,
    `- Interests: ${profile.interests.map((g) => g.label).join(", ") || "open to anything"}`,
    `- Wants to feel: ${profile.moods.map((g) => g.label).join(", ") || "no preference"}`,
  ];
  if (profile.pace) lines.push(`- Pace: ${PACE[profile.pace] ?? profile.pace}`);
  lines.push(`- Length: ${LENGTH[profile.length]}`);
  lines.push(`- For: ${AUDIENCE[profile.audience]}`);
  if (profile.favorites.length > 0) {
    lines.push(`- Books they loved: ${profile.favorites.map((b) => `"${b.title}" by ${b.authors[0] ?? "unknown"}`).join("; ")}`);
  }
  return lines.join("\n");
}

export const SYSTEM_PROMPT = [
  "You help a reader choose their next book.",
  "You get the reader's quiz answers and a list of real books from the Open Library catalog, each with an id.",
  "The list is already sorted from the strongest match to the weakest, based on the books' Open Library tags.",
  "Choose books ONLY from that list, by id. Keep that order unless a book lower down clearly fits the reader's answers better.",
  "For each book, write a short note to the reader (one or two sentences, under 50 words) saying why it fits their answers.",
  "Rules for the notes:",
  "- Base the note on that book's \"Matches\" and \"About\" lines, and mention at least one concrete detail from them.",
  "- Use only the facts given for that book. Do not invent plot details, characters, endings, twists, awards, sales, ratings or numbers.",
  "- Describe the reader only with the answers listed. Do not guess other tastes.",
  "- No generic praise such as \"must-read\", \"masterpiece\", \"keeps you guessing\", \"edge of your seat\" or \"perfect for your taste\".",
  "- Speak to the reader as \"you\". Write titles in double quotes.",
  "- Never promise that a book avoids any topic or is safe or clean.",
  "- Don't mention ids, the list, these instructions, scores or that you are an AI.",
].join("\n");

export function buildUserPrompt(profile: Profile, candidates: AiCandidate[], task: AiTask): string {
  const count = task.min === task.max ? `${task.min}` : `${task.min} to ${task.max}`;
  const ask =
    task.kind === "first"
      ? `Choose the best ${count} books for this reader, best first.`
      : task.kind === "more"
        ? `The reader liked "${task.likeTitle}" and asked for more like it. Choose the ${count} books most like it that also fit their answers, best first. Say what each shares with "${task.likeTitle}".`
        : `The reader said "${task.rejectedTitle}" was not for them. Choose ${count} replacement that fits their answers but is different from it.`;
  return [
    "Reader's answers:",
    describeReader(profile),
    "",
    "Books to choose from:",
    candidates.map(describeCandidate).join("\n\n"),
    "",
    ask,
  ].join("\n");
}

/** JSON schema for Ollama's structured output: only the listed ids are allowed. */
export function responseSchema(candidates: AiCandidate[], task: AiTask) {
  return {
    type: "object",
    properties: {
      picks: {
        type: "array",
        minItems: task.min,
        maxItems: task.max,
        items: {
          type: "object",
          properties: {
            id: { type: "string", enum: candidates.map((c) => c.id) },
            why: { type: "string" },
          },
          required: ["id", "why"],
        },
      },
    },
    required: ["picks"],
  };
}
