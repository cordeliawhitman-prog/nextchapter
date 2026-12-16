import type { Metadata } from "next";
import { PageIntro } from "@/components/layout/PageIntro";
import { ButtonLink } from "@/components/ui/ButtonLink";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <PageIntro
      title="This page isn't on our shelves"
      actions={
        <>
          <ButtonLink href="/">Go to the homepage</ButtonLink>
          <ButtonLink href="/quiz" variant="quiet">
            Take the quiz
          </ButtonLink>
        </>
      }
    >
      <p>The link may be mistyped, or the page may have moved.</p>
    </PageIntro>
  );
}
