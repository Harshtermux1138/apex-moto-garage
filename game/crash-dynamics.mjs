const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function createCrashBikeMotion(impactSpeed = 0, side = 1) {
  const speed = clamp(Number.isFinite(impactSpeed) ? Math.abs(impactSpeed) : 0, 0, 32);
  const direction = side < 0 ? -1 : 1;
  return {
    roll: 0,
    rollVelocity: direction * (2.8 + speed * 0.08),
    pitch: 0,
    pitchVelocity: -Math.min(1.2, speed * 0.025),
    yawVelocity: direction * (1.4 + speed * 0.035)
  };
}

export function stepCrashBikeMotion(state, { dt = 0, side = 1 } = {}) {
  if (!state || typeof state !== "object") state = createCrashBikeMotion(0, side);
  const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
  const direction = side < 0 ? -1 : 1;
  const rollTarget = direction * 1.42;
  state.rollVelocity += (rollTarget - state.roll) * 12 * step;
  state.rollVelocity *= Math.exp(-3.8 * step);
  state.roll = clamp(state.roll + state.rollVelocity * step, -1.5, 1.5);
  state.yawVelocity *= Math.exp(-2.2 * step);
  state.pitchVelocity += (-state.pitch * 10 - state.pitchVelocity * 4) * step;
  state.pitch += state.pitchVelocity * step;
  state.pitch = clamp(state.pitch, -0.35, 0.35);
  return { roll: state.roll, pitch: state.pitch, yawVelocity: state.yawVelocity };
}
