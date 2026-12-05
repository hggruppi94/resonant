// Realms: whole environments you ride through. Every stage passes through several of them,
// one per wave, with a portal between each. A realm is built from the stage's palette and
// owns everything in its group; it is unlit (basic materials) so it glows under bloom and
// needs no lights of its own. Everything flows towards the camera (+z) to sell the ride, and
// each realm surrounds the camera on every side, because the camera can turn to face the
// walls, the ceiling or behind.
import * as THREE from 'three';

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
    return { group: g, fog: 0.011, bend: 1, update(dt, c) {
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
    const pillars = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 44, 3.4), new THREE.MeshBasicMaterial({ color: dark }), N * 2);
    const seams = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 44, 0.3), new THREE.MeshBasicMaterial({ color: pal[1] }), N * 2);
    const arches = new THREE.InstancedMesh(new THREE.TorusGeometry(20, 0.3, 6, 40, Math.PI), new THREE.MeshBasicMaterial({ color: pal[2] }), N);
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
          dummy.position.set(x, 9, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); pillars.setMatrixAt(i * 2 + s, dummy.matrix);
          dummy.position.set(x * 0.9, 9, z); dummy.updateMatrix(); seams.setMatrixAt(i * 2 + s, dummy.matrix);
        }
        dummy.position.set(0, 11, z); dummy.scale.setScalar(1 + 0.02 * c.pulse); dummy.updateMatrix(); arches.setMatrixAt(i, dummy.matrix);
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
    let off = 0;
    return { group: g, fog: 0.0045, bend: 0.6, update(dt, c) {
      off += dt * c.speed * 30;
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
    const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: dark }), n);
    const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), n);
    const bands = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), n * 3);
    const spec = Array.from({ length: n }, (_, i) => ({ row: Math.floor(i / (COLS * 2)), side: i % 2 ? 1 : -1, col: Math.floor(i / 2) % COLS, w: rnd(7, 13), d: rnd(7, 13), h: rnd(30, 115) }));
    const band = tint(pal[0], pal[3], 0.55);
    spec.forEach((b, i) => { roofs.setColorAt(i, i % 3 ? pal[1] : pal[2]); for (let k = 0; k < 3; k++) bands.setColorAt(i * 3 + k, band); });
    g.add(towers, roofs, bands);
    const TN = 360, tPos = new Float32Array(TN * 3), traffic = Array.from({ length: TN }, (_, i) => ({ x: (i % 2 ? 1 : -1) * rnd(11, 18), y: [-6, 6, 18][i % 3] + rnd(-1, 1), z: rnd(-240, 60), v: rnd(40, 70) * (i % 4 ? 1 : -0.6) }));
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
    const tp = new THREE.Points(tg, new THREE.PointsMaterial({ color: pal[2], size: 0.6, transparent: true, opacity: 0.9, depthWrite: false })); tp.frustumCulled = false; g.add(tp);
    let off = 0;
    return { group: g, fog: 0.006, bend: 0.5, update(dt, c) {
      off += dt * c.speed * 22;
      spec.forEach((b, i) => {
        const z = wrap(-230 + b.row * SP + off, -230, L), x = b.side * (24 + b.col * 15 + b.w / 2), y = -40 + b.h / 2;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(x, y, z); dummy.scale.set(b.w, b.h, b.d); dummy.updateMatrix(); towers.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, -40 + b.h + 0.3, z); dummy.scale.set(b.w + 0.4, 0.6, b.d + 0.4); dummy.updateMatrix(); roofs.setMatrixAt(i, dummy.matrix);
        for (let k = 0; k < 3; k++) { dummy.position.set(x, -40 + b.h * (0.3 + k * 0.22), z); dummy.scale.set(b.w + 0.2, 0.35, b.d + 0.2); dummy.updateMatrix(); bands.setMatrixAt(i * 3 + k, dummy.matrix); }
      });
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
      rings.push({ ring, pivot, spin: (i % 2 ? -1 : 1) * rnd(0.05, 0.14), wob: rnd(0.02, 0.06) });
    });
    const sun = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: tint(pal[2], pal[3], 0.3), fog: false }));
    sun.position.set(0, 10, -320); g.add(sun);
    const DN = 700, dPos = new Float32Array(DN * 3);
    for (let i = 0; i < DN; i++) { dPos[i * 3] = rnd(-150, 150); dPos[i * 3 + 1] = rnd(-90, 90); dPos[i * 3 + 2] = rnd(-260, 60); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: pal[3], size: 0.5, transparent: true, opacity: 0.6, depthWrite: false })); dust.frustumCulled = false; g.add(dust);
    return { group: g, fog: 0.003, bend: 0, update(dt, c) {
      rings.forEach(r => { r.ring.rotation.z += dt * r.spin; r.pivot.rotation.x += dt * r.wob; });
      sun.scale.setScalar(1 + 0.03 * c.pulse);
      for (let i = 2; i < dPos.length; i += 3) { dPos[i] += dt * c.speed * 18; if (dPos[i] > CAM_Z + 60) dPos[i] -= 320; }
      dg.attributes.position.needsUpdate = true;
    } };
  },

  // The prism dimension: a shell of crystals orbiting around you in slow spirals, inside two
  // turning wireframe cages.
  prism(pal) {
    const g = new THREE.Group(), N = 420;
    const shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1.6), new THREE.MeshBasicMaterial(), N);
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
        dummy.position.copy(v); dummy.rotation.set(c.t * p.spin + p.ph, c.t * p.spin * 0.7, 0); dummy.scale.setScalar(p.sc); dummy.updateMatrix(); shards.setMatrixAt(i, dummy.matrix);
      });
      shards.instanceMatrix.needsUpdate = true;
      cages[0].rotation.set(c.t * 0.05, c.t * 0.07, 0); cages[1].rotation.set(-c.t * 0.03, 0, c.t * 0.04);
    } };
  },
};

export function buildRealm(name, pal) {
  const r = (BUILDERS[name] || BUILDERS.conduit)(pal);
  r.name = name;
  r.dispose = () => r.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return r;
}
