import type { BookSummary } from "@/lib/openlibrary/parse";
import { answerLabels, type Answers, type Screen } from "@/lib/quiz/engine";

type QuizReviewProps = {
  screens: Screen[];
  answers: Answers;
  favorites: BookSummary[];
  onEdit: (screenIndex: number) => void;
  headingId: string;
};

/** Summary of every answer, each with a way back to change it. */
export function QuizReview({ screens, answers, favorites, onEdit, headingId }: QuizReviewProps) {
  return (
    <section aria-labelledby={headingId}>
      <h1 id={headingId} tabIndex={-1} className="text-4xl text-ink outline-none sm:text-5xl">
        Here&apos;s what you told us
      </h1>
      <p className="mt-3 text-ink-soft">Change anything before we look for your books.</p>

      <dl className="mt-8 divide-y divide-rule border-y border-rule">
        {screens.map((screen, index) =>
          screen.questions.map((question, qIndex) => {
            const labels = answerLabels(question, answers);
            const shown =
              question.type === "books"
                ? favorites.length > 0
                  ? favorites.map((book) => book.title).join("; ")
                  : "None added"
                : labels.length > 0
                  ? labels.join(", ")
                  : "Not answered";
            return (
              <div
                key={question.id}
                className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[1fr_auto] sm:items-baseline"
              >
                <dt className="text-sm text-ink-soft">{question.prompt}</dt>
                <dd className="flex items-baseline justify-between gap-4 sm:col-start-1 sm:row-start-2">
                  <span className="text-ink">{shown}</span>
                </dd>
                {qIndex === 0 && (
                  <dd className="sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:self-center">
                    <button
                      type="button"
                      onClick={() => onEdit(index)}
                      className="cursor-pointer text-sm text-forest underline decoration-gold decoration-2 underline-offset-4 hover:decoration-forest"
                    >
                      Change<span className="sr-only">: {question.prompt}</span>
                    </button>
                  </dd>
                )}
              </div>
            );
          }),
        )}
      </dl>
    </section>
  );
}
