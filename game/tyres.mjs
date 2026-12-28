export const TYRE_COMPOUNDS = Object.freeze({
  street: Object.freeze({ label: "Street", dry: 1, wet: 0.84, snow: 0.58 }),
  sport: Object.freeze({ label: "Sport", dry: 1.14, wet: 0.76, snow: 0.36 }),
  rain: Object.freeze({ label: "Rain", dry: 0.94, wet: 1.12, snow: 0.64 }),
  winter: Object.freeze({ label: "Winter", dry: 0.82, wet: 0.96, snow: 1.18 })
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function getTyreGrip({ compound = "street", weather = "clear", precipitation = 0 } = {}) {
  const selected = TYRE_COMPOUNDS[compound] || TYRE_COMPOUNDS.street;
  if (weather === "snow") return selected.snow;
  if (weather !== "rain" && weather !== "storm") return selected.dry;
  // Open-Meteo precipitation is in mm. Interpolate from a damp road to a
  // heavily wet road rather than treating drizzle and a downpour identically.
  const wetness = clamp(0.45 + Math.max(0, Number.isFinite(precipitation) ? precipitation : 0) * 0.075, 0.45, 0.9);
  return selected.dry + (selected.wet - selected.dry) * wetness;
}
