-- Historical policy: intended to exclude anonymous Supabase Auth sessions.
-- Kept permissive here to reflect the original deployed migration; the following
-- hardening migration changes this policy to RESTRICTIVE.
drop policy if exists "Only permanent Rider IDs can access saves" on public.garage_saves;
create policy "Only permanent Rider IDs can access saves"
  on public.garage_saves for all to authenticated
  using (((select auth.jwt() ->> 'is_anonymous'))::boolean is false)
  with check (((select auth.jwt() ->> 'is_anonymous'))::boolean is false);
