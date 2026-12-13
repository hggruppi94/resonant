// Tidal's deep dive: three underwater realms (the kelp forest, the coral trench and the moonpool lair)
// and the pieces they share: a water column that is bright near the surface and black below, a rippling
// surface seen from underneath, shafts of moonlight, a sandy floor with caustics, and glowing plankton.
// Nothing here glows like neon: the light comes down from the moon above, as it would in real water,
// because Hayden asked for each world to stop sharing the technology look.
import * as THREE from 'three';
import { LO, L, rnd, tint, dummy, wrap, shafts, specks, moonlit, scenery, side, assemble } from './scenery.js';


const FLOOR = -16, SURFACE = 62;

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

// The sea floor: pale sand with the rippling net of light that sunlit (here moonlit) water throws on it.
// It fades into the distance colour instead of meeting a hard edge. It is opaque: the world is drawn into a
// render target, and a see-through floor left holes in its alpha that came out black.
function sandFloor(pal, y = FLOOR, bright = 1) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, fog: false,
    uniforms: { far: { value: tint(pal[0], pal[1], 0.08) }, t: { value: 0 }, off: { value: 0 }, sand: { value: tint(pal[0], pal[1], 0.18) }, light: { value: tint(pal[1], pal[3], 0.55).multiplyScalar(bright) } },
    vertexShader: 'varying vec2 p; varying float d; void main(){ p = position.xz; vec4 wp = modelMatrix * vec4(position,1.); d = length(wp.xz - cameraPosition.xz); gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `uniform float t, off; uniform vec3 sand, light, far; varying vec2 p; varying float d;
      float net(vec2 q){ return pow(1. - abs(sin(q.x + sin(q.y * 1.4 + t * .8)) * sin(q.y + sin(q.x * 1.2 - t * .7))), 7.); }
      void main(){ vec2 q = (p - vec2(0., off)) * .16;
        float k = net(q) * .7 + net(q * 1.7 + 3.1) * .4;
        float a = 1. - smoothstep(60., 230., d);
        gl_FragColor = vec4(mix(far, sand + light * k * .55, a), 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 600, 1, 1).rotateX(-Math.PI / 2), mat);
  m.position.set(0, y, -80); m.frustumCulled = false;
  return { mesh: m, update(c, off) { mat.uniforms.t.value = c.t; mat.uniforms.off.value = off; } };
}

const FALLBACK = {
  kelp: () => new THREE.CylinderGeometry(0.02, 0.05, 1, 5, 6).translate(0, 0.5, 0),
  coral: () => new THREE.IcosahedronGeometry(0.5, 0).translate(0, 0.4, 0),
  anemone: () => new THREE.ConeGeometry(0.4, 1, 7).translate(0, 0.5, 0),
  clam: () => new THREE.SphereGeometry(0.5, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
  shell: () => new THREE.ConeGeometry(0.3, 1, 6).translate(0, 0.5, 0),
  };


// Water keeps more of its colour than the default dimming allows (grey water reads as fog, not sea),
// and only the brightest things bloom, so nothing under the sea glows like neon.
const WATER = { glare: 0.55, dim: [0.72, 1.15] };

export const SEA_REALMS = {
  // The kelp forest: tall kelp swaying on both sides and rising past you to the moonlit surface, coral and
  // anemones on the sand, light shafts slanting through, plankton glowing everywhere.
  kelp(pal, world) {
    const sky = waterSky(pal), top = surface(pal), sand = sandFloor(pal);
    const kelpCol = tint(pal[1], pal[3], 0.2), reefCol = tint(pal[2], pal[3], 0.25);
    return assemble([
      { mesh: sky, update() {} }, top, sand, shafts(pal, 12, SURFACE), specks(pal, 700, 90),
      scenery(world, 'kelp', 64, kelpCol, i => ({ x: side(i) * rnd(20, 75), s: rnd(34, 66), ry: rnd(0, 6.3), sway: 0.07 }), FALLBACK),
      scenery(world, 'coral', 24, reefCol, i => ({ x: side(i) * rnd(16, 60), s: rnd(4, 9), ry: rnd(0, 6.3) }), FALLBACK),
      scenery(world, 'anemone', 24, tint(pal[2], pal[1], 0.4), i => ({ x: side(i) * rnd(14, 55), s: rnd(2.5, 5), ry: rnd(0, 6.3), sway: 0.12 }), FALLBACK),
      scenery(world, 'shell', 14, tint(pal[3], pal[2], 0.3), i => ({ x: side(i) * rnd(12, 40), s: rnd(1.2, 2.4), ry: rnd(0, 6.3) }), FALLBACK),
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
      { mesh: waterSky(pal), update() {} }, surface(pal), sandFloor(pal, FLOOR - 4, 0.6), shafts(pal, 5, SURFACE), specks(pal, 900, 60), walls,
      scenery(world, 'coral', 30, tint(pal[2], pal[3], 0.2), i => ({ x: side(i) * rnd(40, 50), y: rnd(-8, 30), s: rnd(4, 8), ry: rnd(0, 6.3) }), FALLBACK),
      scenery(world, 'clam', 16, tint(pal[3], pal[1], 0.3), i => ({ x: side(i) * rnd(18, 34), y: FLOOR - 4, s: rnd(2.5, 4.5), ry: rnd(0, 6.3) }), FALLBACK),
      scenery(world, 'anemone', 30, tint(pal[2], pal[1], 0.5), i => ({ x: side(i) * rnd(30, 42), y: rnd(-14, 24), s: rnd(3, 5), ry: rnd(0, 6.3), sway: 0.15 }), FALLBACK),
    ], { fog: 0.013, bend: 0.8, ...WATER });
  },

  // The moonpool, the Lantern Mother's lair: open water under a bright full moon whose light pours down
  // through the surface in a ring of shafts, onto a sandy clearing ringed with anemones and kelp.
  moonpool(pal, world) {
    return assemble([
      { mesh: waterSky(pal), update() {} }, surface(pal, 1), sandFloor(pal, FLOOR - 2, 1.3), shafts(pal, 16, SURFACE), specks(pal, 600, 100),
      scenery(world, 'kelp', 30, tint(pal[1], pal[3], 0.2), i => ({ x: side(i) * rnd(40, 90), s: rnd(40, 64), ry: rnd(0, 6.3), sway: 0.06 }), FALLBACK),
      scenery(world, 'anemone', 30, tint(pal[2], pal[1], 0.4), i => ({ x: side(i) * rnd(20, 50), y: FLOOR - 2, s: rnd(3, 6), ry: rnd(0, 6.3), sway: 0.12 }), FALLBACK),
      scenery(world, 'clam', 10, tint(pal[3], pal[2], 0.3), i => ({ x: side(i) * rnd(16, 40), y: FLOOR - 2, s: rnd(3, 5), ry: rnd(0, 6.3) }), FALLBACK),
    ], { fog: 0.009, bend: 0.3, ...WATER });
  },
};
