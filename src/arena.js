// The guardian's arena: how its lair changes around you as the fight goes on (Hayden, Dec 22: "interactive bosses
// that change the world around you and have phases"). Each phase shifts the sky and fog towards the guardian's rage
// colour and brings in a ring of the world's own things that closes in around the fight: a whirlpool, thorns,
// cracking ice, falling meteors, lanterns in the dark, rising lava, a firewall, dripping goo. One instanced mesh per
// ring keeps it to a draw call or two. The rules (colours, names, how far each phase goes) are in rules.js ARENA.
import * as THREE from 'three';
import { ARENA, arenaShift } from './rules.js';

const COUNT = 48;
const GEOS = {
  whirlpool: () => new THREE.TorusGeometry(1.2, 0.18, 6, 16),
  thorns: () => new THREE.ConeGeometry(0.9, 6, 5),
  shards: () => new THREE.OctahedronGeometry(1.4).scale(0.5, 1.8, 0.5),
  meteors: () => new THREE.DodecahedronGeometry(1.3),
  lanterns: () => new THREE.CylinderGeometry(0.7, 0.9, 1.6, 8),
  lava: () => new THREE.SphereGeometry(1, 8, 6),
  firewall: () => new THREE.BoxGeometry(2.4, 2.4, 0.4),
  drips: () => new THREE.SphereGeometry(1, 10, 8).scale(0.7, 1.4, 0.7),
};

export class Arena {
  constructor(stageId, pal) {
    const a = this.def = ARENA[stageId] || ARENA.tidal;
    this.kind = a.ring; this.group = new THREE.Group(); this.k = 0; this.target = 0; this.t = 0;
    this.rage = new THREE.Color(a.rage); this.pal = pal;
    const col = a.ring === 'lanterns' ? pal[2] : a.ring === 'lava' ? new THREE.Color('#ff5a1f') : pal[1];
    this.mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, fog: false });
    this.mesh = new THREE.InstancedMesh(GEOS[a.ring](), this.mat, COUNT); this.mesh.frustumCulled = false;
    this.seeds = Array.from({ length: COUNT }, (_, i) => ({ a: i / COUNT * Math.PI * 2, r: 0.8 + ((i * 37) % 11) / 25, h: ((i * 53) % 17) / 17 - 0.5, s: 0.6 + ((i * 29) % 7) / 10 }));
    this.group.add(this.mesh);
    // Ember's lava is also a glowing floor that rises up the arena as the fight goes on.
    if (a.ring === 'lava') { this.floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff3d00', transparent: true, opacity: 0, fog: false })); this.group.add(this.floor); }
    this.dummy = new THREE.Object3D(); this.update(0, 0);
  }
  setPhase(phase) { this.target = arenaShift(phase); }
  // Tints a colour (the world's sky or fog) towards the guardian's rage by how far the arena has shifted.
  tint(c) { if (this.k > 0) c.lerp(this.rage, this.k * 0.85); }
  update(dt, pulse) {
    this.t += dt; this.k += (this.target - this.k) * Math.min(1, dt * 0.8);
    const k = this.k, t = this.t, kind = this.kind, d = this.dummy;
    this.mat.opacity = Math.min(1, k * 1.4) * (0.75 + pulse * 0.25);
    // The ring sits around the fight, about 40 units ahead, and closes in from 70 to 30 units across as it shifts.
    const R = 70 - k * 40;
    this.seeds.forEach((s, i) => {
      let x, y, z, sc = s.s * (0.4 + k);
      const a = s.a + t * (kind === 'whirlpool' ? 0.6 : kind === 'meteors' ? 0.05 : 0.08) * (1 + k);
      x = Math.cos(a) * R * s.r; y = s.h * 30; z = -38 + Math.sin(a) * R * s.r * 0.6;
      // Keep the middle of the view clear: nothing of the ring sits between you and the guardian.
      if (Math.abs(x) < 16) x = (x < 0 ? -1 : 1) * (16 + Math.abs(x) * 0.5);
      if (kind === 'meteors' || kind === 'drips' || kind === 'shards') y = 30 - ((t * (kind === 'drips' ? 6 : 10) * s.s + i * 7) % 60);
      if (kind === 'lava') { y = -15 + k * 6 + Math.sin(t * 2 + i) * 1.5; }
      if (kind === 'thorns') { y = -12 + k * 6; }
      d.position.set(x, y, z); d.rotation.set(t * 0.3 + i, t * 0.5 * s.s, kind === 'whirlpool' ? t : 0); d.scale.setScalar(sc);
      d.updateMatrix(); this.mesh.setMatrixAt(i, d.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.floor) { this.floor.position.y = -17 + k * 7; this.floor.material.opacity = k * 0.4; }
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); this.floor?.geometry.dispose(); this.floor?.material.dispose(); }
}
