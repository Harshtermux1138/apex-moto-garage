// Recorded engine: idle and rev loops crossfaded by RPM, plus one-shot effects.
const LOOPS = { idle: "./sounds/motorbike_idle_loop.wav", rev: "./sounds/motorbike_rev_loop.wav" };
const SHOTS = {
  start: "./sounds/mixkit-motorcycle-starts-the-ride-2731.wav",
  rev: "./sounds/mixkit-racing-motorcycle-speeding-up-2724.wav",
  nitro: "./sounds/fx/nitro.mp3",
  decel: "./sounds/mixkit-motorcycle-engine-decelerating-2726.wav"
};

// Per bike id: pitch of each loop, how much of the V-twin beat stays in at high revs, and tone
const VOICES = [
  { idle: 1.0, rev: 1.0, twin: 0.1, tone: 9000 }, // race sport
  { idle: 0.95, rev: 0.88, twin: 0.3, tone: 7000 }, // street
  { idle: 0.8, rev: 0.7, twin: 0.7, tone: 3200 }, // tourer
  { idle: 1.1, rev: 0.78, twin: 0.55, tone: 5000 }, // retro cafe
  { idle: 1.02, rev: 0.82, twin: 0.5, tone: 5500 } // classic cafe
];

export function createEngineSound(ctx) {
  const output = ctx.createDynamicsCompressor();
  output.connect(ctx.destination);
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  const engine = ctx.createGain();
  engine.gain.value = 0;
  tone.connect(engine);
  engine.connect(output);

  const buffers = {}, voices = {}, lastPlayed = {};
  // A filtered noise bed adds wind/tyre rush without another downloaded asset.
  const windBuffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * 2)), ctx.sampleRate);
  const windData = windBuffer.getChannelData(0);
  for (let i = 0; i < windData.length; i++) windData[i] = (Math.random() * 2 - 1) * 0.32;
  const windSource = ctx.createBufferSource();
  windSource.buffer = windBuffer;
  windSource.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 520;
  windFilter.Q.value = 0.55;
  const windGain = ctx.createGain();
  windGain.gain.value = 0;
  windSource.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(output);
  windSource.start();

  const skidBuffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * 1.5)), ctx.sampleRate);
  const skidData = skidBuffer.getChannelData(0);
  for (let i = 0; i < skidData.length; i++) skidData[i] = (Math.random() * 2 - 1) * 0.22;
  const skidSource = ctx.createBufferSource();
  skidSource.buffer = skidBuffer;
  skidSource.loop = true;
  const skidFilter = ctx.createBiquadFilter();
  skidFilter.type = "bandpass";
  skidFilter.frequency.value = 1500;
  skidFilter.Q.value = 1.1;
  const skidGain = ctx.createGain();
  skidGain.gain.value = 0;
  skidSource.connect(skidFilter);
  skidFilter.connect(skidGain);
  skidGain.connect(output);
  skidSource.start();

  let ready = false, wasThrottle = false, wasShifting = false, started = false;

  async function load(name, url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url);
    buffers[name] = await ctx.decodeAudioData(await res.arrayBuffer());
  }

  Promise.all(Object.entries(LOOPS).map(([n, u]) => load(n, u))).then(() => {
    for (const name of Object.keys(LOOPS)) {
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = buffers[name];
      src.loop = true;
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(tone);
      src.start();
      voices[name] = { src, gain };
    }
    ready = true;
  }).catch(() => {});
  Object.entries(SHOTS).forEach(([n, u]) => load(n, u).catch(() => {}));

  function set(param, value, time = 0.06) {
    param.setTargetAtTime(value, ctx.currentTime, time);
  }

  function play(name, volume = 0.6, cooldown = 4) {
    if (!buffers[name] || ctx.currentTime - (lastPlayed[name] ?? -99) < cooldown) return;
    lastPlayed[name] = ctx.currentTime;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffers[name];
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(output);
    src.start();
  }

  // rpm 0..1, throttle true while accelerating
  function update(bikeId, rpm, throttle, shifting, speed = 0, brakePressure = 0, absActive = false, slipRatio = 0) {
    const pace = Math.min(1, Math.max(0, (Number.isFinite(speed) ? Math.abs(speed) : 0) / 48));
    set(windGain.gain, 0.18 * Math.pow(pace, 1.45), 0.12);
    set(windFilter.frequency, 420 + pace * 1050, 0.16);
    const slip = Math.min(1, Math.max(0, Number.isFinite(slipRatio) ? Math.abs(slipRatio) : 0));
    const braking = Math.min(1, Math.max(0, Number.isFinite(brakePressure) ? brakePressure : 0));
    const skid = Math.min(1, slip * 1.35 + braking * 0.18);
    const absPulse = absActive ? 0.025 * (0.5 + 0.5 * Math.sin(ctx.currentTime * 75)) : 0;
    set(skidGain.gain, skid * 0.13 + absPulse, 0.035);
    set(skidFilter.frequency, 1200 + skid * 1700, 0.06);
    if (shifting && !wasShifting) {
      const click = ctx.createOscillator(), clickGain = ctx.createGain();
      click.type = "square";
      click.frequency.setValueAtTime(760, ctx.currentTime);
      click.frequency.exponentialRampToValueAtTime(260, ctx.currentTime + 0.045);
      clickGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      clickGain.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 0.008);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.055);
      click.connect(clickGain);
      clickGain.connect(output);
      click.start();
      click.stop(ctx.currentTime + 0.06);
    }
    wasShifting = shifting;
    if (!ready) return false;
    const v = VOICES[bikeId] || VOICES[0];
    const normalizedRpm = Math.min(1, Math.max(0, rpm));
    const mix = Math.min(1, Math.max(0, (normalizedRpm - 0.12) / 0.58));
    // Equal-power crossfade keeps the engine continuous while moving from idle
    // to the loaded exhaust loop. Non-linear playback-rate mapping gives a
    // stronger rise through the midrange without an artificial high-pitch jump.
    const revShare = Math.sin((mix * Math.PI) / 2);
    const twinShare = Math.max(Math.cos((mix * Math.PI) / 2), v.twin);
    const load = throttle ? 1 : 0.68;
    const rpmCurve = Math.pow(normalizedRpm, 1.18);
    set(voices.idle.gain.gain, 0.3 * twinShare);
    set(voices.rev.gain.gain, 1.38 * revShare * load);
    set(voices.idle.src.playbackRate, v.idle * (0.82 + rpmCurve * 1.12));
    set(voices.rev.src.playbackRate, v.rev * (0.62 + rpmCurve * 0.88) * (shifting ? 0.94 : 1));
    set(tone.frequency, v.tone * (0.48 + rpmCurve * (throttle ? 0.72 : 0.48)));
    set(engine.gain, shifting ? 0.32 : throttle ? 0.96 : 0.62, shifting ? 0.025 : 0.07);
    // Play the licensed starter transient once when the engine first comes alive.
    if (!started && buffers.start && rpm > 0.18) {
      play("start", 0.48, 0);
      started = true;
    }
    // Add a short, recorded acceleration transient when the rider opens throttle;
    // the RPM-linked loops remain the continuous engine bed.
    if (throttle && !wasThrottle && rpm > 0.2) play("rev", 0.2, 1.5);
    wasThrottle = throttle;
    return true;
  }

  function silence() {
    set(engine.gain, 0, 0.03);
    set(windGain.gain, 0, 0.03);
    set(skidGain.gain, 0, 0.03);
  }

  return { update, play, silence };
}
