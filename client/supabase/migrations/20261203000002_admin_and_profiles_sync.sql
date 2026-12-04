-- Migration: Admin role (dassourav3738@gmail.com) + auto-synced user profiles + admin read policies

-- 1. Extend public.profiles with email and role
alter table public.profiles
  add column if not exists email text,
  add column if not exists role text not null default 'user' check (role in ('user', 'admin'));

create unique index if not exists profiles_email_unique_idx
  on public.profiles (lower(email))
  where email is not null;

-- 2. Private schema for auth.users triggers (never exposed to PostgREST Data API)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- 3. Trigger function to assign admin role in raw_app_meta_data ONLY for verified dassourav3738@gmail.com
create or replace function private.assign_admin_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_email text;
begin
  normalized_email := lower(coalesce(new.email, ''));

  if normalized_email = 'dassourav3738@gmail.com' and new.email_confirmed_at is not null then
    new.raw_app_meta_data := jsonb_set(
      coalesce(new.raw_app_meta_data, '{}'::jsonb),
      '{role}',
      '"admin"'::jsonb,
      true
    );
  elsif (coalesce(new.raw_app_meta_data, '{}'::jsonb) ->> 'role') = 'admin'
    and normalized_email <> 'dassourav3738@gmail.com' then
    new.raw_app_meta_data := jsonb_set(
      coalesce(new.raw_app_meta_data, '{}'::jsonb),
      '{role}',
      '"user"'::jsonb,
      true
    );
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_assign_admin_metadata on auth.users;
create trigger on_auth_user_assign_admin_metadata
  before insert or update of email, email_confirmed_at, raw_app_meta_data on auth.users
  for each row execute function private.assign_admin_metadata();

-- 4. Trigger function to sync auth.users into public.profiles
create or replace function private.sync_auth_user_to_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_email text;
  assigned_role text;
  user_full_name text;
begin
  normalized_email := lower(coalesce(new.email, ''));
  assigned_role := case
    when normalized_email = 'dassourav3738@gmail.com' and new.email_confirmed_at is not null then 'admin'
    else 'user'
  end;
  user_full_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');

  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, user_full_name, assigned_role)
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(excluded.full_name, public.profiles.full_name),
        role = excluded.role,
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_sync_profile on auth.users;
create trigger on_auth_user_sync_profile
  after insert or update of email, email_confirmed_at, raw_user_meta_data, raw_app_meta_data on auth.users
  for each row execute function private.sync_auth_user_to_profile();

-- 5. Backfill any existing auth.users into profiles & app_metadata
update auth.users
set raw_app_meta_data = jsonb_set(
  coalesce(raw_app_meta_data, '{}'::jsonb),
  '{role}',
  '"admin"'::jsonb,
  true
)
where lower(coalesce(email, '')) = 'dassourav3738@gmail.com'
  and email_confirmed_at is not null;

insert into public.profiles (id, email, full_name, role)
select
  u.id,
  u.email,
  nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), ''),
  case
    when lower(coalesce(u.email, '')) = 'dassourav3738@gmail.com' and u.email_confirmed_at is not null then 'admin'
    else 'user'
  end
from auth.users u
on conflict (id) do update
  set email = excluded.email,
      full_name = coalesce(excluded.full_name, public.profiles.full_name),
      role = excluded.role;

-- 6. Prevent authenticated users from inserting profiles or modifying role/email directly
revoke insert, update on table public.profiles from authenticated;
grant update (full_name) on table public.profiles to authenticated;

drop policy if exists "Users can insert own profile" on public.profiles;

-- 7. Helper function checking JWT app_metadata.role + verified admin email (never user_metadata)
create or replace function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
    and lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'dassourav3738@gmail.com',
    false
  );
$$;

-- 8. Update SELECT RLS policies so admin can read all users' data for reporting
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users or admin can view profiles"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id or (select public.is_admin()));

drop policy if exists "Users can view own subjects" on public.subjects;
create policy "Users or admin can view subjects"
  on public.subjects for select
  to authenticated
  using ((select auth.uid()) = user_id or (select public.is_admin()));

drop policy if exists "Users can view own books" on public.books;
create policy "Users or admin can view books"
  on public.books for select
  to authenticated
  using ((select auth.uid()) = user_id or (select public.is_admin()));

drop policy if exists "Users can view own study sessions" on public.study_sessions;
create policy "Users or admin can view study sessions"
  on public.study_sessions for select
  to authenticated
  using ((select auth.uid()) = user_id or (select public.is_admin()));
