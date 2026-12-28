const isRecord = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const finite = (v, fallback, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const integer = (v, fallback, min, max) => Math.floor(finite(v, fallback, min, max));

export function sanitizeSaveData(raw, defaults, {
  bikeCount = 5,
  tyreCompounds = ["street", "sport", "rain", "winter"],
  dnaProfiles = ["apex", "torque", "stunt", "enduro"],
  fuelCapacity = 18
} = {}) {
  const source = isRecord(raw) ? raw : {};
  const base = isRecord(defaults) ? defaults : {};
  const state = { ...base, ...source };
  state.cash = finite(source.cash, finite(base.cash, 1000, 0, 1e9), 0, 1e9);
  state.xp = finite(source.xp, finite(base.xp, 0, 0, 1e9), 0, 1e9);
  for (const key of ["eng", "dmp", "brk", "ecu", "exhaust", "weight"]) state[key] = integer(source[key], integer(base[key], 1, 1, 10), 1, 10);
  state.bestKmh = finite(source.bestKmh, finite(base.bestKmh, 0, 0, 500), 0, 500);
  state.fuel = finite(source.fuel, finite(base.fuel, fuelCapacity, 0, fuelCapacity), 0, fuelCapacity);

  const maxBike = Math.max(0, integer(bikeCount, 5, 1, 100) - 1);
  state.bike = integer(source.bike, 0, 0, maxBike);
  const ownedSource = Array.isArray(source.owned) ? source.owned : Array.isArray(base.owned) ? base.owned : [0];
  state.owned = [...new Set(ownedSource.map(Number).filter((v) => Number.isInteger(v) && v >= 0 && v <= maxBike))];
  if (!state.owned.includes(0)) state.owned.unshift(0);
  if (!state.owned.includes(state.bike)) state.owned.push(state.bike);

  state.color = integer(source.color, integer(base.color, 0x0ea5e9, 0, 0xffffff), 0, 0xffffff);
  state.paint = source.paint == null ? null : integer(source.paint, state.color, 0, 0xffffff);
  state.dna = dnaProfiles.includes(source.dna) ? source.dna : (dnaProfiles.includes(base.dna) ? base.dna : dnaProfiles[0]);
  state.steerMode = ["buttons", "joystick", "gyro"].includes(source.steerMode) ? source.steerMode : base.steerMode || "buttons";
  state.engineMode = ["recorded", "synth"].includes(source.engineMode) ? source.engineMode : base.engineMode || "recorded";
  state.map = ["winter", "city"].includes(source.map) ? source.map : base.map || "winter";
  state.cityMap = ["frostbay", "los-angeles", "manhattan", "seattle"].includes(source.cityMap)
    ? source.cityMap
    : (["frostbay", "los-angeles", "manhattan", "seattle"].includes(base.cityMap) ? base.cityMap : "frostbay");
  state.tyreCompound = tyreCompounds.includes(source.tyreCompound) ? source.tyreCompound : base.tyreCompound || "street";
  state.muted = typeof source.muted === "boolean" ? source.muted : !!base.muted;

  state.records = {};
  if (isRecord(source.records)) for (const [id, record] of Object.entries(source.records)) {
    if (!isRecord(record)) continue;
    const time = Number(record.time);
    if (!Number.isFinite(time) || time <= 0 || time > 3600) continue;
    const medal = String(record.medal || "").toLowerCase();
    state.records[id] = { time, medal: ["gold", "silver", "bronze"].includes(medal) ? medal : null };
  }
  state.quests = isRecord(source.quests) ? source.quests : {};
  state.usedCodes = Array.isArray(source.usedCodes) ? [...new Set(source.usedCodes.filter((v) => typeof v === "string").map((v) => v.trim()).filter(Boolean).slice(0, 500))] : [];
  state.giftDay = typeof source.giftDay === "string" ? source.giftDay.slice(0, 64) : "";
  state.streak = integer(source.streak, 0, 0, 3650);
  return state;
}
