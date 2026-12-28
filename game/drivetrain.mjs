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

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function engineTorqueMultiplier(rpmRatio = 0.5) {
  const rpm = clamp(Number.isFinite(rpmRatio) ? rpmRatio : 0.5, 0, 1);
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

// Inertial engine-speed response. gearLoad is the normalized road-speed
// position within the selected gear's speed band (0..1). Clutch engagement
// blends free-rev behaviour into wheel-coupled RPM during low-speed launch.
export function stepEngineRpm(previousRpm = 0.14, {
  speed = 0,
  throttle = false,
  gearLoad = 0,
  clutchEngagement = 1,
  dt = 0
} = {}) {
  const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
  const step = clamp(finite(dt), 0, 0.05);
  const prior = clamp(finite(previousRpm, 0.14), 0.12, 1);
  const load = clamp(finite(gearLoad), 0, 1);
  const engagement = clamp(finite(clutchEngagement, 1), 0, 1);
  const pace = Math.abs(finite(speed));
  const coupledRpm = 0.14 + load * 0.78;
  const freeRevRpm = throttle ? 0.24 + (pace < 1.5 ? 0.66 : 0.18) : 0.14 + load * 0.18;
  const target = clamp(coupledRpm * engagement + freeRevRpm * (1 - engagement) + (throttle && engagement > 0.98 ? 0.035 : 0), 0.12, 0.985);
  const response = target > prior ? 8.5 : 5.2;
  return clamp(prior + (target - prior) * (1 - Math.exp(-response * step)), 0.12, 0.985);
}
