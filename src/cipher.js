// Cipher's machine city: three realms (the data rain, the circuit district and the kernel lair). Cipher is
// the one world that keeps the technology theme, and Hayden's plan has it lean in harder now that the other
// worlds have dropped it: falling code, glowing circuit traces, screens of glyphs and wireframe rings.
import * as THREE from 'three';
import { LO, L, rnd, tint, dummy, wrap, specks, scenery, side, assemble } from './scenery.js';

const FLOOR = -16;

// The night over the city: deep violet, darker overhead, with a faint scan of lighter bands drifting down.
function voidSky(pal) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { t: { value: 0 }, top: { value: pal[0].clone().multiplyScalar(0.5) }, mid: { value: tint(pal[0], pal[1], 0.06) }, scan: { value: pal[1].clone().multiplyScalar(0.05) } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t; uniform vec3 top, mid, scan; varying vec3 d;
      void main(){ vec3 c = mix(mid, top, smoothstep(0., .6, d.y));
        c += scan * smoothstep(.7, 1., sin(d.y * 60. + t * 2.)) * (1. - smoothstep(0., .5, d.y));
        gl_FragColor = vec4(c, 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), mat); m.renderOrder = -1;
  return { mesh: m, update(c) { mat.uniforms.t.value = c.t; } };
}

// The ground: a dark board laid with circuit traces that run along and across the ride and turn corners,
// pads where they meet, and pulses of light racing along them. Opaque, fading into the distance colour, with
// the fade worked out per pixel (worked out at the four far corners of one big square it would fade it all).
function circuitFloor(pal, y = FLOOR) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, fog: false,
    uniforms: { off: { value: 0 }, t: { value: 0 }, board: { value: tint(pal[0], pal[1], 0.02) }, trace: { value: tint(pal[1], pal[3], 0.15).multiplyScalar(0.35) }, pulse: { value: pal[2].clone() }, far: { value: pal[0].clone() } },
    vertexShader: 'varying vec2 p, wq; void main(){ p = position.xz; vec4 wp = modelMatrix * vec4(position,1.); wq = wp.xz; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `uniform float off, t; uniform vec3 board, trace, pulse, far; varying vec2 p, wq;
      float hash(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){ vec2 q = (p - vec2(0., off)) * .25; float d = length(wq - cameraPosition.xz);
        vec2 cell = floor(q), f = fract(q); float h = hash(cell);
        // Each cell carries a trace along it or across it (or none), so lines join up into long runs that turn.
        float along = step(.45, h) * smoothstep(.06, .02, abs(f.x - .5));
        float across = step(h, .3) * smoothstep(.06, .02, abs(f.y - .5));
        float pad = step(.85, hash(cell + 7.)) * smoothstep(.16, .1, length(f - .5));
        float line = max(max(along, across), pad);
        // Pulses race along the traces towards you, each run at its own pace.
        float run = fract(q.y * .08 + t * (.3 + h * .4) + h * 5.); float lit = smoothstep(.96, 1., run) * along;
        vec3 col = board + trace * line + pulse * lit * 1.4;
        gl_FragColor = vec4(mix(far, col, 1. - smoothstep(60., 220., d)), 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 600, 1, 1).rotateX(-Math.PI / 2), mat);
  m.position.set(0, y, -80); m.frustumCulled = false;
  return { mesh: m, update(c, off) { mat.uniforms.t.value = c.t; mat.uniforms.off.value = off; } };
}

// Code rain: columns of made-up glyphs (each a little grid of lit blocks, picked at random) streaming down a
// surface, the head of each stream brightest and its tail fading. Used on tall sheets and on tower faces.
function glyphMat(pal, cols = 18, rows = 60, k = 1) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthWrite: false, fog: false, transparent: true, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, head: { value: tint(pal[2], pal[3], 0.4) }, tail: { value: pal[2].clone().lerp(pal[1], 0.3) }, grid: { value: new THREE.Vector2(cols, rows) }, k: { value: k } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t, k; uniform vec3 head, tail; uniform vec2 grid; varying vec2 u;
      float hash(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){ vec2 g = u * grid, c = floor(g), f = fract(g);
        float sp = .6 + hash(vec2(c.x, 1.)) * 1.4, ph = hash(vec2(c.x, 2.)) * 40.;
        // How far this cell is behind the head of its column's stream, which falls and wraps round.
        float pos = mod(ph + t * sp * 6., grid.y + 20.), back = pos - (grid.y - c.y);
        float on = step(0., back) * exp(-back * .12) * step(back, 30.);
        // The glyph: a 3 by 4 grid of blocks, each lit or not, changing now and then.
        vec2 b = floor(f * vec2(3., 4.)); float bit = step(.45, hash(c * 3.1 + b + floor(t * 2. + hash(c) * 9.)));
        float inside = step(.1, f.x) * step(f.x, .9) * step(.08, f.y) * step(f.y, .92);
        vec3 col = mix(tail, head, smoothstep(2., 0., back));
        gl_FragColor = vec4(col * bit * inside * on * k, 1.); }`,
  });
}
function codeSheets(pal, n, near, far, h = [60, 110]) {
  const mat = glyphMat(pal);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), mat, n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(near, far), z: LO + (i >> 1) * (L / (n / 2)) + rnd(-6, 6), w: rnd(8, 16), h: rnd(...h) }));
  return { mesh: m, update(dt, c, off) {
    mat.uniforms.t.value = c.t;
    items.forEach((p, i) => { const z = wrap(p.z + off), [bx] = c.bend(z); dummy.position.set(bx + p.x, FLOOR - 1, z); dummy.rotation.set(0, p.x > 0 ? -Math.PI / 2 : Math.PI / 2, 0); dummy.scale.set(p.w, p.h, 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// Server towers: dark blocks with glyph screens running down their faces, in rows down each side.
function towers(pal, n, near, far) {
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: tint(pal[0], pal[1], 0.03) }), n);
  const mat = glyphMat(pal, 6, 40, 0.8);
  const face = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), mat, n);
  [body, face].forEach(m => (m.frustumCulled = false));
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(near, far), z: LO + (i >> 1) * (L / (n / 2)), w: rnd(8, 14), h: rnd(30, 80) }));
  const group = new THREE.Group(); group.add(body, face);
  return { mesh: group, update(dt, c, off) {
    mat.uniforms.t.value = c.t;
    items.forEach((p, i) => {
      const z = wrap(p.z + off), [bx] = c.bend(z), s = Math.sign(p.x);
      dummy.rotation.set(0, 0, 0); dummy.position.set(bx + p.x, FLOOR - 1, z); dummy.scale.set(p.w, p.h, p.w); dummy.updateMatrix(); body.setMatrixAt(i, dummy.matrix);
      // The screen is on the face turned towards the path, a hair in front of it.
      dummy.position.set(bx + p.x - s * (p.w / 2 + 0.05), FLOOR - 1, z); dummy.rotation.set(0, -s * Math.PI / 2, 0); dummy.scale.set(p.w * 0.8, p.h * 0.95, 1); dummy.updateMatrix(); face.setMatrixAt(i, dummy.matrix);
    });
    body.instanceMatrix.needsUpdate = face.instanceMatrix.needsUpdate = true;
  } };
}

// Wireframe rings: great thin hoops of light hanging over the path, turning slowly, that the ride passes
// through. In the lair they stand still round the guardian and spin faster on the beat.
function rings(pal, n, r = 34, spin = 0.2, fixed = false) {
  const mat = new THREE.MeshBasicMaterial({ color: pal[1].clone().multiplyScalar(0.7), wireframe: true, transparent: true, opacity: 0.5 });
  const m = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.012, 4, 64), mat, n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ z: fixed ? -120 : LO + i * (L / n), r: fixed ? r * (0.6 + i * 0.25) : r, a: rnd(0, 6.3), tilt: fixed ? i * 0.5 : 0 }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => {
      p.a += dt * spin * (1 + c.pulse) * (i % 2 ? 1 : -1);
      const z = fixed ? p.z : wrap(p.z + off), [bx, by] = c.bend(z);
      dummy.position.set(bx, (fixed ? 10 : by) , z); dummy.rotation.set(p.tilt, p.tilt * 0.6, p.a); dummy.scale.setScalar(p.r); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// The world's generated machine props (or these code shapes until they load): server racks, holograms, data
// cubes, antenna masts, giant chips and knots of cable.
const FALLBACK = {
  server: () => new THREE.BoxGeometry(0.5, 1, 0.5).translate(0, 0.5, 0),
  hologram: () => new THREE.ConeGeometry(0.4, 1, 6, 1, true).translate(0, 0.5, 0),
  datacube: () => new THREE.BoxGeometry(0.6, 0.6, 0.6).translate(0, 0.3, 0),
  antenna: () => new THREE.CylinderGeometry(0.03, 0.08, 1, 4).translate(0, 0.5, 0),
  chip: () => new THREE.BoxGeometry(1, 0.1, 1).translate(0, 0.05, 0),
  cableknot: () => new THREE.TorusKnotGeometry(0.35, 0.08, 48, 6).translate(0, 0.5, 0),
};
const part = (world, key, n, color, place) => scenery(world, key, n, color, place, FALLBACK, FLOOR);
// Lime glitter of stray bits hanging in the air.
const bits = pal => specks(pal, 400, 80, -14, 50, tint(pal[2], pal[3], 0.2), 0.22);
// Only the code and pulses bloom, the city stays dark.
const NEON = { glare: 0.6, dim: [0.9, 1.05] };

export const CIPHER_REALMS = {
  // The data rain: sheets of falling code standing in rows down both sides over a circuit-board floor, with
  // wireframe rings over the path.
  datarain(pal, world) {
    return assemble([
      voidSky(pal), circuitFloor(pal), bits(pal), codeSheets(pal, 24, 24, 50), rings(pal, 6),
      part(world, 'datacube', 12, tint(pal[1], pal[2], 0.3), i => ({ x: side(i) * rnd(16, 40), y: rnd(-6, 26), s: rnd(3, 6), ry: rnd(0, 6.3), sway: 0.1 })),
      part(world, 'hologram', 8, tint(pal[2], pal[3], 0.3), i => ({ x: side(i) * rnd(18, 26), s: rnd(6, 10), ry: rnd(0, 6.3) })),
    ], { fog: 0.008, bend: 0.4, ...NEON });
  },

  // The circuit district: server towers with glyph screens, code sheets far behind them, and the board below.
  circuit(pal, world) {
    return assemble([
      voidSky(pal), circuitFloor(pal), bits(pal), towers(pal, 24, 26, 40), codeSheets(pal, 14, 60, 90, [90, 140]),
      part(world, 'server', 12, tint(pal[1], pal[3], 0.2), i => ({ x: side(i) * rnd(16, 21), s: rnd(8, 12), ry: side(i) * Math.PI / 2 })),
      part(world, 'chip', 10, tint(pal[2], pal[1], 0.4), i => ({ x: side(i) * rnd(12, 30), s: rnd(4, 7), ry: rnd(0, 6.3) })),
      part(world, 'antenna', 8, tint(pal[1], pal[3], 0.3), i => ({ x: side(i) * rnd(45, 70), s: rnd(20, 35), ry: rnd(0, 6.3) })),
    ], { fog: 0.007, bend: 0.3, ...NEON });
  },

  // The kernel, the guardian's lair: a ring of code sheets all round, nested wireframe rings standing round the
  // guardian and spinning on the beat.
  kernel(pal, world) {
    return assemble([
      voidSky(pal), circuitFloor(pal), bits(pal), codeSheets(pal, 20, 50, 70, [100, 160]), rings(pal, 4, 26, 0.5, true),
      part(world, 'cableknot', 8, tint(pal[1], pal[2], 0.3), i => ({ x: side(i) * rnd(30, 48), s: rnd(8, 14), ry: rnd(0, 6.3) })),
    ], { fog: 0.005, bend: 0.1, ...NEON });
  },
};
