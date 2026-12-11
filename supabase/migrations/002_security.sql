-- NextChapter row-level security (Phase 2)
-- Anonymous visitors sign in with Supabase anonymous auth and get the
-- "authenticated" role. Each one may only see and change their own rows.
-- The server's secret key (service_role) bypasses RLS and is the only way
-- to write to the books cache.

-- ---------------------------------------------------------------------------
-- 1. Turn on RLS everywhere. With RLS on and no policy, access is denied.
-- ---------------------------------------------------------------------------
alter table public.questions       enable row level security;
alter table public.quiz_sessions   enable row level security;
alter table public.books           enable row level security;
alter table public.recommendations enable row level security;
alter table public.saved_picks     enable row level security;

-- ---------------------------------------------------------------------------
-- 2. Privileges. This project has "automatic API access grants" turned off,
--    so every role gets exactly the access written here and nothing more.
--    (RLS decides which rows; grants decide which tables/columns at all.)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

revoke all on public.questions, public.quiz_sessions, public.books,
              public.recommendations, public.saved_picks
  from anon, authenticated;

-- Server only (secret key). service_role skips RLS but still needs grants.
grant select, insert, update, delete
  on public.questions, public.quiz_sessions, public.books,
     public.recommendations, public.saved_picks
  to service_role;

-- Public, read-only data.
grant select on public.questions, public.books to anon, authenticated;

-- User-owned data (signed-in anonymous users only).
grant select, insert, update, delete on public.quiz_sessions to authenticated;
grant select, insert, delete         on public.saved_picks   to authenticated;
grant select, insert                 on public.recommendations to authenticated;
-- Users may only change the feedback on a recommendation, not its text or rank.
grant update (feedback)              on public.recommendations to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Policies.
-- (select auth.uid()) is evaluated once per query, which is faster than auth.uid().
-- ---------------------------------------------------------------------------

-- questions: anyone can read active questions.
drop policy if exists "Anyone can read active questions" on public.questions;
create policy "Anyone can read active questions"
  on public.questions for select
  to anon, authenticated
  using (is_active);

-- books: anyone can read the verified-book cache.
drop policy if exists "Anyone can read books" on public.books;
create policy "Anyone can read books"
  on public.books for select
  to anon, authenticated
  using (true);

-- quiz_sessions: owner only.
drop policy if exists "Users read own sessions" on public.quiz_sessions;
create policy "Users read own sessions"
  on public.quiz_sessions for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users create own sessions" on public.quiz_sessions;
create policy "Users create own sessions"
  on public.quiz_sessions for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users update own sessions" on public.quiz_sessions;
create policy "Users update own sessions"
  on public.quiz_sessions for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users delete own sessions" on public.quiz_sessions;
create policy "Users delete own sessions"
  on public.quiz_sessions for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- recommendations: allowed when the parent session belongs to the user.
drop policy if exists "Users read own recommendations" on public.recommendations;
create policy "Users read own recommendations"
  on public.recommendations for select
  to authenticated
  using (exists (
    select 1 from public.quiz_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));

drop policy if exists "Users add recommendations to own sessions" on public.recommendations;
create policy "Users add recommendations to own sessions"
  on public.recommendations for insert
  to authenticated
  with check (exists (
    select 1 from public.quiz_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));

drop policy if exists "Users give feedback on own recommendations" on public.recommendations;
create policy "Users give feedback on own recommendations"
  on public.recommendations for update
  to authenticated
  using (exists (
    select 1 from public.quiz_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.quiz_sessions s
    where s.id = session_id and s.user_id = (select auth.uid())
  ));

-- saved_picks: owner only.
drop policy if exists "Users read own saved picks" on public.saved_picks;
create policy "Users read own saved picks"
  on public.saved_picks for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users save picks for themselves" on public.saved_picks;
create policy "Users save picks for themselves"
  on public.saved_picks for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      session_id is null
      or exists (
        select 1 from public.quiz_sessions s
        where s.id = session_id and s.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Users remove own saved picks" on public.saved_picks;
create policy "Users remove own saved picks"
  on public.saved_picks for delete
  to authenticated
  using (user_id = (select auth.uid()));
