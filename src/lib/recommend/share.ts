/** Plain-text version of a recommendation list, for "Copy list". */
import { workUrl } from "@/lib/openlibrary/parse";
import { SOURCE_LABELS, type Recommendation } from "@/lib/recommend/types";

export function formatAsText(recommendations: Recommendation[]): string {
  const lines = ["My NextChapter picks", ""];
  for (const [index, { book }] of recommendations.entries()) {
    const author = book.authors.length > 0 ? ` by ${book.authors.slice(0, 2).join(" and ")}` : "";
    const year = book.firstPublishYear ? ` (${book.firstPublishYear})` : "";
    lines.push(`${index + 1}. ${book.title}${author}${year}`);
    lines.push(`   ${workUrl(book.key)}`);
  }
  const sources = [...new Set(recommendations.map((r) => SOURCE_LABELS[r.source]))];
  lines.push("", `${sources.join(" and ")}, using book data from Open Library.`);
  return lines.join("\n");
}
