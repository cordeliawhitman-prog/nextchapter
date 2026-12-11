import { describe, expect, it } from "vitest";
import { parseQuestionRows, QuestionDataError } from "@/lib/quiz/parse";

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: "format",
    screen: "format",
    sort_order: 10,
    prompt: "What are you in the mood for?",
    helper_text: null,
    type: "single",
    options: [
      { value: "fiction", label: "A story" },
      { value: "nonfiction", label: "Something true" },
    ],
    max_choices: null,
    is_required: true,
    show_if: null,
    ...overrides,
  };
}

describe("parseQuestionRows", () => {
  it("converts rows to camelCase questions and drops nulls", () => {
    const [q] = parseQuestionRows([row()]);
    expect(q).toEqual({
      id: "format",
      screen: "format",
      sortOrder: 10,
      prompt: "What are you in the mood for?",
      type: "single",
      options: [
        { value: "fiction", label: "A story" },
        { value: "nonfiction", label: "Something true" },
      ],
      isRequired: true,
    });
  });

  it("sorts by sort_order", () => {
    const questions = parseQuestionRows([
      row({ id: "b", sort_order: 20 }),
      row({ id: "a", sort_order: 5 }),
    ]);
    expect(questions.map((q) => q.id)).toEqual(["a", "b"]);
  });

  it("keeps branching rules and choice limits", () => {
    const [, genres] = parseQuestionRows([
      row(),
      row({
        id: "fiction_genres",
        sort_order: 20,
        type: "multi",
        max_choices: 3,
        show_if: { question: "format", in: ["fiction"] },
      }),
    ]);
    expect(genres.maxChoices).toBe(3);
    expect(genres.showIf).toEqual({ question: "format", in: ["fiction"] });
  });

  it("allows a books question with no options", () => {
    const [q] = parseQuestionRows([
      row({ id: "favorites", type: "books", options: [], max_choices: 3, is_required: false }),
    ]);
    expect(q.type).toBe("books");
  });

  it("rejects an unknown question type with a readable message", () => {
    expect(() => parseQuestionRows([row({ type: "slider" })])).toThrow(
      /Question format is invalid at "type"/,
    );
  });

  it("rejects a choice question with fewer than two options", () => {
    expect(() =>
      parseQuestionRows([row({ options: [{ value: "only", label: "Only" }] })]),
    ).toThrow(QuestionDataError);
  });

  it("rejects duplicate ids", () => {
    expect(() => parseQuestionRows([row(), row()])).toThrow(/Duplicate question id/);
  });

  it("rejects branching on a question that doesn't exist", () => {
    expect(() =>
      parseQuestionRows([row({ show_if: { question: "missing", in: ["x"] } })]),
    ).toThrow(/unknown question "missing"/);
  });
});
