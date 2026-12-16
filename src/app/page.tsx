import { Bookshelf } from "@/components/home/Bookshelf";
import { Container } from "@/components/layout/Container";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { getAiConfig } from "@/lib/ai/config";

const STEPS = [
  {
    title: "Tell us what you're in the mood for",
    body: "A handful of quick questions, one per screen: fiction or nonfiction, how you want to feel, how much time you have, and anything you'd rather skip.",
  },
  {
    title: "Add a few books you loved",
    body: "Optional. Search the Open Library catalog and pick up to three favorites, so we know your taste and don't suggest them again.",
  },
  {
    title: "Get three to five picks",
    body: "Each one is a real book from Open Library, with its cover, a short description when one exists, and a note on why it fits you.",
  },
];

// The online (Vercel) copy has no local AI, so the homepage only promises the AI where it can run.
const WHO_PICKED = getAiConfig().enabled
  ? "Picks come from a small AI model running on this computer or, when it's off, from our matching rules. Each result says which."
  : "Picks come from our matching rules, which compare your answers with Open Library's subject tags, page counts and reader shelves. Each result says how it was picked.";

const PROMISES = [
  {
    title: "Every book is real",
    body: "Recommendations are checked against the Open Library catalog before you see them. We never invent titles, authors or descriptions.",
  },
  {
    title: "You'll know who picked it",
    body: WHO_PICKED,
  },
  {
    title: "No account, no cost",
    body: "Your quiz and saved books stay tied to this browser. There's nothing to sign up for and nothing to pay.",
  },
];

export default function Home() {
  return (
    <>
      {/* Hero */}
      <section className="pt-14 pb-20 sm:pt-20 lg:pt-24">
        <Container className="grid items-end gap-14 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
          <div className="max-w-xl">
            <h1 className="text-[2.9rem] text-ink sm:text-6xl lg:text-[4.5rem]">
              Find your next chapter.
            </h1>
            <p className="mt-6 max-w-[34rem] text-lg text-ink-soft sm:text-xl sm:leading-relaxed">
              Answer a few quick questions about your mood, your pace and the
              books you&apos;ve loved. We&apos;ll suggest real books worth
              picking up next, and tell you why each one fits.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <ButtonLink href="/quiz" className="text-lg">
                Find My Next Book
              </ButtonLink>
              <ButtonLink href="/saved" variant="quiet">
                See your saved books
              </ButtonLink>
            </div>
            <p className="mt-6 text-sm text-ink-soft">
              About two minutes. No account needed.
            </p>
          </div>
          <div className="mx-auto w-full max-w-md lg:mx-0 lg:max-w-none">
            <Bookshelf />
          </div>
        </Container>
      </section>

      {/* How it works: a real sequence, so the steps are numbered. */}
      <section aria-labelledby="how-heading" className="border-t border-rule py-20">
        <Container className="grid gap-12 lg:grid-cols-[1fr_2fr] lg:gap-20">
          <div>
            <h2 id="how-heading" className="text-4xl sm:text-5xl">
              How it works
            </h2>
            <p className="mt-4 max-w-xs text-ink-soft">
              Three steps between you and a book you&apos;ll actually finish.
            </p>
          </div>
          <ol className="divide-y divide-rule border-y border-rule">
            {STEPS.map((step, i) => (
              <li key={step.title} className="grid grid-cols-[3rem_1fr] gap-4 py-7 sm:grid-cols-[4.5rem_1fr]">
                <span
                  aria-hidden="true"
                  className="font-display text-4xl leading-none text-burgundy sm:text-5xl"
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-2xl sm:text-[1.7rem]">{step.title}</h3>
                  <p className="mt-2 max-w-[38rem] text-ink-soft">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Promises */}
      <section aria-labelledby="promise-heading" className="bg-forest py-20 text-parchment">
        <Container>
          <h2 id="promise-heading" className="max-w-2xl text-4xl sm:text-5xl">
            Recommendations you can trust
          </h2>
          <dl className="mt-12 grid gap-10 md:grid-cols-3 md:gap-12">
            {PROMISES.map((promise) => (
              <div key={promise.title} className="border-t border-gold/60 pt-5">
                <dt className="font-display text-2xl">{promise.title}</dt>
                <dd className="mt-3 text-parchment/85">{promise.body}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>

      {/* Closing call to action */}
      <section className="pt-24">
        <Container className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-4xl sm:text-5xl">Ready for your next book?</h2>
          <ButtonLink href="/quiz" className="text-lg">
            Find My Next Book
          </ButtonLink>
        </Container>
      </section>
    </>
  );
}
