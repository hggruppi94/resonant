// Realms: whole environments you ride through. Every stage passes through several of them,
// one per wave, with a portal between each. A realm is built from the stage's palette and
// owns everything in its group; it is unlit (basic materials) so it glows under bloom and
// needs no lights of its own. Everything flows towards the camera (+z) to sell the ride, and
// each realm surrounds the camera on every side, because the camera can turn to face the
// walls, the ceiling or behind.
import * as THREE from 'three';
import { ART, propMesh, backdrop } from './art.js';
import { SEA_REALMS } from './sea.js';
import { FOREST_REALMS } from './forest.js';
import { FROST_REALMS } from './frost.js';
import { NIGHT_REALMS } from './night.js';
import { MARKET_REALMS } from './market.js';
import { VOLCANO_REALMS } from './volcano.js';
import { CIPHER_REALMS } from './cipher.js';
import { gooMaterial, bubbleMaterial, beadMaterial, seaHeight, gooSky, gooRibbons, castleGeo, islandGeo, meltCubeGeo, archGeo, bridgeGeo, mushroomGeo, loopSpireGeo, clumpGeo, fallMaterial, tick } from './goo.js';

const CAM_Z = 8;
const wrap = (z, lo, len) => ((((z - lo) % len) + len) % len) + lo;
const tint = (a, b, k) => a.clone().lerp(b, k);
const dummy = new THREE.Object3D();
const rnd = (a, b) => a + Math.random() * (b - a);

// Each builder returns { group, fog, bend, update(dt, ctx) }. fog is the fog density the
// realm wants; bend is how much the winding path applies (the open realms wind less).
// ctx: { t, speed, pulse, bend(z) }.
const BUILDERS = {
  // The original hexagonal tunnel of light.
  conduit(pal) {
    const g = new THREE.Group(), geo = new THREE.TorusGeometry(15, 0.07, 4, 6), L = 210, items = [];
    for (let i = 0; i < 30; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: pal[1], transparent: true, depthWrite: false, fog: false });
      const m = new THREE.Mesh(geo, mat); m.scale.set(1.45, 1, 1); g.add(m);
      items.push({ m, mat, z: -150 + i * (L / 30) });
    }
    // Generated gateway frames every few rings, when the art exists.
    const gates = propMesh(ART.conduit, 'gate', 6, pal[1]), gz = [0, 1, 2, 3, 4, 5].map(i => -150 + i * 35);
    if (gates) g.add(gates);
    return { group: g, fog: 0.011, bend: 1, update(dt, c) {
      if (gates) {
        gz.forEach((z0, i) => {
          const z = gz[i] = z0 + dt * c.speed * 22 > CAM_Z + 60 ? z0 + dt * c.speed * 22 - 210 : z0 + dt * c.speed * 22;
          const [bx, by] = c.bend(z); dummy.position.set(bx, by - 18, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(36); dummy.updateMatrix(); gates.setMatrixAt(i, dummy.matrix);
        });
        gates.instanceMatrix.needsUpdate = true;
      }
      for (const it of items) {
        it.z += dt * c.speed * 22; if (it.z > CAM_Z + 60) it.z -= L;
        const [bx, by] = c.bend(it.z); it.m.position.set(bx, by, it.z); it.m.rotation.z = c.t * 0.08 + it.z * 0.012;
        it.mat.opacity = (1 - Math.min(1, Math.abs(CAM_Z - it.z) / 150)) * (0.4 + 0.3 * c.pulse);
      }
    } };
  },

  // A grand hall: two colonnades with glowing seams, arches overhead, a grid floor and
  // ceiling, and lanterns drifting through the air.
  hall(pal) {
    const g = new THREE.Group(), SP = 16, N = 16, L = SP * N, dark = tint(pal[0], pal[1], 0.22);
    // Generated columns and arches replace the plain boxes and rings when the art exists.
    const pillarArt = propMesh(ART.hall, 'pillar', N * 2, tint(pal[3], pal[1], 0.35)), archArt = propMesh(ART.hall, 'arch', N, tint(pal[3], pal[2], 0.3));
    const pillars = pillarArt || new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 44, 3.4), new THREE.MeshBasicMaterial({ color: dark }), N * 2);
    const seams = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 44, 0.3), new THREE.MeshBasicMaterial({ color: pal[1] }), N * 2);
    const arches = archArt || new THREE.InstancedMesh(new THREE.TorusGeometry(20, 0.3, 6, 40, Math.PI), new THREE.MeshBasicMaterial({ color: pal[2] }), N);
    if (pillarArt) seams.visible = false;
    const lanterns = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.7), new THREE.MeshBasicMaterial({ color: pal[3] }), 50);
    const lp = Array.from({ length: 50 }, () => ({ x: rnd(-15, 15), y: rnd(-8, 24), z: rnd(-220, 60), s: rnd(0.5, 1.4), ph: rnd(0, 6) }));
    g.add(pillars, seams, arches, lanterns);
    // Grid lines along the hall stay put; the cross lines scroll, so the floor seems to rush by.
    const grid = (y, op) => {
      const along = [], across = [];
      for (let x = -40; x <= 40; x += 8) along.push(x, y, -260, x, y, 90);
      for (let z = -264; z <= 96; z += 8) across.push(-40, y, z, 40, y, z);
      const mk = (pts) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: pal[1], transparent: true, opacity: op })); };
      const a = mk(along), b = mk(across); g.add(a, b); return b;
    };
    const floors = [grid(-13, 0.45), grid(31, 0.2)];
    let off = 0;
    return { group: g, fog: 0.009, bend: 0.3, update(dt, c) {
      off += dt * c.speed * 22;
      floors.forEach(f => { f.position.z = off % 8; });
      for (let i = 0; i < N; i++) {
        const z = wrap(-220 + i * SP + off, -220, L);
        for (let s = 0; s < 2; s++) {
          const x = s ? 20 : -20;
          if (pillarArt) { dummy.position.set(x, -13, z); dummy.rotation.set(0, s ? Math.PI : 0, 0); dummy.scale.setScalar(44); }
          else { dummy.position.set(x, 9, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); }
          dummy.updateMatrix(); pillars.setMatrixAt(i * 2 + s, dummy.matrix); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
          dummy.position.set(x * 0.9, 9, z); dummy.updateMatrix(); seams.setMatrixAt(i * 2 + s, dummy.matrix);
        }
        if (archArt) { dummy.position.set(0, -13, z); dummy.scale.setScalar(42); } else { dummy.position.set(0, 11, z); dummy.scale.setScalar(1 + 0.02 * c.pulse); }
        dummy.updateMatrix(); arches.setMatrixAt(i, dummy.matrix);
      }
      lp.forEach((p, i) => {
        p.z += dt * c.speed * 14; if (p.z > CAM_Z + 60) p.z -= 280;
        dummy.position.set(p.x, p.y + Math.sin(c.t + p.ph) * 1.2, p.z); dummy.rotation.set(0, c.t + p.ph, 0); dummy.scale.setScalar(p.s); dummy.updateMatrix(); lanterns.setMatrixAt(i, dummy.matrix);
      });
      [pillars, seams, arches, lanterns].forEach(m => { m.instanceMatrix.needsUpdate = true; });
    } };
  },

  // An open dimension: a sea of light below, a second sea hanging upside-down in the sky,
  // a ringed planet ahead and a small moon behind.
  horizon(pal) {
    const g = new THREE.Group();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(520, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: tint(pal[0], pal[2], 0.25) }, mid: { value: tint(pal[0], pal[1], 0.35) }, low: { value: pal[0].clone() } },
      vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform vec3 top, mid, low; varying float h; void main(){ vec3 c = h > 0. ? mix(mid, top, smoothstep(0., .8, h)) : mix(mid, low, smoothstep(0., .4, -h)); gl_FragColor = vec4(c, 1.); }',
    }));
    sky.renderOrder = -1; g.add(sky);
    const sea = (y, color, size, op, flip) => {
      const geo = new THREE.PlaneGeometry(380, 380, 90, 90); geo.rotateX(-Math.PI / 2);
      const base = geo.attributes.position.array.slice();
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, transparent: true, opacity: op, depthWrite: false }));
      pts.position.y = y; pts.frustumCulled = false; g.add(pts);
      return { geo, base, flip };
    };
    const seas = [sea(-15, pal[1], 0.55, 0.9, 1), sea(46, pal[2], 0.45, 0.45, -1)];
    const planet = new THREE.Mesh(new THREE.SphereGeometry(70, 32, 16), new THREE.MeshBasicMaterial({ color: tint(pal[1], pal[3], 0.35), fog: false }));
    planet.position.set(-150, 70, -380);
    const ring = new THREE.Mesh(new THREE.RingGeometry(95, 135, 72), new THREE.MeshBasicMaterial({ color: pal[2], side: THREE.DoubleSide, transparent: true, opacity: 0.55, fog: false }));
    ring.rotation.set(1.25, 0.3, 0); planet.add(ring);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(26, 24, 12), new THREE.MeshBasicMaterial({ color: tint(pal[2], pal[3], 0.4), fog: false }));
    moon.position.set(120, 50, 330);
    g.add(planet, moon);
    // Generated floating islands and spires drift by, when the art exists.
    const isl = propMesh(ART.horizon, 'island', 14, tint(pal[3], pal[1], 0.3)), spi = propMesh(ART.horizon, 'spire', 6, tint(pal[3], pal[2], 0.3));
    const ip = Array.from({ length: 14 }, () => ({ x: (Math.random() < 0.5 ? -1 : 1) * rnd(22, 90), y: rnd(-4, 30), z: rnd(-300, 60), s: rnd(8, 22), r: rnd(0, 6) }));
    const sp = Array.from({ length: 6 }, (_, i) => ({ x: (i % 2 ? -1 : 1) * rnd(40, 120), z: rnd(-300, 60), s: rnd(40, 70) }));
    if (isl) g.add(isl); if (spi) g.add(spi);
    let off = 0;
    return { group: g, fog: 0.0045, bend: 0.6, update(dt, c) {
      off += dt * c.speed * 30;
      if (isl) { ip.forEach((p, i) => { p.z += dt * c.speed * 22; if (p.z > CAM_Z + 80) p.z -= 380; dummy.position.set(p.x, p.y + Math.sin(c.t * 0.5 + p.r) * 2, p.z); dummy.rotation.set(0, p.r + c.t * 0.05, 0); dummy.scale.setScalar(p.s); dummy.updateMatrix(); isl.setMatrixAt(i, dummy.matrix); }); isl.instanceMatrix.needsUpdate = true; }
      if (spi) { sp.forEach((p, i) => { p.z += dt * c.speed * 22; if (p.z > CAM_Z + 80) p.z -= 380; dummy.position.set(p.x, -15, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(p.s); dummy.updateMatrix(); spi.setMatrixAt(i, dummy.matrix); }); spi.instanceMatrix.needsUpdate = true; }
      for (const s of seas) {
        const a = s.geo.attributes.position.array;
        for (let i = 0; i < a.length; i += 3) {
          const x = s.base[i], z = s.base[i + 2] - off;
          a[i + 1] = s.flip * (Math.sin(x * 0.05 + c.t * 0.9) * 2.2 + Math.cos(z * 0.045 + c.t * 1.2) * 2.4 + Math.sin((x + z) * 0.02) * 3);
        }
        s.geo.attributes.position.needsUpdate = true;
      }
      planet.rotation.y += dt * 0.03; ring.rotation.z += dt * 0.02;
    } };
  },

  // A canyon of light: towers on both sides with glowing roofs and window bands, and
  // streams of traffic flowing past between them.
  canyon(pal) {
    const g = new THREE.Group(), ROWS = 14, SP = 20, L = ROWS * SP, COLS = 3;
    const n = ROWS * COLS * 2, dark = tint(pal[0], pal[1], 0.12);
    // Generated skyscrapers replace the plain blocks (and their painted roofs and windows) when the art exists.
    const towerArt = propMesh(ART.canyon, 'tower', n, tint(pal[3], pal[1], 0.4).multiplyScalar(0.6)), towerAR = ART.canyon?.props?.tower?.aspect || 1;
    const towers = towerArt || new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: dark }), n);
    const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), n);
    const bands = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), n * 3);
    const spec = Array.from({ length: n }, (_, i) => ({ row: Math.floor(i / (COLS * 2)), side: i % 2 ? 1 : -1, col: Math.floor(i / 2) % COLS, w: rnd(7, 13), d: rnd(7, 13), h: rnd(30, 115) }));
    const band = tint(pal[0], pal[3], 0.55);
    spec.forEach((b, i) => { roofs.setColorAt(i, i % 3 ? pal[1] : pal[2]); for (let k = 0; k < 3; k++) bands.setColorAt(i * 3 + k, band); });
    g.add(towers, roofs, bands); if (towerArt) roofs.visible = bands.visible = false;
    const bridges = propMesh(ART.canyon, 'bridge', ROWS, tint(pal[3], pal[2], 0.4)); if (bridges) g.add(bridges);
    const TN = 360, tPos = new Float32Array(TN * 3), traffic = Array.from({ length: TN }, (_, i) => ({ x: (i % 2 ? 1 : -1) * rnd(11, 18), y: [-6, 6, 18][i % 3] + rnd(-1, 1), z: rnd(-240, 60), v: rnd(40, 70) * (i % 4 ? 1 : -0.6) }));
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
    const tp = new THREE.Points(tg, new THREE.PointsMaterial({ color: pal[2], size: 0.6, transparent: true, opacity: 0.9, depthWrite: false })); tp.frustumCulled = false; g.add(tp);
    let off = 0;
    return { group: g, fog: 0.006, bend: 0.5, update(dt, c) {
      off += dt * c.speed * 22;
      spec.forEach((b, i) => {
        const z = wrap(-230 + b.row * SP + off, -230, L), x = b.side * (24 + b.col * 15 + b.w / 2), y = -40 + b.h / 2;
        dummy.rotation.set(0, 0, 0);
        // The generated tower keeps its own proportions but is only as wide as the block it replaces,
        // so the towers line the canyon instead of closing over the path.
        if (towerArt) { const k = Math.min(b.h * 0.9, b.w * 1.3 / towerAR); dummy.position.set(x, -40, z); dummy.scale.set(k, b.h, k); } else { dummy.position.set(x, y, z); dummy.scale.set(b.w, b.h, b.d); }
        dummy.updateMatrix(); towers.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, -40 + b.h + 0.3, z); dummy.scale.set(b.w + 0.4, 0.6, b.d + 0.4); dummy.updateMatrix(); roofs.setMatrixAt(i, dummy.matrix);
        for (let k = 0; k < 3; k++) { dummy.position.set(x, -40 + b.h * (0.3 + k * 0.22), z); dummy.scale.set(b.w + 0.2, 0.35, b.d + 0.2); dummy.updateMatrix(); bands.setMatrixAt(i * 3 + k, dummy.matrix); }
      });
      if (bridges) { for (let k = 0; k < ROWS; k++) { const z = wrap(-230 + k * SP + 10 + off, -230, L); dummy.position.set(0, 30 + (k % 3) * 9, z); dummy.rotation.set(0, Math.PI / 2, 0); dummy.scale.setScalar(10); dummy.updateMatrix(); bridges.setMatrixAt(k, dummy.matrix); } bridges.instanceMatrix.needsUpdate = true; dummy.rotation.set(0, 0, 0); }
      [towers, roofs, bands].forEach(m => { m.instanceMatrix.needsUpdate = true; });
      traffic.forEach((p, i) => {
        p.z += dt * (p.v + c.speed * 22); if (p.z > CAM_Z + 60) p.z -= 300; if (p.z < -240) p.z += 300;
        tPos[i * 3] = p.x; tPos[i * 3 + 1] = p.y; tPos[i * 3 + 2] = p.z;
      });
      tg.attributes.position.needsUpdate = true;
    } };
  },

  // The orrery: you hang inside a vast machine of rings that turn on different axes around
  // a sun far ahead, with planets riding the rings and dust drifting through.
  orrery(pal) {
    const g = new THREE.Group(), cols = [pal[1], pal[2], pal[3], pal[1], pal[2]], rings = [];
    [38, 58, 82, 110, 145].forEach((r, i) => {
      const pivot = new THREE.Group(); pivot.rotation.set(rnd(-0.9, 0.9), rnd(-0.9, 0.9), rnd(0, 3));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.35 + i * 0.12, 8, 160), new THREE.MeshBasicMaterial({ color: cols[i], transparent: true, opacity: 0.75 }));
      const planet = new THREE.Mesh(new THREE.SphereGeometry(2 + i, 20, 12), new THREE.MeshBasicMaterial({ color: cols[(i + 1) % 5] }));
      planet.position.set(r, 0, 0); ring.add(planet); pivot.add(ring); g.add(pivot);
      // A generated planet model rides the ring in place of the plain sphere, when the art exists.
      const pa = ART.orrery?.props?.planet;
      if (pa) { const pm = new THREE.Mesh(pa.geo, new THREE.MeshBasicMaterial({ map: pa.map, color: tint(pal[3], cols[(i + 1) % 5], 0.4).multiplyScalar(0.45) })); pm.scale.setScalar(6 + i * 3); pm.position.copy(planet.position); planet.visible = false; ring.add(pm); }
      rings.push({ ring, pivot, spin: (i % 2 ? -1 : 1) * rnd(0.05, 0.14), wob: rnd(0.02, 0.06) });
    });
    const sun = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: tint(pal[2], pal[3], 0.3), fog: false }));
    sun.position.set(0, 10, -320); g.add(sun);
    const gears = propMesh(ART.orrery, 'gear', 5, tint(pal[3], pal[2], 0.4)); if (gears) g.add(gears);
    const DN = 700, dPos = new Float32Array(DN * 3);
    for (let i = 0; i < DN; i++) { dPos[i * 3] = rnd(-150, 150); dPos[i * 3 + 1] = rnd(-90, 90); dPos[i * 3 + 2] = rnd(-260, 60); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: pal[3], size: 0.5, transparent: true, opacity: 0.6, depthWrite: false })); dust.frustumCulled = false; g.add(dust);
    return { group: g, fog: 0.003, bend: 0, update(dt, c) {
      rings.forEach(r => { r.ring.rotation.z += dt * r.spin; r.pivot.rotation.x += dt * r.wob; });
      if (gears) { for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + c.t * 0.04; dummy.position.set(Math.cos(a) * 170, Math.sin(a) * 110, -120 - i * 30); dummy.rotation.set(Math.PI / 2, 0, c.t * (i % 2 ? 0.1 : -0.1)); dummy.scale.setScalar(38); dummy.updateMatrix(); gears.setMatrixAt(i, dummy.matrix); } gears.instanceMatrix.needsUpdate = true; }
      sun.scale.setScalar(1 + 0.03 * c.pulse);
      for (let i = 2; i < dPos.length; i += 3) { dPos[i] += dt * c.speed * 18; if (dPos[i] > CAM_Z + 60) dPos[i] -= 320; }
      dg.attributes.position.needsUpdate = true;
    } };
  },

  // The prism dimension: a shell of crystals orbiting around you in slow spirals, inside two
  // turning wireframe cages.
  prism(pal) {
    const g = new THREE.Group(), N = 420;
    // Generated crystal clusters replace the plain tetrahedra when the art exists.
    const ca = ART.prism?.props?.crystal;
    const shards = ca ? new THREE.InstancedMesh(ca.geo, new THREE.MeshBasicMaterial({ map: ca.map }), N) : new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1.6), new THREE.MeshBasicMaterial(), N);
    const cscale = ca ? 4 : 1;
    const cols = [pal[1], pal[2], tint(pal[0], pal[3], 0.6)];
    const sp = Array.from({ length: N }, (_, i) => {
      const u = rnd(-1, 1), a = rnd(0, Math.PI * 2), s = Math.sqrt(1 - u * u);
      shards.setColorAt(i, cols[i % 3]);
      return { dir: new THREE.Vector3(s * Math.cos(a), u, s * Math.sin(a)), r: rnd(32, 95), sc: rnd(0.6, 2.4), ph: rnd(0, 6), spin: rnd(0.3, 1.2) };
    });
    const cages = [70, 130].map((r, i) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshBasicMaterial({ color: i ? pal[2] : pal[1], wireframe: true, transparent: true, opacity: 0.35 })); g.add(m); return m; });
    g.add(shards); g.position.z = CAM_Z;
    const axis = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3();
    return { group: g, fog: 0.006, bend: 0.2, update(dt, c) {
      sp.forEach((p, i) => {
        v.copy(p.dir).applyAxisAngle(axis, c.t * 0.12 * (i % 2 ? 1 : -1)).multiplyScalar(p.r + Math.sin(c.t * 0.4 + p.ph) * 5);
        dummy.position.copy(v); dummy.rotation.set(c.t * p.spin + p.ph, c.t * p.spin * 0.7, 0); dummy.scale.setScalar(p.sc * cscale); dummy.updateMatrix(); shards.setMatrixAt(i, dummy.matrix);
      });
      shards.instanceMatrix.needsUpdate = true;
      cages[0].rotation.set(c.t * 0.05, c.t * 0.07, 0); cages[1].rotation.set(-c.t * 0.03, 0, c.t * 0.04);
    } };
  },
  // The goo sea (Opal): a rolling iridescent liquid floor, melting castles standing in it on both sides,
  // dripping plateaus, bubbles drifting up and melting cubes hanging in a bright pastel sky.
  goo(pal) {
    // Laid out after Hayden's third set of references: clear blue water close below you, goo arches the
    // ride passes under, low bridges pouring waterfalls, mushroom tables, looping spires and castles.
    const g = new THREE.Group(), L = 400, SEA = -16; // scenery runs from 280 ahead to 120 behind, since Opal's ride looks back
    g.add(gooSky(), gooRibbons());
    const seaMat = gooMaterial(pal, { sea: true, hazeK: 0.004, bump: 0 });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(760, 760, 150, 150).rotateX(-Math.PI / 2), seaMat);
    sea.position.set(0, SEA, -120); sea.frustumCulled = false; g.add(sea);
    // Every kind of scenery is one instanced mesh; each copy is spaced evenly along the ride and kept well
    // outside the targets' lane (only the arches cross it, high overhead, with their legs far out).
    const kinds = [], add = (geo, n, place, wob = 0.022) => {
      const m = new THREE.InstancedMesh(geo, gooMaterial(pal, { wob }), n), z0 = rnd(0, L / n);
      kinds.push({ m, items: Array.from({ length: n }, (_, i) => ({ i, z: -280 + z0 + i * (L / n) + rnd(-8, 8), side: i % 2 ? 1 : -1, ...place(i) })) });
      return m;
    };
    add(archGeo(41), 3, () => ({ x: 0, s: rnd(46, 54), ry: rnd(-0.15, 0.15) }), 0.014);
    const bridges = add(bridgeGeo(43), 6, () => ({ x: rnd(60, 110), s: rnd(30, 44), ry: Math.PI / 2 + rnd(-0.5, 0.5) }));
    add(mushroomGeo(47), 10, () => { const sc = rnd(16, 36); return { x: 36 + sc * 0.7 + rnd(0, 70), s: sc, ry: rnd(0, 6.3) }; });
    add(loopSpireGeo(53), 8, () => ({ x: rnd(60, 140), s: rnd(40, 70), ry: rnd(0, 6.3) }));
    add(castleGeo(7), 8, () => ({ x: rnd(80, 160), s: rnd(50, 90), ry: rnd(0, 6.3) }));
    // A waterfall pours off each bridge: a sheet that shares its bridge's placement, hung under the span.
    const falls = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.3).translate(0.3, 0.15, 0), fallMaterial(), 6);
    const cubes = new THREE.InstancedMesh(meltCubeGeo(4), gooMaterial(pal, { wob: 0.015, hazeK: 0.0025 }), 4);
    const cp = Array.from({ length: 4 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * rnd(70, 160), y: rnd(45, 95), z: rnd(-320, -120), s: rnd(18, 34), r: rnd(0, 6.3) }));
    const bubbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), bubbleMaterial(), 80);
    const bp = Array.from({ length: 80 }, () => { const a = rnd(0, 6.3), r = rnd(34, 120); return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.6, z: rnd(-280, 120), s: rnd(0.8, 4.5), ph: rnd(0, 6.3) }; });
    // Clear droplets resting on the water, riding its waves (seaHeight matches the sea shader).
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), beadMaterial(), 60);
    const dp = Array.from({ length: 60 }, () => ({ x: (Math.random() < 0.5 ? -1 : 1) * rnd(18, 110), z: rnd(-280, 120), s: rnd(0.6, 2.2) }));
    // Clumps of goo in the water near the path, riding the waves like the droplets do.
    const clumps = new THREE.InstancedMesh(clumpGeo(61), gooMaterial(pal, { wob: 0.05, clear: 0.38 }), 30);
    const kp = Array.from({ length: 30 }, () => ({ x: (Math.random() < 0.5 ? -1 : 1) * rnd(16, 90), z: rnd(-280, 120), s: rnd(4, 13), ry: rnd(0, 6.3) }));
    const all = [...kinds.map(k => k.m), clumps, falls, cubes, bubbles, beads];
    all.forEach(m => { m.frustumCulled = false; g.add(m); });
    let off = 0;
    return { group: g, fog: 0.004, bend: 0.45, glare: 0.82, dim: [0.93, 1.9], update(dt, c) {
      tick(c.t, c.pulse); off += dt * c.speed * 22; seaMat.uniforms.off.value = off;
      for (const k of kinds) for (const p of k.items) {
        // The scenery follows the path's sideways bend but stays standing in the water.
        const z = wrap(p.z + off, -280, L), [bx] = c.bend(z);
        dummy.position.set(bx + p.side * p.x, SEA - 2, z); dummy.rotation.set(0, p.ry, 0); dummy.scale.setScalar(p.s); dummy.updateMatrix(); k.m.setMatrixAt(p.i, dummy.matrix);
        if (k.m === bridges) falls.setMatrixAt(p.i, dummy.matrix);
      }
      cp.forEach((p, i) => { dummy.position.set(p.x, p.y + Math.sin(c.t * 0.3 + p.r) * 4, p.z); dummy.rotation.set(0.5 + Math.sin(c.t * 0.2 + p.r) * 0.2, p.r + c.t * 0.08, 0.4); dummy.scale.setScalar(p.s); dummy.updateMatrix(); cubes.setMatrixAt(i, dummy.matrix); });
      bp.forEach((p, i) => {
        p.y += dt * (1 + p.s * 0.4); if (p.y > 70) p.y = SEA; p.z += dt * c.speed * 16; if (p.z > CAM_Z + 112) p.z -= 400;
        const [bx, by] = c.bend(p.z);
        dummy.position.set(bx + p.x + Math.sin(c.t + p.ph) * 1.5, Math.max(SEA + p.s, by + p.y), p.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(p.s * (1 + 0.06 * c.pulse)); dummy.updateMatrix(); bubbles.setMatrixAt(i, dummy.matrix);
      });
      dp.forEach((p, i) => {
        p.z += dt * c.speed * 22; if (p.z > CAM_Z + 112) p.z -= 400;
        dummy.position.set(p.x, SEA + seaHeight(p.x, p.z + 120 - off) - p.s * 0.15, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(p.s, p.s * 0.6, p.s); dummy.updateMatrix(); beads.setMatrixAt(i, dummy.matrix);
      });
      kp.forEach((p, i) => {
        p.z += dt * c.speed * 22; if (p.z > CAM_Z + 112) p.z -= 400;
        dummy.position.set(p.x, SEA + seaHeight(p.x, p.z + 120 - off) - p.s * 0.08, p.z); dummy.rotation.set(0, p.ry, 0); dummy.scale.setScalar(p.s); dummy.updateMatrix(); clumps.setMatrixAt(i, dummy.matrix);
      });
      all.forEach(m => { m.instanceMatrix.needsUpdate = true; });
    } };
  },

  // The pearl lagoon (Opal's lair): a still, round lagoon of goo ringed close by castles and looping spires
  // like the walls of a bowl, with bubbles streaming up all round and melting cubes turning overhead.
  lagoon(pal) {
    const g = new THREE.Group(), L = 400, SEA = -16;
    g.add(gooSky(), gooRibbons());
    const seaMat = gooMaterial(pal, { sea: true, hazeK: 0.004, bump: 0 });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(760, 760, 150, 150).rotateX(-Math.PI / 2), seaMat);
    sea.position.set(0, SEA, -120); sea.frustumCulled = false; g.add(sea);
    // The ring: castles and spires stand in a half circle ahead round the guardian, far enough out to frame it
    // (none behind or beside you, since the guardian is always faced head-on).
    const ring = [[castleGeo(31), 10, [40, 70]], [loopSpireGeo(37), 8, [50, 80]]].map(([geo, n, sc], k) => {
      const m = new THREE.InstancedMesh(geo, gooMaterial(pal, { wob: 0.02 }), n);
      Array.from({ length: n }, (_, i) => { const a = Math.PI * (1.05 + 0.9 * (i + k * 0.5) / n), r = rnd(110, 150); dummy.position.set(Math.cos(a) * r, SEA - 2, -60 + Math.sin(a) * r); dummy.rotation.set(0, rnd(0, 6.3), 0); dummy.scale.setScalar(rnd(...sc)); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
      return m;
    });
    const cubes = new THREE.InstancedMesh(meltCubeGeo(13), gooMaterial(pal, { wob: 0.015 }), 6);
    const cp = Array.from({ length: 6 }, (_, i) => ({ a: i / 6 * Math.PI * 2, r: rnd(60, 100), y: rnd(50, 90), s: rnd(10, 18) }));
    const bubbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), bubbleMaterial(), 140);
    const bp = Array.from({ length: 140 }, () => { const a = rnd(0, 6.3), r = rnd(30, 120); return { x: Math.cos(a) * r, y: rnd(SEA, 80), z: -110 + Math.sin(a) * r, s: rnd(0.6, 4), ph: rnd(0, 6.3) }; });
    [...ring, cubes, bubbles].forEach(m => { m.frustumCulled = false; g.add(m); });
    let off = 0;
    return { group: g, fog: 0.003, bend: 0.1, glare: 0.82, dim: [0.93, 1.9], update(dt, c) {
      tick(c.t, c.pulse); off += dt * c.speed * 10; seaMat.uniforms.off.value = off;
      cp.forEach((p, i) => { const a = p.a + c.t * 0.05; dummy.position.set(Math.cos(a) * p.r, p.y + Math.sin(c.t * 0.4 + p.a) * 4, -110 + Math.sin(a) * p.r * 0.6); dummy.rotation.set(c.t * 0.1 + p.a, c.t * 0.07, 0.3); dummy.scale.setScalar(p.s); dummy.updateMatrix(); cubes.setMatrixAt(i, dummy.matrix); });
      bp.forEach((p, i) => { p.y += dt * (1 + p.s * 0.4); if (p.y > 80) p.y = SEA; dummy.position.set(p.x + Math.sin(c.t + p.ph) * 1.5, p.y, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(p.s * (1 + 0.06 * c.pulse)); dummy.updateMatrix(); bubbles.setMatrixAt(i, dummy.matrix); });
      cubes.instanceMatrix.needsUpdate = true; bubbles.instanceMatrix.needsUpdate = true;
    } };
  },

  // The drip isles (Opal): no ground near you, only goo plateaus floating on every side, some with
  // little castles on top, dripping as they bob; melting cubes tumble between them and the sea is far below.
  drift(pal) {
    const g = new THREE.Group(), L = 400; // from 280 ahead to 120 behind, since Opal's ride looks back
    g.add(gooSky(), gooRibbons());
    const seaMat = gooMaterial(pal, { sea: true, hazeK: 0.004, bump: 0 });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900, 90, 90).rotateX(-Math.PI / 2), seaMat);
    sea.position.set(0, -48, -120); sea.frustumCulled = false; g.add(sea);
    const isles = [islandGeo(11, true), islandGeo(23, false)].map(geo => new THREE.InstancedMesh(geo, gooMaterial(pal, { wob: 0.022 }), 14));
    const ip = isles.flatMap((m, k) => Array.from({ length: 14 }, (_, i) => { const a = (i / 14 + k / 28) * Math.PI * 2 + rnd(-0.2, 0.2), r = rnd(40, 120); return { m, i, x: Math.cos(a) * r, y: Math.sin(a) * r * 0.55, z: rnd(-280, 120), s: rnd(14, 38), ph: rnd(0, 6.3) }; }));
    const cubes = new THREE.InstancedMesh(meltCubeGeo(9), gooMaterial(pal, { wob: 0.015 }), 8);
    const cp = Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2, r = rnd(50, 130); return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.6, z: rnd(-280, 120), s: rnd(6, 14), r: rnd(0, 6.3), w: rnd(-0.3, 0.3) }; });
    const bubbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), bubbleMaterial(), 120);
    const bp = Array.from({ length: 120 }, () => { const a = rnd(0, 6.3), r = rnd(34, 110); return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.7, z: rnd(-280, 120), s: rnd(0.6, 4), ph: rnd(0, 6.3) }; });
    [...isles, cubes, bubbles].forEach(m => { m.frustumCulled = false; g.add(m); });
    let off = 0;
    return { group: g, fog: 0.004, bend: 0.3, glare: 0.82, dim: [0.93, 1.9], update(dt, c) {
      tick(c.t, c.pulse); off += dt * c.speed * 22; seaMat.uniforms.off.value = off;
      for (const p of ip) {
        const z = wrap(p.z + off, -280, L), [bx, by] = c.bend(z);
        dummy.position.set(bx + p.x, by + p.y + Math.sin(c.t * 0.5 + p.ph) * 2.5, z); dummy.rotation.set(Math.sin(c.t * 0.3 + p.ph) * 0.05, p.ph + c.t * 0.03, 0); dummy.scale.setScalar(p.s); dummy.updateMatrix(); p.m.setMatrixAt(p.i, dummy.matrix);
      }
      cp.forEach((p, i) => {
        const z = wrap(p.z + off * 0.8, -280, L), [bx, by] = c.bend(z); p.r += dt * p.w;
        dummy.position.set(bx + p.x, by + p.y, z); dummy.rotation.set(p.r, p.r * 0.7, 0.3); dummy.scale.setScalar(p.s); dummy.updateMatrix(); cubes.setMatrixAt(i, dummy.matrix);
      });
      bp.forEach((p, i) => {
        p.y += dt * (1 + p.s * 0.4); if (p.y > 80) p.y = -80; p.z += dt * c.speed * 16; if (p.z > CAM_Z + 112) p.z -= 400;
        const [bx, by] = c.bend(p.z);
        dummy.position.set(bx + p.x + Math.sin(c.t + p.ph) * 1.5, by + p.y, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(p.s * (1 + 0.06 * c.pulse)); dummy.updateMatrix(); bubbles.setMatrixAt(i, dummy.matrix);
      });
      [...isles, cubes, bubbles].forEach(m => { m.instanceMatrix.needsUpdate = true; });
    } };
  },

  // Tidal's underwater realms live in sea.js.
  ...SEA_REALMS,
  // Verdant's forest realms live in forest.js.
  ...FOREST_REALMS,
  // Frost's ice cathedral realms live in frost.js.
  ...FROST_REALMS,
  // Orbit's storybook night realms live in night.js.
  ...NIGHT_REALMS,
  // Neon's rainy night market realms live in market.js.
  ...MARKET_REALMS,
  // Ember's volcano realms live in volcano.js.
  ...VOLCANO_REALMS,
  // Cipher's machine city realms live in cipher.js.
  ...CIPHER_REALMS,
};

// Each world's own props drift past on every side, well outside the play area, in whichever realm
// the world is passing through, so the same realm feels different from world to world.
const DECOR_N = 6;
function decor(world, pal) {
  const keys = Object.keys(world?.props || {});
  if (!keys.length) return null;
  // Dimmer than the realm's own props: decor sweeps close past the camera, and bright pale art blows out under bloom.
  const cols = [tint(pal[3], pal[1], 0.4).multiplyScalar(0.5), tint(pal[3], pal[2], 0.4).multiplyScalar(0.5)];
  const sets = keys.map((k, i) => ({ m: propMesh(world, k, DECOR_N, cols[i % 2]), items: Array.from({ length: DECOR_N }, (_, j) => {
    // Spread round the path in a ring 34 to 70 units out, so nothing crosses the targets' lane.
    const a = (j / DECOR_N + i / keys.length / DECOR_N) * Math.PI * 2 + rnd(-0.3, 0.3), r = rnd(34, 70);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.7, z: rnd(-240, 60), s: rnd(7, 14), ry: rnd(0, 6), spin: rnd(-0.2, 0.2) };
  }) })).filter(s => s.m);
  const g = new THREE.Group(); sets.forEach(s => g.add(s.m));
  return { group: g, update(dt, c) {
    for (const s of sets) {
      s.items.forEach((p, i) => {
        p.z += dt * c.speed * 14; if (p.z > CAM_Z + 60) p.z -= 300; p.ry += dt * p.spin;
        const [bx, by] = c.bend(p.z); dummy.position.set(bx + p.x, by + p.y, p.z); dummy.rotation.set(0, p.ry, 0); dummy.scale.setScalar(p.s);
        dummy.updateMatrix(); s.m.setMatrixAt(i, dummy.matrix);
      });
      s.m.instanceMatrix.needsUpdate = true;
    }
  } };
}

// world is the stage's own art (WORLD_ART[stage.id]), when it has been made.
export function buildRealm(name, pal, world) {
  const r = (BUILDERS[name] || BUILDERS.conduit)(pal, world);
  r.name = name;
  // The world's own backdrop wins over the realm's, recoloured to the stage, so each world has its own sky.
  // A realm with its own sky and its own placing of the world's props (Tidal's underwater realms) skips both.
  const bd = r.noBackdrop ? null : backdrop(world?.backdrop ? world : ART[name], pal);
  if (bd) { if (name === 'prism') bd.position.z = -8; r.group.add(bd); }
  const d = r.noDecor ? null : decor(world, pal);
  if (d) {
    // The open realms that sit still (prism, orrery) carry their group at the camera; decor rides the path, so undo that.
    d.group.position.z = -r.group.position.z; r.group.add(d.group);
    const up = r.update; r.update = (dt, c) => { up(dt, c); d.update(dt, c); };
  }
  r.dispose = () => r.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return r;
}
