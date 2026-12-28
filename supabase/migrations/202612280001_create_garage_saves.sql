create table if not exists public.garage_saves (
  player_id text primary key,
  cash bigint not null default 1000,
  eng_level integer not null default 1,
  dmp_level integer not null default 1,
  best_kmh integer not null default 0,
  updated_at timestamptz default now(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  save_data jsonb not null default '{}'::jsonb
);

alter table public.garage_saves enable row level security;

drop policy if exists "Riders can read own garage save" on public.garage_saves;
create policy "Riders can read own garage save"
  on public.garage_saves for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Riders can insert own garage save" on public.garage_saves;
create policy "Riders can insert own garage save"
  on public.garage_saves for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Riders can update own garage save" on public.garage_saves;
create policy "Riders can update own garage save"
  on public.garage_saves for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Only permanent Rider IDs can access saves" on public.garage_saves;
create policy "Only permanent Rider IDs can access saves"
  on public.garage_saves as restrictive for all to authenticated
  using (coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false)
  with check (coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false);
