/**
 * Word lists the recommendation rules use alongside the quiz's own tags.
 * All matching is against Open Library's subject tags, which are written by
 * many contributors and are incomplete, so every rule here is best-effort.
 */

/** Extra subject words for each skip-list choice, beyond the tags in the quiz. */
export const AVOID_EXTRA_TAGS: Record<string, string[]> = {
  graphic_violence: ["gore", "torture", "serial murderers", "massacres"],
  sexual_content: ["erotica", "erotic", "smut", "spicy", "dark romance", "sex", "sexual"],
  war: ["military history", "battles", "soldiers", "war stories"],
  abuse: ["domestic violence", "rape", "incest", "trauma"],
  death_grief: ["bereavement", "loss", "suicide", "terminally ill"],
  animal_harm: ["animal experimentation", "hunting"],
  religion: ["christian life", "spirituality", "bible", "theology", "faith"],
};

/** Subjects that mark children's books (left out for adult and teen readers). */
export const CHILDREN_TAGS = ["juvenile fiction", "juvenile literature", "children's fiction", "picture books", "children's stories"];

/** Subjects that mark young adult books. */
export const YOUNG_ADULT_TAGS = ["young adult fiction", "young adult", "teen", "ya"];

/** Always left out for young adult readers (best-effort). */
export const ADULT_ONLY_TAGS = ["erotica", "erotic", "smut", "spicy", "dark romance"];

/** Interest choices that are true (nonfiction) topics. */
export const NONFICTION_INTEREST_VALUES = [
  "history",
  "science",
  "memoir",
  "true_crime",
  "self_growth",
  "business",
  "society",
  "travel",
];

/** Subjects that clearly mark a book as nonfiction, whatever else it is tagged. */
export const NONFICTION_MARKER_TAGS = [
  "political science",
  "philosophy",
  "essays",
  "politics and government",
  "early works to 1800",
  "self-help",
  "textbooks",
];

/** Subjects that mark a book as fiction. */
export const FICTION_TAGS = ["fiction", "novel", "novels"];

/** Subject words that suit each pace choice. */
export const PACE_TAGS: Record<string, string[]> = {
  fast: ["thrillers", "suspense", "adventure", "action", "page turner"],
  steady: [],
  slow: ["literary fiction", "psychological fiction", "family saga", "domestic fiction", "classics"],
};

/** Page ranges for each length choice. Books inside the range get credit. */
export const LENGTH_RANGES: Record<string, { min: number; max: number; label: string }> = {
  short: { min: 1, max: 249, label: "short" },
  medium: { min: 250, max: 400, label: "medium-length" },
  long: { min: 401, max: 10_000, label: "long" },
};

/** Books this far outside the chosen range are left out entirely. */
export const LENGTH_HARD_LIMITS: Record<string, { min: number; max: number }> = {
  short: { min: 1, max: 350 },
  medium: { min: 180, max: 550 },
  long: { min: 300, max: 10_000 },
};

/**
 * Subjects too general, or too catalog-specific, to say anything about a
 * book's content. Ignored when comparing books with favorites.
 */
const GENERIC_SUBJECT_PATTERNS = [
  /^fiction$/,
  /^fiction general$/,
  /^general$/,
  /^novels?$/,
  /^classics?$/,
  /^literature$/,
  /^english literature$/,
  /^american literature$/,
  /^large type books$/,
  /^accessible book$/,
  /^protected daisy$/,
  /^in library$/,
  /^lending library$/,
  /^open library staff picks$/,
  /^new york times bestseller$/,
  /^long now manual for civilization$/,
  /^specimens$/,
  /^translations?\b/,
  /\breading level\b/,
  /^nyt\b/,
  /^collectionid\b/,
  /^media tie in$/,
  /^juvenile/,
  /^fiction (general|literary|historical|fantasy general|romance general)$/,
  /^bestsellers?$/,
  /\bbook club\b/,
  /^textbooks?$/,
  /^history and criticism$/,
  // Too broad to show real similarity between two books.
  /^history$/,
  /^(english|american|british) (fiction|literature)$/,
  /^fiction in english$/,
  /^literature and fiction$/,
  /^interpersonal relations$/,
  /^social life and customs$/,
  /^manners and customs$/,
  /^popular works$/,
  /^women$/,
  /^men$/,
  /^love$/,
  /^people places$/,
  /^open_syllabus_project$/,
  /^open syllabus project$/,
  /^criticism and interpretation$/,
];

export function isGenericSubject(normalized: string): boolean {
  return GENERIC_SUBJECT_PATTERNS.some((pattern) => pattern.test(normalized));
}
