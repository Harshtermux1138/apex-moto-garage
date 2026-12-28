// Normalized combustion-engine torque curve. Values are relative to peak torque.
const TORQUE_CURVE = [
  [0, 0.58],
  [0.15, 0.78],
  [0.35, 0.98],
  [0.55, 1.08],
  [0.75, 1.0],
  [0.9, 0.86],
  [1, 0.72]
];

export function engineTorqueMultiplier(rpmRatio = 0.5) {
  const rpm = Math.max(0, Math.min(1, Number.isFinite(rpmRatio) ? rpmRatio : 0.5));
  for (let i = 1; i < TORQUE_CURVE.length; i++) {
    const [rightRpm, rightTorque] = TORQUE_CURVE[i];
    const [leftRpm, leftTorque] = TORQUE_CURVE[i - 1];
    if (rpm <= rightRpm) {
      const t = (rpm - leftRpm) / (rightRpm - leftRpm);
      return leftTorque + (rightTorque - leftTorque) * t;
    }
  }
  return TORQUE_CURVE[TORQUE_CURVE.length - 1][1];
}
