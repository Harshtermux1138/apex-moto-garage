// Adaptive renderer quality controller tuned for high-refresh displays.
// It measures the requestAnimationFrame cadence and uses hysteresis so quality
// changes do not oscillate while the rider moves between heavy city scenes.
export function createRealismController(renderer) {
  const isMobile = Boolean(navigator.userAgentData?.mobile) || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
  // City GLBs are dense. Start mobile devices with a deliberately lighter
  // render target and no real-time shadow maps, then scale up only with headroom.
  const presets = isMobile ? {
    low: { scale: 0.9, maxDpr: 1.0, shadows: false },
    medium: { scale: 0.9, maxDpr: 1.1, shadows: false },
    high: { scale: 0.94, maxDpr: 1.25, shadows: true },
    ultra: { scale: 1, maxDpr: 1.5, shadows: true }
  } : {
    low: { scale: 0.78, maxDpr: 1.0, shadows: false },
    medium: { scale: 0.88, maxDpr: 1.2, shadows: false },
    high: { scale: 0.96, maxDpr: 1.5, shadows: true },
    ultra: { scale: 1, maxDpr: 1.75, shadows: true }
  };
  // Browsers often hide deviceMemory; treating an unknown phone as a
  // low-end 4 GB device made the game unnecessarily soft on modern phones.
  const memory = Number(navigator.deviceMemory) || 6;
  const cores = Number(navigator.hardwareConcurrency) || 6;
  // Start mobile city scenes at Low to protect frame time on dense GLB maps; adaptive quality promotes only after sustained headroom.
  const baseline = isMobile
    ? "low"
    : (memory >= 12 && cores >= 8 ? "ultra" : memory >= 8 && cores >= 8 ? "high" : "medium");
  const order = ["low", "medium", "high", "ultra"];
  let current = baseline, sampleTotal = 0, sampleCount = 0, windowStart = 0;
  let slowWindows = 0, fastWindows = 0;

  function setQuality(name) {
    const selected = Object.hasOwn(presets, name) ? name : baseline;
    const preset = presets[selected];
    const dpr = Math.max(0.65, Math.min(Number(devicePixelRatio) || 1, preset.maxDpr)) * preset.scale;
    renderer.setPixelRatio(dpr);
    // setPixelRatio alone does not resize an existing drawing buffer.
    renderer.setSize(innerWidth, innerHeight, false);
    // Baked city shadows stay on at every quality level: they cost next to nothing.
    renderer.shadowMap.enabled = preset.shadows || renderer.bakedShadows === true;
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
    if (now - windowStart < 2500 || sampleCount < 45) return current;
    const average = sampleTotal / sampleCount;
    sampleTotal = 0; sampleCount = 0; windowStart = now;

    // Preserve a stable 60 FPS baseline on phones before increasing detail.
    // 90 FPS needs <=11.1 ms; 120 FPS needs <=8.3 ms. Escalate only after
    // sustained headroom, and back off when the frame budget is repeatedly missed.
    if (average > 22) {
      slowWindows++; fastWindows = 0;
      if (slowWindows >= 2 && current !== "low") {
        setQuality(order[Math.max(0, order.indexOf(current) - 1)]);
        slowWindows = 0;
      }
    } else if (average > 18.5) {
      slowWindows++; fastWindows = 0;
      if (slowWindows >= 2 && order.indexOf(current) > 0) {
        setQuality(order[Math.max(0, order.indexOf(current) - 1)]);
        slowWindows = 0;
      }
    } else if (average < 17.0) {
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
