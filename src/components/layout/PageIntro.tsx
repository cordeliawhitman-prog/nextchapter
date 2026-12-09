import type { ReactNode } from "react";
import { Container } from "@/components/layout/Container";

/** Standard page heading block used at the top of inner pages. */
export function PageIntro({
  title,
  children,
  actions,
}: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="pt-14 sm:pt-20">
      <Container>
        <div className="max-w-2xl">
          <h1 className="text-5xl sm:text-6xl">{title}</h1>
          {children && (
            <div className="mt-5 space-y-4 text-lg text-ink-soft">{children}</div>
          )}
          {actions && <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">{actions}</div>}
        </div>
      </Container>
    </section>
  );
}
