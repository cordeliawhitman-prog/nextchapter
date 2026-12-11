import { questionRowSchema, type Question } from "@/lib/quiz/types";

export class QuestionDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuestionDataError";
  }
}

/**
 * Validates raw database rows and converts them to Question objects, sorted
 * by sort_order. Throws QuestionDataError with a readable message if the
 * data is malformed, so a bad seed fails loudly instead of breaking the quiz.
 */
export function parseQuestionRows(rows: unknown[]): Question[] {
  const questions = rows.map((row, index) => {
    const result = questionRowSchema.safeParse(row);
    if (!result.success) {
      const id =
        typeof row === "object" && row !== null && "id" in row ? String(row.id) : `#${index}`;
      const issue = result.error.issues[0];
      throw new QuestionDataError(
        `Question ${id} is invalid at "${issue.path.join(".")}": ${issue.message}`,
      );
    }
    const r = result.data;
    const question: Question = {
      id: r.id,
      screen: r.screen,
      sortOrder: r.sort_order,
      prompt: r.prompt,
      type: r.type,
      options: r.options,
      isRequired: r.is_required,
    };
    if (r.helper_text) question.helperText = r.helper_text;
    if (r.max_choices !== null) question.maxChoices = r.max_choices;
    if (r.show_if) question.showIf = r.show_if;
    return question;
  });

  const ids = new Set<string>();
  for (const q of questions) {
    if (ids.has(q.id)) throw new QuestionDataError(`Duplicate question id "${q.id}".`);
    ids.add(q.id);
    if ((q.type === "single" || q.type === "multi") && q.options.length < 2) {
      throw new QuestionDataError(`Question ${q.id} needs at least two options.`);
    }
    if (q.showIf && !questions.some((other) => other.id === q.showIf!.question)) {
      throw new QuestionDataError(
        `Question ${q.id} depends on unknown question "${q.showIf.question}".`,
      );
    }
  }

  return questions.sort((a, b) => a.sortOrder - b.sortOrder);
}
