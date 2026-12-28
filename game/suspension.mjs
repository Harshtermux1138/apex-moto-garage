// Lightweight spring/damper response for the bike chassis.
// This adds visible suspension compliance without pretending to be a full rigid-body solver.
export function stepSuspension(state, {
  dt = 0,
  speed = 0,
  throttle = false,
  brake = false,
  bump = 0,
  longitudinalAcceleration = null
} = {}) {
  const step = Math.min(0.05, Math.max(0, Number.isFinite(dt) ? dt : 0));
  if (!state || typeof state !== "object") state = {};
  state.heave ??= 0;
  state.heaveVelocity ??= 0;
  state.pitch ??= 0;
  state.pitchVelocity ??= 0;

  const pace = Math.min(1, Math.max(0, Math.abs(Number(speed) || 0) / 55));
  const impact = Math.max(-0.7, Math.min(0.7, Number.isFinite(bump) ? bump : 0));
  // Dynamic load transfer: deceleration compresses the fork, acceleration
  // loads the rear suspension. The boolean fallback preserves older callers.
  const measuredAccel = Number.isFinite(longitudinalAcceleration)
    ? longitudinalAcceleration
    : (brake ? -7.5 : throttle ? 3 : 0);
  const loadPitch = Math.max(-0.055, Math.min(0.075, -measuredAccel * 0.006));
  const spring = 48 + pace * 8;
  const damping = 13 + pace * 2;

  state.heaveVelocity += impact * 2.4;
  state.heaveVelocity += (-state.heave * spring - state.heaveVelocity * damping) * step;
  state.heave += state.heaveVelocity * step;
  state.heave = Math.max(-0.13, Math.min(0.13, state.heave));

  state.pitchVelocity += (loadPitch - state.pitch) * 34 * step;
  state.pitchVelocity *= Math.exp(-10 * step);
  state.pitch += state.pitchVelocity * step;
  state.pitch = Math.max(-0.075, Math.min(0.075, state.pitch));

  return {
    heave: state.heave,
    pitch: state.pitch,
    frontTravel: Math.max(-0.16, Math.min(0.16, state.heave - state.pitch * 0.9)),
    rearTravel: Math.max(-0.16, Math.min(0.16, state.heave + state.pitch * 0.9))
  };
}
