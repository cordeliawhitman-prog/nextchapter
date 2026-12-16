# NextChapter

*Find your next chapter.*

NextChapter is a personalized book discovery app built for the MIS325 final project. A short, adaptive quiz learns what you're in the mood for, then recommends 3–5 real books, each verified in the [Open Library](https://openlibrary.org) catalog, with a note explaining why it fits you.

> Status: Phases 0–6 complete: adaptive quiz, favorite-book search, rule-based recommendations, saved books, and More like this / Not for me refinement. Phase 7 (local AI with Ollama) next. See [PLAN.md](PLAN.md) for the full plan and progress.

## Tech stack (all free)

- [Next.js](https://nextjs.org) 16 (App Router) · React 19 · TypeScript
- Tailwind CSS 4
- Open Library API (book data and covers)
- Supabase free tier (database and anonymous sessions), added in Phase 2
- Ollama (local AI model on this laptop), added in Phase 7, with a rule-based fallback
- Vitest for unit tests

## Running locally

Requirements: Node.js 20.9+ (developed on Node 26) and npm.

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase values
npm run dev
```

First time? Set up the free Supabase project with [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md), then run `npm run verify:db`.

Open http://localhost:3000. In Claude Code, the app can also be started from the preview using `.claude/launch.json`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the local development server |
| `npm run check` | Lint + type check + unit tests |
| `npm run build` | Production build (catches build errors) |
| `npm run test` | Unit tests only |
| `npm run verify:db` | Checks the live Supabase database: seed data, anonymous sign-in and row-level security |
| `npm run verify:recs` | Runs 10 test quiz profiles against live Open Library (each must get 3–5 verified, unique books) plus 4 More like this / Not for me checks (takes about two minutes) |

## Security notes

- Real keys go in `.env.local`, which is git-ignored. Never commit it.
- No paid services are used, and the app is not publicly hosted.

---

Made for MIS325.
