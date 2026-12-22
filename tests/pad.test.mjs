import test from 'node:test';
import assert from 'node:assert/strict';
import { stick, aimOf, readPad, DEADZONE, BTN } from '../src/pad.js';

test('small stick tilts inside the deadzone read as zero', () => {
  assert.deepEqual(stick(DEADZONE * 0.9, 0), { x: 0, y: 0 });
  assert.deepEqual(stick(0.05, -0.05), { x: 0, y: 0 });
});
test('full tilt reads as full speed, and the curve keeps small tilts fine', () => {
  const f = stick(1, 0); assert.ok(Math.abs(f.x - 1) < 1e-9);
  const half = stick(0.5, 0); assert.ok(half.x > 0 && half.x < 0.5);
  const d = stick(-0.7071, 0.7071); assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1) < 0.01 && d.x < 0 && d.y > 0);
});
test('whichever stick is tilted more aims', () => {
  assert.ok(aimOf([0.2, 0, -1, 0]).x < -0.9);
  assert.ok(aimOf([1, 0, 0.3, 0]).x > 0.9);
});
test('A, either trigger or the right bumper holds the lock', () => {
  const pad = (i, v = 1) => ({ axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, j) => ({ pressed: j === i && v === 1, value: j === i ? v : 0 })) });
  for (const b of [BTN.A, BTN.RB]) assert.equal(readPad(pad(b)).lock, true);
  assert.equal(readPad(pad(BTN.RT, 0.6)).lock, true);
  assert.equal(readPad(pad(BTN.RT, 0.2)).lock, false);
  assert.equal(readPad(pad(BTN.START)).start, true);
  assert.equal(readPad(pad(BTN.DOWN)).down, true);
  assert.equal(readPad(pad(-1)).lock, false);
  // X, Y or the left bumper lets a Crescendo go, and none of them locks.
  for (const b of [BTN.X, BTN.Y, BTN.LB]) { assert.equal(readPad(pad(b)).power, true); assert.equal(readPad(pad(b)).lock, false); }
  assert.equal(readPad(pad(BTN.A)).power, false);
});
