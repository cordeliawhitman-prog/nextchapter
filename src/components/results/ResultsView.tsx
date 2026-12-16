"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ResultsList } from "@/components/results/ResultsList";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import type { ApiError } from "@/lib/books/api";
import { visibleRecommendations, type RecommendationsResponse } from "@/lib/recommend/types";
import { listSavedKeys } from "@/lib/saved/store";
import { ensureAnonymousSession } from "@/lib/session/anonymous";
import { getBrowserSupabase } from "@/lib/supabase/browser";

type State =
  | { kind: "loading" }
  | { kind: "no-quiz" }
  | { kind: "error"; message: string }
  | {
      kind: "ready";
      sessionId: string;
      data: RecommendationsResponse;
      savedKeys: string[];
    };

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
    <div>
      <p className="text-lg text-ink">Searching Open Library for books that match your answers…</p>
      <p className="mt-1 text-ink-soft">This usually takes 10 to 30 seconds.</p>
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
        // Saved books only mark the picks; if they fail to load, the picks still show.
        const savedKeys = listSavedKeys(getBrowserSupabase()).catch(() => [] as string[]);
        return Promise.all([fetchRecommendations(sessionId), savedKeys]).then(([data, keys]) =>
          setState({ kind: "ready", sessionId, data, savedKeys: keys }),
        );
      })
      .catch((error: Error) => setState({ kind: "error", message: error.message }));
  }, [sessionParam]);

  useEffect(() => {
    // Deferred so state updates happen after the effect, not during it.
    Promise.resolve().then(load);
  }, [load]);

  // Stays on the page while the content below changes, so screen readers hear
  // both "searching" and "found" (a status that disappears is never read).
  const count = state.kind === "ready" ? visibleRecommendations(state.data.recommendations).length : 0;
  const status =
    state.kind === "loading"
      ? "Searching Open Library for books that match your answers. This usually takes 10 to 30 seconds."
      : state.kind === "ready"
        ? `Found ${count} ${count === 1 ? "book" : "books"} for you.`
        : "";

  return (
    <>
      <p role="status" className="sr-only">
        {status}
      </p>
      <ResultsContent state={state} load={load} />
    </>
  );
}

function ResultsContent({ state, load }: { state: State; load: () => void }) {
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

  return (
    <ResultsList
      key={state.sessionId}
      sessionId={state.sessionId}
      initial={state.data}
      initialSaved={state.savedKeys}
    />
  );
}
