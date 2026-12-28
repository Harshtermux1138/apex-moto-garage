// Estimate motorcycle body lean from lateral acceleration while cornering.
// This is a stable visual/handling approximation, not a full rigid-body tyre solver.
export function calculateLeanAngle({
  speed = 0,
  yawRate = 0,
  gravity = 9.81,
  maxLean = 0.82
} = {}) {
  const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
  const velocity = finite(speed, 0);
  const turnRate = finite(yawRate, 0);
  const g = Math.max(1, Math.abs(finite(gravity, 9.81)));
  const limit = Math.min(1.2, Math.max(0, Math.abs(finite(maxLean, 0.82))));
  const lateralAcceleration = velocity * turnRate;
  return Math.max(-limit, Math.min(limit, Math.atan2(lateralAcceleration, g)));
}
