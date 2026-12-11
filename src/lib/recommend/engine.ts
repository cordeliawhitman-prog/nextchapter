/**
 * Rule-based recommendation engine: pure functions that filter, score and
 * choose candidates. Every reason recorded here comes straight from Open
 * Library data (a subject tag, a page count, an author, a reader count), so
 * explanations built from reasons never claim anything the data doesn't say.
 */
import { normalizeText, type Candidate } from "@/lib/openlibrary/parse";
import { findAnyTag, indexSubjects, type SubjectIndex } from "@/lib/recommend/match";
import type { Profile } from "@/lib/recommend/profile";
import { specificSubjects } from "@/lib/recommend/queries";
import {
  ADULT_ONLY_TAGS,
  CHILDREN_TAGS,
  FICTION_TAGS,
  NONFICTION_MARKER_TAGS,
  LENGTH_HARD_LIMITS,
  LENGTH_RANGES,
  PACE_TAGS,
  YOUNG_ADULT_TAGS,
} from "@/lib/recommend/vocabulary";

export type Reason =
  | { kind: "interest"; label: string; tag: string; subject: string }
  | { kind: "mood"; label: string; tag: string; subject: string }
  | { kind: "pace"; pace: "fast" | "slow"; tag: string; subject: string }
  | { kind: "length"; pages: number; label: string }
  | { kind: "favoriteAuthor"; favorite: string; author: string }
  | { kind: "favoriteSubject"; favorite: string; subject: string }
  | { kind: "youngAdult"; subject: string }
  | { kind: "popular"; readers: number };

export type Pooled = Candidate & { hits: number };
export type Scored = { candidate: Pooled; score: number; reasons: Reason[] };

export const MAX_PICKS = 5;
export const MIN_PICKS = 3;

/** Combines results from several searches; books found more than once count as stronger matches. */
export function poolCandidates(lists: Candidate[][]): Pooled[] {
  const pool = new Map<string, Pooled>();
  for (const list of lists) {
    for (const candidate of list) {
      const existing = pool.get(candidate.book.key);
      if (existing) existing.hits += 1;
      else pool.set(candidate.book.key, { ...candidate, hits: 1 });
    }
  }
  return [...pool.values()];
}

/** Title and first author, compared loosely ("&" counts as "and"). */
function sameBookKey(title: string, authors: string[]): string {
  return `${normalizeText(title.replace(/&/g, " and "))}|${normalizeText(authors[0] ?? "")}`;
}

function subjectsOf(candidate: Candidate): SubjectIndex {
  return indexSubjects(candidate.allSubjects.length > 0 ? candidate.allSubjects : candidate.book.subjects);
}

export type FilterOptions = { exclude?: Set<string>; relaxLength?: boolean };

/**
 * Why a candidate is left out, or null if it stays. Exported for tests and
 * so the reasons can be checked when tuning.
 */
export function exclusionReason(profile: Profile, candidate: Candidate, options: FilterOptions = {}): string | null {
  const { book } = candidate;
  if (options.exclude?.has(book.key)) return "already chosen or shown";
  if (profile.favorites.some((f) => f.key === book.key)) return "a favorite";
  // Open Library sometimes lists one book as several works; match on title and author too.
  const titleAuthor = sameBookKey(book.title, book.authors);
  if (profile.favorites.some((f) => sameBookKey(f.title, f.authors) === titleAuthor)) {
    return "another listing of a favorite";
  }
  if (book.authors.length === 0) return "no author listed";

  const subjects = subjectsOf(candidate);
  if (subjects.original.length === 0) return "no subject tags to match";

  for (const group of profile.avoid) {
    const hit = findAnyTag(subjects, group.tags);
    if (hit) return `skip list: ${group.label} (tagged “${hit.subject}”)`;
  }
  if (profile.audience === "ya") {
    const hit = findAnyTag(subjects, ADULT_ONLY_TAGS);
    if (hit) return `adult content for a young adult reader (tagged “${hit.subject}”)`;
  }
  if (findAnyTag(subjects, ["picture books"])) return "a picture book";
  if (profile.format === "nonfiction" && findAnyTag(subjects, FICTION_TAGS)) return "fiction for a nonfiction reader";

  const limits = LENGTH_HARD_LIMITS[profile.length];
  if (limits && !options.relaxLength && book.pageCount !== null) {
    if (book.pageCount < limits.min || book.pageCount > limits.max) return `length (${book.pageCount} pages)`;
  }
  if (candidate.ratingsCount >= 10 && candidate.ratingsAverage !== null && candidate.ratingsAverage < 3) {
    return "low Open Library rating";
  }
  return null;
}

/** Scores one candidate and records each reason it earned points. */
export function scoreCandidate(profile: Profile, candidate: Pooled): Scored {
  const { book } = candidate;
  const subjects = subjectsOf(candidate);
  const reasons: Reason[] = [];
  let score = 0;

  let interestMatches = 0;
  for (const group of profile.interests) {
    const hit = findAnyTag(subjects, group.tags, group.unless);
    if (hit) {
      interestMatches += 1;
      score += 4;
      reasons.push({ kind: "interest", label: group.label, tag: hit.tag, subject: hit.subject });
    }
  }

  for (const group of profile.moods) {
    const hit = findAnyTag(subjects, group.tags);
    if (hit) {
      score += 2.5;
      reasons.push({ kind: "mood", label: group.label, tag: hit.tag, subject: hit.subject });
    }
  }

  if (profile.pace === "fast" || profile.pace === "slow") {
    const hit = findAnyTag(subjects, PACE_TAGS[profile.pace]);
    if (hit) {
      score += 1.5;
      reasons.push({ kind: "pace", pace: profile.pace, tag: hit.tag, subject: hit.subject });
    }
  }

  const range = LENGTH_RANGES[profile.length];
  if (range && book.pageCount !== null) {
    if (book.pageCount >= range.min && book.pageCount <= range.max) {
      score += 2;
      reasons.push({ kind: "length", pages: book.pageCount, label: range.label });
    } else {
      score -= 1.5;
    }
  }
  if (profile.readingTime === "little" && book.pageCount !== null) {
    if (book.pageCount <= 300) score += 1;
    else if (book.pageCount > 500) score -= 1;
  }

  const youngAdult = findAnyTag(subjects, YOUNG_ADULT_TAGS);
  const children = findAnyTag(subjects, CHILDREN_TAGS);
  if (profile.audience === "ya") {
    if (youngAdult) {
      score += 3;
      reasons.push({ kind: "youngAdult", subject: youngAdult.subject });
    } else {
      score -= 1;
    }
  } else if (profile.audience === "adult") {
    if (children && !youngAdult) score -= 4;
    else if (youngAdult || children) score -= 2.5;
  }

  // Similarity to favorites: same author, or shared specific subjects.
  let favoriteMatched = false;
  const authorKeys = new Set(book.authorKeys);
  for (const favorite of profile.favorites) {
    if (favorite.authorKeys.some((k) => authorKeys.has(k))) {
      score += 1.5;
      favoriteMatched = true;
      reasons.push({ kind: "favoriteAuthor", favorite: favorite.title, author: book.authors[0] });
      break;
    }
  }
  let bestShared: { favorite: string; subject: string; count: number } | null = null;
  for (const favorite of profile.favorites) {
    const theirs = new Set(specificSubjects(favorite.subjects).map(normalizeText));
    const shared = subjects.original.filter((s, i) => theirs.has(subjects.normalized[i]));
    if (shared.length > 0 && (!bestShared || shared.length > bestShared.count)) {
      bestShared = { favorite: favorite.title, subject: shared[0], count: shared.length };
    }
  }
  // One shared subject is a weak hint; two or more is worth mentioning.
  if (bestShared && bestShared.count >= 2) {
    score += Math.min(4, bestShared.count);
    favoriteMatched = true;
    reasons.push({ kind: "favoriteSubject", favorite: bestShared.favorite, subject: bestShared.subject });
  } else if (bestShared) {
    score += 0.5;
  }

  if (interestMatches === 0 && !favoriteMatched) score -= 3; // weak fit
  if (profile.format === "fiction" && !findAnyTag(subjects, FICTION_TAGS) && interestMatches === 0) score -= 1;

  // A fiction genre matched, but the book is clearly tagged as nonfiction
  // (Open Library tags The Prince "fantasy", for example).
  const onlyFictionInterests = interestMatches > 0 && profile.interests.every((g) => !g.unless);
  if (onlyFictionInterests && profile.format !== "nonfiction" && findAnyTag(subjects, NONFICTION_MARKER_TAGS)) {
    score -= 3;
  }

  score += Math.min(2.5, Math.log10(candidate.readingLogCount + 1) * 0.6);
  if (candidate.readingLogCount >= 1000) reasons.push({ kind: "popular", readers: candidate.readingLogCount });
  score += Math.min(2, candidate.hits - 1);
  if (book.coverId !== null) score += 0.5;

  return { candidate, score: Math.round(score * 100) / 100, reasons };
}

/** Filters and scores, best first. */
export function rankCandidates(profile: Profile, pool: Pooled[], options: FilterOptions = {}): Scored[] {
  return pool
    .filter((candidate) => exclusionReason(profile, candidate, options) === null)
    .map((candidate) => scoreCandidate(profile, candidate))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.candidate.readingLogCount - a.candidate.readingLogCount ||
        a.candidate.book.key.localeCompare(b.candidate.book.key),
    );
}

function authorId(scored: Scored): string {
  const { book } = scored.candidate;
  return book.authorKeys[0] ?? normalizeText(book.authors[0] ?? book.key);
}

/** The first three words of a title, to keep two books from one series apart. */
function seriesId(scored: Scored): string {
  return normalizeText(scored.candidate.book.title).split(" ").slice(0, 3).join(" ");
}

/**
 * Chooses up to `count` picks: first the best match for each interest the
 * reader chose (so every interest is represented when possible), then the
 * highest scores. At most one book per author and per series.
 */
export function selectPicks(profile: Profile, ranked: Scored[], count = MAX_PICKS): Scored[] {
  const picks: Scored[] = [];
  const authors = new Set<string>();
  const series = new Set<string>();
  const take = (scored: Scored) => {
    if (picks.length >= count || picks.includes(scored)) return false;
    if (authors.has(authorId(scored)) || series.has(seriesId(scored))) return false;
    picks.push(scored);
    authors.add(authorId(scored));
    series.add(seriesId(scored));
    return true;
  };

  for (const interest of profile.interests) {
    for (const scored of ranked) {
      const matches = scored.reasons.some((r) => r.kind === "interest" && r.label === interest.label);
      if (matches && take(scored)) break;
    }
  }
  for (const scored of ranked) take(scored);
  return picks.sort((a, b) => b.score - a.score);
}
