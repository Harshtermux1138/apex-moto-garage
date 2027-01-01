// Money and XP for riding. Money grows with speed and with how long the rider
// keeps going; XP is slow so levels mean something.
export function rideEarnings(speed, dt, rideSeconds) {
  const v = Math.abs(speed);
  const fast = 1 + Math.max(0, v - 15) / 25;          // 1x in town, 2x at 40 m/s
  const streak = 1 + Math.min(1, rideSeconds / 180);  // up to 2x after 3 minutes
  return { cash: v * dt * 2.5 * fast * streak, xp: v * dt * 0.06 };
}
