drop policy if exists "Riders can read own garage save" on public.garage_saves;
create policy "Riders can read own garage save"
  on public.garage_saves for select to authenticated
  using (
    coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false
    and (select auth.uid()) = user_id
  );

drop policy if exists "Riders can insert own garage save" on public.garage_saves;
create policy "Riders can insert own garage save"
  on public.garage_saves for insert to authenticated
  with check (
    coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false
    and (select auth.uid()) = user_id
  );

drop policy if exists "Riders can update own garage save" on public.garage_saves;
create policy "Riders can update own garage save"
  on public.garage_saves for update to authenticated
  using (
    coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false
    and (select auth.uid()) = user_id
  )
  with check (
    coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false
    and (select auth.uid()) = user_id
  );
