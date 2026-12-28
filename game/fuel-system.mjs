const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;

export const FUEL_TANK_LITRES = 15;
export const FUEL_PRICE_PER_LITRE = 18;

export function consumeFuel({
  fuelPercent = 100,
  speed = 0,
  throttle = false,
  rpm = 0.2,
  dt = 0,
  tankLitres = FUEL_TANK_LITRES
} = {}) {
  const tank = Math.max(0.1, finite(tankLitres, FUEL_TANK_LITRES));
  const step = clamp(finite(dt), 0, 0.05);
  const fuel = clamp(finite(fuelPercent, 100), 0, 100);
  if (fuel <= 0 || step === 0) return { fuelPercent: fuel, consumedLitres: 0, empty: fuel <= 0 };

  const velocity = Math.abs(finite(speed));
  const revs = clamp(finite(rpm, 0.2), 0, 1);
  const litresPer100Km = 3.8 + revs * 3.2 + (throttle ? 0.8 : 0);
  const movingLitresPerSecond = velocity * 3.6 / 100000 * litresPer100Km;
  const idleLitresPerSecond = 0.00009;
  const consumedLitres = Math.min(tank * fuel / 100, (movingLitresPerSecond + idleLitresPerSecond) * step);
  const nextFuel = clamp(fuel - consumedLitres / tank * 100, 0, 100);
  return { fuelPercent: nextFuel, consumedLitres, empty: nextFuel <= 0.0001 };
}

export function refuel({
  fuelPercent = 100,
  cash = 0,
  tankLitres = FUEL_TANK_LITRES,
  pricePerLitre = FUEL_PRICE_PER_LITRE
} = {}) {
  const tank = Math.max(0.1, finite(tankLitres, FUEL_TANK_LITRES));
  const price = Math.max(0, finite(pricePerLitre, FUEL_PRICE_PER_LITRE));
  const fuel = clamp(finite(fuelPercent, 100), 0, 100);
  const wallet = Math.max(0, finite(cash));
  const needed = tank * (100 - fuel) / 100;
  const litres = price > 0 ? Math.min(needed, wallet / price) : needed;
  const cost = litres * price;
  return {
    fuelPercent: clamp(fuel + litres / tank * 100, 0, 100),
    litres,
    cost,
    remainingCash: Math.max(0, wallet - cost),
    full: fuel + litres / tank * 100 >= 99.999
  };
}
