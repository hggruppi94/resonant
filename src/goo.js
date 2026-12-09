// Goo: the glossy, iridescent liquid the Opal world is made of (Hayden shared a picture of a pastel
// dreamscape of melting rainbow-sheened goo, bubbles and dripping islands and asked for a world like it).
// Everything here is unlit, like the rest of the realms: the sheen, the highlight and the rim are faked in
// the shader from the view angle, so the goo needs no lights and costs one draw call per shape.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// The pastel sky the goo sits in. Bright on purpose: this is the one world that is not set at night.
export const SKY = { top: '#14a8e6', mid: '#6fdcf5', horizon: '#fff0b8', low: '#4cc8ec' };
// The goo's own body colours: pale periwinkle and lilac, with the rainbow sheen laid over them.
const BODY = ['#8fb0ff', '#d39cff'];

// A cosine rainbow: the thin-film colours of a soap bubble or an oil slick, cycling as t rises.
const FILM = 'vec3 film(float t){ return .5 + .5 * cos(6.2832 * (vec3(0., .33, .67) + t)); }';

// Shared vertex code. The goo wobbles along its normals (harder on the beat), so even the
// castles look soft. With SEA defined, the flat plane becomes a rolling liquid floor instead,
// its normal worked out from the slope of the waves.
const VERT = `
uniform float time, wob, wf, pulse, off;
varying vec3 vN, vW;
varying float vD;
float wave(vec2 p){ return sin(p.x * .045 + time * .8) * 1.1 + cos(p.y * .05 + time * 1.1) * 1.2 + sin((p.x + p.y) * .022 + time * .5) * 1.8 + sin(p.x * .21 - p.y * .17 + time * 2.) * .25; }
void main(){
  vec3 p = position, n = normal;
#ifdef SEA
  vec2 q = vec2(p.x, p.z - off);
  p.y = wave(q);
  float e = 1.5; n = normalize(vec3(wave(q - vec2(e, 0.)) - wave(q + vec2(e, 0.)), 2. * e, wave(q - vec2(0., e)) - wave(q + vec2(0., e))));
#else
  p += n * sin(p.y * wf + time * 2.1) * sin((p.x + p.z) * wf * .8 + time * 1.4) * wob * (1. + pulse);
#endif
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  vec4 w = m * vec4(p, 1.);
  vN = normalize(mat3(m) * n); vW = w.xyz;
  vec4 mv = viewMatrix * w; vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

// The look: a pale body that turns to rainbow towards the edges and drifts in slow swirls, a sharp
// highlight from a sun high behind you, a bright rim, and a fade into the sky's haze with distance.
const FRAG = `
uniform vec3 b0, b1, light, haze;
uniform float time, opacity, hazeK;
varying vec3 vN, vW;
varying float vD;
${FILM}
void main(){
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(cameraPosition - vW);
  float ndv = clamp(dot(n, v), 0., 1.), fr = pow(1. - ndv, 2.2);
  vec3 body = mix(b0, b1, .5 + .5 * sin(vW.y * .06 + vW.x * .03 + time * .2));
  vec3 sheen = film(ndv * 1.4 + vW.y * .015 + sin(vW.x * .04 + vW.z * .03 + time * .3) * .35 + time * .04);
  vec3 c = mix(body, sheen * 1.1, .42 + .45 * fr);
  vec3 L = normalize(vec3(.35, .85, .4)), h = normalize(L + v);
  float nh = max(dot(n, h), 0.);
  c *= .62 + .38 * max(dot(n, L), 0.);
  c += light * (pow(nh, 90.) * 1.8 + pow(nh, 14.) * .22 + fr * .55);
  c = mix(c, haze, clamp(1. - exp(-vD * hazeK), 0., .6));
  gl_FragColor = vec4(c, opacity);
}`;

// A goo material. pal is the stage palette as THREE.Colors (light comes from pal[3]).
// Every goo material shares the clock, so all of it wobbles together; tick() moves it.
const shared = { time: { value: 0 }, pulse: { value: 0 } };
export function tick(t, pulse) { shared.time.value = t; shared.pulse.value = pulse; }

export function gooMaterial(pal, { wob = 0.08, wf = 10, sea = false, hazeK = 0.0045, transparent = false } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, defines: sea ? { SEA: '' } : {},
    side: THREE.DoubleSide, fog: false, transparent, depthWrite: !transparent,
    uniforms: {
      time: shared.time, pulse: shared.pulse, wob: { value: wob }, wf: { value: wf }, off: { value: 0 }, opacity: { value: 1 },
      b0: { value: new THREE.Color(BODY[0]) }, b1: { value: new THREE.Color(BODY[1]).lerp(pal[2], 0.15) },
      light: { value: pal[3].clone() }, haze: { value: new THREE.Color(SKY.horizon).lerp(new THREE.Color(SKY.mid), 0.5) }, hazeK: { value: hazeK },
    },
  });
}

// Bubbles: nearly clear in the middle, a rainbow film at the edge and a bright window highlight.
export function bubbleMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { time: shared.time, opacity: { value: 1 } },
    vertexShader: `varying vec3 vN, vW;
      void main(){ mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix;
      #endif
        vec4 w = m * vec4(position, 1.); vN = normalize(mat3(m) * normal); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float time, opacity; varying vec3 vN, vW; ${FILM}
      void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        float ndv = clamp(dot(n, v), 0., 1.), fr = pow(1. - ndv, 3.);
        vec3 h = normalize(normalize(vec3(.35, .85, .4)) + v); float sp = pow(max(dot(n, h), 0.), 120.);
        vec3 c = film(ndv * 2. + vW.y * .02 + time * .1) * .9 + vec3(1.) * sp * 2.;
        gl_FragColor = vec4(c, (.06 + fr * .75 + sp) * opacity); }`,
  });
}

// The sky: a pastel gradient from deep cyan overhead to a warm cream horizon, with faint rainbow
// streamers swirling through it. Drawn far away and ignoring fog, like the horizon realm's sky.
export function gooSky() {
  const c = k => new THREE.Color(SKY[k]);
  const m = new THREE.Mesh(new THREE.SphereGeometry(520, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { time: shared.time, top: { value: c('top') }, mid: { value: c('mid') }, hor: { value: c('horizon') }, low: { value: c('low') } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 top, mid, hor, low; uniform float time; varying vec3 d; ${FILM}
      void main(){ float h = d.y;
        vec3 c = h > 0. ? mix(hor, mix(mid, top, smoothstep(.25, .9, h)), smoothstep(0., .25, h)) : mix(hor, low, smoothstep(0., .35, -h));
        // Ribbons of sheen: bands of a slow swirling field, coloured by the rainbow film.
        float a = atan(d.z, d.x), s = sin(a * 3. + h * 7. + sin(a * 2. - time * .07) * 2. + time * .05);
        float band = smoothstep(.82, 1., s) * smoothstep(-.1, .3, h) * (1. - smoothstep(.75, 1., h));
        c = mix(c, film(a * .5 + h * 2. + time * .03) * 1.1, band * .45);
        gl_FragColor = vec4(c * 1.25, 1.); }`,
  }));
  m.renderOrder = -1;
  return m;
}

// ---- Shapes. All built once per realm and drawn as instances. ----

// A soft upright finger of goo: a lathe with a few blobby necks and a round top.
function spire(h, r, seed) {
  const pts = [new THREE.Vector2(r * 1.15, 0)];
  for (let i = 1; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(r * (1.25 - 0.5 * t) * (1 + 0.06 * Math.sin(t * 7 + seed) + 0.18 * (1 - t) ** 4), t * h)); }
  const rt = pts[pts.length - 1].x;
  for (let i = 1; i <= 6; i++) { const a = i / 6 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0001, Math.cos(a) * rt), h + Math.sin(a) * rt)); }
  return new THREE.LatheGeometry(pts, 20);
}

// A drip: one smooth lathe that flares where it leaves the goo, thins as it stretches, and swells into
// a teardrop at the end, so it reads as liquid rather than a pin with a ball on it. Hangs down from y 0.
function drip(len, r) {
  const P = [[1.8, 0.03], [1.15, -len * 0.08], [0.75, -len * 0.25], [0.55, -len * 0.6], [0.62, -len * 0.88],
    [0.95, -len - r * 0.3], [1.2, -len - r * 0.9], [1.05, -len - r * 1.5], [0.55, -len - r * 2], [0.0001, -len - r * 2.15]];
  return [new THREE.LatheGeometry(P.map(([k, y]) => new THREE.Vector2(k === 0.0001 ? k : k * r, y)).reverse(), 9)];
}

// Drips hung round a rim of radius R at height y.
function rimDrips(n, R, y, rand, [lo, hi] = [0.15, 0.6]) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + rand() * 0.4, len = lo + rand() * (hi - lo);
    for (const g of drip(len, 0.035 + rand() * 0.04)) out.push(g.translate(Math.cos(a) * R, y, Math.sin(a) * R));
  }
  return out;
}

const seeded = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const flat = geos => mergeGeometries(geos.map(g => (g.index ? g.toNonIndexed() : g)));

// A melting castle, about 1 unit tall: a soft mound with spires of different heights and goo
// dripping off its edge. Its base sits at y 0.
export function castleGeo(seed = 1) {
  const rand = seeded(seed), geos = [];
  const mound = [new THREE.Vector2(0.62, 0)];
  for (let i = 1; i <= 8; i++) { const t = i / 8; mound.push(new THREE.Vector2(Math.max(0.0001, 0.62 * Math.cos(t * Math.PI / 2) ** 0.6), 0.22 * Math.sin(t * Math.PI / 2))); }
  geos.push(new THREE.LatheGeometry(mound, 24));
  const n = 3 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const main = i === 0, a = rand() * Math.PI * 2, d = main ? 0 : 0.18 + rand() * 0.22;
    const h = main ? 0.85 + rand() * 0.15 : 0.3 + rand() * 0.4, r = main ? 0.13 : 0.06 + rand() * 0.05;
    geos.push(spire(h, r, rand() * 6).translate(Math.cos(a) * d, 0.08, Math.sin(a) * d));
  }
  geos.push(...rimDrips(9, 0.5, 0.12, rand, [0.05, 0.16]));
  return flat(geos);
}

// A floating dripping plateau, 1 unit across: a flat top with a rounded rim, a belly that tapers
// underneath, and long drips hanging off its edge. With towers, a little castle stands on top.
export function islandGeo(seed = 2, towers = false) {
  const rand = seeded(seed), geos = [];
  // The belly tapers from a point underneath out to the rim, the rim rolls over, and the top is nearly flat.
  const prof = [new THREE.Vector2(0.0001, -0.55)];
  for (let i = 1; i <= 8; i++) { const t = i / 8; prof.push(new THREE.Vector2(0.44 * Math.sin(t * Math.PI / 2) ** 0.7, -0.55 + 0.47 * t * t)); }
  for (let i = 1; i <= 6; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI; prof.push(new THREE.Vector2(0.44 + Math.cos(a) * 0.06, -0.02 + Math.sin(a) * 0.06)); }
  prof.push(new THREE.Vector2(0.2, 0.045), new THREE.Vector2(0.0001, 0.05));
  geos.push(new THREE.LatheGeometry(prof, 28));
  geos.push(...rimDrips(12, 0.48, -0.02, rand, [0.12, 0.5]));
  if (towers) for (let i = 0; i < 3; i++) { const a = rand() * 6.3, d = rand() * 0.22; geos.push(spire(0.18 + rand() * 0.3, 0.04 + rand() * 0.03, rand() * 6).translate(Math.cos(a) * d, 0.0, Math.sin(a) * d)); }
  return flat(geos);
}

// A melting cube, 1 unit wide, with goo running off its lower edges.
export function meltCubeGeo(seed = 3) {
  const rand = seeded(seed), geos = [new RoundedBoxGeometry(1, 1, 1, 4, 0.16)];
  for (let i = 0; i < 10; i++) {
    const side = i % 4, u = rand() - 0.5, x = side < 2 ? u : (side === 2 ? -0.45 : 0.45), z = side < 2 ? (side ? 0.45 : -0.45) : u;
    for (const g of drip(0.15 + rand() * 0.45, 0.04 + rand() * 0.03)) geos.push(g.translate(x, -0.42, z));
  }
  return flat(geos);
}

// The goo drop, Opal's own enemy: a teardrop pointing up, so it reads as a drop of liquid.
export function dropGeo() {
  const pts = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16, a = t * Math.PI; pts.push(new THREE.Vector2(Math.max(0.0001, Math.sin(a) * (1 - t) ** 0.8 * 1.15), -Math.cos(a) * (1 + t * 0.6))); }
  return new THREE.LatheGeometry(pts, 20);
}
