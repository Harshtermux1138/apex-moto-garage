// One adaptive renderer-quality owner. Hysteresis prevents quality oscillation.
export function createRealismController(renderer) {
  const presets = {
    low: { scale: 0.58, maxDpr: 0.85, shadows: false },
    medium: { scale: 0.72, maxDpr: 0.95, shadows: false },
    high: { scale: 0.9, maxDpr: 1.2, shadows: true }
  };
  const memory = Number(navigator.deviceMemory) || 4;
  const cores = Number(navigator.hardwareConcurrency) || 4;
  const isMobile = Boolean(navigator.userAgentData?.mobile) || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
  const baseline = isMobile || memory <= 4 || cores <= 4 ? "low" : "medium";
  const order = ["low", "medium", "high"];
  let current = baseline, sampleTotal = 0, sampleCount = 0, windowStart = 0;
  let slowWindows = 0, fastWindows = 0;

  function setQuality(name) {
    const selected = Object.hasOwn(presets, name) ? name : baseline;
    const preset = presets[selected];
    const dpr = Math.max(0.75, Math.min(Number(devicePixelRatio) || 1, preset.maxDpr)) * preset.scale;
    renderer.setPixelRatio(dpr);
    renderer.shadowMap.enabled = preset.shadows;
    renderer.shadowMap.needsUpdate = true;
    current = selected;
    return current;
  }

  function sample(frameMs, now = performance.now(), visible = !document.hidden) {
    if (!visible || !Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 250) {
      sampleTotal = 0; sampleCount = 0; windowStart = now;
      return current;
    }
    sampleTotal += Math.min(frameMs, 100);
    sampleCount++;
    if (!windowStart) windowStart = now;
    if (now - windowStart < 3000 || sampleCount < 30) return current;
    const average = sampleTotal / sampleCount;
    sampleTotal = 0; sampleCount = 0; windowStart = now;
    if (average > 25) {
      slowWindows++; fastWindows = 0;
      if (current !== "low") setQuality("low");
    } else if (average > 19) {
      slowWindows = 0; fastWindows = 0;
      if (current === "high") setQuality("medium");
    } else if (average < 15) {
      fastWindows++; slowWindows = 0;
      if (fastWindows >= 3) {
        const next = Math.min(order.length - 1, order.indexOf(current) + 1);
        if (order[next] !== current) setQuality(order[next]);
        fastWindows = 0;
      }
    } else {
      slowWindows = 0; fastWindows = 0;
    }
    return current;
  }

  setQuality(baseline);
  return { setQuality, sample, get quality() { return current; }, get baseline() { return baseline; } };
}
