export function getRivalTimes(medals = [12, 15, 20]) {
  const [gold, silver, bronze] = medals.map((value) => Number.isFinite(value) && value > 0 ? value : 20);
  return [gold * 1.08, silver * 1.04, bronze * 1.02];
}

export function getRacePosition(playerProgress, elapsed, rivalTimes = []) {
  const progress = Math.max(0, Math.min(1, Number.isFinite(playerProgress) ? playerProgress : 0));
  const time = Math.max(0, Number.isFinite(elapsed) ? elapsed : 0);
  const ahead = rivalTimes.filter((finishTime) => Number.isFinite(finishTime) && finishTime > 0 && time / finishTime > progress).length;
  return ahead + 1;
}
