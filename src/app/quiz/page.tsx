import type { Metadata } from "next";
import { PageIntro } from "@/components/layout/PageIntro";
import { ButtonLink } from "@/components/ui/ButtonLink";

export const metadata: Metadata = { title: "Quiz" };

// Placeholder until the quiz is built in Phase 3.
export default function QuizPage() {
  return (
    <PageIntro
      title="The quiz is on its way"
      actions={<ButtonLink href="/" variant="secondary">Back to home</ButtonLink>}
    >
      <p>
        This is where you&apos;ll answer a few quick questions about what you
        want to read next. It isn&apos;t built yet.
      </p>
    </PageIntro>
  );
}
