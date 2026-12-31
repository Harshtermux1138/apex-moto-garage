// Player appearance choices: number plate, exhaust flame, headlight and underglow.
export const LIGHT_COLOURS = { flame: [0x38bdf8, 0xfb923c, 0xa855f7, 0x4ade80], headlight: [0xfff1c2, 0xffffff, 0x93c5fd, 0xfde047], glow: [0, 0x22d3ee, 0xf43f5e, 0x84cc16, 0xa855f7],
  jacket: [0xd0141f, 0x1d4ed8, 0x15803d, 0xea580c, 0x23262d, 0xe5e7eb], helmet: [0xc1121f, 0x1d4ed8, 0xfacc15, 0x111317, 0xf3f4f6, 0x7c3aed] };
export const cleanPlate = (text) => String(text ?? "APEX 01").toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 8);
export function cleanLook(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  const pick = (key) => (LIGHT_COLOURS[key].includes(s[key]) ? s[key] : LIGHT_COLOURS[key][0]);
  return { plate: cleanPlate(s.plate), flame: pick("flame"), headlight: pick("headlight"), glow: pick("glow"), jacket: pick("jacket"), helmet: pick("helmet") };
}

// Relative power and torque for the dyno graph, sampled from the engine curve.
export function dynoCurve(torqueAt, accel, steps = 40) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const rpm = 0.14 + (0.86 * i) / steps;
    const torque = accel * torqueAt(rpm);
    return { rpm, torque, power: torque * rpm };
  });
}
