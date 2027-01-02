// Downtown's sky changes while you ride: sunny, clouding over, rain, clearing.
const PHASES = [["clear", 120], ["cloud", 30], ["rain", 75], ["cloud", 30]];
const LENGTH = PHASES.reduce((sum, [, seconds]) => sum + seconds, 0);

export function weatherAt(seconds) {
  let t = ((seconds % LENGTH) + LENGTH) % LENGTH;
  for (const [kind, length] of PHASES) {
    if (t < length) return kind;
    t -= length;
  }
  return "clear";
}
