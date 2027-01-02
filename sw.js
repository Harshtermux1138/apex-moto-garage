const CACHE = "apex-moto-v130";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./manifest.json",
  "./privacy.html",
  "./supabase-config.js",
  "./world.js",
  "./game/procedural-city.mjs",
  "./game/city-batch.mjs", "./game/map-edge.mjs", "./game/bike-fit.mjs", "./game/bike-list.mjs", "./game/skid-marks.mjs", "./game/tyre-smoke.mjs", "./game/weather-cycle.mjs", "./game/roadside.mjs", "./game/view-detail.mjs", "./game/effects.mjs", "./game/earnings.mjs", "./game/ground-marks.mjs", "./game/race-tracks.mjs", "./assets/lobby-bg.jpg",
  "./game/explore.mjs",
  "./game/layout-editor.mjs",
  "./glbs/los-angeles-minimap.png",
  "./game/city-asset-dressing.mjs",
  "./game/races.js",
  "./game/race-ai.mjs",
  "./game/day-night.mjs",
  "./game/stunts.js",
  "./game/phone-gps.js",
  "./game/quests.js",
  "./game/models.js",
  "./game/winter.js",
  "./game/handling.mjs",
  "./game/rescue.mjs",
  "./game/hud-menu.mjs",
  "./game/garage-room.mjs",
  "./game/look.mjs",
  "./game/snow-trees.mjs",
  "./game/weather.js",
  "./game/realism.js",
  "./game/bike-physics.mjs",
  "./game/input-state.mjs",
  "./game/suspension.mjs",
  "./game/motorcycle-dynamics.mjs",
  "./game/drivetrain.mjs",
  "./game/tyres.mjs",
  "./game/fuel-system.mjs",
  "./game/save-sanitizer.mjs",
  "./game/traffic-ai.mjs",
  "./game/track-assets.js",
  "./game/environment-realism.js",
  "./game/surface-materials.js",
  "./game/multiplayer-client.mjs",
  "./game/rider-account.mjs",
  "./game/online-system.mjs",
  "./game/rider-glb.js",
  "./game/sound.js", "./game/crash.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(async (cache) => {
    const results = await Promise.allSettled(ASSETS.map((asset) => cache.add(asset)));
    const failed = results.map((result, index) => result.status === "rejected" ? ASSETS[index] : null).filter(Boolean);
    if (failed.length) console.warn("Apex Moto: some offline assets could not be cached", failed);
    // Do not download the 24 MB city a second time during service-worker
    // installation. The game's normal GLB request is cached by the fetch handler
    // below, so the first visit downloads it once and later launches reuse it.
  }));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

function save(req, res) {
  if (res.ok) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
  }
  return res;
}

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin === self.location.origin && url.pathname.endsWith(".glb")) {
    // Big model files: serve the saved copy (bump CACHE to replace one)
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => save(e.request, res))));
  } else if (url.origin === self.location.origin) {
    // Network first so new deploys show up; cache is the offline fallback
    e.respondWith(
      fetch(e.request).then((res) => save(e.request, res)).catch(() => caches.match(e.request))
    );
  } else if (url.hostname === "cdn.jsdelivr.net") {
    // Versioned files never change
    e.respondWith(
      caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => save(e.request, res)))
    );
  }
});
