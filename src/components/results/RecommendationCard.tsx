"use client";

import { useId, useState, type ReactNode } from "react";
import { BookCover } from "@/components/books/BookCover";
import { workUrl } from "@/lib/openlibrary/parse";
import { SOURCE_LABELS, type Feedback, type Recommendation } from "@/lib/recommend/types";

const LONG_DESCRIPTION = 320;

export type PendingAction = "save" | Feedback | null;

export function bookDetails(book: Recommendation["book"]): string {
  const parts = [book.authors.length > 0 ? book.authors.slice(0, 2).join(" and ") : "Unknown author"];
  if (book.firstPublishYear) parts.push(`first published ${book.firstPublishYear}`);
  if (book.pageCount) parts.push(`about ${book.pageCount} pages`);
  return parts.join(" · ");
}

/** The page anchor for a pick, used by "See them" links. */
export function pickAnchor(bookKey: string): string {
  return `pick-${bookKey.replace(/\W/g, "")}`;
}

const actionClasses =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 border border-rule bg-parchment px-4 text-sm text-ink transition-colors hover:border-forest hover:text-forest disabled:cursor-not-allowed disabled:opacity-50";

function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill={filled ? "currentColor" : "none"}>
      <path d="M4 2h8v12l-4-3-4 3z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

type Props = {
  recommendation: Recommendation;
  /** Number shown beside the cover (its place in the visible list). */
  position: number;
  saved: boolean;
  pending: PendingAction;
  /** False while another request is running or once the quiz has reached its limit. */
  canRefine: boolean;
  /** A short message under the actions (e.g. "Added 3 books like this…"). */
  note?: ReactNode;
  onToggleSave: () => void;
  onRefine: (action: Feedback) => void;
};

/** One recommended book: cover, details, why it was picked, Open Library's description and actions. */
export function RecommendationCard({
  recommendation,
  position,
  saved,
  pending,
  canRefine,
  note,
  onToggleSave,
  onRefine,
}: Props) {
  const { book, description, explanation, source, feedback } = recommendation;
  const [expanded, setExpanded] = useState(false);
  const descriptionId = useId();
  const long = (description?.length ?? 0) > LONG_DESCRIPTION;
  const titleId = `${descriptionId}-title`;

  return (
    <article
      id={pickAnchor(book.key)}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="grid scroll-mt-6 gap-x-8 gap-y-5 border-t border-rule py-10 sm:grid-cols-[auto_1fr]"
    >
      <div className="flex items-start gap-5 sm:flex-col sm:gap-4">
        <span aria-hidden="true" className="font-display text-3xl leading-none text-burgundy sm:text-4xl">
          {String(position).padStart(2, "0")}
        </span>
        <BookCover coverId={book.coverId} size="md" />
      </div>

      <div className="min-w-0">
        <p className="text-xs font-medium tracking-[0.12em] text-forest uppercase">
          <span className="mr-2 inline-block h-px w-6 translate-y-[-3px] bg-gold" aria-hidden="true" />
          {SOURCE_LABELS[source]}
        </p>
        <h2 id={titleId} className="mt-3 text-3xl text-ink sm:text-[2.1rem]">
          {book.title}
        </h2>
        <p className="mt-1 text-ink-soft">{bookDetails(book)}</p>

        <div className="mt-5 border-l-2 border-gold pl-4">
          <h3 className="text-sm font-medium text-ink">Why it fits</h3>
          <p className="mt-1 text-ink">{explanation}</p>
          {source === "ai" && (
            <p className="mt-2 text-xs text-ink-soft">
              Chosen by a small AI model on this computer from books our matching rules found. AI notes can get
              details wrong, so check the Open Library details below.
            </p>
          )}
        </div>

        <div className="mt-5">
          <h3 className="text-sm font-medium text-ink">From Open Library</h3>
          {description ? (
            <>
              <p
                id={descriptionId}
                className={`mt-1 whitespace-pre-line text-ink-soft ${long && !expanded ? "line-clamp-4" : ""}`}
              >
                {description}
              </p>
              {long && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={descriptionId}
                  onClick={() => setExpanded((open) => !open)}
                  className="mt-1 cursor-pointer text-sm text-forest underline decoration-gold decoration-2 underline-offset-4 hover:decoration-forest"
                >
                  {expanded ? "Show less" : "Read the full description"}
                </button>
              )}
            </>
          ) : (
            <p className="mt-1 text-ink-soft italic">No English description available from Open Library.</p>
          )}
        </div>

        <div role="group" aria-label={`Actions for ${book.title}`} className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-pressed={saved}
            disabled={pending === "save"}
            onClick={onToggleSave}
            className={`${actionClasses} ${saved ? "border-forest text-forest" : ""}`}
          >
            <BookmarkIcon filled={saved} />
            {saved ? "Saved" : "Save"}
            {/* Button names include the title so a list of buttons still makes sense. */}
            <span className="sr-only">: {book.title}</span>
          </button>
          <button
            type="button"
            disabled={!canRefine}
            aria-busy={pending === "more_like_this"}
            onClick={() => onRefine("more_like_this")}
            className={actionClasses}
          >
            {pending === "more_like_this" ? "Finding similar books…" : "More like this"}
            <span className="sr-only">: {book.title}</span>
          </button>
          <button
            type="button"
            disabled={!canRefine}
            aria-busy={pending === "not_for_me"}
            onClick={() => onRefine("not_for_me")}
            className={actionClasses}
          >
            {pending === "not_for_me" ? "Finding a replacement…" : "Not for me"}
            <span className="sr-only">: {book.title}</span>
          </button>
          <a
            href={workUrl(book.key)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-forest underline decoration-gold decoration-2 underline-offset-4 hover:decoration-forest sm:ml-2"
          >
            View on Open Library
            <span className="sr-only">: {book.title}</span>
            <span aria-hidden="true">↗</span>
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>

        {feedback === "more_like_this" && !note && (
          <p className="mt-3 text-sm text-ink-soft">You asked for more like this one.</p>
        )}
        {note && <div className="mt-3 text-sm">{note}</div>}
      </div>
    </article>
  );
}
