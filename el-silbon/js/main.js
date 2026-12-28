// Puts figure, savanna and sound together: camera, buttons, and the vertical story mode.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';
import { shared } from './style.js';
import { createSilbon, WALK_SPEED } from './character.js';
import { createWorld } from './world.js';
import { createAudio, WHISTLE } from './audio.js';

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
const ratio = Math.min(devicePixelRatio, 1.75);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true;
shared.uDot.value = 5 * ratio;
const effect = new OutlineEffect(renderer);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 400);
const world = createWorld(scene);
const man = createSilbon();
scene.add(man.group);
const audio = createAudio();

const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enablePan: false, enableDamping: true, minDistance: 3, maxDistance: 20,
  minPolarAngle: 0.9, maxPolarAngle: 1.66, autoRotateSpeed: 0.5 });
controls.addEventListener('start', () => { camGoal = null; });

// ---- state ----
let action = 'idle', actionAt = 0, far = false, scroll = 0, time = 0, walk = 0;
let story = null, camGoal = null, lastBeat = -1, shake = 0;
const whistleLen = WHISTLE.at(-1).t + WHISTLE.at(-1).dur;

const ACTS = { idle: 'Stehen', walk: 'Laufen', whistle: 'Pfeifen', count: 'Knochen zählen' };
const INFO = {
  idle: 'Der Pfeifer der Llanos trägt die Knochen seines Vaters im Sack.',
  walk: 'Bei jedem Schritt klappern die Knochen.',
  near: 'Klingt das Pfeifen weit weg, steht er direkt neben dir.',
  far: 'Klingt das Pfeifen ganz nah, ist er noch weit weg.',
  count: 'Vor den Häusern leert er den Sack und zählt die Knochen.'
};
$('acts').innerHTML = Object.entries(ACTS).map(([k, v]) => `<button data-a="${k}">${v}</button>`).join('');

function setAction(a) {
  action = a; actionAt = time; lastBeat = -1;
  document.querySelectorAll('[data-a]').forEach(b => b.setAttribute('aria-pressed', b.dataset.a === a));
  $('info').textContent = INFO[a === 'whistle' ? (far ? 'far' : 'near') : a];
}

// ---- camera framing ----
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tall = () => innerHeight > innerWidth; // upright screens: put the moon right behind him
const home = () => far
  ? { pos: V(tall() ? -0.6 : 3.2, 1.7, 18.5), look: V(0, 2.3, 0) }
  : { pos: V(tall() ? -0.9 : 2.6, 1.5, 11), look: V(0, 1.95, 0) };
function goHome(jump) {
  const h = home();
  if (jump) { camera.position.copy(h.pos); controls.target.copy(h.look); } else camGoal = h;
}

// ---- floating notes and the comic sound word ----
const noteTex = ['♪', '♫'].map(ch => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.font = '104px "Segoe UI Symbol","DejaVu Sans",sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = 18; g.strokeStyle = '#0a0714'; g.strokeText(ch, 64, 68);
  g.fillStyle = '#ffd23f'; g.fillText(ch, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
});
const notes = Array.from({ length: 10 }, (_, i) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: noteTex[i % 2], transparent: true, depthWrite: false, fog: false }));
  s.visible = false; s.userData = { born: -9, x: 0, y: 0 }; scene.add(s); return s;
});
let noteNr = 0;
const side = V(0, 0, 0), mouth = V(0, 0, 0), proj = V(0, 0, 0), head = V(0, 0, 0);
function spawnNote(i) {
  const s = notes[noteNr++ % notes.length];
  // size and drift follow the camera distance; notes leave sideways so the face stays visible
  const size = camera.position.distanceTo(mouth) * 0.042;
  side.setFromMatrixColumn(camera.matrixWorld, 0);
  s.position.copy(mouth).addScaledVector(side, size * 2.2); s.visible = true;
  Object.assign(s.userData, { born: time, size, vx: side.x * size * 1.3, vz: side.z * size * 1.3, y: size * (0.9 + (i % 3) * 0.5) });
}
function soundWord() {
  const fx = $('fx');
  proj.copy(mouth).project(camera);
  // loud and big when he is far, tiny when he stands next to you
  const big = far || (story && story.shot.loud);
  fx.textContent = big ? 'FIIIUUUUU!' : 'fiiuuu …';
  fx.style.fontSize = big ? 'min(17vw,110px)' : '26px';
  const w = fx.offsetWidth, y = big ? (1 - proj.y) / 2 * innerHeight - fx.offsetHeight * 1.9 : innerHeight * .68;
  const x = Math.max(12, Math.min(innerWidth - w - 12, (proj.x + 1) / 2 * innerWidth + (big ? -w / 2 : innerWidth * .12)));
  const at = `translate(${x}px,${Math.max(90, y)}px) rotate(-7deg)`;
  fx.animate([{ transform: at + ' scale(.3)', opacity: 0 }, { transform: at + ' scale(1.12)', opacity: 1, offset: .08 },
    { transform: at + ' scale(1)', opacity: 1, offset: .75 }, { transform: at + ' scale(1.05)', opacity: 0 }], { duration: 3200 });
}

// ---- story mode: short shots, captions in the middle, no buttons, ready for screen recording ----
const SHOTS = [
  { d: 4.2, a: 'walk', p: [-5, 1, 13], q: [-2.5, .9, 10], l: [0, 2.1, 0], cap: 'Nachts in den Llanos läuft einer, der nie ankommt.' },
  { d: 3.6, a: 'walk', p: [3.4, 3.1, -4.2], q: [2.6, 2.8, -4.8], l: [0, 2.5, 0], cap: 'Im Sack: die Knochen seines Vaters.' },
  { d: 5, a: 'whistle', loud: true, dist: 1, p: [4, 1.4, 19], q: [3, 1.6, 17], l: [0, 2.4, 0], cap: 'Pfeift er laut, ist er weit weg.' },
  { d: 5.4, a: 'whistle', dist: 0, snap: true, p: [.9, 3, 5], q: [.5, 3.1, 3.9], face: true, cap: 'Pfeift er leise, steht er neben dir.' },
  { d: 4.6, a: 'count', p: [-3, .9, 7.6], q: [-1.6, 1, 6.6], l: [0, 1.3, 0], cap: 'Dann setzt er sich vors Haus und zählt.' },
  { d: 4, a: 'idle', snap: true, p: [.7, .9, 7.6], q: [.3, 1.1, 6.6], l: [0, 2.75, 0], cap: 'Hörst du ihn? Dann ist er schon da.' }
];
const p0 = V(0, 0, 0), p1 = V(0, 0, 0);
function shot(i) {
  if (i >= SHOTS.length) return stopStory();
  const s = SHOTS[i];
  story = { i, shot: s, at: time };
  setAction(s.a); $('cap').textContent = s.cap;
  if (s.snap && !calm) shake = 0.35;
}
function stopStory() {
  story = null; $('cap').textContent = ''; $('stop').hidden = true;
  document.body.classList.remove('film'); controls.enabled = true;
  setAction('idle'); goHome(true); $('story').focus({ preventScroll: true });
}
function playStory() {
  camGoal = null; controls.enabled = false; $('stop').hidden = false;
  document.body.classList.add('film'); turnSound(true); shot(0);
}

// ---- buttons ----
let sound = false;
function turnSound(on) {
  sound = on; if (on) audio.start(); audio.setMuted(!on);
  $('sound').textContent = on ? 'Ton aus' : 'Ton an';
}
$('sound').onclick = () => turnSound(!sound);
$('acts').onclick = e => { const a = e.target.dataset.a; if (a) setAction(a); };
$('dist').onclick = () => {
  far = !far; $('dist').textContent = far ? 'Er ist weit weg' : 'Er ist nah';
  $('dist').setAttribute('aria-pressed', far); setAction('whistle'); goHome();
};
$('story').onclick = playStory;
$('stop').onclick = stopStory;
addEventListener('keydown', e => { if (e.key === 'Escape' && story) stopStory(); });
document.addEventListener('visibilitychange', () => document.hidden ? audio.suspend() : audio.resume());

// ---- sounds and notes that belong to an action ----
function beats() {
  const age = time - actionAt;
  if (action === 'walk') {
    const b = Math.floor(age);
    if (b !== lastBeat) { lastBeat = b; audio.step(); if (b % 2) audio.bones(0.5); }
  } else if (action === 'count') {
    const b = Math.floor(age / 1.7);
    if (b !== lastBeat) { lastBeat = b; audio.bones(0.9); }
  } else if (action === 'whistle') {
    const loop = Math.floor(age / 8), u = age - loop * 8 - 0.5;
    const n = u < 0 || u > whistleLen ? -1 : WHISTLE.findLastIndex(w => w.t <= u);
    const b = loop * 10 + n;
    if (n >= 0 && b !== lastBeat) {
      if (n === 0) { audio.whistle(story?.shot.dist ?? (far ? 1 : 0)); soundWord(); }
      spawnNote(n);
    }
    lastBeat = b;
  }
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // very narrow screens need a wider lens to keep hat and sack in frame
  camera.fov = camera.aspect < 0.5 ? 38 : 34;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize(); setAction('idle'); goHome(true);

const clock = new THREE.Clock();
let nextBark = 12;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  time += dt;
  walk += ((action === 'walk' ? 1 : 0) - walk) * Math.min(1, dt * 8);
  scroll += dt * WALK_SPEED * walk;
  if (story && time - story.at > story.shot.d) shot(story.i + 1);

  man.update(Math.floor(time * 12) / 12, { action, look: story ? 0 : THREE.MathUtils.clamp(Math.atan2(camera.position.x, camera.position.z) / 1.3, -1, 1) });
  world.update(time, dt, scroll);
  man.group.updateMatrixWorld();
  man.mouth.getWorldPosition(mouth);
  beats();
  if (time > nextBark) { audio.bark(); nextBark = time + 22; }

  for (const s of notes) {
    if (!s.visible) continue;
    const a = time - s.userData.born, k = Math.min(1, a * 6);
    s.position.x += s.userData.vx * dt; s.position.y += s.userData.y * dt; s.position.z += s.userData.vz * dt;
    s.scale.setScalar(s.userData.size * k);
    s.material.rotation = Math.sin(a * 4) * 0.25;
    s.material.opacity = Math.max(0, Math.min(1, 2.6 - a));
    if (a > 2.6) s.visible = false;
  }

  if (story) {
    const s = story.shot, k = calm ? 0.5 : (time - story.at) / s.d;
    camera.position.lerpVectors(p0.fromArray(s.p), p1.fromArray(s.q), k);
    if (s.face) { man.head.getWorldPosition(head); camera.lookAt(head.x * .6, head.y - .25, head.z * .5); }
    else camera.lookAt(...s.l);
    if (shake > 0) { shake -= dt; camera.rotation.z += Math.sin(time * 70) * shake * 0.08; }
  } else {
    if (camGoal) {
      const k = 1 - Math.exp(-dt * (calm ? 60 : 3));
      camera.position.lerp(camGoal.pos, k); controls.target.lerp(camGoal.look, k);
      if (camera.position.distanceTo(camGoal.pos) < 0.03) camGoal = null;
    }
    controls.update(dt);
  }
  effect.render(scene, camera);
}
renderer.setAnimationLoop(frame);
$('hint').hidden = true;
