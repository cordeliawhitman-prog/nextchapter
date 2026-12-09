import type { Metadata } from "next";
import { PageIntro } from "@/components/layout/PageIntro";
import { ButtonLink } from "@/components/ui/ButtonLink";

export const metadata: Metadata = { title: "Saved books" };

// Placeholder until saved books are built in Phase 6.
export default function SavedPage() {
  return (
    <PageIntro
      title="Saved books"
      actions={<ButtonLink href="/quiz">Find My Next Book</ButtonLink>}
    >
      <p>
        Books you save from your recommendations will appear here, in this
        browser, whenever you come back. You haven&apos;t saved any yet.
      </p>
    </PageIntro>
  );
}
