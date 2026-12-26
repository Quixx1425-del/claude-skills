import { CUES } from './timeline.js'

const f = (x) => x.toFixed(4)
const cues = Object.entries(CUES)
  .map(([k, v]) => `const float T_${k.toUpperCase()} = ${f(v)};`)
  .join('\n')

const common = /* glsl */ `
precision highp float;
${cues}
const float TAU = 6.2831853;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float sat(float x) { return clamp(x, 0., 1.); }
float quint(float x) { x = sat(x); return x * x * x * (x * (x * 6. - 15.) + 10.); }

const vec3 WHITE  = vec3(1.00, .93, .97);
const vec3 BLUSH  = vec3(1.00, .24, .50);
const vec3 PINK   = vec3(.88, .035, .27);
const vec3 PLUM   = vec3(.20, .015, .13);
const vec3 VIOLET = vec3(.52, .24, 1.0);
const vec3 GOLD   = vec3(1.0, .62, .12);

vec3 titleColor(float x) {
  return mix(vec3(.95, .42, .92), vec3(.40, .42, 1.0), smoothstep(-1.7, 1.7, x));
}
`

export const particleVertex = /* glsl */ `
${common}
uniform float uTime, uClock, uOpen, uScale, uLift, uTitleScale, uFlash, uSweep, uFocus;
uniform mat3 uRot;
uniform vec2 uRes, uCell;
uniform vec3 uPointer; // ndc xy, strength
uniform float uPxPerUnit;

attribute vec4 aSeed, aPetal, aTitle;
attribute vec2 aRing;

varying vec3 vColor;
varying vec3 vFill;
varying float vAlpha;
flat varying float vGlyph;
flat varying float vSoft;

// outermost ... innermost, calyx
const float LEN[7]  = float[7](1.75, 1.60, 1.35, 1.10, .85, .62, .72);
const float WID[7]  = float[7](.85, .80, .70, .60, .50, .40, .24);
const float TILT[7] = float[7](1.30, 1.00, .68, .40, .20, .12, 1.75);
const float BEND[7] = float[7](.22, .35, .35, .20, -.15, -.60, .50);
const float CUP[7]  = float[7](1.50, 1.10, .80, .58, .42, .27, .60);

float petalWidth(float v) {
  float grow = .16 + .84 * smoothstep(0., .62, v);
  float cap = max(0., (v - .5) / .5);
  return grow * sqrt(max(0., 1. - pow(cap, 2.6)));
}

vec3 petalPoint(float u, float v, float az, int l) {
  float fl = l == 6 ? 0. : float(l);
  float o = smoothstep(0., 1., uOpen * 1.45 - fl * .09);
  float id = az * 3.7 + fl * 2.3;

  float len = LEN[l] * mix(l == 6 ? .85 : .92, 1., o);
  float a0 = mix(1.12, TILT[l] + .09 * sin(id * 5.), o);
  float c = mix(-2.2, BEND[l], o);
  if (abs(c) < .01) c = .01;

  // Centre line: an arc of constant curvature, straight up at angle 0.
  float a = a0 + c * v;
  float base = l == 6 ? .035 : .02;
  float r = base + len * (cos(a0) - cos(a)) / c;
  float h = len * (sin(a) - sin(a0)) / c - (l == 6 ? .035 : 0.);

  // Wrapped round the axis while closed, gently cupped when open.
  float curve = mix(max(r, .04), CUP[l], o);
  float phi = clamp(u * WID[l] * petalWidth(v) / curve, -1.9, 1.9);
  float side = curve * sin(phi);
  float inward = curve * (1. - cos(phi));

  // Measured across the real width, so the tip is not sheared apart.
  float x = u * petalWidth(v);
  float au = abs(x);
  float ruffle = .075 * v * v * (sin(x * 5.5 + id * 6. + v * 2.) * (.35 + au)
               + .45 * sin(x * 11. + id * 9. - v * 5.) * au);
  float curl = (l < 2 ? .10 : .18) * pow(v, 5.) + .11 * au * au * au * au * v;
  inward -= o * (ruffle + curl * (l > 3 ? .45 : 1.));

  float rr = r - inward * cos(a);
  float hh = h + inward * sin(a);
  float ca = cos(az), sa = sin(az);
  return vec3(ca * rr - sa * side, hh, sa * rr + ca * side);
}

// Second form: a ring of twisted, breathing folds.
vec3 ringPoint(float s, float q) {
  float a = s * TAU, b = q * TAU;
  float fold = cos(b * 5. + a * 3. + uClock * .5);
  float r = .52 + .10 * sin(a * 3. - uClock * .7) + .13 * fold;
  float R = 1.18 + .08 * sin(a * 2. + uClock * .45);
  float d = R + r * cos(b);
  return vec3(d * cos(a), r * sin(b) + .14 * sin(a * 3. + uClock * .6), d * sin(a));
}

// Cheap divergence-free flow for transitions.
vec3 flow(vec3 p) {
  return vec3(
    sin(p.y * 1.9 + uClock * .5) + cos(p.z * 1.6 - uClock * .3),
    sin(p.z * 1.7 + uClock * .4) + cos(p.x * 1.8 + uClock * .35),
    sin(p.x * 1.6 - uClock * .45) + cos(p.y * 2.1 + uClock * .25)) * .5;
}

vec3 dustPoint() {
  float az = aSeed.x * TAU + uClock * (.03 + .05 * aSeed.w);
  float r = 1.1 + 4.2 * sqrt(aSeed.y);
  vec3 p = vec3(cos(az) * r, (aSeed.z + fract(aSeed.w * 7.13) - 1.) * 3., sin(az) * r * .85);
  return p + flow(p * .6 + aSeed.w * 5.) * .35;
}

vec3 swirl(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
}

struct Light { vec3 color; vec3 fill; };

const vec3 KEY = vec3(-.42, .74, .52);
const vec3 BACK = vec3(.70, .28, -.65);

// Wrapped diffuse, translucency, two glossy lobes and a violet rim.
Light shade(vec3 n, vec3 view, vec3 tint, float white, float ao) {
  float key = sat(dot(n, KEY) * .62 + .38);
  float through = sat(dot(-n, BACK) * .5 + .5);
  vec3 hv = normalize(KEY + view);
  float gloss = pow(sat(dot(n, hv)), 38.);
  float sheen = pow(sat(dot(n, normalize(BACK + view))), 14.);
  float fres = pow(1. - sat(dot(n, view)), 3.);
  vec3 base = mix(tint, WHITE, white);
  Light L;
  vec3 lit = base * (key * key * .92 + .035) * ao;
  lit += tint * through * .20 * ao;
  lit += (WHITE * gloss * .75 + vec3(1., .66, .30) * sheen * .55) * ao;
  lit += VIOLET * fres * .32 * (.35 + .65 * ao);
  L.color = lit;
  L.fill = lit * mix(.22, .008, white);
  return L;
}

void hide() {
  gl_Position = vec4(2., 2., 2., 1.);
  gl_PointSize = 0.;
}

void main() {
  int layer = int(aPetal.w + .5);
  bool ambient = layer == 7;
  vec3 dust = dustPoint();
  vec3 pos = dust;
  vec3 color = vec3(0.);
  vec3 fill = vec3(0.);
  float loose = 1.;      // 0 = seated in a form, 1 = free spark
  float alpha = 0.;
  float phraseMix = 0.;  // running text on bright edges, density ramp in shade
  float density = .5;
  vec3 view = vec3(0., 0., 1.);
  vec3 spark = mix(mix(BLUSH, VIOLET, step(.55, aSeed.x)), mix(WHITE, GOLD, step(.7, aSeed.y)), step(.62, aSeed.w));

  if (ambient) {
    alpha = (.25 + .75 * aSeed.x) * (.55 + .45 * sin(uClock * (.4 + aSeed.y) + aSeed.z * TAU));
    color = spark * .55;
  } else {
    bool inTitle = aTitle.w > .5;

    float gather = quint((uTime - T_GATHER - 1.9 * fract(aSeed.x * 17.3 + aSeed.z) - .5 * aSeed.w) / 2.5);

    // ---- Flower -------------------------------------------------------
    vec3 A = vec3(0.); vec3 colA = vec3(0.), fillA = vec3(0.);
    float whiteA = 0.;
    float morphAt = 0.;
    if (uTime < T_MORPH + 4.2) {
      float u = aPetal.x, v = aPetal.y, az = aPetal.z;
      float e = .012;
      float su = u > 0. ? -e : e, sv = v > .5 ? -e : e;
      vec3 p0 = petalPoint(u, v, az, layer);
      vec3 du = (petalPoint(u + su, v, az, layer) - p0) * sign(su);
      vec3 dv = (petalPoint(u, v + sv, az, layer) - p0) * sign(sv);
      vec3 n = normalize(uRot * cross(du, dv) + 1e-7);
      if (n.z < 0.) n = -n;

      float edge = 1. - (1. - smoothstep(.77, .95, v + .035 * sin(u * 9. + az * 7.)))
                      * (1. - smoothstep(.80, .97, abs(u)) * smoothstep(.35, .75, v));
      vec3 tint = mix(PLUM, PINK, smoothstep(.10, .55, v));
      tint = mix(tint, BLUSH, smoothstep(.50, 1., v) * .7);
      // veins
      tint *= .70 + .13 * sin(u * 34. * (1. - .35 * v) + sin(v * 9.) * .8);
      float depth = layer < 6 ? float(layer) / 5. : 0.;
      float ao = mix(.07 + .93 * smoothstep(.15, .85, v), 1., .75 * (1. - smoothstep(0., .5, uOpen)));
      ao *= mix(1., .66, depth * smoothstep(.2, .9, uOpen));
      if (layer == 6) { tint = GOLD * 1.1; edge = .12; ao = .55 + .45 * v; }
      Light L = shade(n, view, tint, edge * .92, ao);

      // Light travelling outwards with every breath.
      float wave = exp(-pow((v - fract((uTime - T_BLOOM) / 3.7) * 1.5 + .1) * 6., 2.));
      wave *= smoothstep(T_BLOOM - .5, T_BLOOM + .5, uTime);
      colA = L.color * (1. + .55 * wave) + BLUSH * wave * .05 * ao;
      fillA = L.fill * (1. + .5 * wave);
      whiteA = edge;
      p0.y -= .20 * smoothstep(.0, .8, uOpen) + .35 * (1. - smoothstep(0., .8, uOpen));
      A = uRot * (p0 * uScale) + vec3(0., uLift, 0.);
      morphAt = .85 * (1. - v) + .18 * float(layer);
    }

    float morph = quint((uTime - T_MORPH - morphAt * .9 - .9 * aSeed.y) / 2.0);

    // ---- Folded ring --------------------------------------------------
    vec3 B = vec3(0.); vec3 colB = vec3(0.), fillB = vec3(0.);
    float whiteB = 0.;
    if (uTime > T_MORPH) {
      float s = aRing.x, q = aRing.y, e = .003;
      vec3 p0 = ringPoint(s, q);
      vec3 n = normalize(uRot * cross(ringPoint(s, q + e) - p0, ringPoint(s + e, q) - p0) + 1e-7);
      float fold = cos(q * TAU * 5. + s * TAU * 3. + uClock * .5);
      vec3 tint = mix(PLUM, PINK, smoothstep(-.9, .1, fold));
      tint = mix(tint, VIOLET, .55 * smoothstep(-.3, 1., sin(s * TAU * 2. + 1.)));
      tint = mix(tint, BLUSH, .6 * smoothstep(.2, .9, fold));
      if (n.z < 0.) n = -n;
      whiteB = smoothstep(.72, .96, fold);
      float goldBand = smoothstep(-.80, -.97, fold);
      tint = mix(tint, GOLD, goldBand * .7);
      Light L = shade(n, view, tint, whiteB * .92, .08 + .92 * smoothstep(-1., .7, fold));
      colB = L.color; fillB = L.fill;
      B = uRot * p0 * .86;
    }

    // ---- Lettering ----------------------------------------------------
    float gust = 1.25 * sat((1.9 - B.x) / 3.8) + .55 * aSeed.x;
    float away = max(0., uTime - T_WIND - gust);
    float forming = 0., leave = 0.;
    vec3 X = vec3(aTitle.xy * uTitleScale, aTitle.z);
    vec3 colX = vec3(0.);
    if (inTitle) {
      float along = aTitle.x / 3.5 + .5;
      forming = quint((uTime - T_TITLE - along * 1.15 - .35 * aSeed.z) / 1.25);
      leave = quint((uTime - T_SCATTER - .9 * aSeed.x * aSeed.x) / 2.3);
      float front = uSweep * 1.35 - .15 - along - aTitle.y * .12;
      vec3 warm = mix(WHITE, GOLD, .22) * .95;
      colX = mix(warm, titleColor(aTitle.x) * 1.15, smoothstep(0., .16, front));
      colX += WHITE * 1.3 * exp(-pow(front * 13., 2.));
      colX *= .92 + .12 * sin(uClock * 1.6 - aTitle.x * 1.4);
      colX += WHITE * uFlash * 1.1;
    }

    // ---- Compose ------------------------------------------------------
    vec3 start = swirl(dust, (1. - gather) * -.6);
    float mid = gather * (1. - gather) * 4.;
    pos = mix(start, A, gather);
    pos = swirl(pos, mid * .55 * (1. - .5 * gather));
    pos += flow(pos * 1.2 + aSeed.w) * mid * .28;
    color = mix(spark * .8, colA, smoothstep(.55, 1., gather));
    fill = fillA;
    phraseMix = whiteA;
    loose = 1. - smoothstep(.965, .995, gather);
    alpha = smoothstep(T_GATHER + aSeed.y * 1.6, T_GATHER + aSeed.y * 1.6 + 1.3, uTime);
    alpha *= mix(step(fract(aSeed.z * 37.7 + aSeed.x), .09), mix(1., .30, step(.5, loose)), smoothstep(.15, .9, gather));

    if (morph > 0.) {
      float m = morph * (1. - morph) * 4.;
      vec3 q = mix(A, B, morph);
      q = swirl(q, m * (.5 + .7 * aSeed.w));
      q += (flow(q * 1.1 + 3.) * .55 + vec3(0., .35, 0.)) * m * (.35 + aSeed.z);
      pos = q;
      color = mix(colA, colB, morph) + spark * m * .22;
      fill = mix(fillA, fillB, morph);
      phraseMix = mix(whiteA, whiteB, morph);
      loose = smoothstep(.02, .10, morph) * (1. - smoothstep(.93, .99, morph));
      // Part of the form stays lit while it dissolves, the rest dims in flight.
      alpha = mix(1., .16 + .5 * step(aSeed.x, .16), smoothstep(0., .5, m));
    }

    if (away > 0.) {
      float g = away * away;
      vec3 q = pos;
      q.x += g * (1.35 + .9 * aSeed.y);
      q.y += sin(q.x * 1.25 - uClock * 1.1 + q.z) * .30 * sat(away) + g * .16 * (aSeed.z - .25);
      q.z += cos(q.x * 1.1 + aSeed.w * 3.) * .35 * sat(away);
      q += flow(q * 1.4) * .25 * sat(away * .8);
      float drop = step(aSeed.z, .34);
      loose = max(loose, smoothstep(.05, .35, away) * drop);
      pos = q;
      alpha *= 1. - smoothstep(.9 + .5 * aSeed.w, 2.1, away);
      if (loose > .5) alpha *= .6;
      fill *= 1. - smoothstep(0., .5, away);
      phraseMix = mix(phraseMix, 1., smoothstep(.1, .7, away) * .8);
    }

    if (inTitle && forming > 0.) {
      float m = forming * (1. - forming) * 4.;
      pos = mix(pos, X, forming) + flow(X * 1.5 + aSeed.w * 2.) * m * .22;
      color = mix(color, colX, smoothstep(.3, .95, forming)) + spark * m * .25;
      fill = mix(vec3(0.), colX * .10, smoothstep(.9, 1., forming));
      loose = 1. - smoothstep(.95, .992, forming);
      alpha = mix(alpha, loose > .5 ? .15 : 1., smoothstep(0., .4, forming));
      phraseMix = 1.;
      if (leave > 0.) {
        vec3 burst = normalize(vec3(aTitle.xy * vec2(.55, 1.6), (aSeed.y - .35) * 1.6) + 1e-4);
        vec3 far = X + burst * (1.2 + 3.2 * aSeed.w);
        pos = mix(X, far, leave) + flow(X * 1.3 + leave * 2.) * leave * (1. - leave) * 1.7;
        loose = smoothstep(.002, .02, leave);
        color = mix(colX, spark, leave);
        alpha = (1. - smoothstep(.35, .98, leave)) * mix(.4, step(aSeed.z, .22), smoothstep(.05, .6, leave));
      }
    }
    density = sat(dot(color, vec3(.35, .45, .2)) * 1.5);
  }

  // ---- Pointer: a soft bow wave through the particles -------------------
  vec4 clip = projectionMatrix * viewMatrix * vec4(pos, 1.);
  if (uPointer.z > .001) {
    vec2 d = clip.xy / clip.w - uPointer.xy;
    d.x *= uRes.x / uRes.y;
    float k = exp(-dot(d, d) * 42.) * uPointer.z;
    pos.xy += normalize(d + 1e-4) * k * .30 * (.5 + aSeed.x);
    pos.z += k * .5 * aSeed.y;
    loose = max(loose, step(.12 + .9 * aSeed.z, k));
    color += VIOLET * k * .25;
    clip = projectionMatrix * viewMatrix * vec4(pos, 1.);
  }

  if (alpha < .004 || clip.w < .3) { hide(); return; }

#ifdef SEATED
  // Seated particles snap to the glyph grid; the nearest one owns the cell.
  if (loose > .5 || alpha < aSeed.w * .98) { hide(); return; }
  vec2 px = (clip.xy / clip.w * .5 + .5) * uRes;
  vec2 cell = floor(px / uCell);
  vec2 centre = (cell + .5) * uCell;
  clip.xy = (centre / uRes * 2. - 1.) * clip.w;
  gl_Position = clip;
  gl_PointSize = uCell.y;

  float row = cell.y;
  float phrase = mod(cell.x + row * 5., 14.);
  float ramp = 14. + floor(sat(density) * 9.);
  vGlyph = phraseMix > .5 ? phrase : ramp;
  vColor = color * (phraseMix > .5 ? 1.25 : 1.1);
  vFill = fill;
  vAlpha = 1.;
  vSoft = 0.;
#else
  if (loose <= .5) { hide(); return; }
  // Thin lens: sparks off the focal plane open into bokeh discs.
  float dist = clip.w;
  float coc = abs(dist - uFocus) / dist * uFocus * .055;
  float hero = step(.985, fract(aSeed.y * 53.1 + aSeed.x));
  coc *= ambient ? 1. : mix(.12, .6, hero);
  float unit = uPxPerUnit / dist;
  float core = (ambient ? .012 : .0115 + .012 * hero + .007 * aSeed.x) * unit;
  float size = max(core * 2., 1.6) + coc * unit;
  gl_Position = clip;
  gl_PointSize = min(size, uRes.y * .12);
  float spread = max(core * 2., 1.6) / size;
  vAlpha = alpha * mix(1., spread * spread, .86) * (ambient ? .38 : .42);
  vSoft = smoothstep(.75, .25, spread);
  vGlyph = 24. + floor(aSeed.x * 39.99);
  vFill = vec3(size > uCell.y * .8 ? 1. : 0.);
  vColor = color * 1.4 + spark * .10;
#endif
}
`

export const particleFragment = /* glsl */ `
precision highp float;
uniform sampler2D uAtlas;
uniform vec2 uCell;
varying vec3 vColor;
varying vec3 vFill;
varying float vAlpha;
flat varying float vGlyph;
flat varying float vSoft;

void main() {
  vec2 p = gl_PointCoord;
#ifdef SEATED
  p.x = (p.x - .5) * uCell.y / uCell.x + .5;
  if (p.x < 0. || p.x > 1.) discard;
  vec2 tile = vec2(mod(vGlyph, 8.), floor(vGlyph / 8.));
  float ink = texture2D(uAtlas, (tile + p) / 8., -.6).r;
  gl_FragColor = vec4(vColor * ink + vFill, 1.);
#else
  float r = length(p - .5) * 2.;
  if (r > 1.) discard;
  float dotShape = exp(-r * r * 4.5) * (1. - r * r);
  float disc = smoothstep(1., .82, r) * (.55 + .45 * smoothstep(.45, .95, r));
  gl_FragColor = vec4(vColor * mix(dotShape * 1.5, disc, vSoft) * vAlpha, 1.);
#endif
}
`

export const fieldVertex = /* glsl */ `
void main() { gl_Position = vec4(position.xy, .9999, 1.); }
`

// Shockwave and light blade, drawn as code on the same glyph grid.
export const fieldFragment = /* glsl */ `
${common}
uniform sampler2D uAtlas;
uniform vec2 uRes, uCell;
uniform float uPulseAge, uSweep, uWorldPerPx, uClock;

float noise1(float x) {
  float i = floor(x), t = fract(x);
  t = t * t * (3. - 2. * t);
  return mix(hash(vec2(i, 7.)), hash(vec2(i + 1., 7.)), t);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 cell = floor(px / uCell);
  vec2 w = ((cell + .5) * uCell - uRes * .5) * uWorldPerPx;
  float rnd = hash(cell);
  float tick = hash(cell + floor(uClock * 9. + rnd * 9.));
  vec3 col = vec3(0.);
  float lum = 0.;

  if (uPulseAge > 0. && uPulseAge < 2.4) {
    float age = uPulseAge;
    vec2 q = vec2(max(0., abs(w.x) - 1.25), w.y);
    float d = length(q);
    float R = .22 + 2.5 * age + .55 * age * age;
    float fade = 1. - smoothstep(.9, 2.3, age);
    float x = d - R;
    float ring = exp(-pow(x / (.10 + .05 * age), 2.));
    vec2 dir = normalize(vec2(w.x * .8, w.y) + 1e-4);
    float ang = atan(dir.y, dir.x) * 9.;
    float ray = noise1(ang * 2.6 + 40.) * .65 + noise1(ang * 6.1 + 90.) * .35;
    float tail = x < 0. ? exp(x * 1.15) * smoothstep(.40, .72, ray + .22 * exp(x * 3.)) : 0.;
    float lead = x > 0. ? exp(-x * 4.5) * step(.62, ray) * step(.55, rnd) : 0.;
    float strays = x < 0. ? step(.972, rnd) * exp(x * .7) : 0.;
    lum = (ring * 1.15 + tail * .42 * (.4 + .6 * tick) + lead * .6 + strays * .7) * fade;
    // Keep the lettering itself clear.
    lum *= 1. - .85 * exp(-pow(max(0., abs(w.x) - 1.8) * 4., 2.) - pow(w.y * 2.3, 2.)) * smoothstep(.12, .35, age);
    col = mix(titleColor(w.x * .7), WHITE, sat(ring * .8 + strays * .5)) * lum;
  }

  if (uSweep > -.1 && uSweep < 1.35) {
    float front = (uSweep * 1.35 - .15 - .5) * 3.5;
    float x = w.x - front + w.y * .42;
    float blade = exp(-x * x * 900.) * exp(-w.y * w.y * 1.1);
    float trail = x < 0. ? exp(x * 2.6) * exp(-w.y * w.y * 3.) * step(.90, hash(vec2(cell.y, floor(cell.x * .15)))) : 0.;
    float env = smoothstep(-.1, .12, uSweep) * (1. - smoothstep(1., 1.3, uSweep));
    col += (mix(VIOLET, WHITE, .6) * blade * .8 + VIOLET * trail * .5) * env;
    lum += (blade + trail) * env;
  }

  if (lum < .012) discard;
  float g = 24. + floor(tick * 39.99);
  vec2 p = fract(px / uCell);
  p.y = 1. - p.y;
  vec2 tile = vec2(mod(g, 8.), floor(g / 8.));
  float ink = textureLod(uAtlas, (tile + p) / 8., log2(80. / uCell.y) - .6).r;
  gl_FragColor = vec4(col * (ink * .8 + .02), 1.);
}
`

export const finalFragment = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse, tGlow;
uniform vec2 uRes, uLight;
uniform float uClock, uWarmth, uHaze;
varying vec2 vUv;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.);
}

void main() {
  vec2 uv = vUv;
  vec2 c = uv - .5;
  float r2 = dot(c, c);

  // Slight lens dispersion towards the corners.
  vec2 ca = c * r2 * .006;
  vec3 col;
  col.r = texture2D(tDiffuse, uv + ca).r;
  col.g = texture2D(tDiffuse, uv).g;
  col.b = texture2D(tDiffuse, uv - ca).b;

  // Volumetric shafts: march the blurred glow towards the light.
  float jitter = hash(gl_FragCoord.xy + fract(uClock) * 61.);
  vec2 stepv = (uLight - uv) / 18.;
  vec2 q = uv + stepv * jitter;
  vec3 shaft = vec3(0.);
  float w = 1.;
  for (int i = 0; i < 16; i++) {
    shaft += texture2D(tGlow, q).rgb * w;
    q += stepv;
    w *= .90;
  }
  col += shaft * .0016;

  // Near-black studio backdrop with a breath of violet and blue.
  vec2 a = c * vec2(uRes.x / uRes.y, 1.);
  float drift = .5 + .5 * sin(uClock * .13);
  vec3 bg = vec3(.0022, .0016, .0050);
  bg += vec3(.011, .005, .022) * exp(-dot(a - vec2(-.75, .42), a - vec2(-.75, .42)) * (2.2 + drift));
  bg += vec3(.003, .006, .018) * exp(-dot(a - vec2(.8, -.35), a - vec2(.8, -.35)) * (2.6 - drift));
  bg += mix(vec3(.012, .009, .022), vec3(.020, .007, .016), uWarmth) * uHaze * exp(-dot(a, a) * 5.);
  col += bg;

  col *= 1. - .85 * smoothstep(.16, .62, r2);
  col = aces(col * .98);
  col = max(mix(vec3(dot(col, vec3(.2126, .7152, .0722))), col, 1.18), 0.);
  col = pow(col, vec3(1.12));
  col = mix(col * 12.92, 1.055 * pow(max(col, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, col));
  col += (hash(gl_FragCoord.xy + fract(uClock * 7.) * 113.) - .5) / 110.;
  gl_FragColor = vec4(col, 1.);
}
`
