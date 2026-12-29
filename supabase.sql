-- Defa416 cloud sync. Run in a dedicated Supabase project.
-- Only an authenticated user can read/write their own record.
begin;
create table if not exists public.defa416_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 0 check (revision >= 0),
  state jsonb not null default '{}'::jsonb
    check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 6000000),
  updated_at timestamptz not null default now()
);
alter table public.defa416_progress enable row level security;
revoke all on public.defa416_progress from public, anon, authenticated;
grant select, insert, update on public.defa416_progress to authenticated;
create policy "defa416 select own" on public.defa416_progress for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "defa416 insert own" on public.defa416_progress for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "defa416 update own" on public.defa416_progress for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
commit;
