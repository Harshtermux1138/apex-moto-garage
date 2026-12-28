# Free asset sourcing and licence register

Apex Moto Garage prioritises original procedural geometry and third-party assets with explicit commercial-use permission. Do not import an asset until its individual download page and licence have been checked and recorded here.

## Approved CC0 / public-domain candidate libraries

These libraries publish CC0 assets suitable for personal and commercial projects. Check the licence attached to each individual asset before import.

- **Kenney** — modular road pieces, racing track tiles, city buildings, nature props, traffic and UI: https://kenney.nl/assets
- **Quaternius** — modular environments, vegetation, vehicles and character packs: https://quaternius.com/ and https://quaternius.com/license.html
- **Poly Haven** — HDRIs, PBR materials and selected 3D models; CC0: https://polyhaven.com/license
- **ambientCG** — PBR surface materials and textures; CC0: https://ambientcg.com/license
- **3D Valley CC0 library** — searchable game-ready models, textures, HDRIs, skyboxes and sound effects: https://3dvalley.com/library

## Asset integration rules

1. Prefer GLB/GLTF, KTX2 or compressed audio suitable for mobile delivery.
2. Keep large world packs streamed by district; do not preload every district on low-memory Android devices.
3. Record creator, source URL, exact licence, modifications and local file path for every imported asset.
4. Do not use assets marked editorial-only, non-commercial, no-derivatives, or with unclear redistribution rights.
5. Do not hotlink runtime game assets from third-party websites. Bundle optimised copies in the repository or a controlled asset bucket.
6. Do not replace existing motorcycle/rider models until their provenance and licence are confirmed.

## First implementation

The race-circuit additions in `game/track-assets.js` are original procedural geometry written for Apex Moto Garage; they have no third-party asset dependency.
