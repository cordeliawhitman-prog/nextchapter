import { describe, expect, it } from "vitest";
import {
  allScreenIds,
  answerLabels,
  buildScreens,
  firstIncompleteScreen,
  isScreenComplete,
  isVisible,
  pruneAnswers,
  resumeIndex,
  toggleChoice,
  type Answers,
} from "@/lib/quiz/engine";
import type { Question } from "@/lib/quiz/types";

// A small quiz mirroring the real seed's structure.
const q = (overrides: Partial<Question> & Pick<Question, "id">): Question => ({
  screen: overrides.id,
  sortOrder: 0,
  prompt: overrides.id,
  type: "single",
  options: [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
  ],
  isRequired: true,
  ...overrides,
});

const QUESTIONS: Question[] = [
  q({
    id: "format",
    sortOrder: 10,
    options: [
      { value: "fiction", label: "A story" },
      { value: "nonfiction", label: "Something true" },
      { value: "both", label: "Surprise me" },
    ],
  }),
  q({
    id: "fiction_genres",
    screen: "genres",
    sortOrder: 20,
    type: "multi",
    maxChoices: 3,
    options: ["fantasy", "mystery", "romance", "horror"].map((v) => ({ value: v, label: v })),
    showIf: { question: "format", in: ["fiction"] },
  }),
  q({
    id: "nonfiction_topics",
    screen: "genres",
    sortOrder: 21,
    type: "multi",
    maxChoices: 3,
    options: ["history", "science"].map((v) => ({ value: v, label: v })),
    showIf: { question: "format", in: ["nonfiction"] },
  }),
  q({ id: "reading_time", screen: "time_length", sortOrder: 50 }),
  q({ id: "length", screen: "time_length", sortOrder: 51 }),
  q({
    id: "avoid",
    sortOrder: 70,
    type: "multi",
    options: [
      { value: "war", label: "War" },
      { value: "grief", label: "Grief" },
      { value: "none", label: "Nothing in particular", exclusive: true },
    ],
  }),
  q({ id: "favorites", sortOrder: 80, type: "books", options: [], maxChoices: 3, isRequired: false }),
];

const byId = (id: string) => QUESTIONS.find((x) => x.id === id)!;

describe("isVisible", () => {
  it("shows questions without a rule", () => {
    expect(isVisible(byId("format"), {})).toBe(true);
  });

  it("follows show_if", () => {
    expect(isVisible(byId("fiction_genres"), { format: "fiction" })).toBe(true);
    expect(isVisible(byId("fiction_genres"), { format: "nonfiction" })).toBe(false);
    expect(isVisible(byId("fiction_genres"), {})).toBe(false);
  });
});

describe("buildScreens", () => {
  it("shows the fiction genre screen for fiction readers", () => {
    const screens = buildScreens(QUESTIONS, { format: "fiction" });
    expect(screens.map((s) => s.id)).toEqual(["format", "genres", "time_length", "avoid", "favorites"]);
    expect(screens[1].questions.map((x) => x.id)).toEqual(["fiction_genres"]);
  });

  it("swaps in topic questions for nonfiction readers", () => {
    const screens = buildScreens(QUESTIONS, { format: "nonfiction" });
    expect(screens[1].questions.map((x) => x.id)).toEqual(["nonfiction_topics"]);
  });

  it("puts questions that share a screen together", () => {
    const screens = buildScreens(QUESTIONS, { format: "fiction" });
    expect(screens[2].questions.map((x) => x.id)).toEqual(["reading_time", "length"]);
  });

  it("keeps the screen count stable across branches", () => {
    const fiction = buildScreens(QUESTIONS, { format: "fiction" }).length;
    const nonfiction = buildScreens(QUESTIONS, { format: "nonfiction" }).length;
    expect(fiction).toBe(nonfiction);
  });
});

describe("allScreenIds", () => {
  it("counts the branching screen before any answer is given", () => {
    expect(allScreenIds(QUESTIONS)).toEqual(["format", "genres", "time_length", "avoid", "favorites"]);
    expect(allScreenIds(QUESTIONS)).toHaveLength(buildScreens(QUESTIONS, { format: "fiction" }).length);
  });
});

describe("pruneAnswers", () => {
  it("drops genre answers when the reader switches to nonfiction", () => {
    const answers: Answers = { format: "nonfiction", fiction_genres: ["fantasy"], reading_time: "a" };
    expect(pruneAnswers(QUESTIONS, answers)).toEqual({ format: "nonfiction", reading_time: "a" });
  });

  it("removes values that aren't options and unknown questions", () => {
    expect(pruneAnswers(QUESTIONS, { format: "poetry", mystery_question: "x" })).toEqual({});
  });

  it("trims choices beyond the limit and removes duplicates", () => {
    const pruned = pruneAnswers(QUESTIONS, {
      format: "fiction",
      fiction_genres: ["fantasy", "fantasy", "mystery", "romance", "horror"],
    });
    expect(pruned.fiction_genres).toEqual(["fantasy", "mystery", "romance"]);
  });

  it("keeps only the exclusive option when it's mixed with others", () => {
    expect(pruneAnswers(QUESTIONS, { avoid: ["war", "none"] }).avoid).toEqual(["none"]);
  });

  it("never stores the books question in answers", () => {
    expect(pruneAnswers(QUESTIONS, { favorites: ["x"] })).toEqual({});
  });
});

describe("completion", () => {
  it("requires every required question on a screen", () => {
    const [, , timeLength] = buildScreens(QUESTIONS, { format: "fiction" });
    expect(isScreenComplete(timeLength, { reading_time: "a" })).toBe(false);
    expect(isScreenComplete(timeLength, { reading_time: "a", length: "b" })).toBe(true);
  });

  it("treats the optional favorites screen as complete", () => {
    const screens = buildScreens(QUESTIONS, { format: "fiction" });
    expect(isScreenComplete(screens[screens.length - 1], {})).toBe(true);
  });

  it("finds the first screen that still needs an answer", () => {
    const answers: Answers = { format: "fiction", fiction_genres: ["fantasy"] };
    const screens = buildScreens(QUESTIONS, answers);
    expect(firstIncompleteScreen(screens, answers)).toBe(2);
  });

  it("returns -1 when everything required is answered", () => {
    const answers: Answers = {
      format: "fiction",
      fiction_genres: ["fantasy"],
      reading_time: "a",
      length: "a",
      avoid: ["none"],
    };
    expect(firstIncompleteScreen(buildScreens(QUESTIONS, answers), answers)).toBe(-1);
  });
});

describe("toggleChoice", () => {
  const genres = byId("fiction_genres");
  const avoid = byId("avoid");

  it("adds and removes a choice", () => {
    expect(toggleChoice(genres, undefined, "fantasy")).toEqual(["fantasy"]);
    expect(toggleChoice(genres, ["fantasy", "mystery"], "fantasy")).toEqual(["mystery"]);
  });

  it("refuses a choice beyond the limit", () => {
    expect(toggleChoice(genres, ["fantasy", "mystery", "romance"], "horror")).toEqual([
      "fantasy",
      "mystery",
      "romance",
    ]);
  });

  it("lets an exclusive option replace the others", () => {
    expect(toggleChoice(avoid, ["war", "grief"], "none")).toEqual(["none"]);
  });

  it("clears the exclusive option when a regular one is chosen", () => {
    expect(toggleChoice(avoid, ["none"], "war")).toEqual(["war"]);
  });

  it("ignores values that aren't options", () => {
    expect(toggleChoice(genres, ["fantasy"], "cookbooks")).toEqual(["fantasy"]);
  });
});

describe("resumeIndex", () => {
  const partial: Answers = { format: "fiction", fiction_genres: ["fantasy"] };
  const screens = buildScreens(QUESTIONS, partial);
  const complete: Answers = { ...partial, reading_time: "a", length: "a", avoid: ["none"] };
  const completeScreens = buildScreens(QUESTIONS, complete);

  it("starts a brand-new quiz at the first screen", () => {
    expect(resumeIndex(buildScreens(QUESTIONS, {}), {}, null)).toBe(0);
  });

  it("returns to the remembered screen", () => {
    expect(resumeIndex(screens, partial, "genres")).toBe(1);
  });

  it("never skips past an unanswered screen", () => {
    expect(resumeIndex(screens, partial, "favorites")).toBe(2);
  });

  it("falls back to the first unanswered screen when the memory is stale", () => {
    expect(resumeIndex(screens, partial, "deleted_screen")).toBe(2);
  });

  it("returns to the optional favorites screen when that's where the reader was", () => {
    expect(resumeIndex(completeScreens, complete, "favorites")).toBe(4);
  });

  it("goes to review when everything is answered", () => {
    expect(resumeIndex(completeScreens, complete, null)).toBe(completeScreens.length);
    expect(resumeIndex(completeScreens, complete, "review")).toBe(completeScreens.length);
  });
});

describe("answerLabels", () => {
  it("returns labels in the order chosen", () => {
    expect(answerLabels(byId("avoid"), { avoid: ["grief", "war"] })).toEqual(["Grief", "War"]);
    expect(answerLabels(byId("format"), { format: "both" })).toEqual(["Surprise me"]);
    expect(answerLabels(byId("format"), {})).toEqual([]);
  });
});
