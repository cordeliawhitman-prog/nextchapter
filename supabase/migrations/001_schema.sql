-- NextChapter database schema (Phase 2)
-- Run in the Supabase SQL Editor, in order: 001_schema.sql, 002_security.sql, seed.sql.
-- Safe to re-run: every statement checks whether its object already exists.

-- ---------------------------------------------------------------------------
-- questions: quiz questions, answer options and branching rules.
-- Several questions can share one screen (e.g. reading time + book length).
-- ---------------------------------------------------------------------------
create table if not exists public.questions (
  id           text primary key,                 -- stable slug, e.g. 'mood'
  screen       text not null,                    -- questions with the same screen render together
  sort_order   integer not null,
  prompt       text not null,
  helper_text  text,
  type         text not null check (type in ('single', 'multi', 'books')),
  options      jsonb not null default '[]'::jsonb, -- [{ value, label, description?, tags?, exclusive? }]
  max_choices  integer check (max_choices is null or max_choices > 0),
  is_required  boolean not null default true,
  show_if      jsonb,                            -- null = always; { "question": "format", "in": ["fiction"] }
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- quiz_sessions: one row per quiz attempt by an anonymous browser user.
-- ---------------------------------------------------------------------------
create table if not exists public.quiz_sessions (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  answers             jsonb not null default '{}'::jsonb,  -- { questionId: value | value[] }
  favorite_book_keys  text[] not null default '{}',        -- Open Library work keys
  status              text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  ai_used             boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists quiz_sessions_user_id_idx on public.quiz_sessions (user_id);

-- ---------------------------------------------------------------------------
-- books: cache of verified Open Library works. Only the server writes here.
-- description/page_count stay null when Open Library has no data (never invented).
-- ---------------------------------------------------------------------------
create table if not exists public.books (
  key                 text primary key check (key ~ '^/works/OL[0-9]+W$'),
  title               text not null,
  authors             text[] not null default '{}',
  author_keys         text[] not null default '{}',
  cover_id            bigint,
  first_publish_year  integer,
  subjects            text[] not null default '{}',
  description         text,
  page_count          integer check (page_count is null or page_count > 0),
  fetched_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- recommendations: each book shown in a session, with its explanation,
-- who picked it (AI or rules) and the user's feedback.
-- ---------------------------------------------------------------------------
create table if not exists public.recommendations (
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid not null references public.quiz_sessions (id) on delete cascade,
  book_key     text not null references public.books (key),
  round        integer not null default 1 check (round >= 1),  -- 1 = original, 2+ = refinements
  rank         integer not null check (rank between 1 and 10),
  explanation  text not null,
  source       text not null check (source in ('ai', 'rules')),
  feedback     text check (feedback in ('more_like_this', 'not_for_me')),
  created_at   timestamptz not null default now(),
  unique (session_id, book_key)                                -- never repeat a book in a session
);

create index if not exists recommendations_session_id_idx on public.recommendations (session_id);

-- ---------------------------------------------------------------------------
-- saved_picks: books a user saved. One row per user per book.
-- ---------------------------------------------------------------------------
create table if not exists public.saved_picks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  book_key    text not null references public.books (key),
  session_id  uuid references public.quiz_sessions (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (user_id, book_key)
);

create index if not exists saved_picks_user_id_idx on public.saved_picks (user_id);

-- ---------------------------------------------------------------------------
-- Keep quiz_sessions.updated_at current.
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists quiz_sessions_set_updated_at on public.quiz_sessions;
create trigger quiz_sessions_set_updated_at
  before update on public.quiz_sessions
  for each row execute function public.set_updated_at();
