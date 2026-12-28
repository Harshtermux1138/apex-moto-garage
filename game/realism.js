// Shared quality and frame pacing helpers for Android and desktop.
export function createRealismController(renderer, camera) {
  const presets = {
    low: { pixelRatio: 0.8, shadows: false, maxDpr: 1 },
    medium: { pixelRatio: 1, shadows: true, maxDpr: 1.5 },
    high: { pixelRatio: 1.25, shadows: true, maxDpr: 2 }
  };
  let current = "medium";
  function setQuality(name) {
    const preset = presets[name] || presets.medium;
    current = name in presets ? name : "medium";
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxDpr) * preset.pixelRatio);
    renderer.shadowMap.enabled = preset.shadows;
    renderer.shadowMap.needsUpdate = true;
    return current;
  }
  function autoTune(frameMs) {
    if (frameMs > 27 && current !== "low") return setQuality("low");
    if (frameMs > 19 && current === "high") return setQuality("medium");
    return current;
  }
  setQuality("medium");
  return { setQuality, autoTune, get quality() { return current; } };
}
