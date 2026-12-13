// Verdant's living forest: three realms (the grove, the undergrowth and the clearing lair) made of trunks,
// roots, ferns and giant plants, lit by sunbeams falling through the canopy. Everything is wood, leaf and
// light, never glowing lines or grids, because Hayden asked for each world to drop the technology look.
import * as THREE from 'three';
import { LO, L, rnd, tint, dummy, wrap, shafts, specks, moonlit, scenery, side, assemble } from './scenery.js';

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
    ], { fog: 0.008, bend: 0.3, ...LEAF });
  },
};
