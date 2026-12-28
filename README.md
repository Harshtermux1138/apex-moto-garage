# Apex Moto

3D motorcycle riding game for the browser and Android, built with Three.js.

- 3 race routes with medals and best times
- Quests, daily gift streak, garage, paint and DNA profiles
- Buttons, joystick or tilt steering

Run locally: `python3 -m http.server`, then open http://localhost:8000

## Supabase setup

Apply the SQL migration in `supabase/migrations/202612280001_create_garage_saves.sql` to the linked Supabase project before deploying Rider cloud saves. Deploy `supabase/functions/rider-account` and set `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_ANON_KEY` for the function environment. Set `ALLOWED_ORIGINS` to a comma-separated origin allowlist in production; local loopback origins are allowed by default when it is unset.
