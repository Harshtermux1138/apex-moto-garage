// Independent front/rear wheel angular response for visual rotation and slip
// estimation. Chassis speed remains the primary vehicle state until tyre forces
// are fully coupled to a rigid-body solver.
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function stepWheelAngularVelocity(previousOmega = 0, {
  roadSpeed = 0,
  driveAcceleration = 0,
  brakePressure = 0,
  grip = 1,
  wheelRadius = 0.35,
  dt = 0
} = {}) {
  const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
  const step = clamp(finite(dt), 0, 0.05);
  const radius = clamp(finite(wheelRadius, 0.35), 0.12, 0.65);
  const speed = finite(roadSpeed);
  const traction = clamp(finite(grip, 1), 0.1, 1.5);
  const pressure = clamp(finite(brakePressure), 0, 1);
  const targetOmega = speed / radius;
  let omega = finite(previousOmega);
  // Tyre-road coupling pulls the wheel toward rolling speed; drive torque and
  // axle brake pressure independently perturb the front and rear wheel speeds.
  const coupling = 12 + traction * 12;
  const driveAngularAcceleration = Math.max(0, finite(driveAcceleration)) / radius * 0.16;
  const brakeAngularAcceleration = pressure * 18 * Math.sign(omega || targetOmega || 1);
  const angularAcceleration = (targetOmega - omega) * coupling
    + (speed >= 0 ? driveAngularAcceleration : -driveAngularAcceleration)
    - brakeAngularAcceleration;
  omega += angularAcceleration * step;
  // A brake can only slow a wheel: on a stopped bike it holds it still.
  if (pressure > 0 && Math.abs(targetOmega) < 0.5) omega = targetOmega;
  const maxOmega = Math.abs(targetOmega) + 24;
  omega = clamp(omega, -maxOmega, maxOmega);
  const slipRatio = (omega * radius - speed) / Math.max(1, Math.abs(speed));
  return {
    omega,
    slipRatio: clamp(slipRatio, -2, 2),
    targetOmega
  };
}
