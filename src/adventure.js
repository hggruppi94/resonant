// Soft play: the adventure and creative modes. Instead of riding the tunnel, you move a small spirit
// freely round one world's island (Hayden: no automated movement here), with a camera that follows
// behind it. Everything still happens on the beat. Adventure: find the eight lights to wake the world's guardian, and
// calm the drifting creatures with the same hold-and-release volley as the ride (a bump costs a heart,
// and losing them all only floats you home). Creative: nothing can hurt you, and every stone you drop
// on the island joins a looping tune, like a giant turntable sequencer.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SCALES } from './stages.js';
import { SOFT, MAX_LOCKS, scatter, moveDir, keepOn, stoneNote, bump, softLayer, seeded, sixteenth, nextSixteenth, volleyDegrees, shardGlow, secretSong } from './rules.js';
import { WORLD_ART, propMesh, backdrop } from './art.js';

// The guardian floats high over the middle, above the camera, so its model never hangs in your way.
const TURN = 1.8, HOVER = 2.4, PARTS = 900, LOCK_R = 30, GY = 24;
const GEO = {
  spirit: new THREE.IcosahedronGeometry(0.55, 3),
  shell: new THREE.IcosahedronGeometry(1, 2),
  halo: new THREE.TorusGeometry(1.15, 0.07, 8, 40),
  light: new THREE.OctahedronGeometry(1.2),
  beam: new THREE.CylinderGeometry(0.35, 0.35, 60, 8, 1, true).translate(0, 30, 0),
  bloom: new THREE.IcosahedronGeometry(0.7, 1),
  stem: new THREE.CylinderGeometry(0.06, 0.06, 1, 5).translate(0, 0.5, 0),
  body: new THREE.IcosahedronGeometry(1.3, 1),
  spike: new THREE.ConeGeometry(0.28, 1.1, 5).translate(0, 1.4, 0),
  eye: new THREE.SphereGeometry(0.32, 10, 8),
  ring: new THREE.RingGeometry(1, 1.16, 4),
  dot: new THREE.SphereGeometry(0.3, 10, 8),
  stone: new THREE.CylinderGeometry(0.7, 0.9, 1, 6).translate(0, 0.5, 0),
  core: new THREE.IcosahedronGeometry(1, 2),
  echo: new THREE.OctahedronGeometry(0.9).scale(0.55, 1.5, 0.55),
};
// Which worlds' hidden songs have been found, kept between visits so a secret form stays earned.
export const SECRET_KEY = 'resonant-secrets';
export function secretsFound() { try { return JSON.parse(localStorage.getItem(SECRET_KEY)) || []; } catch { return []; } }
function saveSecret(id) { try { localStorage.setItem(SECRET_KEY, JSON.stringify([...new Set([...secretsFound(), id])])); } catch { /* private mode */ } }

export class Adventure {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0x000000, 0.006);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1600);
    // The same rendering rules as the ride: antialiasing in the composer's target, bloom before output.
    // Bloom is kept softer here than on the ride, because the whole island is in view and it glares.
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.5, 0.35); this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1.1); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.2); this.sun.position.set(30, 60, 20); this.scene.add(this.sun);
    this.glow = new THREE.PointLight(0xffffff, 60, 30, 2); this.scene.add(this.glow);

    this.pPos = new Float32Array(PARTS * 3); this.pCol = new Float32Array(PARTS * 3);
    this.parts = Array.from({ length: PARTS }, () => ({ l: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Color() })); this.pNext = 0;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.points = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.35, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.points.frustumCulled = false; this.scene.add(this.points);

    this.group = null; this.W = 1; this.H = 1; this.v = new THREE.Vector3(); this.on = false;
  }

  resize(w, h) {
    this.W = Math.max(1, w); this.H = Math.max(1, h);
    this.composer.setSize(this.W, this.H);
    const aspect = this.W / this.H; this.camera.aspect = aspect;
    // On a tall phone screen the view widens, so the spirit's sideways room stays in shot.
    this.camera.fov = aspect < 1 ? 2 * Math.atan(Math.tan(31 * Math.PI / 180) / Math.max(0.55, aspect) * 0.8) * 180 / Math.PI : 62;
    this.camera.updateProjectionMatrix();
  }

  // Builds one world's island and puts the spirit at its edge, facing the middle.
  enter(stage, mode, music) {
    this.exit();
    this.stage = stage; this.mode = mode; this.music = music; this.on = true;
    const pal = this.pal = stage.palette.map(c => new THREE.Color(c)), R = SOFT.R;
    this.scene.background = pal[0].clone(); this.scene.fog.color.copy(pal[0]);
    this.hemi.color.copy(pal[3]); this.hemi.groundColor.copy(pal[0]); this.glow.color.copy(pal[3]);
    const g = this.group = new THREE.Group(); this.scene.add(g);
    const rand = seeded([...stage.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));

    // The island: a wide disc with the turntable's rings and sixteen spokes drawn on it. In creative
    // mode they are brighter, because they are the grid your stones play on.
    const ground = new THREE.Mesh(new THREE.CylinderGeometry(R + 6, R + 14, 4, 96).translate(0, -2, 0),
      new THREE.MeshStandardMaterial({ color: pal[0].clone().lerp(pal[1], 0.22), roughness: 0.95 }));
    g.add(ground);
    const lines = [], grid = mode === 'creative' ? 0.5 : 0.16;
    for (let k = 1; k <= 4; k++) for (let i = 0; i < 96; i++) {
      const r = R * k / 4, a = i / 96 * Math.PI * 2, b = (i + 1) / 96 * Math.PI * 2;
      lines.push(Math.sin(a) * r, 0.05, -Math.cos(a) * r, Math.sin(b) * r, 0.05, -Math.cos(b) * r);
    }
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; lines.push(Math.sin(a) * 4, 0.05, -Math.cos(a) * 4, Math.sin(a) * R, 0.05, -Math.cos(a) * R); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: pal[1], transparent: true, opacity: grid })));

    // The spirit: a bright core in a soft shell with a halo. It is the brightest thing on screen.
    const sp = this.spirit = new THREE.Group(); g.add(sp);
    sp.add(new THREE.Mesh(GEO.spirit, new THREE.MeshBasicMaterial({ color: pal[3] })));
    this.shell = new THREE.Mesh(GEO.shell, new THREE.MeshBasicMaterial({ color: pal[1], transparent: true, opacity: 0.28, depthWrite: false })); sp.add(this.shell);
    this.halo = new THREE.Mesh(GEO.halo, new THREE.MeshBasicMaterial({ color: pal[2] })); sp.add(this.halo);

    // Eight lights, each with a tall beam so you can find them from across the island.
    const gold = new THREE.Color('#ffd54a');
    const lightMat = new THREE.MeshStandardMaterial({ color: gold, emissive: gold, emissiveIntensity: 1.1 });
    const beamMat = new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending });
    const middle = [{ x: 0, z: 0 }];
    this.lights = mode === 'creative' ? [] : scatter(rand, SOFT.LIGHTS, 18, R - 8, 22, middle).map(p => {
      const m = new THREE.Mesh(GEO.light, lightMat), y = 2.6 + rand() * 1.4; m.position.set(p.x, y, p.z); g.add(m);
      const beam = new THREE.Mesh(GEO.beam, beamMat); beam.position.set(p.x, 0, p.z); g.add(beam);
      return { m, beam, y, got: false };
    });

    // Echo shards (adventure only): no beam, out near the edge, and invisible until you are close.
    this.echoes = [];
    if (mode === 'adventure') {
      const lit = this.lights.map(l => ({ x: l.m.position.x, z: l.m.position.z }));
      scatter(rand, SOFT.SECRETS, R - 16, R - 3, 16, lit).forEach(p => {
        const m = new THREE.Mesh(GEO.echo, new THREE.MeshBasicMaterial({ color: pal[2], transparent: true, opacity: 0, depthWrite: false }));
        m.position.set(p.x, 1.8, p.z); g.add(m); this.echoes.push({ m, got: false });
      });
    }
    this.song = secretSong(stage.id); this.echoN = 0;
    // The secret form: three shards circling the spirit, kept once the world's hidden song is found.
    this.crown = new THREE.Group(); sp.add(this.crown);
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(GEO.echo, new THREE.MeshBasicMaterial({ color: pal[2] })); c.scale.setScalar(0.45); c.position.set(Math.cos(i * 2.09) * 1.6, 0.9, Math.sin(i * 2.09) * 1.6); this.crown.add(c); }
    this.crown.visible = secretsFound().includes(stage.id);

    // Note blossoms: fly through one and it sings its note on the next sixteenth.
    const L = SCALES[stage.scale].length;
    const bloomMats = [1, 2].map(i => new THREE.MeshStandardMaterial({ color: pal[i], emissive: pal[i], emissiveIntensity: 0.7 }));
    const stemMat = new THREE.MeshStandardMaterial({ color: pal[1].clone().multiplyScalar(0.5) });
    this.blossoms = [];
    this.addBlossom = (x, z, y = 1.4 + rand() * 2.6) => {
      const b = new THREE.Group(); b.position.set(x, 0, z); g.add(b);
      const stem = new THREE.Mesh(GEO.stem, stemMat); stem.scale.y = y; b.add(stem);
      const head = new THREE.Mesh(GEO.bloom, bloomMats[this.blossoms.length % 2]); head.position.y = y; b.add(head);
      this.blossoms.push({ g: b, head, y, deg: stoneNote(x, z, R, L).deg, cool: 0, pop: 0 });
    };
    if (mode !== 'creative') scatter(rand, 26, 10, R - 4, 9, this.lights.map(l => ({ x: l.m.position.x, z: l.m.position.z }))).forEach(p => this.addBlossom(p.x, p.z));

    // Creatures (adventure only) drift in slow loops and come closer when you are near. They are dark
    // bodies with a bright accent rim and eye, so they never blend into the island or its art.
    this.creatures = [];
    if (mode === 'adventure') {
      const bodyMat = new THREE.MeshStandardMaterial({ color: pal[0].clone().lerp(new THREE.Color(0), 0.4), emissive: pal[2], emissiveIntensity: 0.25, roughness: 0.6 });
      const spikeMat = new THREE.MeshStandardMaterial({ color: pal[2], emissive: pal[2], emissiveIntensity: 1 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: pal[3] });
      scatter(rand, 7, 20, R - 10, 16, middle).forEach((p, i) => {
        const c = new THREE.Group(); g.add(c);
        c.add(new THREE.Mesh(GEO.body, bodyMat));
        for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(GEO.spike, spikeMat); s.rotation.z = k / 6 * Math.PI * 2; c.add(s); }
        const eye = new THREE.Mesh(GEO.eye, eyeMat); eye.position.z = 1.15; c.add(eye);
        this.creatures.push({ g: c, cx: p.x, cz: p.z, a: rand() * 6, r: 6 + rand() * 8, y: HOVER + rand() * 1.5, sp: 0.25 + rand() * 0.2, dir: i % 2 ? 1 : -1, pend: 0, calm: false, ll: 0 });
      });
    }
    this.reticles = Array.from({ length: MAX_LOCKS }, () => { const m = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: pal[3], transparent: true, depthTest: false, fog: false })); m.renderOrder = 5; m.visible = false; g.add(m); return m; });
    const dotMat = new THREE.MeshBasicMaterial({ color: pal[2] });
    this.dots = Array.from({ length: MAX_LOCKS }, () => { const m = new THREE.Mesh(GEO.dot, dotMat); m.visible = false; g.add(m); return m; });

    // Creative stones: each one plays on its sixteenth every bar.
    this.stones = []; this.stoneMats = [1, 2, 3].map(i => new THREE.MeshStandardMaterial({ color: pal[i], emissive: pal[i], emissiveIntensity: 0.5 }));
    music.onStep = (s, t) => { for (const st of this.stones) if (st.step === s) { music.note(st.deg - 3, t); st.at = t; } };

    this.addArt();
    this.home(); this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.hearts = SOFT.HEARTS; this.sinceHurt = 99; this.found = 0; this.awake = mode === 'creative';
    this.locks = []; this.shots = []; this.lockT = 0; this.events = [];
    this.setGuardianAwake(this.awake, true);
  }

  // The world's own art: its backdrop all round, its three props as landmarks standing on the island,
  // and its guardian asleep above the middle. Called again when the art finishes loading.
  addArt() {
    const art = WORLD_ART[this.stage.id], g = this.group, pal = this.pal;
    if (this.artDone || !g) return;
    if (art) {
      this.artDone = true;
      const bd = backdrop(art, pal); if (bd) g.add(bd);
      const rand = seeded(this.stage.bpm * 977), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      Object.keys(art.props).forEach((k, i) => {
        const n = 5, m = propMesh(art, k, n, i % 2 ? pal[2] : pal[1]); if (!m) return;
        // Brighter than on the ride (the island is lit only by them and the sky), still below the targets.
        m.material.color.multiplyScalar(1.6);
        // They stand round the shore, outside where the spirit and its camera can go, so they frame the
        // island like distant scenery and never block the view.
        scatter(rand, n, SOFT.R + 22, SOFT.R + 60, 18).forEach((p, j) => {
          const s = 14 + rand() * 12; q.setFromAxisAngle(up, rand() * 6.28);
          m.setMatrixAt(j, m4.compose(new THREE.Vector3(p.x, 0, p.z), q, new THREE.Vector3(s, s, s)));
        });
        g.add(m);
      });
    }
    // The guardian: the world's model if it has arrived, otherwise a glowing core in its place.
    if (this.guardian) g.remove(this.guardian);
    const gd = art?.guardian;
    this.gMat = new THREE.MeshStandardMaterial({ color: pal[0], emissive: pal[3].clone().lerp(pal[1], 0.3), emissiveMap: gd?.map || null, emissiveIntensity: 0.2, roughness: 0.8 });
    this.guardian = new THREE.Mesh(gd ? gd.geo : GEO.core, this.gMat); this.guardian.scale.setScalar(gd ? 16 : 5);
    this.guardian.position.set(0, GY, 0); g.add(this.guardian);
    this.setGuardianAwake(this.awake, true);
  }

  setGuardianAwake(on, now = false) {
    this.awake = on; if (!this.gMat) return;
    this.gWant = on ? 0.6 : 0.12; if (now) this.gMat.emissiveIntensity = this.gWant;
  }

  exit() {
    if (!this.group) return;
    this.scene.remove(this.group);
    this.group.traverse(o => { if (o.geometry && !Object.values(GEO).includes(o.geometry)) o.geometry.dispose(); });
    this.group = null; this.guardian = null; this.artDone = false; this.on = false;
    if (this.music) this.music.onStep = null;
    this.parts.forEach(p => (p.l = 0));
  }

  burst(pos, n, col, speed = 8) {
    for (let i = 0; i < n; i++) {
      const p = this.parts[this.pNext]; this.pNext = (this.pNext + 1) % PARTS;
      p.l = 1; p.p.copy(pos); p.v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.3 + Math.random())); p.c.copy(col);
    }
  }

  // Back to the island's edge, facing the middle: the start, and where you float after losing every heart.
  home() { this.x = 0; this.z = SOFT.R - 8; this.yaw = 0; this.heading = 0; this.speed = 0; }

  // input: { move:{x,y} (stick or keys), aim:{x,y,on} (pointer target in -1..1 view space), act (held) }
  update(dt, input, phase) {
    if (!this.on) return [];
    const music = this.music, now = music.now, ev = this.events = [];
    const pulse = (1 - phase) ** 3;
    // Moving: a stick or keys walk relative to the camera; holding a pointer on the island walks
    // toward the spot under it. The look stick (or Q and E) turns the camera.
    let dir = null;
    if (input.move.x || input.move.y) { const m = Math.min(1, Math.hypot(input.move.x, input.move.y)); dir = moveDir(input.move.x, input.move.y, this.yaw); dir.k = m; }
    else if (input.ptr?.down) {
      this.ray.setFromCamera(this.v.set(input.ptr.x, input.ptr.y, 0.5), this.camera);
      const hit = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
      if (hit) { const dx = hit.x - this.x, dz = hit.z - this.z, d = Math.hypot(dx, dz); if (d > 1.2) dir = { x: dx / d, z: dz / d, k: Math.min(1, d / 6), follow: true }; }
    }
    const want = dir ? SOFT.SPEED * dir.k : 0; this.speed += (want - this.speed) * Math.min(1, dt * 8);
    if (dir) {
      const len = Math.hypot(dir.x, dir.z) || 1; this.dx = dir.x / len; this.dz = dir.z / len;
      const h = Math.atan2(-this.dx, -this.dz); this.heading += Math.atan2(Math.sin(h - this.heading), Math.cos(h - this.heading)) * Math.min(1, dt * 10);
      // Walking by pointer, the camera swings round behind the spirit by itself, since a touch screen has no look stick.
      if (dir.follow) this.yaw += Math.atan2(Math.sin(this.heading - this.yaw), Math.cos(this.heading - this.yaw)) * Math.min(1, dt * 0.9);
    }
    if (this.speed > 0.01) { const p = keepOn(this.x + (this.dx || 0) * this.speed * dt, this.z + (this.dz || 0) * this.speed * dt, SOFT.R); this.x = p.x; this.z = p.z; }
    this.yaw -= (input.look?.x || 0) * TURN * dt;
    // The spirit hovers and bobs on the beat.
    const sp = new THREE.Vector3(this.x, HOVER + pulse * 0.35 + Math.sin(now * 2.2) * 0.15, this.z);
    this.spirit.position.copy(sp); this.spirit.rotation.y = this.heading;
    this.halo.rotation.x = Math.PI / 2 + Math.sin(now * 2) * 0.3; this.halo.rotation.z += dt * 2;
    this.shell.scale.setScalar(1 + pulse * 0.25);
    this.glow.position.copy(sp);
    if (Math.random() < dt * (this.speed > 1 ? 40 : 8)) this.burst(sp, 1, this.pal[1], 0.6);

    // Camera: behind and above the spirit, looking a little past it.
    const cam = this.camera, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    cam.position.set(this.x - fx * 13, 7.5, this.z - fz * 13);
    cam.lookAt(this.x + fx * 5, 1.6, this.z + fz * 5);

    // Lights: touch one to collect it. All eight wake the guardian.
    for (const l of this.lights) {
      if (l.got) continue;
      l.m.rotation.y += dt * 1.5; l.m.position.y = l.y + Math.sin(now * 2 + l.y) * 0.6;
      if ((l.m.position.x - sp.x) ** 2 + (l.m.position.z - sp.z) ** 2 < 3 ** 2) {
        l.got = true; l.m.visible = false; l.beam.visible = false; this.found++;
        this.burst(l.m.position, 90, new THREE.Color('#ffd54a'), 10);
        const q = sixteenth(this.stage.bpm), t0 = nextSixteenth(now, music.lastBeat, q);
        [0, 2, 4].forEach((d, i) => music.note(this.found + d, t0 + i * q));
        ev.push({ type: 'light', n: this.found });
        if (this.found >= SOFT.LIGHTS) { this.setGuardianAwake(true); this.burst(this.guardian.position, 260, this.pal[3], 18); ev.push({ type: 'awake' }); }
      }
    }
    // Echo shards fade in as you near them; each sings two notes of the hidden song, and the third plays it whole.
    for (const e of this.echoes) {
      if (e.got) continue;
      const d = Math.hypot(e.m.position.x - sp.x, e.m.position.z - sp.z);
      e.m.material.opacity = shardGlow(d) * (0.75 + pulse * 0.25); e.m.rotation.y += dt * 2; e.m.position.y = 1.8 + Math.sin(now * 1.7) * 0.3;
      if (d < 2.6) {
        e.got = true; e.m.visible = false; this.echoN++; this.burst(e.m.position, 70, this.pal[2], 9);
        const q = sixteenth(this.stage.bpm), t0 = nextSixteenth(now, music.lastBeat, q);
        const part = this.echoN >= SOFT.SECRETS ? this.song : this.song.slice((this.echoN - 1) * 2, this.echoN * 2);
        part.forEach((deg, i) => music.note(deg, t0 + i * q * 2));
        if (this.echoN >= SOFT.SECRETS) { this.crown.visible = true; saveSecret(this.stage.id); this.burst(sp, 160, this.pal[2], 14); ev.push({ type: 'secretAll' }); }
        else ev.push({ type: 'secret', n: this.echoN });
      }
    }
    if (this.crown.visible) this.crown.rotation.y += dt * 1.6;
    music.layer = this.mode === 'creative' ? Math.min(3, 1 + Math.floor(this.stones.length / 6)) : softLayer(this.found);

    // Blossoms sing when you pass by them, always on the next sixteenth.
    for (const b of this.blossoms) {
      b.cool -= dt; b.pop = Math.max(0, b.pop - dt * 3);
      b.head.scale.setScalar(1 + b.pop * 0.8 + pulse * 0.1);
      if (b.cool <= 0 && (b.g.position.x - sp.x) ** 2 + (b.g.position.z - sp.z) ** 2 < 2.6 ** 2) {
        b.cool = 1.2; b.pop = 1; music.note(b.deg, nextSixteenth(now, music.lastBeat, sixteenth(this.stage.bpm)));
        this.burst(this.v.set(b.g.position.x, b.y, b.g.position.z), 18, b.head.material.color, 5);
      }
    }

    // Creatures circle their spot and lean toward you when you come near.
    this.sinceHurt += dt;
    for (const c of this.creatures) {
      if (c.calm) continue;
      c.a += dt * c.sp * c.dir;
      const hx = c.cx + Math.cos(c.a) * c.r, hz = c.cz + Math.sin(c.a) * c.r, p = c.g.position;
      const near = Math.hypot(sp.x - hx, sp.z - hz) < 22, tx = near ? hx + (sp.x - hx) * 0.45 : hx, tz = near ? hz + (sp.z - hz) * 0.45 : hz, ty = c.y;
      const k = Math.min(1, dt * 1.2); p.x += (tx - p.x) * k; p.z += (tz - p.z) * k; p.y += (ty - p.y) * k * 0.6;
      c.g.lookAt(sp); c.g.scale.setScalar(1 + pulse * 0.08);
      if (p.distanceToSquared(sp) < 2.6 ** 2) {
        const b = bump(this.hearts, this.mode === 'creative', this.sinceHurt);
        if (b.hurt) {
          this.hearts = b.hearts; this.sinceHurt = 0; music.hurt(); ev.push({ type: 'hurt', home: b.home });
          if (b.home) this.home();
        }
      }
    }

    // Calming volley: hold to lock creatures in front of the spirit (up to eight), let go and each shot lands
    // on the next sixteenth, playing a rising arpeggio, exactly like the ride.
    if (this.mode === 'adventure') {
      if (input.act) {
        this.lockT -= dt;
        if (this.lockT <= 0 && this.locks.length < MAX_LOCKS) {
          let best = null, bd = LOCK_R * LOCK_R;
          for (const c of this.creatures) {
            if (c.calm || c.pend >= 2) continue;
            const d = c.g.position.distanceToSquared(sp), to = this.v.copy(c.g.position).sub(sp).setY(0).normalize();
            if (d < bd && to.x * -Math.sin(this.heading) + to.z * -Math.cos(this.heading) > 0.45) { bd = d; best = c; }
          }
          if (best) { best.pend++; this.locks.push(best); music.blip(this.locks.length); this.lockT = 0.14; ev.push({ type: 'lock', n: this.locks.length }); }
        }
      } else if (this.locks.length) {
        const q = sixteenth(this.stage.bpm), first = nextSixteenth(now, music.lastBeat, q), degs = volleyDegrees(music.chord, this.locks.length);
        this.locks.forEach((c, i) => { const t = first + i * q; this.shots.push({ c, t, t0: now, from: sp.clone() }); music.note(degs[i], t); });
        this.locks = []; ev.push({ type: 'lock', n: 0 });
      }
      for (let i = this.shots.length - 1; i >= 0; i--) {
        const s = this.shots[i]; if (now < s.t) continue;
        this.shots.splice(i, 1);
        if (s.c.calm) continue;
        s.c.hits = (s.c.hits || 0) + 1; this.burst(s.c.g.position, 10, this.pal[3], 4);
        if (s.c.hits >= 2) {
          // A calmed creature turns into a blossom where it was, so the island keeps growing more music.
          s.c.calm = true; s.c.g.visible = false; this.burst(s.c.g.position, 70, this.pal[2], 9);
          this.addBlossom(s.c.g.position.x, s.c.g.position.z, Math.max(2, s.c.g.position.y)); ev.push({ type: 'calm' });
        }
      }
    }

    // Creative: press to drop a stone on the island under the spirit (or lift one that is already there).
    if (this.mode === 'creative' && input.actPressed) {
      const hit = this.stones.findIndex(s => (s.m.position.x - sp.x) ** 2 + (s.m.position.z - sp.z) ** 2 < 3 ** 2);
      if (hit >= 0) { const s = this.stones.splice(hit, 1)[0]; this.group.remove(s.m); ev.push({ type: 'stone', n: this.stones.length, removed: true }); }
      else if (this.stones.length < SOFT.STONES) {
        const n = stoneNote(sp.x, sp.z, SOFT.R, SCALES[this.stage.scale].length);
        const m = new THREE.Mesh(GEO.stone, this.stoneMats[n.deg % 3]); m.position.set(sp.x, 0, sp.z); this.group.add(m);
        this.stones.push({ m, ...n, at: -9 }); this.burst(m.position, 30, this.pal[1], 6);
        music.note(n.deg - 3, nextSixteenth(now, music.lastBeat, sixteenth(this.stage.bpm)));
        ev.push({ type: 'stone', n: this.stones.length });
      }
    }
    for (const s of this.stones) { const k = Math.max(0, 1 - (now - s.at) * 3); s.m.scale.set(1 + k * 0.4, 0.5 + s.deg * 0.25 + k, 1 + k * 0.4); }

    // Guardian: asleep it glows faintly and turns slowly; awake it brightens, bobs and sings along.
    if (this.guardian) {
      this.gMat.emissiveIntensity += (this.gWant + (this.awake ? pulse * 0.15 : 0) - this.gMat.emissiveIntensity) * Math.min(1, dt * 1.5);
      this.guardian.rotation.y += dt * (this.awake ? 0.4 : 0.08);
      this.guardian.position.y = GY + (this.awake ? 3 + Math.sin(now * 1.3) * 1.5 : 0);
    }
    return ev;
  }

  render(dt) {
    if (!this.on) return;
    const now = this.music.now;
    // Reticles sit on each locked creature, facing the camera; shots travel from the spirit to land on their sixteenth.
    this.reticles.forEach((r, i) => {
      const c = this.locks[i]; r.visible = !!c; if (!c) return;
      r.position.copy(c.g.position); r.quaternion.copy(this.camera.quaternion); r.rotateZ(now * 3 + i); r.scale.setScalar(2.4);
    });
    this.dots.forEach((d, i) => {
      const s = this.shots[i]; d.visible = !!s; if (!s) return;
      const k = Math.min(1, (now - s.t0) / Math.max(0.01, s.t - s.t0)); d.position.lerpVectors(s.from, s.c.g.position, k);
    });
    for (let i = 0; i < PARTS; i++) {
      const p = this.parts[i];
      if (p.l > 0) { p.l -= dt * 1.4; p.p.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - dt * 1.5); }
      const k = Math.max(0, p.l);
      this.pPos[i * 3] = p.p.x; this.pPos[i * 3 + 1] = k > 0 ? p.p.y : -999; this.pPos[i * 3 + 2] = p.p.z;
      this.pCol[i * 3] = p.c.r * k; this.pCol[i * 3 + 1] = p.c.g * k; this.pCol[i * 3 + 2] = p.c.b * k;
    }
    this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.color.needsUpdate = true;
    this.composer.render(dt);
  }
}
