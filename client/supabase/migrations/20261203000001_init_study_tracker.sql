-- Study & Book Tracker schema for multi-user Nuxt + Supabase app
-- Run this SQL in your Supabase SQL Editor (or via Supabase CLI migrations).

-- 1. Profiles table (stores optional display name for each authenticated user)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Subjects table (each user creates the subjects they study)
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  color text not null default '#2563eb' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now()
);

create index if not exists subjects_user_id_idx
  on public.subjects using btree (user_id);

create unique index if not exists subjects_user_name_unique_idx
  on public.subjects (user_id, lower(trim(name)));

-- 3. Books / Current Studies table (tracks books read & what each user studies right now)
create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  title text not null check (char_length(trim(title)) between 1 and 200),
  author text,
  status text not null default 'studying' check (status in ('studying', 'planned', 'completed')),
  current_page integer check (current_page is null or current_page >= 0),
  total_pages integer check (total_pages is null or total_pages > 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint books_valid_page_progress check (
    current_page is null or total_pages is null or current_page <= total_pages
  )
);

create index if not exists books_user_id_status_idx
  on public.books using btree (user_id, status);

create index if not exists books_subject_id_idx
  on public.books using btree (subject_id);

-- 4. Study Sessions table (manual start/stop timestamps & computed duration)
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  book_id uuid references public.books (id) on delete set null,
  study_topic text not null check (char_length(trim(study_topic)) between 1 and 250),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_seconds integer generated always as (
    extract(epoch from (ended_at - started_at))::integer
  ) stored,
  notes text,
  created_at timestamptz not null default now(),
  constraint study_sessions_valid_range check (ended_at > started_at)
);

create index if not exists study_sessions_user_started_idx
  on public.study_sessions using btree (user_id, started_at desc);

create index if not exists study_sessions_subject_id_idx
  on public.study_sessions using btree (subject_id);

create index if not exists study_sessions_book_id_idx
  on public.study_sessions using btree (book_id);

-- 5. Updated_at trigger helper (SECURITY INVOKER)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists books_set_updated_at on public.books;
create trigger books_set_updated_at
  before update on public.books
  for each row execute function public.set_updated_at();

-- 6. Explicit Data API grants (required by Supabase for new tables in public schema)
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.subjects to authenticated;
grant select, insert, update, delete on table public.books to authenticated;
grant select, insert, update, delete on table public.study_sessions to authenticated;

grant all on table public.profiles to service_role;
grant all on table public.subjects to service_role;
grant all on table public.books to service_role;
grant all on table public.study_sessions to service_role;

-- 7. Enable Row Level Security (RLS) on every public table
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.books enable row level security;
alter table public.study_sessions enable row level security;

-- Profiles RLS policies
create policy "Users can view own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Subjects RLS policies
create policy "Users can view own subjects"
  on public.subjects for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own subjects"
  on public.subjects for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own subjects"
  on public.subjects for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own subjects"
  on public.subjects for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Books RLS policies (also ensures subject belongs to the same user)
create policy "Users can view own books"
  on public.books for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own books"
  on public.books for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.subjects s
      where s.id = subject_id and s.user_id = (select auth.uid())
    )
  );

create policy "Users can update own books"
  on public.books for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.subjects s
      where s.id = subject_id and s.user_id = (select auth.uid())
    )
  );

create policy "Users can delete own books"
  on public.books for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Study Sessions RLS policies (also ensures subject and optional book belong to user)
create policy "Users can view own study sessions"
  on public.study_sessions for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own study sessions"
  on public.study_sessions for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.subjects s
      where s.id = subject_id and s.user_id = (select auth.uid())
    )
    and (
      book_id is null
      or exists (
        select 1 from public.books b
        where b.id = book_id and b.user_id = (select auth.uid())
      )
    )
  );

create policy "Users can update own study sessions"
  on public.study_sessions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.subjects s
      where s.id = subject_id and s.user_id = (select auth.uid())
    )
    and (
      book_id is null
      or exists (
        select 1 from public.books b
        where b.id = book_id and b.user_id = (select auth.uid())
      )
    )
  );

create policy "Users can delete own study sessions"
  on public.study_sessions for delete
  to authenticated
  using ((select auth.uid()) = user_id);
