create table if not exists public.garage_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  player_id uuid,
  cash bigint not null default 0,
  eng_level integer not null default 1,
  dmp_level integer not null default 1,
  best_kmh bigint not null default 0,
  save_data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.garage_saves enable row level security;

drop policy if exists "garage_saves_select_own" on public.garage_saves;
create policy "garage_saves_select_own"
  on public.garage_saves for select
  using ((select auth.uid()) = user_id);

drop policy if exists "garage_saves_insert_own" on public.garage_saves;
create policy "garage_saves_insert_own"
  on public.garage_saves for insert
  with check ((select auth.uid()) = user_id);

drop policy if exists "garage_saves_update_own" on public.garage_saves;
create policy "garage_saves_update_own"
  on public.garage_saves for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
