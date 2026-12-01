-- Create public.profiles table to mirror auth.users for the Admin Portal & User Profile
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null unique,
  role text not null default 'user' check (role in ('user', 'admin')),
  phone text not null default '',
  location text not null default '',
  bio text not null default '',
  total_scans integer not null default 0,
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Index for email lookups and sorting by join date
create index if not exists profiles_joined_at_idx on public.profiles (joined_at desc);

-- Enable Row Level Security
alter table public.profiles enable row level security;

-- Helper function to check admin role without RLS recursion
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- RLS Policies
-- 1. Users can read their own profile; admins can read all profiles
create policy "Users can view own profile or admins view all"
  on public.profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = id
    or public.is_admin()
  );

-- 2. Users can insert their own profile (forced to 'user' role)
create policy "Users can insert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (
    (select auth.uid()) = id
    and role = 'user'
  );

-- 3. Users can update their own profile (cannot escalate role); admins can update any profile
create policy "Users can update own profile or admins update any"
  on public.profiles
  for update
  to authenticated
  using (
    (select auth.uid()) = id
    or public.is_admin()
  )
  with check (
    public.is_admin()
    or (
      (select auth.uid()) = id
      and role = (select p.role from public.profiles p where p.id = (select auth.uid()))
    )
  );

-- 4. Only admins can delete profiles
create policy "Admins can delete profiles"
  on public.profiles
  for delete
  to authenticated
  using (
    public.is_admin()
  );

-- Trigger to automatically create a profile row whenever a new user signs up in auth.users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, email, role, joined_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.email, ''),
    'user',
    coalesce(new.created_at, now())
  )
  on conflict (id) do update
    set email = excluded.email,
        name = case
          when public.profiles.name = '' then excluded.name
          else public.profiles.name
        end;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Backfill any existing auth.users into public.profiles
insert into public.profiles (id, name, email, role, joined_at)
select
  u.id,
  coalesce(u.raw_user_meta_data ->> 'name', split_part(coalesce(u.email, ''), '@', 1)),
  coalesce(u.email, ''),
  'user',
  coalesce(u.created_at, now())
from auth.users u
where u.email is not null
on conflict (id) do nothing;
