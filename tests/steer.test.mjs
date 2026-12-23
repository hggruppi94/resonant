import test from 'node:test';
import assert from 'node:assert/strict';
import { edgePush, steer, aimFrom, EDGE, MAX_YAW, MAX_PITCH, PAN, panFor, panStep } from '../src/steer.js';

test('only the outer part of the view pushes', () => {
  assert.equal(edgePush(0), 0); assert.equal(edgePush(EDGE), 0); assert.equal(edgePush(-0.5), 0);
  assert.equal(edgePush(1), 1); assert.equal(edgePush(-1), -1);
  const mid = (1 + EDGE) / 2; assert.ok(Math.abs(edgePush(mid) - 0.5) < 1e-9);
});
test('aiming at the right edge turns right, the top edge looks up', () => {
  let o = { yaw: 0, pitch: 0 };
  for (let i = 0; i < 30; i++) o = steer(o, { x: 1, y: -1 }, 1 / 60);
  assert.ok(o.yaw > 0.3 && o.pitch > 0.15, JSON.stringify(o));
});
test('aiming inside the view never turns the camera', () => {
  let o = { yaw: 0, pitch: 0 };
  for (let i = 0; i < 120; i++) o = steer(o, { x: 0.6, y: -0.6 }, 1 / 60);
  assert.equal(o.yaw, 0); assert.equal(o.pitch, 0);
});
test('the turn stops at its limits', () => {
  let o = { yaw: 0, pitch: 0 };
  for (let i = 0; i < 600; i++) o = steer(o, { x: -1, y: 1 }, 1 / 60);
  assert.ok(o.yaw >= -MAX_YAW && o.yaw < -MAX_YAW * 0.9); assert.ok(o.pitch >= -MAX_PITCH && o.pitch < -MAX_PITCH * 0.9);
});
test('off the edge the camera waits, then eases back to the ride', () => {
  let o = { yaw: 1, pitch: 0.3 };
  o = steer(o, null, 0.5); assert.equal(o.yaw, 1);
  for (let i = 0; i < 300; i++) o = steer(o, { x: 0, y: 0 }, 1 / 60);
  assert.ok(Math.abs(o.yaw) < 0.1 && Math.abs(o.pitch) < 0.05, JSON.stringify(o));
});
test('screen positions map to -1..1 from the centre', () => {
  assert.deepEqual(aimFrom(50, 25, 100, 50), { x: 0, y: 0 });
  assert.deepEqual(aimFrom(100, 0, 100, 50), { x: 1, y: -1 });
});
test('the pan follows the middle of the enemies, within its limit, and ignores ones long gone', () => {
  assert.equal(panFor([]), 0);
  assert.ok(Math.abs(panFor([{ off: 0.2, w: 1 }, { off: 0.6, w: 1 }]) - 0.4) < 1e-9);
  assert.equal(panFor([{ off: 1.4, w: 1 }]), PAN.MAX); assert.equal(panFor([{ off: 2, w: 1 }]), 0); assert.equal(panFor([{ off: -0.5, w: 1 }]), 0);
});
test('the pan moves smoothly, never past its top speed, and never swings back while you hold', () => {
  let p = 0; for (let i = 0; i < 600; i++) { const n = panStep(p, 0.6, 1 / 60, false); assert.ok(n >= p && n - p <= PAN.SPEED / 60 + 1e-9); p = n; }
  assert.ok(Math.abs(p - 0.6) < 0.01);
  assert.equal(panStep(p, 0, 1 / 60, true), p); assert.ok(panStep(p, 0.8, 1 / 60, true) > p); assert.ok(panStep(p, 0, 1 / 60, false) < p);
});
