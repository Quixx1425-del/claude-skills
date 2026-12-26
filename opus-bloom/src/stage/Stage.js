import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { buildGlyphAtlas, buildParticles } from './geometry.js'
import { fieldFragment, fieldVertex, finalFragment, particleFragment, particleVertex } from './shaders.js'
import { CUES, LOOP, ramp, sample } from './timeline.js'

const PARTICLES = 190000
const FOV = 30
// Quality ladder: [max device pixel ratio, share of particles drawn].
const TIERS = [[2, 1], [1.5, 0.85], [1.25, 0.65], [1, 0.5]]

export class Stage {
  constructor(host) {
    this.host = host
    this.time = 0
    this.clock = 0
    this.last = 0
    this.frozen = false
    this.pointer = { x: 0, y: 0, tx: 0, ty: 0, wake: 0, yaw: 0, pitch: 0, vyaw: 0, vpitch: 0, drag: null }
    this.stats = { frames: 0, elapsed: 0 }

    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
    renderer.setClearColor(0x000000, 1)
    this.renderer = renderer
    host.appendChild(renderer.domElement)

    const coarse = window.matchMedia('(pointer: coarse)').matches
    this.tier = coarse ? 1 : 0

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 40)

    const u = (value) => ({ value })
    this.uniforms = {
      uTime: u(0), uClock: u(0), uOpen: u(0), uScale: u(1), uLift: u(0),
      uTitleScale: u(1), uFlash: u(0), uSweep: u(-1), uFocus: u(8),
      uRot: u(new THREE.Matrix3()), uRes: u(new THREE.Vector2()), uCell: u(new THREE.Vector2(6, 10)),
      uPointer: u(new THREE.Vector3()), uPxPerUnit: u(1), uAtlas: u(buildGlyphAtlas()),
      uPulseAge: u(-1), uWorldPerPx: u(1),
    }

    this.geometry = buildParticles(PARTICLES)
    const seated = new THREE.ShaderMaterial({
      defines: { SEATED: 1 },
      uniforms: this.uniforms,
      vertexShader: particleVertex,
      fragmentShader: particleFragment,
    })
    const loose = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: particleVertex,
      fragmentShader: particleFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const field = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: fieldVertex,
      fragmentShader: fieldFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    this.materials = [seated, loose, field]

    this.field = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), field)
    const layers = [new THREE.Points(this.geometry, seated), this.field, new THREE.Points(this.geometry, loose)]
    layers.forEach((object, i) => {
      object.frustumCulled = false
      object.renderOrder = i
      this.scene.add(object)
    })

    this.composer = new EffectComposer(renderer)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.125, 0.7, 0.12)
    // Bloom is blurry by nature; half resolution is indistinguishable and far cheaper.
    const resizeBloom = this.bloom.setSize.bind(this.bloom)
    this.bloom.setSize = (w, h) => resizeBloom(w / 2, h / 2)
    this.final = new ShaderPass({
      uniforms: {
        tDiffuse: u(null), tGlow: u(null), uRes: u(new THREE.Vector2()), uLight: u(new THREE.Vector2(0.5, 0.5)),
        uClock: u(0), uWarmth: u(0), uHaze: u(0),
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: finalFragment,
    })
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.composer.addPass(this.bloom)
    this.composer.addPass(this.final)

    this.resize = this.resize.bind(this)
    this.frame = this.frame.bind(this)
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(host)
    this.listen()
    this.resize()
    renderer.setAnimationLoop(this.frame)
  }

  listen() {
    const p = this.pointer
    const el = this.host
    this.abort = new AbortController()
    const on = (type, fn) => el.addEventListener(type, fn, { signal: this.abort.signal })
    const track = (e) => {
      const box = el.getBoundingClientRect()
      const x = ((e.clientX - box.left) / box.width) * 2 - 1
      const y = 1 - ((e.clientY - box.top) / box.height) * 2
      p.wake = Math.min(1, p.wake + Math.hypot(x - p.tx, y - p.ty) * 2.2)
      p.tx = x
      p.ty = y
    }
    on('pointerdown', (e) => {
      track(e)
      p.x = p.tx
      p.y = p.ty
      p.wake = 0
      p.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
      el.setPointerCapture(e.pointerId)
    })
    on('pointermove', (e) => {
      if (p.drag && p.drag.id !== e.pointerId) return
      track(e)
      if (!p.drag) return
      p.vyaw = (e.clientX - p.drag.x) * 0.006
      p.vpitch = (e.clientY - p.drag.y) * 0.004
      p.yaw += p.vyaw
      p.pitch = THREE.MathUtils.clamp(p.pitch + p.vpitch, -0.7, 0.9)
      p.drag.x = e.clientX
      p.drag.y = e.clientY
    })
    const release = () => { p.drag = null }
    on('pointerup', release)
    on('pointercancel', release)
  }

  resize() {
    const w = Math.max(1, this.host.clientWidth)
    const h = Math.max(1, this.host.clientHeight)
    const [maxRatio, share] = TIERS[this.tier]
    // Also cap the total pixel count so 4K and 5K displays stay fluid.
    const ratio = Math.min(window.devicePixelRatio || 1, maxRatio, Math.sqrt(5.2e6 / (w * h)))
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w, h, false)
    this.composer.setPixelRatio(ratio)
    this.composer.setSize(w, h)
    this.geometry.setDrawRange(0, Math.floor(PARTICLES * share))

    const rw = this.renderer.domElement.width
    const rh = this.renderer.domElement.height
    const u = this.uniforms
    u.uRes.value.set(rw, rh)
    this.final.uniforms.uRes.value.set(rw, rh)

    // Fit 4.7 x 3.3 world units, whichever side is tighter.
    const aspect = w / h
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    this.distance = Math.max(3.3 / 2 / tan, 4.7 / 2 / tan / aspect)
    this.camera.aspect = aspect
    this.camera.far = this.distance + 14
    this.camera.updateProjectionMatrix()
    const pxPerUnit = rh / 2 / tan
    u.uPxPerUnit.value = pxPerUnit
    u.uFocus.value = this.distance
    u.uWorldPerPx.value = this.distance / pxPerUnit

    // Even pixel sizes keep every glyph aligned to the raster.
    const cellH = Math.max(8, 2 * Math.round((0.041 / u.uWorldPerPx.value) / 2))
    u.uCell.value.set(2 * Math.round(cellH * 0.3), cellH)
  }

  // Step down when the device cannot hold the frame rate.
  adapt(dt) {
    const s = this.stats
    if (dt > 0.25) return
    s.frames++
    s.elapsed += dt
    if (s.elapsed < 2.5) return
    const fps = s.frames / s.elapsed
    s.frames = 0
    s.elapsed = 0
    this.fps = fps
    if (fps < 48 && this.tier < TIERS.length - 1) {
      this.tier++
      this.resize()
    }
  }

  frame(now) {
    const dt = Math.min(0.5, (now - this.last) / 1000 || 0)
    this.last = now
    if (!this.frozen) {
      // After a hitch the sequence resumes where it was instead of jumping.
      const step = Math.min(dt, 0.1)
      this.time = (this.time + step) % LOOP
      this.clock += step
      this.adapt(dt)
    }
    this.render(dt)
  }

  render(dt) {
    const t = this.time
    const s = sample(t)
    const u = this.uniforms
    const p = this.pointer

    const follow = 1 - Math.exp(-dt * 7)
    p.x += (p.tx - p.x) * follow
    p.y += (p.ty - p.y) * follow
    p.wake *= Math.exp(-dt * 1.9)
    if (!p.drag) {
      p.yaw += p.vyaw
      p.pitch += p.vpitch
      p.vyaw *= Math.exp(-dt * 3)
      p.vpitch *= Math.exp(-dt * 6)
      p.pitch *= Math.exp(-dt * 0.7)
    }

    const rot = new THREE.Matrix4().makeRotationX(s.tilt + p.pitch)
    rot.multiply(new THREE.Matrix4().makeRotationY(s.spin + p.yaw))
    u.uRot.value.setFromMatrix4(rot)

    u.uTime.value = t
    u.uClock.value = this.clock
    u.uOpen.value = s.open
    u.uScale.value = s.scale
    u.uLift.value = s.lift
    u.uTitleScale.value = s.titleScale
    u.uFlash.value = s.flash
    u.uSweep.value = s.sweep
    u.uPulseAge.value = s.pulseAge
    u.uPointer.value.set(p.x, p.y, p.wake)
    this.field.visible = (s.pulseAge > 0 && s.pulseAge < 2.4) || (s.sweep > -0.1 && s.sweep < 1.35)

    // Slow camera drift plus pointer parallax, and a gentle push-in on the bloom.
    const push = 0.94 + 0.12 * (1 - ramp(t, 3, 9)) * ramp(t, 0, 2)
    const dist = this.distance * push
    this.camera.position.set(p.x * 0.45 + Math.sin(this.clock * 0.21) * 0.12, p.y * 0.28 + Math.cos(this.clock * 0.17) * 0.08, dist)
    this.camera.lookAt(0, 0, 0)
    this.camera.updateMatrixWorld()
    u.uFocus.value = dist

    const f = this.final.uniforms
    f.tGlow.value = this.bloom.renderTargetsVertical[2].texture
    f.uClock.value = this.clock
    f.uWarmth.value = 1 - ramp(t, CUES.wind, CUES.title + 2)
    f.uHaze.value = ramp(t, 2, 7) * (1 - 0.95 * ramp(t, CUES.scatter, LOOP - 0.3))
    const light = new THREE.Vector3(0, s.lift + 0.1, 0).project(this.camera)
    f.uLight.value.set(light.x * 0.5 + 0.5, light.y * 0.5 + 0.5)

    this.composer.render(dt)
  }

  // Renders one exact moment of the loop; used for visual checks in development.
  seek(t) {
    this.frozen = true
    this.time = t
    this.clock = t
    this.render(0)
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.observer.disconnect()
    this.abort.abort()
    this.geometry.dispose()
    this.field.geometry.dispose()
    this.materials.forEach((m) => m.dispose())
    this.uniforms.uAtlas.value.dispose()
    this.bloom.dispose()
    this.final.dispose()
    this.composer.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
