// El Silbón: all sound is synthesised with Web Audio. No samples, no libraries.
//
// const audio = createAudio();  button.onclick = () => audio.start();
// Optional: createAudio({ ctx, random }) builds the graph on a given context
// (an OfflineAudioContext for tests) and with a given random source.

// Plain rising major scale (do re mi fa sol la si), last note long and drooping.
export const WHISTLE = [
  { t: 0.0, dur: 0.54, midi: 79 },
  { t: 0.54, dur: 0.5, midi: 81 },
  { t: 1.04, dur: 0.51, midi: 83 },
  { t: 1.55, dur: 0.49, midi: 84 },
  { t: 2.04, dur: 0.51, midi: 86 },
  { t: 2.55, dur: 0.51, midi: 88 },
  { t: 3.06, dur: 1.48, midi: 90 },
];

const WHISTLE_END = WHISTLE.at(-1).t + WHISTLE.at(-1).dur;
const CURVE_RATE = 250; // automation points per second
const DROOP = 3.2; // semitones the last note sags
const AMBIENCE_LEVEL = 0.9;
const MAX_SHOTS = 14; // simultaneous one-shot sounds
const LOOKAHEAD = 2.5; // seconds of crickets scheduled ahead

const clamp01 = (x, fallback) => (Number.isFinite(+x) ? Math.min(1, Math.max(0, +x)) : fallback);
const smooth = (x) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
const geo = (a, b, x) => a * Math.pow(b / a, x);
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function createAudio(options = {}) {
  const random = options.random || Math.random;
  const rnd = (a, b) => a + (b - a) * random();

  let ctx = null;
  let offline = false;
  let bus = null; // { dry, reverb, ambience, gate, mute, noise }
  let muted = false;
  let paused = false;
  let suspendTimer = 0;
  let cricketTimer = 0;
  let crickets = [];
  let whistleVoice = null;
  const shots = new Set();

  // ---------- small helpers ----------

  function gain(value, ...outs) {
    const g = ctx.createGain();
    g.gain.value = value;
    outs.forEach((o) => g.connect(o));
    return g;
  }
  function filter(type, freq, q, out) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = Math.min(freq, ctx.sampleRate * 0.45);
    f.Q.value = q;
    if (out) f.connect(out);
    return f;
  }
  function pan(value, out) {
    if (!ctx.createStereoPanner) return gain(1, out);
    const p = ctx.createStereoPanner();
    p.pan.value = value;
    p.connect(out);
    return p;
  }
  function osc(type, freq, out) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(out);
    return o;
  }
  function noise(out) {
    const n = ctx.createBufferSource();
    n.buffer = bus.noise;
    n.loop = true;
    n.connect(out);
    return n;
  }
  const noiseOffset = () => random() * (bus.noise.duration - 0.1);

  // setTargetAtTime always continues from the current value, so repeated calls never jump.
  const glideTo = (param, value, tc) => param.setTargetAtTime(value, ctx.currentTime, tc);

  // Fast attack, exponential decay to silence.
  function pluck(param, t, peak, attack, decay) {
    param.value = 0;
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.exponentialRampToValueAtTime(peak * 0.001, t + attack + decay);
    param.linearRampToValueAtTime(0, t + attack + decay + 0.005);
  }

  // Disconnect `out` (the only link into the mix) once every source has finished.
  function release(sources, outs, done) {
    let left = sources.length;
    for (const s of sources) {
      s.onended = () => {
        s.disconnect();
        if (--left === 0) {
          outs.forEach((o) => o.disconnect());
          if (done) done();
        }
      };
    }
  }

  // A one-shot: dry output plus reverb send, freed automatically.
  function shot(dry, wet, build) {
    if (!ctx || paused || shots.size >= MAX_SHOTS) return;
    const out = gain(1);
    const d = gain(dry, bus.dry);
    const w = gain(wet, bus.reverb);
    out.connect(d);
    out.connect(w);
    const id = {};
    shots.add(id);
    release(build(out, ctx.currentTime + 0.01), [out, d, w], () => shots.delete(id));
  }

  // ---------- buffers ----------

  function makeNoise(seconds) {
    const buf = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
    return buf;
  }

  // Open-plain impulse response: predelay, a few slap echoes, tail that darkens as it decays.
  function makeImpulse(seconds) {
    const sr = ctx.sampleRate;
    const len = Math.round(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    const pre = Math.round(sr * 0.03);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let lp = 0;
      for (let i = pre; i < len; i++) {
        const x = (i - pre) / (len - pre);
        const k = geo(0.65, 0.06, x);
        lp += k * (random() * 2 - 1 - lp);
        const fadeIn = Math.min(1, (i - pre) / (sr * 0.02));
        d[i] = (lp / Math.sqrt(k)) * fadeIn * Math.exp(-6.2 * x) * (1 - x);
      }
      for (let e = 0; e < 5; e++) {
        const at = pre + Math.round(sr * rnd(0.02, 0.22));
        const amp = rnd(0.4, 0.9) * (random() < 0.5 ? -1 : 1);
        for (let i = 0; i < 40; i++) d[at + i] += amp * Math.sin((Math.PI * i) / 40) * 0.5;
      }
    }
    return buf;
  }

  // Straight up to 0.6, then bends towards 0.85 (-1.4 dBFS). Input beyond +-1 stays at 0.85.
  function safetyCurve() {
    const n = 4097;
    const c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      const a = Math.abs(x);
      c[i] = Math.sign(x) * (a <= 0.6 ? a : 0.6 + 0.25 * Math.tanh((a - 0.6) / 0.25));
    }
    return c;
  }

  // ---------- master and ambience ----------

  function buildMaster() {
    const mute = gain(muted ? 0 : 1, ctx.destination);
    const gate = gain(1, mute);
    const shaper = ctx.createWaveShaper();
    shaper.curve = safetyCurve();
    shaper.connect(gate);
    const trim = gain(0.62, shaper); // undoes the compressor's built-in makeup gain
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 8;
    comp.ratio.value = 12;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    comp.connect(trim);

    const dry = gain(1, comp);
    const conv = ctx.createConvolver();
    conv.buffer = makeImpulse(3.4);
    conv.connect(comp);
    const reverb = gain(1, conv);
    const ambience = gain(0, comp);
    bus = { dry, reverb, ambience, gate, mute, noise: makeNoise(7) };
  }

  function buildAmbience() {
    const t = ctx.currentTime;
    const start = (o, offset) => (offset === undefined ? o.start(t) : o.start(t, offset));
    const lfo = (freq, depth, param) => start(osc('sine', freq, gain(depth, param)));

    // Wind: two looped noises at different speeds with wandering colour and strength.
    [[190, 0.9, 0.071, -0.5, 0.83], [340, 1.3, 0.113, 0.5, 1]].forEach(([freq, q, rate, side, speed]) => {
      const level = gain(0.055, pan(side, bus.ambience));
      const band = filter('bandpass', freq, q, level);
      const n = noise(band);
      n.playbackRate.value = speed;
      start(n, noiseOffset());
      lfo(rate, freq * 0.35, band.frequency);
      lfo(rate * 0.63, 0.025, level.gain);
      lfo(rate * 2.7, 0.012, level.gain);
    });

    // Drone: beating low fifth with a sour tritone on top.
    const drone = gain(0.03, bus.ambience);
    const low = filter('lowpass', 210, 0.5, drone);
    start(osc('triangle', 55, gain(0.6, low)));
    start(osc('triangle', 55.37, gain(0.6, low)));
    start(osc('sine', 82.6, gain(0.35, low)));
    start(osc('sine', 116.5, gain(0.16, low)));
    lfo(0.05, 0.009, drone.gain);

    crickets = [
      { f: 4350, pulse: 0.029, n: 3, gap: 0.72, level: 0.02, side: -0.8 },
      { f: 4820, pulse: 0.024, n: 4, gap: 0.95, level: 0.013, side: 0.7 },
      { f: 3900, pulse: 0.034, n: 2, gap: 1.3, level: 0.014, side: 0.25 },
      { f: 5300, pulse: 0.018, n: 16, gap: 2.6, level: 0.006, side: -0.3 },
    ].map((c) => ({ ...c, out: pan(c.side, bus.ambience), next: t + rnd(0.1, c.gap) }));

    bus.ambience.gain.setValueAtTime(0, t);
    bus.ambience.gain.linearRampToValueAtTime(AMBIENCE_LEVEL, t + 3);
  }

  function chirp(c, t) {
    const n = Math.max(2, c.n + Math.round(rnd(-1, 1)));
    const dur = n * c.pulse;
    const points = n * 16 + 1;
    const env = new Float32Array(points);
    const level = c.level * rnd(0.55, 1);
    for (let i = 0; i < points; i++) {
      const p = i / 16;
      const s = Math.max(0, Math.sin(Math.PI * 2 * (p % 1) * 0.75)); // pulse, then a short rest
      env[i] = level * s * s * (0.6 + 0.4 * Math.min(1, p));
    }
    env[points - 1] = 0;
    const g = gain(0, c.out);
    g.gain.setValueCurveAtTime(env, t, dur);
    const o = osc('sine', c.f * rnd(0.988, 1.012), g);
    release([o], [g]);
    o.start(t);
    o.stop(t + dur + 0.01);
  }

  function scheduleCrickets(until) {
    for (const c of crickets) {
      // After a throttled or suspended stretch, carry on from now instead of catching up.
      if (c.next < ctx.currentTime) c.next = ctx.currentTime + rnd(0.05, 0.4);
      while (c.next < until) {
        chirp(c, c.next);
        c.next += c.gap * rnd(0.8, 1.25) + (random() < 0.14 ? rnd(0.8, 2.6) : 0);
      }
    }
  }
  function runCrickets() {
    clearInterval(cricketTimer);
    const tick = () => { try { scheduleCrickets(ctx.currentTime + LOOKAHEAD); } catch { /* ignore */ } };
    tick();
    cricketTimer = setInterval(tick, 700);
  }

  // ---------- whistle ----------

  // Pitch (Hz) and loudness of the whole phrase, sampled at CURVE_RATE.
  function whistleCurves() {
    const n = Math.round(WHISTLE_END * CURVE_RATE) + 1;
    const pitch = new Float32Array(n);
    const amp = new Float32Array(n);
    const glide = 0.085;
    let phase = random();
    let rate = 5;
    let wobble = 1;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * WHISTLE_END;
      while (k < WHISTLE.length - 1 && t >= WHISTLE[k + 1].t) k++;
      const note = WHISTLE[k];
      const last = k === WHISTLE.length - 1;
      const u = t - note.t;
      const x = u / note.dur;

      // The glide is centred on the note boundary; the first note is scooped from below.
      let m = note.midi;
      if (k > 0) m -= (note.midi - WHISTLE[k - 1].midi) * (1 - smooth(u / glide + 0.5));
      else m -= 0.7 * (1 - smooth(u / 0.11));
      if (!last) m += (WHISTLE[k + 1].midi - note.midi) * smooth((u - note.dur) / glide + 0.5);
      else m -= DROOP * Math.pow(smooth((x - 0.42) / 0.58), 1.4);

      // Uneven vibrato: rate and depth drift, and it only opens up once a note has settled.
      rate += (5.1 - rate) * 0.01 + rnd(-0.09, 0.09);
      wobble += (1 - wobble) * 0.01 + rnd(-0.05, 0.05);
      phase += rate / CURVE_RATE;
      const depth = (last ? 0.3 : 0.13) * smooth((u - 0.12) / (last ? 0.5 : 0.3)) * Math.max(0.3, wobble);
      m += depth * Math.sin(phase * 2 * Math.PI);
      pitch[i] = midiHz(m);

      // Legato: a small dip between notes, a long fade on the last one.
      let a = 0.5 + 0.5 * smooth(u / 0.07);
      if (k === 0) a = smooth(u / 0.09);
      if (last) a *= 1 - smooth((x - 0.35) / 0.65);
      else a *= 1 - 0.5 * smooth((u - note.dur + 0.06) / 0.06);
      amp[i] = a * (0.94 + 0.06 * Math.sin(phase * 2 * Math.PI + 1));
    }
    amp[n - 1] = 0;
    return { pitch, amp };
  }

  function stopWhistle() {
    const v = whistleVoice;
    if (!v) return;
    whistleVoice = null;
    const t = ctx.currentTime;
    v.cut.gain.setValueAtTime(1, t);
    v.cut.gain.linearRampToValueAtTime(0, t + 0.05);
    v.sources.forEach((s) => s.stop(t + 0.06));
  }

  // The legend's paradox: d = 0 (beside you) sounds faint and far off, d = 1 (far away) loud and near.
  function playWhistle(distance) {
    if (!ctx || paused) return;
    const d = clamp01(distance, 1);
    stopWhistle();
    const t = ctx.currentTime + 0.03;

    const dry = gain(geo(0.022, 0.4, d), bus.dry);
    const wet = gain(geo(0.055, 0.035, d), bus.reverb);
    const air = filter('lowpass', geo(1100, 15000, d), 0.3);
    air.connect(dry);
    air.connect(wet);
    const cut = gain(1, air);

    const { pitch, amp } = whistleCurves();
    const env = gain(0, cut);
    env.gain.setValueCurveAtTime(amp, t, WHISTLE_END);

    const tone = osc('sine', pitch[0], gain(0.9, env));
    tone.frequency.setValueCurveAtTime(pitch, t, WHISTLE_END);
    const second = osc('sine', pitch[0] * 2, gain(0.07, env));
    second.frequency.setValueCurveAtTime(pitch.map((f) => f * 2), t, WHISTLE_END);

    const narrow = filter('bandpass', pitch[0], 9, gain(0.9, env));
    narrow.frequency.setValueCurveAtTime(pitch, t, WHISTLE_END);
    const airy = filter('bandpass', 4200, 0.8, gain(0.07, env));
    const breath = noise(narrow);
    breath.connect(airy);

    const voice = { cut, sources: [tone, second, breath] };
    release(voice.sources, [cut, air, dry, wet], () => {
      if (whistleVoice === voice) whistleVoice = null;
    });
    tone.start(t);
    second.start(t);
    breath.start(t, noiseOffset());
    voice.sources.forEach((s) => s.stop(t + WHISTLE_END + 0.02));
    whistleVoice = voice;
  }

  // ---------- one-shots ----------

  // Dry hollow clatter: short inharmonic knocks with a noise tick on each.
  function playBones(strength) {
    const s = clamp01(strength, 0.7);
    shot(0.75, 0.05, (out, t0) => {
      const sources = [];
      const n = 3 + Math.min(3, Math.floor(s * 2 + random() * 2));
      let t = t0;
      for (let i = 0; i < n; i++) {
        const level = (0.1 + 0.3 * s) * rnd(0.5, 1) * (1 - 0.07 * i);
        const side = pan(rnd(-0.35, 0.35), out);
        const f = rnd(560, 1250);
        [[1, 1, 0.075], [2.71, 0.45, 0.04], [5.15, 0.16, 0.02]].forEach(([ratio, a, decay]) => {
          const g = gain(0, side);
          pluck(g.gain, t, level * a, 0.0012, decay * rnd(0.8, 1.2));
          const o = osc('sine', f * ratio * rnd(0.98, 1.02), g);
          o.start(t);
          o.stop(t + 0.13);
          sources.push(o);
        });
        const tick = gain(0, side);
        pluck(tick.gain, t, level * 1.1, 0.0008, 0.012);
        const x = noise(filter('bandpass', f * 2.4, 1.6, tick));
        x.start(t, noiseOffset());
        x.stop(t + 0.03);
        sources.push(x);
        t += rnd(0.035, 0.12);
      }
      return sources;
    });
  }

  // Soft dusty footfall: dull thump, muffled noise, a late whisper of grit.
  function playStep() {
    shot(0.8, 0.03, (out, t) => {
      const body = gain(0, out);
      pluck(body.gain, t, 0.26, 0.006, 0.13);
      const thump = osc('sine', 92, body);
      thump.frequency.setValueAtTime(rnd(88, 100), t);
      thump.frequency.exponentialRampToValueAtTime(48, t + 0.11);
      const dull = gain(0, out);
      pluck(dull.gain, t, 0.38, 0.008, 0.12);
      const n1 = noise(filter('lowpass', rnd(320, 460), 0.4, dull));
      const grit = gain(0, out);
      pluck(grit.gain, t + 0.025, 0.06, 0.03, 0.16);
      const n2 = noise(filter('bandpass', rnd(1900, 2700), 0.7, grit));
      thump.start(t);
      n1.start(t, noiseOffset());
      n2.start(t, noiseOffset());
      [thump, n1, n2].forEach((s) => s.stop(t + 0.25));
      return [thump, n1, n2];
    });
  }

  // Two distant barks. In the legend, dogs are what he fears.
  function playBark() {
    shot(0.3, 0.75, (out, t0) => {
      const far = filter('lowpass', 1700, 0.4, pan(rnd(-0.6, 0.6), out));
      const sources = [];
      const base = rnd(270, 330);
      [0, rnd(0.3, 0.38)].forEach((dt, i) => {
        const t = t0 + dt;
        const env = gain(0, far);
        pluck(env.gain, t, i ? 0.8 : 1, 0.014, 0.17);
        const mouth = filter('bandpass', 620, 2.2, env);
        mouth.frequency.setValueAtTime(620, t);
        mouth.frequency.linearRampToValueAtTime(1050, t + 0.05);
        mouth.frequency.linearRampToValueAtTime(560, t + 0.18);
        const chest = filter('lowpass', 520, 0.7, gain(0.35, env));
        const voice = osc('sawtooth', base, mouth);
        voice.connect(chest);
        voice.frequency.setValueAtTime(base, t);
        voice.frequency.linearRampToValueAtTime(base * 1.55, t + 0.045);
        voice.frequency.exponentialRampToValueAtTime(base * 0.72, t + 0.19);
        const rasp = noise(gain(0.5, mouth));
        voice.start(t);
        rasp.start(t, noiseOffset());
        voice.stop(t + 0.21);
        rasp.stop(t + 0.21);
        sources.push(voice, rasp);
      });
      return sources;
    });
  }

  // ---------- lifecycle ----------

  function build() {
    let c = options.ctx;
    if (!c) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      c = new AC();
    }
    ctx = c;
    try {
      offline = typeof c.startRendering === 'function';
      buildMaster();
      buildAmbience();
      if (offline) scheduleCrickets(c.length / c.sampleRate);
      else runCrickets();
    } catch (err) {
      if (!options.ctx) c.close().catch(() => {});
      ctx = bus = null;
      throw err;
    }
  }

  // Resolves even if the browser keeps the context blocked; a later start() tries again.
  function wake() {
    if (!ctx || offline) return Promise.resolve();
    paused = false;
    clearTimeout(suspendTimer);
    glideTo(bus.gate.gain, 1, 0.05);
    runCrickets();
    const resumed = Promise.resolve(ctx.resume()).catch(() => {});
    return Promise.race([resumed, new Promise((r) => setTimeout(r, 1500))]);
  }

  function setMuted(value) {
    muted = !!value;
    if (ctx) glideTo(bus.mute.gain, muted ? 0 : 1, 0.04);
  }

  function suspend() {
    if (!ctx || offline || paused) return;
    paused = true;
    clearInterval(cricketTimer);
    glideTo(bus.gate.gain, 0, 0.03);
    clearTimeout(suspendTimer);
    suspendTimer = setTimeout(() => { if (paused) Promise.resolve(ctx.suspend()).catch(() => {}); }, 220);
  }

  const safe = (fn) => (arg) => { try { fn(arg); } catch { /* sound must never break the page */ } };

  return {
    get started() { return !!ctx; },
    async start() {
      try {
        if (!ctx) build();
        await wake();
      } catch { /* no audio available: the page stays silent */ }
    },
    setMuted: safe(setMuted),
    whistle: safe(playWhistle),
    bones: safe(playBones),
    step: safe(playStep),
    bark: safe(playBark),
    suspend: safe(suspend),
    resume: safe(wake),
  };
}
