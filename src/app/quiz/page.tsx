import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Container } from "@/components/layout/Container";
import { QuizShell } from "@/components/quiz/QuizShell";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { getActiveQuestions } from "@/lib/quiz/questions";
import type { Question } from "@/lib/quiz/types";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Find your next book" };

export default function QuizPage() {
  return (
    <section className="pt-10 sm:pt-16">
      <Container>
        <Suspense fallback={<QuizLoading />}>
          <QuizLoader />
        </Suspense>
      </Container>
    </section>
  );
}

function QuizLoading() {
  return (
    <div role="status" className="space-y-4">
      <div className="h-3 w-40 animate-pulse bg-ink/10 motion-reduce:animate-none" />
      <div className="h-12 w-full max-w-lg animate-pulse bg-ink/10 motion-reduce:animate-none" />
      <p className="text-ink-soft">Getting your quiz ready…</p>
    </div>
  );
}

async function QuizLoader() {
  await connection(); // read questions fresh from the database at request time

  if (!isSupabaseConfigured()) {
    return (
      <LoadProblem message="The database isn't connected yet. Add the Supabase settings to .env.local (see docs/SUPABASE_SETUP.md) and restart the dev server." />
    );
  }

  const result: { questions: Question[] } | { message: string } = await getActiveQuestions().then(
    (questions) => ({ questions }),
    (error: unknown) => ({
      message: error instanceof Error ? error.message : "Couldn't load the quiz questions.",
    }),
  );

  if ("message" in result) return <LoadProblem message={result.message} />;
  if (result.questions.length === 0) {
    return <LoadProblem message="No quiz questions were found. Run supabase/seed.sql in the Supabase SQL Editor." />;
  }
  return <QuizShell questions={result.questions} />;
}

function LoadProblem({ message }: { message: string }) {
  return (
    <div role="alert" className="max-w-xl">
      <h1 className="text-4xl sm:text-5xl">The quiz couldn&apos;t load</h1>
      <p className="mt-4 text-ink-soft">{message}</p>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
        <ButtonLink href="/quiz">Try again</ButtonLink>
        <ButtonLink href="/" variant="quiet">
          Back to home
        </ButtonLink>
      </div>
    </div>
  );
}
