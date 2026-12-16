/**
 * Rule-based recommendation engine: pure functions that filter, score and
 * choose candidates. Every reason recorded here comes straight from Open
 * Library data (a subject tag, a page count, an author, a reader count), so
 * explanations built from reasons never claim anything the data doesn't say.
 */
import { normalizeText, type BookSummary, type Candidate } from "@/lib/openlibrary/parse";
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
  | { kind: "popular"; readers: number }
  | { kind: "likeAuthor"; title: string; author: string }
  | { kind: "likeSubjects"; title: string; subjects: string[] };

export type Pooled = Candidate & { hits: number };
export type Scored = { candidate: Pooled; score: number; reasons: Reason[] };

/**
 * Feedback from the results page. The quiz answers (the profile) never
 * change; a steer only adds to them for one refinement.
 */
export type Steer = {
  /** "More like this": new picks should share this book's author or specific subjects. */
  target?: BookSummary;
  /** "Not for me" books: their authors are left out and their specific subjects count against a book. */
  disliked: BookSummary[];
  /** Books already shown for this quiz, so other listings of them are skipped too. */
  shown: BookSummary[];
};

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

/** The candidate's subjects that are also specific subjects of `book` (original spelling). */
function sharedSpecificSubjects(subjects: SubjectIndex, book: BookSummary, ignore?: Set<string>): string[] {
  const theirs = new Set(specificSubjects(book.subjects).map(normalizeText));
  return subjects.original.filter((s, i) => theirs.has(subjects.normalized[i]) && !ignore?.has(subjects.normalized[i]));
}

/**
 * Genre, topic and mood tags (the quiz's own vocabulary and the reader's
 * choices). Many books share these, so they say nothing about resembling, or
 * differing from, one particular book.
 */
export function broadTags(profile: Profile): Set<string> {
  return new Set([
    ...profile.broadTags,
    ...[...profile.interests, ...profile.moods].flatMap((group) => group.tags).map(normalizeText),
  ]);
}

/** True when `title` contains all of `inner` (a distinctive title of 2+ words) as whole words. */
function containsTitle(title: string, inner: string): boolean {
  const outer = normalizeText(title.replace(/&/g, " and "));
  const part = normalizeText(inner.replace(/&/g, " and ")).replace(/^(the|a|an) /, "");
  return part.split(" ").length >= 2 && outer !== part && ` ${outer} `.includes(` ${part} `);
}

function sharesAuthor(a: BookSummary, b: BookSummary): boolean {
  return a.authorKeys.some((key) => b.authorKeys.includes(key));
}

export type FilterOptions = {
  exclude?: Set<string>;
  relaxLength?: boolean;
  steer?: Steer;
};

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
  if (options.steer?.shown.some((b) => sameBookKey(b.title, b.authors) === titleAuthor)) {
    return "another listing of a book already shown";
  }
  // An omnibus such as "Novels (Angels & Demons / Da Vinci Code)" by the same author.
  const shownOrFavorite = [...(options.steer?.shown ?? []), ...profile.favorites];
  if (shownOrFavorite.some((b) => sharesAuthor(b, book) && containsTitle(book.title, b.title))) {
    return "a collection including a book already shown";
  }
  if (book.authors.length === 0) return "no author listed";
  if (options.steer?.disliked.some((b) => sharesAuthor(b, book))) return "by an author marked Not for me";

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
  if (profile.audience === "adult") {
    const hit = findAnyTag(subjects, CHILDREN_TAGS);
    if (hit) return `a children's book for an adult reader (tagged “${hit.subject}”)`;
  }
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
export function scoreCandidate(profile: Profile, candidate: Pooled, steer?: Steer): Scored {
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
  if (profile.audience === "ya") {
    if (youngAdult) {
      score += 3;
      reasons.push({ kind: "youngAdult", subject: youngAdult.subject });
    } else {
      score -= 1;
    }
  } else if (profile.audience === "adult" && youngAdult) {
    // Children's books are already left out; some adult novels are tagged young adult, so only mark down.
    score -= 2.5;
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
    const shared = sharedSpecificSubjects(subjects, favorite);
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

  // "More like this": reward the same author and shared specific subjects.
  if (steer?.target) {
    const target = steer.target;
    const sameAuthor = sharesAuthor(target, book);
    const shared = sharedSpecificSubjects(subjects, target, broadTags(profile));
    if (sameAuthor) {
      score += 3;
      reasons.push({
        kind: "likeAuthor",
        title: target.title,
        author: book.authors[0],
      });
    }
    if (shared.length > 0) {
      score += Math.min(6, shared.length * 1.5);
      reasons.push({
        kind: "likeSubjects",
        title: target.title,
        subjects: shared.slice(0, 2),
      });
    }
    if (!sameAuthor && shared.length === 0) score -= 4;
  }
  // "Not for me": books with a lot in common with a rejected book drop down.
  for (const rejected of steer?.disliked ?? []) {
    const shared = sharedSpecificSubjects(subjects, rejected, broadTags(profile)).length;
    if (shared >= 2) score -= Math.min(4, shared * 1.5);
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
    .map((candidate) => scoreCandidate(profile, candidate, options.steer))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.candidate.readingLogCount - a.candidate.readingLogCount ||
        a.candidate.book.key.localeCompare(b.candidate.book.key),
    );
}

function authorId(book: BookSummary): string {
  return book.authorKeys[0] ?? normalizeText(book.authors[0] ?? book.key);
}

/** The first three words of a title, to keep two books from one series apart. */
function seriesId(book: BookSummary): string {
  return normalizeText(book.title).split(" ").slice(0, 3).join(" ");
}

export type SelectOptions = {
  /** Books already on the page: new picks avoid their authors and series. */
  taken?: BookSummary[];
  /** Represent each chosen interest first (the first picks for a quiz). */
  byInterest?: boolean;
};

/**
 * Chooses up to `count` picks: first the best match for each interest the
 * reader chose (so every interest is represented when possible), then the
 * highest scores. At most one book per author and per series, counting
 * books already on the page.
 */
export function selectPicks(
  profile: Profile,
  ranked: Scored[],
  count = MAX_PICKS,
  { taken = [], byInterest = true }: SelectOptions = {},
): Scored[] {
  const picks: Scored[] = [];
  const authors = new Set(taken.map(authorId));
  const series = new Set(taken.map(seriesId));
  const take = (scored: Scored) => {
    const { book } = scored.candidate;
    if (picks.length >= count || picks.includes(scored)) return false;
    if (authors.has(authorId(book)) || series.has(seriesId(book))) return false;
    picks.push(scored);
    authors.add(authorId(book));
    series.add(seriesId(book));
    return true;
  };

  if (byInterest) {
    for (const interest of profile.interests) {
      for (const scored of ranked) {
        const matches = scored.reasons.some((r) => r.kind === "interest" && r.label === interest.label);
        if (matches && take(scored)) break;
      }
    }
  }
  for (const scored of ranked) take(scored);
  return picks.sort((a, b) => b.score - a.score);
}
