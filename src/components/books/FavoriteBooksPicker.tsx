"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { BookCover } from "@/components/books/BookCover";
import {
  SEARCH_MIN_LENGTH,
  type ApiError,
  type FavoriteResponse,
  type SearchResponse,
} from "@/lib/books/api";
import type { BookSummary } from "@/lib/openlibrary/parse";

type Status =
  | { kind: "idle" }
  | { kind: "searching" }
  | { kind: "results"; query: string }
  | { kind: "error"; message: string };

type FavoriteBooksPickerProps = {
  favorites: BookSummary[];
  max: number;
  onAdd: (book: BookSummary) => void;
  onRemove: (key: string) => void;
};

const DEBOUNCE_MS = 300;

function byline(book: BookSummary): string {
  const author = book.authors.length > 0 ? book.authors.slice(0, 2).join(", ") : "Unknown author";
  return book.firstPublishYear ? `${author} · ${book.firstPublishYear}` : author;
}

async function readError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as ApiError | null;
  return body?.error ?? "Something went wrong. Try again, or skip this step.";
}

/**
 * Search Open Library and choose up to `max` favorite books. Follows the
 * ARIA combobox pattern: type to search, arrow keys to move through results,
 * Enter to add, Escape to close the list.
 */
export function FavoriteBooksPicker({ favorites, max, onAdd, onRemove }: FavoriteBooksPickerProps) {
  const id = useId();
  const inputId = `${id}-input`;
  const listId = `${id}-results`;
  const hintId = `${id}-hint`;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BookSummary[]>([]);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [adding, setAdding] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const request = useRef<AbortController | null>(null);

  const full = favorites.length >= max;
  const chosen = new Set(favorites.map((b) => b.key));

  // Cancel any pending search when the picker goes away.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      request.current?.abort();
    },
    [],
  );

  async function runSearch(text: string) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch(`/api/books/search?q=${encodeURIComponent(text)}`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(await readError(response));
      const { results: found } = (await response.json()) as SearchResponse;
      setResults(found);
      setActive(-1);
      setOpen(true);
      setStatus({ kind: "results", query: text });
    } catch (error) {
      if (controller.signal.aborted) return; // a newer search replaced this one
      setResults([]);
      setStatus({ kind: "error", message: (error as Error).message });
    }
  }

  function handleChange(text: string) {
    setQuery(text);
    setAnnouncement("");
    if (timer.current) clearTimeout(timer.current);
    request.current?.abort();
    if (text.trim().length < SEARCH_MIN_LENGTH) {
      setResults([]);
      setOpen(false);
      setStatus({ kind: "idle" });
      return;
    }
    setStatus({ kind: "searching" });
    timer.current = setTimeout(() => runSearch(text.trim()), DEBOUNCE_MS);
  }

  async function add(book: BookSummary) {
    if (full || chosen.has(book.key) || adding) return;
    setAdding(book.key);
    try {
      // The server confirms the book with Open Library and caches it.
      const response = await fetch("/api/books/favorite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: book.key }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const { book: verified } = (await response.json()) as FavoriteResponse;
      onAdd(verified);
      setQuery("");
      setResults([]);
      setOpen(false);
      setStatus({ kind: "idle" });
      setAnnouncement(`Added ${verified.title}.`);
      if (favorites.length + 1 < max) inputRef.current?.focus();
    } catch (error) {
      setStatus({ kind: "error", message: (error as Error).message });
    } finally {
      setAdding(null);
    }
  }

  function remove(book: BookSummary) {
    onRemove(book.key);
    setAnnouncement(`Removed ${book.title}.`);
    // The input may have been disabled while the list was full; focus it once it's enabled.
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (results.length === 0) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current + step + results.length) % results.length);
    } else if (event.key === "Enter") {
      // Never submit the quiz from the search box.
      event.preventDefault();
      if (open && active >= 0 && results[active]) add(results[active]);
    } else if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        setOpen(false);
        setActive(-1);
      } else if (query) {
        event.preventDefault();
        handleChange("");
      }
    }
  }

  const statusText =
    status.kind === "searching"
      ? "Searching Open Library…"
      : status.kind === "results"
        ? results.length === 0
          ? `No books found for “${status.query}”. Try the title, or the author's last name.`
          : `${results.length} ${results.length === 1 ? "book" : "books"} found. Use the up and down arrow keys to choose.`
        : status.kind === "error"
          ? status.message
          : "";

  return (
    <div className="mt-6">
      {favorites.length > 0 && (
        <ul aria-label="Your favorite books" className="mb-6 divide-y divide-rule border-y border-rule">
          {favorites.map((book) => (
            <li key={book.key} className="flex items-center gap-4 py-3">
              <BookCover coverId={book.coverId} />
              <span className="min-w-0 flex-1">
                <span className="block text-ink">{book.title}</span>
                <span className="block text-sm text-ink-soft">{byline(book)}</span>
              </span>
              <button
                type="button"
                onClick={() => remove(book)}
                className="cursor-pointer text-sm text-ink-soft underline decoration-ink/30 underline-offset-4 hover:text-burgundy hover:decoration-burgundy"
              >
                Remove<span className="sr-only"> {book.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <label htmlFor={inputId} className="block text-ink">
        {full ? "Search is paused" : "Search by title or author"}
      </label>
      <div
        className="relative mt-2"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
        }}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={open && results.length > 0}
          aria-controls={listId}
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          aria-describedby={hintId}
          disabled={full}
          value={query}
          placeholder={full ? "" : "e.g. The Hobbit, or Toni Morrison"}
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => results.length > 0 && setOpen(true)}
          className="w-full rounded-sm border border-ink/30 bg-parchment px-4 py-3 text-ink placeholder:text-ink-soft/70 focus:border-forest disabled:cursor-not-allowed disabled:bg-parchment-deep"
        />
        <ul
          id={listId}
          role="listbox"
          aria-label="Search results"
          hidden={!open || results.length === 0}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-[26rem] overflow-y-auto border border-ink/25 bg-parchment shadow-[0_8px_24px_rgb(41_40_36/0.12)]"
        >
          {results.map((book, index) => {
            const already = chosen.has(book.key);
            return (
              <li
                key={book.key}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                aria-disabled={already || adding !== null}
                onMouseDown={(event) => event.preventDefault()} // keep focus in the search box
                onClick={() => add(book)}
                onMouseEnter={() => setActive(index)}
                className={`flex items-center gap-4 px-4 py-2.5 ${
                  already ? "cursor-default opacity-60" : "cursor-pointer"
                } ${index === active ? "bg-parchment-deep" : ""}`}
              >
                <BookCover coverId={book.coverId} />
                <span className="min-w-0 flex-1">
                  <span className="block text-ink">{book.title}</span>
                  <span className="block text-sm text-ink-soft">{byline(book)}</span>
                </span>
                <span className="shrink-0 text-sm text-forest">
                  {already ? "Added" : adding === book.key ? "Adding…" : ""}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <p id={hintId} className="mt-3 text-sm text-ink-soft">
        {full
          ? `That's ${max}. Remove one to add a different book.`
          : `${favorites.length} of ${max} added. Results come from Open Library.`}
      </p>
      <p
        aria-live="polite"
        className={`mt-1 min-h-5 text-sm ${status.kind === "error" ? "text-burgundy" : "text-ink-soft"}`}
      >
        {announcement || statusText}
      </p>
    </div>
  );
}
