"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BookCover } from "@/components/books/BookCover";
import { CopyListButton } from "@/components/results/CopyListButton";
import { bookDetails } from "@/components/results/RecommendationCard";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { workUrl } from "@/lib/openlibrary/parse";
import { formatSavedAsText } from "@/lib/recommend/share";
import { listSaved, removeSaved, saveBook, type SavedBook } from "@/lib/saved/store";
import { getBrowserSupabase } from "@/lib/supabase/browser";

type State =
  { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; items: SavedBook[]; hasSession: boolean };

const linkClasses = "text-forest underline decoration-gold decoration-2 underline-offset-4 hover:decoration-forest";

function savedOn(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Books saved in this browser (Read and Delete; Undo re-creates). Visiting
 * this page never signs anyone in: without a session there is nothing saved.
 */
export function SavedBooksView() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<{ key: string; text: string } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const focusTarget = useRef<string | null>(null);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const supabase = getBrowserSupabase();
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        setState({ kind: "ready", items: [], hasSession: false });
        return;
      }
      setState({
        kind: "ready",
        items: await listSaved(supabase),
        hasSession: true,
      });
    } catch (err) {
      setState({ kind: "error", message: (err as Error).message });
    }
  }, []);

  useEffect(() => {
    // Deferred so state updates happen after the effect, not during it.
    Promise.resolve().then(load);
  }, [load]);

  useEffect(() => {
    if (!focusTarget.current) return;
    document.getElementById(focusTarget.current)?.focus();
    focusTarget.current = null;
  }, [removed]);

  const mark = (key: string, on: boolean, set: typeof setBusy) =>
    set((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  async function remove(item: SavedBook) {
    const { key, title } = item.book;
    mark(key, true, setBusy);
    setError(null);
    try {
      await removeSaved(getBrowserSupabase(), key);
      focusTarget.current = `saved-${key}`;
      mark(key, true, setRemoved);
      setAnnouncement(`Removed ${title} from your saved books.`);
    } catch (err) {
      setError({ key, text: (err as Error).message });
    } finally {
      mark(key, false, setBusy);
    }
  }

  async function undo(item: SavedBook) {
    const { key, title } = item.book;
    mark(key, true, setBusy);
    setError(null);
    try {
      await saveBook(getBrowserSupabase(), key, null);
      focusTarget.current = `saved-${key}`;
      mark(key, false, setRemoved);
      setAnnouncement(`Saved ${title} again.`);
    } catch (err) {
      setError({ key, text: (err as Error).message });
    } finally {
      mark(key, false, setBusy);
    }
  }

  if (state.kind === "loading") {
    return (
      <p role="status" className="text-ink-soft">
        Loading your saved books…
      </p>
    );
  }

  if (state.kind === "error") {
    return (
      <div role="alert" className="max-w-xl">
        <p className="text-ink-soft">{state.message}</p>
        <Button onClick={load} className="mt-4">
          Try again
        </Button>
      </div>
    );
  }

  const kept = state.items.filter((item) => !removed.has(item.book.key));

  if (state.items.length === 0) {
    return (
      <div className="max-w-2xl">
        <p className="text-lg text-ink-soft">
          You haven&apos;t saved any books yet. Use <span className="text-ink">Save</span> on your results and
          they&apos;ll appear here whenever you come back in this browser.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
          <ButtonLink href="/quiz">Find My Next Book</ButtonLink>
          {state.hasSession && (
            <ButtonLink href="/results" variant="quiet">
              See your latest results
            </ButtonLink>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="max-w-2xl text-lg text-ink-soft">
        {kept.length === 0
          ? "No saved books right now. Use Undo below to bring one back, or save books from your results."
          : `${kept.length} ${kept.length === 1 ? "book" : "books"}, newest first.`}{" "}
        They&apos;re saved in this browser only: clearing this site&apos;s cookies or browsing data removes them.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
        <CopyListButton text={() => formatSavedAsText(kept.map((item) => item.book))} count={kept.length} />
        <ButtonLink href="/results" variant="quiet">
          See your latest results
        </ButtonLink>
      </div>

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <ul className="mt-10">
        {state.items.map((item) => {
          const { book } = item;
          const isRemoved = removed.has(book.key);
          const working = busy.has(book.key);
          return (
            <li key={book.key} id={`saved-${book.key}`} tabIndex={-1} className="border-t border-rule py-6">
              {isRemoved ? (
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 text-ink-soft">
                  <p>
                    Removed <span className="text-ink">{book.title}</span>.
                  </p>
                  <button
                    type="button"
                    disabled={working}
                    onClick={() => undo(item)}
                    className={`cursor-pointer disabled:opacity-50 ${linkClasses}`}
                  >
                    Undo
                  </button>
                </div>
              ) : (
                <article aria-labelledby={`saved-title-${book.key}`} className="flex gap-5 sm:gap-6">
                  <BookCover coverId={book.coverId} size="md" />
                  <div className="min-w-0">
                    <h2 id={`saved-title-${book.key}`} className="text-2xl text-ink sm:text-3xl">
                      {book.title}
                    </h2>
                    <p className="mt-1 text-ink-soft">{bookDetails(book)}</p>
                    <p className="mt-1 text-sm text-ink-soft">Saved {savedOn(item.savedAt)}</p>
                    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
                      <a href={workUrl(book.key)} target="_blank" rel="noopener noreferrer" className={linkClasses}>
                        View on Open Library<span className="sr-only">: {book.title}</span>{" "}
                        <span aria-hidden="true">↗</span>
                        <span className="sr-only">(opens in a new tab)</span>
                      </a>
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => remove(item)}
                        className="min-h-11 cursor-pointer text-sm text-burgundy underline decoration-2 underline-offset-4 disabled:opacity-50"
                      >
                        Remove<span className="sr-only"> {book.title}</span>
                      </button>
                    </div>
                  </div>
                </article>
              )}
              {error?.key === book.key && <p className="mt-2 text-burgundy">{error.text}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
