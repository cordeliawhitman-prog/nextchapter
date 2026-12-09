import { SITE } from "@/lib/site";

// Temporary Phase 0 placeholder. The real homepage is designed in Phase 1.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-3xl font-semibold">{SITE.name}</h1>
      <p>{SITE.tagline}</p>
      <p className="text-sm opacity-70">
        Project setup complete. The homepage is designed in Phase 1.
      </p>
      <footer className="mt-8 text-sm opacity-70">{SITE.footerCredit}</footer>
    </main>
  );
}
