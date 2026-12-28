// Player steering and gearing setup. Values of 50 / 0 leave the bike as stock.
const clamp = (v, fallback, min, max) => (Number.isFinite(Number(v)) && v !== null ? Math.min(max, Math.max(min, Math.round(Number(v)))) : fallback);

export const HANDLING_PRESETS = {
  balanced: { name: "Balanced", desc: "The stock feel.", lean: 50, tap: 50, stability: 50 },
  sharp: { name: "Corner Carver", desc: "Quick to tip in, for tight bends.", lean: 80, tap: 78, stability: 30 },
  relaxed: { name: "Long Haul", desc: "Smooth and calm for long roads.", lean: 35, tap: 35, stability: 70 },
  heavy: { name: "Big Iron", desc: "Slow, weighty and planted.", lean: 20, tap: 30, stability: 85 }
};

export function cleanHandling(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  return { lean: clamp(s.lean, 50, 0, 100), tap: clamp(s.tap, 50, 0, 100), stability: clamp(s.stability, 50, 0, 100) };
}

export const cleanGearing = (raw) => clamp(raw, 0, -10, 10);

// Stronger taps turn harder; stability calms steering as speed rises.
export function steerScale(handling, speed = 0) {
  const { tap, stability } = cleanHandling(handling);
  const fast = Math.min(1, Math.abs(speed) / 50);
  return (1 + (tap - 50) / 200) * (1 - ((stability - 50) / 200) * fast);
}

export const leanRate = (handling) => 7 * (1 + (cleanHandling(handling).lean - 50) / 90);

// Positive = taller gearing (more top speed), negative = shorter (more pull).
export function gearingScale(gearing) {
  const g = cleanGearing(gearing);
  return { speed: 1 + g * 0.008, accel: 1 - g * 0.01 };
}
