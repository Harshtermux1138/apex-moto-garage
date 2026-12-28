drop policy if exists "Only permanent Rider IDs can access saves" on public.garage_saves;
create policy "Only permanent Rider IDs can access saves"
  on public.garage_saves as restrictive for all to authenticated
  using (coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false)
  with check (coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false) = false);
