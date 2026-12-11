"use client";

import { useId, useState } from "react";
import { BookCover } from "@/components/books/BookCover";
import { workUrl } from "@/lib/openlibrary/parse";
import { SOURCE_LABELS, type Recommendation } from "@/lib/recommend/types";

const LONG_DESCRIPTION = 320;

function details(recommendation: Recommendation): string {
  const { book } = recommendation;
  const parts = [book.authors.length > 0 ? book.authors.slice(0, 2).join(" and ") : "Unknown author"];
  if (book.firstPublishYear) parts.push(`first published ${book.firstPublishYear}`);
  if (book.pageCount) parts.push(`about ${book.pageCount} pages`);
  return parts.join(" · ");
}

/** One recommended book: cover, details, why it was picked, and Open Library's description. */
export function RecommendationCard({ recommendation }: { recommendation: Recommendation }) {
  const { book, description, explanation, source, rank } = recommendation;
  const [expanded, setExpanded] = useState(false);
  const descriptionId = useId();
  const long = (description?.length ?? 0) > LONG_DESCRIPTION;

  return (
    <article aria-labelledby={`${descriptionId}-title`} className="grid gap-x-8 gap-y-5 border-t border-rule py-10 sm:grid-cols-[auto_1fr]">
      <div className="flex items-start gap-5 sm:flex-col sm:gap-4">
        <span aria-hidden="true" className="font-display text-3xl leading-none text-burgundy sm:text-4xl">
          {String(rank).padStart(2, "0")}
        </span>
        <BookCover coverId={book.coverId} size="md" />
      </div>

      <div className="min-w-0">
        <p className="text-xs font-medium tracking-[0.12em] text-forest uppercase">
          <span className="mr-2 inline-block h-px w-6 translate-y-[-3px] bg-gold" aria-hidden="true" />
          {SOURCE_LABELS[source]}
        </p>
        <h2 id={`${descriptionId}-title`} className="mt-3 text-3xl text-ink sm:text-[2.1rem]">
          {book.title}
        </h2>
        <p className="mt-1 text-ink-soft">{details(recommendation)}</p>

        <div className="mt-5 border-l-2 border-gold pl-4">
          <h3 className="text-sm font-medium text-ink">Why it fits</h3>
          <p className="mt-1 text-ink">{explanation}</p>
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

        <a
          href={workUrl(book.key)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex items-center gap-1.5 text-forest underline decoration-gold decoration-2 underline-offset-4 hover:decoration-forest"
        >
          View on Open Library
          <span aria-hidden="true">↗</span>
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
    </article>
  );
}
