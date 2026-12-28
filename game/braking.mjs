// Combined front/rear brake distribution with a lightweight ABS pressure
// controller. This approximates wheel-lock prevention until independent wheel
// angular velocities are integrated into the vehicle model.
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function stepBrakeSystem({
  brakeInput = 0,
  grip = 1,
  brakePower = 38,
  frontBias = 0.72
} = {}) {
  const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
  const input = clamp(finite(brakeInput), 0, 1);
  const tyreGrip = clamp(finite(grip, 1), 0.1, 1.5);
  const requestedPower = Math.max(0, finite(brakePower, 38)) * input;
  const tractionScale = Math.max(0.35, 1 - (1 - tyreGrip) * 0.45);
  const availableDeceleration = 9.81 * tyreGrip * 1.08;
  const requestedDeceleration = requestedPower * tractionScale;
  const absActive = requestedDeceleration > availableDeceleration * 0.88;
  const controlledDeceleration = Math.min(requestedDeceleration, availableDeceleration);
  const absModulation = requestedDeceleration > 0
    ? clamp(controlledDeceleration / requestedDeceleration, 0.12, 1)
    : 1;
  const frontShare = clamp(finite(frontBias, 0.72), 0.55, 0.82);
  const rearShare = 1 - frontShare;
  return {
    brakePower: input > 0 ? controlledDeceleration / tractionScale : 0,
    frontPressure: input * frontShare * absModulation,
    rearPressure: input * rearShare * absModulation,
    absActive: input > 0 && absActive,
    absModulation,
    availableDeceleration
  };
}
