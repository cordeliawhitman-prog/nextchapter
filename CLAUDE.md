# NextChapter — Claude Code instructions

@AGENTS.md

NextChapter is an MIS325 final project: an adaptive book-recommendation quiz that returns 3–5 verified Open Library books with personalized explanations. The full approved plan is in `PLAN.md`.

## Workflow
- Follow **Explore → Plan → Code → Commit**. Work on **one phase at a time** (see `PLAN.md` → Status) and stop for the student's approval before starting the next phase.
- **Keep `PLAN.md` updated**: mark phase status, and add to the Decision log whenever a decision or plan detail changes.
- Commit only tested, working features with meaningful messages. Never push broken code.
- Explain technical choices in approachable language; the student is learning.

## Hard constraints
- **$0 budget.** Free tiers and free/open-source tools only. Never enable billing or configure paid services.
- **Local first, plus one free Vercel copy.** Develop and demo with `npm run dev` (Claude Code preview: `.claude/launch.json`). The student approved (2026-12-15) an online copy on Vercel's free Hobby plan, deployed from the private GitHub repo; it runs without the local AI (matching rules only). No paid Vercel features, no custom domains, no other hosting.
- AI = **Ollama running locally**, with a **rule-based fallback** that always works. Gemini only if Ollama proves unsuitable, and only after asking.
- **Never fabricate** book titles, authors, descriptions, page counts or other catalog data. Every recommendation must be a verified Open Library work; the AI may only choose from verified candidate IDs.
- **Never claim content filtering is guaranteed.** Open Library subject data is incomplete; use "best-effort" wording.
- **Label recommendation source** clearly: AI-picked vs. rule-based.
- Open Library identifier: `NextChapter MIS325 Student Project` (`src/lib/site.ts`). Do not add the student's email without asking. Throttle and cache requests.

## Security
- Secrets live only in `.env.local` (git-ignored). `.env.example` holds placeholders only. Never commit credentials.
- Only `NEXT_PUBLIC_*` values may reach the browser. The Supabase secret key and AI calls stay server-side.
- Every user-owned table uses row-level security (`user_id = auth.uid()`); anonymous users must not see each other's data.
- The GitHub repo stays **private** until the student approves making it public after a credentials review.

## Code standards
- Next.js 16 App Router, React, TypeScript (strict), Tailwind CSS 4. This Next.js version differs from older ones: check `node_modules/next/dist/docs/` before using an API.
- Modular code: UI in `src/components/`, logic in `src/lib/` (pure, testable functions), routes in `src/app/`.
- Reusable, accessible components (semantic HTML, labels, keyboard navigation, visible focus).
- Meaningful loading and error states; handle missing covers and incomplete API data gracefully.
- Consistent visual design on every page; footer reads "Made for MIS325". Palette: parchment `#F7F3EA`, forest `#344E41` (primary), burgundy `#722F37`, gold `#C1A575`, ink `#292824`. Avoid generic AI aesthetics, heavy gradients and overly rounded cards.

## Commands
- `npm run dev`: local dev server at http://localhost:3000
- `npm run check`: lint + typecheck + unit tests
- `npm run build`: production build check
- Windows: stopping a background `npm run dev` can leave Next.js child processes holding port 3000. Stop them with `taskkill /PID <pid> /T /F`.
- A phase is done only when `npm run check` and `npm run build` pass and the feature is verified in the preview.
