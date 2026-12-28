// Front/rear brake distribution with an axle-load-aware ABS pressure controller.
// Per-wheel angular velocity is not yet simulated, so axle slip is estimated from
// requested brake force versus each axle's friction-limited load capacity.
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function stepBrakeSystem({
  brakeInput = 0,
  grip = 1,
  brakePower = 38,
  frontBias = 0.72,
  absEnabled = true
} = {}) {
  const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
  const input = clamp(finite(brakeInput), 0, 1);
  const tyreGrip = clamp(finite(grip, 1), 0.1, 1.5);
  const requestedPower = Math.max(0, finite(brakePower, 38)) * input;
  const tractionScale = Math.max(0.35, 1 - (1 - tyreGrip) * 0.45);
  const requestedDeceleration = requestedPower * tractionScale;
  const frontShare = clamp(finite(frontBias, 0.72), 0.55, 0.82);
  const rearShare = 1 - frontShare;
  // Braking transfers load to the front axle and unloads the rear.
  const frontLoadShare = clamp(0.58 + input * 0.12, 0.55, 0.72);
  const totalGripForce = 9.81 * tyreGrip * 1.08;
  const frontCapacity = totalGripForce * frontLoadShare;
  const rearCapacity = totalGripForce * (1 - frontLoadShare);
  const frontDemand = requestedDeceleration * frontShare;
  const rearDemand = requestedDeceleration * rearShare;
  const frontModulation = absEnabled && frontDemand > 0 ? Math.min(1, frontCapacity / frontDemand) : 1;
  const rearModulation = absEnabled && rearDemand > 0 ? Math.min(1, rearCapacity / rearDemand) : 1;
  const controlledDeceleration = frontDemand * frontModulation + rearDemand * rearModulation;
  const absModulation = requestedDeceleration > 0
    ? clamp(controlledDeceleration / requestedDeceleration, 0, 1)
    : 1;
  const absActive = absEnabled && input > 0 && (frontModulation < 0.999 || rearModulation < 0.999);
  return {
    brakePower: input > 0 ? controlledDeceleration / tractionScale : 0,
    frontPressure: input * frontShare * frontModulation,
    rearPressure: input * rearShare * rearModulation,
    frontModulation,
    rearModulation,
    absActive,
    absModulation,
    availableDeceleration: frontCapacity + rearCapacity
  };
}
