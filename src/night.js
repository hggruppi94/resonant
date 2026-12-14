// Orbit's storybook night sky: three realms (the cloud sea, the star field and the moonrise lair) made of
// moonlit clouds, paper stars hanging on threads, constellations drawn as figures of light, and a great moon.
// Soft and hand-made rather than machines in space, because Hayden asked for each world to drop the shared
// technology look.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LO, L, rnd, tint, dummy, wrap, specks, moonlit, scenery, side, assemble } from './scenery.js';

const CLOUDS = -24;

// The night: deep blue overhead, a little lighter at the horizon, full of small twinkling stars and a faint
// band of starlight across it. Its horizon matches the background so the fog meets it without a seam.
function nightSky(pal) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { t: { value: 0 }, top: { value: pal[0].clone().multiplyScalar(0.7) }, mid: { value: tint(pal[0], pal[1], 0.12) }, star: { value: tint(pal[3], pal[2], 0.2) }, band: { value: tint(pal[1], pal[3], 0.3) } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t; uniform vec3 top, mid, star, band; varying vec3 d;
      float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        vec3 c = mix(mid, top, smoothstep(-.1, .8, d.y));
        // Stars: one chance per cell of a fine grid on the sky, each twinkling at its own pace.
        vec3 g = floor(d * 220.); float h = hash(g);
        float s = step(.985, h) * (.55 + .45 * sin(t * (1. + h * 3.) + h * 40.));
        // A faint band of starlight tilted across the sky.
        float q = dot(d, normalize(vec3(.35, .8, -.5))) * 5., b = exp(-q * q) * .18; // q * q, not pow(q, 2.): pow of a negative is NaN on Direct3D.
        gl_FragColor = vec4(c + star * s + band * b, 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), mat); m.renderOrder = -1;
  return { mesh: m, update(c) { mat.uniforms.t.value = c.t; } };
}

// The sea of clouds below: soft, rolling billows lit by the moon on top, fading into the distance colour.
// Opaque (a see-through floor leaves holes in the render target's alpha that show as black).
function cloudSea(pal, y = CLOUDS, bright = 1) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, fog: false,
    uniforms: { t: { value: 0 }, off: { value: 0 }, lo: { value: tint(pal[0], pal[1], 0.25) }, hi: { value: tint(pal[1], pal[3], 0.55).multiplyScalar(bright) }, far: { value: tint(pal[0], pal[1], 0.12) } },
    vertexShader: 'varying vec2 p; varying float d; void main(){ p = position.xz; vec4 wp = modelMatrix * vec4(position,1.); d = length(wp.xz - cameraPosition.xz); gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `uniform float t, off; uniform vec3 lo, hi, far; varying vec2 p; varying float d;
      void main(){ vec2 q = (p - vec2(0., off)) * .035;
        float b = sin(q.x * 1.3 + sin(q.y * .9 + t * .05) * 1.5) * sin(q.y * 1.1 + sin(q.x * .7) * 1.2) + .5 * sin(q.x * 2.9 + q.y * 2.3);
        vec3 col = mix(lo, hi, smoothstep(-.6, 1.2, b));
        gl_FragColor = vec4(mix(far, col, 1. - smoothstep(70., 260., d)), 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(700, 700, 1, 1).rotateX(-Math.PI / 2), mat);
  m.position.set(0, y, -80); m.frustumCulled = false;
  return { mesh: m, update(c, off) { mat.uniforms.t.value = c.t; mat.uniforms.off.value = off; } };
}

// One puffy cloud: a cluster of balls melted together, lit by the moon on top and blue underneath.
function cloudGeo(pal) {
  const parts = [[0, 0, 0, 1], [0.9, -0.15, 0.1, 0.75], [-0.85, -0.2, 0, 0.7], [0.4, 0.45, -0.1, 0.65], [-0.35, 0.35, 0.2, 0.6], [1.6, -0.35, 0, 0.45], [-1.5, -0.4, 0.1, 0.45]];
  const geo = mergeGeometries(parts.map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 2).translate(x, y, z)));
  return moonlit(geo, tint(pal[0], pal[1], 0.3), tint(pal[3], pal[1], 0.2));
}
function clouds(pal, n, place) {
  const m = new THREE.InstancedMesh(cloudGeo(pal), new THREE.MeshBasicMaterial({ vertexColors: true }), n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ z: LO + (i + rnd(0, 1)) * (L / n), ph: rnd(0, 6.3), ...place(i) }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => { const z = wrap(p.z + off * 0.8), [bx] = c.bend(z); dummy.position.set(bx + p.x, p.y + Math.sin(c.t * 0.3 + p.ph) * 1.2, z); dummy.rotation.set(0, p.ry, 0); dummy.scale.set(p.s * 1.6, p.s, p.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// Paper stars hanging on threads from somewhere above, turning slowly.
const starShape = (r0 = 1, r1 = 0.45, n = 5) => { const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2, r = i % 2 ? r1 : r0; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } s.closePath(); return s; };
function paperStars(pal, n) {
  const geo = moonlit(new THREE.ExtrudeGeometry(starShape(), { depth: 0.18, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 }), tint(pal[2], pal[0], 0.35), tint(pal[2], pal[3], 0.45));
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }), n); m.frustumCulled = false;
  const threadPos = new Float32Array(n * 6), tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(threadPos, 3));
  const threads = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: tint(pal[3], pal[1], 0.4), transparent: true, opacity: 0.35 })); threads.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(14, 60), y: rnd(6, 34), z: LO + (i + rnd(0, 1)) * (L / n), s: rnd(1.6, 3.4), ph: rnd(0, 6.3) }));
  const group = new THREE.Group(); group.add(m, threads);
  return { mesh: group, update(dt, c, off) {
    items.forEach((p, i) => {
      const z = wrap(p.z + off), [bx] = c.bend(z), x = bx + p.x, y = p.y + Math.sin(c.t * 0.6 + p.ph) * 0.6;
      dummy.position.set(x, y, z); dummy.rotation.set(0, c.t * 0.4 + p.ph, Math.sin(c.t * 0.5 + p.ph) * 0.1); dummy.scale.setScalar(p.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      threadPos.set([x, y + p.s, z, x, 90, z], i * 6);
    });
    m.instanceMatrix.needsUpdate = true; tg.attributes.position.needsUpdate = true;
  } };
}

// Constellations: figures drawn in lines of light between bright stars, far out on every side. Each figure
// is a chain of points on a small grid; all of them are original shapes made for this world.
const FIGURES = [
  // A sleeping cat, curled up.
  [[0, 0], [2, 1], [4, 1], [5, 0], [5.5, 1.5], [5, 2.5], [4.5, 2], [3.5, 2.6], [1.5, 2.5], [0, 1.5], [0, 0]],
  // A kite with its tail.
  [[0, 3], [1.5, 5], [3, 3], [1.5, 0], [0, 3], [3, 3], [1.5, 0], [1.2, -1.5], [1.8, -2.6], [1.3, -3.8]],
  // A lantern on a pole.
  [[0, 0], [0, 5], [1.5, 5], [1.5, 4.2], [1, 3.6], [1, 2.4], [2, 2.4], [2, 3.6], [1.5, 4.2]],
  // A heron standing on one leg.
  [[0, 0], [0, 2.5], [-0.8, 3.5], [0.5, 4.5], [2, 4], [1.2, 3.2], [0.5, 4.5], [0.3, 6], [1, 6.8], [2.2, 6.6]],
  // A teapot.
  [[0, 0], [3, 0], [3.5, 1.5], [4.6, 2.4], [3.2, 2.2], [3, 3], [1.5, 3.6], [0, 3], [-1, 2.2], [-0.5, 1.2], [0, 0]],
];
function constellations(pal, n) {
  const lines = [], dots = [];
  const figs = Array.from({ length: n }, (_, i) => ({ f: FIGURES[i % FIGURES.length], x: side(i) * rnd(60, 140), y: rnd(20, 90), z: LO + (i + rnd(0, 1)) * (L / n), s: rnd(5, 9), r: rnd(-0.4, 0.4) }));
  figs.forEach(F => {
    const pts = F.f.map(([a, b]) => [a * Math.cos(F.r) - b * Math.sin(F.r), a * Math.sin(F.r) + b * Math.cos(F.r)]);
    pts.forEach((p, k) => { dots.push(p); if (k) lines.push(pts[k - 1], p); });
  });
  const lp = new Float32Array(lines.length * 3), dp = new Float32Array(dots.length * 3);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const lm = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: tint(pal[1], pal[3], 0.5), transparent: true, opacity: 0.45, depthWrite: false }));
  const dm = new THREE.Points(dg, new THREE.PointsMaterial({ color: tint(pal[3], pal[2], 0.2), size: 1.6, transparent: true, depthWrite: false }));
  lm.frustumCulled = dm.frustumCulled = false;
  const group = new THREE.Group(); group.add(lm, dm);
  return { mesh: group, update(dt, c, off) {
    let li = 0, di = 0;
    figs.forEach(F => {
      const z = wrap(F.z + off * 0.3), [bx] = c.bend(z), n2 = F.f.length;
      const put = (arr, i, [a, b]) => arr.set([bx + F.x + a * F.s, F.y + b * F.s, z], i * 3);
      const pts = dots.slice(di, di + n2);
      pts.forEach(p => put(dp, di++, p));
      for (let k = 1; k < n2; k++) { put(lp, li++, pts[k - 1]); put(lp, li++, pts[k]); }
    });
    lm.material.opacity = 0.35 + 0.2 * c.pulse;
    lg.attributes.position.needsUpdate = true; dg.attributes.position.needsUpdate = true;
  } };
}

// The moon: a great pale disc far away with soft grey seas on its face and a glow around it.
function moon(pal, x, y, z, r) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { c: { value: tint(pal[3], pal[2], 0.15) }, sea: { value: tint(pal[3], pal[1], 0.45).multiplyScalar(0.8) } },
    vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 c, sea; varying vec2 u;
      void main(){ float r = length(u);
        float seas = smoothstep(.6, .2, length(u - vec2(-.15, .15)) * 2.2) * .5 + smoothstep(.4, .1, length(u - vec2(.25, -.2)) * 2.6) * .4;
        vec3 face = mix(c, sea, seas);
        float disc = 1. - smoothstep(.48, .5, r), glow = exp(-max(0., r - .5) * 9.) * .5;
        gl_FragColor = vec4(face * disc + c * glow * (1. - disc), max(disc, glow)); }`,
  });
  // It faces the rail, so it stays a round disc from wherever the camera looks.
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 4, r * 4), mat); m.position.set(x, y, z); m.lookAt(0, 0, 8); m.frustumCulled = false;
  return { mesh: m, update() {} };
}

// The storybook things drifting about the night (the world's generated props, or these code shapes until
// they load): paper kites, a music box, a cottage on a cloud, a moon swing, a patchwork balloon, a jar of stars.
const FALLBACK = {
  kite: () => new THREE.OctahedronGeometry(0.5, 0).scale(0.8, 1, 0.08).translate(0, 0.5, 0),
  musicbox: () => new THREE.BoxGeometry(0.8, 0.5, 0.6).translate(0, 0.25, 0),
  cloudhouse: () => new THREE.BoxGeometry(0.6, 0.6, 0.6).translate(0, 0.3, 0),
  moonswing: () => new THREE.TorusGeometry(0.45, 0.12, 6, 20, Math.PI * 1.2).translate(0, 0.5, 0),
  balloon: () => new THREE.SphereGeometry(0.45, 12, 8).scale(1, 1.2, 1).translate(0, 0.6, 0),
  starjar: () => new THREE.CylinderGeometry(0.3, 0.3, 0.8, 10).translate(0, 0.4, 0),
};
const toy = (world, key, n, color, place) => scenery(world, key, n, color, place, FALLBACK, CLOUDS);
const gold = pal => tint(pal[2], pal[3], 0.4), cream = pal => tint(pal[3], pal[1], 0.15);
// The night keeps its deep blue, and only the moon and the brightest stars bloom.
const NIGHT = { glare: 0.6, dim: [0.88, 1.05] };
const dust = pal => specks(pal, 500, 80, -20, 60, tint(pal[3], pal[2], 0.3), 0.25);

export const NIGHT_REALMS = {
  // The cloud sea: you glide just above rolling moonlit clouds, with great cloud banks to the sides and
  // paper stars hanging on threads all around you.
  cloudsea(pal, world) {
    return assemble([
      nightSky(pal), cloudSea(pal), dust(pal), moon(pal, -160, 120, -420, 50),
      clouds(pal, 26, i => ({ x: side(i) * rnd(30, 110), y: rnd(-22, -6), s: rnd(8, 18), ry: rnd(0, 6.3) })),
      paperStars(pal, 22),
      toy(world, 'balloon', 6, cream(pal), i => ({ x: side(i) * rnd(40, 90), y: rnd(0, 30), s: rnd(10, 16), ry: rnd(0, 6.3), sway: 0.05 })),
      toy(world, 'cloudhouse', 6, cream(pal), i => ({ x: side(i) * rnd(50, 100), y: CLOUDS + 6, s: rnd(12, 18), ry: rnd(0, 6.3) })),
      toy(world, 'kite', 8, gold(pal), i => ({ x: side(i) * rnd(24, 60), y: rnd(10, 34), s: rnd(5, 8), ry: rnd(-0.5, 0.5), sway: 0.2 })),
    ], { fog: 0.006, bend: 0.5, ...NIGHT });
  },

  // The star field: open sky with the clouds far below, constellation figures drawn in light on every side
  // and a few small clouds drifting past.
  starfield(pal, world) {
    return assemble([
      nightSky(pal), cloudSea(pal, CLOUDS - 30, 0.7), dust(pal), constellations(pal, 12),
      clouds(pal, 10, i => ({ x: side(i) * rnd(25, 90), y: rnd(-40, 30), s: rnd(5, 11), ry: rnd(0, 6.3) })),
      paperStars(pal, 10),
      toy(world, 'starjar', 8, gold(pal), i => ({ x: side(i) * rnd(26, 60), y: rnd(-6, 28), s: rnd(4, 7), ry: rnd(0, 6.3), sway: 0.08 })),
      toy(world, 'moonswing', 5, gold(pal), i => ({ x: side(i) * rnd(36, 80), y: rnd(10, 40), s: rnd(10, 16), ry: rnd(-0.4, 0.4), sway: 0.15 })),
      toy(world, 'kite', 6, cream(pal), i => ({ x: side(i) * rnd(30, 70), y: rnd(0, 30), s: rnd(5, 8), ry: rnd(-0.5, 0.5), sway: 0.2 })),
    ], { fog: 0.004, bend: 0.4, ...NIGHT });
  },

  // The moonrise, the guardian's lair: the moon huge on the horizon ahead, rising out of the cloud sea,
  // with cloud banks on both sides like a stage and paper stars overhead.
  moonrise(pal, world) {
    return assemble([
      nightSky(pal), cloudSea(pal, CLOUDS, 1.2), dust(pal), moon(pal, 0, 30, -480, 120), constellations(pal, 6),
      clouds(pal, 20, i => ({ x: side(i) * rnd(40, 120), y: rnd(-24, 0), s: rnd(10, 22), ry: rnd(0, 6.3) })),
      paperStars(pal, 16),
      toy(world, 'musicbox', 4, gold(pal), i => ({ x: side(i) * rnd(30, 44), y: CLOUDS + 6, s: rnd(9, 13), ry: side(i) * 0.6 })),
      toy(world, 'cloudhouse', 6, cream(pal), i => ({ x: side(i) * rnd(55, 100), y: CLOUDS + 6, s: rnd(12, 18), ry: rnd(0, 6.3) })),
    ], { fog: 0.004, bend: 0.2, ...NIGHT });
  },
};
