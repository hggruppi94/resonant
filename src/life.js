// Living worlds: each world's own creatures, moving to the beat well outside the play area, and one
// big set piece a ride (Hayden asked for "more" in the worlds). Everything is built from simple shared
// shapes and instanced, so a world's life costs two or three draw calls and no art files.
// It lives in the env scene, so it sits behind the action and is dimmed with the rest of the world.
import * as THREE from 'three';
import { bubbleMaterial, gooMaterial, meltCubeGeo, tick } from './goo.js';

const CAM_Z = 8;
const dummy = new THREE.Object3D();
const rnd = (a, b) => a + Math.random() * (b - a);
// Kept outside this radius so no creature ever crosses the targets' lane or hides a shot.
const RING = 30;

// Creature shapes, each pointing its nose down -z so a yaw turns it to face where it goes.
const geo = {
  fish: () => new THREE.ConeGeometry(0.55, 2.4, 5).rotateX(-Math.PI / 2),
  firefly: () => new THREE.SphereGeometry(0.45, 6, 4),
  glassbird: () => new THREE.TetrahedronGeometry(1.6).scale(1.6, 0.18, 0.8),
  satellite: () => new THREE.OctahedronGeometry(0.9).scale(1, 1, 2.2),
  drone: () => new THREE.BoxGeometry(1.8, 0.35, 1.8),
  // Neon's moths: two soft wings, drawn to the market's lanterns.
  moth: () => new THREE.TetrahedronGeometry(1).scale(1.4, 0.12, 0.7),
  cinder: () => new THREE.TetrahedronGeometry(0.5),
  packet: () => new THREE.BoxGeometry(1, 1, 1),
  bubble: () => new THREE.IcosahedronGeometry(1, 3),
};
// How many of each, and how they move. All motions ride the same winding path as the tunnel.
const KIND = {
  fish: { n: 72, motion: 'school', scale: [1, 1.6] },
  firefly: { n: 90, motion: 'drift', scale: [0.7, 1.4] },
  glassbird: { n: 40, motion: 'flap', scale: [1, 1.8] },
  satellite: { n: 36, motion: 'orbit', scale: [1, 2] },
  drone: { n: 40, motion: 'hover', scale: [1, 1.6] },
  moth: { n: 50, motion: 'flap', scale: [0.5, 0.9] },
  cinder: { n: 120, motion: 'rise', scale: [0.6, 1.6] },
  packet: { n: 90, motion: 'stream', scale: [0.8, 1.6], wire: true },
  // Opal's bubbles are clear with a rainbow film (goo.js), so they get their own material.
  bubble: { n: 60, motion: 'bubble', scale: [1.2, 3.2], mat: bubbleMaterial },
};

function creatures(kind, pal) {
  const k = KIND[kind]; if (!k) return null;
  // Pale and dim: these sweep close past the camera, and anything bright blooms out.
  const mat = k.mat ? k.mat() : new THREE.MeshBasicMaterial({ color: pal[3].clone().lerp(pal[2], 0.45).multiplyScalar(0.55), wireframe: !!k.wire });
  const mesh = new THREE.InstancedMesh(geo[kind](), mat, k.n); mesh.frustumCulled = false;
  const items = Array.from({ length: k.n }, (_, i) => {
    const a = Math.random() * Math.PI * 2, r = rnd(RING + 4, 70);
    // Fish keep in schools of twelve: they share a centre and swirl round it.
    const school = Math.floor(i / 12), sa = school * 2.4;
    return { a, r, x: Math.cos(a) * r, y: Math.sin(a) * r * 0.75, z: rnd(-240, 50), s: rnd(...k.scale), ph: rnd(0, 6.3), w: rnd(0.15, 0.4) * (Math.random() < 0.5 ? -1 : 1),
      cx: Math.cos(sa) * 42, cy: Math.sin(sa) * 26, cz: -60 - school * 45 };
  });
  return { mesh, update(dt, c) {
    const beat = 1 + 0.25 * c.pulse;
    items.forEach((p, i) => {
      let x = p.x, y = p.y, ry = 0, rx = 0, rz = 0, s = p.s * beat, sy = 1;
      switch (k.motion) {
        case 'school': {
          // The school's centre drifts towards the camera slower than the world, so the fish seem to swim ahead.
          p.cz += dt * c.speed * 6; if (p.cz > CAM_Z + 40) p.cz -= 300;
          const a = c.t * 0.9 + p.ph; x = p.cx + Math.cos(a) * 5; y = p.cy + Math.sin(a * 1.3) * 2.5; p.z = p.cz + Math.sin(a) * 6;
          ry = Math.PI + Math.sin(a) * 0.6 + Math.sin(c.t * 9 + p.ph) * 0.15; break;
        }
        case 'drift':
          p.z += dt * c.speed * 12; y = p.y + Math.sin(c.t * 0.8 + p.ph) * 3; x = p.x + Math.cos(c.t * 0.6 + p.ph) * 2;
          // Fireflies blink: off most of the time, a soft glow now and then, and a little brighter on the beat.
          s *= Math.max(0.05, Math.sin(c.t * 1.7 + p.ph * 3)) ** 2; break;
        case 'flap':
          p.z -= dt * c.speed * 4; sy = 1 + Math.sin(c.t * 7 + p.ph) * 2.5; ry = Math.PI + Math.sin(c.t * 0.5 + p.ph) * 0.4; rz = Math.sin(c.t * 1.2 + p.ph) * 0.3; break;
        case 'orbit':
          p.a += dt * p.w; x = Math.cos(p.a) * p.r; y = Math.sin(p.a) * p.r * 0.75; p.z += dt * c.speed * 10;
          ry = p.a; rx = c.t * p.w * 4; break;
        case 'hover':
          p.z += dt * c.speed * 12; y = p.y + Math.sin(c.t * 2 + p.ph) * 1.2; ry = c.t * 0.5 + p.ph; rz = Math.sin(c.t * 2 + p.ph) * 0.12; break;
        case 'rise':
          p.y += dt * (4 + p.s * 3); if (p.y > 60) p.y = -60; y = p.y; x = p.x + Math.sin(c.t + p.ph) * 2; p.z += dt * c.speed * 12;
          rx = c.t * 2 + p.ph; ry = c.t * 3; break;
        case 'stream':
          // Data runs past in fast lines, and every packet flickers a little on the beat.
          p.z += dt * c.speed * 45; s *= (Math.sin(c.t * 20 + p.ph * 7) > -0.6 ? 1 : 0.2); break;
        case 'bubble':
          // Bubbles float up in wobbly paths, stretching a little as they rise, and swell on the beat.
          p.y += dt * (3 + p.s); if (p.y > 60) p.y = -60; y = p.y; x = p.x + Math.sin(c.t * 0.9 + p.ph) * 3; p.z += dt * c.speed * 10;
          sy = 1 + Math.sin(c.t * 3 + p.ph) * 0.08; break;
      }
      if (p.z > CAM_Z + 50) p.z -= 300; if (p.z < -250) p.z += 300;
      const [bx, by] = c.bend(p.z);
      dummy.position.set(bx + x, by + y, p.z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(s, s * sy, s);
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  } };
}

// Set pieces last about eight seconds: fade in, play, fade out. k runs 0 to 1 over that time.
const PIECE_T = 8;
const fade = k => Math.min(1, k * 5, (1 - k) * 5);

const PIECE = {
  // A vast whale of light glides over from left to right, slow fins beating.
  // It is a whale of light, so it shows through the realm's walls (Tidal rides through the hall's arches,
  // which would hide it), blended additively so it reads as a glow rather than a solid shape in front.
  leviathan(pal) {
    const mat = new THREE.MeshBasicMaterial({ color: pal[1].clone().lerp(pal[3], 0.3).multiplyScalar(0.45), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    const g = new THREE.Group(), sph = new THREE.SphereGeometry(1, 16, 10);
    const body = new THREE.Mesh(sph, mat); body.scale.set(22, 6, 7);
    const fins = [-1, 1].map(sd => { const f = new THREE.Mesh(sph, mat); f.scale.set(5, 0.6, 12); f.position.set(-2, -2, sd * 9); g.add(f); return f; });
    const tail = new THREE.Mesh(sph, mat); tail.scale.set(3, 0.6, 9); tail.position.set(-24, 0, 0);
    g.add(body, tail);
    // The whale swims inside an outer group, which spark() turns to face the wave.
    const outer = new THREE.Group(); outer.add(g);
    return { group: outer, mats: [mat], update(k, c) {
      g.position.set(-160 + k * 320, 24 + Math.sin(k * 3) * 5, -105); g.rotation.set(0, 0, Math.sin(c.t * 0.7) * 0.06);
      fins.forEach((f, i) => f.rotation.x = Math.sin(c.t * 1.6) * 0.5 * (i ? 1 : -1)); tail.rotation.y = Math.sin(c.t * 1.6) * 0.35;
    } };
  },
  // Giant flowers burst open on both sides of the path and ride past.
  bloom(pal) {
    const N = 12, P = 7, mat = new THREE.MeshBasicMaterial({ color: pal[2].clone().multiplyScalar(0.7), transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(new THREE.ConeGeometry(2.2, 10, 4).translate(0, 5, 0), mat, N * P); mesh.frustumCulled = false;
    const fl = Array.from({ length: N }, (_, i) => ({ x: (i % 2 ? 1 : -1) * rnd(34, 55), y: rnd(-30, 10), z: -60 - i * 22, d: i * 0.04 }));
    return { group: mesh, mats: [mat], ride: true, update(k, c) {
      fl.forEach((f, i) => {
        f.z += c.dt * c.speed * 14; const open = Math.max(0, Math.min(1, (k - f.d) * 5)) * fade(k);
        const [bx, by] = c.bend(f.z);
        for (let j = 0; j < P; j++) {
          dummy.position.set(bx + f.x, by + f.y, f.z); dummy.rotation.set(0, 0, j / P * Math.PI * 2 + c.t * 0.2);
          dummy.rotateX(open * 1.2); dummy.scale.setScalar(Math.max(0.001, open) * (1 + 0.15 * c.pulse)); dummy.updateMatrix(); mesh.setMatrixAt(i * P + j, dummy.matrix);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
    } };
  },
  // Curtains of light ripple across the sky.
  aurora(pal) {
    const g = new THREE.Group(), mats = [], bands = [];
    [pal[1], pal[2], pal[3]].forEach((col, i) => {
      const geo = new THREE.PlaneGeometry(420, 34, 80, 1), mat = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(0.6), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const m = new THREE.Mesh(geo, mat); m.position.set(0, 58 + i * 12, -150 - i * 30); m.rotation.x = 0.35;
      bands.push({ m, base: geo.attributes.position.array.slice(), i }); mats.push(mat); g.add(m);
    });
    return { group: g, mats, update(k, c) {
      for (const b of bands) {
        const a = b.m.geometry.attributes.position;
        for (let v = 0; v < a.count; v++) { const x = b.base[v * 3]; a.array[v * 3 + 2] = Math.sin(x * 0.02 + c.t * 0.8 + b.i) * 18; a.array[v * 3 + 1] = b.base[v * 3 + 1] + Math.sin(x * 0.035 - c.t * 1.2 + b.i * 2) * 6; }
        a.needsUpdate = true;
      }
    } };
  },
  // A meteor shower streaks diagonally across the far sky.
  meteors(pal) {
    const N = 36, mat = new THREE.MeshBasicMaterial({ color: pal[2].clone().lerp(pal[3], 0.4).multiplyScalar(0.8), transparent: true, depthWrite: false });
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 1.1, 22, 5), mat, N); mesh.frustumCulled = false;
    const ms = Array.from({ length: N }, () => ({ x: rnd(-200, 200), y: rnd(40, 160), z: rnd(-220, -90), v: rnd(70, 120), d: rnd(0, 0.7) }));
    return { group: mesh, mats: [mat], update(k, c) {
      ms.forEach((m, i) => {
        const t = Math.max(0, k - m.d) * PIECE_T; let y = m.y - t * m.v, x = m.x - t * m.v * 0.8;
        if (k < m.d || y < -80) { dummy.scale.setScalar(0.0001); } else dummy.scale.setScalar(1);
        dummy.position.set(x, y, m.z); dummy.rotation.set(0, 0, -0.9); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    } };
  },
  // A long lit sky-train snakes across the city skyline.
  skytrain(pal) {
    const N = 16, mat = new THREE.MeshBasicMaterial({ color: pal[2].clone().multiplyScalar(0.75), transparent: true, depthWrite: false });
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(9, 2.6, 3), mat, N); mesh.frustumCulled = false;
    return { group: mesh, mats: [mat], update(k, c) {
      for (let i = 0; i < N; i++) {
        const x = -230 + k * 460 - i * 10, y = 34 + Math.sin(x * 0.02) * 8, z = -110 + Math.cos(x * 0.015) * 20;
        dummy.position.set(x, y, z); dummy.rotation.set(0, -Math.sin(x * 0.015) * 0.3, Math.cos(x * 0.02) * 0.16); dummy.scale.setScalar(1 + (i === 0 ? 0.2 : 0));
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    } };
  },
  // Neon's set piece: a crowd somewhere below lets go of a whole sky of paper lanterns at once, and they
  // rise past you on every side, swaying, into the rain.
  lanterns(pal) {
    const N = 70, mat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb46b').multiplyScalar(0.9), transparent: true, depthWrite: false });
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.1, 0.8, 2.2, 8), mat, N); mesh.frustumCulled = false;
    const ls = Array.from({ length: N }, (_, i) => ({ x: (i % 2 ? 1 : -1) * rnd(34, 140), z: rnd(-230, -40), v: rnd(14, 24), d: rnd(0, 0.4), ph: rnd(0, 6.3), s: rnd(1, 2.2) }));
    return { group: mesh, mats: [mat], update(k, c) {
      ls.forEach((l, i) => {
        const t = Math.max(0, k - l.d) * PIECE_T;
        if (k < l.d) dummy.scale.setScalar(0.0001); else dummy.scale.setScalar(l.s);
        dummy.position.set(l.x + Math.sin(c.t * 0.6 + l.ph) * 3, -40 + t * l.v, l.z); dummy.rotation.set(0, 0, Math.sin(c.t + l.ph) * 0.12);
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    } };
  },
  // The volcano erupts: lava arcs up from below on both sides and falls back, in bursts on the beat.
  eruption(pal) {
    const N = 160, mat = new THREE.MeshBasicMaterial({ color: pal[1].clone().lerp(pal[2], 0.4).multiplyScalar(0.8), transparent: true, depthWrite: false });
    const mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1.3), mat, N); mesh.frustumCulled = false;
    const ps = Array.from({ length: N }, (_, i) => ({ x: (i % 2 ? 1 : -1) * rnd(40, 70), z: rnd(-160, -60), vx: rnd(-8, 8), vy: rnd(45, 75), d: rnd(0, 0.55) }));
    return { group: mesh, mats: [mat], update(k, c) {
      ps.forEach((p, i) => {
        const t = (k - p.d) * PIECE_T;
        if (t < 0) { dummy.scale.setScalar(0.0001); } else {
          dummy.scale.setScalar(1 + c.pulse * 0.3); dummy.position.set(p.x + p.vx * t, -50 + p.vy * t - 9 * t * t, p.z); dummy.rotation.set(t * 3, t * 2, 0);
        }
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    } };
  },
  // A giant cube of goo drops in where you are looking, wobbles, then melts away into a puddle of drips.
  melt(pal) {
    const mat = gooMaterial(pal, { wob: 0.03, transparent: true, hazeK: 0.002 });
    const cube = new THREE.Mesh(meltCubeGeo(31), mat); cube.frustumCulled = false;
    const g = new THREE.Group(); g.add(cube);
    // The shader takes its opacity from a uniform, so the fade in buildLife sets it through this.
    const fadeMat = { set opacity(v) { mat.uniforms.opacity.value = v; } };
    return { group: g, mats: [fadeMat], update(k) {
      // Drops in over the first second, holds and wobbles, then sags: it gets lower and wider as it melts.
      const drop = Math.min(1, k * 6), melt = Math.max(0, (k - 0.35) / 0.65);
      const h = 1 - melt * 0.85, w = 1 + melt * 0.7, S = 50;
      // High and far, so it fills the sky above the wave instead of sitting behind the targets.
      cube.position.set(0, 58 + (1 - drop) ** 2 * 90 - melt * 22, -190);
      cube.rotation.set(0.35 * (1 - melt), 0.6 + k * 0.8, 0.2 * (1 - melt));
      cube.scale.set(S * w, S * h, S * w);
    } };
  },
  // A glitch storm: huge wireframe blocks flicker in and jump about on the beat.
  glitch(pal) {
    const N = 14, mat = new THREE.MeshBasicMaterial({ color: pal[2].clone().multiplyScalar(0.7), wireframe: true, transparent: true, depthWrite: false });
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, N); mesh.frustumCulled = false;
    let step = -1; const bs = Array.from({ length: N }, () => ({}));
    const place = b => { const a = rnd(0, 6.3), r = rnd(45, 90); Object.assign(b, { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.7, z: rnd(-180, -70), sx: rnd(6, 26), sy: rnd(4, 20), sz: rnd(6, 26), on: Math.random() < 0.7 }); };
    return { group: mesh, mats: [mat], update(k, c) {
      // Jumps eight times a second, so it reads as a stutter rather than a smooth move.
      const s = Math.floor(k * PIECE_T * 8); if (s !== step) { step = s; bs.forEach(b => (Math.random() < 0.35 || b.x === undefined) && place(b)); }
      bs.forEach((b, i) => {
        dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(b.on ? b.sx : 0.0001, b.sy, b.sz); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    } };
  },
};

// life is the stage's { creature, piece }; pal is its palette as THREE.Colors.
export function buildLife(life, pal) {
  if (!life) return null;
  const g = new THREE.Group(), cr = creatures(life.creature, pal);
  if (cr) g.add(cr.mesh);
  const pc = PIECE[life.piece]?.(pal);
  if (pc) { pc.group.visible = false; g.add(pc.group); }
  let T = -1;
  return {
    group: g,
    // Starts the world's set piece where the camera is facing ({ yaw, pitch }, see VIEWS), so it
    // is seen whichever way the wave turns; it plays once and hides itself again. Pieces that ride
    // the path (the flowers) already line both sides, so they stay put.
    spark(v) {
      if (!pc) return; T = 0; pc.group.visible = true;
      if (!pc.ride && v) pc.group.rotation.set(v.pitch, -v.yaw, 0, 'YXZ');
    },
    update(dt, c) {
      if (life.creature === 'bubble') tick(c.t, c.pulse);
      cr?.update(dt, c);
      if (pc && T >= 0) {
        T += dt; const k = T / PIECE_T;
        if (k >= 1) { T = -1; pc.group.visible = false; return; }
        pc.mats.forEach(m => m.opacity = fade(k)); pc.update(k, { ...c, dt });
      }
    },
    dispose() { g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); },
  };
}
