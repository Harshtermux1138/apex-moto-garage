# Apex Moto realtime server

A small authoritative WebSocket server for anonymous guest multiplayer, shared public worlds, private rooms, and quick matchmaking.

## Features
- Anonymous guest handshake; no Supabase, email, password, or access token is required for multiplayer.
- Device-local 256-bit guest token; the server hashes it into a stable guest player ID.
- Private six-character room codes, public shared-world shards, and quick-match rooms.
- Server-owned player movement; clients send bounded input only, never trusted positions.
- 20 Hz simulation snapshots, 20-player room cap, bounded inputs, and message rate limits.
- 20-second disconnect grace period and seat restoration.
- Health endpoint at `/healthz`.

## Run locally
1. Use Node.js 22 or newer.
2. Set `ALLOWED_ORIGINS` to the exact web origin serving the game. Loopback origins such as `http://localhost:8000` are allowed automatically when no allowlist is configured. Do not use a wildcard in production.
3. Run `npm ci` then `npm start`.
4. Connect to `ws://localhost:8080`; production must use TLS via `wss://`.

## WebSocket protocol
The first client message must be:
```json
{"type":"guest_auth","guestToken":"<43-character base64url guest token>","displayName":"Rider"}
```
Then send one of:
- `{"type":"join_world","worldId":"global"}`
- `{"type":"create_room"}`
- `{"type":"join_room","code":"ABC234"}`
- `{"type":"quick_match"}`
- `{"type":"input","input":{"throttle":true,"brake":false,"steer":-0.4,"boost":false}}`
- `{"type":"leave_room"}`

Server events include `authenticated`, `room_joined`, `snapshot`, `left_room`, `pong`, and `error`.

## Deploy
Deploy this directory as a Docker service on a host that supports persistent WebSocket connections. Configure `ALLOWED_ORIGINS` to the exact game origin and expose a public HTTPS/WSS endpoint. The realtime server does not require Supabase credentials.

## Important production limits
- Guest tokens are device-local bearer credentials. Anyone who obtains a token could impersonate that guest; do not share it. Clearing app data or changing devices creates a new guest identity.
- Guest identity is separate from Rider accounts and cloud saves. Supabase account/cloud-save features remain separate from multiplayer access.
- Room state is currently in memory. Run one server instance until Redis/shared room coordination and regional allocation are implemented. Multiple replicas would otherwise create separate room pools.
- This is a first authoritative movement prototype, not the full Three.js bike physics, collision, race-result, or anti-cheat system yet. Do not accept client-supplied position, speed, reward, cash, or race result as authoritative.

## Render production setup
Use the repository-root `render.yaml` Blueprint in Render (**New → Blueprint**) and set `ALLOWED_ORIGINS` to the game origin. The service binds to `0.0.0.0:$PORT` and exposes `/healthz`.

The game connects using the device-local guest token and automatically joins the shared public world. Private invite rooms and quick match remain optional.
