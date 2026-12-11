import { FavoriteBooksPicker } from "@/components/books/FavoriteBooksPicker";
import { ChoiceOption } from "@/components/quiz/ChoiceOption";
import { toggleChoice, type AnswerValue } from "@/lib/quiz/engine";
import type { BookSummary } from "@/lib/openlibrary/parse";
import type { Question } from "@/lib/quiz/types";

/** State and handlers for the favorite-books question. */
export type FavoritesControl = {
  books: BookSummary[];
  onAdd: (book: BookSummary) => void;
  onRemove: (key: string) => void;
};

type QuestionFieldsetProps = {
  question: Question;
  value: AnswerValue | undefined;
  onChange: (value: AnswerValue) => void;
  /** The first question on a screen gets the large heading and receives focus. */
  primary: boolean;
  headingId?: string;
  showError: boolean;
  favorites?: FavoritesControl;
};

export function QuestionFieldset({
  question,
  value,
  onChange,
  primary,
  headingId,
  showError,
  favorites,
}: QuestionFieldsetProps) {
  const errorId = `${question.id}-error`;
  const helperId = `${question.id}-helper`;
  const chosen = value === undefined ? [] : Array.isArray(value) ? value : [value];
  const atLimit =
    question.type === "multi" && question.maxChoices !== undefined && chosen.length >= question.maxChoices;

  // The first question on a screen is the page's main heading.
  const Heading = primary ? "h1" : "h2";
  const describedBy = [question.helperText && helperId, showError && errorId].filter(Boolean).join(" ");

  return (
    <fieldset aria-describedby={describedBy || undefined} className="min-w-0">
      <legend className="mb-1 w-full">
        <Heading
          id={headingId}
          tabIndex={primary ? -1 : undefined}
          className={`text-ink outline-none ${primary ? "text-4xl sm:text-5xl" : "mt-10 text-3xl sm:text-[2.1rem]"}`}
        >
          {question.prompt}
        </Heading>
      </legend>
      {question.helperText && (
        <p id={helperId} className="mt-3 max-w-xl text-ink-soft">
          {question.helperText}
        </p>
      )}

      {question.type === "books" ? (
        favorites && (
          <FavoriteBooksPicker
            favorites={favorites.books}
            max={question.maxChoices ?? 3}
            onAdd={favorites.onAdd}
            onRemove={favorites.onRemove}
          />
        )
      ) : (
        <div
          className={`mt-6 grid gap-2.5 ${question.options.length > 5 ? "sm:grid-cols-2" : ""}`}
        >
          {question.options.map((option) => {
            const checked = chosen.includes(option.value);
            return (
              <ChoiceOption
                key={option.value}
                type={question.type === "single" ? "radio" : "checkbox"}
                name={question.id}
                value={option.value}
                label={option.label}
                description={option.description}
                checked={checked}
                disabled={atLimit && !checked && !option.exclusive}
                onChange={() =>
                  onChange(
                    question.type === "single"
                      ? option.value
                      : toggleChoice(question, value, option.value),
                  )
                }
              />
            );
          })}
        </div>
      )}

      {question.type === "multi" && question.maxChoices && (
        <p className="mt-3 text-sm text-ink-soft" aria-live="polite">
          {atLimit
            ? `That's ${question.maxChoices}. Unselect one to pick something else.`
            : `${chosen.length} of ${question.maxChoices} chosen`}
        </p>
      )}

      {showError && (
        <p id={errorId} role="alert" className="mt-3 text-burgundy">
          {question.type === "single" ? "Choose an answer to continue." : "Choose at least one to continue."}
        </p>
      )}
    </fieldset>
  );
}
