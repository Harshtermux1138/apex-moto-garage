// Shared keyboard mapping for the production rider controls and deterministic tests.
export const KEY_CONTROLS = Object.freeze({
  KeyW: "gas", ArrowUp: "gas",
  KeyS: "brake", ArrowDown: "brake",
  KeyA: "left", ArrowLeft: "left",
  KeyD: "right", ArrowRight: "right",
  ShiftLeft: "nitro", ShiftRight: "nitro",
  Space: "wheelie"
});

export function controlForKey(code) {
  return KEY_CONTROLS[code] ?? null;
}

export function steeringInput(input) {
  return Number(Boolean(input?.left)) - Number(Boolean(input?.right));
}
