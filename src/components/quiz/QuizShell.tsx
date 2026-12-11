"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { QuestionFieldset, type FavoritesControl } from "@/components/quiz/QuestionFieldset";
import { QuizProgress } from "@/components/quiz/QuizProgress";
import { QuizReview } from "@/components/quiz/QuizReview";
import { RestartControl } from "@/components/quiz/RestartControl";
import { useAutosave } from "@/components/quiz/useAutosave";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import {
  allScreenIds,
  buildScreens,
  isAnswered,
  isScreenComplete,
  pruneAnswers,
  resumeIndex,
  type Answers,
  type AnswerValue,
} from "@/lib/quiz/engine";
import {
  completeSession,
  createSession,
  forgetScreen,
  MAX_FAVORITES,
  loadOrCreateSession,
  recallScreen,
  rememberScreen,
  restartSession,
  saveProgress,
  type QuizProgress as Progress,
} from "@/lib/quiz/session";
import { loadBooksByKeys } from "@/lib/books/read";
import type { BookSummary } from "@/lib/openlibrary/parse";
import type { Question } from "@/lib/quiz/types";
import { ensureAnonymousSession } from "@/lib/session/anonymous";
import { getBrowserSupabase } from "@/lib/supabase/browser";

type Phase =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready" }
  | { kind: "finished" };

const HEADING_ID = "quiz-step-heading";

export function QuizShell({ questions }: { questions: Question[] }) {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [favorites, setFavorites] = useState<BookSummary[]>([]);
  const [index, setIndex] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const shouldFocus = useRef(false);

  const screens = useMemo(() => buildScreens(questions, answers), [questions, answers]);
  const screenIds = useMemo(() => allScreenIds(questions), [questions]);
  const onReview = index >= screens.length;
  const screen = onReview ? null : screens[index];
  // Position among all screens (including branches not chosen yet), for a stable total.
  const position = onReview ? screenIds.length + 1 : screenIds.indexOf(screen?.id ?? "") + 1;

  // Everything that gets saved: the answers plus the favorite books' keys.
  const progress = useMemo<Progress>(
    () => ({ answers, favoriteKeys: favorites.map((book) => book.key) }),
    [answers, favorites],
  );
  const persist = useCallback(
    (value: Progress) =>
      sessionId ? saveProgress(getBrowserSupabase(), sessionId, value) : Promise.resolve(),
    [sessionId],
  );
  const autosave = useAutosave(progress, persist, { enabled: phase.kind === "ready" && !!sessionId });
  const { markSaved, flush } = autosave;

  // Start or resume the quiz once the page loads.
  const start = useCallback(() => {
    setPhase({ kind: "loading" });
    const supabase = getBrowserSupabase();
    ensureAnonymousSession(supabase)
      .then((userId) => loadOrCreateSession(supabase, userId))
      .then(async (session) => ({ session, books: await loadBooksByKeys(supabase, session.favoriteKeys) }))
      .then(({ session, books }) => {
        const loaded = pruneAnswers(questions, session.answers);
        // Mark what's stored as saved; if cleaning changed anything, autosave writes the cleaned version.
        markSaved({ answers: session.answers, favoriteKeys: session.favoriteKeys });
        setSessionId(session.id);
        setAnswers(loaded);
        setFavorites(books);
        setIndex(resumeIndex(buildScreens(questions, loaded), loaded, recallScreen(session.id)));
        setPhase({ kind: "ready" });
      })
      .catch((error: Error) => setPhase({ kind: "error", message: error.message }));
  }, [questions, markSaved]);

  useEffect(() => {
    // Wrapped in a promise so state updates happen after the effect, not during it.
    Promise.resolve().then(start);
  }, [start]);

  // Remember the current step and move keyboard focus to its heading.
  useEffect(() => {
    if (phase.kind !== "ready" || !sessionId) return;
    rememberScreen(sessionId, onReview ? "review" : (screen?.id ?? "review"));
    if (shouldFocus.current) {
      shouldFocus.current = false;
      document.getElementById(HEADING_ID)?.focus();
    }
  }, [index, phase.kind, sessionId, onReview, screen?.id]);

  function goTo(nextIndex: number) {
    shouldFocus.current = true;
    setShowErrors(false);
    setIndex(Math.max(0, Math.min(nextIndex, screens.length)));
    window.scrollTo({ top: 0 });
  }

  function updateAnswer(questionId: string, value: AnswerValue) {
    setAnswers((current) => pruneAnswers(questions, { ...current, [questionId]: value }));
  }

  const favoritesControl: FavoritesControl = {
    books: favorites,
    onAdd: (book) =>
      setFavorites((current) =>
        current.some((b) => b.key === book.key) ? current : [...current, book].slice(0, MAX_FAVORITES),
      ),
    onRemove: (key) => setFavorites((current) => current.filter((b) => b.key !== key)),
  };

  function handleNext(event: FormEvent) {
    event.preventDefault();
    if (screen && !isScreenComplete(screen, answers)) {
      setShowErrors(true);
      return;
    }
    goTo(index + 1);
  }

  async function handleFinish() {
    if (!sessionId) return;
    setBusy(true);
    try {
      await flush();
      await completeSession(getBrowserSupabase(), sessionId, progress);
      forgetScreen(sessionId);
      setPhase({ kind: "finished" });
    } catch (error) {
      setPhase({ kind: "error", message: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleRestart() {
    if (!sessionId) return;
    setBusy(true);
    try {
      forgetScreen(sessionId);
      const fresh = await restartSession(getBrowserSupabase(), sessionId);
      markSaved({ answers: {}, favoriteKeys: [] });
      setSessionId(fresh.id);
      setAnswers({});
      setFavorites([]);
      goTo(0);
    } catch (error) {
      setPhase({ kind: "error", message: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleNewQuiz() {
    setBusy(true);
    try {
      const fresh = await createSession(getBrowserSupabase());
      markSaved({ answers: {}, favoriteKeys: [] });
      setSessionId(fresh.id);
      setAnswers({});
      setFavorites([]);
      setPhase({ kind: "ready" });
      goTo(0);
    } catch (error) {
      setPhase({ kind: "error", message: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  if (phase.kind === "loading") {
    return (
      <div role="status" className="space-y-4" aria-label="Getting your quiz ready">
        <div className="h-3 w-40 animate-pulse bg-ink/10 motion-reduce:animate-none" />
        <div className="h-12 w-full max-w-lg animate-pulse bg-ink/10 motion-reduce:animate-none" />
        <p className="text-ink-soft">Getting your quiz ready…</p>
      </div>
    );
  }

  if (phase.kind === "error") {
    return (
      <div role="alert" className="max-w-xl">
        <h1 className="text-4xl">Something went wrong</h1>
        <p className="mt-4 text-ink-soft">{phase.message}</p>
        <div className="mt-6 flex flex-wrap gap-4">
          <Button onClick={start}>Try again</Button>
          <ButtonLink href="/" variant="quiet">
            Back to home
          </ButtonLink>
        </div>
      </div>
    );
  }

  if (phase.kind === "finished") {
    return (
      <div className="max-w-xl">
        <h1 id={HEADING_ID} tabIndex={-1} className="text-4xl outline-none sm:text-5xl">
          Your answers are saved
        </h1>
        <p className="mt-4 text-lg text-ink-soft">
          Matching real books to your answers is the next part of NextChapter being built.
          Your answers will be ready for it.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
          <Button onClick={handleNewQuiz} disabled={busy}>
            Take the quiz again
          </Button>
          <ButtonLink href="/" variant="quiet">
            Back to home
          </ButtonLink>
        </div>
      </div>
    );
  }

  const isLastScreen = index === screens.length - 1;

  return (
    <div className="max-w-2xl">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-48 flex-1">
          <QuizProgress current={position} total={screenIds.length} />
        </div>
        <RestartControl onRestart={handleRestart} busy={busy} />
      </div>

      <div key={onReview ? "review" : screen?.id} className="quiz-step mt-10">
        {onReview ? (
          <>
            <QuizReview
              screens={screens}
              answers={answers}
              favorites={favorites}
              onEdit={goTo}
              headingId={HEADING_ID}
            />
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <Button onClick={() => goTo(index - 1)} variant="secondary">
                Back
              </Button>
              <Button onClick={handleFinish} disabled={busy} className="text-lg">
                {busy ? "Saving…" : "Find my books"}
              </Button>
            </div>
          </>
        ) : (
          screen && (
            <form onSubmit={handleNext} noValidate>
              {screen.questions.map((question, qIndex) => (
                <QuestionFieldset
                  key={question.id}
                  question={question}
                  value={answers[question.id]}
                  onChange={(value) => updateAnswer(question.id, value)}
                  primary={qIndex === 0}
                  headingId={qIndex === 0 ? HEADING_ID : undefined}
                  showError={showErrors && !isAnswered(question, answers)}
                  favorites={question.type === "books" ? favoritesControl : undefined}
                />
              ))}
              <div className="mt-10 flex flex-wrap items-center gap-4">
                {index > 0 && (
                  <Button onClick={() => goTo(index - 1)} variant="secondary">
                    Back
                  </Button>
                )}
                <Button type="submit">{isLastScreen ? "Review my answers" : "Next"}</Button>
              </div>
            </form>
          )
        )}
      </div>

      <p aria-live="polite" className="mt-6 h-5 text-sm text-ink-soft">
        {autosave.status === "saving" && "Saving…"}
        {autosave.status === "saved" && "Answers saved"}
        {autosave.status === "error" && (
          <span className="text-burgundy">
            Couldn&apos;t save your latest answer. It&apos;s kept on this page.{" "}
            <button type="button" onClick={() => flush()} className="cursor-pointer underline">
              Try again
            </button>
          </span>
        )}
      </p>
    </div>
  );
}
