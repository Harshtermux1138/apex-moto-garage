import * as THREE from "three";
import { weatherAt } from "./weather-cycle.mjs";

const FALLBACK = { latitude: 23.0225, longitude: 72.5714, label: "Ahmedabad" };
const REFRESH_MS = 15 * 60 * 1000;

function describe(code) {
  if (code === 0) return { kind: "clear", label: "Clear sky", icon: "☀", fog: 0x8fb8d8, exposure: 1.08 };
  if ([1, 2].includes(code)) return { kind: "cloud", label: "Partly cloudy", icon: "⛅", fog: 0x8296a8, exposure: 0.98 };
  if (code === 3 || [45, 48].includes(code)) return { kind: "cloud", label: "Overcast", icon: "☁", fog: 0x77838e, exposure: 0.88 };
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { kind: "rain", label: "Rain", icon: "🌧", fog: 0x586b7a, exposure: 0.78 };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { kind: "snow", label: "Snow", icon: "❄", fog: 0xaab9c8, exposure: 0.9 };
  if ([95, 96, 99].includes(code)) return { kind: "storm", label: "Thunderstorm", icon: "⛈", fog: 0x3f4b5b, exposure: 0.7 };
  return { kind: "cloud", label: "Changing skies", icon: "☁", fog: 0x8296a8, exposure: 0.95 };
}

export function createWeatherSystem({ scene, dirLight, renderer, isWinter = false, fixed = false, clearSky = false, onCondition = () => {} }) {
  const count = Math.min(1100, Math.max(320, Math.floor((innerWidth * innerHeight) / 1800)));
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 70;
    positions[i * 3 + 1] = Math.random() * 34;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 70;
    speeds[i] = 9 + Math.random() * 13;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xeaf5ff, size: 0.12, transparent: true, opacity: 0.0,
    depthWrite: false, sizeAttenuation: true
  });
  const particles = new THREE.Points(geometry, material);
  particles.frustumCulled = false;
  scene.add(particles);

  const chip = document.createElement("div");
  chip.id = "liveWeather";
  Object.assign(chip.style, {
    position: "fixed", top: "max(12px, env(safe-area-inset-top))", right: "12px",
    zIndex: "25", padding: "7px 11px", borderRadius: "18px",
    color: "#f8fafc", background: "rgba(8,15,25,.68)",
    border: "1px solid rgba(255,255,255,.18)", backdropFilter: "blur(10px)",
    font: "600 11px/1.25 system-ui,sans-serif", letterSpacing: ".02em",
    pointerEvents: "none", textShadow: "0 1px 3px #000"
  });
  chip.textContent = "LOCAL WEATHER · CONNECTING";
  document.body.appendChild(chip);

  const baseFog = scene.fog?.color?.clone() || new THREE.Color(0x132238);
  const surfaceMaterials = new Map();
  function collectSurfaceMaterials() {
    scene.traverse((object) => {
      if (!object.isMesh || !object.material) return;
      const name = (object.name || "").toLowerCase();
      if (!/(road|asphalt|ground|street|snow|terrain)/.test(name)) return;
      for (const surface of (Array.isArray(object.material) ? object.material : [object.material])) {
        if (!surfaceMaterials.has(surface)) surfaceMaterials.set(surface, { roughness: surface.roughness, metalness: surface.metalness });
      }
    });
  }
  collectSurfaceMaterials();
  const baseBackground = scene.background?.clone?.() || new THREE.Color(0x0b1526);
  const baseLight = dirLight.color.clone();
  const baseIntensity = dirLight.intensity;
  const baseExposure = renderer.toneMappingExposure;
  let condition = describe(2), lastFetch = 0, elapsed = 0, flash = 0;
  let weatherLocation = "Ahmedabad", temperature = null, wind = 0, precipitation = 0;

  function setCondition(next) {
    condition = next;
    collectSurfaceMaterials();
    try { onCondition(next); } catch (error) { console.warn("Weather integration failed:", error?.message); }
    for (const [surface, original] of surfaceMaterials) {
      if (next.kind === "rain" || next.kind === "storm") {
        surface.roughness = Math.min(original.roughness ?? 0.8, 0.28);
        if (surface.metalness !== undefined) surface.metalness = Math.min(0.22, (original.metalness ?? 0) + 0.08);
      } else {
        surface.roughness = original.roughness;
        if (surface.metalness !== undefined) surface.metalness = original.metalness;
      }
      surface.needsUpdate = true;
    }
    material.opacity = ["rain", "storm"].includes(next.kind) ? 0.72 : next.kind === "snow" ? 0.85 : 0;
    material.size = next.kind === "snow" ? 0.2 : 0.105;
    material.color.set(next.kind === "snow" ? 0xffffff : 0xb9d9ef);
    if (fixed) {
      // the winter world sets its own sky and light; only add light flurries
      material.opacity = 0.8; material.size = 0.13; material.color.set(0xffffff);
      chip.textContent = "WINTER PASS · ❄ LIGHT SNOW · -3°";
      if (clearSky) {
        const rain = next.kind === "rain";
        material.opacity = rain ? 0.72 : 0; material.size = 0.105; material.color.set(0xb9d9ef);
        chip.textContent = rain ? "DOWNTOWN · 🌧 RAIN" : next.kind === "cloud" ? "DOWNTOWN · ☁ CLOUDY" : "DOWNTOWN · ☀ CLEAR DAY";
      }
      return;
    }
    if (scene.fog) {
      scene.fog.color.copy(baseFog).lerp(new THREE.Color(next.fog), 0.48);
      // Winter maps use a texture background; only mutate a Color background.
      if (scene.background?.isColor) scene.background.setHex(next.fog);
    }
    const dim = next.kind === "storm" ? 0.42 : next.kind === "rain" ? 0.66 : next.kind === "cloud" ? 0.84 : 1;
    dirLight.intensity = baseIntensity * dim;
    dirLight.color.copy(baseLight).lerp(new THREE.Color(next.kind === "snow" ? 0xd9eaff : 0xc7d9eb), 0.22);
    renderer.toneMappingExposure = Math.min(baseExposure, next.exposure);
    chip.textContent = `LOCAL · ${next.icon} ${next.label.toUpperCase()} · ${temperature === null ? "--°" : Math.round(temperature) + "°"} · ${weatherLocation}`;
  }

  async function refresh() {
    if (fixed) return;
    const now = Date.now();
    if (now - lastFetch < REFRESH_MS) return;
    lastFetch = now;
    let point = FALLBACK;
    if (navigator.geolocation) {
      try {
        const pos = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 4500, maximumAge: 30 * 60 * 1000 }));
        point = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, label: "Your area" };
      } catch { /* use the Ahmedabad fallback */ }
    }
    try {
      const url = new URL("https://api.open-meteo.com/v1/forecast");
      url.search = new URLSearchParams({
        latitude: String(point.latitude), longitude: String(point.longitude),
        current: "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
        timezone: "auto"
      }).toString();
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error("Weather service unavailable");
      const data = await response.json();
      const current = data.current;
      temperature = current.temperature_2m;
      wind = current.wind_speed_10m || 0;
      precipitation = Math.max(0, Number(current.precipitation) || 0);
      weatherLocation = point.label;
      setCondition({ ...describe(current.weather_code), precipitation });
      chip.title = `Humidity ${current.relative_humidity_2m}% · Wind ${Math.round(wind)} km/h · Precipitation ${current.precipitation} mm`;
    } catch {
      chip.textContent = "LOCAL WEATHER · OFFLINE";
    }
  }

  if (fixed) setCondition(clearSky ? { kind: "clear", label: "Clear day" } : { kind: "cloud", flakes: true, label: "Light snow" });
  refresh();
  const interval = setInterval(refresh, REFRESH_MS);

  function update(dt, playerPosition) {
    elapsed += dt;
    if (fixed && clearSky) {
      const kind = weatherAt(elapsed);
      if (kind !== condition.kind) setCondition({ kind, precipitation: kind === "rain" ? 2 : 0 });
    }
    particles.position.set(playerPosition.x, playerPosition.y + 5, playerPosition.z);
    if (condition.flakes || condition.kind === "rain" || condition.kind === "storm" || condition.kind === "snow") {
      const attr = geometry.attributes.position;
      const rain = condition.kind !== "snow" && !condition.flakes;
      for (let i = 0; i < count; i++) {
        let y = attr.getY(i) - speeds[i] * dt * (rain ? 2.8 : 0.35);
        let x = attr.getX(i) - (rain ? wind * 0.018 * dt : Math.sin(elapsed + i) * 0.012);
        let z = attr.getZ(i) + (rain ? wind * 0.009 * dt : 0);
        if (y < -4) { y = 28 + Math.random() * 8; x = (Math.random() - 0.5) * 70; z = (Math.random() - 0.5) * 70; }
        attr.setXYZ(i, x, y, z);
      }
      attr.needsUpdate = true;
    }
    if (condition.kind === "storm") {
      flash = Math.max(0, flash - dt);
      if (flash <= 0 && Math.random() < dt * 0.035) {
        flash = 0.12;
        renderer.toneMappingExposure = Math.min(1.65, condition.exposure + 0.55);
      } else if (flash === 0) renderer.toneMappingExposure = condition.exposure;
    }
  }

  function dispose() {
    clearInterval(interval);
    scene.remove(particles);
    geometry.dispose(); material.dispose();
    chip.remove();
    if (scene.fog) scene.fog.color.copy(baseFog);
    if (scene.background?.copy) scene.background.copy(baseBackground);
    for (const [surface, original] of surfaceMaterials) { surface.roughness = original.roughness; if (surface.metalness !== undefined) surface.metalness = original.metalness; }
    dirLight.color.copy(baseLight); dirLight.intensity = baseIntensity;
    renderer.toneMappingExposure = baseExposure;
  }

  return { update, refresh, dispose, get state() { return { ...condition, temperature, wind, precipitation, location: weatherLocation }; } };
}
