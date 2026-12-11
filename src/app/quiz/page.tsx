import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Container } from "@/components/layout/Container";
import { PageIntro } from "@/components/layout/PageIntro";
import { SessionStatus } from "@/components/quiz/SessionStatus";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { getActiveQuestions } from "@/lib/quiz/questions";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Quiz" };

// Temporary Phase 2 page: proves questions load from Supabase and that an
// anonymous session starts. The real quiz replaces it in Phase 3.
export default function QuizPage() {
  return (
    <>
      <PageIntro
        title="The quiz is on its way"
        actions={
          <ButtonLink href="/" variant="secondary">
            Back to home
          </ButtonLink>
        }
      >
        <p>
          This is where you&apos;ll answer a few quick questions about what you
          want to read next. Here&apos;s a preview of the questions.
        </p>
      </PageIntro>
      <Container className="mt-12">
        <div className="max-w-2xl space-y-8 text-ink-soft">
          <Suspense fallback={<p role="status">Loading questions…</p>}>
            <QuestionPreview />
          </Suspense>
          <SessionStatus />
        </div>
      </Container>
    </>
  );
}

async function QuestionPreview() {
  await connection(); // always read fresh from the database, at request time

  if (!isSupabaseConfigured()) {
    return (
      <p role="alert" className="text-burgundy">
        The database isn&apos;t connected yet. Add the Supabase settings to
        .env.local and restart the dev server.
      </p>
    );
  }

  const result = await getActiveQuestions().then(
    (questions) => ({ ok: true as const, questions }),
    (error: unknown) => ({
      ok: false as const,
      message: error instanceof Error ? error.message : "Could not load the questions.",
    }),
  );

  if (!result.ok) {
    return (
      <p role="alert" className="text-burgundy">
        {result.message}
      </p>
    );
  }
  return (
    <ol className="list-decimal space-y-2 pl-6" data-testid="question-preview">
      {result.questions.map((q) => (
        <li key={q.id}>{q.prompt}</li>
      ))}
    </ol>
  );
}
