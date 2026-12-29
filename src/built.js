// Guardians built in code, standing in for a generated model when the model doesn't suit (Hayden, Dec 29:
// Orbit's moon came out of the generator as a tall upright pillar under its cap, and he asked for a shape that
// doesn't read as phallic). Each returns the same { geo, map, aspect } a loaded guardian gives (art.js
// normalise()), centred on its middle with its largest side 1, so world.js shows it exactly like a model.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Every piece is painted from one canvas atlas, so the whole guardian stays one mesh and one draw call.
// A piece's UVs are squeezed into its own rectangle of the atlas by uvInto().
function uvInto(g, [u0, v0, u1, v1], fn) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const [s, t] = fn(v, i);
    uv[i * 2] = u0 + (u1 - u0) * Math.min(1, Math.max(0, s)); uv[i * 2 + 1] = v0 + (v1 - v0) * Math.min(1, Math.max(0, t));
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// The atlas: the moon's face on the left half, and on the right the back of the moon, the knitted cap's
// stripes, the cloud and the star.
const FACE = [0, 0, 0.5, 1], BACK = [0.52, 0.52, 0.74, 0.98], CAP = [0.76, 0.02, 0.98, 0.98], CLOUD = [0.52, 0.02, 0.74, 0.24], STAR = [0.52, 0.27, 0.74, 0.49];
function paintAtlas() {
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), px = r => [r[0] * W, (1 - r[3]) * H, (r[2] - r[0]) * W, (r[3] - r[1]) * H];
  // The face, as seen from the front: a warm cream moon.
  const [fx, fy, fw, fh] = px(FACE), cx = fx + fw / 2, cy = fy + fh / 2, R = fw / 2;
  let gr = x.createRadialGradient(cx - R * 0.25, cy - R * 0.3, R * 0.1, cx, cy, R);
  gr.addColorStop(0, '#fff6d8'); gr.addColorStop(0.7, '#f3dc9c'); gr.addColorStop(1, '#d9b56e');
  x.fillStyle = gr; x.fillRect(fx, fy, fw, fh);
  // Soft craters, so it is plainly a moon even with its eyes closed.
  [[0.3, 0.22, 0.07], [0.72, 0.28, 0.05], [0.2, 0.62, 0.05], [0.78, 0.7, 0.08], [0.55, 0.85, 0.04], [0.42, 0.15, 0.035]].forEach(([u, v, r]) => {
    const g2 = x.createRadialGradient(fx + u * fw, fy + v * fh, 0, fx + u * fw, fy + v * fh, r * fw);
    g2.addColorStop(0, 'rgba(190,150,90,.55)'); g2.addColorStop(0.8, 'rgba(200,160,100,.25)'); g2.addColorStop(1, 'rgba(255,240,200,0)');
    x.fillStyle = g2; x.beginPath(); x.arc(fx + u * fw, fy + v * fh, r * fw, 0, 7); x.fill();
  });
  // A crescent of night shadow down its right side keeps the old crescent-moon idea inside a round shape.
  x.save(); x.beginPath(); x.rect(fx, fy, fw, fh); x.clip();
  gr = x.createRadialGradient(cx - R * 0.55, cy, R * 0.9, cx - R * 0.55, cy, R * 1.5);
  gr.addColorStop(0, 'rgba(40,40,110,0)'); gr.addColorStop(0.35, 'rgba(40,40,110,.55)'); gr.addColorStop(1, 'rgba(30,30,90,.8)');
  x.fillStyle = gr; x.fillRect(fx, fy, fw, fh); x.restore();
  // Closed, sleeping eyes with lashes, rosy cheeks and a small content smile.
  x.strokeStyle = '#5a3a2a'; x.lineCap = 'round'; x.lineWidth = fw * 0.018;
  for (const s of [-1, 1]) {
    const ex = cx + s * fw * 0.16, ey = cy - fh * 0.04;
    x.beginPath(); x.arc(ex, ey, fw * 0.075, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke();
    for (const a of [0.3, 0.5, 0.7]) { const ang = a * Math.PI; x.beginPath(); x.moveTo(ex + Math.cos(ang) * fw * 0.075, ey + Math.sin(ang) * fw * 0.075); x.lineTo(ex + Math.cos(ang) * fw * 0.105, ey + Math.sin(ang) * fw * 0.105); x.stroke(); }
    const cg = x.createRadialGradient(ex + s * fw * 0.04, ey + fh * 0.12, 0, ex + s * fw * 0.04, ey + fh * 0.12, fw * 0.08);
    cg.addColorStop(0, 'rgba(255,120,140,.6)'); cg.addColorStop(1, 'rgba(255,120,140,0)');
    x.fillStyle = cg; x.beginPath(); x.arc(ex + s * fw * 0.04, ey + fh * 0.12, fw * 0.08, 0, 7); x.fill();
  }
  x.beginPath(); x.arc(cx, cy + fh * 0.1, fw * 0.07, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke();
  // The back of the moon: plain cream.
  let [bx, by, bw, bh] = px(BACK); x.fillStyle = '#e8cf8e'; x.fillRect(bx, by, bw, bh);
  // The cap: deep blue knit with pale stripes and a dotted stitch texture.
  [bx, by, bw, bh] = px(CAP); x.fillStyle = '#2b2f7a'; x.fillRect(bx, by, bw, bh);
  for (let k = 0; k < 9; k++) { x.fillStyle = k % 2 ? '#8fa8ff' : '#3a3f9a'; x.fillRect(bx, by + k / 9 * bh, bw, bh / 18); }
  x.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 400; i++) x.fillRect(bx + Math.random() * bw, by + Math.random() * bh, 3, 2);
  // The cloud and the star.
  [bx, by, bw, bh] = px(CLOUD); x.fillStyle = '#f4f1ff'; x.fillRect(bx, by, bw, bh);
  [bx, by, bw, bh] = px(STAR); x.fillStyle = '#ffd95a'; x.fillRect(bx, by, bw, bh);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// A five-pointed star, puffed out a little so it reads from the side too.
function starGeo(r) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
  return new THREE.ExtrudeGeometry(s, { depth: r * 0.35, bevelEnabled: true, bevelSize: r * 0.12, bevelThickness: r * 0.12, bevelSegments: 2 }).translate(0, 0, -r * 0.17);
}
const plain = g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; };

// The Sleeping Moon, Orbit's guardian: a whole round moon (a flattened ball, so it is a disc from the front
// and never a column) with a sleeping face, a floppy knitted nightcap that droops to one side and ends in a
// star, and a row of soft clouds tucked under its chin like a blanket.
export function sleepingMoon() {
  const parts = [];
  const moon = plain(new THREE.SphereGeometry(0.5, 48, 32)).scale(1, 1, 0.62);
  // The face is painted straight on from the front; the back half gets plain moon.
  parts.push(uvInto(moon, FACE, (v, i) => (moon.attributes.normal.getZ(i) > -0.05 ? [v.x + 0.5, v.y + 0.5] : [0.5, 0.5])));
  // Faces that look backwards are moved into the plain BACK patch instead of reusing the face.
  const n = moon.attributes.normal, uv = moon.attributes.uv;
  for (let i = 0; i < n.count; i += 3) if (n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2) < -0.15) for (let k = 0; k < 3; k++) uv.setXY(i + k, (BACK[0] + BACK[2]) / 2, (BACK[1] + BACK[3]) / 2);

  // The nightcap: a brim round the top of the head, then a chain of shrinking knitted lobes that rises,
  // bends over and flops down beside the moon's right cheek, so the outline stays wide rather than tall.
  const tilt = new THREE.Euler(0, 0, -0.35);
  const brim = plain(new THREE.TorusGeometry(0.3, 0.07, 10, 32)).rotateX(Math.PI / 2).scale(1, 1, 0.75);
  brim.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(tilt)).translate(0.06, 0.38, 0);
  parts.push(uvInto(brim, CAP, () => [0.5, 0.06]));
  const path = new THREE.CatmullRomCurve3([[0.06, 0.4], [0.14, 0.58], [0.3, 0.68], [0.48, 0.62], [0.6, 0.46], [0.66, 0.26]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
  const N = 22;
  for (let k = 0; k < N; k++) {
    const t = k / (N - 1), p = path.getPoint(t), r = 0.27 * (1 - t) + 0.05 * t;
    const lobe = plain(new THREE.SphereGeometry(r, 16, 12)).scale(1, 1, 0.85).translate(p.x, p.y, p.z);
    parts.push(uvInto(lobe, CAP, () => [0.5, 0.12 + t * 0.85]));
  }
  const tip = path.getPoint(1);
  const star = plain(starGeo(0.1)).rotateZ(0.3).translate(tip.x + 0.02, tip.y - 0.1, 0);
  parts.push(uvInto(star, STAR, () => [0.5, 0.5]));

  // The blanket of clouds along the bottom, a little in front of the moon.
  [[-0.42, -0.36, 0.14], [-0.24, -0.44, 0.17], [-0.03, -0.47, 0.18], [0.19, -0.44, 0.16], [0.38, -0.37, 0.13], [-0.13, -0.38, 0.12], [0.08, -0.37, 0.12], [0.28, -0.32, 0.1]].forEach(([x, y, r], i) => {
    const puff = plain(new THREE.SphereGeometry(r, 16, 12)).scale(1, 0.8, 0.8).translate(x, y, 0.16 + (i % 3) * 0.03);
    parts.push(uvInto(puff, CLOUD, () => [0.5, 0.5]));
  });

  const geo = mergeGeometries(parts);
  // Centred on its middle with its largest side 1, as art.js normalise() leaves a loaded guardian.
  geo.computeBoundingBox(); const b = geo.boundingBox, size = b.getSize(new THREE.Vector3()), k = 1 / Math.max(size.x, size.y, size.z);
  geo.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -(b.min.z + b.max.z) / 2).scale(k, k, k);
  return { geo, map: paintAtlas(), aspect: size.x / size.y };
}

// Worlds whose guardian is built here instead of loaded from assets/worlds/<id>/guardian.glb.
export const BUILT_GUARDIANS = { orbit: sleepingMoon };

// For tools/debug/decor.html, which shows each piece in a row.
export const _builtGeo = () => ({ moon: sleepingMoon() });
