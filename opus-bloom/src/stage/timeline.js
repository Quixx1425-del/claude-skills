// One loop, in seconds. Every value below is a pure function of the loop time,
// so the sequence is seamless and any moment can be reproduced exactly.
export const LOOP = 19

export const CUES = {
  open: 0.3, // bud rises, spins and opens
  bloom: 5.2,
  wind: 9.0, // the flower is carried off to the right
  title: 9.9, // lettering forms from left to right
  ultra: 12.5, // violet light sweeps through the letters
  pulse: 14.5, // shockwave
  scatter: 16.4,
}

const clamp01 = (x) => Math.min(1, Math.max(0, x))
export const ramp = (t, a, b) => {
  const x = clamp01((t - a) / (b - a))
  return x * x * x * (x * (x * 6 - 15) + 10)
}

export function sample(t) {
  const c = CUES
  const opening = ramp(t, c.open, c.bloom)
  const breath = Math.sin((t - c.bloom) * 1.7) * ramp(t, c.bloom - 1, c.bloom + 1)
  const rise = ramp(t, -0.8, 4.2)
  const inhale = ramp(t, c.pulse - 0.6, c.pulse - 0.05) * (1 - ramp(t, c.pulse - 0.05, c.pulse + 0.22))
  const kick = ramp(t, c.pulse - 0.05, c.pulse + 0.12) * Math.exp(-Math.max(0, t - c.pulse) * 2.4)
  return {
    open: opening * 0.96 + breath * 0.045,
    scale: 0.34 * ramp(t, -0.6, 0.6) + 0.66 * rise + breath * 0.018,
    lift: -0.95 * (1 - rise),
    spin: 0.24 * t + Math.PI * 3.1 * ramp(t, -0.6, 6.6),
    tilt: 0.12 + 0.36 * opening,
    titleScale: 1 - 0.07 * inhale + 0.09 * kick,
    flash: kick,
    sweep: (t - c.ultra) / 1.35,
    pulseAge: t - c.pulse,
  }
}
