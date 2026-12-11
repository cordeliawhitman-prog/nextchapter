/**
 * Subject matching: does one of a book's Open Library subjects contain a
 * tag as whole words? "fantasy" matches "Fantasy fiction" but "war" doesn't
 * match "award". Comparison ignores case, accents and punctuation.
 */
import { normalizeText } from "@/lib/openlibrary/parse";

export type SubjectIndex = { original: string[]; normalized: string[] };

export function indexSubjects(subjects: string[]): SubjectIndex {
  return { original: subjects, normalized: subjects.map(normalizeText) };
}

/**
 * The first subject containing `tag` as whole words, or null. Subjects
 * containing any of `unless` are skipped (so the topic "science" can
 * ignore "Science fiction").
 */
export function findSubject(index: SubjectIndex, tag: string, unless: string[] = []): string | null {
  const needle = normalizeText(tag);
  if (!needle) return null;
  const padded = ` ${needle} `;
  const blockers = unless.map((word) => ` ${normalizeText(word)} `);
  const at = index.normalized.findIndex((subject) => {
    const s = ` ${subject} `;
    return s.includes(padded) && !blockers.some((b) => s.includes(b));
  });
  return at === -1 ? null : index.original[at];
}

/** The first tag in `tags` that matches, with the subject it matched. */
export function findAnyTag(
  index: SubjectIndex,
  tags: string[],
  unless: string[] = [],
): { tag: string; subject: string } | null {
  for (const tag of tags) {
    const subject = findSubject(index, tag, unless);
    if (subject) return { tag, subject };
  }
  return null;
}

/** Open Library's subject_key form of a tag: "Science fiction" → "science_fiction". */
export function subjectKey(tag: string): string {
  return tag
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .trim()
    .replace(/\s+/g, "_");
}
