// Tidal's deep dive: three underwater realms (the kelp forest, the coral trench and the moonpool lair)
// and the pieces they share: a water column that is bright near the surface and black below, a rippling
// surface seen from underneath, shafts of moonlight, a sandy floor with caustics, and glowing plankton.
// Nothing here glows like neon: the light comes down from the moon above, as it would in real water,
// because Hayden asked for each world to stop sharing the technology look.
import * as THREE from 'three';
import { propMesh } from './art.js';

const CAM_Z = 8, LO = -280, L = 400, FLOOR = -16, SURFACE = 62;
const wrap = z => ((((z - LO) % L) + L) % L) + LO;
const rnd = (a, b) => a + Math.random() * (b - a);
const tint = (a, b, k) => a.clone().lerp(b, k);
const dummy = new THREE.Object3D();

// The water column all round you: moonlit near the surface, fading to the deep below. Its middle matches
// the world's background colour, so things fading into the fog meet it without a seam.
function waterSky(pal) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: tint(pal[1], pal[3], 0.25).multiplyScalar(0.55) }, mid: { value: tint(pal[0], pal[1], 0.08) }, low: { value: pal[0].clone().multiplyScalar(0.35) } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top, mid, low; varying float h; void main(){ vec3 c = h > 0. ? mix(mid, top, smoothstep(.05, .9, h)) : mix(mid, low, smoothstep(0., .5, -h)); gl_FragColor = vec4(c, 1.); }',
  }));
  m.renderOrder = -1; return m;
}

// The surface seen from below: a sheet of moving ripples, brightest where the moon is.
function surface(pal, moon = 0) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, c: { value: tint(pal[1], pal[3], 0.35).multiplyScalar(0.7) }, moon: { value: moon } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t, moon; uniform vec3 c; varying vec2 p;
      void main(){
        vec2 q = p * .035;
        float r = sin(q.x * 1.7 + t * .6 + sin(q.y * 1.3 + t * .4)) * sin(q.y * 1.9 - t * .5 + sin(q.x * .9 - t * .3));
        float d = length(p) / 450.;
        float glow = moon * .9 * exp(-length(p - vec2(0., 160.)) * .012);
        float a = (.04 + .14 * pow(abs(r), 3.) + glow) * (1. - smoothstep(.45, 1., d));
        gl_FragColor = vec4(c * (1. + glow * 2.), a); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), mat);
  m.rotation.x = Math.PI / 2; m.position.set(0, SURFACE, -80); m.frustumCulled = false;
  return { mesh: m, update(c) { mat.uniforms.t.value = c.t; } };
}

// Shafts of moonlight slanting down from the surface. Each is an open cone, brightest at the top and
// fading out long before the floor, drawn additively so where two cross the water looks brighter.
function shafts(pal, n) {
  const geo = new THREE.CylinderGeometry(2.5, 9, 80, 20, 1, true).translate(0, -40, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, c: { value: tint(pal[1], pal[3], 0.6) } },
    vertexShader: `varying float v; varying float w; varying vec3 n; varying vec3 e;
      void main(){ v = uv.y; vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.); w = wp.x * .05 + wp.z * .03;
        n = normalize(mat3(modelMatrix * instanceMatrix) * normal); e = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float t; uniform vec3 c; varying float v; varying float w; varying vec3 n; varying vec3 e;
      void main(){ float edge = pow(abs(dot(n, e)), 1.5);
        float a = pow(v, 1.6) * edge * (.07 + .04 * sin(t * .7 + w));
        gl_FragColor = vec4(c, a); }`,
  });
  const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: (i % 2 ? 1 : -1) * rnd(4, 70), z: LO + (i + rnd(0, 1)) * (L / n), tilt: rnd(0.12, 0.3), ry: rnd(0, 6.3), s: rnd(0.8, 1.6) }));
  return { mesh: m, update(dt, c, off) {
    mat.uniforms.t.value = c.t;
    items.forEach((p, i) => {
      const z = wrap(p.z + off * 0.6), [bx] = c.bend(z);
      dummy.position.set(bx + p.x, SURFACE, z); dummy.rotation.set(p.tilt * Math.cos(p.ry), 0, p.tilt * Math.sin(p.ry) + Math.sin(c.t * 0.2 + i) * 0.03);
      dummy.scale.set(p.s, 1, p.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// The sea floor: pale sand with the rippling net of light that sunlit (here moonlit) water throws on it.
// It fades out with distance instead of meeting a hard edge.
function sandFloor(pal, y = FLOOR, bright = 1) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { t: { value: 0 }, off: { value: 0 }, sand: { value: tint(pal[0], pal[1], 0.18) }, light: { value: tint(pal[1], pal[3], 0.55).multiplyScalar(bright) } },
    vertexShader: 'varying vec2 p; varying float d; void main(){ p = position.xz; vec4 wp = modelMatrix * vec4(position,1.); d = length(wp.xz - cameraPosition.xz); gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `uniform float t, off; uniform vec3 sand, light; varying vec2 p; varying float d;
      float net(vec2 q){ return pow(1. - abs(sin(q.x + sin(q.y * 1.4 + t * .8)) * sin(q.y + sin(q.x * 1.2 - t * .7))), 7.); }
      void main(){ vec2 q = (p - vec2(0., off)) * .16;
        float k = net(q) * .7 + net(q * 1.7 + 3.1) * .4;
        float a = 1. - smoothstep(60., 230., d);
        gl_FragColor = vec4(sand + light * k * .55, a); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 600, 1, 1).rotateX(-Math.PI / 2), mat);
  m.position.set(0, y, -80); m.frustumCulled = false;
  return { mesh: m, update(c, off) { mat.uniforms.t.value = c.t; mat.uniforms.off.value = off; } };
}

// Plankton: tiny specks that glow, scattered all through the water and blinking slowly.
function plankton(pal, n, spread) {
  const pos = new Float32Array(n * 3), base = [];
  for (let i = 0; i < n; i++) base.push({ x: rnd(-spread, spread), y: rnd(FLOOR + 2, SURFACE - 4), z: rnd(LO, LO + L), ph: rnd(0, 6.3) });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: tint(pal[1], pal[3], 0.3), size: 0.35, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
  const m = new THREE.Points(geo, mat); m.frustumCulled = false;
  return { mesh: m, update(dt, c, off) {
    base.forEach((p, i) => {
      const z = wrap(p.z + off * 0.7), [bx, by] = c.bend(z);
      pos[i * 3] = bx + p.x + Math.sin(c.t * 0.3 + p.ph) * 1.5; pos[i * 3 + 1] = by * 0.3 + p.y + Math.sin(c.t * 0.5 + p.ph) * 0.8; pos[i * 3 + 2] = z;
    });
    mat.opacity = 0.55 + 0.3 * c.pulse; geo.attributes.position.needsUpdate = true;
  } };
}

// Rock and coral shapes drawn in code, with their tops lit by the moon and their undersides in shadow
// (baked into vertex colours, since the realms are unlit). Used as the trench walls, and in place of the
// generated reef props if those haven't loaded.
function moonlit(geo, dark, light) {
  geo = geo.index ? geo.toNonIndexed() : geo; geo.computeVertexNormals();
  const n = geo.attributes.normal, col = new Float32Array(n.count * 3), c = new THREE.Color();
  for (let i = 0; i < n.count; i++) { c.copy(dark).lerp(light, Math.max(0, n.getY(i)) * 0.9 + 0.05); col.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo;
}
const FALLBACK = {
  kelp: () => new THREE.CylinderGeometry(0.02, 0.05, 1, 5, 6).translate(0, 0.5, 0),
  coral: () => new THREE.IcosahedronGeometry(0.5, 0).translate(0, 0.4, 0),
  anemone: () => new THREE.ConeGeometry(0.4, 1, 7).translate(0, 0.5, 0),
  clam: () => new THREE.SphereGeometry(0.5, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
  shell: () => new THREE.ConeGeometry(0.3, 1, 6).translate(0, 0.5, 0),
  };

// A kind of scenery spread along the ride: the generated prop when it exists, else the code shape.
// place(i) gives each copy { x, y, s, ry } and optionally sway (how far it bends in the current).
function scenery(world, key, n, color, place) {
  let m = propMesh(world, key, n, color);
  if (!m) m = new THREE.InstancedMesh(moonlit(FALLBACK[key](), color.clone().multiplyScalar(0.25), color.clone().multiplyScalar(0.7)), new THREE.MeshBasicMaterial({ vertexColors: true }), n);
  m.frustumCulled = false;
  const z0 = rnd(0, L / n), items = Array.from({ length: n }, (_, i) => ({ z: LO + z0 + i * (L / n) + rnd(-6, 6), ph: rnd(0, 6.3), sway: 0, y: FLOOR, ...place(i) }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => {
      const z = wrap(p.z + off), [bx] = c.bend(z);
      dummy.position.set(bx + p.x, p.y, z); dummy.rotation.set(Math.sin(c.t * 0.5 + p.ph) * p.sway * 0.5, p.ry, Math.sin(c.t * 0.7 + p.ph) * p.sway);
      dummy.scale.setScalar(p.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  } };
}

const side = i => (i % 2 ? 1 : -1);
// Water keeps more of its colour than the default dimming allows (grey water reads as fog, not sea),
// and only the brightest things bloom, so nothing under the sea glows like neon.
const WATER = { glare: 0.55, dim: [0.72, 1.15] };

// Assembles a realm from parts, all scrolling with the ride at one speed.
function assemble(parts, opts) {
  const g = new THREE.Group(); let off = 0;
  parts.forEach(p => g.add(p.mesh));
  return { group: g, noBackdrop: true, noDecor: true, ...opts, update(dt, c) {
    off += dt * c.speed * 14;
    for (const p of parts) p.update.length >= 3 ? p.update(dt, c, off) : p.update(c, off);
  } };
}

export const SEA_REALMS = {
  // The kelp forest: tall kelp swaying on both sides and rising past you to the moonlit surface, coral and
  // anemones on the sand, light shafts slanting through, plankton glowing everywhere.
  kelp(pal, world) {
    const sky = waterSky(pal), top = surface(pal), sand = sandFloor(pal);
    const kelpCol = tint(pal[1], pal[3], 0.2), reefCol = tint(pal[2], pal[3], 0.25);
    return assemble([
      { mesh: sky, update() {} }, top, sand, shafts(pal, 12), plankton(pal, 700, 90),
      scenery(world, 'kelp', 64, kelpCol, i => ({ x: side(i) * rnd(20, 75), s: rnd(34, 66), ry: rnd(0, 6.3), sway: 0.07 })),
      scenery(world, 'coral', 24, reefCol, i => ({ x: side(i) * rnd(16, 60), s: rnd(4, 9), ry: rnd(0, 6.3) })),
      scenery(world, 'anemone', 24, tint(pal[2], pal[1], 0.4), i => ({ x: side(i) * rnd(14, 55), s: rnd(2.5, 5), ry: rnd(0, 6.3), sway: 0.12 })),
      scenery(world, 'shell', 14, tint(pal[3], pal[2], 0.3), i => ({ x: side(i) * rnd(12, 40), s: rnd(1.2, 2.4), ry: rnd(0, 6.3) })),
    ], { fog: 0.012, bend: 0.5, ...WATER });
  },

  // The coral trench: you drop between two walls of moonlit rock crusted with coral, with clams and
  // anemones on the ledges. (The generated reef arch was tried over the path, but at that size you ride
  // inside it and it fills the view, so it is left out.) Darker and closer than the forest, with fewer shafts of light.
  trench(pal, world) {
    const rockCol = tint(pal[0], pal[1], 0.35);
    const rock = new THREE.InstancedMesh(moonlit(new THREE.DodecahedronGeometry(1, 0), pal[0].clone().multiplyScalar(0.6), rockCol), new THREE.MeshBasicMaterial({ vertexColors: true }), 40);
    rock.frustumCulled = false;
    const rp = Array.from({ length: 40 }, (_, i) => ({ x: side(i) * rnd(58, 76), y: rnd(-12, 40), z: LO + (i >> 1) * (L / 20) + rnd(-5, 5), s: rnd(12, 22), r: rnd(0, 6.3) }));
    const walls = { mesh: rock, update(dt, c, off) {
      rp.forEach((p, i) => { const z = wrap(p.z + off), [bx] = c.bend(z); dummy.position.set(bx + p.x, p.y, z); dummy.rotation.set(p.r, p.r * 0.6, 0); dummy.scale.set(p.s, p.s * 1.3, p.s); dummy.updateMatrix(); rock.setMatrixAt(i, dummy.matrix); });
      rock.instanceMatrix.needsUpdate = true;
    } };
    return assemble([
      { mesh: waterSky(pal), update() {} }, surface(pal), sandFloor(pal, FLOOR - 4, 0.6), shafts(pal, 5), plankton(pal, 900, 60), walls,
      scenery(world, 'coral', 30, tint(pal[2], pal[3], 0.2), i => ({ x: side(i) * rnd(40, 50), y: rnd(-8, 30), s: rnd(4, 8), ry: rnd(0, 6.3) })),
      scenery(world, 'clam', 16, tint(pal[3], pal[1], 0.3), i => ({ x: side(i) * rnd(18, 34), y: FLOOR - 4, s: rnd(2.5, 4.5), ry: rnd(0, 6.3) })),
      scenery(world, 'anemone', 30, tint(pal[2], pal[1], 0.5), i => ({ x: side(i) * rnd(30, 42), y: rnd(-14, 24), s: rnd(3, 5), ry: rnd(0, 6.3), sway: 0.15 })),
    ], { fog: 0.013, bend: 0.8, ...WATER });
  },

  // The moonpool, the Lantern Mother's lair: open water under a bright full moon whose light pours down
  // through the surface in a ring of shafts, onto a sandy clearing ringed with anemones and kelp.
  moonpool(pal, world) {
    return assemble([
      { mesh: waterSky(pal), update() {} }, surface(pal, 1), sandFloor(pal, FLOOR - 2, 1.3), shafts(pal, 16), plankton(pal, 600, 100),
      scenery(world, 'kelp', 30, tint(pal[1], pal[3], 0.2), i => ({ x: side(i) * rnd(40, 90), s: rnd(40, 64), ry: rnd(0, 6.3), sway: 0.06 })),
      scenery(world, 'anemone', 30, tint(pal[2], pal[1], 0.4), i => ({ x: side(i) * rnd(20, 50), y: FLOOR - 2, s: rnd(3, 6), ry: rnd(0, 6.3), sway: 0.12 })),
      scenery(world, 'clam', 10, tint(pal[3], pal[2], 0.3), i => ({ x: side(i) * rnd(16, 40), y: FLOOR - 2, s: rnd(3, 5), ry: rnd(0, 6.3) })),
    ], { fog: 0.009, bend: 0.3, ...WATER });
  },
};
