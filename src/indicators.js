// Arrows on the edge of the view that point at enemies you can't see (Hayden, Dec 22: "I want indicators for
// enemy locations"). The placing and grouping here are plain maths with no three.js, so node can test them; the
// small Indicators class at the end draws the result as SVG arrows over the canvas.

// How far in from each edge the arrows sit. The top and bottom leave room for the score and the lock pips.
export const INSET = { x: 30, top: 74, bottom: 78 };
// Arrows closer together than this join into one with a count, so a whole wave off to one side reads as one sign.
export const JOIN = 54;
// Never more than this many at once: past that they stop telling you anything.
export const MOST = 6;
// An enemy this close (in seconds) to flying past can't be reached any more, so its arrow would only flicker.
export const TOO_LATE = 0.35;

// Where on the edge to point for something at (x, y, z) in the camera's own space (x right, y up, and three.js
// cameras look down -z). Returns the arrow's place in CSS pixels and its angle (0 right, 90 down).
export function edgeSpot(x, y, z, W, H, inset = INSET) {
  // Something behind you is reached by turning round, not by looking up or down, so the further behind it is, the
  // more its arrow slides to the left or right edge. Dead behind picks the right.
  const len = Math.hypot(x, y, z) || 1, flat = z > 0 ? Math.max(0.2, 1 - 1.5 * z / len) : 1;
  let dx = x, dy = -y * flat;
  if (Math.hypot(dx, dy) < 1e-3 * len) { dx = 1; dy = 0; }
  const cx = W / 2, cy = (inset.top + H - inset.bottom) / 2, hw = Math.max(1, W / 2 - inset.x), hh = Math.max(1, (H - inset.top - inset.bottom) / 2);
  // The ray from the middle of the view stops at whichever side it meets first.
  const k = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) * 180 / Math.PI };
}

// Joins arrows that would overlap. Each mark is { x, y, angle, danger, near, key }: danger is something that will
// hurt you, near runs from 0 (far) to 1 (about to arrive). Dangerous and close ones lead, so they keep their
// exact place and the others are counted into them.
export function gather(marks, join = JOIN, most = MOST) {
  const out = [];
  for (const m of [...marks].sort((a, b) => (b.danger - a.danger) || (b.near - a.near))) {
    const g = out.find(o => (o.x - m.x) ** 2 + (o.y - m.y) ** 2 < join * join);
    if (g) g.n++; else out.push({ ...m, n: 1 });
  }
  return out.slice(0, most);
}

// A plain arrowhead for an enemy, and a double one for danger, so the two differ in shape as well as colour.
const ARROW = '<svg viewBox="-16 -16 32 32" aria-hidden="true"><path d="M-7-10L10 0L-7 10L-2 0Z"/><path class="d" d="M-14-9L-9 0L-14 9"/></svg><b></b>';

export class Indicators {
  constructor(el) { this.el = el; this.live = new Map(); }
  // marks: as for gather(). Each arrow stays with its leading enemy, so it slides along the edge instead of jumping.
  draw(marks) {
    const seen = new Set();
    for (const m of gather(marks)) {
      let e = this.live.get(m.key);
      if (!e) { e = document.createElement('i'); e.innerHTML = ARROW; this.el.append(e); this.live.set(m.key, e); }
      seen.add(m.key);
      e.className = m.danger ? 'danger' : '';
      e.style.transform = `translate(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px)`;
      e.firstChild.style.transform = `rotate(${m.angle.toFixed(1)}deg) scale(${(0.8 + 0.45 * m.near).toFixed(2)})`;
      // The count sits on the inner side of the arrow, so it never runs off the screen.
      const a = m.angle * Math.PI / 180, b = e.lastChild, n = m.n > 1 ? String(m.n) : '';
      if (b.textContent !== n) b.textContent = n;
      b.style.transform = `translate(-50%,-50%) translate(${(-Math.cos(a) * 30).toFixed(1)}px,${(-Math.sin(a) * 30).toFixed(1)}px)`;
    }
    for (const [k, e] of this.live) if (!seen.has(k)) { e.remove(); this.live.delete(k); }
  }
  clear() { if (this.live.size) this.draw([]); }
}
