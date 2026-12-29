// Neon's rainy night market: three realms (the market lanes, the lantern canal and the lantern plaza lair)
// made of food stalls under striped awnings, strings of paper lanterns, steam, umbrellas and wet stones
// that mirror the lantern light. The glow comes from lanterns and puddles, never from glowing lines or
// screens, because Hayden asked for each world to drop the shared technology look.
import * as THREE from 'three';
import { LO, L, rnd, tint, dummy, wrap, moonlit, scenery, side, assemble, LITE } from './scenery.js';
import { painted, at, strew, swag } from './decor.js';

const FLOOR = -16;
const WARM = new THREE.Color('#ffb46b');

// The sky: low rain clouds, lit warm from underneath by the market's lanterns near the horizon and
// almost black overhead. Its horizon matches the background so the fog meets it without a seam.
function rainSky(pal) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { t: { value: 0 }, top: { value: pal[0].clone().multiplyScalar(0.6) }, mid: { value: tint(pal[0], pal[2], 0.025) }, glow: { value: tint(pal[1], WARM, 0.6).multiplyScalar(0.12) } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t; uniform vec3 top, mid, glow; varying vec3 d;
      void main(){
        vec3 c = mix(mid, top, smoothstep(0., .6, d.y));
        // Cloud undersides: slow lumps that catch the lantern glow, strongest just above the horizon.
        // The offset keeps atan away from (0, 0) straight overhead, which is NaN and blacks out the screen through bloom.
        float x = atan(d.x, -d.z + 1e-3);
        float lump = .5 + .5 * sin(x * 7. + sin(d.y * 9. + t * .05) * 2.) * sin(d.y * 14. - t * .03 + x * 2.);
        c += glow * lump * exp(-max(d.y, 0.) * 5.) * smoothstep(-.1, .05, d.y);
        gl_FragColor = vec4(c, 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), mat); m.renderOrder = -1;
  return { mesh: m, update(c) { mat.uniforms.t.value = c.t; } };
}

// The wet ground: dark stones (or dark water in the canal) that mirror the lanterns as long, wobbling
// streaks of colour, with rain rings opening and fading all over it. Opaque, and it fades into the distance
// colour (a see-through floor leaves holes in the render target's alpha).
function wetFloor(pal, water = false, y = FLOOR) {
  const mat = new THREE.ShaderMaterial({
    depthWrite: false, fog: false,
    uniforms: { off: { value: 0 }, t: { value: 0 }, w: { value: water ? 1 : 0 }, base: { value: tint(pal[0], water ? pal[2] : pal[3], water ? 0.05 : 0.03) }, a: { value: pal[1].clone() }, b: { value: WARM.clone() }, ring: { value: tint(pal[3], pal[2], 0.3) }, far: { value: pal[0].clone() } },
    // The distance is worked out per pixel: the floor is one big square, and a distance from its four far
    // corners, blended across it, would say every point is far away and fade the whole floor out.
    vertexShader: 'varying vec2 p, wq; void main(){ p = position.xz; vec4 wp = modelMatrix * vec4(position,1.); wq = wp.xz; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `uniform float off, t, w; uniform vec3 base, a, b, ring, far; varying vec2 p, wq;
      float hash(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){ vec2 q = p - vec2(0., off); float d = length(wq - cameraPosition.xz);
        // Cobbles: a soft grid of rounded stones with dark gaps, left out on the water.
        vec2 sq = q * vec2(.3, .22); sq.x += .5 * mod(floor(sq.y), 2.) + .15 * sin(floor(sq.y) * 3.1); vec2 g = fract(sq) - .5;
        float stone = smoothstep(.62, .3, length(g * vec2(1., 1.2))) * (1. - w) * (.7 + .3 * hash(floor(sq)));
        // Reflections: streaks running along the ride where the stalls and their lanterns stand, wobbling
        // more on the water. They come in two colours, the market's pink and warm lantern light.
        float wob = sin(q.y * (.15 + w * .2) + t * (1. + w)) * (1.5 + w * 2.);
        float lane = abs(abs(p.x + wob) - 11.);
        float refl = exp(-lane * lane * .02) * (.5 + .5 * sin(q.y * .09 + t * .3));
        vec3 rc = mix(a, b, .5 + .5 * sin(q.y * .05));
        // Rain rings: one per cell, opening and fading on its own clock.
        vec2 cell = floor(q * .5), f = fract(q * .5) - .5; float h = hash(cell), ph = fract(t * .8 + h);
        float rr = abs(length(f) - ph * .45); float rings = smoothstep(.03, 0., rr) * (1. - ph) * step(.7, h);
        vec3 col = base * (.8 + .5 * stone) + rc * refl * (.35 + w * .25) * (.6 + .4 * stone + w) + ring * rings * .3;
        gl_FragColor = vec4(mix(far, col, 1. - smoothstep(60., 220., d)), 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 600, 1, 1).rotateX(-Math.PI / 2), mat);
  m.position.set(0, y, -80); m.frustumCulled = false;
  return { mesh: m, update(c, off) { mat.uniforms.t.value = c.t; mat.uniforms.off.value = off; } };
}

const flat = () => new THREE.MeshBasicMaterial({ vertexColors: true });

// Food stalls in a row down each side: a counter, two posts and a striped awning sloping towards the path.
// Every stall's awning takes one of the market's colours (instance colours tint the lit geometry).
function stalls(pal, n, near = 15, far = 19) {
  const body = new THREE.InstancedMesh(moonlit(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), tint(pal[0], WARM, 0.02), tint(pal[0], WARM, 0.12)), flat(), n);
  // The awning is a thin slab with stripes painted in as vertex colours (light, then shade, in turn).
  const aw = new THREE.BoxGeometry(1, 0.05, 1, 1, 1, 8).toNonIndexed(), col = new Float32Array(aw.attributes.position.count * 3);
  for (let i = 0; i < col.length / 3; i++) { const z = aw.attributes.position.getZ(i), k = Math.floor((z + 0.5) * 8 + 1e-3) % 2 ? 0.45 : 1; col.set([k, k, k], i * 3); }
  aw.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const awn = new THREE.InstancedMesh(aw, flat(), n);
  // A warm glow under each awning, where the cooking is: a small bright box that the bloom picks up.
  const lamp = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: WARM.clone().multiplyScalar(1.3) }), n);
  const cols = [pal[1], WARM, pal[2], tint(pal[1], pal[3], 0.4)];
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(near, far), z: LO + (i >> 1) * (L / (n / 2)) + rnd(-3, 3), w: rnd(6, 9) }));
  items.forEach((p, i) => awn.setColorAt(i, cols[i % cols.length]));
  [body, awn, lamp].forEach(m => (m.frustumCulled = false));
  const group = new THREE.Group(); group.add(body, awn, lamp);
  return { mesh: group, update(dt, c, off) {
    items.forEach((p, i) => {
      const z = wrap(p.z + off), [bx] = c.bend(z), x = bx + p.x, s = Math.sign(p.x);
      dummy.rotation.set(0, 0, 0); dummy.position.set(x, FLOOR, z); dummy.scale.set(4, 3.2, p.w); dummy.updateMatrix(); body.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x - s * 1.2, FLOOR + 7.4, z); dummy.rotation.set(0, 0, s * 0.35); dummy.scale.set(8, 1, p.w + 1); dummy.updateMatrix(); awn.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x - s * 1.5, FLOOR + 4.2, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(0.6, 0.5, p.w * 0.7); dummy.updateMatrix(); lamp.setMatrixAt(i, dummy.matrix);
    });
    body.instanceMatrix.needsUpdate = awn.instanceMatrix.needsUpdate = lamp.instanceMatrix.needsUpdate = true;
  } };
}

// Strings of paper lanterns slung across the way, each sagging in a curve, with round lanterns hung along
// it that sway a little in the rain and glow brighter on the beat.
function lanternStrings(pal, n, span = 36, per = 9, high = 14) {
  const geo = new THREE.SphereGeometry(1, 14, 10).scale(1, 1.15, 1);
  const lan = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }), n * per); lan.frustumCulled = false;
  const cols = [WARM, pal[1], tint(WARM, pal[3], 0.4), tint(pal[1], WARM, 0.5)];
  for (let i = 0; i < n * per; i++) lan.setColorAt(i, cols[(i * 7 + (i / per | 0)) % cols.length]);
  const segs = 12, sp = new Float32Array(n * segs * 6), sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const cord = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: tint(pal[0], pal[3], 0.35), transparent: true, opacity: 0.6 })); cord.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ z: LO + (i + rnd(0, 0.6)) * (L / n), sag: rnd(3, 6), tilt: rnd(-0.3, 0.3), ph: rnd(0, 6.3) }));
  const at = (p, u, bx, z) => [bx + (u - 0.5) * span, FLOOR + high + 22 - Math.sin(u * Math.PI) * p.sag, z + (u - 0.5) * span * p.tilt];
  const group = new THREE.Group(); group.add(cord, lan);
  return { mesh: group, update(dt, c, off) {
    items.forEach((p, i) => {
      const z = wrap(p.z + off), [bx] = c.bend(z);
      for (let k = 0; k < segs; k++) sp.set([...at(p, k / segs, bx, z), ...at(p, (k + 1) / segs, bx, z)], (i * segs + k) * 6);
      for (let k = 0; k < per; k++) {
        const [x, y, zz] = at(p, (k + 0.5) / per, bx, z), sw = Math.sin(c.t * 1.3 + p.ph + k) * 0.12;
        dummy.position.set(x + sw * 3, y - 1.4, zz); dummy.rotation.set(0, 0, sw); dummy.scale.setScalar(1.05 + 0.08 * c.pulse); dummy.updateMatrix(); lan.setMatrixAt(i * per + k, dummy.matrix);
      }
    });
    lan.instanceMatrix.needsUpdate = true; sg.attributes.position.needsUpdate = true;
  } };
}

// A soft round puff for steam (and the glow of sky lanterns), drawn once on a small canvas.
let puffTex = null;
function puff() {
  if (puffTex || typeof document === 'undefined') return puffTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); puffTex = new THREE.CanvasTexture(cv); return puffTex;
}

// Steam rising from the stalls' cooking: soft puffs that drift up, spread and fade, then start again.
function steam(pal, n, xs = 15) {
  if (LITE) n = Math.ceil(n / 2);
  const pos = new Float32Array(n * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: tint(pal[3], WARM, 0.25), size: 7, map: puff(), transparent: true, opacity: 0.12, depthWrite: false });
  const m = new THREE.Points(geo, mat); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(xs - 2, xs + 3), z: rnd(LO, LO + L), age: rnd(0, 1), ph: rnd(0, 6.3) }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => {
      p.age += dt * 0.25; if (p.age > 1) p.age -= 1;
      const z = wrap(p.z + off), [bx] = c.bend(z);
      pos.set([bx + p.x + Math.sin(c.t * 0.7 + p.ph) * p.age * 2, FLOOR + 5 + p.age * 16, z], i * 3);
    });
    geo.attributes.position.needsUpdate = true;
  } };
}

// Sky lanterns in the plaza: warm paper lanterns let go into the rain, rising slowly and swaying.
function skyLanterns(pal, n) {
  const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.8, 0.6, 1.6, 10), new THREE.MeshBasicMaterial({ color: WARM.clone().multiplyScalar(1.2) }), n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: rnd(-90, 90), y: rnd(-10, 120), z: rnd(LO, LO + L), s: rnd(1, 2.4), ph: rnd(0, 6.3) }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => {
      p.y += dt * 2.2; if (p.y > 140) p.y = -10;
      const z = wrap(p.z + off * 0.5), [bx] = c.bend(z);
      dummy.position.set(bx + p.x + Math.sin(c.t * 0.4 + p.ph) * 3, p.y, z); dummy.rotation.set(0, 0, Math.sin(c.t * 0.8 + p.ph) * 0.15); dummy.scale.setScalar(p.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// Little arched stone bridges across the canal, each a thick half ring you pass under.
function bridges(pal, n, s = 30) {
  const m = new THREE.InstancedMesh(moonlit(new THREE.TorusGeometry(1, 0.09, 8, 28, Math.PI), tint(pal[0], pal[3], 0.02), tint(pal[0], WARM, 0.15)), flat(), n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ z: LO + i * (L / n) + rnd(0, 20) }));
  return { mesh: m, update(dt, c, off) {
    items.forEach((p, i) => { const z = wrap(p.z + off), [bx] = c.bend(z); dummy.position.set(bx, FLOOR - 4, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(s, s * 0.85, s * 0.6); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// Houses along the canal banks: tall dark blocks with a few warm windows lit inside.
function houses(pal, n, near = 30, far = 44) {
  const geo = new THREE.BoxGeometry(1, 1, 1, 7, 14, 1).translate(0, 0.5, 0).toNonIndexed(), col = new Float32Array(geo.attributes.position.count * 3);
  const dark = tint(pal[0], pal[3], 0.02), lit = WARM.clone().multiplyScalar(0.5), c = new THREE.Color();
  // Each face is split into a grid; some squares of it are lit windows, the rest wall.
  for (let i = 0; i < col.length / 18; i++) { c.copy(Math.random() < 0.1 ? lit : dark); for (let k = 0; k < 6; k++) col.set([c.r, c.g, c.b], (i * 6 + k) * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.InstancedMesh(geo, flat(), n); m.frustumCulled = false;
  const items = Array.from({ length: n }, (_, i) => ({ x: side(i) * rnd(near, far), z: LO + (i >> 1) * (L / (n / 2)), w: rnd(10, 16), h: rnd(22, 46) }));
  return { mesh: m, update(dt, cx, off) {
    items.forEach((p, i) => { const z = wrap(p.z + off), [bx] = cx.bend(z); dummy.position.set(bx + p.x, FLOOR - 1, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(p.w, p.h, p.w * 1.1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// The market's smaller things, from the world's generated props (or these code shapes until they load): a
// paper parasol, a lantern post, a lantern boat, a food cart, a stack of steamer baskets and a paper lantern.

// Hayden, Dec 29: the world of lights and zen, "a distinctive fusion of Asian and Mexican visual
// influences", pink as a noticeable colour, "backyard BBQ string lights, warm outdoor gathering spaces, and
// charming Mexican household decor", eclectic and inviting rather than themed. So the market gains: bistro
// string lights of warm and pink globes zigzagging overhead, rows of cut-paper banners whose bright
// colours glow with the lamps behind them, pink stucco moon gates with blue-and-white tiles round the
// opening under a little upturned roof, painted pots of agave, succulents and tidy cloud-pruned pines, and
// stone garden lanterns. Each kind is one painted mesh, so all of it costs a handful of draw calls.
const PINK = '#ff5fa8', PAPER = ['#ff4f9a', '#2ed3c6', '#ff9a2e', '#ffd23f', '#9b5cff', '#5ad16a'];
// Bistro lights: round bulbs on a dark cord, mostly warm white with every third one pink.
const bulbs = () => swag(14, 0.07, '#2a1a22', (u, k) => [[new THREE.SphereGeometry(0.011, 8, 6).translate(0, -0.016, 0), k % 3 === 1 ? PINK : '#ffd9a0', 1.6], [new THREE.CylinderGeometry(0.004, 0.004, 0.01, 5).translate(0, -0.005, 0), '#3a2a2a']]);
// Cut-paper banners: a row of small flags, each with a scalloped hem and a few holes punched out of it.
function paperFlag(col) {
  const sh = new THREE.Shape(), w = 0.034, h = 0.046;
  sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, -h);
  for (let k = 4; k >= 0; k--) sh.lineTo(-w / 2 + (k / 4) * w, -h - (k % 2 ? 0.006 : 0));
  sh.lineTo(-w / 2, 0);
  [[0, -0.016, 0.006], [-0.009, -0.03, 0.004], [0.009, -0.03, 0.004]].forEach(([x, y, r]) => { const hole = new THREE.Path(); hole.absarc(x, y, r, 0, Math.PI * 2, true); sh.holes.push(hole); });
  return [new THREE.ShapeGeometry(sh), col, 1.05];
}
const banners = () => swag(16, 0.05, '#f4e6d0', (u, k) => [paperFlag(PAPER[k % PAPER.length])]);
// A moon gate, about one unit tall: a pink stucco wall with a round opening, a ring of blue and white tiles
// round it, a teal tiled roof whose ends curl up, and a lamp hung in the opening.
function moonGateGeo() {
  const wall = new THREE.Shape(); wall.moveTo(-0.6, 0); wall.lineTo(0.6, 0); wall.lineTo(0.6, 0.9); wall.lineTo(-0.6, 0.9); wall.lineTo(-0.6, 0);
  const hole = new THREE.Path(); hole.absarc(0, 0.43, 0.33, 0, Math.PI * 2, true); wall.holes.push(hole);
  const parts = [[new THREE.ExtrudeGeometry(wall, { depth: 0.1, bevelEnabled: false, curveSegments: 32 }).translate(0, 0, -0.05), '#f08bb6']];
  for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2; parts.push([at(new THREE.BoxGeometry(0.07, 0.07, 0.11), Math.cos(a) * 0.37, 0.43 + Math.sin(a) * 0.37, 0, 0, 0, a + Math.PI / 4), k % 2 ? '#f6f1e6' : '#2456b8']); }
  parts.push([new THREE.BoxGeometry(1.3, 0.04, 0.2).translate(0, 0.92, 0), '#f6f1e6']);
  // The roof: a low tiled ridge whose two ends sweep upwards.
  parts.push([new THREE.CylinderGeometry(0.1, 0.1, 1.3, 4, 1).rotateZ(Math.PI / 2).rotateX(Math.PI / 4).scale(1, 0.6, 1.6).translate(0, 1.0, 0), '#1f9e94']);
  for (const s of [-1, 1]) parts.push([at(new THREE.ConeGeometry(0.06, 0.22, 4), s * 0.7, 1.05, 0, 0, 0, -s * 1.0), '#1f9e94']);
  parts.push([new THREE.BoxGeometry(1.36, 0.03, 0.3).translate(0, 0.95, 0), '#147a72']);
  parts.push([new THREE.CylinderGeometry(0.002, 0.002, 0.14, 4).translate(0, 0.69, 0), '#3a2a2a'], [new THREE.SphereGeometry(0.06, 12, 8).scale(1, 1.25, 1).translate(0, 0.58, 0), '#ff6fae', 1.5]);
  return painted(parts, [0.6, 0.5]);
}
// A painted pot, blue and white bands on cream like hand-painted ware, holding one of three plants.
function potGeo(kind) {
  const prof = [[0, 0], [0.16, 0], [0.2, 0.06], [0.22, 0.2], [0.18, 0.3], [0.2, 0.34], [0.18, 0.36]].map(([x, y]) => new THREE.Vector2(x, y));
  const parts = [[new THREE.LatheGeometry(prof, 14), '#f3e8d2'], [new THREE.CylinderGeometry(0.222, 0.21, 0.05, 14).translate(0, 0.17, 0), '#2456b8'], [new THREE.CylinderGeometry(0.205, 0.2, 0.025, 14).translate(0, 0.08, 0), '#ff9a2e']];
  if (kind === 0) for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2, lean = 0.3 + (i % 3) * 0.2; parts.push([at(new THREE.ConeGeometry(0.035, 0.5, 4), Math.cos(a) * 0.06, 0.55, Math.sin(a) * 0.06, 0, -a, 0).rotateZ(0).applyMatrix4(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), lean)).translate(0, -0.05, 0), '#4f9a74']); }
  else if (kind === 1) { [[0, 0.42, 0, 0.13, '#7fbf8e'], [0.1, 0.4, 0.06, 0.08, '#b48fd0'], [-0.1, 0.4, -0.04, 0.09, '#9ccf7a'], [0.02, 0.4, -0.12, 0.07, PINK]].forEach(([x, y, z, r, c]) => { for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; parts.push([at(new THREE.SphereGeometry(r * 0.5, 6, 4).scale(1, 0.45, 0.6), x + Math.cos(a) * r * 0.55, y, z + Math.sin(a) * r * 0.55, 0, -a, 0.5), c]); } parts.push([new THREE.SphereGeometry(r * 0.35, 6, 4).translate(x, y + 0.02, z), c]); }); }
  else { parts.push([new THREE.CylinderGeometry(0.025, 0.04, 0.7, 6).applyMatrix4(new THREE.Matrix4().makeRotationZ(0.25)).translate(-0.06, 0.65, 0), '#6b4a36']); [[0.05, 0.9, 0, 0.22], [-0.18, 0.75, 0.05, 0.17], [0.12, 0.62, -0.05, 0.14], [-0.12, 1.02, 0, 0.13]].forEach(([x, y, z, r]) => parts.push([new THREE.SphereGeometry(r, 10, 6).scale(1, 0.42, 0.85).translate(x, y, z), '#3f8a5a'])); }
  return painted(parts, [0.6, 0.5]);
}
// A stone garden lantern: a footing, a post, a lit fire box with windows, a wide cap and a knob on top.
function stoneLanternGeo() {
  const st = '#9a8f88', parts = [[new THREE.CylinderGeometry(0.22, 0.26, 0.1, 6).translate(0, 0.05, 0), st], [new THREE.CylinderGeometry(0.08, 0.1, 0.45, 8).translate(0, 0.32, 0), st], [new THREE.CylinderGeometry(0.2, 0.17, 0.07, 6).translate(0, 0.58, 0), st]];
  parts.push([new THREE.BoxGeometry(0.22, 0.2, 0.22).translate(0, 0.71, 0), '#ffcf7a', 1.6]);
  for (const [x, z] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) parts.push([new THREE.BoxGeometry(0.04, 0.22, 0.04).translate(x, 0.71, z), st]);
  parts.push([new THREE.ConeGeometry(0.34, 0.2, 6).translate(0, 0.92, 0), st], [new THREE.SphereGeometry(0.05, 8, 6).translate(0, 1.04, 0), st]);
  return painted(parts, [0.6, 0.5]);
}
let NG = null;
const neonGeo = () => (NG ??= { bulbs: bulbs(), banners: banners(), gate: moonGateGeo(), agave: potGeo(0), succulents: potGeo(1), pine: potGeo(2), lantern: stoneLanternGeo() });
export { neonGeo as _marketGeo }; // for tools/debug/decor.html
// The lights and banners cross the way in a zigzag at a little above head height; gates, pots and lanterns
// line the sides. o tunes counts and distances per realm.
function fiesta({ lights = 10, flags = 6, span = 40, high = 13, gates = 6, gateX = [24, 30], pots = 24, potX = [11, 16], lanterns = 10, lanternX = [18, 24], across = 0 } = {}) {
  const g = neonGeo(), DS = { side: THREE.DoubleSide };
  const pot = (geo, n) => strew(geo, n, i => ({ x: side(i) * rnd(...potX), y: FLOOR, s: rnd(2.6, 4), ry: rnd(0, 6.3) }));
  const list = [
    strew(g.bulbs, lights, i => ({ x: rnd(-3, 3), y: FLOOR + high + rnd(-1, 2), s: span * rnd(0.9, 1.2), ry: side(i) * rnd(0.25, 0.6), sway: 0.02 })),
    strew(g.banners, flags, i => ({ x: rnd(-3, 3), y: FLOOR + high + rnd(2, 5), s: span * rnd(0.9, 1.1), ry: side(i) * rnd(0.1, 0.3), sway: 0.04 }), DS),
    strew(g.gate, gates, i => ({ x: side(i) * rnd(...gateX), y: FLOOR, s: rnd(13, 17), ry: side(i) * Math.PI / 2 })),
    pot(g.agave, Math.round(pots / 3)), pot(g.succulents, Math.round(pots / 3)), pot(g.pine, Math.round(pots / 3)),
    strew(g.lantern, lanterns, i => ({ x: side(i) * rnd(...lanternX), y: FLOOR, s: rnd(3.5, 5), ry: rnd(0, 6.3) })),
  ];
  // A few gates stand right across the way, so the ride passes through the round opening.
  if (across) list.push(strew(g.gate, across, () => ({ x: 0, y: FLOOR - 4, s: 46, ry: 0 })));
  return list;
}

const FALLBACK = {
  parasol: () => new THREE.ConeGeometry(0.6, 0.25, 10, 1, true).translate(0, 0.9, 0),
  lanternpost: () => new THREE.CylinderGeometry(0.04, 0.05, 1, 6).translate(0, 0.5, 0),
  lanternboat: () => new THREE.BoxGeometry(0.4, 0.12, 1).translate(0, 0.06, 0),
  foodcart: () => new THREE.BoxGeometry(1, 0.7, 0.6).translate(0, 0.35, 0),
  steamer: () => new THREE.CylinderGeometry(0.4, 0.4, 0.8, 12).translate(0, 0.4, 0),
  paperlantern: () => new THREE.SphereGeometry(0.45, 12, 8).scale(1, 1.15, 1).translate(0, 0.5, 0),
};
const piece = (world, key, n, color, place, floor = FLOOR) => scenery(world, key, n, color, place, FALLBACK, floor);
// Lantern light blooms, the rest of the night stays deep and wet.
const WET = { glare: 0.55, dim: [0.85, 1.05] };

export const MARKET_REALMS = {
  // The market lanes: a long street of food stalls under striped awnings, strings of lanterns across it,
  // steam rising from the cooking and umbrellas bobbing among the stalls, all on wet cobbles.
  market(pal, world) {
    return assemble([
      rainSky(pal), wetFloor(pal), stalls(pal, 28), lanternStrings(pal, 9), steam(pal, 60),
      piece(world, 'foodcart', 8, tint(pal[3], WARM, 0.4), i => ({ x: side(i) * rnd(23, 28), s: rnd(6, 8), ry: side(i) * Math.PI / 2 })),
      piece(world, 'steamer', 10, tint(pal[3], WARM, 0.5), i => ({ x: side(i) * rnd(12.5, 13.5), y: FLOOR + 3.2, s: rnd(1.6, 2.4), ry: rnd(0, 6.3) })),
      piece(world, 'parasol', 14, tint(pal[1], pal[2], 0.3), i => ({ x: side(i) * rnd(21, 26), y: FLOOR + 3, s: rnd(5, 7), ry: rnd(0, 6.3), sway: 0.08 })),
      houses(pal, 16, 34, 48), ...fiesta(),
    ], { fog: 0.011, bend: 0.4, ...WET });
  },

  // The lantern canal: dark water between houses with warm windows, little stone bridges overhead,
  // lantern boats moored along the banks and lantern strings from house to house.
  canal(pal, world) {
    return assemble([
      rainSky(pal), wetFloor(pal, true), houses(pal, 24, 42, 58), bridges(pal, 5), lanternStrings(pal, 7, 60, 12, 20),
      piece(world, 'lanternboat', 12, tint(pal[0], WARM, 0.4), i => ({ x: side(i) * rnd(16, 24), y: FLOOR + 0.2, s: rnd(8, 11), ry: rnd(-0.2, 0.2), sway: 0.05 })),
      piece(world, 'lanternpost', 16, tint(pal[0], pal[3], 0.4), i => ({ x: side(i) * rnd(30, 34), s: 9, ry: 0 })),
      ...fiesta({ lights: 8, flags: 5, span: 64, high: 18, gates: 8, gateX: [36, 40], pots: 12, potX: [30, 36], lanterns: 8, lanternX: [26, 30], across: 2 }),
    ], { fog: 0.009, bend: 0.3, ...WET });
  },

  // The lantern plaza, the guardian's lair: a wide wet square ringed with stalls, lantern strings criss-
  // crossing overhead and sky lanterns rising into the rain all around.
  plaza(pal, world) {
    return assemble([
      rainSky(pal), wetFloor(pal), stalls(pal, 16, 34, 40), lanternStrings(pal, 8, 80, 14, 24), skyLanterns(pal, LITE ? 20 : 40), steam(pal, 30, 36),
      piece(world, 'paperlantern', 10, tint(WARM, pal[1], 0.3), i => ({ x: side(i) * rnd(30, 60), y: rnd(4, 30), s: rnd(4, 7), ry: rnd(0, 6.3), sway: 0.1 })),
      ...fiesta({ lights: 14, flags: 9, span: 58, high: 18, gates: 10, gateX: [26, 32], pots: 18, potX: [20, 28], lanterns: 12, lanternX: [16, 22] }),
    ], { fog: 0.007, bend: 0.15, ...WET });
  },
};
