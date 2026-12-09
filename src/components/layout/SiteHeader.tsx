import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { NavLink } from "@/components/layout/NavLink";
import { SITE } from "@/lib/site";

export function SiteHeader() {
  return (
    <header className="border-b border-rule">
      <Container className="flex items-center justify-between gap-6 py-5">
        <Link
          href="/"
          className="font-display text-2xl leading-none text-ink sm:text-[1.75rem]"
        >
          {SITE.name}
        </Link>
        <nav aria-label="Main">
          <ul className="flex items-center gap-4 whitespace-nowrap text-sm sm:gap-8 sm:text-[0.95rem]">
            <li>
              <NavLink href="/quiz">Take the quiz</NavLink>
            </li>
            <li>
              <NavLink href="/saved">Saved books</NavLink>
            </li>
          </ul>
        </nav>
      </Container>
    </header>
  );
}
