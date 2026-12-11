import { describe, expect, it } from "vitest";
import { formatAsText } from "@/lib/recommend/share";
import type { Recommendation } from "@/lib/recommend/types";

const rec = (overrides: Partial<Recommendation["book"]>, rank = 1): Recommendation => ({
  rank,
  description: null,
  explanation: "x",
  source: "rules",
  book: {
    key: "/works/OL27591348W",
    title: "Legends & Lattes",
    authors: ["Travis Baldree"],
    authorKeys: [],
    coverId: null,
    firstPublishYear: 2022,
    pageCount: 316,
    subjects: [],
    ...overrides,
  },
});

describe("formatAsText", () => {
  it("lists each book with its author, year and Open Library link", () => {
    expect(formatAsText([rec({}), rec({ key: "/works/OL1W", title: "Untitled", authors: [], firstPublishYear: null }, 2)])).toBe(
      [
        "My NextChapter picks",
        "",
        "1. Legends & Lattes by Travis Baldree (2022)",
        "   https://openlibrary.org/works/OL27591348W",
        "2. Untitled",
        "   https://openlibrary.org/works/OL1W",
        "",
        "Picked by our matching rules, using book data from Open Library.",
      ].join("\n"),
    );
  });

  it("names at most two authors", () => {
    expect(formatAsText([rec({ authors: ["A", "B", "C"] })])).toContain("by A and B (2022)");
  });
});
