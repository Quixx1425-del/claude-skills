import { useSettings } from '@/store/settings';

/** Alle Klänge werden zur Laufzeit synthetisiert, es gibt keine Audiodateien. */
type Sound = 'click' | 'hover' | 'key' | 'notify' | 'cash' | 'error' | 'open' | 'close' | 'boot' | 'buy';

let ctx: AudioContext | null = null;
let master: GainNode;
let room: GainNode;
let fan: GainNode;
let noise: AudioBuffer;

function noiseBuffer(c: AudioContext) {
  const buf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
  const d = buf.getChannelData(0);
  let b = 0;
  for (let i = 0; i < d.length; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.5; }
  // Übergang glätten, damit die Schleife nicht knackt.
  for (let i = 0; i < 4000; i++) d[i] = d[i] * (i / 4000) + d[d.length - 4000 + i] * (1 - i / 4000);
  return buf;
}
function loop(c: AudioContext, type: BiquadFilterType, freq: number, q: number) {
  const src = c.createBufferSource(); src.buffer = noise; src.loop = true; src.loopEnd = 3.9;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain(); g.gain.value = 0;
  src.connect(f).connect(g).connect(c.destination); src.start();
  return g;
}

/** Browser erlauben Ton erst nach einer Eingabe – wird beim ersten Klick aufgerufen. */
export function unlockAudio() {
  if (ctx) { void ctx.resume(); return; }
  try { ctx = new AudioContext(); } catch { return; }
  noise = noiseBuffer(ctx);
  master = ctx.createGain(); master.connect(ctx.destination);
  room = loop(ctx, 'lowpass', 420, 0.3);
  fan = loop(ctx, 'bandpass', 210, 1.4);
  applyVolume();
}
let computer = 0;
export function setComputerNoise(level: number) { computer = level; applyVolume(); }
export function applyVolume() {
  if (!ctx) return;
  const { sfx, ambience } = useSettings.getState();
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(sfx, t, 0.05);
  room.gain.setTargetAtTime(ambience * 0.1, t, 0.6);
  fan.gain.setTargetAtTime(ambience * 0.22 * computer, t, 0.8);
}
useSettings.subscribe(applyVolume);

function tone(freq: number, at: number, dur: number, gain: number, type: OscillatorType = 'sine', to = freq) {
  const c = ctx!; const t = c.currentTime + at;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function tick(at: number, freq: number, dur: number, gain: number) {
  const c = ctx!; const t = c.currentTime + at;
  const s = c.createBufferSource(); s.buffer = noise;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
  const g = c.createGain(); g.gain.setValueAtTime(gain * 14, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 3, dur + 0.02);
}

export function play(sound: Sound) {
  if (!ctx || ctx.state !== 'running') return;
  switch (sound) {
    case 'click': tick(0, 2600, 0.03, 0.2); tone(320, 0, 0.04, 0.05, 'triangle'); break;
    case 'hover': tick(0, 4200, 0.015, 0.06); break;
    case 'key': tick(0, 1700 + Math.random() * 900, 0.04, 0.22); tick(0.055, 3200, 0.02, 0.08); break;
    case 'notify': tone(784, 0, 0.22, 0.09); tone(1175, 0.09, 0.35, 0.08); break;
    case 'cash': tone(1320, 0, 0.12, 0.07, 'triangle'); tone(1760, 0.07, 0.4, 0.08, 'triangle'); tick(0, 5200, 0.05, 0.16); break;
    case 'error': tone(220, 0, 0.12, 0.1, 'triangle'); tone(165, 0.1, 0.2, 0.1, 'triangle'); break;
    case 'open': tone(260, 0, 0.16, 0.05, 'sine', 520); break;
    case 'close': tone(480, 0, 0.14, 0.05, 'sine', 240); break;
    case 'boot': tone(196, 0, 0.9, 0.07); tone(294, 0.12, 0.9, 0.06); tone(392, 0.24, 1.2, 0.06); break;
    case 'buy': tick(0, 900, 0.09, 0.4); tone(392, 0.05, 0.2, 0.08, 'triangle'); tone(587, 0.14, 0.35, 0.08, 'triangle'); break;
  }
}
