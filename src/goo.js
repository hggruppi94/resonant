// Goo: the glossy, iridescent liquid the Opal world is made of (Hayden shared a picture of a pastel
// dreamscape of melting rainbow-sheened goo, bubbles and dripping islands and asked for a world like it).
// Everything here is unlit, like the rest of the realms: the sheen, the highlight and the rim are faked in
// the shader from the view angle, so the goo needs no lights and costs one draw call per shape.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// The pastel sky the goo sits in. Bright on purpose: this is the one world that is not set at night.
export const SKY = { top: '#14a8e6', mid: '#6fdcf5', horizon: '#fff0b8', low: '#4cc8ec' };
// The goo's marble colours, in order along the swirl (from Hayden's second reference: a holographic liquid
// of deep violet and blue running into cyan, hot pink, orange and gold).
// The colours of the streaks that run through the goo, in order (from Hayden's holographic reference),
// lightened so they sit in the dreamscape's pastel goo rather than turning it heavy.
const RAMP = ['#7a5cff', '#4f8dff', '#3fe0ff', '#ff6fd6', '#ffbf63', '#b48cff'];
// The goo's own glassy body: pale sky blue to lilac, as in the dreamscape.
const BODY = ['#2fb4ff', '#6f8dff'];

// A cosine rainbow: the thin-film colours of a soap bubble or an oil slick, cycling as t rises.
const FILM = 'vec3 film(float t){ return .5 + .5 * cos(6.2832 * (vec3(0., .33, .67) + t)); }';

// The sky as a function of direction, shared by the sky itself and by every reflection in the goo and the
// water, so what they mirror is the sky you actually see. Colours come from SKY; d must be normalized.
const c3 = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`; };
const SKYF = `vec3 skyAt(vec3 d, float time){ float h = d.y;
  vec3 top = ${c3(SKY.top)}, mid = ${c3(SKY.mid)}, hor = ${c3(SKY.horizon)}, low = ${c3(SKY.low)};
  vec3 c = h > 0. ? mix(hor, mix(mid, top, smoothstep(.25, .9, h)), smoothstep(0., .25, h)) : mix(hor, low, smoothstep(0., .35, -h));
  // The tiny offset keeps atan defined when d points straight up (a reflection off a flat top), where
  // atan(0, 0) gives NaN and the bloom would spread it across the whole screen.
  float a = atan(d.z, d.x + 1e-4), s = sin(a * 3. + h * 7. + sin(a * 2. - time * .07) * 2. + time * .05);
  float band = smoothstep(.82, 1., s) * smoothstep(-.1, .3, h) * (1. - smoothstep(.75, 1., h));
  return mix(c, film(a * .5 + h * 2. + time * .03) * 1.1, band * .45) * 1.35; }`;

// Shared vertex code. The goo wobbles along its normals (harder on the beat), so even the
// castles look soft. With SEA defined, the flat plane becomes a rolling liquid floor instead,
// its normal worked out from the slope of the waves.
// The varyings are centroid because the scene is drawn with several samples a pixel: on a sliver of a triangle, such as the
// sea at the horizon, the pixel's middle lies off the triangle, and values worked out there are wildly wrong (NaN, once
// normalised), which the bloom spread into black flashes. Centroid keeps them inside the triangle.
const VERT = `
uniform float time, wob, wf, pulse, off;
uniform float pscale;
centroid varying vec3 vN, vW, vP;
centroid varying float vD;
// Slow, round swells, so the sea moves like thick goo rather than choppy water.
float wave(vec2 p){ return sin(p.x * .04 + time * .5) * 1.4 + cos(p.y * .045 + time * .65) * 1.5 + sin((p.x + p.y) * .02 + time * .3) * 2.2 + sin(p.x * .12 - p.y * .1 + time * 1.) * .45; }
void main(){
  vec3 p = position, n = normal;
#ifdef SEA
  vec2 q = vec2(p.x, p.z - off);
  p.y = wave(q);
  // The marble rides along with the sea's waves, so the colours flow past rather than sliding over it.
  vP = vec3(q.x, p.y, q.y) * .05;
  float e = 1.5; n = normalize(vec3(wave(q - vec2(e, 0.)) - wave(q + vec2(e, 0.)), 2. * e, wave(q - vec2(0., e)) - wave(q + vec2(0., e))));
#else
  // The marble is painted in the shape's own space, so it stays put on the goo as the shape drifts by;
  // each copy is offset by its instance number so no two castles share a pattern.
  vP = p * pscale;
#ifdef USE_INSTANCING
  vP += float(gl_InstanceID) * 1.7;
#endif
  // Gooey: a fine jiggle plus a big, slow swell that rolls up and down each shape like thick liquid.
  float ph = 0.;
#ifdef USE_INSTANCING
  ph = float(gl_InstanceID) * 2.3;
#endif
  p += n * (sin(p.y * wf + time * 2.1) * sin((p.x + p.z) * wf * .8 + time * 1.4) * (1. + pulse)
          + sin(p.y * 3. - time * 1.3 + ph) * 1.6) * wob;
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

// The look (Hayden's two references together): pale glassy goo, as clear and blue as the dreamscape's,
// with rainbow streaks flowing through it and raised glossy rims along the streaks, like the holographic
// disc. The middle of each surface lets the sky colour through, so it reads as translucent; the edges turn
// to rainbow film; a sharp highlight from a sun high behind you; a light fade into the haze with distance.
const FRAG = `
uniform vec3 r0, r1, r2, r3, r4, r5, b0, b1, light, haze, see;
uniform float time, opacity, hazeK, bump, clear;
centroid varying vec3 vN, vW, vP;
centroid varying float vD;
${FILM}
${SKYF}
vec3 ramp(float t){
  t = fract(t) * 5.;
  return t < 1. ? mix(r0, r1, t) : t < 2. ? mix(r1, r2, t - 1.) : t < 3. ? mix(r2, r3, t - 2.) : t < 4. ? mix(r3, r4, t - 3.) : mix(r4, r5, t - 4.);
}
float marble(vec3 P){
  float a = sin(P.x * 1.7 + sin(P.y * 2.3 + time * .2) * 1.2);
  float b = sin(P.z * 1.9 + sin(P.x * 1.4 - time * .15) * 1.4 + a);
  return sin(P.y * 1.3 + a * 1.6 + b * 1.3 + time * .1);
}
void main(){
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  // Never behind the eye: a negative distance would make every fade below grow without limit.
  float dist = max(vD, 0.);
  float m = marble(vP);
  // Streaks run along the marble's crests; a raised rim stands up along each one. Both fade with distance,
  // where they are too fine to draw and would only shimmer.
  float fade = exp(-dist * .008), streak = smoothstep(-.2, .85, m) * exp(-dist * .0015);
  float h = pow(max(0., 1. - abs(m - .7)), 5.) * bump * fade;
  vec3 dpx = dFdx(vW), dpy = dFdy(vW), r1 = cross(dpy, n), r2 = cross(n, dpx);
  float det = dot(dpx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  // At a shape's edge det can be exactly 0, or endless when the next pixel over misses the shape. Normalising either gives
  // NaN, which the bloom spreads into a black flash, so such a pixel keeps its plain, unbent normal.
  vec3 bent = abs(det) * n - grad;
  float bl = dot(bent, bent);
  if (bl > 1e-24 && bl < 1e24) n = bent * inversesqrt(bl);
  vec3 v = normalize(cameraPosition - vW);
  float ndv = clamp(dot(n, v), 0., 1.), fr = pow(1. - ndv, 2.2);
  vec3 L = normalize(vec3(.35, .85, .4)), hv = normalize(L + v);
  float nh = max(dot(n, hv), 0.), dif = max(dot(n, L), 0.);
#ifdef SEA
  // Water (Hayden's third set of references): clear, bright blue, deeper looking down and turning to the
  // sky's colour at a glancing angle, with thin rainbow slicks swirling on it and sharp sun glints.
  vec3 w = mix(vec3(0., .3, .85), vec3(.1, .62, 1.), .5 + .5 * sin(vP.x * 1.3 + vP.z * .9 + time * .2));
  // Reflective: the water mirrors the real sky above it, most strongly at a glancing angle.
  // The reflection always looks up a little: at a glancing angle the waves would otherwise reflect the
  // sharp cream band at the horizon in jagged white patches.
  vec3 R = reflect(-v, n); R.y = max(R.y, .08); R = normalize(R);
  w = mix(w, skyAt(R, time), .15 + .6 * fr);
  float slick = smoothstep(.82, .98, m) * fade;
  w = mix(w, film(m * .8 + vP.x * .3 + time * .04) * 1.15, slick * .7);
  w += light * (pow(nh, 260.) * 4. + pow(nh, 40.) * .3);
  w = mix(w, haze, clamp(1. - exp(-dist * hazeK), 0., .5));
  gl_FragColor = vec4(w, opacity);
  return;
#endif
  vec3 c = mix(b0, b1, .5 + .5 * sin(vP.y * 1.1 + vP.x * .7 + time * .15));
  // Hayden asked for more colour, like holographic plastic. One hue field drives all of it (the marble,
  // the view angle and height), because laying two rainbows of different hues over each other averages
  // them to grey. Streaks of it cover most of the goo; the edges show the same field shifted round.
  float hue = m * .45 + ndv * .6 + vP.y * .12 + time * .015;
  c = mix(c, ramp(hue) * 1.12, streak * .95);
  c = mix(c, ramp(hue + .35) * 1.15, smoothstep(.3, .9, 1. - ndv) * .6);
  // Brighter: shading is soft, so the goo glows rather than going dark on its shaded side.
  c *= .6 + .4 * dif;
  // Reflective: every surface mirrors the sky (its gradient and rainbow streamers), faintly where it faces
  // you and strongly towards its edges, like wet glossy goo.
  // Hayden, Dec 29: more shine, iridescence and gloss, "reflective and visually dimensional". So the mirror
  // is stronger (a faint reflection even face on, nearly a mirror at the edges) ...
  vec3 rf = skyAt(reflect(-v, n), time);
  c = mix(c, rf, .04 + .4 * fr) + rf * fr * .1;
  // ... opal's play of colour: small patches of pure spectral colour, set deep in the surface, that change
  // hue as you move past them (the hue turns with the view angle), the way a real opal flashes ...
  vec3 cell = floor(vP * 2.6 + vec3(m * .4)); float ck = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float fleck = smoothstep(.55, .95, ck) * smoothstep(.2, .8, .5 + .5 * sin(dot(vP, vec3(3.1, 2.3, 2.7)) + ck * 6.3)) * fade;
  c = mix(c, film(ck * 3. + ndv * 1.6 + time * .02) * 1.3, fleck * .85);
  // ... a clear-coat rim whose colour slides round the rainbow towards the edge, like the film on a pearl ...
  c = mix(c, film(ndv * 1.8 + vP.y * .05 + time * .03) * 1.2, fr * .45);
  // ... and the plastic's hard highlight, now with a second, smaller glint from a light low on the other
  // side and a broad soft window, so every round surface carries a few bright points of shine.
  vec3 L2 = normalize(vec3(-.6, .25, .7)); float nh2 = max(dot(n, normalize(L2 + v)), 0.);
  c += light * (pow(nh, 200.) * 3.5 + pow(nh, 30.) * .4 + pow(nh, 6.) * .08 + fr * .15) + light * (pow(nh2, 160.) * 1.8 + pow(nh2, 24.) * .12);
  c = mix(c, haze, clamp(1. - exp(-dist * hazeK * .45), 0., .35));
  // Translucent like clear plastic: you see through the middle of a surface facing you, while its edges
  // and highlights stay solid. clear is how see-through the middle gets (0 is opaque).
  float a = 1. - clear * (1. - fr) * (1. - smoothstep(.3, 1., pow(nh, 30.)));
  a = max(a, .35);
  gl_FragColor = vec4(c, opacity * a);
}`;

// A goo material. pal is the stage palette as THREE.Colors (light comes from pal[3]).
// Every goo material shares the clock, so all of it wobbles together; tick() moves it.
const shared = { time: { value: 0 }, pulse: { value: 0 } };
export function tick(t, pulse) { shared.time.value = t; shared.pulse.value = pulse; }

export function gooMaterial(pal, { wob = 0.08, wf = 7, sea = false, hazeK = 0.0045, transparent = false, pscale = 5, bump = 1.2, clear = sea ? 0 : 0.3 } = {}) {
  // See-through goo is drawn after the water and sky, so they show through it. It still writes depth,
  // so a structure hides what is behind its far side instead of flickering as the draw order changes.
  if (clear > 0) transparent = true;
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, defines: sea ? { SEA: '' } : {},
    // See-through goo draws only its outside: with both sides, the inside of a tube shows through in
    // bands wherever its back faces happen to be drawn before its front ones.
    side: clear > 0 ? THREE.FrontSide : THREE.DoubleSide, fog: false, transparent, depthWrite: !transparent || clear > 0,
    uniforms: {
      time: shared.time, pulse: shared.pulse, wob: { value: wob }, wf: { value: wf }, off: { value: 0 }, opacity: { value: 1 },
      pscale: { value: pscale }, bump: { value: bump }, clear: { value: clear },
      ...Object.fromEntries(RAMP.map((c, i) => ['r' + i, { value: new THREE.Color(c) }])),
      b0: { value: new THREE.Color(BODY[0]) }, b1: { value: new THREE.Color(BODY[1]) }, see: { value: new THREE.Color(SKY.mid) },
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
    fragmentShader: `uniform float time; varying vec3 d; ${FILM} ${SKYF}
      void main(){ gl_FragColor = vec4(skyAt(normalize(d), time), 1.); }`,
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
  // Gooier: half again as many drips as asked for, each a little fatter and longer.
  const out = []; n = Math.round(n * 1.5); lo *= 1.3; hi *= 1.4;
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

// Droplets beaded on the goo: clear glossy domes that catch the rainbow at their edges and a sharp
// window highlight, like the drops resting on the liquid in Hayden's reference.
export function beadMaterial() {
  const m = bubbleMaterial();
  m.fragmentShader = m.fragmentShader.replace('(.06 + fr * .75 + sp)', '(.22 + fr * .7 + sp)').replace('* .9 + vec3(1.) * sp * 2.', '* 1.1 + vec3(1.) * sp * 3.');
  return m;
}
// The sea's height at a point, the same sum of waves the SEA shader uses, so beads can sit on it.
export function seaHeight(x, z) {
  const t = shared.time.value;
  return Math.sin(x * 0.04 + t * 0.5) * 1.4 + Math.cos(z * 0.045 + t * 0.65) * 1.5 + Math.sin((x + z) * 0.02 + t * 0.3) * 2.2 + Math.sin(x * 0.12 - z * 0.1 + t * 1) * 0.45;
}

// Rainbow streamers of liquid swirling through the sky, as in the dreamscape: a few long twisting ribbons
// far out on every side, merged into one mesh. Translucent, coloured by the rainbow film along their length,
// fading at their edges and ends, and slowly rippling.
export function gooRibbons(n = 7, seed = 5) {
  const rand = seeded(seed), geos = [];
  for (let k = 0; k < n; k++) {
    const a0 = k / n * Math.PI * 2 + rand(), pts = [];
    for (let j = 0; j < 6; j++) {
      const a = a0 + j * 0.35 + rand() * 0.2, r = 170 + rand() * 120;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 20 + rand() * 140 - j * 6, Math.sin(a) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts), N = 120, w = 10 + rand() * 18, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, p = curve.getPoint(u), t = curve.getTangent(u), out = p.clone().setY(0).normalize();
      // The ribbon twists as it goes, so it catches the light like a poured streamer of goo.
      const side = new THREE.Vector3().crossVectors(t, out).normalize().applyAxisAngle(t, Math.sin(u * 6 + k) * 1.2).multiplyScalar(w * Math.sin(u * Math.PI) ** 0.5);
      pos.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z);
      uv.push(u + k * 0.37, 0, u + k * 0.37, 1);
      if (i < N) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); geos.push(g);
  }
  const m = new THREE.Mesh(mergeGeometries(geos), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { time: shared.time },
    vertexShader: `uniform float time; varying vec2 vUv;
      void main(){ vUv = uv; vec3 p = position; p.y += sin(uv.x * 25. + time * .8) * 3.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform float time; varying vec2 vUv; ${FILM}
      void main(){ float e = max(0., sin(vUv.y * 3.14159)), ends = smoothstep(0., .08, fract(vUv.x)) * smoothstep(1., .92, fract(vUv.x));
        vec3 c = mix(vec3(.6, .85, 1.), film(vUv.x * 3. + vUv.y * .6 + time * .04), .8) * 1.2 + pow(e, 12.) * .3;
        gl_FragColor = vec4(c, min(1., (.45 + .5 * (1. - e)) * e * ends * 1.5)); }`,
  }));
  m.frustumCulled = false; m.renderOrder = -1;
  return m;
}

// ---- Shapes from Hayden's third set of references: arches, bridges, mushroom tables, looping spires
// and waterfalls of goo standing in clear water. ----

// A tube of goo along a curve, its thickness set along the way by rFn(u), closed with a round end.
function gooTube(pts, rFn, segs = 64, rad = 14) {
  const curve = new THREE.CatmullRomCurve3(pts), fr = curve.computeFrenetFrames(segs, false);
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, P = curve.getPointAt(u), r = rFn(u);
    for (let j = 0; j <= rad; j++) {
      const a = j / rad * Math.PI * 2, n = fr.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a));
      pos.push(P.x + n.x * r, P.y + n.y * r, P.z + n.z * r); nor.push(n.x, n.y, n.z); uv.push(u, j / rad);
      if (i < segs && j < rad) { const b = i * (rad + 1) + j; idx.push(b, b + 1, b + rad + 1, b + 1, b + rad + 2, b + rad + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const end = curve.getPointAt(1);
  return { tube: g, curve, cap: new THREE.SphereGeometry(rFn(1), 14, 10).translate(end.x, end.y, end.z) };
}
// A flared foot where goo meets the water, so nothing looks stuck into the surface.
const foot = (x, z, r) => new THREE.LatheGeometry([0, 0.25, 0.5, 0.75, 1].map(t => new THREE.Vector2(Math.max(0.0001, r * (1 - t) ** 2 * 2.2 + r * 0.8 * (1 - t)), t * r * 1.2)), 16).translate(x, 0, z);

// An arch, 2 units wide and 1 high, with thick legs, a thinner span and goo dripping from its underside.
// Placed across the path, the ride passes under it, as through the cave arches in the references.
export function archGeo(seed = 41) {
  const rand = seeded(seed), w = (u) => 0.07 + 0.11 * Math.abs(u * 2 - 1) ** 3 + 0.012 * Math.sin(u * 23 + seed);
  const { tube, curve } = gooTube([[-1, -0.1, 0], [-0.92, 0.45, 0.05], [-0.6, 0.86, 0], [0, 1, 0], [0.6, 0.86, -0.05], [0.92, 0.45, 0], [1, -0.1, 0]].map(p => new THREE.Vector3(...p)), w, 90);
  const geos = [tube, foot(-1, 0, 0.2), foot(1, 0, 0.2)];
  for (let i = 0; i < 16; i++) { const u = 0.15 + rand() * 0.7, P = curve.getPointAt(u); geos.push(...drip(0.03 + rand() * 0.11, 0.013 + rand() * 0.009).map(g => g.translate(P.x, P.y - w(u) * 0.8, P.z))); }
  return flat(geos);
}

// A low bridge, 2 units long, resting on three legs, with goo hanging under it, like the first reference.
export function bridgeGeo(seed = 43) {
  const rand = seeded(seed), geos = [];
  const { tube, curve } = gooTube([[-1, 0.28, 0], [-0.5, 0.36, 0.08], [0, 0.31, 0], [0.5, 0.38, -0.08], [1, 0.3, 0]].map(p => new THREE.Vector3(...p)), u => 0.07 + 0.015 * Math.sin(u * 17 + seed), 70);
  geos.push(tube);
  for (const x of [-0.85, 0, 0.8]) {
    const top = curve.getPointAt((x + 1) / 2), leg = gooTube([new THREE.Vector3(x + 0.04, 0, top.z), new THREE.Vector3(x - 0.02, top.y * 0.5, top.z), new THREE.Vector3(x, top.y, top.z)], u => 0.05 + 0.05 * (1 - u) ** 2 + 0.04 * u ** 4, 16, 12);
    geos.push(leg.tube, foot(x + 0.04, top.z, 0.09));
  }
  for (let i = 0; i < 20; i++) { const u = rand(), P = curve.getPointAt(u); geos.push(...drip(0.04 + rand() * 0.16, 0.012 + rand() * 0.008).map(g => g.translate(P.x, P.y - 0.05, P.z))); }
  return flat(geos);
}

// A mushroom table, 1 unit tall: a flared stem holding up a wide flat cap of goo that drips at its edge.
export function mushroomGeo(seed = 47) {
  const rand = seeded(seed);
  const prof = [[0.34, 0], [0.18, 0.08], [0.11, 0.25], [0.09, 0.55], [0.11, 0.74], [0.24, 0.83], [0.52, 0.86], [0.64, 0.89], [0.67, 0.93], [0.63, 0.97], [0.4, 0.99], [0.0001, 1]];
  return flat([new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 28), ...rimDrips(14, 0.64, 0.89, rand, [0.04, 0.2])]);
}

// A tall goo spire that rises, loops over on itself and climbs on, leaving a hole you can see the sky
// through, like the twisted towers in the second reference. About 1.4 units tall.
export function loopSpireGeo(seed = 53) {
  const { tube, cap } = gooTube([[0, 0, 0], [0.04, 0.35, 0], [0.28, 0.6, 0.04], [0.32, 0.85, 0], [0.08, 0.98, -0.04], [-0.14, 0.8, 0], [-0.04, 0.62, 0.05], [0.12, 0.8, 0.08], [0.06, 1.15, 0], [0.02, 1.4, 0]].map(p => new THREE.Vector3(...p)), u => 0.13 * (1 - u) ** 1.5 + 0.035 + 0.01 * Math.sin(u * 19 + seed), 110);
  return flat([tube, cap, foot(0, 0, 0.3)]);
}

// A waterfall: a sheet of clear goo pouring down, streaked and bright, fading out as it reaches the water.
export function fallMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { time: shared.time },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
        m = m * instanceMatrix;
      #endif
      gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.); }`,
    fragmentShader: `uniform float time; varying vec2 vUv; ${FILM}
      void main(){ float x = vUv.x, y = vUv.y;
        float streak = .5 + .5 * sin(x * 60. + sin(x * 13.) * 3.) * sin(y * 8. + time * 9. + x * 20.);
        float edge = smoothstep(0., .15, x) * smoothstep(1., .85, x), foam = smoothstep(.15, 0., y);
        vec3 c = mix(vec3(.75, .93, 1.), film(x * 2. + y + time * .1), .25) + foam * .4;
        gl_FragColor = vec4(c, (.3 + .5 * streak + foam * .4) * edge * smoothstep(0., .05, 1. - y)); }`,
  });
}

// A clump of goo sitting in the water, like the colourful mounds in Hayden's reference: a few soft blobs
// melted together into a low lump, about 1 unit across, its base just under the surface.
export function clumpGeo(seed = 61) {
  const rand = seeded(seed), geos = [];
  for (let i = 0; i < 4; i++) {
    const a = rand() * 6.3, d = i ? 0.15 + rand() * 0.25 : 0, r = i ? 0.18 + rand() * 0.15 : 0.38;
    geos.push(new THREE.SphereGeometry(r, 20, 12).scale(1, 0.45 + rand() * 0.25, 1).translate(Math.cos(a) * d, 0, Math.sin(a) * d));
  }
  return flat(geos);
}
