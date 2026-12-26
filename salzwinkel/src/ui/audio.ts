/** Alle Klänge werden live synthetisiert – keine Audiodateien. */
let ctx: AudioContext | null = null
let master: GainNode | null = null
let enabled = true
let noise: AudioBuffer | null = null

function init() {
  if (ctx || typeof AudioContext === 'undefined') return
  ctx = new AudioContext()
  master = ctx.createGain()
  master.gain.value = enabled ? 0.5 : 0
  master.connect(ctx.destination)
  noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  // Meeresrauschen: zwei gegeneinander atmende Bänder
  for (const [f, lfo, g] of [[320, 0.07, 0.05], [900, 0.11, 0.018]]) {
    const s = ctx.createBufferSource()
    s.buffer = noise
    s.loop = true
    s.playbackRate.value = 0.7
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = f
    bp.Q.value = 0.5
    const gain = ctx.createGain()
    gain.gain.value = g
    const o = ctx.createOscillator()
    o.frequency.value = lfo
    const og = ctx.createGain()
    og.gain.value = g * 0.7
    o.connect(og).connect(gain.gain)
    s.connect(bp).connect(gain).connect(master)
    s.start()
    o.start()
  }
}

export function unlockAudio() {
  if (!enabled) return
  init()
  if (ctx?.state === 'suspended') void ctx.resume()
}
export function setSound(on: boolean) {
  enabled = on
  if (ctx && master) master.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.1)
}

function tone(f: number, dur: number, gain: number, delay = 0, slide = 1, type: OscillatorType = 'sine') {
  const t = ctx!.currentTime + delay
  const o = ctx!.createOscillator()
  const g = ctx!.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  o.frequency.exponentialRampToValueAtTime(f * slide, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master!)
  o.start(t)
  o.stop(t + dur + 0.02)
}
function puff(freq: number, dur: number, gain: number, q = 0.8) {
  const t = ctx!.currentTime
  const s = ctx!.createBufferSource()
  s.buffer = noise
  const b = ctx!.createBiquadFilter()
  b.type = 'bandpass'
  b.Q.value = q
  b.frequency.setValueAtTime(freq, t)
  b.frequency.exponentialRampToValueAtTime(freq * 0.4, t + dur)
  const g = ctx!.createGain()
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  s.connect(b).connect(g).connect(master!)
  s.start(t, Math.random() * 3)
  s.stop(t + dur)
}

const SCALE = [0, 2, 4, 7, 9]
const note = (n: number) => 294 * 2 ** ((SCALE[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12)

export function play(k: 'place' | 'splash' | 'remove' | 'paint' | 'undo' | 'redo' | 'island' | 'shutter' | 'boom', level = 0) {
  if (!enabled || !ctx || !master) return
  const j = Math.floor(Math.random() * 3)
  if (k === 'place' || k === 'splash') {
    puff(k === 'splash' ? 900 : 380, k === 'splash' ? 0.34 : 0.1, k === 'splash' ? 0.35 : 0.5)
    tone(150, 0.12, 0.35, 0, 0.55)
    tone(note(level + j), 0.4, 0.16, 0.03, 1, 'triangle')
  } else if (k === 'remove') {
    puff(520, 0.22, 0.5)
    tone(190, 0.18, 0.28, 0, 0.45)
  } else if (k === 'paint') tone(note(4 + j), 0.3, 0.14, 0, 1.02, 'triangle')
  else if (k === 'undo') tone(note(3), 0.16, 0.12, 0, 0.8, 'triangle')
  else if (k === 'redo') tone(note(2), 0.16, 0.12, 0, 1.25, 'triangle')
  else if (k === 'boom') {
    puff(240 + Math.random() * 120, 0.9, 0.55)
    tone(70, 0.4, 0.3, 0, 0.5)
  } else if (k === 'shutter') puff(2600, 0.07, 0.5, 2)
  else for (let i = 0; i < 6; i++) tone(note(i), 0.5, 0.12, i * 0.09, 1, 'triangle')
}
