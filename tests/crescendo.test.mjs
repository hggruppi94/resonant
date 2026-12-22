import test from 'node:test';
import assert from 'node:assert/strict';
import { CRES, chargeFor, cresSeconds, wantsLock, shotDamage, missCombo, comboMark, bonusSpot } from '../src/rules.js';
import { STAGES } from '../src/stages.js';

test('playing well fills the meter faster, and it takes 32 to 72 kills', () => {
  assert.ok(chargeFor(true, true) > chargeFor(true, false) && chargeFor(true, false) > chargeFor(false, false));
  assert.equal(Math.ceil(1 / chargeFor(false, false)), 72);
  assert.equal(Math.ceil(1 / chargeFor(true, true)), 32);
});
test('a Crescendo lasts eight bars in every world', () => {
  assert.equal(cresSeconds(120), 16);
  for (const s of STAGES) assert.ok(cresSeconds(s.bpm) > 12 && cresSeconds(s.bpm) <= 20, s.id);
});
test('its shots hit twice as hard, except on the guardian', () => {
  assert.equal(shotDamage('big', true), CRES.DMG); assert.equal(shotDamage('big', false), 1); assert.equal(shotDamage('core', true), 1);
});
test('a target takes only as many locks as it needs', () => {
  assert.equal(wantsLock({ pend: 1, hp: 3 }, 2), true);
  assert.equal(wantsLock({ pend: 2, hp: 3 }, 2), false);
  assert.equal(wantsLock({ pend: 2, hp: 3 }), true);
  assert.equal(wantsLock({ pend: 1, hp: 1 }), false);
});
test('a miss halves the combo instead of ending it', () => {
  assert.equal(missCombo(41), 20); assert.equal(missCombo(1), 0); assert.equal(missCombo(0), 0);
  assert.deepEqual([0, 24, 25, 50].map(comboMark), [false, false, true, true]);
});
test('bonus notes stay inside the view', () => {
  for (let i = 0; i < 80; i++) { const p = bonusSpot(i); assert.ok(Math.abs(p.x) <= 1.6 && Math.abs(p.y) <= 1, `note ${i}`); }
});
