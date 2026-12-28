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
  let ready = false, wasThrottle = false, started = false;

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
  function update(bikeId, rpm, throttle, shifting) {
    if (!ready) return false;
    const v = VOICES[bikeId] || VOICES[0];
    const mix = Math.min(1, Math.max(0, (rpm - 0.15) / 0.5));
    const revShare = Math.sin((mix * Math.PI) / 2);
    const twinShare = Math.max(Math.cos((mix * Math.PI) / 2), v.twin);
    set(voices.idle.gain.gain, 0.32 * twinShare);
    set(voices.rev.gain.gain, 1.5 * revShare);
    set(voices.idle.src.playbackRate, v.idle * (0.85 + rpm * 1.1));
    set(voices.rev.src.playbackRate, v.rev * (0.55 + rpm * 0.8));
    set(tone.frequency, v.tone * (throttle ? 1 : 0.55));
    set(engine.gain, shifting ? 0.35 : throttle ? 1 : 0.7, shifting ? 0.02 : 0.08);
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
  }

  return { update, play, silence };
}
