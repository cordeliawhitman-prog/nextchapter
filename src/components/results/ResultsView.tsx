"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CopyListButton } from "@/components/results/CopyListButton";
import { RecommendationCard } from "@/components/results/RecommendationCard";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import type { ApiError } from "@/lib/books/api";
import type { RecommendationsResponse } from "@/lib/recommend/types";
import { ensureAnonymousSession } from "@/lib/session/anonymous";
import { getBrowserSupabase } from "@/lib/supabase/browser";

type State =
  | { kind: "loading" }
  | { kind: "no-quiz" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: RecommendationsResponse };

// One request per quiz at a time (React may run the effect twice in development).
const pending = new Map<string, Promise<RecommendationsResponse>>();

function fetchRecommendations(sessionId: string): Promise<RecommendationsResponse> {
  const inFlight = pending.get(sessionId);
  if (inFlight) return inFlight;
  const request = fetch("/api/recommendations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId }),
  })
    .then(async (response) => {
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as ApiError | null;
        throw new Error(body?.error ?? "Something went wrong while finding your books.");
      }
      return (await response.json()) as RecommendationsResponse;
    })
    .finally(() => pending.delete(sessionId));
  pending.set(sessionId, request);
  return request;
}

/** The latest finished quiz for this browser, when the page is opened without ?session=. */
async function latestCompletedSession(): Promise<string | null> {
  const supabase = getBrowserSupabase();
  const userId = await ensureAnonymousSession(supabase);
  const { data, error } = await supabase
    .from("quiz_sessions")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "completed")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Couldn't find your quiz: ${error.message}`);
  return data?.id ?? null;
}

function ResultsLoading() {
  return (
    <div role="status" aria-live="polite">
      <p className="text-lg text-ink">Searching Open Library for books that match your answers…</p>
      <p className="mt-1 text-ink-soft">This can take up to 20 seconds.</p>
      <div className="mt-10 space-y-10" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-6 border-t border-rule pt-10">
            <div className="h-36 w-24 animate-pulse bg-ink/10 motion-reduce:animate-none" />
            <div className="flex-1 space-y-3">
              <div className="h-3 w-40 animate-pulse bg-ink/10 motion-reduce:animate-none" />
              <div className="h-8 w-2/3 animate-pulse bg-ink/10 motion-reduce:animate-none" />
              <div className="h-4 w-full max-w-md animate-pulse bg-ink/10 motion-reduce:animate-none" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ResultsView() {
  const sessionParam = useSearchParams().get("session");
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(() => {
    setState({ kind: "loading" });
    (sessionParam ? ensureAnonymousSession(getBrowserSupabase()).then(() => sessionParam) : latestCompletedSession())
      .then((sessionId) => {
        if (!sessionId) {
          setState({ kind: "no-quiz" });
          return;
        }
        return fetchRecommendations(sessionId).then((data) => setState({ kind: "ready", data }));
      })
      .catch((error: Error) => setState({ kind: "error", message: error.message }));
  }, [sessionParam]);

  useEffect(() => {
    // Deferred so state updates happen after the effect, not during it.
    Promise.resolve().then(load);
  }, [load]);

  if (state.kind === "loading") return <ResultsLoading />;

  if (state.kind === "no-quiz") {
    return (
      <div className="max-w-xl">
        <p className="text-lg text-ink-soft">
          You haven&apos;t finished a quiz in this browser yet. It takes about two minutes.
        </p>
        <ButtonLink href="/quiz" className="mt-6">
          Take the quiz
        </ButtonLink>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div role="alert" className="max-w-xl">
        <h2 className="text-3xl">We couldn&apos;t get your books</h2>
        <p className="mt-3 text-ink-soft">{state.message}</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
          <Button onClick={load}>Try again</Button>
          <ButtonLink href="/quiz" variant="quiet">
            Back to the quiz
          </ButtonLink>
        </div>
      </div>
    );
  }

  const { recommendations, skipped } = state.data;
  return (
    <div>
      <p className="max-w-2xl text-lg text-ink-soft">
        {recommendations.length} real books from the Open Library catalog, chosen from your answers. Each one says
        how it was picked and why.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
        <CopyListButton recommendations={recommendations} />
        <ButtonLink href="/quiz" variant="quiet">
          Retake the quiz
        </ButtonLink>
      </div>

      {skipped.length > 0 && (
        <p className="mt-8 max-w-2xl border-l-2 border-burgundy pl-4 text-sm text-ink-soft">
          We left out books that Open Library tags with things you wanted to skip ({skipped.join(", ").toLowerCase()}).
          Catalog tags are incomplete, so this is a best effort: check a book&apos;s details before you start it.
        </p>
      )}

      <div className="mt-10">
        {recommendations.map((recommendation) => (
          <RecommendationCard key={recommendation.book.key} recommendation={recommendation} />
        ))}
      </div>

      <p className="border-t border-rule pt-6 text-sm text-ink-soft">
        Picks come from matching your answers against Open Library&apos;s subject tags, page counts and reader shelves.
        Book details and descriptions are shown exactly as Open Library has them.
      </p>
    </div>
  );
}
