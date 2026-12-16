import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { SavedBooksView } from "@/components/saved/SavedBooksView";

export const metadata: Metadata = { title: "Saved books" };

export default function SavedPage() {
  return (
    <section className="pt-10 pb-16 sm:pt-16">
      <Container>
        <div className="max-w-4xl">
          <h1 className="text-5xl text-ink sm:text-6xl">Saved books</h1>
          {/* Saved books belong to this browser's anonymous session, so they load in the browser. */}
          <div className="mt-4">
            <SavedBooksView />
          </div>
        </div>
      </Container>
    </section>
  );
}
