import { describe, expect, it } from "vitest";
import fixture from "@/lib/openlibrary/__fixtures__/search-pride.json";
import {
  buildSearchQuery,
  cleanDescription,
  isMostlyLatin,
  parseCandidateResponse,
  coverUrl,
  isWorkKey,
  normalizeText,
  OpenLibraryDataError,
  parseDescription,
  parseSearchDoc,
  parseSearchResponse,
} from "@/lib/openlibrary/parse";

describe("parseSearchResponse (real saved response)", () => {
  const books = parseSearchResponse(fixture, 20);

  it("converts Open Library fields into book records", () => {
    expect(books[0]).toEqual({
      key: "/works/OL66554W",
      title: "Pride and Prejudice",
      authors: ["Jane Austen"],
      authorKeys: expect.any(Array),
      coverId: 14348537,
      firstPublishYear: 1813,
      pageCount: 351,
      subjects: expect.any(Array),
    });
  });

  it("drops a second work with the same title and author", () => {
    const austen = books.filter(
      (b) => b.title === "Pride and Prejudice" && b.authors[0] === "Jane Austen",
    );
    expect(austen.map((b) => b.key)).toEqual(["/works/OL66554W"]);
  });

  it("treats “&” and “and” in a title as the same book", () => {
    const docs = [
      { key: "/works/OL1W", title: "Legends & Lattes", author_name: ["Travis Baldree"] },
      { key: "/works/OL2W", title: "Legends and Lattes", author_name: ["Travis Baldree"] },
    ];
    expect(parseSearchResponse({ docs }, 5).map((b) => b.key)).toEqual(["/works/OL1W"]);
  });

  it("keeps Open Library's relevance order and different books", () => {
    expect(books.map((b) => b.title)).toContain("Pride and Prejudice and Zombies");
    expect(books.length).toBe(fixture.docs.length - 1);
  });

  it("respects the result limit", () => {
    expect(parseSearchResponse(fixture, 3)).toHaveLength(3);
  });
});

describe("parseSearchDoc", () => {
  it("rejects results that aren't works or have no title", () => {
    expect(parseSearchDoc({ key: "/books/OL1M", title: "An edition" })).toBeNull();
    expect(parseSearchDoc({ key: "/works/OL1W", title: "   " })).toBeNull();
    expect(parseSearchDoc({ title: "No key" })).toBeNull();
    expect(parseSearchDoc("not an object")).toBeNull();
  });

  it("leaves missing data empty instead of guessing", () => {
    expect(parseSearchDoc({ key: "/works/OL1W", title: "Bare" })).toEqual({
      key: "/works/OL1W",
      title: "Bare",
      authors: [],
      authorKeys: [],
      coverId: null,
      firstPublishYear: null,
      pageCount: null,
      subjects: [],
    });
  });

  it("ignores malformed optional fields but keeps the rest", () => {
    const book = parseSearchDoc({
      key: "/works/OL2W",
      title: "Odd data",
      author_name: ["Real Author", 42, ""],
      cover_i: -1,
      first_publish_year: 99999,
      number_of_pages_median: "300",
      subject: "Fantasy",
    });
    expect(book).toMatchObject({
      authors: ["Real Author"],
      coverId: null,
      firstPublishYear: null,
      pageCount: null,
      subjects: [],
    });
  });

  it("removes duplicate subjects regardless of case and caps the list", () => {
    const subject = ["Fantasy", "fantasy", ...Array.from({ length: 40 }, (_, i) => `S${i}`)];
    const book = parseSearchDoc({ key: "/works/OL3W", title: "T", subject });
    expect(book?.subjects[0]).toBe("Fantasy");
    expect(book?.subjects.filter((s) => s.toLowerCase() === "fantasy")).toHaveLength(1);
    expect(book?.subjects).toHaveLength(25);
  });
});

describe("helpers", () => {
  it("rejects responses without a docs list", () => {
    expect(() => parseSearchResponse({ error: "nope" }, 8)).toThrow(OpenLibraryDataError);
  });

  it("reads descriptions in both Open Library formats", () => {
    expect(parseDescription("A story.")).toBe("A story.");
    expect(parseDescription({ type: "/type/text", value: " A story. " })).toBe("A story.");
    expect(parseDescription({})).toBeNull();
    expect(parseDescription("   ")).toBeNull();
    expect(parseDescription(undefined)).toBeNull();
  });

  it("normalizes text for comparison", () => {
    expect(normalizeText("  Pride & Préjudice! ")).toBe("pride prejudice");
  });

  it("validates work keys and builds cover URLs", () => {
    expect(isWorkKey("/works/OL66554W")).toBe(true);
    expect(isWorkKey("/works/OL66554W/extra")).toBe(false);
    expect(isWorkKey("OL66554W")).toBe(false);
    expect(coverUrl(14348537, "S")).toBe("https://covers.openlibrary.org/b/id/14348537-S.jpg?default=false");
  });
});

describe("buildSearchQuery", () => {
  it("matches the last word as typed or as the start of a longer word", () => {
    expect(buildSearchQuery("Toni  Morr")).toBe("toni (morr OR morr*)");
    expect(buildSearchQuery("the hobbit")).toBe("the (hobbit OR hobbit*)");
    // Open Library stores "lattes" shortened, so "lattes*" alone finds nothing.
    expect(buildSearchQuery("legends and lattes")).toBe("legends and (lattes OR lattes*)");
  });

  it("removes search syntax characters", () => {
    expect(buildSearchQuery('title:"dune" OR (key:/works/OL1W)')).toBe("title dune or key works (ol1w OR ol1w*)");
    expect(buildSearchQuery("***")).toBe("");
  });

  it("keeps accented letters and apostrophes", () => {
    expect(buildSearchQuery("García Márquez")).toBe("garcía (márquez OR márquez*)");
    expect(buildSearchQuery("ender's game")).toBe("ender's (game OR game*)");
  });

  it("doesn't add a wildcard to a single letter", () => {
    expect(buildSearchQuery("plan b")).toBe("plan b");
  });
});

describe("candidates", () => {
  it("shows the English edition's title when the work title isn't in the Latin alphabet", () => {
    const raw = {
      docs: [
        {
          key: "/works/OL20123W",
          title: "コーヒーが冷めないうちに",
          author_name: ["Toshikazu Kawaguchi"],
          editions: { docs: [{ title: "Before the Coffee Gets Cold", language: ["eng"] }] },
        },
        {
          key: "/works/OL20124W",
          title: "Legends & Lattes",
          author_name: ["Travis Baldree"],
          editions: { docs: [{ title: "Legends & Lattes: A Novel of High Fantasy", language: ["eng"] }] },
        },
      ],
    };
    const [coffee, lattes] = parseCandidateResponse(raw, 10);
    expect(coffee.book.title).toBe("Before the Coffee Gets Cold");
    expect(lattes.book.title).toBe("Legends & Lattes"); // Latin titles are left as they are
  });

  it("detects mostly non-Latin text", () => {
    expect(isMostlyLatin("A cozy café story")).toBe(true);
    expect(isMostlyLatin("とある街の、とある喫茶店の")).toBe(false);
    expect(isMostlyLatin("12345")).toBe(false);
  });

  it("cleans description source notes and links", () => {
    expect(cleanDescription("A story.\n\n([source][1])\n----------\n[1]: https://example.com")).toBe("A story.");
    expect(cleanDescription("See [the author](https://example.com) site.")).toBe("See the author site.");
  });
});
