// Scenery shared by the worlds' own realms (sea.js, forest.js): things spread along the ride that scroll
// past with it, shafts of light from above, glowing specks, shapes lit from above, and assemble(), which
// builds a realm from these parts. Each world uses them with its own shapes, colours and props.
import * as THREE from 'three';
import { propMesh } from './art.js';

// Scenery runs from 280 ahead to 120 behind, so it is still there when the camera turns round.
export const LO = -280, L = 400;
// Phones and tablets (a touch screen as the main pointer) get lighter scenery: half the shafts of light and
// specks. Hayden's Android phone flashed black in Verdant, whose many overlapping see-through sunbeams are
// heavy for a phone's graphics chip to fill.
export const LITE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const wrap = z => ((((z - LO) % L) + L) % L) + LO;
export const rnd = (a, b) => a + Math.random() * (b - a);
export const tint = (a, b, k) => a.clone().lerp(b, k);
export const dummy = new THREE.Object3D();

// Shafts of light slanting down from above (moonlight through water, sunlight through leaves). Each is an open cone, brightest at the top and
// fading out long before the floor, drawn additively so where two cross the water looks brighter.
export function shafts(pal, n, top = 62, color = tint(pal[1], pal[3], 0.6), k = 1, width = 1) {
  if (LITE) n = Math.ceil(n / 2);
  const geo = new THREE.CylinderGeometry(2.5, 9, 80, 20, 1, true).translate(0, -40, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, c: { value: color }, k: { value: k } },
    vertexShader: `varying float v; varying float w; varying vec3 n; varying vec3 e;
      void main(){ v = uv.y; vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.); w = wp.x * .05 + wp.z * .03;
        n = normalize(mat3(modelMatrix * instanceMatrix) * normal); e = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float t, k; uniform vec3 c; varying float v; varying float w; varying vec3 n; varying vec3 e;
      void main(){ float edge = pow(clamp(abs(dot(n, e)), 0., 1.), 1.5);
        // v is clamped because it can come out a hair below 0 at the cone's open end, and pow() of a negative
        // number is NaN on Direct3D (Hayden's NVIDIA card): one NaN pixel, spread by the bloom, turned Tidal and
        // Verdant black there while software renderers drew them fine.
        float a = pow(clamp(v, 0., 1.), 1.6) * edge * (.07 + .04 * sin(t * .7 + w)) * k;
        gl_FragColor = vec4(c, a); }`,
  });
  const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: (i % 2 ? 1 : -1) * rnd(4, 70), z: LO + (i + rnd(0, 1)) * (L / n), tilt: rnd(0.12, 0.3), ry: rnd(0, 6.3), s: rnd(0.8, 1.6) }));
  return { mesh: m, update(dt, c, off) {
    mat.uniforms.t.value = c.t;
    items.forEach((p, i) => {
      const z = wrap(p.z + off * 0.6), [bx] = c.bend(z);
      dummy.position.set(bx + p.x, top, z); dummy.rotation.set(p.tilt * Math.cos(p.ry), 0, p.tilt * Math.sin(p.ry) + Math.sin(c.t * 0.2 + i) * 0.03);
      dummy.scale.set(p.s * width, 1, p.s * width); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// Specks that glow (plankton in water, pollen in a forest), scattered through the air or water and
// blinking slowly with the beat.
export function specks(pal, n, spread, y0 = -14, y1 = 58, color = tint(pal[1], pal[3], 0.3), size = 0.35) {
  if (LITE) n = Math.ceil(n / 2);
  const pos = new Float32Array(n * 3), base = [];
  for (let i = 0; i < n; i++) base.push({ x: rnd(-spread, spread), y: rnd(y0, y1), z: rnd(LO, LO + L), ph: rnd(0, 6.3) });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
  const m = new THREE.Points(geo, mat); m.frustumCulled = false;
  return { mesh: m, update(dt, c, off) {
    base.forEach((p, i) => {
      const z = wrap(p.z + off * 0.7), [bx, by] = c.bend(z);
      pos[i * 3] = bx + p.x + Math.sin(c.t * 0.3 + p.ph) * 1.5; pos[i * 3 + 1] = by * 0.3 + p.y + Math.sin(c.t * 0.5 + p.ph) * 0.8; pos[i * 3 + 2] = z;
    });
    mat.opacity = 0.55 + 0.3 * c.pulse; geo.attributes.position.needsUpdate = true;
  } };
}

// Shapes drawn in code, with their tops lit from above and their undersides in shadow (baked into vertex
// colours, since the realms are unlit). Used for rock walls and trunks, and in place of a world's generated
// props if those haven't loaded.
export function moonlit(geo, dark, light) {
  geo = geo.index ? geo.toNonIndexed() : geo; geo.computeVertexNormals();
  const n = geo.attributes.normal, col = new Float32Array(n.count * 3), c = new THREE.Color();
  for (let i = 0; i < n.count; i++) { c.copy(dark).lerp(light, Math.max(0, n.getY(i)) * 0.9 + 0.05); col.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo;
}

// A kind of scenery spread along the ride: the generated prop when it exists, else the code shape.
// place(i) gives each copy { x, y, s, ry } and optionally sway (how far it bends in the current or wind).
// fallback maps prop keys to code shapes.
export function scenery(world, key, n, color, place, fallback, floor = -16) {
  let m = propMesh(world, key, n, color);
  if (!m) m = new THREE.InstancedMesh(moonlit(fallback[key](), color.clone().multiplyScalar(0.25), color.clone().multiplyScalar(0.7)), new THREE.MeshBasicMaterial({ vertexColors: true }), n);
  m.frustumCulled = false;
  const z0 = rnd(0, L / n), items = Array.from({ length: n }, (_, i) => ({ z: LO + z0 + i * (L / n) + rnd(-6, 6), ph: rnd(0, 6.3), sway: 0, y: floor, ...place(i) }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => {
      const z = wrap(p.z + off), [bx] = c.bend(z);
      dummy.position.set(bx + p.x, p.y, z); dummy.rotation.set(Math.sin(c.t * 0.5 + p.ph) * p.sway * 0.5, p.ry, Math.sin(c.t * 0.7 + p.ph) * p.sway);
      dummy.scale.setScalar(p.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  } };
}

export const side = i => (i % 2 ? 1 : -1);

// Assembles a realm from parts, all scrolling with the ride at one speed.
export function assemble(parts, opts) {
  const g = new THREE.Group(); let off = 0;
  parts.forEach(p => g.add(p.mesh));
  return { group: g, noBackdrop: true, noDecor: true, ...opts, update(dt, c) {
    off += dt * c.speed * 14;
    for (const p of parts) p.update.length >= 3 ? p.update(dt, c, off) : p.update(c, off);
  } };
}
