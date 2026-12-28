export function stepFuel(fuel, { dt = 0, speed = 0, throttle = false, rpmRatio = 0.14, capacity = 18 } = {}) {
  const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
  const step = Math.min(0.05, Math.max(0, finite(dt)));
  const cap = Math.max(0, finite(capacity, 18));
  const current = Math.max(0, Math.min(cap, finite(fuel, cap)));
  const rpm = Math.max(0, Math.min(1, finite(rpmRatio, 0.14)));
  const distanceKm = Math.abs(finite(speed)) * step / 1000;
  const load = throttle ? 0.8 + rpm * 0.6 : 0.35;
  const movingUse = distanceKm * 0.045 * load;
  const idleUse = step * (throttle ? 0.00008 : 0.00012);
  return Math.max(0, Math.min(cap, current - movingUse - idleUse));
}

export function litresNeeded(fuel, capacity = 18) {
  const cap = Math.max(0, Number.isFinite(capacity) ? capacity : 18);
  const current = Math.max(0, Math.min(cap, Number.isFinite(fuel) ? fuel : cap));
  return cap - current;
}
