import { Container } from "@/components/layout/Container";
import { SITE } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-rule">
      <Container className="flex flex-col gap-3 py-8 text-sm text-ink-soft sm:flex-row sm:items-baseline sm:justify-between">
        <p>
          <span className="font-display text-lg text-ink">{SITE.name}</span>
          <span className="ml-3">{SITE.tagline}</span>
        </p>
        <p className="flex flex-wrap gap-x-6 gap-y-1">
          <span>
            Book data from{" "}
            <a
              href="https://openlibrary.org"
              className="text-forest underline decoration-gold underline-offset-4 hover:decoration-forest"
            >
              Open Library
            </a>
          </span>
          <span>{SITE.footerCredit}</span>
        </p>
      </Container>
    </footer>
  );
}
