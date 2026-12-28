# Apex Moto realtime server

A small authoritative WebSocket server for anonymous guest multiplayer, shared public worlds, private rooms and quick matchmaking.

## Features
- Anonymous guest handshake; no Supabase, email, password, or access token is required for multiplayer.
- Device-scoped guest IDs and sanitized display names; guest identity is not a secure account and does not protect cloud saves.
- Private six-character room codes and public quick-match rooms.
- Server-owned player movement; clients send input only, never trusted positions.
- 20 Hz simulation snapshots, 8-player room cap, bounded inputs and message rate limits.
- 20-second disconnect grace period and seat restoration.
- Health endpoint at `/healthz`.

## Run locally
1. Use Node.js 22 or newer.
2. Set `ALLOWED_ORIGINS` to the exact web origin serving the game. Do not use a wildcard in production.
3. Run `npm ci` then `npm start`.
4. Connect to `ws://localhost:8080`; production must use TLS via `wss://`.

## WebSocket protocol
The first client message must be:
```json
{"type":"guest_join","guestId":"<device UUID v4>","displayName":"Rider"}
```
Then send one of:
- `{"type":"create_room"}`
- `{"type":"join_room","code":"ABC234"}`
- `{"type":"quick_match"}`
- `{"type":"input","input":{"throttle":true,"brake":false,"steer":-0.4,"boost":false}}`
- `{"type":"leave_room"}`

Server events include `authenticated`, `room_joined`, `snapshot`, `left_room`, `pong`, and `error`.

## Deploy
Deploy this directory as a Docker service on a host that supports persistent WebSocket connections. Configure all environment variables in the host dashboard, attach a persistent public HTTPS/WSS endpoint, and set the exact game origin in `ALLOWED_ORIGINS`. Keep credentials out of Git. The server does not require Supabase credentials. Guest IDs are identifiers only, not proof of ownership; do not attach sensitive account data or purchases to them.

## Important production limits
- Room state is currently in memory. Run one server instance until Redis/shared room coordination and regional allocation are implemented. Multiple replicas would otherwise create separate room pools.
- This is a first authoritative movement prototype, not the full Three.js bike physics, collision, race-result or anti-cheat system yet. The server is the source of truth for network position, but more gameplay rules must be ported before competitive races.
- Guest identity is device-local and is not a secure account. Clearing app data or changing devices creates a new guest identity; cross-device recovery and cloud save sync remain separate features.
- Do not accept a client-supplied position, speed, reward, cash, or race result as authoritative.


## Render production setup

Use the repository-root `render.yaml` Blueprint in Render (**New → Blueprint**) and connect this repository. Set `ALLOWED_ORIGINS` in the Render service environment. The service binds to `0.0.0.0:$PORT` and exposes `/healthz`.

After deployment, set `MULTIPLAYER_SERVER_URL` in `supabase-config.js` to the deployed `wss://` URL. The game connects with a device-local guest identity, automatically joins the shared public world, and keeps private invite rooms and quick match optional.

The realtime service is a single-instance prototype with in-memory rooms. Keep one Render instance until shared room coordination and regional routing are implemented.
