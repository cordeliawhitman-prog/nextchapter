"use client";

import { useEffect, useState } from "react";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { ensureAnonymousSession } from "@/lib/session/anonymous";

type Status = { state: "loading" } | { state: "ready" } | { state: "error"; message: string };

/**
 * Temporary Phase 2 helper: starts (or resumes) this browser's anonymous
 * session and reports whether it worked. Replaced by the quiz in Phase 3.
 */
export function SessionStatus() {
  const [status, setStatus] = useState<Status>({ state: "loading" });

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => ensureAnonymousSession(getBrowserSupabase()))
      .then(() => !cancelled && setStatus({ state: "ready" }))
      .catch((error: Error) => !cancelled && setStatus({ state: "error", message: error.message }));
    return () => {
      cancelled = true;
    };
  }, []);

  if (status.state === "loading") {
    return <p role="status">Starting your anonymous session…</p>;
  }
  if (status.state === "error") {
    return (
      <p role="alert" className="text-burgundy">
        {status.message}
      </p>
    );
  }
  return (
    <p role="status" data-testid="session-ready">
      Your anonymous session is ready. Nothing personal was collected.
    </p>
  );
}
