// Frost's ice cathedral: three realms (the nave, the frozen lake and the bell tower lair) made of ice
// columns, pointed arches hung with icicles, frozen floors with cracks, and a night sky full of aurora.
// The light is the aurora and the moon on ice, never glowing lines, because Hayden asked for each world
// to drop the shared technology look.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LO, L, LITE, rnd, tint, dummy, wrap, specks, scenery, side, assemble } from './scenery.js';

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

// Smooth 3D noise, shared by the floor and the ice.
const NOISE = `float hash(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

// Frozen floor: pale ice with a web of cracks, catching a little of the aurora's colour. Opaque, and it
// fades into the distance colour (a see-through floor leaves holes in the render target's alpha). The distance is
// measured per pixel: the floor is one huge quad, so measured at its corners it was all "far" and the ice never
// showed, which left the columns hanging in the dark. It writes depth so that whatever is sunk in it stays hidden.
function iceFloor(pal, y = FLOOR, bright = 1) {
  const mat = new THREE.ShaderMaterial({
    fog: false, defines: LITE ? { LITE: 1 } : {},
    uniforms: { off: { value: 0 }, t: { value: 0 }, ice: { value: tint(pal[0], pal[1], 0.3).multiplyScalar(bright) }, crack: { value: tint(pal[1], pal[3], 0.6) }, glow: { value: tint(pal[1], pal[2], 0.5) }, far: { value: tint(pal[0], pal[1], 0.08) } },
    vertexShader: 'varying vec2 p; varying vec2 w; void main(){ p = position.xz; vec4 wp = modelMatrix * vec4(position,1.); w = wp.xz - cameraPosition.xz; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `uniform float off, t; uniform vec3 ice, crack, glow, far; varying vec2 p; varying vec2 w;
      ${NOISE}
      void main(){ float d = length(w); vec2 q = (p - vec2(0., off)) * .07;
        // Cracks: long jagged ones and a finer web, each only in patches, so they never line up into a grid
        // (the first version's regular waves crossed into neat tiles, which looked like the old tech floor).
        vec2 j = q + .22 * vec2(noise(vec3(q * 5., 1.)), noise(vec3(q * 5., 8.)));
        float near = 1. - smoothstep(20., 130., d);
        float c1 = 1. - smoothstep(0., .008 + .00025 * d, abs(noise(vec3(j * 1.1, 3.)) - .5));
        float c2 = 0.;
        #ifndef LITE
          c2 = (1. - smoothstep(0., .03, abs(noise(vec3(j * 3.1, 5.)) - .5))) * smoothstep(.45, .7, noise(vec3(q * .9, 7.))) * near;
        #endif
        // Drifts of snow lie in soft patches, and the ice between them is dark and deep.
        float snow = smoothstep(.5, .8, noise(vec3(q * .8, 2.)) * .7 + noise(vec3(q * 3., 4.)) * .3);
        float sheen = .5 + .5 * sin(q.x * .7 + t * .1) * sin(q.y * .5);
        vec3 col = ice * (.5 + .25 * sheen + .55 * snow) + crack * (c1 * .3 + c2 * .14) * (1. - snow) + glow * .1 * sheen;
        gl_FragColor = vec4(mix(far, col, 1. - smoothstep(60., 230., d)), 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 600, 1, 1).rotateX(-Math.PI / 2), mat);
  m.position.set(0, y, -80); m.frustumCulled = false;
  return { mesh: m, update(c, off) { mat.uniforms.t.value = c.t; mat.uniforms.off.value = off; } };
}

// Ice you can see into. The realms have no lights, so the shader works out what real ice would show: a deep blue
// body that pales towards its edges, cracks and trapped air at two depths inside (sampled along the bent line of
// sight, so they slide against the surface as you ride past), the aurora mirrored in the facets, and snow on
// anything that faces up and round the foot. It stays darker than the targets, so they still stand out in front.
// pow() is avoided and every normalise is guarded: one NaN pixel blacks out the whole screen through the bloom.
function iceMat(pal, foot = 1) {
  // Halfway to the world's ice blue multiplied by itself: plain, the body of the ice looks grey, and all the way
  // it looks like blue plastic.
  const blue = tint(pal[1], pal[1].clone().multiply(pal[1]), 0.5);
  return new THREE.ShaderMaterial({
    fog: true, defines: LITE ? { LITE: 1 } : {},
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), t: { value: 0 }, foot: { value: foot },
      deep: { value: tint(pal[0], blue, 0.12) }, body: { value: tint(pal[0], blue, 0.5) }, pale: { value: tint(pal[1], pal[3], 0.45) }, a: { value: pal[1].clone() }, b: { value: pal[2].clone() } },
    vertexShader: `attribute float seed; varying vec3 vP, vN, vV; varying float vS, vO; uniform float foot;
      #include <fog_pars_vertex>
      void main(){
        // The creases between a column's bundled shafts are in shadow, which is what makes them read as round.
        vO = mix(1., .3 + .7 * smoothstep(.36, .54, length(position.xz)), foot); mat3 m = mat3(instanceMatrix); vec3 lp = m * position; vP = lp; vS = seed;
        // Dividing by the squared scale keeps normals true on the arches, which are stretched upwards.
        vec3 s2 = max(vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])), vec3(1e-6));
        vN = m * (normal / s2);
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.); vV = cameraPosition - wp.xyz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float t, foot; uniform vec3 deep, body, pale, a, b; varying vec3 vP, vN, vV; varying float vS, vO;
      #include <fog_pars_fragment>
      ${NOISE}
      // A crack is the thin sheet where smooth noise crosses its middle value.
      float crack(vec3 q, float w){ return 1. - smoothstep(0., w, abs(noise(q) - .5)); }
      void main(){
        float ln = length(vN), lv = length(vV);
        vec3 n = ln > 1e-6 ? vN / ln : vec3(0., 1., 0.), v = lv > 1e-6 ? vV / lv : vec3(0., 0., 1.);
        float f = clamp(dot(n, v), 0., 1.), e = 1. - f; vec3 o = vP + vec3(vS * 31., vS * 57., vS * 13.);
        vec3 into = -normalize(v + n * .9 + vec3(0., 1e-3, 0.));
        float cloud = noise(o * vec3(.5, .16, .5));
        // Each facet takes the moonlight (high on one side) differently, so the cut edges show.
        float moon = clamp(dot(n, vec3(.55, .35, .76)) * .5 + .5, 0., 1.);
        vec3 c = mix(deep, body, clamp(.75 * moon * moon + .35 * cloud * cloud + .3 * e, 0., 1.));
        // Fine cracks just under the surface, and broader, dimmer ones further in.
        vec3 q = o + into * .5; q += .5 * vec3(noise(q * 2.3), noise(q * 2.3 + 7.), noise(q * 2.3 + 15.));
        float near = crack(q * vec3(.6, .22, .6), .016) * smoothstep(.45, .7, noise(o * .35 + 4.));
        c += pale * near * .4;
        #ifndef LITE
          vec3 far = o + into * 1.8;
          c += body * crack(far * vec3(.4, .13, .4) + 9., .05) * .3;
          float air = noise(far * vec3(3.2, 1.6, 3.2)); c += pale * smoothstep(.83, .95, air) * .35;
        #endif
        // The aurora in the facets: the same slow curtains as the sky, softened, strongest at a glancing angle.
        vec3 r = reflect(-v, n); float x = atan(r.x, -r.z + 1e-3);
        float fold = sin(x * 3. + sin(x * 5. + t * .15) * .8 + t * .05);
        vec3 au = mix(a, b, clamp(.5 + r.y + .3 * sin(x * 2.), 0., 1.));
        c += au * smoothstep(-.1, 1., fold) * smoothstep(-.35, .35, r.y) * (.1 + .5 * e * e);
        c += pale * e * e * e * .28; c *= vO;
        // Snow on the ledges and drifted up the foot, with a ragged edge.
        float rag = noise(o * 1.7) * .6 + noise(o * 5.) * .4;
        float snow = smoothstep(.45, .8, n.y + (rag - .5) * .5);
        snow = max(snow, foot * (1. - smoothstep(.5, 5.5, vP.y + (rag - .5) * 6.)) * .75);
        c = mix(c, pale * (.42 + .22 * clamp(n.y, 0., 1.) + .12 * rag), snow);
        gl_FragColor = vec4(max(c, 0.), 1.);
        #include <fog_fragment>
      }`,
  });
}

// An instanced mesh of ice. Each copy gets a seed, so no two show the same cracks.
function iceMesh(geo, pal, n, foot) {
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, () => Math.random()), 1));
  const m = new THREE.InstancedMesh(geo, iceMat(pal, foot), n); m.frustumCulled = false; return m;
}

// A cut-ice shaft: a six-sided prism run up through a list of [height, radius] steps. Every corner is cut off by
// a narrow facet, because those thin faces are what catch the light and make an edge look like ice.
function cut(steps, cx = 0, cz = 0, turn = 0, lean = 0) {
  const pos = [], N = 12, at = ([y, r], k) => {
    const i = k % N, ang = turn + Math.floor(i / 2) * Math.PI / 3 + (i % 2 ? 0.13 : -0.13);
    return [cx + Math.cos(ang) * r + Math.cos(turn) * lean * y, y, cz + Math.sin(ang) * r + Math.sin(turn) * lean * y];
  };
  for (let s = 0; s + 1 < steps.length; s++) for (let k = 0; k < N; k++) {
    const p = at(steps[s], k), q = at(steps[s], k + 1), u = at(steps[s + 1], k), w = at(steps[s + 1], k + 1);
    pos.push(...p, ...u, ...q, ...q, ...u, ...w);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

// One cathedral column, `h` tall for a radius of about half a unit: a stepped base with ice shards grown round it,
// a core with six slender shafts bundled against it and tied by rings, a flared capital, and a crown of spires.
function columnGeo(h) {
  const top = h * 0.8, parts = [], around = (n, f) => { for (let i = 0; i < n; i++) f(i, i / n * Math.PI * 2); };
  parts.push(cut([[0, 0.98], [0.3, 0.94], [0.38, 0.8], [0.75, 0.76], [0.9, 0.62], [1.15, 0.6], [1.25, 0.4]]));
  parts.push(cut([[1.1, 0.4], [top, 0.34]], 0, 0, Math.PI / 6));
  around(6, (i, a) => parts.push(cut([[1.1, 0.15], [top, 0.13]], Math.cos(a) * 0.41, Math.sin(a) * 0.41, a)));
  for (let y = 4.2; y < top - 1.5; y += 3.6) parts.push(cut([[y, 0.45], [y + 0.07, 0.62], [y + 0.2, 0.62], [y + 0.3, 0.45]]));
  parts.push(cut([[top - 0.7, 0.5], [top - 0.1, 0.66], [top + 0.25, 0.92], [top + 0.5, 0.95], [top + 0.6, 0.8], [top + 0.62, 0]]));
  parts.push(cut([[top + 0.5, 0.36], [top + 1.6, 0.4], [h, 0]], 0, 0, Math.PI / 6));
  around(6, (i, a) => parts.push(cut([[top + 0.5, 0.15], [top + 1.1, 0.17], [top + 1.9 + (i % 2) * 0.5, 0]], Math.cos(a) * 0.62, Math.sin(a) * 0.62, a)));
  around(9, (i, a) => { const s = rnd(0.7, 1.9), r = rnd(0.1, 0.2); parts.push(cut([[0, r], [s * 0.7, r * 0.9], [s, 0]], Math.cos(a) * 0.9, Math.sin(a) * 0.9, a + rnd(-0.3, 0.3), rnd(0.1, 0.4))); });
  return mergeGeometries(parts);
}

// The two rows of columns either side of the path.
function columns(pal, n, near, far, h = 70) {
  const R = 4.6, m = iceMesh(columnGeo(h / R), pal, n, 1);
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(near, far), z: LO + (i >> 1) * (L / (n / 2)), r: R * rnd(0.85, 1.15), ry: rnd(0, 6.3) }));
  return { mesh: m, update(dt, c, off) {
    m.material.uniforms.t.value = c.t;
    items.forEach((p, i) => { const z = wrap(p.z + off), [bx] = c.bend(z); dummy.position.set(bx + p.x, FLOOR - 0.1, z); dummy.rotation.set(0, p.ry, 0); dummy.scale.setScalar(p.r); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// Pointed arches over the path (a stretched half ring), each hung with icicles along its curve. The
// icicles are one instanced mesh placed from the same arch positions, so they ride with them. The rib is a
// heavy bar with a slimmer one either side, cut flat like the columns' shafts.
function arches(pal, n, s = 32, per = 9) {
  const bar = (r, tube, z) => { const g = new THREE.TorusGeometry(r, tube, 6, 40, Math.PI).toNonIndexed(); g.deleteAttribute('uv'); g.computeVertexNormals(); return g.translate(0, 0, z); };
  const arch = iceMesh(mergeGeometries([bar(1, 0.045, 0), bar(1.02, 0.022, 0.05), bar(1.02, 0.022, -0.05)]), pal, n, 0);
  const cone = new THREE.ConeGeometry(0.5, 1, 7, 3).rotateX(Math.PI).translate(0, -0.5, 0).toNonIndexed(); cone.computeVertexNormals();
  const ice = iceMesh(cone, pal, n * per, 0);
  const items = Array.from({ length: n }, (_, i) => ({ z: LO + i * (L / n), drops: Array.from({ length: per }, (_, k) => ({ a: 0.25 + (k + rnd(0, 0.8)) / per * (Math.PI - 0.5), len: rnd(3, 9), w: rnd(0.4, 0.8) })) }));
  const group = new THREE.Group(); group.add(arch, ice);
  return { mesh: group, update(dt, c, off) {
    arch.material.uniforms.t.value = ice.material.uniforms.t.value = c.t;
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


// Hayden, Dec 29: "explore a possible castle-inspired direction. Alternatively, incorporate crystalline
// elements, diamonds, and icicles. The direction is not finalized." So both are sketched in, lightly: ice
// castles stand on the far horizon (a keep and towers with pointed spires), while near the path the ice grows
// into crystal clusters and cut diamonds, big diamonds turn slowly in the air, and beams of ice hung with
// icicles cross the frozen lake. All of it is cut ice in the same material as the columns, so it belongs.
const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.deleteAttribute('uv'); return g.translate(x, y, z); };
// A cut diamond one unit tall: a pointed pavilion below the girdle, a crown and a flat table on top.
const diamondGeo = () => cut([[0, 0], [0.55, 0.5], [0.62, 0.52], [0.82, 0.32], [0.84, 0]]);
// A cluster of long six-sided crystals leaning out from one root, with two diamonds lying among them.
function clusterGeo() {
  const parts = [];
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, h = rnd(0.6, 1.2), r = rnd(0.07, 0.13); parts.push(cut([[0, r], [h * 0.82, r], [h, 0]], Math.cos(a) * 0.08, Math.sin(a) * 0.08, a, i ? rnd(0.25, 0.6) : 0)); }
  parts.push(diamondGeo().scale(0.35, 0.35, 0.35).rotateZ(2.2).translate(0.35, 0.12, 0.1), diamondGeo().scale(0.25, 0.25, 0.25).rotateX(-2).translate(-0.3, 0.1, -0.2));
  return mergeGeometries(parts);
}
// An ice castle, about a unit across: a tall keep, four corner towers with pointed spires, curtain walls with
// battlements between them, and a diamond on the keep's spire.
function castleGeo() {
  const parts = [], spire = (x, z, r, h, top) => { parts.push(cut([[0, r], [h, r * 0.95], [h + 0.02, r * 1.2], [h + 0.06, r * 1.2], [h + 0.06, r], [h + r * 3.4, 0]], x, z)); if (top) parts.push(diamondGeo().scale(r * 0.8, r * 1.2, r * 0.8).translate(x, h + r * 3.3, z)); };
  spire(0, 0, 0.13, 0.75, true);
  for (const [x, z] of [[-0.42, -0.2], [0.42, -0.2], [-0.42, 0.2], [0.42, 0.2]]) spire(x, z, 0.07, 0.45);
  for (const [x, z, w, d] of [[0, -0.2, 0.84, 0.05], [0, 0.2, 0.84, 0.05], [-0.42, 0, 0.05, 0.4], [0.42, 0, 0.05, 0.4]]) {
    parts.push(box(w, 0.3, d, x, 0.15, z));
    const n = Math.round(Math.max(w, d) / 0.07);
    for (let k = 0; k < n; k++) { const u = (k + 0.5) / n - 0.5; if (k % 2) parts.push(box(w > d ? 0.035 : d * 1.2, 0.05, w > d ? d * 1.2 : 0.035, x + (w > d ? u * w : 0), 0.32, z + (w > d ? 0 : u * d))); }
  }
  spire(-0.2, 0.05, 0.05, 0.6); spire(0.22, -0.05, 0.05, 0.55);
  return mergeGeometries(parts);
}
// A straight beam of ice hung with a fringe of icicles, one unit wide, to lay across the way.
function fringeGeo() {
  const parts = [box(1, 0.03, 0.035, 0, 0, 0)];
  for (let k = 0; k < 34; k++) { const x = (k + rnd(0.2, 0.8)) / 34 - 0.5, len = rnd(0.03, 0.14) * (1 + Math.sin(k * 0.6) * 0.4); parts.push(cut([[0, 0.006], [-len, 0]], x, 0)); }
  return mergeGeometries(parts);
}
// Cut-ice pieces spread along the ride in the columns' material. place(i) as in scenery.js, plus spin and bob.
function iceScatter(geo, pal, n, place) {
  const m = iceMesh(geo, pal, n, 0), z0 = rnd(0, L / n);
  const items = Array.from({ length: n }, (_, i) => ({ z: LO + z0 + i * (L / n) + rnd(-5, 5), ph: rnd(0, 6.3), spin: 0, bob: 0, rx: 0, rz: 0, par: 1, ...place(i) }));
  return { mesh: m, update(dt, c, off) {
    m.material.uniforms.t.value = c.t;
    items.forEach((p, i) => {
      const z = wrap(p.z + off * p.par), [bx] = c.bend(z);
      dummy.position.set(bx + p.x, p.y + Math.sin(c.t * 0.7 + p.ph) * p.bob, z); dummy.rotation.set(p.rx, p.ry + c.t * p.spin, p.rz);
      dummy.scale.set(p.s * (p.w || 1), p.s, p.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  } };
}
let FG = null;
const frostGeo = () => (FG ??= { diamond: diamondGeo(), cluster: clusterGeo(), castle: castleGeo(), fringe: fringeGeo() });
export { frostGeo as _frostGeo }; // for tools/debug/decor.html
const castles = (pal, n, near, far) => iceScatter(frostGeo().castle.clone(), pal, n, i => ({ x: side(i) * rnd(near, far), y: FLOOR - 2, s: rnd(70, 110), ry: rnd(-0.4, 0.4), par: 0.35 }));
const clusters = (pal, n, near, far, k = 1) => iceScatter(frostGeo().cluster.clone(), pal, n, i => ({ x: side(i) * rnd(near, far), y: FLOOR, s: rnd(5, 10) * k, ry: rnd(0, 6.3) }));
const floaters = (pal, n, spread, y0, y1) => iceScatter(frostGeo().diamond.clone().translate(0, -0.42, 0), pal, n, i => ({ x: side(i) * rnd(6, spread), y: rnd(y0, y1), s: rnd(3, 6), ry: rnd(0, 6.3), rz: Math.PI, spin: rnd(0.2, 0.5) * side(i), bob: rnd(0.6, 1.4) }));
const fringes = (pal, n, w, y) => iceScatter(frostGeo().fringe.clone(), pal, n, () => ({ x: 0, y, s: 40, w: w / 40, ry: rnd(-0.2, 0.2) }));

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
// A far ice spire's model stands on a raft of snow, so it is sunk until the raft's edge is under the floor.
const sunk = (a, b) => { const s = rnd(a, b); return { s, y: FLOOR - s * 0.07 }; };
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
      piece(world, 'icespire', 12, tint(pal[1], pal[3], 0.4), i => ({ x: side(i) * rnd(45, 90), ...sunk(40, 70), ry: rnd(0, 6.3) })),
      clusters(pal, 14, 11, 22), floaters(pal, 8, 22, 6, 26), castles(pal, 4, 120, 170),
    ], { fog: 0.01, bend: 0.4, ...ICE });
  },

  // The frozen lake: an open sheet of cracked ice under the whole aurora, ringed by far ice spires,
  // with geodes frozen into the surface and giant snowflakes turning slowly in the air.
  lake(pal, world) {
    return assemble([
      auroraSky(pal), iceFloor(pal, FLOOR, 1.2), specks(pal, 600, 100, -14, 60, snowCol(pal), 0.3),
      piece(world, 'icespire', 18, tint(pal[1], pal[3], 0.4), i => ({ x: side(i) * rnd(40, 120), ...sunk(30, 80), ry: rnd(0, 6.3) })),
      piece(world, 'geode', 14, tint(pal[2], pal[3], 0.3), i => ({ x: side(i) * rnd(14, 50), s: rnd(3, 7), ry: rnd(0, 6.3) })),
      piece(world, 'snowflake', 10, tint(pal[3], pal[1], 0.2), i => ({ x: side(i) * rnd(25, 60), y: rnd(0, 30), s: rnd(6, 12), ry: rnd(0, 6.3), sway: 0.2 })),
      castles(pal, 6, 110, 180), clusters(pal, 16, 12, 45, 1.3), floaters(pal, 10, 30, 4, 30), fringes(pal, 4, 70, 30),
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
      clusters(pal, 10, 12, 26), floaters(pal, 6, 24, 10, 34), castles(pal, 4, 130, 180),
    ], { fog: 0.008, bend: 0.2, ...ICE });
  },
};
