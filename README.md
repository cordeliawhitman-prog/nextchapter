# NextChapter

*Find your next chapter.*

NextChapter is a personalized book discovery app built for the MIS325 final project. A short, adaptive quiz learns what you're in the mood for, then recommends 3–5 real books, each verified in the [Open Library](https://openlibrary.org) catalog, with a note explaining why it fits you.

> Status: Phases 0–7 complete: adaptive quiz, favorite-book search, recommendations, saved books, More like this / Not for me refinement, and a local AI (Ollama) that chooses and explains picks, with the matching rules as an automatic fallback. Phase 8 (optional AI follow-up question) next. See [PLAN.md](PLAN.md) for the full plan and progress.

## Tech stack (all free)

- [Next.js](https://nextjs.org) 16 (App Router) · React 19 · TypeScript
- Tailwind CSS 4
- Open Library API (book data and covers)
- Supabase free tier (database and anonymous sessions), added in Phase 2
- [Ollama](https://ollama.com) running `qwen2.5:3b` on this laptop (free, offline), with the matching rules as an automatic fallback
- Vitest for unit tests

## Running locally

Requirements: Node.js 20.9+ (developed on Node 26) and npm.

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase values
npm run dev
```

First time? Set up the free Supabase project with [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md), then run `npm run verify:db`.

### Local AI (optional)

The app works without it: the matching rules pick and explain every book. To turn the AI on:

1. Install Ollama (free, about 3.4 GB): `winget install --id Ollama.Ollama --exact`
2. Download the model (1.9 GB): `ollama pull qwen2.5:3b`
3. In `.env.local`, set `AI_ENABLED=true` and `OLLAMA_MODEL=qwen2.5:3b`, then restart `npm run dev`.

Check it with http://localhost:3000/api/health/ai (`"running": true`). If it says `false`, open Ollama from the Start menu. Before a demo, take the quiz once so the model is loaded.

Open http://localhost:3000. In Claude Code, the app can also be started from the preview using `.claude/launch.json`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the local development server |
| `npm run check` | Lint + type check + unit tests |
| `npm run build` | Production build (catches build errors) |
| `npm run test` | Unit tests only |
| `npm run verify:db` | Checks the live Supabase database: seed data, anonymous sign-in and row-level security |
| `npm run verify:recs` | Live checks against Open Library: 10 quiz profiles and 4 refinement checks with the rules alone, then 9 local-AI checks including the fallback (needs Ollama running; about four minutes) |

## Security notes

- Real keys go in `.env.local`, which is git-ignored. Never commit it.
- No paid services are used, and the app is not publicly hosted.

---

Made for MIS325.
