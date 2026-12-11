"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

/**
 * Saves `value` shortly after it stops changing (debounced), so each click
 * doesn't hit the database. `flush()` saves immediately and resolves when done.
 * A failed save is retried on the next change or flush.
 */
export function useAutosave<T>(
  value: T,
  save: (value: T) => Promise<void>,
  options: { enabled: boolean; delayMs?: number },
) {
  const { enabled, delayMs = 500 } = options;
  const [status, setStatus] = useState<SaveStatus>("idle");
  const latest = useRef(value);
  const savedJson = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(save);

  useEffect(() => {
    saveRef.current = save;
    latest.current = value;
  });

  const run = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const json = JSON.stringify(latest.current);
    if (json === savedJson.current) return;
    setStatus("saving");
    try {
      await saveRef.current(latest.current);
      savedJson.current = json;
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }, []);

  /** Call after loading data so the loaded value isn't saved straight back. */
  const markSaved = useCallback((loaded: T) => {
    savedJson.current = JSON.stringify(loaded);
    setStatus("idle");
  }, []);

  useEffect(() => {
    if (!enabled || JSON.stringify(value) === savedJson.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(run, delayMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [value, enabled, delayMs, run]);

  return { status, flush: run, markSaved };
}
