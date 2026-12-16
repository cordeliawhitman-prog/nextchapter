/**
 * Checks the local AI's answer before anything reaches the reader. Book ids
 * must come from the verified list (no repeats, the right count). Each note
 * must stick to the facts we gave: a note that fails is replaced by the
 * rule-based explanation for that book.
 */
import type { AiCandidate, AiTask } from "@/lib/ai/prompt";

export type AiPick = { candidate: AiCandidate; why: string | null };
export type AiParseResult = { ok: true; picks: AiPick[] } | { ok: false; reason: string };

const MIN_NOTE = 30;
const MAX_NOTE = 420;

/** Claims the app must never make (see the best-effort filtering rule). */
const UNSAFE_CLAIMS = [
  /\bguarantee/i,
  /\b(completely|totally|perfectly) safe\b/i,
  /\bsafe for\b/i,
  /\bclean read\b/i,
  /\b(free of|without any|no) (violence|sex|sexual|explicit|gore|swearing|profanity)\b/i,
];
/** Praise the book data can't support; the rule-based explanation is used instead. */
const UNSUPPORTED_PRAISE = [
  /\bmust[- ]read\b/i,
  /\bmasterpiece\b/i,
  /\bkeeps? you guessing\b/i,
  /\bedge of your seat\b/i,
  /\b(perfect|ideal) for your taste\b/i,
  /\b(perfect|ideal) (match )?for you\b/i,
  /\b(for|fits|suits|fitting) your taste\b/i,
  /\b(best[- ]?sell(ing|er)|award[- ]winning|critically acclaimed|beloved|unforgettable)\b/i,
];
const OFF_LIMITS = [/https?:\/\//i, /\bwww\./i, /\bas an ai\b/i, /\b(language model|the list|these instructions)\b/i, /\bB\d+\b/];

/** Everything we told the AI about one book, for checking its note. */
function factsOf(candidate: AiCandidate): string {
  const { book } = candidate;
  return [
    book.title,
    book.authors.join(" "),
    book.firstPublishYear ?? "",
    book.pageCount ?? "",
    book.subjects.join(" "),
    candidate.description ?? "",
  ].join(" ");
}

/** Returns why a note can't be used, or null when it's fine. */
export function noteProblem(note: string, candidate: AiCandidate): string | null {
  const text = note.trim();
  if (text.length < MIN_NOTE) return "too short";
  if (text.length > MAX_NOTE) return "too long";
  if (OFF_LIMITS.some((pattern) => pattern.test(text))) return "mentions something off-limits";
  if (UNSAFE_CLAIMS.some((pattern) => pattern.test(text))) return "claims the book avoids a topic";
  if (UNSUPPORTED_PRAISE.some((pattern) => pattern.test(text))) return "praise the book data doesn't support";
  // Every number must appear in the book's own data (no invented years, page counts or awards).
  const facts = factsOf(candidate).replace(/,(?=\d{3})/g, "");
  for (const number of text.replace(/,(?=\d{3})/g, "").match(/\d+/g) ?? []) {
    if (!new RegExp(`(^|\\D)${number}(\\D|$)`).test(facts)) return `uses a number not in the book's data (${number})`;
  }
  return null;
}

export function parseAiPicks(content: string, candidates: AiCandidate[], task: AiTask): AiParseResult {
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    return { ok: false, reason: "not valid JSON" };
  }
  const list = (data as { picks?: unknown })?.picks;
  if (!Array.isArray(list)) return { ok: false, reason: "no picks list" };

  const byId = new Map(candidates.map((c) => [c.id, c]));
  const picks: AiPick[] = [];
  for (const item of list) {
    const { id, why } = (item ?? {}) as { id?: unknown; why?: unknown };
    if (typeof id !== "string") continue;
    const candidate = byId.get(id.trim());
    if (!candidate || picks.some((p) => p.candidate === candidate)) continue; // unknown or repeated id
    const note = typeof why === "string" ? why.trim() : "";
    picks.push({ candidate, why: noteProblem(note, candidate) === null ? note : null });
    if (picks.length === task.max) break;
  }
  if (picks.length < task.min) return { ok: false, reason: `only ${picks.length} usable picks` };
  return { ok: true, picks };
}
