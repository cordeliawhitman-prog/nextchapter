"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { formatAsText } from "@/lib/recommend/share";
import type { Recommendation } from "@/lib/recommend/types";

/** Older browsers, or pages without clipboard permission: copy via a hidden text box. */
function copyWithTextarea(text: string): boolean {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand("copy");
  } finally {
    area.remove();
  }
}

/** Copies the list as plain text, ready to paste into a message or notes. */
export function CopyListButton({ recommendations }: { recommendations: Recommendation[] }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const reset = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (reset.current) clearTimeout(reset.current);
  }, []);

  async function copy() {
    const text = formatAsText(recommendations);
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = copyWithTextarea(text);
    }
    setStatus(ok ? "copied" : "failed");
    if (reset.current) clearTimeout(reset.current);
    reset.current = setTimeout(() => setStatus("idle"), 4000);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="secondary" onClick={copy}>
        Copy list as text
      </Button>
      <span aria-live="polite" className={`text-sm ${status === "failed" ? "text-burgundy" : "text-ink-soft"}`}>
        {status === "copied" &&
          `Copied ${recommendations.length} ${recommendations.length === 1 ? "book" : "books"}. Paste it anywhere.`}
        {status === "failed" && "Couldn't copy automatically. Select the titles on this page to copy them."}
      </span>
    </div>
  );
}
