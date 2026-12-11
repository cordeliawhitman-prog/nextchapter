/**
 * Builds the Open Library searches that gather recommendation candidates.
 * Each query asks for English editions; nonfiction readers' queries leave
 * out books tagged as fiction.
 */
import { normalizeText } from "@/lib/openlibrary/parse";
import { subjectKey } from "@/lib/recommend/match";
import type { Profile } from "@/lib/recommend/profile";
import { isGenericSubject } from "@/lib/recommend/vocabulary";

export const MAX_QUERIES = 7;
const MAX_FAVORITE_QUERIES = 3;

function base(profile: Profile): string {
  return profile.format === "nonfiction" ? " -subject:fiction language:eng" : " language:eng";
}

function key(tag: string): string {
  return `subject_key:${subjectKey(tag)}`;
}

/** Specific, content-describing subjects of a favorite, for "more like this" searches. */
export function specificSubjects(subjects: string[], avoidTags: string[] = []): string[] {
  const avoid = avoidTags.map(normalizeText);
  return subjects.filter((subject) => {
    const n = normalizeText(subject);
    if (!n || isGenericSubject(n) || n.split(" ").length > 3) return false;
    if (/\d/.test(n) || subject.includes(",")) return false; // dated or catalog-style headings
    return !avoid.some((a) => ` ${n} `.includes(` ${a} `));
  });
}

/** The main searches for a profile, most important first. */
export function buildQueries(profile: Profile): string[] {
  const queries: string[] = [];
  const suffix = base(profile);
  const youngAdult = profile.audience === "ya" && profile.format !== "nonfiction" ? ' subject:"young adult"' : "";

  for (const interest of profile.interests) {
    queries.push(`${key(interest.tags[0])}${youngAdult}${suffix}`);
  }

  // One search combining the top interest with the top mood.
  const firstInterest = profile.interests[0]?.tags[0];
  const moodTag = profile.moods
    .flatMap((m) => m.tags)
    .find((tag) => normalizeText(tag) !== normalizeText(firstInterest ?? ""));
  if (firstInterest && moodTag) queries.push(`${key(firstInterest)} ${key(moodTag)}${suffix}`);

  const avoidTags = profile.avoid.flatMap((a) => a.tags);
  for (const favorite of profile.favorites.slice(0, MAX_FAVORITE_QUERIES)) {
    const subjects = specificSubjects(favorite.subjects, avoidTags).slice(0, 2);
    if (subjects.length > 0) queries.push(`${subjects.map(key).join(" ")}${suffix}`);
  }

  if (queries.length === 0) {
    queries.push(`${key(profile.format === "nonfiction" ? "nonfiction" : "fiction")}${suffix}`);
  }
  return [...new Set(queries)].slice(0, MAX_QUERIES);
}

/** Broader searches, used only when the main ones leave too few books. */
export function buildFallbackQueries(profile: Profile): string[] {
  const suffix = base(profile);
  const tags = [
    ...profile.interests.flatMap((i) => i.tags),
    ...profile.moods.flatMap((m) => m.tags.slice(0, 1)),
  ];
  const queries = tags.map((tag) => `subject:"${normalizeText(tag)}"${suffix}`);
  if (queries.length === 0) queries.push(`subject:"${profile.format === "nonfiction" ? "nonfiction" : "fiction"}"${suffix}`);
  return [...new Set(queries)].slice(0, 4);
}
