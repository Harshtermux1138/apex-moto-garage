# Apex Moto realtime server

An authoritative WebSocket server for shared open-world sessions, private rooms and quick matchmaking.

## Features
- Supabase Auth verification through the Auth `/user` endpoint using a publishable key and the player's access token.
- Shared open-world sessions with automatic shard allocation (8 riders per shard by default).
- Private six-character room codes and public quick-match rooms.
- Server-owned player movement; clients send input only, never trusted positions.
- 20 Hz simulation snapshots, 8-player room cap, bounded inputs and message rate limits.
- 20-second disconnect grace period and seat restoration.
- Health endpoint at `/healthz`.

## Run locally
1. Use Node.js 22 or newer.
2. Copy `.env.example` to `.env` and set the Supabase URL and publishable key.
3. Set `ALLOWED_ORIGINS` to the exact web origin serving the game. Do not use a wildcard in production.
4. Run `npm ci` then `npm start`.
5. Connect to `ws://localhost:8080`; production must use TLS via `wss://`.

## WebSocket protocol
The first client message must be:
```json
{"type":"auth","accessToken":"<Supabase access token>","displayName":"Rider"}
```
Then send one of:
- `{"type":"create_room"}`
- `{"type":"join_room","code":"ABC234"}`
- `{"type":"quick_match"}`
- `{"type":"join_world","worldId":"global"}`
- `{"type":"input","input":{"throttle":true,"brake":false,"steer":-0.4,"boost":false}}`
- `{"type":"leave_room"}`

Server events include `authenticated`, `room_joined`, `snapshot`, `left_room`, `pong`, and `error`.

## Deploy
Deploy this directory as a Docker service on a host that supports persistent WebSocket connections. Configure all environment variables in the host dashboard, attach a persistent public HTTPS/WSS endpoint, and set the exact game origin in `ALLOWED_ORIGINS`. Keep credentials out of Git. The Supabase publishable key is designed for client use; this server never needs the service-role/secret key.

## Important production limits
- Room state is currently in memory. Run one server instance until Redis/shared room coordination and regional allocation are implemented. Multiple replicas would otherwise create separate room pools.
- This is a first authoritative movement prototype, not the full Three.js bike physics, collision, race-result or anti-cheat system yet. The server is the source of truth for network position, but more gameplay rules must be ported before competitive races.
- A real account sign-in UI and browser client wiring are the next integration step. Until the server is deployed and the client has an authenticated Supabase session, multiplayer is not available in the game.
- Do not accept a client-supplied position, speed, reward, cash, or race result as authoritative.


## Render production setup

Use the repository-root `render.yaml` Blueprint in Render (**New → Blueprint**) and connect this repository. Set `SUPABASE_PUBLISHABLE_KEY` and `ALLOWED_ORIGINS` in the Render service environment. The service binds to `0.0.0.0:$PORT` and exposes `/healthz`.

After deployment, set `MULTIPLAYER_SERVER_URL` in `supabase-config.js` to the deployed `wss://` URL. The game includes Supabase email/password sign-in, account creation, private invite rooms, quick match, room membership, and remote rider visuals.

Open-world shards are currently held in memory on one server instance. Empty world shards remain available while the process is running, but a Render restart clears them. Keep one Render instance until Redis/shared room coordination and regional routing are implemented. Shards are separate instances of the same map; players are grouped into the same shard until its player cap is reached.
