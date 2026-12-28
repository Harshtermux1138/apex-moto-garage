# Free asset sourcing and licence register

Apex Moto Garage prioritises original procedural assets and third-party files with explicit rights for commercial games. A library being free to download does not automatically mean every file is CC0.

## Preferred CC0 sources

- **Poly Haven** — photorealistic PBR materials, HDRIs and selected models. Its assets are CC0: https://polyhaven.com/license
- **ambientCG** — photorealistic ground, asphalt, concrete, gravel, foliage and other PBR materials. Its assets are CC0: https://ambientcg.com/license
- **Kenney** — modular road, city, nature, vehicle-prop, UI and audio packs. Verify the licence shown on each individual pack page; many are CC0: https://kenney.nl/assets
- **CGBookcase** — PBR texture library; verify the licence on the individual download: https://www.cgbookcase.com/

## Conditional sources — check before every import

- **Quaternius** — current Quaternius Asset License (QAL) permits use in finished commercial products but restricts redistribution of the raw asset files as standalone assets. Older pack pages may still mention CC0. Do not assume every pack is CC0; preserve the exact pack's licence and avoid importing raw files into this public source repository unless redistribution rights are confirmed: https://quaternius.com/license.html
- **Poly Pizza / Sketchfab / OpenGameArt** — licences vary by individual asset. Accept only CC0 or a compatible commercial licence with attribution that can be satisfied. Reject NC, editorial-only, unclear or incompatible SA terms.

## Asset integration rules

1. Prefer GLB/GLTF, KTX2 and compressed audio; optimise textures and meshes for mobile.
2. Stream large world districts and use LODs; do not preload every district on low-memory Android devices.
3. Record creator, source URL, exact licence, acquisition date, modifications and local file path for every imported asset.
4. Never use editorial-only, non-commercial, no-derivatives or unclear-licence content.
5. Do not hotlink runtime assets from third-party websites. Bundle optimised copies in the repository or a controlled asset bucket.
6. Do not replace motorcycle/rider hero models until provenance and licence are confirmed.

## Original procedural assets already in the game

- `game/track-assets.js`: original race-circuit kerbs, pit lane, barriers, gantry, grandstand, garages, lights and safety props.
- `game/environment-realism.js`: original terrain, tree, shrub, rock, grass, roadside marker and route-sign geometry plus procedural terrain material.

These files contain no third-party meshes or textures. Candidate libraries above are sources for future imported PBR materials, HDRIs and detailed assets after per-file licence review.
