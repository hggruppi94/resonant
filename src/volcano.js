// Ember's volcano: three realms (the lava river, the caldera and the magma heart lair) made of black rock
// cut by glowing lava, obsidian spires lit from below, lava falls and drifting embers. All the light comes
// up from the lava, never from glowing lines, because Hayden asked for each world to drop the shared
// technology look.
import * as THREE from 'three';
import { LO, L, rnd, tint, dummy, wrap, specks, scenery, side, assemble } from './scenery.js';

const FLOOR = -16;

// The air inside the mountain: smoky black overhead, glowing a deep red low down where the lava lights the
// smoke, with slow rolling billows. Its horizon matches the background so the fog meets it without a seam.
function smokeSky(pal) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { t: { value: 0 }, top: { value: pal[0].clone().multiplyScalar(0.4) }, mid: { value: pal[0].clone() }, glow: { value: pal[1].clone().multiplyScalar(0.18) } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t; uniform vec3 top, mid, glow; varying vec3 d;
      void main(){
        vec3 c = mix(mid, top, smoothstep(0., .5, d.y));
        // Smoke billows: slow lumps that catch the lava's glow, strongest just above the horizon.
        // The offset keeps atan away from (0, 0) straight overhead, which is NaN and blacks out the screen through bloom.
        float x = atan(d.x, -d.z + 1e-3);
        float b = .5 + .5 * sin(x * 5. + sin(d.y * 7. + t * .08) * 2.5) * sin(d.y * 11. + t * .05 - x * 3.);
        c += glow * (.4 + .6 * b) * exp(-max(d.y, 0.) * 4.);
        gl_FragColor = vec4(c, 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), mat); m.renderOrder = -1;
  return { mesh: m, update(c) { mat.uniforms.t.value = c.t; } };
}

// The ground: black, crusted rock with bright cracks, and rivers of lava flowing along it. `river` is how
// far out the two lava channels run beside the path (0 for none); `lake` turns most of the ground into lava
// with plates of cooling crust floating on it. Opaque, fading into the distance colour, and its fade distance
// is worked out per pixel (worked out at the four far corners of one big square it would fade it all).
function lavaFloor(pal, river = 12, lake = 0, y = FLOOR) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, fog: false,
    uniforms: { off: { value: 0 }, t: { value: 0 }, river: { value: river }, lake: { value: lake }, rock: { value: tint(pal[0], pal[3], 0.015) }, hot: { value: pal[1].clone() }, white: { value: pal[2].clone() }, far: { value: pal[0].clone() } },
    vertexShader: 'varying vec2 p, wq; void main(){ p = position.xz; vec4 wp = modelMatrix * vec4(position,1.); wq = wp.xz; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `uniform float off, t, river, lake; uniform vec3 rock, hot, white, far; varying vec2 p, wq;
      void main(){ vec2 q = p - vec2(0., off); float d = length(wq - cameraPosition.xz);
        // Cracks in the crust: thin lines where wavy patterns cross zero, glowing faintly from beneath.
        vec2 g = q * .08;
        float cr = 1. - smoothstep(0., .06, abs(sin(g.x * 2.1 + sin(g.y * 1.6)) + sin(g.y * 2.7 + sin(g.x * 1.4)) * .6));
        // Lava: two channels beside the path that wind a little, or a whole lake broken by crust plates.
        float wind = sin(q.y * .03) * 3.;
        float ch = river > 0. ? smoothstep(4., 1.5, abs(abs(p.x + wind) - river)) : 0.;
        float plates = smoothstep(.15, .35, abs(sin(g.x * 1.7 + sin(g.y * 1.1)) * sin(g.y * 1.9 - g.x * .7)));
        // Hayden, Dec 29: geometric and lava together, both unmistakable. The crust is cut into a grid of
        // hexagonal tiles, and lava glows in every seam between them, pulsing outwards in rings; out on the lake
        // the plates are those same hexagons, floating on the lava.
        vec2 hq = q * .055; vec2 hr = vec2(1., 1.7320508); vec2 ha = mod(hq, hr) - hr * .5, hb = mod(hq - hr * .5, hr) - hr * .5;
        vec2 hc = dot(ha, ha) < dot(hb, hb) ? ha : hb; vec2 hh = abs(hc);
        float hx = max(dot(hh, normalize(hr)), hh.x);
        float seam = smoothstep(.42, .495, hx);
        float pulse = .55 + .45 * sin(length(hq - hc) * 1.3 - t * 1.6);
        plates = mix(plates, 1. - seam, .6);
        float lava = max(max(ch, lake * (1. - plates)), seam * pulse * (1. - ch) * .9);
        // The lava itself flows along the ride and brightens to yellow-white in its hottest streaks.
        float flow = .5 + .5 * sin(q.y * .35 + sin(p.x * .4) * 2. - t * 2.);
        vec3 lv = mix(hot, white, flow * flow * .7) * (.8 + .3 * flow);
        vec3 col = rock * (1. + cr * .3) + hot * cr * .25 + lv * lava;
        gl_FragColor = vec4(mix(far, col, 1. - smoothstep(60., 220., d)), 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 600, 1, 1).rotateX(-Math.PI / 2), mat);
  m.position.set(0, y, -80); m.frustumCulled = false;
  return { mesh: m, update(c, off) { mat.uniforms.t.value = c.t; mat.uniforms.off.value = off; } };
}

// Black rock lit from below: the lava's glow lights it near the ground and it fades to black higher up,
// worked out from the height in the world, so tall spires and short boulders glow alike at their feet. Faces
// turned towards the ground catch a little more. (Vertex colours blend in straight lines between corners,
// which on long faces gives a pattern of light and dark triangles instead of a smooth fade.)
// `edges` lights the rock's sharp edges with lava as well (it needs the bary attribute from withBary()), so the
// spires read as cut geometric crystals with lava running in their seams.
function rockMat(pal, k = 0.35, reach = 0.07, edges = 0) {
  return new THREE.ShaderMaterial({
    fog: true, defines: edges ? { EDGES: 1 } : {},
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), black: { value: tint(pal[0], pal[3], 0.006) }, warm: { value: pal[1].clone().multiplyScalar(k) }, ground: { value: FLOOR }, reach: { value: reach }, edges: { value: edges }, hot: { value: tint(pal[1], pal[2], 0.35) }, t: { value: 0 } },
    vertexShader: `varying float h, dn; varying vec3 vb;
      #ifdef EDGES
      attribute vec3 bary;
      #endif
      #include <fog_pars_vertex>
      void main(){
        #ifdef EDGES
        vb = bary;
        #endif
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.); h = wp.y;
        dn = max(0., -normalize(mat3(modelMatrix * instanceMatrix) * normal).y);
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 black, warm, hot; uniform float ground, reach, edges, t; varying float h, dn; varying vec3 vb;
      #include <fog_pars_fragment>
      void main(){ float g = exp(-max(0., h - ground) * reach) * (.75 + .5 * dn);
        vec3 col = mix(black, warm, clamp(g, 0., 1.));
        #ifdef EDGES
        // fwidth keeps the seam the same thin line however far away or stretched the face is.
        float e = min(min(vb.x, vb.y), vb.z), w = fwidth(e) * 1.6;
        float seam = 1. - smoothstep(w * .5, w * 1.5 + .004, e);
        col += hot * seam * edges * (.7 + .3 * sin(h * .15 - t * 2.));
        #endif
        gl_FragColor = vec4(col, 1.);
        #include <fog_fragment>
      }`,
  });
}

// Gives a geometry a barycentric attribute (each triangle's corners 1,0,0 / 0,1,0 / 0,0,1), which the shaders
// use to find its edges.
function withBary(g) {
  g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, b = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) b[i * 3 + (i % 3)] = 1;
  g.setAttribute('bary', new THREE.BufferAttribute(b, 3)); return g;
}

// Obsidian spires: tall, sharp, many-sided spikes of black glass, in two ragged rows beside the path, some
// leaning. Their faces are cut flat so the glow catches facet by facet.
function spires(pal, n, near, far, h = [30, 70]) {
  // A cone with no bottom ring of faces and a single side band: its long side edges are what glow.
  const m = new THREE.InstancedMesh(withBary(new THREE.ConeGeometry(1, 1, 5, 1, true).translate(0, 0.5, 0)), rockMat(pal, 0.4, 0.07, 1), n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(near, far), z: LO + (i >> 1) * (L / (n / 2)) + rnd(-5, 5), r: rnd(3, 7), h: rnd(...h), lean: rnd(-0.2, 0.2), ry: rnd(0, 6.3) }));
  return { mesh: m, update(dt, c, off) {
    m.material.uniforms.t.value = c.t;
    items.forEach((p, i) => { const z = wrap(p.z + off), [bx] = c.bend(z); dummy.position.set(bx + p.x, FLOOR - 2, z); dummy.rotation.set(0, p.ry, p.lean); dummy.scale.set(p.r, p.h, p.r); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// Boulders of cooled lava scattered along the banks.
function boulders(pal, n, near, far) {
  const m = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat(pal, 0.3, 0.25), n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(near, far), z: LO + (i + rnd(0, 1)) * (L / n), s: rnd(2, 6), ry: rnd(0, 6.3) }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => { const z = wrap(p.z + off), [bx] = c.bend(z); dummy.position.set(bx + p.x, FLOOR + p.s * 0.3, z); dummy.rotation.set(p.ry, p.ry * 2, 0); dummy.scale.set(p.s * 1.3, p.s * 0.8, p.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// Lava falls: tall sheets of glowing lava pouring down the crater walls, streaming as they fall.
function lavaFalls(pal, n, x0, x1) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthWrite: false, fog: false,
    uniforms: { t: { value: 0 }, hot: { value: pal[1].clone() }, white: { value: pal[2].clone() }, dark: { value: pal[0].clone() } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t; uniform vec3 hot, white, dark; varying vec2 u;
      void main(){ float s = .5 + .5 * sin(u.x * 40. + sin(u.x * 13.) * 3.) * sin(u.y * 6. + t * 4. + u.x * 9.);
        float edge = smoothstep(0., .15, u.x) * smoothstep(1., .85, u.x);
        vec3 c = mix(hot * .7, white, s * s * .6) * (.6 + .4 * s);
        gl_FragColor = vec4(mix(dark, c, edge), 1.); }`,
  });
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), mat, n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(x0, x1), z: LO + (i + rnd(0, 1)) * (L / n), w: rnd(5, 12), h: rnd(60, 110) }));
  return { mesh: m, update(dt, c, off) {
    mat.uniforms.t.value = c.t;
    items.forEach((p, i) => { const z = wrap(p.z + off), [bx] = c.bend(z); dummy.position.set(bx + p.x, FLOOR - 2, z); dummy.rotation.set(0, p.x > 0 ? -Math.PI / 2 : Math.PI / 2, 0); dummy.scale.set(p.w, p.h, 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// Floating obsidian polyhedra: big cut solids of black glass hanging in the heat, turning slowly, with lava
// glowing along every edge and seeping through their faces in a slow pulse. They are the clearest place the
// world's geometry and its lava meet, so they float near the path, not out in the haze.
function solids(pal, n, near, far, y0, y1, s = [5, 10]) {
  const mat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), t: { value: 0 }, black: { value: tint(pal[0], pal[3], 0.02) }, hot: { value: pal[1].clone() }, white: { value: tint(pal[1], pal[2], 0.6) } },
    vertexShader: `attribute vec3 bary; varying vec3 vb, vn; varying float ph;
      #include <fog_pars_vertex>
      void main(){ vb = bary; vn = normalize(mat3(modelMatrix * instanceMatrix) * normal); ph = instanceMatrix[3].x * .07 + instanceMatrix[3].z * .03;
        vec4 mvPosition = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float t; uniform vec3 black, hot, white; varying vec3 vb, vn; varying float ph;
      #include <fog_pars_fragment>
      void main(){ float e = min(min(vb.x, vb.y), vb.z), w = fwidth(e);
        float seam = 1. - smoothstep(w, w * 2.5 + .02, e), halo = 1. - smoothstep(0., .22, e);
        float beat = .6 + .4 * sin(t * 1.8 + ph);
        // Each flat face catches the glow from below by how much it turns downwards, so the facets read.
        float face = .35 + .65 * max(0., -vn.y) + .25 * max(0., vn.y);
        vec3 col = black * face + hot * halo * .35 * beat + mix(hot, white, .5 * beat) * seam;
        gl_FragColor = vec4(col, 1.);
        #include <fog_fragment>
      }`,
  });
  const geos = [new THREE.IcosahedronGeometry(1, 0), new THREE.OctahedronGeometry(1, 0), new THREE.DodecahedronGeometry(1, 0)].map(withBary);
  const meshes = geos.map(g => { const m = new THREE.InstancedMesh(g, mat, Math.ceil(n / 3)); m.frustumCulled = false; return m; });
  const items = Array.from({ length: n }, (_, i) => ({ k: i % 3, j: Math.floor(i / 3), x: side(i) * rnd(near, far), y: rnd(y0, y1), z: LO + (i + rnd(0, 1)) * (L / n), s: rnd(...s), ax: rnd(0, 6.3), sp: rnd(0.1, 0.3) * side(i), ph: rnd(0, 6.3) }));
  const group = new THREE.Group(); meshes.forEach(m => group.add(m));
  return { mesh: group, update(dt, c, off) {
    mat.uniforms.t.value = c.t;
    items.forEach(p => { const z = wrap(p.z + off), [bx] = c.bend(z); dummy.position.set(bx + p.x, p.y + Math.sin(c.t * 0.5 + p.ph) * 1.2, z); dummy.rotation.set(p.ax + c.t * p.sp * 0.6, p.ax * 2 + c.t * p.sp, 0); dummy.scale.setScalar(p.s); dummy.updateMatrix(); meshes[p.k].setMatrixAt(p.j, dummy.matrix); });
    meshes.forEach(m => { m.instanceMatrix.needsUpdate = true; });
  } };
}

// The crater walls: a ring of huge dark cliffs far off on both sides, lit red at their feet.
function walls(pal, n, near, far) {
  const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.6, 1, 1, 6, 1).translate(0, 0.5, 0), rockMat(pal, 0.3, 0.03), n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(near, far), z: LO + (i >> 1) * (L / (n / 2)), w: rnd(30, 50), h: rnd(90, 160), ry: rnd(0, 6.3) }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => { const z = wrap(p.z + off * 0.6), [bx] = c.bend(z); dummy.position.set(bx + p.x, FLOOR - 4, z); dummy.rotation.set(0, p.ry, 0); dummy.scale.set(p.w, p.h, p.w); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// The world's generated volcanic props (or these code shapes until they load): obsidian shards, basalt
// columns, glowing lava flowers, magma eggs, ash-covered pines and steaming vents.
const FALLBACK = {
  obsidian: () => new THREE.OctahedronGeometry(0.5, 0).scale(0.6, 1, 0.6).translate(0, 0.5, 0),
  basalt: () => new THREE.CylinderGeometry(0.4, 0.45, 1, 6).translate(0, 0.5, 0),
  lavaflower: () => new THREE.ConeGeometry(0.4, 0.5, 6, 1, true).rotateX(Math.PI).translate(0, 0.5, 0),
  magmaegg: () => new THREE.SphereGeometry(0.45, 10, 8).scale(0.85, 1.1, 0.85).translate(0, 0.5, 0),
  ashpine: () => new THREE.ConeGeometry(0.35, 1, 6).translate(0, 0.5, 0),
  vent: () => new THREE.CylinderGeometry(0.25, 0.5, 0.6, 8, 1, true).translate(0, 0.3, 0),
};
// Ember's props are black glass and rock, lit only by the lava, so their rim and tint take the lava's colour.
const LAVA = pal => tint(pal[1], pal[2], 0.3);
const rock = (world, key, n, color, place) => scenery(world, key, n, color, place, FALLBACK, FLOOR);
// Embers rising from the lava and grey ash drifting, glowing and blinking with the beat.
const embers = pal => specks(pal, 400, 90, -14, 50, tint(pal[1], pal[2], 0.4), 0.35);
// The lava blooms and the rock stays black: a low glare threshold would make the whole view glow.
const HEAT = { glare: 0.6, dim: [0.9, 1.1] };

export const VOLCANO_REALMS = {
  // The lava river: a black rock gorge with two rivers of lava flowing beside the path, ragged rows of
  // obsidian spires lit from below, boulders of cooled lava and embers in the air.
  // Its own props (basalt, lava flowers, ash pines) stand big and close to the path, and the code-built spires
  // step back, because Hayden wanted the painted props to carry the look.
  lavariver(pal, world) {
    return assemble([
      smokeSky(pal), lavaFloor(pal, 13), embers(pal),
      spires(pal, 18, 30, 46), boulders(pal, 12, 17, 24),
      rock(world, 'basalt', 12, LAVA(pal), i => ({ x: side(i) * rnd(13, 20), s: rnd(10, 16), ry: rnd(0, 6.3) })),
      rock(world, 'lavaflower', 16, LAVA(pal), i => ({ x: side(i) * rnd(7, 12), s: rnd(4, 6), ry: rnd(0, 6.3) })),
      rock(world, 'ashpine', 10, LAVA(pal), i => ({ x: side(i) * rnd(26, 50), s: rnd(22, 34), ry: rnd(0, 6.3) })),
      solids(pal, 12, 12, 30, -4, 14),
    ], { fog: 0.005, bend: 0.4, ...HEAT });
  },

  // The caldera: open lava lake broken by plates of crust, huge crater walls far off on both sides with lava
  // falls pouring down them, and a few lone spires.
  caldera(pal, world) {
    return assemble([
      smokeSky(pal), lavaFloor(pal, 0, 0.7), embers(pal),
      rock(world, 'magmaegg', 10, LAVA(pal), i => ({ x: side(i) * rnd(12, 30), s: rnd(8, 14), ry: rnd(0, 6.3) })),
      rock(world, 'vent', 8, LAVA(pal), i => ({ x: side(i) * rnd(16, 36), s: rnd(14, 22), ry: rnd(0, 6.3) })),
      walls(pal, 16, 90, 140), lavaFalls(pal, 10, 70, 90), spires(pal, 12, 45, 90, [20, 50]),
      solids(pal, 15, 14, 50, -6, 22, [6, 14]),
    ], { fog: 0.003, bend: 0.3, ...HEAT });
  },

  // The magma heart, the guardian's lair: a chamber deep in the mountain with lava all round, a tight ring
  // of giant spires like the pipes of an organ, and lava falls between them.
  heart(pal, world) {
    return assemble([
      smokeSky(pal), lavaFloor(pal, 0, 0.85), embers(pal),
      rock(world, 'obsidian', 12, LAVA(pal), i => ({ x: side(i) * rnd(16, 26), s: rnd(14, 22), ry: rnd(0, 6.3) })),
      spires(pal, 24, 34, 46, [70, 120]), lavaFalls(pal, 8, 44, 52),
      solids(pal, 12, 18, 32, 4, 34, [6, 12]),
    ], { fog: 0.004, bend: 0.15, ...HEAT });
  },
};
