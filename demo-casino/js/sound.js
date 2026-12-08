// Optional sound effects, synthesised with Web Audio.
// OFF by default. Nothing is created or played unless the player switches
// sound on in the settings. Where supported, the audio session is marked
// "ambient" so the device's silent / mute switch is respected.
let ctx = null;
let enabled = false;
let lastTick = 0;

export function setSoundEnabled(on) {
  enabled = !!on;
  if (!enabled && ctx) { ctx.close().catch(() => {}); ctx = null; }
}

function audio() {
  if (!enabled) return null;
  if (!ctx) {
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'ambient';
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function blip(freq, dur, type = 'sine', vol = 0.05, when = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  pin(strength = 0.5) {
    const now = performance.now();
    if (!enabled || now - lastTick < 28) return;
    lastTick = now;
    blip(1400 + Math.random() * 500, 0.05, 'triangle', 0.015 + strength * 0.02);
  },
  land(mult) {
    if (!enabled) return;
    if (mult >= 2) { [660, 880, 1320].forEach((f, i) => blip(f, 0.22, 'sine', 0.05, i * 0.07)); }
    else if (mult >= 1) blip(660, 0.16, 'sine', 0.045);
    else blip(300, 0.14, 'sine', 0.04);
  },
  bonus() { if (enabled) [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.25, 'sine', 0.05, i * 0.08)); },
  click() { if (enabled) blip(900, 0.04, 'square', 0.015); },
};
