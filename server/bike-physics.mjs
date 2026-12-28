// Deterministic motorcycle speed step shared by the browser game and tests.
// This is an arcade-simulation foundation, not a substitute for a rigid-body solver.
export function stepBikeSpeed({
  speed = 0,
  throttle = false,
  brake = false,
  acceleration = 0,
  brakePower = 38,
  traction = 1,
  speedLimit = 40,
  reverseLimit = 10,
  idleDrag = 1.5,
  engineBrake = 0.35,
  aeroDrag = 0.00035,
  dt = 0
} = {}) {
  const n = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
  const step = Math.min(0.05, Math.max(0, n(dt)));
  const grip = Math.max(0.35, Math.min(1.2, n(traction, 1)));
  let next = n(speed);

  if (brake) {
    // Braking takes priority over throttle, as on a real motorcycle.
    // Brakes oppose current motion and never accelerate through zero.
    const braking = Math.max(0, n(brakePower, 38)) * (1 - (1 - grip) * 0.45) * step;
    next = next > 0 ? Math.max(0, next - braking) : Math.min(0, next + braking);
  } else if (throttle) {
    const cap = Math.max(0, n(speedLimit));
    const power = Math.max(0, n(acceleration)) * grip;
    if (next < cap) next += power * step;
    else next += (cap - next) * (1 - Math.exp(-3 * step));
  } else {
    const coastDecel = Math.max(0, n(engineBrake, 0.35)) * grip;
    const aerodynamicDecel = Math.max(0, n(aeroDrag, 0.00035)) * next * next;
    next = Math.sign(next) * Math.max(0, Math.abs(next) - (coastDecel + aerodynamicDecel) * step);
    next *= Math.exp(-Math.max(0, n(idleDrag, 1.5)) * step);
  }

  return Math.min(Math.max(0, n(speedLimit)), Math.max(-Math.max(0, n(reverseLimit)), next));
}
