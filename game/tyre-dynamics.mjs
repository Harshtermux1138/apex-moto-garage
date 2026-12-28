// Shared tyre friction budget for drive force and cornering load.
// This is a grip-limited traction-control layer; independent wheel angular
// velocities and measured slip sensors are future work.
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function stepTyreDynamics({
  driveAcceleration = 0,
  grip = 1,
  lateralAcceleration = 0,
  tractionControl = true
} = {}) {
  const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
  const demand = Math.max(0, finite(driveAcceleration));
  const tyreGrip = clamp(finite(grip, 1), 0.1, 1.5);
  const totalGrip = 9.81 * tyreGrip;
  const lateralDemand = clamp(Math.abs(finite(lateralAcceleration)), 0, totalGrip);
  const longitudinalCapacity = Math.sqrt(Math.max(0, totalGrip * totalGrip - lateralDemand * lateralDemand));
  const slipRatio = demand > 0 ? clamp((demand - longitudinalCapacity) / Math.max(demand, 0.1), 0, 1) : 0;
  const intervention = tractionControl && slipRatio > 0.025;
  return {
    driveAcceleration: tractionControl ? Math.min(demand, longitudinalCapacity) : demand,
    longitudinalCapacity,
    lateralDemand,
    slipRatio,
    intervention,
    tractionScale: demand > 0 && tractionControl ? Math.min(1, longitudinalCapacity / demand) : 1
  };
}
