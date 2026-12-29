// Code-built decorations for the worlds' realms (Hayden's art direction of Dec 29): wreaths and tropical
// plants for Verdant, ice castles and diamond clusters for Frost, string lights, cut-paper banners and moon
// gates for Neon, and the like. Each kind is one painted geometry (several coloured pieces merged, lit from
// above in their vertex colours, since the realms are unlit) placed many times as one InstancedMesh, so a
// whole kind costs a single draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LO, L, rnd, dummy, wrap } from './scenery.js';

const C = c => (c instanceof THREE.Color ? c : new THREE.Color(c));

// Merges coloured pieces into one geometry. Each piece is [geometry, colour, glow]: a glowing piece keeps
// its full colour (lamps, bulbs, lava), the rest are shaded darker underneath, lighter on top.
export function painted(parts, shade = [0.45, 0.6]) {
  const list = parts.map(([g, col, glow]) => {
    g = g.index ? g.toNonIndexed() : g.clone(); g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const n = g.attributes.normal, out = new Float32Array(n.count * 3), c = C(col), t = new THREE.Color();
    for (let i = 0; i < n.count; i++) {
      t.copy(c).multiplyScalar(glow ? (glow === true ? 1.35 : glow) : shade[0] + shade[1] * (0.5 + 0.5 * n.getY(i)));
      out.set([t.r, t.g, t.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(out, 3)); return g;
  });
  return mergeGeometries(list);
}

// A piece moved, turned and scaled in place (so painted() parts read as one line each).
export function at(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return g.clone().scale(sx, sy, sz).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
}

// Copies of one painted geometry spread along the ride, scrolling with it like the rest of the scenery.
// place(i) gives each copy { x, y, s, ry } and optionally rx, rz, sway (a gentle rock), spin (turns slowly
// about its own axis), bob (floats up and down) and par (how fast it scrolls: below 1 for far things).
export function strew(geo, n, place, { side = THREE.FrontSide, fog = true } = {}) {
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side, fog }), n); m.frustumCulled = false;
  const z0 = rnd(0, L / n), items = Array.from({ length: n }, (_, i) => ({ z: LO + z0 + i * (L / n) + rnd(-4, 4), ph: rnd(0, 6.3), rx: 0, rz: 0, sway: 0, spin: 0, bob: 0, par: 1, y: 0, ...place(i) }));
  return { mesh: m, items, update(dt, c, off) {
    items.forEach((p, i) => {
      const z = wrap(p.z + off * p.par), [bx] = c.bend(z);
      dummy.position.set(bx + p.x, p.y + Math.sin(c.t * 0.6 + p.ph) * p.bob, z);
      dummy.rotation.set(p.rx + Math.sin(c.t * 0.5 + p.ph) * p.sway * 0.5, p.ry + c.t * p.spin, p.rz + Math.sin(c.t * 0.7 + p.ph) * p.sway);
      dummy.scale.setScalar(p.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  } };
}

// A cord slung between two points, sagging in the middle, with things hung along it at even spacing
// (bulbs, flags, flowers). One span is one geometry, 1 unit wide, so strew() can lay it across the way at
// any width. hang(u) gives the painted pieces for the thing at that point along the cord.
export function swag(per, sag, cord, hang) {
  const pts = Array.from({ length: 17 }, (_, k) => { const u = k / 16; return new THREE.Vector3(u - 0.5, -Math.sin(u * Math.PI) * sag, 0); });
  const parts = [[new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0035, 4), cord]];
  for (let k = 0; k < per; k++) {
    const u = (k + 0.5) / per;
    for (const [g, col, glow] of hang(u, k)) parts.push([g.clone().translate(u - 0.5, -Math.sin(u * Math.PI) * sag, 0), col, glow]);
  }
  return painted(parts);
}

// A canvas texture painted once, for patterns the vertex colours can't carry (tiles, faces).
export function canvasTex(w, h, draw) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
