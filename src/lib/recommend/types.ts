/** Shapes shared by the recommendations routes and the results page. */
import type { BookSummary } from "@/lib/openlibrary/parse";

export type RecommendationSource = "rules" | "ai";
export type Feedback = "more_like_this" | "not_for_me";

export type Recommendation = {
  /** 1 = the first picks for a quiz; 2+ = picks added by "More like this" or "Not for me". */
  round: number;
  /** Order within its round. */
  rank: number;
  book: BookSummary;
  /** Open Library's description, or null when it has none. */
  description: string | null;
  explanation: string;
  source: RecommendationSource;
  feedback: Feedback | null;
};

export type RecommendationsResponse = {
  /** Every pick for the quiz, including ones marked "Not for me" (the page hides those). */
  recommendations: Recommendation[];
  /** Skip-list choices that were applied, for the best-effort note. */
  skipped: string[];
  /** False once the quiz has reached its limit of picks. */
  canRefine: boolean;
};

export type RefineResponse = {
  added: Recommendation[];
  canRefine: boolean;
  /** Shown to the reader when nothing new could be added. */
  message: string | null;
};

export const SOURCE_LABELS: Record<RecommendationSource, string> = {
  rules: "Picked by our matching rules",
  ai: "Picked by our local AI",
};

/** Most books one quiz can show, counting removed ones (keeps Open Library traffic low). */
export const MAX_SESSION_BOOKS = 25;
export const MORE_LIKE_THIS_COUNT = 3;

/** The books to show: everything except "Not for me", in the order they were added. */
export function visibleRecommendations(recommendations: Recommendation[]): Recommendation[] {
  return recommendations
    .filter((r) => r.feedback !== "not_for_me")
    .sort((a, b) => a.round - b.round || a.rank - b.rank);
}
