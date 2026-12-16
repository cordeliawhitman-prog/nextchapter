"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CopyListButton } from "@/components/results/CopyListButton";
import { pickAnchor, RecommendationCard, type PendingAction } from "@/components/results/RecommendationCard";
import { ButtonLink } from "@/components/ui/ButtonLink";
import type { ApiError } from "@/lib/books/api";
import { formatAsText } from "@/lib/recommend/share";
import { setFeedback } from "@/lib/recommend/store";
import {
  MAX_SESSION_BOOKS,
  visibleRecommendations,
  type Feedback,
  type Recommendation,
  type RecommendationsResponse,
  type RefineResponse,
} from "@/lib/recommend/types";
import { removeSaved, saveBook } from "@/lib/saved/store";
import { getBrowserSupabase } from "@/lib/supabase/browser";

type Note = {
  tone: "info" | "error";
  text: string;
  link?: { href: string; label: string };
};
type Removed = {
  title: string;
  replacementKey: string | null;
  message: string | null;
  error?: string;
};

const linkClasses = "text-forest underline decoration-gold decoration-2 underline-offset-4 hover:decoration-forest";

function NoteView({ note }: { note: Note }) {
  return (
    <p className={note.tone === "error" ? "text-burgundy" : "text-ink-soft"}>
      {note.text}
      {note.link && (
        <>
          {" "}
          {note.link.href.startsWith("#") ? (
            <a href={note.link.href} className={linkClasses}>
              {note.link.label}
            </a>
          ) : (
            <Link href={note.link.href} className={linkClasses}>
              {note.link.label}
            </Link>
          )}
        </>
      )}
    </p>
  );
}

async function requestRefinement(sessionId: string, bookKey: string, action: Feedback): Promise<RefineResponse> {
  const response = await fetch("/api/recommendations/refine", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, bookKey, action }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiError | null;
    throw new Error(body?.error ?? "Something went wrong while finding more books.");
  }
  return (await response.json()) as RefineResponse;
}

function plural(count: number, word: string): string {
  return `${count} ${count === 1 ? word : `${word}s`}`;
}

/**
 * The interactive results list: save books, ask for more like one, or mark
 * one "Not for me". The quiz answers never change; new picks are added at
 * the end of the list, and nothing repeats within a quiz.
 */
export function ResultsList({
  sessionId,
  initial,
  initialSaved,
}: {
  sessionId: string;
  initial: RecommendationsResponse;
  initialSaved: string[];
}) {
  const [recommendations, setRecommendations] = useState<Recommendation[]>(initial.recommendations);
  const [canRefine, setCanRefine] = useState(initial.canRefine);
  const [saved, setSaved] = useState(() => new Set(initialSaved));
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const [refining, setRefining] = useState<{
    key: string;
    action: Feedback;
  } | null>(null);
  const [notes, setNotes] = useState<Record<string, Note>>({});
  const [removed, setRemoved] = useState<Record<string, Removed>>({});
  const [announcement, setAnnouncement] = useState("");
  const focusTarget = useRef<string | null>(null);

  // After "Not for me" or "Undo", move keyboard focus to what replaced the button.
  useEffect(() => {
    if (!focusTarget.current) return;
    document.getElementById(focusTarget.current)?.focus();
    focusTarget.current = null;
  }, [removed]);

  const visible = visibleRecommendations(recommendations);
  const ordered = [...recommendations].sort((a, b) => a.round - b.round || a.rank - b.rank);
  const setNote = (key: string, note: Note | null) =>
    setNotes((prev) => {
      const next = { ...prev };
      if (note) next[key] = note;
      else delete next[key];
      return next;
    });

  async function toggleSave(recommendation: Recommendation) {
    const { key, title } = recommendation.book;
    if (saving.has(key)) return;
    const wasSaved = saved.has(key);
    const flip = (on: boolean) =>
      setSaved((prev) => {
        const next = new Set(prev);
        if (on) next.add(key);
        else next.delete(key);
        return next;
      });
    flip(!wasSaved);
    setSaving((prev) => new Set(prev).add(key));
    try {
      if (wasSaved) await removeSaved(getBrowserSupabase(), key);
      else await saveBook(getBrowserSupabase(), key, sessionId);
      setNote(
        key,
        wasSaved
          ? null
          : {
              tone: "info",
              text: "Saved.",
              link: { href: "/saved", label: "See your saved books" },
            },
      );
      setAnnouncement(wasSaved ? `Removed ${title} from your saved books.` : `Saved ${title}.`);
    } catch (error) {
      flip(wasSaved);
      setNote(key, { tone: "error", text: (error as Error).message });
    } finally {
      setSaving((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

  async function refine(recommendation: Recommendation, action: Feedback) {
    const { key, title } = recommendation.book;
    if (refining) return;
    setRefining({ key, action });
    setNote(key, null);
    setAnnouncement(
      action === "more_like_this" ? `Finding books like ${title}…` : `Finding a replacement for ${title}…`,
    );
    try {
      const result = await requestRefinement(sessionId, key, action);
      setRecommendations((prev) => [
        ...prev.map((r) => (r.book.key === key ? { ...r, feedback: action } : r)),
        ...result.added,
      ]);
      setCanRefine(result.canRefine);
      const first = result.added[0];
      if (action === "not_for_me") {
        focusTarget.current = `removed-${pickAnchor(key)}`;
        setRemoved((prev) => ({
          ...prev,
          [key]: {
            title,
            replacementKey: first?.book.key ?? null,
            message: result.message,
          },
        }));
        setAnnouncement(
          `Removed ${title}. ${first ? `Added ${first.book.title} at the end of your list.` : (result.message ?? "")}`,
        );
      } else if (first) {
        const count = result.added.length;
        setNote(key, {
          tone: "info",
          text: `Added ${plural(count, "book")} like this at the end of your list.`,
          link: {
            href: `#${pickAnchor(first.book.key)}`,
            label: count === 1 ? "See it" : "See them",
          },
        });
        setAnnouncement(`Added ${result.added.map((r) => r.book.title).join(", ")} at the end of your list.`);
      } else {
        setNote(key, {
          tone: "info",
          text: result.message ?? "No new books found.",
        });
        setAnnouncement(result.message ?? "No new books found.");
      }
    } catch (error) {
      setNote(key, { tone: "error", text: (error as Error).message });
      setAnnouncement((error as Error).message);
    } finally {
      setRefining(null);
    }
  }

  async function undoRemove(key: string) {
    const entry = removed[key];
    if (!entry) return;
    try {
      await setFeedback(getBrowserSupabase(), sessionId, key, null);
      setRecommendations((prev) => prev.map((r) => (r.book.key === key ? { ...r, feedback: null } : r)));
      focusTarget.current = pickAnchor(key);
      setRemoved((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setAnnouncement(`Restored ${entry.title}.`);
    } catch (error) {
      setRemoved((prev) => ({
        ...prev,
        [key]: { ...entry, error: (error as Error).message },
      }));
    }
  }

  let position = 0;
  const items: ReactNode[] = [];
  for (const recommendation of ordered) {
    const { key } = recommendation.book;
    if (recommendation.feedback === "not_for_me") {
      const entry = removed[key];
      if (!entry) continue; // removed on an earlier visit
      items.push(
        <div
          key={key}
          id={`removed-${pickAnchor(key)}`}
          tabIndex={-1}
          className="flex flex-wrap items-baseline gap-x-4 gap-y-2 border-t border-rule py-6 text-ink-soft"
        >
          <p>
            Removed <span className="text-ink">{entry.title}</span>.{" "}
            {entry.replacementKey ? (
              <>
                We added a new pick at the end of your list.{" "}
                <a href={`#${pickAnchor(entry.replacementKey)}`} className={linkClasses}>
                  See it
                </a>
              </>
            ) : (
              entry.message
            )}
          </p>
          <button type="button" onClick={() => undoRemove(key)} className={`cursor-pointer ${linkClasses}`}>
            Undo
          </button>
          {entry.error && <p className="w-full text-burgundy">{entry.error}</p>}
        </div>,
      );
      continue;
    }
    position += 1;
    const pending: PendingAction = saving.has(key) ? "save" : refining?.key === key ? refining.action : null;
    items.push(
      <RecommendationCard
        key={key}
        recommendation={recommendation}
        position={position}
        saved={saved.has(key)}
        pending={pending}
        canRefine={canRefine && refining === null}
        note={notes[key] ? <NoteView note={notes[key]} /> : undefined}
        onToggleSave={() => toggleSave(recommendation)}
        onRefine={(action) => refine(recommendation, action)}
      />,
    );
  }

  return (
    <div>
      <p className="max-w-2xl text-lg text-ink-soft">
        {plural(visible.length, "real book")} from the Open Library catalog, chosen from your answers. Save the ones you
        like, or use <span className="text-ink">More like this</span> and <span className="text-ink">Not for me</span>{" "}
        to steer the list. Your quiz answers stay the same.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
        <CopyListButton text={() => formatAsText(visibleRecommendations(recommendations))} count={visible.length} />
        <ButtonLink href="/saved" variant="quiet">
          Saved books{saved.size > 0 ? ` (${saved.size})` : ""}
        </ButtonLink>
        <ButtonLink href="/quiz" variant="quiet">
          Retake the quiz
        </ButtonLink>
      </div>

      {initial.skipped.length > 0 && (
        <p className="mt-8 max-w-2xl border-l-2 border-burgundy pl-4 text-sm text-ink-soft">
          We left out books that Open Library tags with things you wanted to skip (
          {initial.skipped.join(", ").toLowerCase()}). Catalog tags are incomplete, so this is a best effort: check a
          book&apos;s details before you start it.
        </p>
      )}

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div className="mt-10">{items}</div>

      {!canRefine && (
        <p className="border-t border-rule py-6 text-ink-soft">
          This quiz has shown {MAX_SESSION_BOOKS} books, the most it can. Retake the quiz to start fresh.
        </p>
      )}

      <p className="border-t border-rule pt-6 text-sm text-ink-soft">
        Our matching rules find and score books by comparing your answers with Open Library&apos;s subject tags, page
        counts and reader shelves.{" "}
        {visible.some((r) => r.source === "ai")
          ? "For picks marked “Picked by our local AI”, a small AI model running on this computer chose from the rules’ shortlist and wrote the “Why it fits” note. If an AI note fails our fact checks, the rules’ explanation is shown instead. "
          : "The local AI was off or didn’t answer in time, so the rules chose these books and wrote every note. "}
        Book details and descriptions are shown exactly as Open Library has them.
      </p>
    </div>
  );
}
