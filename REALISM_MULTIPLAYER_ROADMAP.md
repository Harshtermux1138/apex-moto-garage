# APEX MOTO GARAGE — Simulator & multiplayer implementation plan

## Implemented foundations
- Shared open world with city, highway, circuit, mountain road, village and town districts.
- Imported GLB rider seated with inverse-kinematics hand and foot placement; rider lean responds to bike lean, speed, braking and wheelie posture.
- Live weather fetched from Open-Meteo, using device geolocation where allowed and Ahmedabad as fallback.
- Rain/snow atmospheric particles, weather-driven fog and lighting.
- Rain/storm makes named road/ground materials visibly smoother; snow/rain reduces acceleration and steering traction in the local bike simulation.
- Existing world module already includes a local day/night palette, street-lamp switching, traffic cars on the fallback city road and weather-aware road roughness.
- Adaptive graphics quality controller added to reduce render pixel ratio and disable shadows when frame time is poor.

## Remaining production work — do not treat as shipped
### Motorcycle simulation
- Replace code-built placeholder bikes with high-quality licensed/owned bike GLBs and model-specific geometry/pivots.
- Add actual wheel/suspension spring travel, front/rear tire contact patches, ABS/traction control options, engine braking, gear/clutch modelling and surface-specific tire curves.
- Add surface splash/puddle decals, tire spray, wet reflections and rain audio. Current wetness is a material-roughness response, not a full water shader or puddle simulation.
- Verify all rider GLB skeletons, hand grips, feet, helmet, gear and animation clips on device.

### World
- Expand AI traffic beyond the existing fallback-city traffic loop and add map-specific traffic routes.
- Add road markings/signs, collision boundaries, pedestrian-safe zones, foliage wind, ambient sound zones and streamed district loading.
- Improve shadows with baked lighting, texture atlases, KTX2/Draco/Meshopt compression, LODs and mobile quality presets.

### Multiplayer architecture
- Supabase is suitable for identity, profiles, garage persistence, private room metadata, invite codes, lobby presence and matchmaking queue records.
- Use a dedicated authoritative game server (Colyseus, Nakama or a custom Node/WebSocket service) for simulation, collision validation, race state and compact player snapshots.
- Use Supabase Realtime Presence/Broadcast for lobby events, not as the source of truth for high-frequency bike physics.
- Room lifecycle: create private room -> secure short invite code -> join by code; quick match -> region/latency queue -> allocate server room; support disconnect/reconnect, server-authoritative start/finish, anti-cheat, rate limits and moderation.
- Start with 4–8 players per room and load-test. Add regional instances near India/Singapore when server hosting and measured latency support it.
- Never put Supabase service-role keys or game-server secrets in browser/Android client code.

## Blocking deployment requirements
Actual multiplayer cannot be honestly marked complete until a dedicated game-server host, server secrets, authentication policy, database migrations, room schema, abuse controls and load testing are configured. This repository update does not create a publicly reachable game server or claim that online players can already join.
