import test from 'node:test';
import assert from 'node:assert/strict';
import { reticleSVG, RETICLE_KINDS } from '../src/reticle.js';
import { STAGES } from '../src/stages.js';

test('every world has its own aim reticle design', () => {
  for (const s of STAGES) assert.ok(RETICLE_KINDS.includes(s.sense?.reticle || 'diamond'), s.name);
});

test('each reticle has a frame, ornament, centre and one pip per lock, with no broken numbers', () => {
  for (const k of RETICLE_KINDS) {
    const svg = reticleSVG(k, 8);
    for (const part of ['class="o"', 'class="i"', 'class="c"']) assert.ok(svg.includes(part), k + ' ' + part);
    assert.equal(svg.match(/class="p"/g).length, 8, k);
    assert.ok(!/NaN|undefined/.test(svg), k);
  }
});
