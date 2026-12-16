# NextChapter

*Find your next chapter.*

NextChapter is a personalized book discovery app built for the MIS325 final project. A short, adaptive quiz learns what you're in the mood for, then recommends 3–5 real books, each verified in the [Open Library](https://openlibrary.org) catalog, with a note explaining why it fits you.

> Status: **Complete.** Built in phases 0–7 and 9: adaptive quiz, favorite-book search, recommendations, saved books, More like this / Not for me refinement, and a local AI (Ollama) that chooses and explains picks, with the matching rules as an automatic fallback. Phase 9 added polish, an accessibility audit and the demo checklist below. The optional Phase 8 (AI follow-up question) was not built. See [PLAN.md](PLAN.md) for the full plan and progress.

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

## Online copy (Vercel, free)

The app can also run on [Vercel](https://vercel.com)'s free Hobby plan, deployed from this GitHub repo. The online copy uses the matching rules only: the local AI needs Ollama on this laptop, so every pick there says *Picked by our matching rules*.

1. In Vercel, choose **Add New › Project**, connect GitHub, and import `nextchapter` (Vercel detects Next.js; keep the default settings).
2. Before deploying, open **Environment Variables** and add the three Supabase values from `.env.local`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`. Don't add the Ollama settings.
3. Select **Deploy**. Every push to `main` deploys again automatically.

Notes: anyone with the link can use the app. Free projects never get charged; if a monthly allowance runs out, Vercel pauses the project instead. Keep the Supabase project active (see the demo checklist).

## Demo checklist

### The day before

- [ ] Open the [Supabase dashboard](https://supabase.com/dashboard). Free projects pause after about a week without use; if it says *Paused*, select **Restore** (takes a few minutes).
- [ ] Run `npm run verify:db` (database and security checks) and `npm run check`.
- [ ] Charge the laptop and keep a few GB of disk free.

### 15 minutes before

1. Close apps you don't need (the AI model uses about 2.2 GB of graphics memory, and the app needs RAM).
2. Make sure you're online: book data comes live from Open Library.
3. Start Ollama from the Start menu, then start the app: `npm run dev`.
   For faster first page loads, use production mode instead: `npm run build`, then `npm run start` (also http://localhost:3000).
4. Open http://localhost:3000/api/health/ai and check it says `"running": true`.
5. Warm up: open the homepage, the quiz, the results page and the Saved page once (in dev mode each page compiles on its first visit), and take one quiz so the AI model loads.

### Demo script (about 5 minutes)

1. **Homepage:** the three promises: every book is real, you'll know who picked it, no account and no cost.
2. **Quiz:** pick *A story* and show the questions change for *Something true*. Show *Nothing in particular* clearing the other skips, the best-effort note on skipping, and the favorite search (try "legends and lattes"). Refresh the page to show answers are saved, then use **Change** on the review screen.
3. **Results:** point out *Picked by our local AI*, the note that AI notes can be wrong, *Why it fits*, the Open Library description and the best-effort skip note.
4. **Refine:** *More like this* adds books at the end; *Not for me* swaps one out (show **Undo**).
5. **Save** a book, open **Saved books**, and use **Copy list as text**.
6. **Fallback:** quit Ollama (system tray icon › Quit), select *More like this* again: the new books say *Picked by our matching rules*. Start Ollama again afterwards.
7. **Privacy:** open a private window. It has no saved books or quizzes, because each browser is its own anonymous visitor.

### If something goes wrong

| Problem | What to do |
|---|---|
| Results say Open Library is slow or unavailable | Select **Try again**; repeated searches are cached for 6 hours. |
| Picks say *Picked by our matching rules* unexpectedly | Ollama isn't running: start it from the Start menu (results still work without it). |
| Quiz or Saved page errors | Check the Supabase project isn't paused (see above). |
| Port 3000 is already in use | Find the old process with `netstat -ano \| findstr :3000`, then stop it with `taskkill /PID <pid> /T /F`. |

## Accessibility

Checked in Phase 9: Lighthouse accessibility 100 on every page, axe-core (the checker Lighthouse uses) with no issues on every quiz screen, results, saved books and the 404 page, and a keyboard-only run through the whole quiz, results and saved books. Pages work at phone width, respect *reduce motion*, move focus to each new question, and announce changes (search results, saves, new picks) to screen readers.

## Security notes

- Real keys go in `.env.local`, which is git-ignored. Never commit it.
- No paid services are used, and the app is not publicly hosted.

---

Made for MIS325.
