// Verdant's living forest: three realms (the grove, the undergrowth and the clearing lair) made of trunks,
// roots, ferns and giant plants, lit by sunbeams falling through the canopy. Everything is wood, leaf and
// light, never glowing lines or grids, because Hayden asked for each world to drop the technology look.
import * as THREE from 'three';
import { LO, L, rnd, tint, dummy, wrap, shafts, specks, moonlit, scenery, side, assemble } from './scenery.js';
import { painted, at, strew } from './decor.js';

const FLOOR = -16, CANOPY = 78;
// Sunlight in the forest (Hayden: "add light from above, like it's a plant world"): a warm colour and how
// strongly the beams, the canopy gaps and the sunlit patches on the floor show it.
const SUN = '#fff1b8';

// The forest all round you: a roof of leaves above with sun breaking through in gaps, deep green in the
// distance, dark soil below. Its middle matches the world's background so the fog meets it without a seam.
function forestSky(pal) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { leaf: { value: tint(pal[0], pal[1], 0.16) }, sun: { value: tint(pal[3], new THREE.Color(SUN), 0.6) }, mid: { value: tint(pal[0], pal[1], 0.08) }, low: { value: pal[0].clone().multiplyScalar(0.4) } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 leaf, sun, mid, low; varying vec3 d;
      void main(){
        float h = d.y;
        // Gaps in the leaves: where two wavy patterns both peak, the sun shows through.
        float g = sin(d.x * 23. + sin(d.z * 17.)) * sin(d.z * 19. + sin(d.x * 13.)) * sin(d.y * 11. + d.x * 5.);
        float gap = smoothstep(.62, .95, g) * smoothstep(.15, .6, h) * .85;
        vec3 c = h > 0. ? mix(mid, leaf, smoothstep(.0, .5, h)) : mix(mid, low, smoothstep(0., .4, -h));
        // The sky brightens towards straight up, where the sun is.
        c += sun * .25 * smoothstep(.55, 1., h);
        gl_FragColor = vec4(mix(c, sun, gap), 1.); }`,
  }));
  m.renderOrder = -1; return m;
}

// The forest floor: moss and leaf litter with patches of sunlight that drift as the leaves above sway.
// It is opaque and fades into the distance colour instead of to transparent: the world is drawn into a
// render target, and a see-through floor left holes in its alpha that came out black.
function mossFloor(pal, y = FLOOR, bright = 1) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, fog: false,
    uniforms: { far: { value: tint(pal[0], pal[1], 0.08) }, t: { value: 0 }, off: { value: 0 }, moss: { value: tint(pal[0], pal[1], 0.3).lerp(pal[2], 0.05).multiplyScalar(1.3) }, sun: { value: tint(pal[3], new THREE.Color(SUN), 0.6).multiplyScalar(0.55 * bright) } },
    vertexShader: 'varying vec2 p; varying float d; void main(){ p = position.xz; vec4 wp = modelMatrix * vec4(position,1.); d = length(wp.xz - cameraPosition.xz); gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `uniform float t, off; uniform vec3 moss, sun, far; varying vec2 p; varying float d;
      void main(){ vec2 q = (p - vec2(0., off)) * .05;
        float spot = sin(q.x * 3.1 + sin(q.y * 2.3 + t * .3)) * sin(q.y * 2.7 + sin(q.x * 1.9 - t * .25));
        float litter = sin(p.x * 1.7) * sin((p.y - off) * 1.3) * .5 + .5;
        float a = 1. - smoothstep(60., 230., d);
        gl_FragColor = vec4(mix(far, moss * (.8 + .3 * litter) + sun * smoothstep(.45, .85, spot), a), 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 600, 1, 1).rotateX(-Math.PI / 2), mat);
  m.position.set(0, y, -80); m.frustumCulled = false;
  return { mesh: m, update(c, off) { mat.uniforms.t.value = c.t; mat.uniforms.off.value = off; } };
}

// The roof of leaves overhead, seen from below: dark leaf shapes with the sun blazing through the gaps
// between them, swaying slowly. This is where the forest's light comes from.
function canopy(pal, y = CANOPY) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, leaf: { value: tint(pal[0], pal[1], 0.35) }, sun: { value: tint(pal[3], new THREE.Color(SUN), 0.7) } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t; uniform vec3 leaf, sun; varying vec2 p;
      void main(){ vec2 q = p * .045;
        float l = sin(q.x * 1.3 + sin(q.y * 1.7 + t * .15)) * sin(q.y * 1.1 + sin(q.x * 1.5 - t * .12)) + .35 * sin(q.x * 3.7 + q.y * 2.9);
        float gap = smoothstep(.35, .7, l);
        float d = length(p) / 450.;
        gl_FragColor = vec4(mix(leaf * .6, sun * .95, gap), (.75 + .25 * gap) * (1. - smoothstep(.5, 1., d))); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), mat);
  m.rotation.x = Math.PI / 2; m.position.set(0, y, -80); m.frustumCulled = false;
  return { mesh: m, update(c) { mat.uniforms.t.value = c.t; } };
}

// Tall trunks drawn in code (they rise far above the generated tree props), lit from above.
function trunks(pal, n, near, far) {
  const geo = moonlit(new THREE.CylinderGeometry(0.42, 0.6, 1, 10, 1).translate(0, 0.5, 0), pal[0].clone().multiplyScalar(0.7), tint(pal[0], pal[1], 0.3));
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }), n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(near, far), z: LO + (i >> 1) * (L / (n / 2)) + rnd(-6, 6), r: rnd(4, 9), lean: rnd(-0.06, 0.06) }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => { const z = wrap(p.z + off), [bx] = c.bend(z); dummy.position.set(bx + p.x, FLOOR - 1, z); dummy.rotation.set(0, 0, p.lean); dummy.scale.set(p.r, 140, p.r); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// Roots arching high over the path, their feet far out to the sides, so the ride passes under them.
function roots(pal, n) {
  const geo = moonlit(new THREE.TorusGeometry(1, 0.075, 8, 28, Math.PI), pal[0].clone().multiplyScalar(0.6), tint(pal[0], pal[1], 0.25));
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }), n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ z: LO + i * (L / n) + rnd(0, 20), s: rnd(36, 46), tilt: rnd(-0.25, 0.25) }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => { const z = wrap(p.z + off), [bx] = c.bend(z); dummy.position.set(bx, FLOOR - 2, z); dummy.rotation.set(0, p.tilt, 0); dummy.scale.set(p.s, p.s * 0.8, p.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// Giant blades of grass for the undergrowth, where you ride as small as a beetle. Each blade is one thin,
// curved, tapering strip, darker at the root, and they bend together in the breeze.
function grass(pal, n) {
  const geo = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, 0.5, 0), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setX(i, pos.getX(i) * (1 - y) * 0.06); pos.setZ(i, y * y * 0.25); }
  geo.computeVertexNormals();
  const col = new Float32Array(pos.count * 3), a = pal[0].clone().multiplyScalar(0.8), b = tint(pal[0], pal[1], 0.45), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { c.copy(a).lerp(b, pos.getY(i)); col.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(13, 95), z: rnd(LO, LO + L), h: rnd(22, 70), ry: rnd(0, 6.3), ph: rnd(0, 6.3) }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => { const z = wrap(p.z + off), [bx] = c.bend(z); dummy.position.set(bx + p.x, FLOOR, z); dummy.rotation.set(Math.sin(c.t * 0.6 + p.ph) * 0.06, p.ry, 0); dummy.scale.set(p.h * 0.9, p.h, p.h); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

const FALLBACK = {
  tree: () => new THREE.CylinderGeometry(0.1, 0.16, 1, 8).translate(0, 0.5, 0),
  fern: () => new THREE.ConeGeometry(0.5, 1, 5, 1, true).translate(0, 0.5, 0),
  mushrooms: () => new THREE.SphereGeometry(0.5, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.5, 0),
  seedhead: () => new THREE.IcosahedronGeometry(0.3, 1).translate(0, 0.7, 0),
  pitcher: () => new THREE.CylinderGeometry(0.3, 0.15, 1, 10, 1, true).translate(0, 0.5, 0),
  bud: () => new THREE.SphereGeometry(0.4, 10, 8).scale(1, 1.4, 1).translate(0, 0.5, 0),
};

// Rainforest decor (Hayden, Dec 29: "inspiration from decorative wreaths and lush botanical arrangements ...
// a Rainforest Cafe atmosphere: dense greenery, tropical foliage, immersive jungle-inspired decor, an almost
// whimsical rainforest"). Big wreaths of leaves and flowers the ride passes through, smaller ones hung on the
// trunks, and tropical plants packed along the path: split-leaf monsteras, palms, bromeliads with red hearts,
// giant hibiscus and vines hanging from the canopy. The colours are fixed, bright and a little storybook,
// so the forest reads as lush and playful rather than only green.
const GREENS = ['#1d6b2f', '#2f9142', '#46b552', '#6fd16a', '#2a8a6b', '#8fe06a'];
const BLOOMS = ['#ff4f9a', '#ff8a2a', '#ffd23d', '#b067ff', '#ff3b5c', '#ffffff'];
const sphere = new THREE.SphereGeometry(1, 10, 6);
// A flat oval leaf, its length along x and its face towards +z.
const leaf = (len, wid) => sphere.clone().scale(len, wid, 0.05 * wid);

// A wreath one unit across, facing along the ride: two rings of overlapping leaves, eight little flowers
// round it and clusters of berries, like a garden-shop wreath grown to the size of a gateway.
function wreathGeo() {
  const parts = [];
  for (let layer = 0; layer < 2; layer++) {
    const n = layer ? 30 : 36, r = layer ? 0.9 : 1;
    for (let k = 0; k < n; k++) {
      const a = (k + layer * 0.5) / n * Math.PI * 2, j = Math.sin(k * 12.9898) * 0.5;
      parts.push([at(leaf(0.2, 0.08), Math.cos(a) * (r + j * 0.04), Math.sin(a) * (r + j * 0.04), layer * 0.04 + j * 0.03, 0, j * 0.6, a + Math.PI / 2 + j * 0.5), GREENS[(k + layer * 3) % GREENS.length]]);
    }
  }
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI * 2 + 0.2, x = Math.cos(a) * 0.96, y = Math.sin(a) * 0.96, col = BLOOMS[k % 5];
    for (let q = 0; q < 5; q++) { const b = q / 5 * Math.PI * 2; parts.push([at(leaf(0.075, 0.05), x + Math.cos(b) * 0.06, y + Math.sin(b) * 0.06, 0.1, 0, 0, b), col]); }
    parts.push([at(sphere, x, y, 0.12, 0, 0, 0, 0.035), '#ffe36b', 1.2]);
    const b = a + Math.PI / 8;
    for (let q = 0; q < 3; q++) parts.push([at(sphere, Math.cos(b) * 0.98 + q * 0.03, Math.sin(b) * 0.98 - q * 0.02, 0.09, 0, 0, 0, 0.025), '#e0233b', 1.1]);
  }
  return painted(parts, [0.75, 0.5]);
}

// A split-leaf monstera: four big heart-shaped leaves with deep notches and holes, on stems from one root.
function monsteraGeo() {
  const sh = new THREE.Shape(), N = 48;
  for (let k = 0; k <= N; k++) {
    const t = k / N * Math.PI * 2, notch = Math.abs(Math.sin(t * 4.5)) > 0.93 && Math.abs(Math.cos(t)) < 0.85 ? 0.55 : 1;
    const r = (0.5 + 0.12 * Math.cos(t)) * notch, x = Math.sin(t) * r, y = 0.5 - Math.cos(t) * r * 0.95 + (t > 2.9 && t < 3.4 ? -0.12 : 0);
    k ? sh.lineTo(x, y) : sh.moveTo(x, y);
  }
  for (const sx of [-1, 1]) for (const [hx, hy] of [[0.22, 0.32], [0.28, 0.55], [0.2, 0.75]]) {
    const h = new THREE.Path(); h.absellipse(sx * hx, hy, 0.035, 0.06, 0, Math.PI * 2, false, sx * 0.6); sh.holes.push(h);
  }
  const blade = new THREE.ShapeGeometry(sh, 4).translate(0, -0.08, 0), parts = [], up = new THREE.Vector3(0, 1, 0);
  // Each leaf on its own stem, leaning out from the root and turned up to face the light.
  [[0.3, 0.75, 0.35, '#1f7a34'], [1.9, 0.6, 0.6, '#2f9142'], [3.4, 0.7, 0.45, '#1d6b2f'], [4.9, 0.55, 0.75, '#3aa64a'], [2.6, 0.85, 0.2, '#46b552']].forEach(([ry, h, lean, col]) => {
    const tip = new THREE.Vector3(Math.sin(ry) * Math.sin(lean) * h, Math.cos(lean) * h, Math.cos(ry) * Math.sin(lean) * h);
    const stem = new THREE.CylinderGeometry(0.012, 0.018, h, 5).translate(0, h / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, tip.clone().normalize()));
    parts.push([stem, '#3c7a2a']);
    parts.push([blade.clone().scale(0.6, 0.6, 0.6).rotateX(-0.9 - lean * 0.5).rotateY(ry).translate(tip.x, tip.y, tip.z), col]);
  });
  return painted(parts, [0.7, 0.55]);
}

// A palm: a short ringed trunk and seven arching fronds of fine leaflets.
function palmGeo() {
  const parts = [[new THREE.CylinderGeometry(0.03, 0.05, 0.9, 7).translate(0, 0.45, 0), '#7a5a32']];
  for (let k = 0; k < 6; k++) parts.push([at(new THREE.TorusGeometry(0.045 - k * 0.003, 0.008, 4, 10), 0, 0.12 + k * 0.14, 0, Math.PI / 2), '#5e4426']);
  const leaflet = new THREE.PlaneGeometry(0.04, 0.26).translate(0, -0.13, 0);
  for (let f = 0; f < 8; f++) {
    const ry = f / 8 * Math.PI * 2;
    for (let k = 1; k <= 13; k++) {
      const u = k / 13, x = u * 0.85, y = 0.9 + 0.35 * u - 0.75 * u * u;
      for (const s of [-1, 1]) parts.push([at(leaflet, 0, 0, 0, s * 1.1, 0, 0, 1, 1 - u * 0.55).translate(x, y, s * 0.01).applyMatrix4(new THREE.Matrix4().makeRotationY(ry)), GREENS[(f + k) % 4 + 1]]);
    }
  }
  return painted(parts, [0.7, 0.55]);
}

// A bromeliad: a rosette of long strap leaves, green outside and fiery red in the middle, with a flower spike.
function bromeliadGeo() {
  const strap = new THREE.ConeGeometry(0.07, 0.7, 4).translate(0, 0.35, 0).scale(1.6, 1, 0.3), parts = [];
  for (let k = 0; k < 14; k++) {
    const inner = k >= 9, ry = k * 2.4, tilt = inner ? 0.35 : 0.8 + (k % 3) * 0.15;
    parts.push([at(strap, 0, 0, 0, 0, 0, tilt, inner ? 0.7 : 1).applyMatrix4(new THREE.Matrix4().makeRotationY(ry)), inner ? (k % 2 ? '#ff3b5c' : '#ff4f9a') : GREENS[k % 4]]);
  }
  parts.push([at(new THREE.ConeGeometry(0.05, 0.4, 6).translate(0, 0.2, 0), 0, 0.15, 0), '#ffd23d', 1.15]);
  return painted(parts, [0.7, 0.55]);
}

// A giant hibiscus on its stem: five wide petals in a cup, a long stamen and a few glossy leaves.
function hibiscusGeo(petal) {
  const parts = [[new THREE.CylinderGeometry(0.015, 0.02, 0.6, 5).translate(0, 0.3, 0), '#2f7a2a']];
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; parts.push([at(sphere, Math.cos(a) * 0.17, 0.66, Math.sin(a) * 0.17, 0, -a, 0.5, 0.2, 0.025, 0.15), petal, 1.05]); }
  parts.push([at(sphere, 0, 0.64, 0, 0, 0, 0, 0.05), '#a3123a']);
  parts.push([at(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 4).translate(0, 0.13, 0), 0, 0.64, 0, 0, 0, 0.3), '#ffe36b', 1.2]);
  parts.push([at(sphere, -0.08, 0.89, 0, 0, 0, 0, 0.025), '#ffd23d', 1.3]);
  for (let k = 0; k < 3; k++) parts.push([at(leaf(0.16, 0.08), Math.cos(k * 2.1) * 0.12, 0.3 + k * 0.08, Math.sin(k * 2.1) * 0.12, 0.4, -k * 2.1, 0.5), GREENS[k + 1]]);
  return painted(parts, [0.75, 0.5]);
}

// A vine hanging from the canopy: one unit long, downwards from its top, with heart leaves all the way down
// and a flower at its tip.
function vineGeo() {
  const parts = [[new THREE.CylinderGeometry(0.004, 0.004, 1, 4).translate(0, -0.5, 0), '#3c6e2a']];
  for (let k = 1; k < 26; k++) { const y = -k / 26, s = k % 2 ? 1 : -1; parts.push([at(leaf(0.03, 0.02), s * 0.022, y, 0, 0, k * 0.9, s * 0.6), GREENS[k % GREENS.length]]); }
  for (let q = 0; q < 5; q++) { const b = q / 5 * Math.PI * 2; parts.push([at(leaf(0.022, 0.014), Math.cos(b) * 0.018, -1.01 + Math.sin(b) * 0.018, 0.005, 0, 0, b), BLOOMS[q % 2 ? 0 : 3], 1.05]); }
  return painted(parts, [0.75, 0.5]);
}

let LUSH = null;
const lushGeo = () => (LUSH ??= { wreath: wreathGeo(), monstera: monsteraGeo(), palm: palmGeo(), brom: bromeliadGeo(), pink: hibiscusGeo('#ff4f9a'), orange: hibiscusGeo('#ff7a2a'), vine: vineGeo() });
// The whole lush layer for one realm. k scales the plants (the undergrowth is seen beetle-sized), and n
// scales how many there are.
function lush({ arches = 3, trunkWreaths = 12, k = 1, n = 1, near = 11, far = 45, canopy = CANOPY }) {
  const G = lushGeo(), F = FLOOR, c = x => Math.max(1, Math.round(x * n));
  const parts = [
    strew(G.wreath, arches, () => ({ x: 0, y: F + 20, s: rnd(25, 30), ry: rnd(-0.15, 0.15), rz: rnd(0, 6.3), sway: 0.02 }), { side: THREE.DoubleSide }),
    strew(G.monstera, c(24), i => ({ x: side(i) * rnd(near, far * 0.8), y: F, s: rnd(8, 13) * k, ry: rnd(0, 6.3), sway: 0.04 }), { side: THREE.DoubleSide }),
    strew(G.palm, c(12), i => ({ x: side(i) * rnd(far * 0.55, far * 1.3), y: F, s: rnd(16, 24) * k, ry: rnd(0, 6.3), sway: 0.03 }), { side: THREE.DoubleSide }),
    strew(G.brom, c(22), i => ({ x: side(i) * rnd(near - 2, far * 0.6), y: F, s: rnd(3.5, 6) * k, ry: rnd(0, 6.3) })),
    strew(G.pink, c(10), i => ({ x: side(i) * rnd(near, far * 0.6), y: F, s: rnd(4, 6.5) * k, ry: rnd(0, 6.3), sway: 0.05 }), { side: THREE.DoubleSide }),
    strew(G.orange, c(8), i => ({ x: side(i) * rnd(near, far * 0.6), y: F, s: rnd(4, 6.5) * k, ry: rnd(0, 6.3), sway: 0.05 }), { side: THREE.DoubleSide }),
    strew(G.vine, c(26), i => ({ x: side(i) * rnd(6, far), y: canopy - rnd(4, 12), s: rnd(35, 62), ry: rnd(0, 6.3), sway: 0.03 }), { side: THREE.DoubleSide }),
  ];
  if (trunkWreaths) parts.push(strew(G.wreath, trunkWreaths, i => ({ x: side(i) * rnd(28, 44), y: F + rnd(8, 26), s: rnd(4.5, 7), ry: Math.PI / 2, rz: rnd(0, 6.3) }), { side: THREE.DoubleSide }));
  return parts;
}

const sunOf = pal => tint(pal[3], new THREE.Color(SUN), 0.6);
const plant = (world, key, n, color, place) => scenery(world, key, n, color, place, FALLBACK, FLOOR);

// The forest keeps its greens (the default dimming turns them olive) and only sunlit things bloom.
const LEAF = { glare: 0.6, dim: [0.9, 1] };

export const FOREST_REALMS = {
  // The grove: a hall of enormous trunks with roots arching over the path, ferns and mushrooms on the
  // moss, sunbeams slanting down through gaps in the leaves and pollen floating in them.
  grove(pal, world) {
    return assemble([
      { mesh: forestSky(pal), update() {} }, mossFloor(pal), canopy(pal), shafts(pal, 22, CANOPY, sunOf(pal), 2.2, 1.4), specks(pal, 600, 80, -14, 60, tint(pal[3], pal[2], 0.3), 0.3),
      trunks(pal, 36, 30, 85), roots(pal, 5),
      plant(world, 'tree', 10, tint(pal[1], pal[3], 0.2), i => ({ x: side(i) * rnd(50, 110), s: rnd(60, 95), ry: rnd(0, 6.3) })),
      plant(world, 'fern', 30, tint(pal[1], pal[3], 0.3), i => ({ x: side(i) * rnd(14, 55), s: rnd(6, 12), ry: rnd(0, 6.3), sway: 0.06 })),
      plant(world, 'mushrooms', 18, tint(pal[2], pal[3], 0.3), i => ({ x: side(i) * rnd(15, 45), s: rnd(2.5, 5), ry: rnd(0, 6.3) })),
      ...lush({ arches: 3, trunkWreaths: 12 }),
    ], { fog: 0.011, bend: 0.6, ...LEAF });
  },

  // The undergrowth: you ride beetle-sized through giant grass, ferns as tall as trees, seed heads like
  // lanterns, pitcher plants and swelling buds, with the canopy far overhead.
  undergrowth(pal, world) {
    return assemble([
      { mesh: forestSky(pal), update() {} }, mossFloor(pal, FLOOR, 1.2), canopy(pal, CANOPY + 20), shafts(pal, 18, CANOPY + 20, sunOf(pal), 2.2, 1.5), specks(pal, 700, 70, -14, 50, tint(pal[3], pal[2], 0.3), 0.3),
      grass(pal, 220),
      plant(world, 'fern', 12, tint(pal[1], pal[3], 0.25), i => ({ x: side(i) * rnd(28, 80), s: rnd(30, 48), ry: rnd(0, 6.3), sway: 0.04 })),
      plant(world, 'seedhead', 10, tint(pal[3], pal[2], 0.2), i => ({ x: side(i) * rnd(22, 60), s: rnd(24, 40), ry: rnd(0, 6.3), sway: 0.05 })),
      plant(world, 'pitcher', 10, tint(pal[2], pal[1], 0.3), i => ({ x: side(i) * rnd(20, 50), s: rnd(12, 20), ry: rnd(0, 6.3) })),
      plant(world, 'bud', 10, tint(pal[2], pal[3], 0.2), i => ({ x: side(i) * rnd(20, 55), s: rnd(10, 18), ry: rnd(0, 6.3), sway: 0.05 })),
      plant(world, 'mushrooms', 10, tint(pal[2], pal[3], 0.3), i => ({ x: side(i) * rnd(18, 50), s: rnd(8, 14), ry: rnd(0, 6.3) })),
      ...lush({ arches: 2, trunkWreaths: 0, k: 3, n: 0.55, near: 16, far: 70, canopy: CANOPY + 20 }),
    ], { fog: 0.012, bend: 0.5, ...LEAF });
  },

  // The clearing, the First Seed's lair: an open glade ringed by great trees, flooded with sunbeams,
  // with seed heads and buds standing in the long grass.
  clearing(pal, world) {
    return assemble([
      { mesh: forestSky(pal), update() {} }, mossFloor(pal, FLOOR, 1.5), canopy(pal), shafts(pal, 26, CANOPY, sunOf(pal), 2.6, 1.6), specks(pal, 600, 100, -14, 60, tint(pal[3], pal[2], 0.3), 0.32),
      trunks(pal, 24, 60, 110), grass(pal, 120),
      plant(world, 'tree', 12, tint(pal[1], pal[3], 0.2), i => ({ x: side(i) * rnd(70, 130), s: rnd(70, 100), ry: rnd(0, 6.3) })),
      plant(world, 'seedhead', 10, tint(pal[3], pal[2], 0.2), i => ({ x: side(i) * rnd(25, 60), s: rnd(10, 18), ry: rnd(0, 6.3), sway: 0.06 })),
      plant(world, 'bud', 8, tint(pal[2], pal[3], 0.2), i => ({ x: side(i) * rnd(22, 55), s: rnd(6, 10), ry: rnd(0, 6.3), sway: 0.06 })),
      ...lush({ arches: 4, trunkWreaths: 10, n: 0.8, near: 18, far: 60 }),
    ], { fog: 0.008, bend: 0.3, ...LEAF });
  },
};
export { lushGeo as _lushGeo }; // for tools/debug/decor.html
