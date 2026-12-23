import test from 'node:test';
import assert from 'node:assert/strict';
import { edgeSpot, gather, INSET, MOST } from '../src/indicators.js';
import { driftAt, DRIFT } from '../src/steer.js';

const W = 1000, H = 600;
test('an arrow sits on the edge nearest the enemy and points at it', () => {
  const r = edgeSpot(50, 0, -10, W, H); assert.equal(r.x, W - INSET.x); assert.equal(Math.abs(r.angle), 0);
  assert.equal(edgeSpot(-50, 0, -10, W, H).x, INSET.x);
  const up = edgeSpot(0, 50, -10, W, H); assert.ok(Math.abs(up.y - INSET.top) < 1e-6); assert.equal(up.angle, -90);
  assert.ok(Math.abs(edgeSpot(0, -50, -10, W, H).y - (H - INSET.bottom)) < 1e-6);
});
test('an enemy behind points to a side, even when it is dead behind or high up', () => {
  assert.equal(edgeSpot(0, 0, 40, W, H).x, W - INSET.x);
  assert.equal(edgeSpot(-10, 12, 40, W, H).x, INSET.x);
});
test('arrows always stay inside the view, on a laptop and a phone', () => {
  for (const [w, h] of [[W, H], [390, 520]]) for (let a = 0; a < 63; a++) for (const z of [-20, 0, 5, 40]) {
    const s = edgeSpot(Math.cos(a / 10) * 30, Math.sin(a / 10) * 30, z, w, h);
    assert.ok(s.x >= INSET.x - 1e-6 && s.x <= w - INSET.x + 1e-6 && s.y >= INSET.top - 1e-6 && s.y <= h - INSET.bottom + 1e-6);
  }
});
test('close arrows join into a count led by the danger, and there are never too many', () => {
  const m = (x, danger, near, key) => ({ x, y: 0, angle: 0, danger, near, key });
  const g = gather([m(0, false, 0.9, 'a'), m(20, true, 0.1, 'b'), m(500, false, 0.5, 'c')]);
  assert.deepEqual(g.map(o => [o.key, o.n]), [['b', 2], ['c', 1]]);
  assert.equal(gather(Array.from({ length: 20 }, (_, i) => m(i * 100, false, 0, i))).length, MOST);
});
test('the drift is slow, starts in the middle, repeats, and can be turned off', () => {
  assert.ok(Math.hypot(driftAt(0).x, driftAt(0).y) < 1e-9);
  assert.ok(Math.abs(driftAt(3).x - driftAt(31).x) < 1e-9);
  for (let p = 0; p < 28; p += 0.1) { const a = driftAt(p), b = driftAt(p + 0.1); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) / 0.1 < 1); assert.ok(Math.abs(a.x) <= DRIFT.x); }
  assert.equal(driftAt(7, 0).x, 0);
});
