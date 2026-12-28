export const TYRE_COMPOUNDS = Object.freeze({
  street: Object.freeze({ label: "Street", dry: 1, wet: 0.84, snow: 0.58 }),
  sport: Object.freeze({ label: "Sport", dry: 1.14, wet: 0.76, snow: 0.36 }),
  rain: Object.freeze({ label: "Rain", dry: 0.94, wet: 1.12, snow: 0.64 }),
  winter: Object.freeze({ label: "Winter", dry: 0.82, wet: 0.96, snow: 1.18 })
});

export function getTyreGrip({ compound = "street", weather = "clear" } = {}) {
  const selected = TYRE_COMPOUNDS[compound] || TYRE_COMPOUNDS.street;
  const surface = weather === "snow" ? "snow"
    : weather === "rain" || weather === "storm" ? "wet" : "dry";
  return selected[surface];
}
