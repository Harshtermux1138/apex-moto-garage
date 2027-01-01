// Lightweight spring/damper response for the chassis and independent axles.
// This remains a visual/handling approximation; no full rigid-body constraint solver.
export function stepSuspension(state, {
  dt = 0,
  speed = 0,
  throttle = false,
  brake = false,
  bump = 0,
  frontBump = null,
  rearBump = null,
  longitudinalAcceleration = null
} = {}) {
  const step = Math.min(0.05, Math.max(0, Number.isFinite(dt) ? dt : 0));
  if (!state || typeof state !== "object") state = {};
  state.heave ??= 0;
  state.heaveVelocity ??= 0;
  state.pitch ??= 0;
  state.pitchVelocity ??= 0;
  state.frontTravel ??= 0;
  state.frontVelocity ??= 0;
  state.rearTravel ??= 0;
  state.rearVelocity ??= 0;

  const pace = Math.min(1, Math.max(0, Math.abs(Number(speed) || 0) / 55));
  const impact = Math.max(-0.7, Math.min(0.7, Number.isFinite(bump) ? bump : 0));
  const frontImpact = Math.max(-0.7, Math.min(0.7, Number.isFinite(frontBump) ? frontBump : impact * 0.82));
  const rearImpact = Math.max(-0.7, Math.min(0.7, Number.isFinite(rearBump) ? rearBump : impact * 0.58));
  const measuredAccel = Number.isFinite(longitudinalAcceleration)
    ? longitudinalAcceleration
    : (brake ? -7.5 : throttle ? 3 : 0);
  const loadPitch = Math.max(-0.032, Math.min(0.038, -measuredAccel * 0.003));
  const spring = 48 + pace * 8;
  const damping = 13 + pace * 2;

  state.heaveVelocity += impact * 2.4;
  state.heaveVelocity += (-state.heave * spring - state.heaveVelocity * damping) * step;
  state.heave += state.heaveVelocity * step;
  state.heave = Math.max(-0.13, Math.min(0.13, state.heave));

  state.pitchVelocity += (loadPitch * 0.42 - state.pitch) * 26 * step;
  state.pitchVelocity *= Math.exp(-10 * step);
  state.pitch += state.pitchVelocity * step;
  state.pitch = Math.max(-0.04, Math.min(0.04, state.pitch));

  // Front fork and rear shock have separate spring rates, damping and travel.
  // Load transfer shifts their resting positions in opposite directions.
  const frontTarget = -loadPitch * 0.72;
  const rearTarget = loadPitch * 0.72;
  const frontSpring = 62 + pace * 8;
  const rearSpring = 54 + pace * 7;
  const frontDamping = 15 + pace * 2;
  const rearDamping = 13 + pace * 2;
  state.frontVelocity += frontImpact * 2.1;
  state.rearVelocity += rearImpact * 2.1;
  state.frontVelocity += ((frontTarget - state.frontTravel) * frontSpring - state.frontVelocity * frontDamping) * step;
  state.rearVelocity += ((rearTarget - state.rearTravel) * rearSpring - state.rearVelocity * rearDamping) * step;
  state.frontTravel += state.frontVelocity * step;
  state.rearTravel += state.rearVelocity * step;
  state.frontTravel = Math.max(-0.16, Math.min(0.16, state.frontTravel));
  state.rearTravel = Math.max(-0.16, Math.min(0.16, state.rearTravel));

  return {
    heave: state.heave,
    pitch: state.pitch,
    frontTravel: Math.max(-0.16, Math.min(0.16, state.frontTravel)),
    rearTravel: Math.max(-0.16, Math.min(0.16, state.rearTravel))
  };
}
