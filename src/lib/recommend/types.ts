/** Shapes shared by the recommendations route and the results page. */
import type { BookSummary } from "@/lib/openlibrary/parse";

export type RecommendationSource = "rules" | "ai";

export type Recommendation = {
  rank: number;
  book: BookSummary;
  /** Open Library's description, or null when it has none. */
  description: string | null;
  explanation: string;
  source: RecommendationSource;
};

export type RecommendationsResponse = {
  recommendations: Recommendation[];
  /** Skip-list choices that were applied, for the best-effort note. */
  skipped: string[];
};

export const SOURCE_LABELS: Record<RecommendationSource, string> = {
  rules: "Picked by our matching rules",
  ai: "Picked by our local AI",
};
