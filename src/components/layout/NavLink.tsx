"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Header navigation link that marks itself as the current page. */
export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const pathname = usePathname();
  const isCurrent = pathname === href;

  return (
    <Link
      href={href}
      aria-current={isCurrent ? "page" : undefined}
      className={`py-1 underline-offset-[6px] decoration-2 transition-colors hover:text-forest hover:underline hover:decoration-gold ${
        isCurrent ? "text-forest underline decoration-gold" : "text-ink"
      }`}
    >
      {children}
    </Link>
  );
}
