import { describe, expect, it } from "vitest";
import { formatAsText, formatSavedAsText } from "@/lib/recommend/share";
import { visibleRecommendations, type Recommendation } from "@/lib/recommend/types";

const rec = (overrides: Partial<Recommendation["book"]>, rank = 1): Recommendation => ({
  round: 1,
  rank,
  feedback: null,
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
    expect(
      formatAsText([
        rec({}),
        rec(
          {
            key: "/works/OL1W",
            title: "Untitled",
            authors: [],
            firstPublishYear: null,
          },
          2,
        ),
      ]),
    ).toBe(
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

  it("formats saved books with their own heading", () => {
    const text = formatSavedAsText([rec({}).book]);
    expect(text.split("\n")[0]).toBe("My saved books from NextChapter");
    expect(text).toContain("1. Legends & Lattes by Travis Baldree (2022)");
    expect(text).not.toContain("Picked by");
  });
});

describe("visibleRecommendations", () => {
  it("hides Not for me picks and keeps the order books were added", () => {
    const list = [
      { ...rec({ key: "/works/OL3W" }, 1), round: 2 },
      { ...rec({ key: "/works/OL2W" }, 2), feedback: "not_for_me" as const },
      rec({ key: "/works/OL1W" }, 1),
      {
        ...rec({ key: "/works/OL4W" }, 3),
        feedback: "more_like_this" as const,
      },
    ];
    expect(visibleRecommendations(list).map((r) => r.book.key)).toEqual(["/works/OL1W", "/works/OL4W", "/works/OL3W"]);
  });
});
