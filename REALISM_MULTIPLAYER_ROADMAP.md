# Apex Moto — realism and online roadmap

## Current foundation

- Three.js browser/Android game with a shared open world and imported GLB districts.
- Multiple motorcycle GLBs and a GLB human rider fitted to bike-specific seating poses.
- Rider lean/posture now responds to the local bike simulation.
- Live local weather is being added in this branch using Open-Meteo current conditions. It uses device location when permission is granted and Ahmedabad as the fallback.

## Build order

### 1. Living atmosphere (current phase)
- Real local conditions: clear, cloud, rain, snow and thunderstorm.
- Atmospheric fog, directional-light mood and lightweight rain/snow particles.
- Next: wet-road shader/material response, puddles/splashes, wind-reactive foliage, lightning audio, day/night sun path and seasonal presets.
- Weather should be a gameplay modifier only after the visual system is stable; slippery grip should be configurable and fair.

### 2. Motorcycle and rider realism
- Replace placeholder bikes with licensed/owned high-quality GLBs with correct scale, pivots, suspension travel, wheel colliders and LODs.
- Rider model needs a consistent skeleton/rig, helmet and gear variants, hand/foot contact points, idle/turn/brake/lean/wheelie/crash animations.
- Improve physics with tire grip, front/rear braking, suspension, weight transfer, engine braking, gear ratios and surface-specific traction.
- Record real reference audio or use properly licensed engine/exhaust/road/wind samples.

### 3. World quality and performance
- Add map-specific traffic lanes, AI traffic, pedestrians only where safe, road signs, road markings, collision meshes and streaming boundaries.
- Use baked lighting/texture atlases, compressed KTX2 textures, Draco/Meshopt GLBs, LODs, instancing and mobile quality presets.
- Add a low-end Android mode and monitor frame time, memory and asset loading.

### 4. Online multiplayer
- Supabase should handle accounts, profiles, garage saves, room discovery, invite codes and lobby presence.
- Use Realtime Presence for low-frequency online/room membership and Broadcast for lobby events; do not send every bike transform through Presence.
- A separate authoritative realtime game server (for example a dedicated Colyseus/Nakama/Node service) should simulate/validate player movement and relay compact snapshots. Clients should interpolate remote riders and use prediction/reconciliation locally.
- Room flow: create private room -> short random invite code -> join by code; quick match -> region/skill/latency queue -> server allocates a room. Support reconnect, host migration policy, player cap, race start/finish and moderation.
- Do not expose Supabase service-role/secret keys in the game client. Enforce room membership server-side and rate-limit join attempts.
- Start with 4–8 riders per room, then load-test before increasing capacity. Regional game servers should be added only when measured latency and concurrency justify them.

### 5. Release quality
- Add automated smoke checks for module imports, GLB availability, map loading and mobile viewport.
- Test on low-, mid- and high-range Android devices; test slow networks and offline launch.
- Keep a known-good main build and ship features behind switches until multiplayer/weather are proven.

## Important constraints

- Weather is real-world weather data, not a promise that the 3D map geometry changes to match the user's exact local surroundings.
- Weather provider data is fetched periodically; it is not a frame-by-frame simulation.
- Multiplayer is not implemented by the weather foundation branch. It needs account/authorization decisions and a dedicated realtime game-server design before it is safe to expose to players.
