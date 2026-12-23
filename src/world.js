// Everything you see. The camera sits still on the rail and the world flies at it:
// targets spawn far down the tunnel and perspective spreads them out as they come.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { VIEWS } from './stages.js';
import { Arena } from './arena.js';
import { viewDir, turn, eruptDrop } from './rules.js';
import { steer, aimFrom, driftAt, DRIFT, DRIFT_HELD, panFor, panStep } from './steer.js';
import { buildRealm } from './realms.js';
import { buildLife } from './life.js';
import { WORLD_ART } from './art.js';
import { dropGeo } from './goo.js';

const tint3 = (a, b, k) => a.clone().lerp(b, k);

// Verdant's lock-on ring: the outline of a leaf (two arcs meeting in points), with a thin midrib.
// Frost's lock-on ring: the outline of a six-pointed ice star.
// Orbit reuses it with five points as a paper star.
function flakeRing(points = 6, rIn = 0.62) {
  const star = k => { const s = new THREE.Shape(); for (let i = 0; i < points * 2; i++) { const a = i / (points * 2) * Math.PI * 2, r = (i % 2 ? rIn : 1.3) * k; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } s.closePath(); return s; };
  const outer = star(1), inner = star(0.86); outer.holes.push(inner);
  return new THREE.ShapeGeometry(outer);
}
// Neon's lock-on ring: a paper lantern's outline, an oval with a cap on top and at the bottom.
function lanternRing() {
  const o = new THREE.Shape(); o.absellipse(0, 0, 1.05, 1.25, 0, Math.PI * 2);
  const h = new THREE.Path(); h.absellipse(0, 0, 0.92, 1.12, 0, Math.PI * 2, true); o.holes.push(h);
  const cap = y => { const s = new THREE.Shape(); s.moveTo(-0.45, y - 0.09); s.lineTo(0.45, y - 0.09); s.lineTo(0.45, y + 0.09); s.lineTo(-0.45, y + 0.09); s.closePath(); return s; };
  return new THREE.ShapeGeometry([o, cap(1.3), cap(-1.3)], 24);
}
// Ember's lock-on ring: the outline of a flame, round at the bottom and licking up to a point.
function flameRing() {
  const f = k => { const s = new THREE.Shape(); s.moveTo(0, 1.45 * k); s.bezierCurveTo(0.35 * k, 0.9 * k, 1.05 * k, 0.45 * k, 0.95 * k, -0.35 * k); s.bezierCurveTo(0.9 * k, -0.95 * k, 0.45 * k, -1.15 * k, 0, -1.15 * k);
    s.bezierCurveTo(-0.45 * k, -1.15 * k, -0.9 * k, -0.95 * k, -0.95 * k, -0.35 * k); s.bezierCurveTo(-1.05 * k, 0.45 * k, -0.35 * k, 0.9 * k, 0, 1.45 * k); return s; };
  const o = f(1), h = f(0.88); o.holes.push(h);
  return new THREE.ShapeGeometry(o, 16);
}
// Opal's lock-on ring: a drop of goo, round below and pulled to a point on top.
function dropRing() {
  const f = k => { const s = new THREE.Shape(); s.moveTo(0, 1.4 * k); s.bezierCurveTo(0.25 * k, 0.9 * k, 1.05 * k, 0.2 * k, 1.05 * k, -0.35 * k); s.absarc(0, -0.35 * k, 1.05 * k, 0, Math.PI, true); s.bezierCurveTo(-1.05 * k, 0.2 * k, -0.25 * k, 0.9 * k, 0, 1.4 * k); return s; };
  const o = f(1); o.holes.push(f(0.88));
  return new THREE.ShapeGeometry(o, 20);
}
// Cipher's lock-on ring: a square box with its corners broken off, like a targeting bracket.
function glitchRing() {
  const bar = (x, y, w, h) => { const s = new THREE.Shape(); s.moveTo(x, y); s.lineTo(x + w, y); s.lineTo(x + w, y + h); s.lineTo(x, y + h); s.closePath(); return s; };
  const t = 0.11, k = 1.1, l = 0.55;
  return new THREE.ShapeGeometry([bar(-k, k - t, l, t), bar(-k, k - l, t, l), bar(k - l, k - t, l, t), bar(k - t, k - l, t, l),
    bar(-k, -k, l, t), bar(-k, -k, t, l), bar(k - l, -k, l, t), bar(k - t, -k, t, l)]);
}
// Each lock ring has a second, smaller ornament inside it that turns the other way, so a locked
// target reads as crafted rather than a bare outline. These are built once and shared by all rings.
const ringShape = (x, y, r, w, seg = 20) => { const s = new THREE.Shape(); s.absarc(x, y, r, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(x, y, r - w, 0, Math.PI * 2, true); s.holes.push(h); return s; };
const blob = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); s.closePath(); return s; };
const spin = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / n * Math.PI * 2, i));
const rot = (pts, a, r) => pts.map(([x, y]) => [Math.cos(a) * x - Math.sin(a) * (y + r), Math.sin(a) * x + Math.cos(a) * (y + r)]);
function accentRings() {
  const G = shapes => new THREE.ShapeGeometry(shapes, 12);
  return {
    // A small diamond inside the big one.
    diamond: new THREE.RingGeometry(0.58, 0.66, 4),
    // Three little bubbles rising round the big one.
    bubble: G(spin(3, (a, i) => ringShape(Math.sin(a) * 1.28, Math.cos(a) * 1.28, 0.16 - i * 0.03, 0.05))),
    // Five small leaves in a wreath.
    leaf: G(spin(5, a => blob(rot([[0, 0.28], [0.12, 0], [0, -0.22], [-0.12, 0]], a, 0.62)))),
    // A hexagon of ice with six ticks pointing out.
    flake: G([...spin(6, a => blob(rot([[-0.03, 0], [0.03, 0], [0.03, 0.26], [-0.03, 0.26]], a, 0.36))), ...spin(6, a => blob(rot([[-0.2, -0.03], [0.2, -0.03], [0.2, 0.03], [-0.2, 0.03]], a + Math.PI / 6, 0.32)))]),
    // A four-point sparkle at the heart of the paper star.
    star: G([blob([[0, 0.42], [0.08, 0.08], [0.42, 0], [0.08, -0.08], [0, -0.42], [-0.08, -0.08], [-0.42, 0], [-0.08, 0.08]])]),
    // A knot and a tassel hanging from the lantern.
    lantern: G([blob([[0, 0.22], [0.22, 0], [0, -0.22], [-0.22, 0]]), blob([[-0.03, -1.36], [0.03, -1.36], [0.03, -1.75], [-0.03, -1.75]]), blob([[0, -1.7], [0.12, -1.95], [-0.12, -1.95]])]),
    // Three sparks flying off the flame.
    flame: G(spin(3, a => blob(rot([[0, 0.16], [0.07, 0], [0, -0.1], [-0.07, 0]], a, 1.4)))),
    // A bright highlight on the drop and a bead falling from it.
    drop: G([ringShape(0, -0.35, 0.42, 0.06), ringShape(0, -1.75, 0.12, 0.12)]),
    // A split crosshair inside the brackets.
    glitch: G(spin(4, a => blob(rot([[-0.04, 0], [0.04, 0], [0.04, 0.38], [-0.04, 0.38]], a, 0.22)))),
  };
}
function leafRing() {
  const leaf = (w, h) => { const s = new THREE.Shape(); s.moveTo(0, -h); s.quadraticCurveTo(w, 0, 0, h); s.quadraticCurveTo(-w, 0, 0, -h); return s; };
  const outer = leaf(1.5, 1.35), inner = leaf(1.32, 1.2); outer.holes.push(inner);
  return new THREE.ShapeGeometry(outer, 12);
}

// Enemies sit in thinner fog than the world around them, so they read clearly against the art.
const FOG_K = 0.7;
// How much the world behind the action is dimmed (brightness, then saturation kept).
const ENV_DIM = 0.6, ENV_SAT = 0.7;
export const CAM_Z = 8, SPAWN_Z = -110, PASS_Z = 4, SX = 9, SY = 5.5, BOSS_Z = -38;
const AHEAD = { f: [0, 0, -1], r: [1, 0, 0], u: [0, 1, 0], k: 1, side: 0 };
export const RADIUS = { note: 1, big: 1.8, petal: 1.2, seed: 0.9, shard: 0.9, core: 3.4, sig: 1.3, node: 2 };
const SEED = new THREE.Color('#ffd54a'), SHARD = new THREE.Color('#ff2d55');
// The tunnel runs from 150 units ahead to 60 behind, so it is still there when you turn round.
const TUNNEL = 210, BEHIND = 60;
const RINGS = 24, CHUNKS = 360;
const STREAKS = 260, PARTS = 1600, SHOTS = 64, TRAIL = 8, RETICLES = 40;

function starShape(r, ir) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? ir : r; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  return s;
}

// Geometries are built once and shared by every target of that shape.
const GEO = {
  orb: new THREE.IcosahedronGeometry(1, 3),
  cube: new THREE.BoxGeometry(1.4, 1.4, 1.4),
  cubeEdge: new THREE.EdgesGeometry(new THREE.BoxGeometry(0.9, 0.9, 0.9)),
  star: new THREE.ExtrudeGeometry(starShape(1.15, 0.5), { depth: 0.35, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 }).center(),
  bell: new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
  tentacle: new THREE.CylinderGeometry(0.05, 0.02, 1.4, 6).translate(0, -0.7, 0),
  ring: new THREE.TorusGeometry(0.8, 0.26, 12, 36),
  petal: new THREE.SphereGeometry(1, 16, 12).scale(0.34, 0.8, 0.3).translate(0, 0.75, 0),
  dot: new THREE.SphereGeometry(0.28, 12, 8),
  seed: new THREE.OctahedronGeometry(0.85),
  shard: new THREE.ConeGeometry(0.55, 1.9, 4).rotateX(Math.PI / 2),
  coreBody: new THREE.IcosahedronGeometry(1.4, 2),
  shield: new THREE.IcosahedronGeometry(3.9, 1),
  moon: new THREE.SphereGeometry(0.26, 10, 8),
  // Each world's own enemy has a shape no ordinary target uses, so it reads as different at a glance.
  shellCage: new THREE.IcosahedronGeometry(1.25, 1),
  tail: new THREE.ConeGeometry(0.5, 2.4, 8).rotateX(-Math.PI / 2).translate(0, 0, -1.4),
  wireCube: new THREE.EdgesGeometry(new THREE.BoxGeometry(1.6, 1.6, 1.6)),
  tilt: new THREE.TorusGeometry(1.05, 0.07, 6, 40),
  drop: dropGeo().scale(0.8, 0.8, 0.8),
  // The newer enemies (two a world). Group members are drawn small, since several share one slot.
  seg: new THREE.IcosahedronGeometry(0.8, 1),
  fin: new THREE.ConeGeometry(0.35, 0.9, 3).rotateZ(-Math.PI / 2).translate(0.75, 0, 0),
  spike: new THREE.ConeGeometry(0.12, 0.5, 4).translate(0, 1.05, 0),
  leaf: new THREE.SphereGeometry(1, 10, 8).scale(0.22, 0.5, 0.12).translate(0, 0.55, 0),
  fluff: new THREE.CylinderGeometry(0.03, 0.03, 1.1, 4).translate(0, 0.55, 0),
  arm: new THREE.BoxGeometry(0.14, 1.2, 0.1).translate(0, 0.6, 0),
  icicle: new THREE.ConeGeometry(0.42, 2.2, 6).rotateX(Math.PI),
  canopy: new THREE.ConeGeometry(1.2, 0.7, 8, 1, true).translate(0, 0.35, 0),
  handle: new THREE.CylinderGeometry(0.05, 0.05, 1.3, 5).translate(0, -0.3, 0),
  spark: new THREE.OctahedronGeometry(0.5),
  brick: new THREE.BoxGeometry(1.1, 0.8, 0.8),
  bubble: new THREE.SphereGeometry(1.15, 20, 14),
  gum: new THREE.CapsuleGeometry(0.42, 0.5, 4, 10),
};

export class World {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    // Phones draw at up to 1.5x instead of 2x: the scene is drawn several times a frame (world, action, bloom),
    // and at full phone resolution Verdant's layers of sunlight overloaded an Android phone (the screen flashed black).
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    r.setPixelRatio(Math.min(coarse ? 1.5 : 2, devicePixelRatio || 1));
    // If the phone's graphics chip still drops the page's drawing, let the browser give it back instead of
    // leaving the game black.
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); console.warn('Resonant: graphics context lost; waiting for the browser to restore it.'); });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
    // Two scenes: env holds the realm (backdrop, props, portal) and scene holds the action
    // (targets, shots, reticles). env is drawn first, then its depth is cleared, so the world's
    // art can never hide an enemy, however close a prop drifts or wherever a wave comes from.
    this.env = new THREE.Scene(); this.env.fog = new THREE.FogExp2(0x000000, 0.011);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1200); this.camera.position.set(0, 0, CAM_Z);
    this.scene.fog = new THREE.FogExp2(0x000000, 0.011);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0.7); this.scene.add(this.hemi);
    this.key = new THREE.PointLight(0xffffff, 250, 0, 2); this.key.position.set(0, 3, CAM_Z); this.scene.add(this.key);

    // Antialiasing lives in the composer's render target, not the canvas, because canvas
    // MSAA does nothing once post-processing is on.
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, target);
    this.composer.addPass(new RenderPass(this.env, this.camera));
    // Between the two, the world is dimmed and drained of some colour, so the enemies are the brightest,
    // most saturated things in view (Hayden: enemies must stand out from the background, less glare).
    this.envDim = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, k: { value: ENV_DIM }, sat: { value: ENV_SAT } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float k, sat; varying vec2 vUv;
        void main(){ vec4 c = texture2D(tDiffuse, vUv);
          // Last guard for every world: one broken (NaN or endless) pixel stays one dark pixel here, instead of the
          // bloom spreading it into a black flash.
          if (any(isnan(c)) || any(isinf(c))) c = vec4(0., 0., 0., 1.);
          float l = dot(c.rgb, vec3(.299, .587, .114));
          // Bright parts are pressed down harder than dark ones, which is what takes the glare out of pale art.
          vec3 d = mix(vec3(l), c.rgb, sat) * k; gl_FragColor = vec4(d / (1. + d * .6), c.a); }`,
    });
    this.composer.addPass(this.envDim);
    const action = new RenderPass(this.scene, this.camera); action.clear = false; action.clearDepth = true;
    this.composer.addPass(action);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.45, 0.3); this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    // The environment around you is a realm (see realms.js). The next realm is built in its own
    // scene and drawn into a render target, which the portal disc shows as a window into it.
    this.realm = null; this.next = null; this.portal = null; this.bendK = 1;
    this.nextScene = new THREE.Scene(); this.nextScene.fog = new THREE.FogExp2(0x000000, 0.01);
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    this.buildPortal();

    this.streakPos = new Float32Array(STREAKS * 6); this.streaks = [];
    for (let i = 0; i < STREAKS; i++) this.streaks.push(this.newStreak(true));
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(this.streakPos, 3));
    this.streakMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false });
    this.streakMesh = new THREE.LineSegments(sg, this.streakMat); this.streakMesh.frustumCulled = false; this.scene.add(this.streakMesh);

    this.pPos = new Float32Array(PARTS * 3); this.pCol = new Float32Array(PARTS * 3);
    this.parts = Array.from({ length: PARTS }, () => ({ l: 0, v: new THREE.Vector3(), c: new THREE.Color() })); this.pNext = 0;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.points = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.32, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.points.frustumCulled = false; this.scene.add(this.points);

    // Kills blow apart: tumbling pieces of the target (one instanced mesh, so one draw call however many fly)
    // and a ring of light that opens out from where it was. Both are fixed pools that reuse their oldest.
    this.chunkMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.42), new THREE.MeshBasicMaterial(), CHUNKS);
    this.chunkMesh.frustumCulled = false; this.scene.add(this.chunkMesh);
    this.chunks = Array.from({ length: CHUNKS }, () => ({ l: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: 0, s: 1 })); this.cNext = 0;
    this.chunkDummy = new THREE.Object3D(); this.chunkDummy.scale.setScalar(0); this.chunkDummy.updateMatrix();
    for (let i = 0; i < CHUNKS; i++) { this.chunkMesh.setMatrixAt(i, this.chunkDummy.matrix); this.chunkMesh.setColorAt(i, new THREE.Color(1, 1, 1)); }
    // The ring is brightest at its leading edge and fades to nothing behind it, so it reads as a shock, not a hoop.
    const ringGeo = new THREE.RingGeometry(0.62, 1, 64, 5), rp = ringGeo.attributes.position, rc = new Float32Array(rp.count * 3);
    for (let i = 0; i < rp.count; i++) rc.fill(Math.max(0, (Math.hypot(rp.getX(i), rp.getY(i)) - 0.62) / 0.38) ** 3, i * 3, i * 3 + 3);
    ringGeo.setAttribute('color', new THREE.BufferAttribute(rc, 3));
    this.rings = Array.from({ length: RINGS }, () => { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexColors: true, fog: false, side: THREE.DoubleSide })); m.visible = false; m.renderOrder = 4; m.l = 0; this.scene.add(m); return m; }); this.rNext = 0;
    // How far into a Crescendo the picture is (0 to 1, eased): the world brightens and the streaks rush.
    this.power = 0;

    this.trailPos = new Float32Array(SHOTS * TRAIL * 2 * 3);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3));
    this.trailMat = new THREE.LineBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.trails = new THREE.LineSegments(tg, this.trailMat); this.trails.frustumCulled = false; this.scene.add(this.trails);
    this.heads = Array.from({ length: SHOTS }, () => { const m = new THREE.Mesh(GEO.dot, new THREE.MeshBasicMaterial()); m.visible = false; this.scene.add(m); return m; });

    // Lock-on rings: the original spinning diamond, or Tidal's round bubble that wobbles instead of spinning.
    this.retGeos = { diamond: new THREE.RingGeometry(1, 1.14, 4), bubble: new THREE.RingGeometry(1, 1.07, 40), leaf: leafRing(), flake: flakeRing(), star: flakeRing(5, 0.55), lantern: lanternRing(), flame: flameRing(), drop: dropRing(), glitch: glitchRing() };
    const retGeo = this.retGeos.diamond;
    this.accGeos = accentRings();
    this.reticles = Array.from({ length: RETICLES }, () => {
      const m = new THREE.Mesh(retGeo, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, fog: false })); m.visible = false; m.renderOrder = 5;
      // The ornament shares the ring's material, so it takes the same colour and fade for free.
      m.acc = new THREE.Mesh(this.accGeos.diamond, m.material); m.acc.renderOrder = 5; m.add(m.acc);
      this.scene.add(m); return m;
    });

    // Sea snow (Tidal): soft specks drifting slowly past and sinking, in place of the rushing light streaks.
    this.snowPos = new Float32Array(STREAKS * 3);
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
    this.snowMat = new THREE.PointsMaterial({ size: 0.16, transparent: true, opacity: 0.5, depthWrite: false });
    this.snow = new THREE.Points(ng, this.snowMat); this.snow.frustumCulled = false; this.snow.visible = false; this.scene.add(this.snow);
    // Bubble shots (Tidal): a clear sphere with a bright rim, instead of a glowing head and trail.
    this.bubbleMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color() } },
      vertexShader: 'varying float f; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); f = 1. - abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 c; varying float f; void main(){ gl_FragColor = vec4(c * (.6 + f), .12 + pow(clamp(f, 0., 1.), 2.5) * .9); }',
    });
    this.headMats = this.heads.map(h => h.material);
    // Seed shots (Verdant): a small leafy seed that tumbles along a short green trail.
    this.seedGeo = new THREE.SphereGeometry(0.22, 10, 6).scale(0.7, 0.7, 1.8); this.seedMat = new THREE.MeshBasicMaterial();
    // Ice shard shots (Frost): a long, thin crystal spinning along a pale trail.
    this.shardGeo = new THREE.OctahedronGeometry(0.24).scale(0.6, 0.6, 2.2);
    // Star shots (Orbit): a small flat five-pointed star, tumbling on a golden trail.
    const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 0.15 : 0.34; st[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
    this.starGeo = new THREE.ShapeGeometry(st);
    // Lantern shots (Neon): a little glowing paper lantern swinging along a warm trail.
    this.lanternGeo = new THREE.SphereGeometry(0.26, 12, 8).scale(1, 1.2, 1);
    // Ember shots (Ember): a glowing lump of molten rock tumbling along a fiery trail.
    this.emberGeo = new THREE.DodecahedronGeometry(0.26, 0);
    // Goo drop shots (Opal): a little drop of goo that wobbles as it flies.
    this.dropGeo = dropGeo().scale(0.22, 0.22, 0.22);
    // Packet shots (Cipher): a small cube of data that jumps along its trail in steps.
    this.packetGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    // Constellation lines (Orbit): the locked targets joined up in the order you locked them.
    this.conPos = new Float32Array(RETICLES * 6);
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(this.conPos, 3));
    this.conLines = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.8, depthTest: false, fog: false }));
    this.conLines.frustumCulled = false; this.conLines.renderOrder = 5; this.conLines.visible = false; this.scene.add(this.conLines);

    this.emitter = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 3), new THREE.MeshBasicMaterial());
    this.emitter.position.set(0, -2.9, 3.2); this.emitter.rotation.x = -Math.PI / 2; this.scene.add(this.emitter);
    this.origin = this.emitter.position.clone();

    this.v = new THREE.Vector3(); this.look = new THREE.Vector2(); this.W = 1; this.H = 1;
    // How strongly the scene pulses on the beat: 0 is off, 1 is the original full pulse.
    // The default is gentle, because a strong pulse is tiring to watch for long.
    this.pulseK = 0.35; this.t = 0; this.bg = new THREE.Color();
  }

  newStreak(any) { return { x: (Math.random() - 0.5) * 60, y: (Math.random() - 0.5) * 36, z: any ? -150 + Math.random() * TUNNEL : -150 }; }

  resize(w, h) {
    this.W = Math.max(1, w); this.H = Math.max(1, h);
    this.renderer.setSize(this.W, this.H, false); this.composer.setSize(this.W, this.H);
    const pr = this.renderer.getPixelRatio(); this.rt.setSize(Math.round(this.W * pr * 0.6), Math.round(this.H * pr * 0.6));
    this.portalMat.uniforms.res.value.set(this.W * pr, this.H * pr);
    // On tall screens widen the vertical view so the sides of the tunnel stay in shot.
    const aspect = this.W / this.H; this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 2 * Math.atan(Math.tan(30 * Math.PI / 180) / Math.max(0.55, aspect) * 0.8) * 180 / Math.PI : 60;
    this.camera.updateProjectionMatrix();
  }

  setStage(stage) {
    this.stageId = stage.id;
    const p = this.pal = stage.palette.map(c => new THREE.Color(c));
    this.env.background = p[0].clone(); this.env.fog.color.copy(p[0]); this.scene.fog.color.copy(p[0]);
    this.hemi.color.copy(p[3]); this.hemi.groundColor.copy(p[0]); this.key.color.copy(p[3]);
    this.streakMat.color.copy(p[3]);
    this.portalRim.material.color.copy(p[2]); this.portalInner.material.color.copy(p[3]);
    this.setRealm(this.realm ? this.realm.name : 'conduit');
    // The world's own creatures stay with it through every portal, so they live in env, not in a realm.
    if (this.life) { this.env.remove(this.life.group); this.life.dispose(); }
    this.life = buildLife(stage.life, p); if (this.life) this.env.add(this.life.group);
    this.trailMat.color.copy(p[2]); this.headMats.forEach(m => m.color.copy(p[2]));
    this.reticles.forEach(r => r.material.color.copy(p[3])); this.emitter.material.color.copy(p[3]);
    this.setSense(stage.sense || {});
  }

  // A world's senses (stage.sense in stages.js): what drifts past, how shots and lock rings look, and
  // how the camera moves. A world without one keeps the original streaks, beams and diamond rings.
  setSense(se) {
    this.sense = se; this.current = se.current || 0; this.bob = se.bob || 0;
    // Sea snow and forest petals share one drifting field; petals are bigger, pinker and blow sideways.
    const snow = se.motes === 'snow' || se.motes === 'petals' || se.motes === 'ash' || se.motes === 'bubbles', petals = se.motes === 'petals';
    // Bubbles (Opal) use the same drifting field, floating up instead of sinking.
    this.rising = se.motes === 'bubbles';
    this.streakMesh.visible = !snow; this.snow.visible = snow; this.petals = petals;
    // Rain (Neon) reuses the streaks, turned to fall straight down instead of rushing past.
    this.rain = se.motes === 'rain';
    if (snow) { this.snowMat.color.copy(petals ? this.pal[2] : this.pal[3]); if (se.motes === 'ash') this.snowMat.color.set('#8a7f78'); if (this.rising) { this.snowMat.color.copy(this.pal[3]); this.snowMat.size = 0.34; this.snowMat.opacity = 0.6; } this.snowMat.size = petals ? 0.3 : 0.16; this.snowMat.opacity = petals ? 0.7 : 0.5; this.flakes = Array.from({ length: STREAKS }, () => this.newStreak(true)); }
    const bubble = se.shot === 'bubble', seed = se.shot === 'seed', shard = se.shot === 'shard', star = se.shot === 'star', lantern = se.shot === 'lantern', ember = se.shot === 'ember', drop = se.shot === 'drop', packet = se.shot === 'packet';
    this.conLines.material.color.copy(this.pal[3]).lerp(this.pal[2], 0.3);
    this.trails.visible = !bubble; this.bubbleMat.uniforms.c.value.copy(this.pal[3]).lerp(this.pal[1], 0.3);
    this.seedMat.color.copy(shard ? this.pal[3] : this.pal[1]).lerp(shard ? this.pal[1] : this.pal[3], 0.3); if (star) this.seedMat.color.copy(this.pal[2]).lerp(this.pal[3], 0.5); this.seedMat.side = star ? THREE.DoubleSide : THREE.FrontSide; this.trailMat.color.copy(seed ? this.pal[1] : shard ? this.pal[3] : this.pal[2]); if (star) this.trailMat.color.copy(this.pal[2]).lerp(this.pal[3], 0.4); if (lantern) { this.seedMat.color.set('#ffc27a'); this.trailMat.color.set('#ffb46b'); } if (ember) { this.seedMat.color.copy(this.pal[2]).lerp(this.pal[3], 0.3); this.trailMat.color.copy(this.pal[1]); } if (drop) { this.seedMat.color.copy(this.pal[2]).lerp(this.pal[3], 0.35); this.trailMat.color.copy(this.pal[1]).lerp(this.pal[3], 0.3); } if (packet) { this.seedMat.color.copy(this.pal[2]); this.trailMat.color.copy(this.pal[2]); }
    this.heads.forEach((h, i) => { h.material = bubble ? this.bubbleMat : seed || shard || star || lantern || ember || drop || packet ? this.seedMat : this.headMats[i]; h.geometry = seed ? this.seedGeo : shard ? this.shardGeo : star ? this.starGeo : lantern ? this.lanternGeo : ember ? this.emberGeo : drop ? this.dropGeo : packet ? this.packetGeo : GEO.dot; h.scale.setScalar(1); h.rotation.set(0, 0, 0); });
    // Bubbles rise from below, so there is no glowing emitter under the view.
    this.emitter.visible = !bubble && !seed && !shard && !star && !lantern && !ember && !drop && !packet;
    const rg = this.retGeos[se.reticle] || this.retGeos.diamond, ag = this.accGeos[se.reticle] || this.accGeos.diamond; this.reticles.forEach(r => { r.geometry = rg; r.acc.geometry = ag; });
  }

  // The world's one big set piece (a whale overhead, an eruption...), once a ride.
  setPiece(view) { this.life?.spark(VIEWS[view] || VIEWS.ahead); }
  // The guardian's arena (arena.js): built when the guardian rises, shifted each phase, gone when the fight ends.
  setArena(stageId) { this.clearArena(); if (stageId) { this.arena = new Arena(stageId, this.pal); this.env.add(this.arena.group); } }
  clearArena() { if (this.arena) { this.env.remove(this.arena.group); this.arena.dispose(); this.arena = null; } }

  // Swap straight to a realm, with no portal (stage start and palette changes).
  setRealm(name) {
    if (this.next) { this.nextScene.remove(this.next.group); this.next.dispose(); this.next = null; this.portal = null; this.portalGroup.visible = false; }
    if (this.realm) { this.env.remove(this.realm.group); this.realm.dispose(); }
    this.realm = buildRealm(name, this.pal, WORLD_ART[this.stageId]); this.env.add(this.realm.group);
    this.env.fog.density = this.realm.fog; this.scene.fog.density = this.realm.fog * FOG_K; this.bendK = this.realm.bend;
  }
  get realmName() { return this.next ? this.next.name : this.realm?.name; }

  // Opens a portal to another realm. It appears far off in the direction you are about to
  // face, flies at you showing the new realm inside it, and when it reaches you the whole
  // environment becomes the new realm. Takes about 0.7 seconds, which is shorter than the camera's
  // turn between waves, so a realm change adds almost no time to a stage (Hayden asked for near-seamless). A stage opens only three (see realmFor in rules.js).
  portalTo(name, viewName) {
    if (name === this.realmName) return 0;
    if (this.next) { this.nextScene.remove(this.next.group); this.next.dispose(); }
    this.next = buildRealm(name, this.pal, WORLD_ART[this.stageId]); this.nextScene.add(this.next.group);
    this.portal = { d: 60, f: new THREE.Vector3(...viewDir(VIEWS[viewName] || VIEWS.ahead)) };
    this.portalGroup.visible = true;
    return 0.7;
  }
  buildPortal() {
    const g = this.portalGroup = new THREE.Group(); g.visible = false;
    this.portalMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.rt.texture }, res: { value: new THREE.Vector2(1, 1) }, time: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      // The disc shows the next realm at the same screen position it would really be, so it
      // reads as a window. A gentle swirl at the rim blends the two worlds.
      fragmentShader: `uniform sampler2D map; uniform vec2 res; uniform float time; varying vec2 vUv;
        void main(){ vec2 p = vUv - .5; float r = length(p) * 2.; vec2 uv = gl_FragCoord.xy / res;
          float sw = smoothstep(.7, 1., r) * .02; uv += vec2(sin(atan(p.y, p.x) * 6. + time * 2.), cos(r * 9. - time * 3.)) * sw;
          vec3 c = texture2D(map, uv).rgb; gl_FragColor = vec4(c * (1. - smoothstep(.9, 1., r) * .5), 1.); }`,
      fog: false,
    });
    this.portalDisc = new THREE.Mesh(new THREE.CircleGeometry(14, 72), this.portalMat);
    this.portalRim = new THREE.Mesh(new THREE.TorusGeometry(14.3, 0.7, 12, 96), new THREE.MeshBasicMaterial({ fog: false }));
    this.portalInner = new THREE.Mesh(new THREE.TorusGeometry(13.4, 0.15, 6, 96), new THREE.MeshBasicMaterial({ fog: false, transparent: true, opacity: 0.8 }));
    g.add(this.portalDisc, this.portalRim, this.portalInner); this.env.add(g);
  }

  // A world's own enemy wears its accent colour so it stands out; a flare is red like a shard because it hurts too.
  colorOf(t) { return t.type === 'seed' ? SEED : t.type === 'shard' || t.sig === 'flare' || t.sig === 'icicle' ? SHARD : t.sig ? this.pal[2] : this.pal[t.ci]; }

  // Builds the mesh for one target. Each target gets its own material so a hit can flash it.
  addTarget(t) {
    const col = this.colorOf(t), light = this.pal[3];
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.1 });
    const lit = new THREE.MeshStandardMaterial({ color: light, emissive: light, emissiveIntensity: 1.2 });
    const g = new THREE.Group(); const add = (geo, m = mat) => { const x = new THREE.Mesh(geo, m); g.add(x); return x; };
    const kind = t.sig || (t.type === 'seed' || t.type === 'shard' || t.type === 'core' || t.type === 'node' ? t.type : t.shape);
    const wire = (geo, c = light) => { const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: c })); g.add(l); return l; };
    if (kind === 'orb') add(GEO.orb);
    else if (kind === 'cube') { add(GEO.cube); g.add(new THREE.LineSegments(GEO.cubeEdge, new THREE.LineBasicMaterial({ color: light }))); }
    else if (kind === 'star') add(GEO.star);
    else if (kind === 'jelly') { add(GEO.bell); t.tent = [-0.55, -0.18, 0.18, 0.55].map(x => { const m = add(GEO.tentacle); m.position.x = x; return m; }); }
    else if (kind === 'ring') { add(GEO.ring); add(GEO.dot, lit); }
    else if (kind === 'petal') { for (let i = 0; i < 5; i++) add(GEO.petal).rotation.z = i / 5 * Math.PI * 2; add(GEO.dot, lit); }
    else if (kind === 'seed') add(GEO.seed);
    else if (kind === 'splitter') { add(GEO.bell).position.x = -0.55; add(GEO.bell).position.x = 0.55; t.tent = [-0.8, -0.3, 0.3, 0.8].map(x => { const m = add(GEO.tentacle); m.position.x = x; return m; }); }
    else if (kind === 'bloomer') { for (let i = 0; i < 3; i++) { const m = add(GEO.petal); m.rotation.z = i / 3 * Math.PI * 2; m.rotation.x = 0.5; } add(GEO.dot, lit); }
    else if (kind === 'shell') { add(GEO.dot, lit).scale.setScalar(2); t.cage = add(GEO.shellCage, new THREE.MeshBasicMaterial({ color: light, wireframe: true, transparent: true, opacity: 0.7 })); }
    else if (kind === 'orbiter') { add(GEO.orb).scale.setScalar(0.6); add(GEO.tilt, lit).rotation.x = 1.2; }
    else if (kind === 'blinker') { add(GEO.cube).scale.setScalar(0.55); wire(GEO.wireCube); }
    else if (kind === 'flare') { add(GEO.star); add(GEO.tail); }
    else if (kind === 'glitch') { wire(GEO.wireCube, this.pal[2]); add(GEO.cube).scale.setScalar(0.4); wire(GEO.cubeEdge); }
    else if (kind === 'drop') { add(GEO.drop); add(GEO.dot, lit).position.set(-0.28, 0.05, 0.62); }
    else if (kind === 'eel') { add(GEO.seg).scale.set(1, 0.8, 1.2); if (!t.seg) add(GEO.dot, lit).position.set(0, 0.2, 0.6); else add(GEO.fin); }
    else if (kind === 'puffer') { t.body = add(GEO.orb); t.spikes = new THREE.Group(); g.add(t.spikes); for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(GEO.spike, mat); m.rotation.z = i / 8 * Math.PI * 2; t.spikes.add(m); } }
    else if (kind === 'vine') { add(GEO.dot, lit).scale.setScalar(1.6); for (let i = 0; i < 2; i++) add(GEO.leaf).rotation.z = i * Math.PI + 0.6; }
    else if (kind === 'dandelion') { add(GEO.dot, lit).scale.setScalar(1.4); for (let i = 0; i < 8; i++) { const m = add(GEO.fluff, lit); m.rotation.set(Math.sin(i * 2.4) * 1.2, 0, i / 8 * Math.PI * 2); } }
    else if (kind === 'snowflake') { add(GEO.dot, lit).scale.setScalar(1.5); for (let i = 0; i < 6; i++) add(GEO.arm).rotation.z = i / 6 * Math.PI * 2; }
    else if (kind === 'icicle') add(GEO.icicle);
    else if (kind === 'comet') { add(GEO.orb).scale.setScalar(0.65); add(GEO.tail, lit).scale.set(0.7, 0.7, 1.6); }
    else if (kind === 'binary') { add(GEO.star).scale.setScalar(0.7); add(GEO.dot, lit); }
    else if (kind === 'umbrella') { t.canopy = add(GEO.canopy); add(GEO.handle, lit).scale.setScalar(1.3); }
    else if (kind === 'dancers') { add(GEO.gum).scale.setScalar(0.85); add(GEO.dot, lit).position.y = 0.85; }
    else if (kind === 'bomb') { add(GEO.orb).scale.setScalar(0.9); for (let i = 0; i < 4; i++) add(GEO.dot, lit).position.set(Math.cos(i * 1.6) * 0.75, Math.sin(i * 1.6) * 0.75, 0.3); }
    else if (kind === 'swarm') add(GEO.spark);
    else if (kind === 'firewall') { add(GEO.brick); wire(GEO.cubeEdge); }
    else if (kind === 'worm') { add(GEO.cube).scale.setScalar(t.seg ? 0.45 : 0.55); wire(GEO.cubeEdge, t.seg ? light : this.pal[1]); }
    else if (kind === 'bubble') { add(GEO.bubble, new THREE.MeshStandardMaterial({ color: col, emissive: light, emissiveIntensity: 0.35, transparent: true, opacity: 0.5, roughness: 0.1, depthWrite: false })); add(GEO.dot).scale.setScalar(1.6); }
    else if (kind === 'gummy') add(GEO.gum);
    // A guardian's breakable world object: a big crystal in the world's light colour inside a spinning cage.
    else if (kind === 'node') { add(GEO.seed, lit).scale.setScalar(1.4); t.cage = add(GEO.shellCage, new THREE.MeshBasicMaterial({ color: this.pal[2], wireframe: true, transparent: true, opacity: 0.8 })); t.cage.scale.setScalar(1.6); }
    else if (kind === 'shard') add(GEO.shard);
    else if (kind === 'core' && WORLD_ART[this.stageId]?.guardian) {
      // The world's own guardian model. Its picture glows in the world's main colour, and this
      // material is the one that flashes when it is hit.
      const gd = WORLD_ART[this.stageId].guardian;
      // Its painted texture carries the detail, so it glows only gently, tinted to the world colour; the bright
      // glow the other targets use washes a whole guardian out to a white blob under bloom.
      // The shrunk models keep only their colour texture, so the scene lights barely reach them: the
      // texture is shown through the emissive channel instead, tinted towards the world colour.
      const gm = new THREE.MeshStandardMaterial({ color: this.pal[0], emissive: tint3(light, this.pal[1], 0.3), emissiveMap: gd.map, emissiveIntensity: 0.6, roughness: 0.8 });
      // A rim of the world's light colour round its edges lifts it out of the dark lair, like the props. The glow
      // is capped first, because a pale guardian (Tidal's jelly, Orbit's moon) otherwise blooms into a white blob.
      gm.onBeforeCompile = sh => {
        sh.uniforms.rimC = { value: tint3(light, this.pal[2], 0.5) };
        sh.fragmentShader = 'uniform vec3 rimC;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance = min(totalEmissiveRadiance, vec3(.5)) + rimC * pow(clamp(1. - abs(dot(normal, normalize(vViewPosition))), 0., 1.), 3.) * .45;');
      };
      add(gd.geo, gm).scale.setScalar(24); t.guardianMat = gm;
      // The shield wraps the whole model, which is far bigger than the old core.
      t.shieldMesh = add(GEO.shield, new THREE.MeshBasicMaterial({ color: light, wireframe: true, transparent: true, opacity: 0.16 }));
      t.shieldMesh.scale.setScalar(3.1);
    }
    else if (kind === 'core') {
      add(GEO.coreBody, lit);
      for (let i = 0; i < 8; i++) { const m = add(GEO.petal, i % 2 ? mat : new THREE.MeshStandardMaterial({ color: this.pal[2], emissive: this.pal[2], emissiveIntensity: 0.9 })); m.scale.setScalar(2.3); m.rotation.z = i / 8 * Math.PI * 2; }
      t.shieldMesh = add(GEO.shield, new THREE.MeshBasicMaterial({ color: light, wireframe: true, transparent: true, opacity: 0.45 }));
    }
    if (t.type === 'big') {
      g.scale.setScalar(1.7);
      t.moons = Array.from({ length: t.hp }, () => add(GEO.moon, lit));
    }
    if (t.type === 'petal') g.scale.setScalar(1.15);
    t.mesh = g; t.mat = t.guardianMat || mat; t.age = 0; g.scale.multiplyScalar(0.001); t.scale = t.type === 'big' ? 1.7 : t.type === 'petal' ? 1.15 : 1;
    this.scene.add(g);
  }
  removeTarget(t) {
    if (!t.mesh) return;
    this.scene.remove(t.mesh);
    t.mesh.traverse(o => o.material?.dispose()); t.mesh = null;
  }

  // The tunnel winds. Far away it swings wide; near the camera it straightens out, so the
  // things you aim at stay where they appear and only the scenery ahead keeps moving.
  bend(z) {
    const d = Math.min(1, Math.max(0, (CAM_Z - z) / 150)), a = d * d * this.bendK, t = this.t; // zero behind the camera
    return [Math.sin(t * 0.21 + z * 0.017) * 16 * a + Math.sin(t * 0.07) * 4 * a, Math.cos(t * 0.16 + z * 0.013) * 9 * a];
  }
  // A target's place in the world. Each target keeps the basis of the view it spawned in:
  // f points from you towards where it came from, r and u spread the wave across that view.
  // Depth counts down from the spawn distance; targets from the walls start closer (the wall
  // is near) and those from behind a bit closer too. Side targets also slide back past you
  // with the ride (fz), which is what makes them feel like they are beside you.
  pos(t) {
    const b = t.basis || AHEAD, d = (CAM_Z - t.z) * b.k;
    // Targets keep to their own paths, even in Tidal's current (Hayden, Dec 15: movement has to stay consistent
    // to follow). Lock-on reads this same position, so aiming always matches what you see.
    // A target bursting out of the lava (Ember) is drawn below its path until it has risen into place.
    const tx = t.x * SX, ty = t.y * SY - (t.erupt ? eruptDrop(t.erupt) : 0);
    const x = b.f[0] * d + b.r[0] * tx + b.u[0] * ty;
    const y = b.f[1] * d + b.r[1] * tx + b.u[1] * ty;
    const z = CAM_Z + b.f[2] * d + b.r[2] * tx + b.u[2] * ty + (t.fz || 0);
    const [bx, by] = this.bend(z);
    return this.v.set(x + bx, y + by, z);
  }
  // The basis for a view: used when a target spawns, so it belongs to the view you are turning to.
  basis(name) {
    const v = VIEWS[name] || VIEWS.ahead, f = viewDir(v);
    const fv = new THREE.Vector3(...f), rv = new THREE.Vector3().crossVectors(fv, new THREE.Vector3(0, 1, 0)).normalize(), uv = new THREE.Vector3().crossVectors(rv, fv);
    const side = Math.abs(f[0]), back = Math.max(0, f[2]);
    return { f, r: rv.toArray(), u: uv.toArray(), k: 1 - 0.55 * side - 0.4 * back, side };
  }

  // Where a target is from the camera's own point of view (x right, y up, -z ahead), for the edge arrows.
  inView(t) { return this.pos(t).clone().applyMatrix4(this.camera.matrixWorldInverse); }

  // Screen position and on-screen radius in CSS pixels, for lock-on.
  screen(t) {
    const p = this.pos(t).clone(), d = p.distanceTo(this.camera.position);
    p.project(this.camera);
    const r = RADIUS[t.type] / (d * Math.tan(this.camera.fov * Math.PI / 360)) * this.H / 2;
    return { x: (p.x + 1) / 2 * this.W, y: (1 - p.y) / 2 * this.H, r, front: p.z < 1 };
  }

  burst(t, n, color) {
    const at = this.pos(t), c = color || this.colorOf(t);
    for (let i = 0; i < n; i++) {
      const p = this.parts[this.pNext]; this.pNext = (this.pNext + 1) % PARTS;
      p.l = 0.6 + Math.random() * 0.6; p.c.copy(c);
      p.v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 12);
      p.x = at.x; p.y = at.y; p.z = at.z;
    }
  }

  // A kill: n pieces of the target fly apart and a ring opens to size. Bigger targets throw more and bigger pieces.
  shatter(t, n, size) {
    const at = this.pos(t).clone(), c = this.colorOf(t), tint = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const k = this.cNext, o = this.chunks[k]; this.cNext = (k + 1) % CHUNKS;
      o.l = o.l0 = 0.55 + Math.random() * 0.5; o.s = (0.5 + Math.random() * 0.9) * Math.min(2.2, Math.max(1, size / 5)); o.w = 6 + Math.random() * 10;
      o.v.set(Math.random() - 0.5, Math.random() - 0.5, (Math.random() - 0.5) * 0.7).normalize().multiplyScalar(7 + Math.random() * 13);
      // Pieces start on the target's surface rather than all at its middle, and carry some of its speed.
      o.p.copy(at).addScaledVector(o.v, 0.05); o.v.z += 6; o.r.set(Math.random() * 6, Math.random() * 6, 0);
      // Unlit pieces in three brightnesses read as facets catching the light.
      this.chunkMesh.setColorAt(k, tint.copy(c).lerp(this.pal[3], [0, 0.35, 0.75][i % 3]));
    }
    this.chunkMesh.instanceColor.needsUpdate = true;
    this.ring(at, c, size);
  }
  ring(at, c, size, life = 0.45) {
    const m = this.rings[this.rNext]; this.rNext = (this.rNext + 1) % RINGS;
    m.position.copy(at); m.material.color.copy(c); m.l = m.l0 = life; m.size = size; m.visible = true;
  }
  // The blast that opens a Crescendo: three rings rolling out from in front of you.
  blast() {
    const f = this.camera.getWorldDirection(new THREE.Vector3());
    [0, 1, 2].forEach(i => this.ring(this.camera.position.clone().addScaledVector(f, 26 + i * 12), this.pal[[3, 2, 1][i]], 30 + i * 10, 0.7 + i * 0.2));
  }
  moveDebris(dt) {
    const d = this.chunkDummy; let any = false;
    for (let i = 0; i < CHUNKS; i++) {
      const o = this.chunks[i]; if (o.l <= 0) continue;
      any = true; o.l -= dt; o.v.multiplyScalar(1 - dt * 1.2); o.v.y -= dt * 9; o.p.addScaledVector(o.v, dt); o.r.x += o.w * dt; o.r.y += o.w * 0.7 * dt;
      d.position.copy(o.p); d.rotation.copy(o.r); d.scale.setScalar(Math.max(0, o.l / o.l0) ** 0.6 * o.s); d.updateMatrix(); this.chunkMesh.setMatrixAt(i, d.matrix);
    }
    if (any) this.chunkMesh.instanceMatrix.needsUpdate = true;
    for (const m of this.rings) {
      if (!m.visible) continue;
      m.l -= dt; if (m.l <= 0) { m.visible = false; continue; }
      // Fast out, slow to stop, like a shock through air.
      const k = 1 - m.l / m.l0; m.scale.setScalar(m.size * (1 - (1 - k) ** 3) + 0.01); m.quaternion.copy(this.camera.quaternion); m.material.opacity = (1 - k) ** 1.5 * 0.8;
    }
  }

  // The camera turns to face where the wave is coming from: a wall, the ceiling, or all the
  // way round to look behind. The turn is eased over about two seconds and always takes the
  // short way round. It banks into the turn and into the bend ahead, and leans a little
  // towards the pointer, and turns further when the aim is pushed to an edge (src/steer.js).
  // Aiming is done through this same camera, so it always matches.
  moveCamera(dt, view, pulse) {
    const v = VIEWS[view.view] || VIEWS.ahead, e = Math.min(1, dt * 1.4);
    const c = this.cam || (this.cam = { yaw: 0, pitch: 0, roll: 0 });
    const dy = turn(c.yaw, v.yaw);
    c.yaw += dy * e; c.pitch += (v.pitch - c.pitch) * e;
    c.roll += (-dy * 0.3 - c.roll) * Math.min(1, dt * 2);
    // Edge steering: with the aim pushed out to an edge, the camera turns further that way on
    // top of the wave's view. The ride itself never changes; it eases back once the aim leaves.
    // Hayden (Dec 15): the camera drifting made enemies hard to follow, so it never turns while you hold to lock,
    // and no longer leans after the pointer; it only turns when you deliberately push an empty aim to the edge.
    const on = view.steer && view.pointer.in && !view.pointer.down;
    this.steerOff = steer(this.steerOff || {}, on ? aimFrom(view.pointer.x, view.pointer.y, this.W, this.H) : null, dt);
    // In a wave from the left or right, pan along with its enemies as the ride carries them past (steer.js).
    this.panBy = this.pan(dt, v, view);
    const so = this.steerOff, d = { yaw: c.yaw + this.panBy + so.yaw, pitch: c.pitch + so.pitch };
    const px = 0, py = 0;
    this.look.x += (px - this.look.x) * Math.min(1, dt * 3); this.look.y += (py - this.look.y) * Math.min(1, dt * 3);
    const f = new THREE.Vector3(...viewDir(d)), r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, f);
    const ahead = Math.max(0, Math.cos(d.yaw)), [lx, ly] = this.bend(-60), [nx] = this.bend(-20);
    // In water (Tidal) the camera bobs and drifts slowly, as if hanging in a current.
    const bob = (this.bob || 0) * 0.4, bt = this.t;
    // In the volcano (Ember) the ground shakes on every beat, hardest right on it. It follows the light-pulse
    // setting, so a player who turns the pulse off also gets a still camera.
    const sk = (this.sense?.shake || 0) * (this.pulseK / 0.35) * Math.exp(-(view.phase || 0) * 9) * 0.35;
    // In the goo (Opal) the camera bounces like jelly on each beat: a quick dip that wobbles back.
    const jl = (this.sense?.jelly || 0) * (this.pulseK / 0.35) * Math.sin((view.phase || 0) * Math.PI * 4) * Math.exp(-(view.phase || 0) * 3) * 0.3;
    const cp = new THREE.Vector3(Math.sin(bt * 0.37) * 0.3 * bob + Math.sin(bt * 71) * sk, pulse * 0.03 + Math.sin(bt * 0.6) * 0.35 * bob + Math.sin(bt * 57 + 1) * sk - jl, CAM_Z).addScaledVector(r, this.look.x * 0.8).addScaledVector(u, -this.look.y * 0.5);
    // The slow drift (steer.js) moves where the camera is but not what it looks at. It eases almost to a stop while
    // you hold to lock, and film shots go without it to keep their framing.
    const held = view.steer && view.pointer.down ? DRIFT_HELD : 1;
    this.driftV = (this.driftV ?? 1) + (held - (this.driftV ?? 1)) * Math.min(1, dt * 5); this.driftT = (this.driftT || 0) + dt * this.driftV;
    const dr = driftAt(this.driftT, this.shot || this.calm ? 0 : 1);
    const tgt = cp.clone().addScaledVector(f, DRIFT.PIVOT).addScaledVector(r, this.look.x * 2).addScaledVector(u, -this.look.y * 1.2);
    tgt.x += lx * 0.12 * ahead; tgt.y += ly * 0.12 * ahead;
    cp.addScaledVector(r, dr.x).addScaledVector(u, dr.y);
    this.camera.position.copy(cp); this.camera.lookAt(tgt);
    this.camera.rotateZ(c.roll - (lx - nx) * 0.012 * ahead + Math.sin(this.t * 0.45) * 0.025 * (this.bob || 0) + dr.roll);
    this.camera.updateMatrixWorld();
    if (this.shot) this.shotCamera(view);
    // Shots leave from just below the view, wherever the camera is facing.
    this.origin.set(0, -2.9, -4.8).applyMatrix4(this.camera.matrixWorld);
    this.emitter.position.copy(this.origin); this.emitter.quaternion.copy(this.camera.quaternion); this.emitter.rotateX(-Math.PI / 2);
  }

  // The pan for this frame, in radians added to the wave's own direction. Right is positive, so a left wave pans negative.
  pan(dt, v, view) {
    const f = viewDir(v), side = Math.abs(f[0]) > 0.5 ? Math.sign(f[0]) : 0, list = [];
    // Film shots keep the framing they were made with.
    if (side && !this.shot) for (const t of view.targets) {
      // Only this wave's own enemies count: stragglers from the last one came from another side.
      if (t.dead || t.gone || !t.basis || t.type === 'seed' || t.basis.f[0] * f[0] + t.basis.f[2] * f[2] < 0.9) continue;
      const p = this.pos(t), x = p.x, z = p.z - CAM_Z, far = Math.hypot(x, z);
      list.push({ off: turn(v.yaw, Math.atan2(x, -z)) * side, w: 0.3 + Math.max(0, 1 - far / 60) });
    }
    // The pan keeps its sign apart from its size, so when the next wave turns the other way it eases back first.
    const now = this.panBy || 0, s = side || Math.sign(now) || 1;
    return panStep(now * s, panFor(list), dt, view.steer && view.pointer.down && side) * s;
  }

  // A trailer shot (#record with a shot name): a slow film-style camera move laid over the ride
  // camera and eased across the take. Aiming goes through the same camera, so the autopilot
  // still locks what the shot shows. Lenses are a little longer than the game's 60 degrees,
  // because a tighter view reads as cinematic and makes the worlds feel bigger.
  shotCamera(view) {
    const s = this.shot, cam = this.camera;
    const k = Math.min(1, Math.max(0, (view.t - s.t0) / s.len)), e = k * k * (3 - 2 * k);
    const f = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    cam.getWorldDirection(f); const r = new THREE.Vector3().crossVectors(f, up).normalize();
    let fov = 48;
    if (s.name === 'push') { cam.position.addScaledVector(f, -8 + 10 * e); fov = 52 - 10 * e; }
    else if (s.name === 'drift') { cam.position.addScaledVector(r, -3.5 + 7 * e).addScaledVector(up, -0.8); cam.rotateY(0.1 - 0.2 * e); cam.rotateZ(0.04 - 0.08 * e); }
    else if (s.name === 'low') { cam.position.addScaledVector(up, -2.6 + 1.2 * e).addScaledVector(f, -3); cam.rotateX(0.16 - 0.06 * e); fov = 44; }
    else if (s.name === 'rise') { cam.position.addScaledVector(up, -3 + 4.5 * e); cam.rotateX(0.2 - 0.32 * e); fov = 46; }
    else if (s.name === 'reveal' || s.name === 'orbit') {
      // Find the guardian and frame it: the reveal tilts up from the floor to its face, the
      // orbit swings slowly round it.
      const core = view.targets.find(t => t.type === 'core');
      if (core) {
        const b = this.pos(core).clone(), back = cam.position.clone().sub(b);
        if (s.name === 'orbit') back.applyAxisAngle(up, -0.45 + 0.9 * e).multiplyScalar(0.62);
        else back.multiplyScalar(0.9 - 0.25 * e);
        cam.position.copy(b).add(back); cam.lookAt(b);
        if (s.name === 'reveal') cam.rotateX(-0.55 * (1 - e));
      }
      fov = s.name === 'orbit' ? 42 : 40;
    }
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  // view: { phase, targets, shots, locks, now, pointer:{x,y,in}, flash }
  frame(dt, view) {
    // A soft swell on each beat instead of a sharp spike, scaled by the player's setting.
    this.t = view.t; this.power += ((view.power ? 1 : 0) - this.power) * Math.min(1, dt * 3);
    const pulse = ((0.5 + 0.5 * Math.cos(view.phase * Math.PI * 2)) ** 2) * this.pulseK, speed = view.speed;
    // The background breathes slowly between the world's dark and a hint of its main colour,
    // over about 25 seconds, so it moves without ever flashing.
    this.bg.copy(this.pal[0]).lerp(this.pal[1], 0.05 + 0.05 * Math.sin(view.t * 0.25));
    // During a guardian fight the sky and fog shift towards its rage colour, more each phase.
    if (this.arena) { this.arena.update(dt, pulse); this.arena.tint(this.bg); }
    this.env.background.copy(this.bg); this.env.fog.color.copy(this.bg); this.scene.fog.color.copy(this.bg);
    const ctx = { t: view.t, speed, pulse, bend: z => this.bend(z) };
    this.realm.update(dt, ctx); this.life?.update(dt, ctx);
    // Fog and winding ease towards what the realm wants, so a portal never snaps them.
    this.bendK += (this.realm.bend - this.bendK) * Math.min(1, dt * 0.8);
    this.env.fog.density += (this.realm.fog - this.env.fog.density) * Math.min(1, dt * 1.5);
    this.scene.fog.density = this.env.fog.density * FOG_K;
    for (let i = 0; i < STREAKS; i++) {
      let s = this.streaks[i];
      if (this.rain) {
        // Rain falls fast and only drifts towards you slowly, as a short slanted line.
        s.z += dt * speed * 8; s.y -= dt * 45;
        if (s.z > CAM_Z + BEHIND || s.y < -20) { s = this.streaks[i] = this.newStreak(true); s.y = 18 + Math.random() * 6; }
        const [ax, ay] = this.bend(s.z);
        this.streakPos.set([s.x + ax, s.y + ay, s.z, s.x + ax + 0.25, s.y + ay + 1.6, s.z], i * 6);
        continue;
      }
      s.z += dt * speed * (60 + 90 * this.power); if (s.z > CAM_Z + BEHIND) s = this.streaks[i] = this.newStreak(false);
      const z2 = s.z - 1.5 - speed * 2 - 6 * this.power, [ax, ay] = this.bend(s.z), [cx, cy] = this.bend(z2);
      this.streakPos.set([s.x + ax, s.y + ay, s.z, s.x + cx, s.y + cy, z2], i * 6);
    }
    this.moveDebris(dt);
    this.streakMat.opacity = this.rain ? 0.22 + 0.06 * pulse : 0.35 + 0.15 * pulse;
    this.streakMesh.geometry.attributes.position.needsUpdate = true;
    if (this.snow.visible) {
      // Sea snow drifts in slowly, sinks and sways; when it passes you it starts again far off.
      for (let i = 0; i < STREAKS; i++) {
        let s = this.flakes[i]; s.z += dt * speed * (this.petals ? 10 : 7); s.y += dt * (this.rising ? 1.6 : this.petals ? -0.9 : -0.4); if (s.z > CAM_Z + BEHIND || s.y < -20 || s.y > 22) s = this.flakes[i] = this.newStreak(false);
        const [ax, ay] = this.bend(s.z), sway = this.petals ? Math.sin(view.t * 0.9 + i) * 1.6 + Math.sin(view.t * 0.23) * 3 : Math.sin(view.t * 0.4 + i) * 0.6;
        this.snowPos.set([s.x + ax + sway, s.y + ay, s.z], i * 3);
      }
      this.snow.geometry.attributes.position.needsUpdate = true;
    }

    this.moveCamera(dt, view, pulse);

    for (const t of view.targets) {
      if (!t.mesh) continue;
      t.age += dt;
      const g = t.mesh, grow = Math.min(1, t.age / 0.35);
      g.position.copy(this.pos(t)); g.rotation.set(t.rot * 0.6, t.rot, t.type === 'shard' ? 0 : t.rot * 0.3);
      // A guardian model faces you and only sways, because its back was never painted.
      if (t.guardianMat) g.rotation.set(Math.sin(t.age * 0.5) * 0.08, Math.sin(t.age * 0.37) * 0.25, Math.sin(t.age * 0.29) * 0.05);
      g.scale.setScalar(t.scale * grow * (1 + pulse * 0.05));
      // In Opal a hit squishes a target like jelly: flattened, then wobbling back into shape.
      if (this.sense?.squish && t.hitFlash > 0) { const w = Math.sin((1 - t.hitFlash) * 18) * t.hitFlash * 0.35; g.scale.x *= 1 + w; g.scale.y *= 1 - w; }
      t.mat.emissiveIntensity = (t.guardianMat ? 0.6 + pulse * 0.1 : 0.85 + pulse * 0.3) + (t.hitFlash || 0) * 0.8;
      // An enemy about to fire flickers brighter as it nears its firing range, so the shot is never a surprise.
      if (t.fire && !t.fired && t.z > -80) t.mat.emissiveIntensity += (0.5 + 0.5 * Math.sin(t.age * 20)) * 1.2; t.hitFlash = Math.max(0, (t.hitFlash || 0) - dt * 4);
      if (t.tent) t.tent.forEach((m, i) => { m.rotation.z = Math.sin(view.t * 5 + i) * 0.35; });
      if (t.moons) t.moons.forEach((m, i) => { m.visible = i < t.hp; const a = view.t * 2 + i * 2.1; m.position.set(Math.cos(a) * 1.25, Math.sin(a) * 1.25, 0); });
      // A strobe shows only as a faint outline while it is shut; a frost shell's cage goes once it is cracked.
      if (t.sig === 'blinker') g.scale.multiplyScalar(t.hide ? 0.55 : 1.1);
      if (t.cage) t.cage.visible = t.hp > 1;
      if (t.type === 'node' && t.cage) t.cage.rotation.set(view.t * 0.7, view.t * 1.1, 0);
      // A stunned guardian reels: it tips side to side and its glow dims, so the opening reads at a glance.
      if (t.stunned) { g.rotation.z += Math.sin(t.age * 7) * 0.25; t.mat.emissiveIntensity *= 0.5; }
      // A goo drop stays upright (it is a drop, it falls) and squashes flat as it lands on the beat.
      if (t.sig === 'drop') { const q = t.sq || 1; g.rotation.set(0, Math.sin(t.age * 1.3) * 0.4, 0); g.scale.x /= Math.sqrt(q); g.scale.z /= Math.sqrt(q); g.scale.y *= q; }
      // The newer enemies: a puffer swells on the beat, an umbrella folds shut, a shut firewall brick sits small
      // behind its front pair, and the upright ones (icicle, umbrella, gummies, dancers) don't tumble.
      if (t.spikes) { const k = t.puffed ? 1.35 : 0.85; t.body.scale.setScalar(k); t.spikes.scale.setScalar(k); }
      if (t.canopy) t.canopy.scale.set(t.hide ? 0.4 : 1.3, t.hide ? 2 : 1.3, t.hide ? 0.4 : 1.3);
      if (t.sig === 'firewall' && t.hide) g.scale.multiplyScalar(0.7);
      if (t.sig === 'snowflake') g.rotation.set(0, 0, t.age * 0.8);
      if (t.sig === 'icicle' || t.sig === 'umbrella' || t.sig === 'dancers' || t.sig === 'gummy') g.rotation.set(0, Math.sin(t.age * 1.1) * 0.3, t.sig === 'dancers' ? Math.sin(t.age * 6) * 0.2 : 0);
      if (t.sig === 'gummy') { g.scale.x *= 1.25; g.scale.y *= 0.8; }
      if (t.shieldMesh) { t.shieldMesh.visible = !!t.shield; t.shieldMesh.rotation.y = view.t * 0.6; }
    }

    let used = 0;
    for (const t of view.targets) {
      if (!t.pend || !t.mesh || used >= RETICLES) continue;
      const r = this.reticles[used++], s = RADIUS[t.type] * 1.45 * (t.type === 'big' ? 1.2 : 1);
      r.visible = true; r.position.copy(this.pos(t)); r.quaternion.copy(this.camera.quaternion); r.scale.setScalar(s);
      const rk = this.sense?.reticle;
      if (rk === 'bubble') r.scale.multiplyScalar(1 + Math.sin(view.t * 6 + used) * 0.06);
      else if (rk === 'leaf') r.rotation.z = 0.6 + Math.sin(view.t * 2 + used) * 0.25;
      else if (rk === 'flake') r.rotation.z = view.t * 0.6;
      else if (rk === 'star') r.rotation.z = Math.sin(view.t * 1.5 + used) * 0.2;
      else if (rk === 'lantern') r.rotation.z = Math.sin(view.t * 2.2 + used) * 0.12;
      else if (rk === 'glitch') { r.rotation.z = 0; if (Math.random() < 0.08) r.position.x += (Math.random() - 0.5) * 0.4; }
      else if (rk === 'drop') { const w = Math.sin(view.t * 9 + used) * 0.07; r.scale.x *= 1 + w; r.scale.y *= 1 - w; r.rotation.z = 0; }
      else if (rk === 'flame') { r.rotation.z = Math.sin(view.t * 7 + used * 2) * 0.08; r.scale.y *= 1 + Math.sin(view.t * 11 + used) * 0.06; }
      else r.rotation.z = view.t * 3;
      // A fresh lock snaps in: the ring starts wide and faint and closes onto the target in a fifth of a second.
      const k = Math.min(1, Math.max(0, ((view.now ?? 0) - (t.ll ?? -9)) / 0.2)), snap = (1 - k) ** 2;
      r.scale.multiplyScalar(1 + snap * 0.9);
      // The ornament turns against the ring, except where it hangs from the ring (lantern tassel, falling bead) or must stay square (glitch).
      r.acc.rotation.z = rk === 'lantern' || rk === 'drop' || rk === 'glitch' ? 0 : -view.t * 1.6 - r.rotation.z;
      r.acc.scale.setScalar(1 + Math.max(0, 1 - (view.phase ?? 1)) ** 4 * 0.25);
      r.material.opacity = 0.9 * (0.35 + 0.65 * k);
    }
    for (let i = used; i < RETICLES; i++) this.reticles[i].visible = false;
    // Orbit draws the constellation you are making: each locked target joined to the one locked before it.
    if (this.sense?.constellation) {
      const lit = view.targets.filter(t => t.pend && t.mesh).sort((a, b) => a.ll - b.ll);
      this.conPos.fill(0);
      for (let i = 1; i < lit.length && i < RETICLES; i++) { const a = this.pos(lit[i - 1]).clone(), b = this.pos(lit[i]); this.conPos.set([a.x, a.y, a.z, b.x, b.y, b.z], (i - 1) * 6); }
      this.conLines.visible = lit.length > 1; this.conLines.geometry.attributes.position.needsUpdate = true;
    } else this.conLines.visible = false;

    this.trailPos.fill(0);
    view.shots.forEach((s, k) => {
      if (k >= SHOTS) return;
      if (s.target.mesh) s.end = this.pos(s.target).clone();
      const end = s.end || this.origin, p = Math.min(1, Math.max(0, (view.now - s.t0) / Math.max(0.01, s.t - s.t0)));
      // A chain jump starts from the enemy it just hit, in a low, tight arc, instead of from below the view.
      const from = s.from || this.origin, bow = s.from ? 0.25 : 1;
      const mid = this.v.copy(from).lerp(end, 0.5); mid.x += s.side * 6 * bow; mid.y += 2.5 * bow; const cx = mid.x, cy = mid.y, cz = mid.z;
      const at = u => { const a = (1 - u) ** 2, b = 2 * u * (1 - u), c = u * u; return [a * from.x + b * cx + c * end.x, a * from.y + b * cy + c * end.y, a * from.z + b * cz + c * end.z]; };
      for (let j = 0; j < TRAIL; j++) {
        const u0 = Math.max(0, p - 0.3 + 0.3 * j / TRAIL), u1 = Math.max(0, p - 0.3 + 0.3 * (j + 1) / TRAIL);
        this.trailPos.set([...at(u0), ...at(u1)], (k * TRAIL + j) * 6);
      }
      const h = this.heads[k]; h.visible = true; h.position.set(...at(p));
      // A bubble wobbles on its way instead of flying straight.
      if (this.sense?.shot === 'seed') h.rotation.set(view.t * 7 + k, view.t * 5, 0);
      else if (this.sense?.shot === 'shard') { h.lookAt(end); h.rotateZ(view.t * 9 + k); }
      else if (this.sense?.shot === 'star') { h.quaternion.copy(this.camera.quaternion); h.rotateZ(view.t * 6 + k); }
      else if (this.sense?.shot === 'lantern') h.rotation.set(0, 0, Math.sin(view.t * 8 + k) * 0.35);
      else if (this.sense?.shot === 'ember') h.rotation.set(view.t * 6 + k, view.t * 4, 0);
      else if (this.sense?.shot === 'packet') { h.rotation.set(0, 0, 0); h.position.x += Math.round(Math.sin(view.t * 40 + k)) * 0.12; }
      else if (this.sense?.shot === 'drop') { h.quaternion.copy(this.camera.quaternion); h.rotateX(Math.PI); h.scale.set(1 + Math.sin(view.t * 18 + k) * 0.15, 1 - Math.sin(view.t * 18 + k) * 0.15, 1); }
      if (!this.trails.visible) { h.scale.setScalar(0.5 + 1.2 * p); h.position.x += Math.sin(p * 14 + k) * 0.35 * (1 - p); h.position.y += Math.cos(p * 11 + k) * 0.25 * (1 - p); }
    });
    for (let k = view.shots.length; k < SHOTS; k++) this.heads[k].visible = false;
    this.trails.geometry.attributes.position.needsUpdate = true;

    for (let i = 0; i < PARTS; i++) {
      const p = this.parts[i], o = i * 3;
      if (p.l <= 0) { this.pCol[o] = this.pCol[o + 1] = this.pCol[o + 2] = 0; continue; }
      p.l -= dt * 1.3; p.v.multiplyScalar(0.97); p.x += p.v.x * dt; p.y += p.v.y * dt; p.z += p.v.z * dt;
      this.pPos[o] = p.x; this.pPos[o + 1] = p.y; this.pPos[o + 2] = p.z;
      const k = Math.max(0, p.l); this.pCol[o] = p.c.r * k; this.pCol[o + 1] = p.c.g * k; this.pCol[o + 2] = p.c.b * k;
    }
    this.points.geometry.attributes.color.needsUpdate = true; this.points.geometry.attributes.position.needsUpdate = true;

    this.emitter.rotation.z = view.t * 2; this.emitter.scale.setScalar(1 + pulse * 0.2);

    // Getting hit no longer brightens the whole screen; the page shows a soft red edge instead.
    this.bloom.strength = 0.45 + pulse * 0.15 + view.flash * 0.1 * this.pulseK;
    // A bright realm (Opal's daylight goo) raises the bloom threshold, so its sky doesn't haze the whole
    // screen and only the targets glow. It eases, so a portal between realms never snaps the glow.
    this.bloom.threshold += ((this.realm.glare || 0.3) - this.bloom.threshold) * Math.min(1, dt * 1.5);
    // A daylight realm also keeps more of its colour: draining a pastel sky makes it a flat grey.
    const du = this.envDim.uniforms, ek = Math.min(1, dt * 1.5);
    
    // In a Crescendo the world comes up in colour and light; it eases, so it never flashes. A realm with its own dim (Opal's
    // daylight) is already as bright as it can be with the enemies still readable, so it stays as it is.
    const lift = this.realm.dim ? 0 : this.power;
    du.k.value += ((this.realm.dim?.[0] ?? ENV_DIM) * (1 + 0.3 * lift) - du.k.value) * ek; du.sat.value += ((this.realm.dim?.[1] ?? ENV_SAT) + 0.45 * lift - du.sat.value) * ek;
    this.renderer.toneMappingExposure = 0.95;
    if (this.portal) {
      const P = this.portal; P.d -= dt * 85 * Math.max(0.8, speed);
      this.next.update(dt, ctx);
      this.nextScene.background = this.bg; this.nextScene.fog.color.copy(this.bg); this.nextScene.fog.density = this.next.fog;
      const g = this.portalGroup; g.position.set(0, 0, CAM_Z).addScaledVector(P.f, Math.max(0.5, P.d));
      g.lookAt(this.camera.position); this.portalRim.rotation.z = view.t * 0.6; this.portalInner.rotation.z = -view.t * 1.1;
      this.portalMat.uniforms.time.value = view.t;
      this.renderer.setRenderTarget(this.rt); this.renderer.render(this.nextScene, this.camera); this.renderer.setRenderTarget(null);
      if (P.d <= 1.5) {
        // Through the portal: the new realm becomes the world.
        this.env.remove(this.realm.group); this.realm.dispose();
        this.nextScene.remove(this.next.group); this.realm = this.next; this.env.add(this.realm.group);
        this.next = null; this.portal = null; g.visible = false;
      }
    }
    // A recording's warm-up runs the game without drawing, to get to the good part quickly.
    if (!view.noRender) this.composer.render(dt);
  }
}
