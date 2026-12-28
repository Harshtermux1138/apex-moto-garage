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

// Limit requested cornering to the tyre's available lateral grip. The limit is
// expressed as yaw rate so it remains stable across low and high road speeds.
export function limitCorneringYawRate({
  speed = 0,
  yawRate = 0,
  grip = 1,
  gravity = 9.81,
  maxLean = 0.82,
  longitudinalAcceleration = 0
} = {}) {
  const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
  const velocity = Math.max(0, Math.abs(finite(speed, 0)));
  const requested = finite(yawRate, 0);
  const g = Math.max(1, Math.abs(finite(gravity, 9.81)));
  const tyreGrip = Math.max(0.1, Math.min(1.5, finite(grip, 1)));
  const leanLimit = Math.max(0, Math.min(1.2, Math.abs(finite(maxLean, 0.82))));
  // Braking and drive force consume part of the tyre's shared friction budget.
  const totalGrip = g * tyreGrip;
  const longitudinalDemand = Math.min(totalGrip, Math.abs(finite(longitudinalAcceleration, 0)));
  const frictionCircleLateralLimit = Math.sqrt(Math.max(0, totalGrip * totalGrip - longitudinalDemand * longitudinalDemand));
  const lateralLimit = Math.min(g * Math.tan(leanLimit), frictionCircleLateralLimit);
  const maxYawRate = lateralLimit / Math.max(2.5, velocity);
  return Math.max(-maxYawRate, Math.min(maxYawRate, requested));
}
