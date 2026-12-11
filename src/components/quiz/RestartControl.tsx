"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

/** "Start over" link with an inline confirmation, so answers aren't lost by accident. */
export function RestartControl({ onRestart, busy }: { onRestart: () => void; busy: boolean }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="cursor-pointer text-sm text-ink-soft underline decoration-ink/30 underline-offset-4 hover:text-ink hover:decoration-ink"
      >
        Start over
      </button>
    );
  }

  return (
    <div role="group" aria-label="Confirm start over" className="flex flex-wrap items-center gap-3 text-sm">
      <span className="text-ink">Clear your answers and start over?</span>
      <Button
        variant="secondary"
        className="px-3! py-1.5!"
        disabled={busy}
        onClick={() => {
          onRestart();
          setConfirming(false);
        }}
      >
        Yes, start over
      </Button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="cursor-pointer text-ink-soft underline underline-offset-4 hover:text-ink"
        autoFocus
      >
        Keep my answers
      </button>
    </div>
  );
}
