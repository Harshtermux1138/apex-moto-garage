// Deterministic two-lane traffic brain with time-to-collision following,
// safe lane changes, and player-aware braking for the fallback highway.
const LANES = [-6.5, 6.5];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function stepTraffic(traffic, dt, { wrapMin = -690, wrapMax = -210, player = null } = {}) {
  const step = Math.min(0.05, Math.max(0, Number.isFinite(dt) ? dt : 0));
  for (let i = 0; i < traffic.length; i++) {
    const car = traffic[i];
    car.rotation ||= { y: 0 };
    car.rotation.y ??= 0;
    car.userData ||= {};
    const data = car.userData;
    data.baseSpeed ??= Number(data.spd) || 14;
    data.lane ??= Math.abs(car.position.x - LANES[0]) < Math.abs(car.position.x - LANES[1]) ? 0 : 1;
    data.targetLane ??= data.lane;
    data.aiSpeed ??= data.baseSpeed;
    data.laneChangeCooldown = Math.max(0, (data.laneChangeCooldown || 0) - step);

    let nearestAhead = Infinity;
    let leadSpeed = data.baseSpeed;
    for (let j = 0; j < traffic.length; j++) {
      if (i === j) continue;
      const other = traffic[j];
      const sameLane = Math.abs(other.position.x - LANES[data.lane]) < 3.2;
      const gap = car.position.z - other.position.z;
      if (sameLane && gap > 0 && gap < nearestAhead) {
        nearestAhead = gap;
        leadSpeed = Number.isFinite(other.userData?.aiSpeed) ? other.userData.aiSpeed : Number(other.userData?.spd) || 14;
      }
    }
    if (player && Number.isFinite(player.x) && Number.isFinite(player.z) &&
        Math.abs(player.x - LANES[data.lane]) < 3.2) {
      const playerGap = car.position.z - player.z;
      if (playerGap > 0 && playerGap < nearestAhead) {
        nearestAhead = playerGap;
        leadSpeed = Math.max(0, Number.isFinite(player.speed) ? Math.abs(player.speed) : 0);
      }
    }

    const relativeClosingSpeed = Math.max(0, data.aiSpeed - leadSpeed);
    const timeToCollision = relativeClosingSpeed > 0.1 ? nearestAhead / relativeClosingSpeed : Infinity;
    const safeDistance = 8 + data.aiSpeed * 1.05;
    const blocked = nearestAhead < safeDistance || timeToCollision < 3.2;

    if (blocked && data.laneChangeCooldown <= 0) {
      const otherLane = data.lane === 0 ? 1 : 0;
      const clearance = 24 + data.aiSpeed * 0.45;
      const trafficLaneClear = traffic.every((other, j) => j === i ||
        Math.abs(other.position.x - LANES[otherLane]) > 3.2 ||
        Math.abs(other.position.z - car.position.z) > clearance);
      const playerLaneClear = !player || !Number.isFinite(player.x) || !Number.isFinite(player.z) ||
        Math.abs(player.x - LANES[otherLane]) > 3.2 || Math.abs(player.z - car.position.z) > clearance;
      if (trafficLaneClear && playerLaneClear) {
        data.targetLane = otherLane;
        data.laneChangeCooldown = 3.2;
      }
    } else if (!blocked && nearestAhead > safeDistance * 1.5 && data.laneChangeCooldown <= 0) {
      data.targetLane = data.lane;
    }

    if (Math.abs(car.position.x - LANES[data.targetLane]) < 0.22) data.lane = data.targetLane;
    const stillBlocked = blocked && data.targetLane === data.lane;
    const targetSpeed = stillBlocked
      ? clamp(leadSpeed + Math.max(0, nearestAhead - 7) * 0.55, 0, data.baseSpeed)
      : data.baseSpeed;
    data.aiSpeed += (targetSpeed - data.aiSpeed) * (1 - Math.exp(-3.8 * step));
    data.aiSpeed = clamp(data.aiSpeed, 0, data.baseSpeed);
    data.braking = targetSpeed < data.aiSpeed - 0.4;
    data.timeToCollision = timeToCollision;

    const previousX = car.position.x;
    car.position.x += (LANES[data.targetLane] - car.position.x) * (1 - Math.exp(-1.8 * step));
    const lateralSpeed = step > 0 ? (car.position.x - previousX) / step : 0;
    const targetYaw = Math.atan2(-lateralSpeed, Math.max(0.1, data.aiSpeed));
    const yawDelta = Math.atan2(Math.sin(targetYaw - car.rotation.y), Math.cos(targetYaw - car.rotation.y));
    car.rotation.y += yawDelta * (1 - Math.exp(-8 * step));
    car.position.z -= data.aiSpeed * step;

    if (car.position.z < wrapMin) {
      car.position.z = wrapMax;
      data.lane = i % LANES.length;
      data.targetLane = data.lane;
      data.laneChangeCooldown = 0;
      car.position.x = LANES[data.lane];
      car.rotation.y = 0;
      data.aiSpeed = data.baseSpeed;
      data.passed = false;
    }
  }
}
