/** Plain-text versions of book lists, for the "Copy list as text" buttons. */
import { workUrl, type BookSummary } from "@/lib/openlibrary/parse";
import { SOURCE_LABELS, type Recommendation } from "@/lib/recommend/types";

function bookLines(books: BookSummary[]): string[] {
  const lines: string[] = [];
  for (const [index, book] of books.entries()) {
    const author = book.authors.length > 0 ? ` by ${book.authors.slice(0, 2).join(" and ")}` : "";
    const year = book.firstPublishYear ? ` (${book.firstPublishYear})` : "";
    lines.push(`${index + 1}. ${book.title}${author}${year}`);
    lines.push(`   ${workUrl(book.key)}`);
  }
  return lines;
}

export function formatAsText(recommendations: Recommendation[]): string {
  const sources = [...new Set(recommendations.map((r) => SOURCE_LABELS[r.source]))];
  return [
    "My NextChapter picks",
    "",
    ...bookLines(recommendations.map((r) => r.book)),
    "",
    `${sources.join(" and ")}, using book data from Open Library.`,
  ].join("\n");
}

export function formatSavedAsText(books: BookSummary[]): string {
  return ["My saved books from NextChapter", "", ...bookLines(books), "", "Book data from Open Library."].join("\n");
}
