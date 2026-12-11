"use client";

import Image from "next/image";
import { useState } from "react";
import { coverUrl, type CoverSize } from "@/lib/openlibrary/parse";

const SIZES: Record<"sm" | "md", { width: number; height: number; source: CoverSize }> = {
  sm: { width: 40, height: 60, source: "S" },
  md: { width: 96, height: 144, source: "M" },
};

/**
 * A book's Open Library cover, or a plain drawn placeholder when there is no
 * cover (or it fails to load). Decorative: the title is always shown next to it.
 */
export function BookCover({ coverId, size = "sm" }: { coverId: number | null; size?: "sm" | "md" }) {
  const [failed, setFailed] = useState(false);
  const { width, height, source } = SIZES[size];

  if (coverId === null || failed) {
    return (
      <span
        aria-hidden="true"
        style={{ width, height }}
        className="flex shrink-0 items-end justify-center border border-ink/15 bg-parchment-deep pb-1.5"
      >
        <span className="h-px w-1/2 bg-gold" />
      </span>
    );
  }

  return (
    <Image
      src={coverUrl(coverId, source)}
      alt=""
      width={width}
      height={height}
      onError={() => setFailed(true)}
      className="shrink-0 border border-ink/15 bg-parchment-deep object-cover"
      style={{ width, height }}
    />
  );
}
