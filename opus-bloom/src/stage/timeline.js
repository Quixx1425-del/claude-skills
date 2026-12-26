// One loop, in seconds. Every value below is a pure function of the loop time,
// so the sequence is seamless and any moment can be reproduced exactly.
export const LOOP = 28

export const CUES = {
  gather: 0.2, // sparks leave the dark and spiral into the bud
  open: 3.4, // bud rises, spins and opens
  bloom: 8.4,
  morph: 12.0, // petals dissolve into the folded ring
  wind: 17.4, // everything is carried off to the right
  title: 18.3, // lettering forms from left to right
  ultra: 20.9, // violet light sweeps through the letters
  pulse: 22.9, // shockwave
  scatter: 25.0,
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
  const rise = ramp(t, 2.2, 7.2)
  const inhale = ramp(t, c.pulse - 0.6, c.pulse - 0.05) * (1 - ramp(t, c.pulse - 0.05, c.pulse + 0.22))
  const kick = ramp(t, c.pulse - 0.05, c.pulse + 0.12) * Math.exp(-Math.max(0, t - c.pulse) * 2.4)
  return {
    open: opening * 0.96 + breath * 0.045,
    scale: 0.42 + 0.58 * rise + breath * 0.018,
    lift: -0.95 * (1 - rise),
    spin: 0.24 * t + Math.PI * 3.1 * ramp(t, 1.2, 9.2),
    tilt: 0.12 + 0.36 * opening + 0.22 * ramp(t, c.morph, c.morph + 3.2),
    titleScale: 1 - 0.07 * inhale + 0.09 * kick,
    flash: kick,
    sweep: (t - c.ultra) / 1.35,
    pulseAge: t - c.pulse,
  }
}
