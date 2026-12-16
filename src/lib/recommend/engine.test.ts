import { describe, expect, it } from "vitest";
import type { BookSummary, Candidate } from "@/lib/openlibrary/parse";
import {
  exclusionReason,
  poolCandidates,
  rankCandidates,
  scoreCandidate,
  selectPicks,
  type Pooled,
} from "@/lib/recommend/engine";
import { explain } from "@/lib/recommend/explain";
import { findSubject, indexSubjects, subjectKey } from "@/lib/recommend/match";
import { buildProfile, type Profile } from "@/lib/recommend/profile";
import { buildFallbackQueries, buildLikeQueries, buildQueries, specificSubjects } from "@/lib/recommend/queries";
import type { Question } from "@/lib/quiz/types";

// --- test data ------------------------------------------------------------

let nextId = 1;
function book(overrides: Partial<BookSummary> = {}): BookSummary {
  const id = nextId++;
  return {
    key: `/works/OL${id}W`,
    title: `Book ${id}`,
    authors: [`Author ${id}`],
    authorKeys: [`OL${id}A`],
    coverId: id,
    firstPublishYear: 2000,
    pageCount: 320,
    subjects: [],
    ...overrides,
  };
}

function candidate(subjects: string[], overrides: Partial<BookSummary> = {}, extras: Partial<Candidate> = {}): Pooled {
  return {
    book: book({ subjects, ...overrides }),
    allSubjects: subjects,
    readingLogCount: 100,
    ratingsAverage: 4,
    ratingsCount: 20,
    hits: 1,
    ...extras,
  };
}

const QUESTIONS: Question[] = [
  {
    id: "format",
    screen: "format",
    sortOrder: 10,
    prompt: "Format",
    type: "single",
    isRequired: true,
    options: [
      { value: "fiction", label: "A story" },
      { value: "nonfiction", label: "Something true" },
      { value: "both", label: "Surprise me" },
    ],
  },
  {
    id: "fiction_genres",
    screen: "genres",
    sortOrder: 20,
    prompt: "Genres",
    type: "multi",
    maxChoices: 3,
    isRequired: true,
    showIf: { question: "format", in: ["fiction"] },
    options: [
      { value: "fantasy", label: "Fantasy", tags: ["fantasy"] },
      { value: "mystery", label: "Mystery and crime", tags: ["mystery", "detective and mystery stories"] },
    ],
  },
  {
    id: "mood",
    screen: "mood",
    sortOrder: 30,
    prompt: "Mood",
    type: "multi",
    maxChoices: 2,
    isRequired: true,
    options: [
      { value: "cozy", label: "Cozy and comforted", tags: ["cozy", "friendship"] },
      { value: "gripped", label: "On the edge of my seat", tags: ["suspense", "thrillers"] },
    ],
  },
  {
    id: "pace",
    screen: "pace",
    sortOrder: 40,
    prompt: "Pace",
    type: "single",
    isRequired: true,
    options: ["slow", "steady", "fast"].map((v) => ({ value: v, label: v })),
  },
  {
    id: "length",
    screen: "length",
    sortOrder: 50,
    prompt: "Length",
    type: "single",
    isRequired: true,
    options: ["short", "medium", "long", "any"].map((v) => ({ value: v, label: v })),
  },
  {
    id: "audience",
    screen: "audience",
    sortOrder: 60,
    prompt: "Audience",
    type: "single",
    isRequired: true,
    options: ["adult", "ya", "either"].map((v) => ({ value: v, label: v })),
  },
  {
    id: "avoid",
    screen: "avoid",
    sortOrder: 70,
    prompt: "Avoid",
    type: "multi",
    isRequired: true,
    options: [
      { value: "war", label: "War", tags: ["war"] },
      { value: "sexual_content", label: "Explicit sexual content", tags: ["erotica"] },
      { value: "none", label: "Nothing in particular", exclusive: true },
    ],
  },
];

function profile(answers: Record<string, string | string[]>, favorites: BookSummary[] = []): Profile {
  return buildProfile(QUESTIONS, answers, favorites);
}

const FANTASY_COZY = profile({
  format: "fiction",
  fiction_genres: ["fantasy"],
  mood: ["cozy"],
  pace: "steady",
  length: "medium",
  audience: "adult",
  avoid: ["war"],
});

// --- tests ----------------------------------------------------------------

describe("matching", () => {
  it("matches whole words only, ignoring case and punctuation", () => {
    const index = indexSubjects(["Fantasy fiction", "Awards", "World War, 1939-1945"]);
    expect(findSubject(index, "fantasy")).toBe("Fantasy fiction");
    expect(findSubject(index, "war")).toBe("World War, 1939-1945");
    expect(findSubject(indexSubjects(["Awards"]), "war")).toBeNull();
  });

  it("builds Open Library subject keys, keeping hyphens", () => {
    expect(subjectKey("Science fiction")).toBe("science_fiction");
    expect(subjectKey("self-help")).toBe("self-help");
    expect(subjectKey("detective and mystery stories")).toBe("detective_and_mystery_stories");
  });
});

describe("buildProfile", () => {
  it("collects labels and tags for each choice", () => {
    expect(FANTASY_COZY.interests).toEqual([{ value: "fantasy", label: "Fantasy", tags: ["fantasy"] }]);
    expect(FANTASY_COZY.moods[0].label).toBe("Cozy and comforted");
    expect(FANTASY_COZY.length).toBe("medium");
  });

  it("adds extra skip-list words and ignores the 'nothing' choice", () => {
    expect(FANTASY_COZY.avoid[0].tags).toEqual(expect.arrayContaining(["war", "battles"]));
    expect(profile({ avoid: ["none"] }).avoid).toEqual([]);
  });

  it("ignores answers to hidden questions and uses safe defaults", () => {
    const p = profile({ format: "nonfiction", fiction_genres: ["fantasy"] });
    expect(p.interests).toEqual([]);
    expect(p.audience).toBe("either");
    expect(p.length).toBe("any");
  });
});

describe("buildQueries", () => {
  it("searches each interest plus an interest-and-mood combination, in English", () => {
    expect(buildQueries(FANTASY_COZY)).toEqual([
      "subject_key:fantasy language:eng",
      "subject_key:fantasy subject_key:cozy language:eng",
    ]);
  });

  it("leaves out fiction for nonfiction readers and adds young adult when asked", () => {
    const nonfiction = buildProfile(
      [...QUESTIONS, { ...QUESTIONS[1], id: "nonfiction_topics", showIf: { question: "format", in: ["nonfiction"] }, options: [{ value: "history", label: "History", tags: ["history"] }] }],
      { format: "nonfiction", nonfiction_topics: ["history"] },
      [],
    );
    expect(buildQueries(nonfiction)[0]).toBe("subject_key:history -subject:fiction language:eng");
    const ya = profile({ format: "fiction", fiction_genres: ["fantasy"], audience: "ya" });
    expect(buildQueries(ya)[0]).toBe('subject_key:fantasy subject:"young adult" language:eng');
  });

  it("searches by a favorite's specific subjects", () => {
    const hobbit = book({ title: "The Hobbit", subjects: ["Fantasy fiction", "Fiction", "Dragons", "Reading Level-Grade 11", "Quests (Expeditions)"] });
    const queries = buildQueries(profile({ format: "fiction", fiction_genres: ["fantasy"] }, [hobbit]));
    expect(queries).toContain("subject_key:fantasy_fiction subject_key:dragons language:eng");
  });

  it("drops generic and catalog-style subjects from favorites", () => {
    expect(specificSubjects(["Fiction", "General", "Dragons", "Fiction, fantasy, general", "World War, 1939-1945", "nyt:trade"])).toEqual(["Dragons"]);
  });

  it("has broader fallback searches", () => {
    expect(buildFallbackQueries(FANTASY_COZY)[0]).toBe('subject:"fantasy" language:eng');
  });
});

describe("exclusionReason", () => {
  it("removes books on the skip list, including catalog headings", () => {
    const warBook = candidate(["Fantasy", "World War, 1939-1945"]);
    expect(exclusionReason(FANTASY_COZY, warBook)).toMatch(/skip list: War/);
  });

  it("removes explicitly tagged adult content for young adult readers", () => {
    const ya = profile({ format: "fiction", fiction_genres: ["fantasy"], audience: "ya" });
    expect(exclusionReason(ya, candidate(["Young adult fiction", "Smut"]))).toMatch(/adult content/);
    expect(exclusionReason(FANTASY_COZY, candidate(["Fantasy", "Smut"]))).toBeNull();
  });

  it("removes favorites, books already shown and books far outside the length", () => {
    const favorite = book({ subjects: ["Fantasy"] });
    const p = profile({ format: "fiction", fiction_genres: ["fantasy"], length: "short" }, [favorite]);
    expect(exclusionReason(p, { ...candidate(["Fantasy"]), book: favorite })).toBe("a favorite");
    const shown = candidate(["Fantasy"]);
    expect(exclusionReason(p, shown, { exclude: new Set([shown.book.key]) })).toBe("already chosen or shown");
    const long = candidate(["Fantasy"], { pageCount: 800 });
    expect(exclusionReason(p, long)).toMatch(/length/);
    expect(exclusionReason(p, long, { relaxLength: true })).toBeNull();
  });

  it("removes another Open Library listing of a favorite", () => {
    const favorite = book({ title: "Pride and Prejudice", authors: ["Jane Austen"], subjects: ["Romance"] });
    const p = profile({ format: "fiction", fiction_genres: ["fantasy"] }, [favorite]);
    const duplicate = candidate(["Romance"], { title: "Pride & Prejudice", authors: ["Jane Austen"] });
    expect(exclusionReason(p, duplicate)).toBe("another listing of a favorite");
  });

  it("keeps books with unknown page counts", () => {
    expect(exclusionReason(FANTASY_COZY, candidate(["Fantasy"], { pageCount: null }))).toBeNull();
  });

  it("removes fiction for nonfiction readers and books with no subjects or author", () => {
    const p = profile({ format: "nonfiction" });
    expect(exclusionReason(p, candidate(["History", "Fiction"]))).toMatch(/fiction/);
    expect(exclusionReason(FANTASY_COZY, candidate([]))).toMatch(/no subject/);
    expect(exclusionReason(FANTASY_COZY, candidate(["Fantasy"], { authors: [] }))).toMatch(/no author/);
  });
});

describe("scoring", () => {
  it("ranks a book matching interest, mood and length above a partial match", () => {
    const strong = candidate(["Fantasy", "Friendship"], { pageCount: 300 });
    const partial = candidate(["Fantasy"], { pageCount: 520 });
    const offTopic = candidate(["Cooking"], { pageCount: 300 }, { readingLogCount: 50_000 });
    const ranked = rankCandidates(FANTASY_COZY, [offTopic, partial, strong]);
    expect(ranked.map((s) => s.candidate.book.key)).toEqual([strong.book.key, partial.book.key, offTopic.book.key]);
  });

  it("records the reasons behind the score", () => {
    const scored = scoreCandidate(FANTASY_COZY, candidate(["Fantasy fiction", "Friendship"], { pageCount: 310 }, { readingLogCount: 7710 }));
    expect(scored.reasons).toEqual([
      { kind: "interest", label: "Fantasy", tag: "fantasy", subject: "Fantasy fiction" },
      { kind: "mood", label: "Cozy and comforted", tag: "friendship", subject: "Friendship" },
      { kind: "length", pages: 310, label: "medium-length" },
      { kind: "popular", readers: 7710 },
    ]);
  });

  it("credits similarity to favorites", () => {
    const hobbit = book({ title: "The Hobbit", authorKeys: ["OL26320A"], subjects: ["Dragons", "Wizards", "Fiction"] });
    const p = profile({ format: "fiction", fiction_genres: ["fantasy"] }, [hobbit]);
    const sameAuthor = scoreCandidate(p, candidate(["Fantasy"], { authorKeys: ["OL26320A"], authors: ["J.R.R. Tolkien"] }));
    const sharesTwo = scoreCandidate(p, candidate(["Fantasy", "Dragons", "Wizards"]));
    const sharesOne = scoreCandidate(p, candidate(["Fantasy", "Dragons"]));
    expect(sameAuthor.reasons).toContainEqual({ kind: "favoriteAuthor", favorite: "The Hobbit", author: "J.R.R. Tolkien" });
    expect(sharesTwo.reasons).toContainEqual({ kind: "favoriteSubject", favorite: "The Hobbit", subject: "Dragons" });
    // A single shared subject is too weak to mention.
    expect(sharesOne.reasons.some((r) => r.kind === "favoriteSubject")).toBe(false);
  });

  it("marks down a book tagged with a fiction genre but clearly nonfiction", () => {
    const novel = scoreCandidate(FANTASY_COZY, candidate(["Fantasy", "Fiction"]));
    const treatise = scoreCandidate(FANTASY_COZY, candidate(["Fantasy", "Fiction", "Political science"]));
    expect(treatise.score).toBeLessThan(novel.score - 2);
  });

  it("doesn't count 'Science fiction' as the true topic 'science'", () => {
    const questions = [
      QUESTIONS[0],
      { ...QUESTIONS[1], id: "mixed_interests", showIf: { question: "format", in: ["both"] }, options: [{ value: "science", label: "Science and nature", tags: ["science"] }] },
    ];
    const p = buildProfile(questions, { format: "both", mixed_interests: ["science"] }, []);
    const novel = scoreCandidate(p, candidate(["Science fiction"]));
    const popularScience = scoreCandidate(p, candidate(["Popular works", "Science"]));
    expect(novel.reasons.some((r) => r.kind === "interest")).toBe(false);
    expect(popularScience.reasons.some((r) => r.kind === "interest")).toBe(true);
  });

  it("prefers young adult books for young adult readers", () => {
    const ya = profile({ format: "fiction", fiction_genres: ["fantasy"], audience: "ya" });
    const yaBook = scoreCandidate(ya, candidate(["Fantasy", "Young adult fiction"]));
    const adultBook = scoreCandidate(ya, candidate(["Fantasy"]));
    expect(yaBook.score).toBeGreaterThan(adultBook.score);
  });
});

describe("poolCandidates and selectPicks", () => {
  it("merges duplicates across searches and counts the hits", () => {
    const c = candidate(["Fantasy"]);
    const pooled = poolCandidates([[c], [c], [candidate(["Fantasy"])]]);
    expect(pooled).toHaveLength(2);
    expect(pooled.find((p) => p.book.key === c.book.key)?.hits).toBe(2);
  });

  it("picks at most one book per author and per series", () => {
    const hp1 = candidate(["Fantasy"], { title: "Harry Potter and the Philosopher's Stone", authorKeys: ["R"] });
    const hp2 = candidate(["Fantasy"], { title: "Harry Potter and the Chamber of Secrets", authorKeys: ["R"] });
    const other = candidate(["Fantasy"]);
    const picks = selectPicks(FANTASY_COZY, rankCandidates(FANTASY_COZY, [hp1, hp2, other]));
    expect(picks.map((p) => p.candidate.book.key).sort()).toEqual([hp1.book.key, other.book.key].sort());
  });

  it("includes the best match for each chosen interest", () => {
    const p = profile({ format: "fiction", fiction_genres: ["fantasy", "mystery"], mood: ["cozy"] });
    const fantasy = Array.from({ length: 6 }, () => candidate(["Fantasy", "Friendship", "Cozy"], {}, { readingLogCount: 20_000 }));
    const mystery = candidate(["Mystery"]);
    const picks = selectPicks(p, rankCandidates(p, [...fantasy, mystery]));
    expect(picks).toHaveLength(5);
    expect(picks.map((s) => s.candidate.book.key)).toContain(mystery.book.key);
  });
});

describe("explain", () => {
  it("explains only what matched, naming the tag words found in Open Library's subjects", () => {
    const scored = scoreCandidate(FANTASY_COZY, candidate(["Fantasy fiction", "Friendship"], { pageCount: 310 }, { readingLogCount: 7710 }));
    expect(explain(FANTASY_COZY, scored)).toBe(
      "Open Library's subject tags mention fantasy and friendship, matching the shelves you picked (Fantasy) and the mood you chose (“Cozy and comforted”). " +
        "At about 310 pages, it fits the medium-length read you asked for. " +
        "More than 7,700 Open Library readers have it on their shelves.",
    );
  });

  it("never presents an answer label as an Open Library tag", () => {
    const scored = scoreCandidate(FANTASY_COZY, candidate(["Fiction, fantasy, general", "Juvenile fiction, friendship"], { pageCount: null }, { readingLogCount: 0 }));
    const text = explain(FANTASY_COZY, scored);
    expect(text).toBe(
      "Open Library's subject tags mention fantasy and friendship, matching the shelves you picked (Fantasy) and the mood you chose (“Cozy and comforted”).",
    );
    // Every tag word named is really in the subjects.
    for (const word of ["fantasy", "friendship"]) expect(scored.candidate.allSubjects.join(" ").toLowerCase()).toContain(word);
  });

  it("mentions a favorite's author or shared subject", () => {
    const hobbit = book({ title: "The Hobbit", authorKeys: ["T"], subjects: ["Dragons", "Wizards"] });
    const p = profile({ format: "fiction", fiction_genres: ["fantasy"] }, [hobbit]);
    const text = explain(p, scoreCandidate(p, candidate(["Fantasy", "Dragons", "Wizards"], { pageCount: null }, { readingLogCount: 10 })));
    expect(text).toContain("Like The Hobbit, one of your favorites, it's tagged “Dragons”.");
  });

  it("describes pace from the matched tag when page count is unknown", () => {
    const p = profile({ format: "fiction", fiction_genres: ["mystery"], pace: "fast" });
    const text = explain(p, scoreCandidate(p, candidate(["Mystery", "Suspense fiction"], { pageCount: null }, { readingLogCount: 0 })));
    expect(text).toContain("Its tags also mention suspense, which suits the page-turner pace you wanted.");
  });

  it("never comes out empty", () => {
    const scored = scoreCandidate(FANTASY_COZY, candidate(["Cooking"], { pageCount: null }, { readingLogCount: 0 }));
    expect(explain(FANTASY_COZY, scored)).toBe("It came up in Open Library searches based on your answers.");
  });
});

describe("refinement (More like this / Not for me)", () => {
  const liked = book({ title: "Legends & Lattes", authorKeys: ["OL9A"], subjects: ["Fantasy", "Coffee shops", "Orcs"] });

  it("rewards sharing the liked book's author or specific subjects, and records why", () => {
    const steer = { target: liked, disliked: [], shown: [liked] };
    const sameAuthor = scoreCandidate(FANTASY_COZY, candidate(["Fantasy"], { authorKeys: ["OL9A"] }), steer);
    const sharesTags = scoreCandidate(FANTASY_COZY, candidate(["Fantasy", "Coffee shops", "Orcs"]), steer);
    const unrelated = scoreCandidate(FANTASY_COZY, candidate(["Fantasy", "Dragons"]), steer);
    expect(sameAuthor.reasons.some((r) => r.kind === "likeAuthor")).toBe(true);
    expect(sharesTags.reasons).toContainEqual({
      kind: "likeSubjects",
      title: "Legends & Lattes",
      subjects: ["Coffee shops", "Orcs"],
    });
    expect(unrelated.reasons.some((r) => r.kind === "likeAuthor" || r.kind === "likeSubjects")).toBe(false);
    expect(sharesTags.score).toBeGreaterThan(unrelated.score + 4);
  });

  it("leaves out books by a Not for me author and marks down books much like it", () => {
    const rejected = book({ authorKeys: ["OL77A"], subjects: ["Vampires", "Gothic fiction", "Fantasy"] });
    const steer = { disliked: [rejected], shown: [rejected] };
    expect(exclusionReason(FANTASY_COZY, candidate(["Fantasy"], { authorKeys: ["OL77A"] }), { steer })).toBe(
      "by an author marked Not for me",
    );
    const similar = scoreCandidate(FANTASY_COZY, candidate(["Fantasy", "Vampires", "Gothic fiction"]), steer);
    const different = scoreCandidate(FANTASY_COZY, candidate(["Fantasy", "Dragons", "Wizards"]), steer);
    expect(similar.score).toBeLessThan(different.score);
  });

  it("skips other listings of a book already shown", () => {
    const shown = book({ title: "Pride and Prejudice", authors: ["Jane Austen"] });
    const relisted = candidate(["Fiction"], { title: "Pride & Prejudice", authors: ["Jane Austen"] });
    expect(exclusionReason(FANTASY_COZY, relisted, { steer: { disliked: [], shown: [shown] } })).toBe(
      "another listing of a book already shown",
    );
  });

  it("avoids the authors and series of books already on the page", () => {
    const onPage = book({ title: "The Name of the Wind", authorKeys: ["OL5A"] });
    const ranked = rankCandidates(FANTASY_COZY, [
      candidate(["Fantasy"], { title: "The Wise Man's Fear", authorKeys: ["OL5A"] }),
      candidate(["Fantasy"], { title: "The Name of the Wind 2", authorKeys: ["OL6A"] }),
      candidate(["Fantasy"], { title: "Something Else", authorKeys: ["OL7A"] }),
    ]);
    const picks = selectPicks(FANTASY_COZY, ranked, 3, { taken: [onPage], byInterest: false });
    expect(picks.map((p) => p.candidate.book.title)).toEqual(["Something Else"]);
  });

  it("searches by the liked book's specific subjects and its author", () => {
    const queries = buildLikeQueries(FANTASY_COZY, liked);
    expect(queries[0]).toBe("subject_key:coffee_shops subject_key:orcs language:eng");
    expect(queries).toContain("subject_key:coffee_shops language:eng");
    expect(queries).toContain("author_key:OL9A language:eng");
    // Author keys that don't look like Open Library keys are never put in a query.
    expect(buildLikeQueries(FANTASY_COZY, { ...liked, authorKeys: ["OL9A language:fre"] }).join(" ")).not.toContain(
      "author_key",
    );
  });

  it("says which book a More like this pick resembles, using real shared tags", () => {
    const steer = { target: liked, disliked: [], shown: [liked] };
    const scored = scoreCandidate(
      FANTASY_COZY,
      candidate(["Fantasy", "Coffee shops", "Orcs"], { authors: ["Travis Baldree"], authorKeys: ["OL9A"] }),
      steer,
    );
    expect(explain(FANTASY_COZY, scored).split(". ")[0]).toBe(
      "You asked for more like Legends & Lattes: it's also by Travis Baldree, and Open Library tags both books with “Coffee shops” and “Orcs”",
    );
  });
});

describe("refinement quality", () => {
  it("skips an omnibus that contains a book already shown", () => {
    const shown = book({ title: "The Da Vinci Code", authors: ["Dan Brown"], authorKeys: ["OL39307A"] });
    const omnibus = candidate(["Thrillers"], {
      title: "Novels (Angels & Demons / Da Vinci Code)",
      authors: ["Dan Brown"],
      authorKeys: ["OL39307A"],
    });
    expect(exclusionReason(FANTASY_COZY, omnibus, { steer: { disliked: [], shown: [shown] } })).toBe(
      "a collection including a book already shown",
    );
    // A different author's book with a similar phrase in its title is fine.
    const other = candidate(["Thrillers"], { title: "Code Breakers of the Da Vinci Code", authorKeys: ["OL1A"] });
    expect(exclusionReason(FANTASY_COZY, other, { steer: { disliked: [], shown: [shown] } })).toBeNull();
  });

  it("ignores catalog fields like series: when comparing books", () => {
    expect(specificSubjects(["series:Legends & Lattes", "Orcs"])).toEqual(["Orcs"]);
  });

  it("doesn't treat a shared genre or mood tag as similarity", () => {
    // "Mystery" is a genre the test quiz offers, though this reader didn't pick it.
    const liked = book({ subjects: ["Mystery", "Fantasy", "Coffee shops"] });
    const scored = scoreCandidate(FANTASY_COZY, candidate(["Fantasy", "Mystery"]), {
      target: liked,
      disliked: [],
      shown: [liked],
    });
    expect(scored.reasons.some((r) => r.kind === "likeSubjects")).toBe(false);
  });

  it("doesn't mark down the reader's own genre after Not for me", () => {
    const rejected = book({ authorKeys: ["OL77A"], subjects: ["Fantasy", "Cozy", "Friendship"] });
    const steer = { disliked: [rejected], shown: [rejected] };
    const plain = scoreCandidate(FANTASY_COZY, candidate(["Fantasy", "Cozy", "Friendship"]));
    const steered = scoreCandidate(FANTASY_COZY, candidate(["Fantasy", "Cozy", "Friendship"]), steer);
    expect(steered.score).toBe(plain.score);
  });
});

describe("audience", () => {
  it("leaves out children's books for adult readers but keeps young adult ones, marked down", () => {
    expect(exclusionReason(FANTASY_COZY, candidate(["Fantasy", "Juvenile fiction", "Young adult fiction"]))).toBe(
      "a children's book for an adult reader (tagged “Juvenile fiction”)",
    );
    expect(exclusionReason(FANTASY_COZY, candidate(["Fantasy", "Young adult fiction"]))).toBeNull();
    const adultBook = scoreCandidate(FANTASY_COZY, candidate(["Fantasy"]));
    const youngAdult = scoreCandidate(FANTASY_COZY, candidate(["Fantasy", "Young adult fiction"]));
    expect(youngAdult.score).toBeLessThan(adultBook.score);
  });
});
