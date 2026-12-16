# NextChapter — Development Plan

> Approved plan for the MIS325 final project. Keep this file updated as phases are completed or decisions change (see "Status" and "Decision log").

## Status

**Project complete (2026-12-15).** All required phases are done; Phase 8 (optional) was not built, by the student's decision.

| Phase | Name | Status |
|---|---|---|
| 0 | Project setup | ✅ Complete (2026-12-08) |
| 1 | Design foundation + homepage | ✅ Complete (2026-12-08, design approved) |
| 2 | Supabase database + anonymous sessions | ✅ Complete (2026-12-10, 24/24 live security checks) |
| 3 | Adaptive quiz (rule-based) | ✅ Complete (2026-12-10, all branches verified in the browser and database) |
| 4 | Favorite books (Open Library search) | ✅ Complete (2026-12-10, search, verify, save and resume checked live) |
| 5 | Rule-based recommendations + results page (**MVP complete**) | ✅ Complete (2026-12-10, 10/10 live test profiles; MVP approved) |
| 6 | Saved books + refinement | ✅ Complete (2026-12-15, 14/14 live checks; approved) |
| 7 | Ollama local AI (proof-of-concept first) | ✅ Complete (2026-12-15, proof-of-concept passed; 23/23 live checks incl. AI fallback; approved) |
| 8 | AI follow-up question | ⏭️ Skipped (optional; student decision, not planned) |
| 9 | Polish, accessibility, demo prep | ✅ Complete (2026-12-15, Lighthouse accessibility 100 on all pages; demo checklist in README; approved) |

## 1. Summary

NextChapter is a book-discovery web app for college students and casual readers. Users take a short, conversational, adaptive quiz (~2 minutes, 6–8 screens), optionally pick up to 3 favorite books, and receive 3–5 **verified** Open Library recommendations with personalized explanations. They can save books, refine results ("More Like This" / "Not for Me"), and copy recommendations as text. No account is required. It runs **locally only** on the student's laptop for the class demo, at **zero cost**.

## 2. Constraints (non-negotiable)

- **$0 budget**: free tiers and free/open-source tools only. No paid APIs, no billing enabled.
- **Local first**: `npm run dev` on localhost. ~~No Vercel~~ Changed 2026-12-15: one online copy on Vercel's free Hobby plan (no paid features, no custom domain), without the local AI.
- **Never fabricate** book titles, authors, descriptions, page counts or other catalog data.
- **Never claim content filtering is guaranteed**; Open Library subject data is incomplete.
- **Clearly label** AI-generated vs. rule-based recommendations.
- Secrets stay server-side and are never committed.
- Footer on every page: "Made for MIS325". Consistent visual design across all pages.
- One phase at a time, following Explore → Plan → Code → Commit; stop for approval between phases.

## 3. Hardware assessment (checked 2026-12-08)

- ASUS ROG Zephyrus G14: Ryzen 7 5800HS (8C/16T), 16 GB RAM, **NVIDIA RTX 3060 Laptop 6 GB VRAM**.
- Disk: ~22 GB free on C: at planning time (tight; aim for 30 GB+ before installing Ollama).
- RAM: heavy background apps; close extras when running the model.
- Verdict: a **3–4B-parameter instruct model** (~2–3 GB, Q4) fits fully in VRAM; 7–8B is a stretch option.
- Re-checked 2026-12-15 (Phase 7): 17.1 GB free on C: (below the 30 GB target). The student approved installing anyway with the smallest suitable setup: Ollama 0.40.22 (~3.4 GB installed) plus `qwen2.5:3b` (1.9 GB). About 16.7 GB was free afterwards. The model uses about 2.2 GB of the 6 GB graphics memory.

## 4. AI approach

- **Primary:** Ollama running locally (free, no account, offline, private). JSON-schema structured output.
- **Phase 7 starts with a proof-of-concept**: re-check disk/RAM, install Ollama, pull a small model, measure load time, speed, VRAM use and JSON reliability over repeated runs before the app depends on it.
- **Gemini:** skipped unless Ollama proves unsuitable. Never enable billing. (Free tier: 18+, inputs may be reviewed by humans and used to improve Google products.)
- **Fallback (always available):** rule-based scoring over Open Library candidates with template explanations.

## 5. Architecture

```
Browser (Next.js App Router + React + TypeScript + Tailwind)
  /  ·  /quiz  ·  /results/[sessionId]  ·  /saved
        │
Next.js server on localhost:3000 (route handlers)
  /api/books/search ─────────────► Open Library
  /api/recommendations ─┬────────► Open Library (candidates)
  /api/recommendations/refine ├──► Ollama (localhost:11434): rank + explain
  /api/quiz/follow-up ──┘       └► fallback: rule-based scoring
  /api/health/ai
        │
Supabase free project (Postgres + anonymous auth + row-level security)
```

- AI and Open Library calls happen only on the server.
- Browser uses only the Supabase publishable key; RLS protects data. Secret key is server-only.
- `.claude/launch.json` starts the dev server for Claude Code's preview.

## 6. Directory structure

```
nextchapter/
├─ .env.example / .env.local (ignored)
├─ .claude/launch.json
├─ PLAN.md · CLAUDE.md · README.md
├─ supabase/ migrations/ · seed.sql
├─ src/
│  ├─ app/  page.tsx · quiz/ · results/[sessionId]/ · saved/ · api/…
│  ├─ components/ ui/ · layout/ · quiz/ · books/
│  └─ lib/ openlibrary/ · recommend/ · ai/ · quiz/ · supabase/ · site.ts
└─ tests/ (fixtures + unit tests)
```

## 7. Pages and components

- **Pages:** Home, Quiz, Results, Saved books, Not-found/error.
- **Components:** SiteHeader, SiteFooter, Button, ProgressBar, OptionGrid, Chip, BookSearch, BookCover (placeholder when missing), BookCard, RefineActions, CopyButton, Skeleton, Toast, RecommendationSourceBadge (AI vs. rule-based).

## 8. Quiz structure

Questions use **`show_if` conditions** (not hard-coded next pointers), so changing an earlier answer recomputes later screens and drops answers that no longer apply.

| # | Screen | Shown when |
|---|---|---|
| 1 | Fiction / Nonfiction / Surprise me | Always |
| 2a | Genres (up to 3) | Fiction |
| 2b | Topics (up to 3) | Nonfiction |
| 2c | Combined genres + topics | Surprise me |
| 3 | Desired feeling / mood | Always |
| 4 | Pace (slow burn ↔ page-turner) | Always |
| 5 | Reading time + preferred length | Always |
| 6 | Adult / Young adult / Either | Always |
| 7 | Topics/themes to avoid (best-effort) | Always |
| 8 | Favorite books, optional, up to 3 | Always |
| +1 | AI follow-up (multiple choice) | Only if AI is available and answers are vague |

One question per screen, progress indicator, Back/Next, editable answers, Start over, answers persisted to the session.

## 9. Database schema (Supabase)

| Table | Key fields | Access (RLS) |
|---|---|---|
| `questions` | id, sort_order, prompt, helper_text, type, options (jsonb with tags), show_if (jsonb), is_active | Public read only |
| `quiz_sessions` | id, user_id, answers (jsonb), favorite_book_keys, status, ai_used, created_at, updated_at | Owner only |
| `recommendations` | id, session_id, book_key, round, rank, explanation, source (`ai`/`rules`), feedback, created_at; unique(session_id, book_key) | Owner only (via session) |
| `books` | key (OL work id), title, authors, cover_id, first_publish_year, subjects, description (nullable), page_count, fetched_at | Public read; server-only write |
| `saved_picks` | id, user_id, book_key, session_id, created_at; unique(user_id, book_key) | Owner only |

- Anonymous sign-in gives each browser a user id; policies use `user_id = auth.uid()`.
- CRUD: Create sessions/recommendations/saved picks · Read questions/books/saved · Update answers/feedback · Delete saved picks.

## 10. Open Library integration

- `search.json` with limited `fields`; `/works/{id}.json` for descriptions (final picks only); covers via `covers.openlibrary.org/b/id/{id}-M.jpg`.
- Identify the app as **"NextChapter MIS325 Student Project"** (no email without the student's permission).
- Single server-side client: request throttling, 5 s timeouts, in-memory cache for searches, `books` table cache.
- Favorite search: proxied through `/api/books/search`, 3+ characters, ~300 ms debounce, max 8 results.
- Handle `description` as string or `{ value }`; placeholder for missing covers; show "No description available from Open Library" when missing. Deduplicate editions by work key + normalized title/author.

## 11. Recommendation engine

1. **Retrieve** ~40–60 candidates from Open Library using subjects mapped from answers and favorite books.
2. **Filter**: remove favorites, already-shown and "Not for Me" books; apply audience, length and avoid-list (best-effort).
3. **Score** with rules (subject/mood overlap, length fit, favorite similarity, light popularity boost) → top 12.
4. **AI rank + explain** (if available): model returns candidate IDs + explanations as JSON; IDs validated; invalid/duplicate IDs replaced from the rule ranking; timeout → fallback.
5. **Fallback**: top 5 by score with template explanations. Results labeled "Picked by our local AI" vs. "Picked by our matching rules".
6. **Refine**: More Like This boosts that book's subjects/author; Not for Me removes it, penalizes its subjects and backfills. Original quiz answers preserved; no repeats within a session.

## 12. Roadmap (MVP = Phases 0–6)

| Phase | Work | Done when |
|---|---|---|
| 0 | Next.js + TS + Tailwind + ESLint, Vitest, git, private GitHub repo, launch.json, PLAN/CLAUDE/README | App starts via preview; lint, typecheck, tests, build pass; pushed to private repo |
| 1 | Design tokens, fonts, header/footer, homepage, design review | Student approves the design |
| 2 | Supabase project (student creates), migrations, RLS, seed questions, anonymous auth | Questions load from DB; two-browser RLS test passes |
| 3 | Quiz engine + UI | All branches walkable; Back works; refresh keeps answers |
| 4 | Open Library client + favorite-book search | Search/select/remove works; max 3 enforced |
| 5 | Rule-based recommendations + results + copy-as-text | 10 test profiles each get 3–5 verified, unique books with working links, AI off |
| 6 | Saved books + More Like This / Not for Me | Saves persist across visits; refinement keeps original answers |
| 7 | Ollama proof-of-concept, then integration with validation + fallback | PoC passes; stopping Ollama mid-demo still returns results |
| 8 | AI follow-up question (optional) | Appears only when useful; quiz works without it |
| 9 | Polish, accessibility, mobile, README demo script | No Lighthouse accessibility errors; demo checklist complete |

**Optional enhancements:** AI follow-up, Gemini provider, paper texture, printable list, Playwright end-to-end tests.

## 13. Risks and mitigations

| Risk | Mitigation |
|---|---|
| OneDrive sync issues | Project lives at `C:\dev\nextchapter` (outside OneDrive); GitHub is the backup |
| Low disk / RAM | Verify before installing Ollama; close extra apps |
| Small model gives weak/invalid output | JSON schema + validation, short candidate list, one retry, rule fallback |
| Cold model load latency | Warm-up via health check; friendly loading state |
| Supabase free project pauses after ~1 week idle | Open the dashboard the day before the demo (README checklist) |
| Open Library slow / incomplete | Timeouts, caching, placeholders, never invent data |
| Messy subjects → imperfect YA/avoid filters | Best-effort filtering with honest UI wording |
| Cleared cookies lose saved books | Explained on the saved page |
| Ollama not running during demo | Automatic fallback + "AI off" indicator |

## 14. Testing strategy

- Every phase: `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` must pass.
- Unit tests (Vitest): quiz branching, filters, scoring, Open Library parsing (fixtures), AI output validation, deduplication.
- Manual: Claude Code preview at desktop and mobile widths; keyboard-only walkthrough.
- Security: normal window vs. private window must have separate data.
- 10 reader-profile scenarios with AI on and off.

## Decision log

- 2026-12-08: Project at `C:\dev\nextchapter`; MIS325 folder and bill-splitter left untouched.
- 2026-12-08: Ollama approved, gated on a storage/memory check and a proof-of-concept. Gemini skipped unless Ollama is unsuitable.
- 2026-12-08: Student creates the Supabase project themself with step-by-step guidance.
- 2026-12-08: Open Library app identifier "NextChapter MIS325 Student Project"; no email without asking.
- 2026-12-08: Private GitHub repo `nextchapter`; made public for final submission only after a credentials review and the student's approval.
- 2026-12-08: Demo runs locally on the student's current laptop. No Vercel or public hosting.
- 2026-12-15: **Online copy on Vercel (free Hobby plan)**, at the student's request, reversing the 2026-12-08 "no Vercel" decision. Vercel deploys from the private GitHub repo (the repo stays private). The local AI can't run there, so the online copy uses the matching rules only and labels every pick that way; the homepage promise now depends on whether the AI is on. Covers load straight from Open Library on Vercel (`images.unoptimized` when `VERCEL=1`) so they don't use the free plan's image-optimization allowance. Hobby functions allow up to 300 s, so the 5–30 s recommendation requests need no changes. Only the three Supabase variables are set in Vercel; `SUPABASE_SECRET_KEY` stays server-only. Being public means anyone with the link can take the quiz and create anonymous Supabase users (Supabase rate-limits anonymous sign-ins).
- 2026-12-15: **Project declared complete.** The student decided not to build Phase 8 (the optional AI follow-up question); the quiz works fully without it. The other optional enhancements (Gemini provider, paper texture, printable list, Playwright end-to-end tests) are also not planned.
- 2026-12-15 (Phase 9): Phase 8 (optional AI follow-up) skipped for now; the student went straight to Phase 9. **Audit:** Lighthouse 13.8 (run with npx, not added to the project) on a production build: accessibility 100 and best practices 100 on the homepage, quiz, results and saved pages (Lighthouse refuses to audit pages that return 404 by design). Because Lighthouse runs without the visitor's session, axe-core 4.14 (the engine inside Lighthouse) was also run in the browser on every quiz screen, the favorite search with results open, the review screen, results with AI picks, saved books and the 404 page: no violations. Keyboard-only walkthrough of the whole quiz (Tab, Space, arrow keys, Enter), favorite search and Save on results passed; focus moves to each question's heading and the reduce-motion setting turns the step animation off. **Fixes:** (1) favorite search for "legends and lattes" found nothing because the last word only matched as a wildcard ("lattes*") and Open Library stores words shortened ("latt"); the last word now matches as typed or as a prefix (`(lattes OR lattes*)`), checked live on 7 queries; (2) search de-duplication now treats "&" and "and" alike ("Legends & Lattes" vs "Legends and Lattes"), as the engine already did; (3) results now announce "Found N books for you." to screen readers through a status message that stays on the page (the loading message used to disappear silently), and the wait text says 10 to 30 seconds to cover the AI step; (4) result-card buttons and the Open Library links include the book title for screen readers ("Save: The Spellshop"), like the Saved page's Remove buttons; (5) the quiz's loading state has a main heading; (6) the 404 page has its own tab title. **Demo prep:** README demo checklist (day before, 15 minutes before, 5-minute script, troubleshooting) and an accessibility summary; `.claude/launch.json` gains `nextchapter-prod` (production server on port 3100) for audits. Production mode loads the quiz in about 1 s versus several seconds on the first visit in dev mode. Test data from the audit (3 quizzes, 2 anonymous Lighthouse visitors) was deleted.
- 2026-12-15 (Phase 7): **Local AI added with Ollama + `qwen2.5:3b`.** Chosen over `qwen3:4b` (2.5 GB, slower, needs thinking switched off) and `llama3.2:3b` (2.0 GB, less dependable with strict JSON) because it is the smallest of the three and very reliable with structured output; installed with winget (installer hash verified) after the student approved the download and Ollama's MIT license. **How it fits:** the matching rules still search, filter (skip list, audience, length) and score every book; the AI only chooses from the rules' verified shortlist of up to 8 books (ids B1…B8 in the prompt, enforced by a JSON schema enum) and writes the "Why it fits" note. The rules' own top picks are always part of that shortlist, so they are the fallback. **Checks:** unknown or repeated ids are dropped and the answer must have the expected count (one retry for an unusable answer, none for timeouts); each note must be 30–420 characters, may only use numbers found in that book's data, and may not promise a book avoids a topic, mention ids/links/the AI, or use unsupported praise ("must-read", "keeps you guessing", "perfect for you"…). A failed note is replaced by the rule-based explanation for that book. **Labels:** AI-chosen picks say "Picked by our local AI" with a line that a small AI model chose it from the rules' books and that AI notes can get details wrong; the results footer explains both paths and says when the AI was off. **Fallback:** AI off (`AI_ENABLED`), Ollama not running or no answer within 20 s → the rules' picks and notes, labelled "Picked by our matching rules" (tested by quitting Ollama mid-session: results still arrived). Only an Ollama on this computer is ever used (address must be localhost). **Warm-up:** the quiz page calls `POST /api/health/ai` so the model loads while the reader answers; `GET /api/health/ai` reports status. **Proof-of-concept results:** first answer after loading about 6 s, then 1–3.5 s; 9 of 9 answers valid JSON on the first try; graphics memory 0 → 2.2 GB with the model loaded (model kept loaded for 30 minutes after use). **Known limits:** a 3B model sometimes mixes up tags between books or writes generic notes; it does not choose better books than the rules, so its main value is more specific, readable notes. Which note was AI-written isn't stored (no database change), so card wording covers both cases. `npm run verify:recs` now also runs `tests/live/ai.live.ts` (needs Ollama running); the earlier live checks force the AI off to keep testing the rules on their own. Ollama note: after quitting it from a script, its tray app didn't restart its server; starting Ollama from the Start menu (or `ollama serve`) fixes that.
- 2026-12-15 (Phase 6): No database changes were needed: `saved_picks` and `recommendations.feedback` (with their row-level security) already existed. **Saved books:** each pick has a Save toggle; the browser writes `saved_picks` directly as the visitor (RLS), and the Saved page lists them newest first with Remove (and Undo), Copy list as text, and a note that saves live in this browser only. Visiting the Saved page never creates an anonymous user. **Refinement** goes through `POST /api/recommendations/refine`, which first records the feedback, then adds books as a new `round` for the same quiz: "More like this" adds up to 3 books that share the book's author or its distinctive Open Library subjects (searched by subject and `author_key`); "Not for me" hides the book, adds 1 replacement, leaves out that author and marks down books sharing 2+ of its distinctive subjects. Distinctive means not one of the quiz's own genre, topic or mood tags and not a catalog field like `series:`, because sharing "Fantasy" or "Romance" says nothing about two books being alike. The quiz answers are never changed (checked in the live test), books never repeat within a quiz (unique key plus a title/author and omnibus check), and a quiz is capped at 25 books to keep Open Library traffic low. New picks are added at the end of the list (the same order after a reload); explanations for "More like this" name the liked book and the real shared tags or author. "Not for me" can be undone (feedback set back to null). One request runs at a time and buttons show progress; focus moves to the notice or restored card, and a live region announces each change. Changed from Phase 5: books Open Library tags as children's ("juvenile fiction" etc.) are now left out for readers who chose "Adult books" (previously only marked down; refinement exposed *The Sea of Monsters* as a replacement); books tagged only young adult are still just marked down because some adult novels carry that tag. `npm run verify:recs` now also runs 4 refinement profiles (14 checks in all).
- 2026-12-10 (Phase 5): **Retrieve:** up to 7 Open Library searches per quiz (one per interest using exact `subject_key:` tags, one interest + mood, up to 3 from specific subjects of the reader's favorites), sorted by reading-log count, English only, `-subject:fiction` for nonfiction readers; failed searches are retried once and the rest still count. If fewer than 3 books survive, the length rule is relaxed, then broader `subject:` searches are added. **Filter (best-effort):** favorites and other listings of them, books without authors or subjects, skip-list tags (plus related tags, e.g. violence → war stories), adult-only tags for YA readers, picture books, fiction for nonfiction readers, page counts far outside the chosen length, and books rated below 3 by 10+ readers. **Score:** interest +4, mood +2.5, pace +1.5, length fit, audience fit (children's books −4 for adult readers), favorite author, 2+ specific subjects shared with a favorite, light popularity boost; a fiction genre matched on a clearly nonfiction book (e.g. Open Library tags *The Prince* "fantasy") −3. **Select:** best book per interest first, then by score; one book per author and per series. **Explain truthfully:** explanations only name the actual Open Library tag words that matched, quote the reader's own answer labels, and state facts (page count, reader count) from Open Library; nothing is invented. Descriptions are fetched for the final picks only, cleaned of source links, and hidden when not in English ("No English description available"); a work whose main title is not in the Latin alphabet shows its matched English edition's title. Results are saved per session (re-opening the page reads them from the database). The results page labels every pick "Picked by our matching rules" and the skip note says filtering is best-effort. Copy-as-text uses the clipboard with a fallback message. Live check `npm run verify:recs` runs 10 varied profiles against Open Library: each gets 3–5 unique, verified works whose links return 200, with favorites and skip tags excluded. Known Open Library data limits: some adult romances are tagged "young adult" without explicit-content tags; broad tags like "History" add noise; some first-publish years are wrong.
- 2026-12-10 (Phase 4): All Open Library calls go through one server-only client (`src/lib/openlibrary/client.ts`): requests identify the app, start at most every 400 ms (under Open Library's ~3/second guideline for identified apps), time out after 5 s, and repeat searches are served from a 1-hour in-memory cache. The last typed word gets a wildcard (`toni morr` → `toni morr*`) because Open Library only matches whole words; search-syntax characters are stripped. Choosing a favorite sends only the work key to `POST /api/books/favorite`, which requires a quiz session, re-confirms the book with Open Library and writes Open Library's own details to the `books` cache with the secret key; book details from the browser are never trusted. Favorites are stored as keys in `quiz_sessions.favorite_book_keys` and reloaded from the `books` table on resume. Covers come only from `covers.openlibrary.org/b/id/…?default=false` (missing covers return 404 and show a drawn placeholder). Descriptions are not fetched yet (Phase 5, final picks only). Open Library data is shown as-is even when it looks wrong (e.g. one work lists a 1634 first-publish year).
- 2026-12-10 (Phase 3): Branching works by visibility: each question's `show_if` is re-checked against the current answers, so changing an earlier answer hides questions that no longer apply and their answers are pruned (in the browser and in the database). Progress counts every screen (8), including the branch not taken, so the total doesn't jump after the first answer. Answers autosave to `quiz_sessions` half a second after each change; the current screen is kept in `localStorage` so a refresh returns to the same place, never past an unanswered screen. "Start over" asks for confirmation, then deletes the unfinished session and creates a fresh one; finishing marks the session `completed`. The favorites question shows a placeholder until Phase 4 adds book search, and finishing shows "Your answers are saved" until Phase 5 adds results. Fixed a bug where React's development double-run created two quiz sessions on first load (loading is now de-duplicated, with a unit test).
- 2026-12-10 (Phase 2): The Supabase project was created with automatic API grants and automatic RLS turned off, so `002_security.sql` now also grants schema usage and table access to `service_role` (it bypasses RLS but still needs grants). Live checks: `npm run verify:db` 24/24 pass; in the browser, questions load from the database and a fresh visit creates exactly one anonymous user that persists across reloads. Fixed a bug where React's development double-run created two anonymous users on first visit (sign-in is now de-duplicated).
- 2026-12-08 (Phase 2): Schema refinements: `questions.screen` lets two questions share one screen (reading time + length); `options[].exclusive` for "Nothing in particular"; `is_required` for the optional favorites question. Security uses explicit table grants plus RLS; users may update only the `feedback` column of recommendations; the books cache is writable only with the server secret key. Session refresh runs in `src/proxy.ts` (Next 16's renamed middleware) using `getClaims()`. Anonymous sign-in happens in the browser when the quiz starts, not on every page view, to avoid creating users for casual visits. SQL is applied by the student in the Supabase SQL Editor; `npm run verify:db` checks the live database with two temporary anonymous users.
- 2026-12-08 (Phase 1): Typography is Libre Caslon Display (headings) + Libre Franklin (body), self-hosted via `next/font`. The signature element is a drawn bookshelf in the hero (spines carry no titles, so no invented books) with a one-time rise animation that respects reduced motion. Gold is decorative only (fails contrast as text). Placeholder `/quiz` and `/saved` pages plus a styled 404 keep navigation working until later phases.
- 2026-12-08 (Phase 0): Next.js 16.5.1, React 19.3, Tailwind 4.3, ESLint 10, Vitest 5. `@types/node` raised to ^26 to match Node 26 and resolve a Vitest peer-dependency conflict.
