/**
 * Quiz branching engine: pure functions with no React or database code,
 * so every rule can be unit-tested.
 *
 * Branching works by visibility, not "next question" pointers: each question
 * may have a show_if rule, and the screens are recomputed from the current
 * answers every time. Changing an earlier answer automatically hides later
 * questions that no longer apply, and pruneAnswers() drops their answers.
 */
import type { Question } from "@/lib/quiz/types";

export type AnswerValue = string | string[];
export type Answers = Record<string, AnswerValue>;

export type Screen = {
  id: string;
  questions: Question[];
};

function asArray(value: AnswerValue | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/** True when the question's show_if rule matches the current answers. */
export function isVisible(question: Question, answers: Answers): boolean {
  if (!question.showIf) return true;
  const chosen = asArray(answers[question.showIf.question]);
  return chosen.some((value) => question.showIf!.in.includes(value));
}

/**
 * Removes answers that no longer apply: answers to hidden questions, values
 * that aren't valid options, and extra choices beyond max_choices. Repeats
 * until stable, so chains of dependent questions are handled.
 */
export function pruneAnswers(questions: Question[], answers: Answers): Answers {
  let current: Answers = { ...answers };
  for (let pass = 0; pass < questions.length + 1; pass++) {
    const next: Answers = {};
    for (const question of questions) {
      const value = current[question.id];
      if (value === undefined || !isVisible(question, current)) continue;
      const cleaned = cleanValue(question, value);
      if (cleaned !== undefined) next[question.id] = cleaned;
    }
    if (JSON.stringify(next) === JSON.stringify(current)) return next;
    current = next;
  }
  return current;
}

function cleanValue(question: Question, value: AnswerValue): AnswerValue | undefined {
  if (question.type === "books") return undefined; // favorites live in their own column
  const allowed = new Set(question.options.map((o) => o.value));

  if (question.type === "single") {
    const single = Array.isArray(value) ? value[0] : value;
    return single !== undefined && allowed.has(single) ? single : undefined;
  }

  let values = [...new Set(asArray(value))].filter((v) => allowed.has(v));
  const exclusive = question.options.find((o) => o.exclusive && values.includes(o.value));
  if (exclusive) values = [exclusive.value];
  if (question.maxChoices) values = values.slice(0, question.maxChoices);
  return values.length > 0 ? values : undefined;
}

/** Groups the visible questions into screens, in sort order. */
export function buildScreens(questions: Question[], answers: Answers): Screen[] {
  const screens: Screen[] = [];
  for (const question of questions) {
    if (!isVisible(question, answers)) continue;
    const last = screens[screens.length - 1];
    if (last && last.id === question.screen) {
      last.questions.push(question);
    } else {
      screens.push({ id: question.screen, questions: [question] });
    }
  }
  return screens;
}

/**
 * Every screen id in quiz order, including branches not chosen yet. Used for
 * progress so the total doesn't change when the first answer reveals a branch.
 */
export function allScreenIds(questions: Question[]): string[] {
  const ids: string[] = [];
  for (const question of questions) {
    if (ids[ids.length - 1] !== question.screen && !ids.includes(question.screen)) {
      ids.push(question.screen);
    }
  }
  return ids;
}

/** True when a required question has a usable answer (optional ones always pass). */
export function isAnswered(question: Question, answers: Answers): boolean {
  if (!question.isRequired || question.type === "books") return true;
  return asArray(answers[question.id]).length > 0;
}

export function isScreenComplete(screen: Screen, answers: Answers): boolean {
  return screen.questions.every((q) => isAnswered(q, answers));
}

/** Index of the first screen still missing a required answer, or -1 if none. */
export function firstIncompleteScreen(screens: Screen[], answers: Answers): number {
  return screens.findIndex((screen) => !isScreenComplete(screen, answers));
}

/**
 * Returns the new answer for a multi-choice question after the user toggles
 * one option. Exclusive options (like "Nothing in particular") clear the
 * others, and choosing a regular option clears an exclusive one. Choices
 * beyond max_choices are refused (the current answer is returned unchanged).
 */
export function toggleChoice(question: Question, current: AnswerValue | undefined, value: string): string[] {
  const chosen = asArray(current);
  if (chosen.includes(value)) return chosen.filter((v) => v !== value);

  const option = question.options.find((o) => o.value === value);
  if (!option) return chosen;
  if (option.exclusive) return [value];

  const withoutExclusive = chosen.filter(
    (v) => !question.options.find((o) => o.value === v)?.exclusive,
  );
  if (question.maxChoices && withoutExclusive.length >= question.maxChoices) return chosen;
  return [...withoutExclusive, value];
}

/**
 * Where a returning reader should pick up. Returns a screen index, or
 * screens.length for the review step. Uses the remembered screen when it's
 * still valid and not past the first unanswered screen; otherwise the first
 * unanswered screen; otherwise review.
 */
export function resumeIndex(
  screens: Screen[],
  answers: Answers,
  rememberedScreenId: string | null,
): number {
  const firstIncomplete = firstIncompleteScreen(screens, answers);
  const limit = firstIncomplete === -1 ? screens.length : firstIncomplete;
  if (rememberedScreenId === "review") return limit;
  const remembered = screens.findIndex((s) => s.id === rememberedScreenId);
  if (remembered !== -1 && remembered <= limit) return remembered;
  return limit;
}

/** Human-readable labels for an answer, for the review screen. */
export function answerLabels(question: Question, answers: Answers): string[] {
  return asArray(answers[question.id])
    .map((value) => question.options.find((o) => o.value === value)?.label)
    .filter((label): label is string => Boolean(label));
}
