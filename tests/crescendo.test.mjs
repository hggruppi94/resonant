import test from 'node:test';
import assert from 'node:assert/strict';
import { chargeFor, cresSeconds, twinOf, missCombo, comboMark, bonusSpot, chargesIn, chargeSquad, buildWave, seeded } from '../src/rules.js';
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
test('every enemy has a double that stays in view and apart from it', () => {
  for (const s of STAGES) for (let w = 0; w < 4; w++) for (const e of buildWave(s, w, 1.4, seeded(w + 9))) {
    const t = twinOf(e);
    assert.equal(t.type, e.type); assert.equal(t.at, e.at); assert.equal(t.twin, true);
    assert.ok(Math.abs(t.x - e.x) >= 0.6 && Math.abs(t.x) <= 1.76, `${s.id} ${e.x} ${t.x}`);
    if (e.grp) assert.notEqual(t.grp, e.grp);
  }
});
test('every wave has its charges, straight and inside the view', () => {
  assert.deepEqual([0, 1, 2, 3].map(chargesIn), [1, 1, 2, 2]);
  assert.equal(chargeSquad(1, 0, 0).length, 5);
  for (const s of STAGES) for (let w = 0; w < 4; w++) {
    const r = buildWave(s, w, 1, seeded(w + 3)).filter(e => e.rush);
    assert.equal(r.length, chargesIn(w) * 5);
    for (const e of r) assert.ok(Math.abs(e.x) <= 1.6 && Math.abs(e.y) <= 1 && !e.vx && !e.vy);
  }
});
test('a miss halves the combo instead of ending it', () => {
  assert.equal(missCombo(41), 20); assert.equal(missCombo(1), 0); assert.equal(missCombo(0), 0);
  assert.deepEqual([0, 24, 25, 50].map(comboMark), [false, false, true, true]);
});
test('the pairs in a guardian fight stay inside the view', () => {
  for (let i = 0; i < 80; i++) { const p = bonusSpot(i); assert.ok(p.x > 0.25 && p.x <= 1.6 && Math.abs(p.y) <= 1, `note ${i}`); }
});
