// Tracks keyboard and multi-touch controls without leaving held inputs stuck.
export function createInputState(names) {
  const values = Object.fromEntries(names.map((name) => [name, false]));
  const keyboard = new Set();
  const pointers = new Map();

  function refresh() {
    for (const name of names) {
      let pointerHeld = false;
      for (const key of pointers.values()) if (key === name) { pointerHeld = true; break; }
      values[name] = keyboard.has(name) || pointerHeld;
    }
    return values;
  }

  function setKey(name, pressed) {
    if (!Object.hasOwn(values, name)) return refresh();
    if (pressed) keyboard.add(name);
    else keyboard.delete(name);
    return refresh();
  }

  function pressPointer(pointerId, name) {
    if (Object.hasOwn(values, name)) pointers.set(pointerId, name);
    return refresh();
  }

  function releasePointer(pointerId) {
    pointers.delete(pointerId);
    return refresh();
  }

  function releaseAll() {
    keyboard.clear();
    pointers.clear();
    return refresh();
  }

  return { values, setKey, pressPointer, releasePointer, releaseAll, refresh };
}
