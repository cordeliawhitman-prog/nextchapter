import type { Metadata } from "next";
import { Suspense } from "react";
import { Container } from "@/components/layout/Container";
import { ResultsView } from "@/components/results/ResultsView";

export const metadata: Metadata = { title: "Your next chapters" };

export default function ResultsPage() {
  return (
    <section className="pt-10 pb-16 sm:pt-16">
      <Container>
        <div className="max-w-4xl">
          <h1 className="text-5xl text-ink sm:text-6xl">Your next chapters</h1>
          <div className="mt-4">
            {/* Reads ?session= from the address bar, so it renders in the browser. */}
            <Suspense
              fallback={<p className="text-ink-soft">Loading your results…</p>}
            >
              <ResultsView />
            </Suspense>
          </div>
        </div>
      </Container>
    </section>
  );
}
