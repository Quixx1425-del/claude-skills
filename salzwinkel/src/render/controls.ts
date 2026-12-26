import gsap from 'gsap'
import { MathUtils, type PerspectiveCamera, Vector2, Vector3 } from 'three'
import { CELL, WORLD_R } from '../core/grid'

/**
 * Kamera- und Zeigersteuerung. Unterscheidet sauber zwischen Klick und Ziehen,
 * damit Drehen niemals versehentlich baut.
 * Maus: links drehen, rechts verschieben, Rad zoomen. Touch: 1 Finger drehen, 2 Finger schieben/zoomen/drehen.
 */
export interface PointerActions {
  hover: (x: number, y: number) => void
  leave: () => void
  primary: (x: number, y: number) => void
  secondary: (x: number, y: number) => void
}

export const MIN_DIST = 7
export const MAX_DIST = 120
const LIMIT = WORLD_R * CELL

class Controls {
  readonly target = new Vector3(0, 0.8, 0)
  theta = 0.62
  phi = 1.02
  dist = 34
  private goal = { x: 0, z: 0, theta: 0.62, phi: 1.02, dist: 34 }
  private keys = new Set<string>()
  spin = false
  busy = false
  enabled = true
  private fov = 32

  /** Rahmt die Stadt ein. */
  frame(x: number, z: number, radius: number, animate = true, phi = 1.02) {
    const portrait = innerWidth < innerHeight ? 1.7 : 1
    const g = { x, z, theta: 0.62, phi, dist: MathUtils.clamp(radius * 2.35 * portrait + 8, 18, 95) }
    // Kürzester Weg zurück statt mehrfacher Umdrehung
    this.goal.theta = MathUtils.euclideanModulo(this.goal.theta - g.theta + Math.PI, Math.PI * 2) - Math.PI + g.theta
    this.theta = MathUtils.euclideanModulo(this.theta - g.theta + Math.PI, Math.PI * 2) - Math.PI + g.theta
    gsap.killTweensOf(this.goal)
    if (animate) gsap.to(this.goal, { ...g, duration: 1.1, ease: 'power2.inOut' })
    else {
      Object.assign(this.goal, g)
      Object.assign(this, { theta: g.theta, phi: g.phi, dist: g.dist })
      this.target.set(x, 0.8, z)
    }
  }
  private pan(dx: number, dy: number, h: number) {
    gsap.killTweensOf(this.goal)
    const k = (2 * this.dist * Math.tan(MathUtils.degToRad(this.fov / 2))) / h
    const c = Math.cos(this.theta), s = Math.sin(this.theta)
    const f = dy / Math.max(0.45, Math.cos(this.phi))
    this.goal.x += (-dx * c - f * s) * k
    this.goal.z += (dx * s - f * c) * k
    const l = Math.hypot(this.goal.x, this.goal.z)
    if (l > LIMIT) {
      this.goal.x *= LIMIT / l
      this.goal.z *= LIMIT / l
    }
  }
  private rotate(dx: number, dy: number) {
    gsap.killTweensOf(this.goal)
    this.goal.theta -= dx * 0.0056
    this.goal.phi = MathUtils.clamp(this.goal.phi - dy * 0.0046, 0.16, 1.47)
  }
  zoom(f: number) {
    gsap.killTweensOf(this.goal)
    this.goal.dist = MathUtils.clamp(this.goal.dist * f, MIN_DIST, MAX_DIST)
  }

  update(cam: PerspectiveCamera, dt: number) {
    const k = this.keys
    const sp = 620 * dt
    if (k.size) {
      const x = (k.has('ArrowLeft') || k.has('a') ? 1 : 0) - (k.has('ArrowRight') || k.has('d') ? 1 : 0)
      const y = (k.has('ArrowUp') || k.has('w') ? 1 : 0) - (k.has('ArrowDown') || k.has('s') ? 1 : 0)
      if (x || y) this.pan(x * sp, y * sp, 900)
      const r = (k.has('q') ? 1 : 0) - (k.has('e') ? 1 : 0)
      if (r) this.goal.theta += r * dt * 1.6
    }
    if (this.spin) this.goal.theta += dt * 0.09
    const a = 1 - Math.exp(-dt * 11)
    this.theta += (this.goal.theta - this.theta) * a
    this.phi += (this.goal.phi - this.phi) * a
    this.dist += (this.goal.dist - this.dist) * a
    this.target.x += (this.goal.x - this.target.x) * a
    this.target.z += (this.goal.z - this.target.z) * a
    this.target.y = 0.8 + Math.min(3, this.dist * 0.03)
    this.fov = cam.fov
    const s = Math.sin(this.phi) * this.dist
    cam.position.set(this.target.x + Math.sin(this.theta) * s, this.target.y + Math.cos(this.phi) * this.dist, this.target.z + Math.cos(this.theta) * s)
    cam.position.y = Math.max(0.7, cam.position.y)
    cam.lookAt(this.target)
  }

  attach(el: HTMLElement, act: PointerActions) {
    const pts = new Map<number, Vector2>()
    let start = new Vector2()
    let moved = false
    let button = 0
    let hold = 0
    let consumed = false
    let pinch: { d: number; a: number; m: Vector2 } | null = null
    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      return new Vector2(e.clientX - r.left, e.clientY - r.top)
    }
    const gesture = () => {
      const [a, b] = [...pts.values()]
      return { d: Math.max(10, a.distanceTo(b)), a: Math.atan2(b.y - a.y, b.x - a.x), m: a.clone().add(b).multiplyScalar(0.5) }
    }
    const down = (e: PointerEvent) => {
      ;(document.activeElement as HTMLElement | null)?.blur?.()
      el.setPointerCapture(e.pointerId)
      const p = local(e)
      pts.set(e.pointerId, p)
      if (pts.size === 1) {
        start = p.clone()
        moved = consumed = false
        button = e.button
        if (e.pointerType !== 'mouse') {
          act.hover(p.x, p.y)
          hold = window.setTimeout(() => {
            if (moved || pts.size !== 1) return
            consumed = true
            navigator.vibrate?.(12)
            act.secondary(start.x, start.y)
            act.leave()
          }, 480)
        }
      } else {
        clearTimeout(hold)
        moved = true
        act.leave()
        if (pts.size === 2) pinch = gesture()
      }
    }
    const move = (e: PointerEvent) => {
      const p = local(e)
      const prev = pts.get(e.pointerId)
      if (!prev) {
        if (e.pointerType !== 'touch') act.hover(p.x, p.y)
        return
      }
      const dx = p.x - prev.x, dy = p.y - prev.y
      if (pts.size >= 2) {
        pts.set(e.pointerId, p)
        if (pts.size === 2 && pinch) {
          const g = gesture()
          this.zoom(pinch.d / g.d)
          let da = g.a - pinch.a
          if (da > Math.PI) da -= Math.PI * 2
          if (da < -Math.PI) da += Math.PI * 2
          this.goal.theta += da
          this.pan(g.m.x - pinch.m.x, g.m.y - pinch.m.y, el.clientHeight)
          pinch = g
        }
        return
      }
      if (!moved && p.distanceTo(start) > (e.pointerType === 'mouse' ? 5 : 10)) {
        moved = this.busy = true
        clearTimeout(hold)
        act.leave()
        pts.set(e.pointerId, p)
        return
      }
      if (!moved || consumed) return
      pts.set(e.pointerId, p)
      if (e.pointerType === 'mouse' && (button === 2 || button === 1 || e.shiftKey)) this.pan(dx, dy, el.clientHeight)
      else this.rotate(dx, dy)
    }
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return
      clearTimeout(hold)
      if (pts.size === 1) pinch = null
      if (pts.size) return
      pinch = null
      this.busy = false
      const p = local(e)
      if (!moved && !consumed && e.type === 'pointerup') {
        if (button === 0) act.primary(p.x, p.y)
        else if (button === 2) act.secondary(p.x, p.y)
      }
      if (e.pointerType === 'mouse') act.hover(p.x, p.y)
      else act.leave()
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const d = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY
      this.zoom(Math.exp(MathUtils.clamp(d, -160, 160) * (e.ctrlKey ? 0.009 : 0.0016)))
    }
    const kd = (e: KeyboardEvent) => {
      if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input,textarea,[role=dialog]')) return
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key
      if (k.startsWith('Arrow') && (e.target as HTMLElement).closest?.('button,[role=radiogroup]')) return
      if (k === '+') this.zoom(0.85)
      else if (k === '-') this.zoom(1.18)
      else this.keys.add(k)
    }
    const ku = (e: KeyboardEvent) => this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)
    const blur = () => this.keys.clear()
    const ctx = (e: Event) => e.preventDefault()
    const leave = () => !pts.size && act.leave()
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('contextmenu', ctx)
    addEventListener('keydown', kd)
    addEventListener('keyup', ku)
    addEventListener('blur', blur)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('contextmenu', ctx)
      removeEventListener('keydown', kd)
      removeEventListener('keyup', ku)
      removeEventListener('blur', blur)
    }
  }
}
export const controls = new Controls()
