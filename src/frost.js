// Frost's ice cathedral: three realms (the nave, the frozen lake and the bell tower lair) made of ice
// columns, pointed arches hung with icicles, frozen floors with cracks, and a night sky full of aurora.
// The light is the aurora and the moon on ice, never glowing lines, because Hayden asked for each world
// to drop the shared technology look.
import * as THREE from 'three';
import { LO, L, rnd, tint, dummy, wrap, specks, moonlit, scenery, side, assemble } from './scenery.js';

const FLOOR = -16;

// The night sky with the aurora: slow curtains of the world's ice blue and violet rippling overhead,
// fading to a dark horizon that matches the background.
function auroraSky(pal) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { t: { value: 0 }, a: { value: pal[1].clone() }, b: { value: pal[2].clone() }, mid: { value: tint(pal[0], pal[1], 0.08) }, top: { value: pal[0].clone().multiplyScalar(0.6) }, low: { value: pal[0].clone().multiplyScalar(0.5) } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t; uniform vec3 a, b, mid, top, low; varying vec3 d;
      void main(){
        float h = d.y;
        vec3 c = h > 0. ? mix(mid, top, smoothstep(0., .7, h)) : mix(mid, low, smoothstep(0., .4, -h));
        // Curtains: bright folds along a slowly wandering line, with fine vertical rays inside them.
        // The offset keeps atan away from (0, 0) straight overhead, which is NaN and blacks out the screen through bloom.
        float x = atan(d.x, -d.z + 1e-3);
        float fold = sin(x * 3. + sin(x * 5. + t * .15) * .8 + t * .05);
        float band = smoothstep(.5, 1., fold) * smoothstep(.08, .3, h) * (1. - smoothstep(.55, .9, h));
        float rays = .6 + .4 * sin(x * 90. + t * .4);
        vec3 au = mix(a, b, smoothstep(.2, .6, h + .15 * sin(x * 2. + t * .1)));
        gl_FragColor = vec4(c + au * band * rays * .55, 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), mat); m.renderOrder = -1;
  return { mesh: m, update(c) { mat.uniforms.t.value = c.t; } };
}

// Frozen floor: pale ice with a web of cracks, catching a little of the aurora's colour. Opaque, and it
// fades into the distance colour (a see-through floor leaves holes in the render target's alpha).
function iceFloor(pal, y = FLOOR, bright = 1) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, fog: false,
    uniforms: { off: { value: 0 }, t: { value: 0 }, ice: { value: tint(pal[0], pal[1], 0.3).multiplyScalar(bright) }, crack: { value: tint(pal[1], pal[3], 0.6) }, glow: { value: tint(pal[1], pal[2], 0.5) }, far: { value: tint(pal[0], pal[1], 0.08) } },
    vertexShader: 'varying vec2 p; varying float d; void main(){ p = position.xz; vec4 wp = modelMatrix * vec4(position,1.); d = length(wp.xz - cameraPosition.xz); gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `uniform float off, t; uniform vec3 ice, crack, glow, far; varying vec2 p; varying float d;
      void main(){ vec2 q = (p - vec2(0., off)) * .07;
        // Cracks: thin lines where wavy patterns cross zero, two scales of them.
        float c1 = 1. - smoothstep(0., .05, abs(sin(q.x * 2.3 + sin(q.y * 1.7)) + sin(q.y * 2.9 + sin(q.x * 1.3)) * .5));
        float c2 = 1. - smoothstep(0., .04, abs(sin(q.x * 6.1 + q.y * 2.) * sin(q.y * 5.3 - q.x)));
        float sheen = .5 + .5 * sin(q.x * .7 + t * .1) * sin(q.y * .5);
        vec3 col = ice * (.85 + .3 * sheen) + crack * (c1 * .5 + c2 * .2) + glow * .12 * sheen;
        gl_FragColor = vec4(mix(far, col, 1. - smoothstep(60., 230., d)), 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 600, 1, 1).rotateX(-Math.PI / 2), mat);
  m.position.set(0, y, -80); m.frustumCulled = false;
  return { mesh: m, update(c, off) { mat.uniforms.t.value = c.t; mat.uniforms.off.value = off; } };
}

// Ice, drawn in code: pale where it faces up, deep blue below, so it reads as lit by the sky.
const iceGeo = (geo, pal) => moonlit(geo, tint(pal[0], pal[1], 0.25), tint(pal[1], pal[3], 0.55));
const iceMat = () => new THREE.MeshBasicMaterial({ vertexColors: true });

// The nave's columns: tall six-sided ice pillars in two rows, flaring at the foot.
function columns(pal, n, near, far, h = 70) {
  const m = new THREE.InstancedMesh(iceGeo(new THREE.CylinderGeometry(0.5, 0.75, 1, 6, 1).translate(0, 0.5, 0), pal), iceMat(), n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(near, far), z: LO + (i >> 1) * (L / (n / 2)), r: rnd(3.5, 5) }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => { const z = wrap(p.z + off), [bx] = c.bend(z); dummy.position.set(bx + p.x, FLOOR - 1, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(p.r, h, p.r); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// Pointed arches over the path (a stretched half ring), each hung with icicles along its curve. The
// icicles are one instanced mesh placed from the same arch positions, so they ride with them.
function arches(pal, n, s = 32, per = 9) {
  const arch = new THREE.InstancedMesh(iceGeo(new THREE.TorusGeometry(1, 0.06, 6, 30, Math.PI), pal), iceMat(), n); arch.frustumCulled = false;
  const ice = new THREE.InstancedMesh(iceGeo(new THREE.ConeGeometry(0.5, 1, 6).rotateX(Math.PI).translate(0, -0.5, 0), pal), iceMat(), n * per); ice.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ z: LO + i * (L / n), drops: Array.from({ length: per }, (_, k) => ({ a: 0.25 + (k + rnd(0, 0.8)) / per * (Math.PI - 0.5), len: rnd(3, 9), w: rnd(0.4, 0.8) })) }));
  const group = new THREE.Group(); group.add(arch, ice);
  return { mesh: group, update(dt, c, off) {
    items.forEach((p, i) => {
      const z = wrap(p.z + off), [bx] = c.bend(z);
      dummy.position.set(bx, FLOOR - 2, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(s, s * 1.45, s); dummy.updateMatrix(); arch.setMatrixAt(i, dummy.matrix);
      p.drops.forEach((d, k) => {
        dummy.position.set(bx + Math.cos(d.a) * s, FLOOR - 2 + Math.sin(d.a) * s * 1.45 - 1, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(d.w, d.len, d.w);
        dummy.updateMatrix(); ice.setMatrixAt(i * per + k, dummy.matrix);
      });
    });
    arch.instanceMatrix.needsUpdate = true; ice.instanceMatrix.needsUpdate = true;
  } };
}

const FALLBACK = {
  icespire: () => new THREE.ConeGeometry(0.25, 1, 6).translate(0, 0.5, 0),
  chandelier: () => new THREE.OctahedronGeometry(0.4).translate(0, 0.5, 0),
  snowflake: () => new THREE.CircleGeometry(0.5, 6).translate(0, 0.5, 0),
  iceharp: () => new THREE.TorusGeometry(0.4, 0.04, 4, 16, Math.PI).translate(0, 0.1, 0),
  geode: () => new THREE.DodecahedronGeometry(0.45).translate(0, 0.4, 0),
  icelantern: () => new THREE.CylinderGeometry(0.2, 0.2, 1, 6).translate(0, 0.5, 0),
};
const piece = (world, key, n, color, place) => scenery(world, key, n, color, place, FALLBACK, FLOOR);
// Ice keeps its blue (the default dimming turns it grey), and only the aurora's brightest folds bloom.
const ICE = { glare: 0.6, dim: [0.85, 1.05] };
const snowCol = pal => tint(pal[3], pal[1], 0.15);

export const FROST_REALMS = {
  // The nave: two rows of ice columns and pointed arches hung with icicles, chandeliers of ice overhead,
  // ice lanterns on the frozen floor, snow drifting down and the aurora seen through the open roof.
  nave(pal, world) {
    const sky = auroraSky(pal);
    return assemble([
      sky, iceFloor(pal), specks(pal, 500, 80, -14, 60, snowCol(pal), 0.28),
      columns(pal, 32, 26, 34), arches(pal, 7),
      piece(world, 'chandelier', 7, tint(pal[3], pal[1], 0.3), () => ({ x: rnd(-8, 8), y: 22, s: rnd(8, 12), ry: rnd(0, 6.3), sway: 0.03 })),
      piece(world, 'icelantern', 16, tint(pal[3], pal[2], 0.2), i => ({ x: side(i) * rnd(16, 24), s: rnd(3, 5), ry: rnd(0, 6.3) })),
      piece(world, 'icespire', 12, tint(pal[1], pal[3], 0.4), i => ({ x: side(i) * rnd(45, 90), s: rnd(40, 70), ry: rnd(0, 6.3) })),
    ], { fog: 0.01, bend: 0.4, ...ICE });
  },

  // The frozen lake: an open sheet of cracked ice under the whole aurora, ringed by far ice spires,
  // with geodes frozen into the surface and giant snowflakes turning slowly in the air.
  lake(pal, world) {
    return assemble([
      auroraSky(pal), iceFloor(pal, FLOOR, 1.2), specks(pal, 600, 100, -14, 60, snowCol(pal), 0.3),
      piece(world, 'icespire', 18, tint(pal[1], pal[3], 0.4), i => ({ x: side(i) * rnd(40, 120), s: rnd(30, 80), ry: rnd(0, 6.3) })),
      piece(world, 'geode', 14, tint(pal[2], pal[3], 0.3), i => ({ x: side(i) * rnd(14, 50), s: rnd(3, 7), ry: rnd(0, 6.3) })),
      piece(world, 'snowflake', 10, tint(pal[3], pal[1], 0.2), i => ({ x: side(i) * rnd(25, 60), y: rnd(0, 30), s: rnd(6, 12), ry: rnd(0, 6.3), sway: 0.2 })),
    ], { fog: 0.006, bend: 0.3, ...ICE });
  },

  // The bell tower, the Glass Bell's lair: a tight ring of tall ice columns open to the aurora, ice harps
  // standing between them and lanterns at their feet.
  belltower(pal, world) {
    return assemble([
      auroraSky(pal), iceFloor(pal, FLOOR, 1.1), specks(pal, 500, 70, -14, 60, snowCol(pal), 0.28),
      columns(pal, 24, 30, 40, 110), arches(pal, 5, 36, 11),
      piece(world, 'iceharp', 8, tint(pal[3], pal[2], 0.25), i => ({ x: side(i) * rnd(22, 30), s: rnd(10, 14), ry: side(i) * Math.PI / 2 })),
      piece(world, 'icelantern', 12, tint(pal[3], pal[2], 0.2), i => ({ x: side(i) * rnd(14, 22), s: rnd(3, 5), ry: rnd(0, 6.3) })),
    ], { fog: 0.008, bend: 0.2, ...ICE });
  },
};
