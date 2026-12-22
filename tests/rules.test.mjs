// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES, validateStage, SCALES, VIEWS, CREATURES, PIECES, ENEMIES } from '../src/stages.js';
import { degToMidi, nextSixteenth, isOnBeat, volleyMult, scoreFor, volleyDegrees, layerFor, direct, buildWave, seeded, MAX_LOCKS, viewDir, turn, realmFor } from '../src/rules.js';

test('every stage is playable and ids are unique', () => {
  for (const s of STAGES) assert.deepEqual(validateStage(s), [], s.id);
  assert.equal(new Set(STAGES.map(s => s.id)).size, STAGES.length);
});

test('stages climb in tempo from first to last', () => {
  for (let i = 1; i < STAGES.length; i++) assert.ok(STAGES[i].bpm > STAGES[i - 1].bpm, STAGES[i].id);
});

test('validateStage catches a bad stage', () => {
  const bad = { ...STAGES[0], palette: ['#ffffff', '#000000', '#000000', '#000000'], scale: 'nope', waves: ['rain'] };
  const problems = validateStage(bad);
  assert.ok(problems.some(p => p.includes('background')));
  assert.ok(problems.includes('scale') && problems.includes('waves'));
});

test('scale degrees wrap into octaves both ways', () => {
  const s = { scale: 'major', root: 60 };
  assert.equal(degToMidi(s, 0), 60);
  assert.equal(degToMidi(s, 7), 72);
  assert.equal(degToMidi(s, -1), 59);
  const p = { scale: 'minpenta', root: 50 };
  assert.equal(degToMidi(p, SCALES.minpenta.length), 62);
});

test('shots land on the next sixteenth, never too soon', () => {
  const q = 0.125;
  assert.equal(nextSixteenth(10.01, 10, q), 10.125);
  assert.equal(nextSixteenth(10.12, 10, q), 10.25); // 10.125 is under 15 ms away
  const t = nextSixteenth(10.3, 10, q);
  assert.ok(Math.abs(((t - 10) / q) - Math.round((t - 10) / q)) < 1e-9);
});

test('on-beat window works either side of the beat', () => {
  assert.ok(isOnBeat(10.05, 10, 0.5));
  assert.ok(isOnBeat(10.45, 10, 0.5));
  assert.ok(!isOnBeat(10.25, 10, 0.5));
});

test('volley multipliers and score', () => {
  assert.equal(volleyMult(3, false), 1);
  assert.equal(volleyMult(3, true), 1.5);
  assert.equal(volleyMult(MAX_LOCKS, true), 3);
  assert.equal(scoreFor('note', 0, 1), 100);
  assert.equal(scoreFor('note', 10, 2), 260);
});

test('a volley climbs in thirds from the chord', () => {
  assert.deepEqual(volleyDegrees(2, 4), [2, 4, 6, 8]);
});

test('music layers grow with the run and cap at three', () => {
  assert.equal(layerFor(0, 0, false), 0);
  assert.equal(layerFor(0, 1, false), 1);
  assert.equal(layerFor(25, 2, false), 3);
  assert.equal(layerFor(99, 3, true), 3);
});

test('the director pushes, eases and holds', () => {
  assert.equal(direct(1, { hit: 9, miss: 1, dmg: 0 }).diff, 1.15);
  assert.equal(direct(1, { hit: 4, miss: 6, dmg: 0 }).diff, 0.85);
  assert.equal(direct(1, { hit: 9, miss: 1, dmg: 2 }).diff, 0.85);
  assert.equal(direct(1, { hit: 7, miss: 3, dmg: 1 }).diff, 1);
  assert.equal(direct(2.2, { hit: 10, miss: 0, dmg: 0 }).diff, 2.2);
  assert.equal(direct(0.6, { hit: 0, miss: 10, dmg: 5 }).diff, 0.6);
});

test('waves are sorted, sized by intensity and keep shards in bounds', () => {
  for (const s of STAGES) for (let w = 0; w < 4; w++) {
    const easy = buildWave(s, w, 0.6, seeded(7)), hard = buildWave(s, w, 2.2, seeded(7));
    assert.ok(hard.length > easy.length, `${s.id} wave ${w}`);
    for (let i = 1; i < hard.length; i++) assert.ok(hard[i].at >= hard[i - 1].at);
    for (const e of hard) { assert.ok(Math.abs(e.x) <= 1.7 && Math.abs(e.y) <= 1.1); assert.ok(e.at >= 0); }
  }
});

test('the same seed builds the same wave', () => {
  assert.deepEqual(buildWave(STAGES[2], 1, 1, seeded(3)), buildWave(STAGES[2], 1, 1, seeded(3)));
});

test('views point where they say and the camera turns the short way', () => {
  const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
  assert.ok(near(viewDir(VIEWS.ahead), [0, 0, -1]));
  assert.ok(viewDir(VIEWS.behind)[2] > 0.9);
  assert.ok(viewDir(VIEWS.right)[0] > 0.8 && viewDir(VIEWS.left)[0] < -0.8);
  assert.ok(viewDir(VIEWS.up)[1] > 0.4);
  assert.ok(Math.abs(turn(-1.15, Math.PI)) < Math.PI); // left to behind goes the short way
  assert.ok(Math.abs(turn(3, -3) - (2 * Math.PI - 6)) < 1e-9);
});

test('every stage turns at least once, and the later ones look behind', () => {
  for (const s of STAGES) assert.ok(s.views.some(v => v !== 'ahead'), s.id);
  assert.ok(STAGES.slice(2).every(s => s.views.includes('behind')));
});

test('stages travel through several realms', () => {
  for (const s of STAGES) assert.ok(new Set([...s.realms, s.lair]).size >= 3, s.id);
});

test('a stage opens two portals before its lair, not one every wave', () => {
  for (const s of STAGES) {
    const seen = [0, 1, 2, 3].map(w => realmFor(s, w));
    assert.equal(seen[0], seen[1]); assert.equal(seen[2], seen[3]);
    assert.ok(seen.every(r => s.realms.includes(r)));
  }
});

test('every world has its own creatures and its own set piece', () => {
  const c = STAGES.map(s => s.life?.creature), p = STAGES.map(s => s.life?.piece);
  assert.ok(c.every(x => CREATURES.includes(x)) && p.every(x => PIECES.includes(x)));
  assert.equal(new Set(c).size, STAGES.length); assert.equal(new Set(p).size, STAGES.length);
  assert.ok(validateStage({ ...STAGES[0], life: { creature: 'dragon', piece: 'bloom' } }).includes('life'));
});

test('every world has its own enemy, and waves bring it', async () => {
  const { buildWave, seeded, sigMove, SIG_HP } = await import('../src/rules.js');
  const kinds = STAGES.map(s => s.enemy);
  assert.equal(new Set(kinds).size, STAGES.length);
  assert.ok(kinds.every(k => ENEMIES[k] && SIG_HP[k]));
  for (const s of STAGES) assert.ok(buildWave(s, 2, 1, seeded(7)).some(e => e.type === 'sig'), s.id);
  assert.ok(!buildWave({ ...STAGES[0], enemy: undefined }, 2, 1, seeded(7)).some(e => e.type === 'sig'));
  assert.ok(validateStage({ ...STAGES[0], enemy: 'dragon' }).includes('enemy'));
});
test('the strobe is only open on the beat, and the glitch jumps on each new beat', async () => {
  const { sigMove } = await import('../src/rules.js');
  const b = { sig: 'blinker', x: 0, y: 0 }; sigMove(b, 0.01, 0.1); assert.equal(b.hide, false); sigMove(b, 0.01, 0.7); assert.equal(b.hide, true);
  const g = { sig: 'glitch', x: 0, y: 0.5 }; sigMove(g, 0.01, 0.9); const x0 = g.x; sigMove(g, 0.01, 0.05); assert.notEqual(g.x, x0);
  const o = { sig: 'orbiter', x: 0.2, y: 0 }; sigMove(o, 0.3, 0); const p1 = [o.x, o.y]; sigMove(o, 0.3, 0); assert.notDeepEqual([o.x, o.y], p1);
});

test('a goo drop lands on the beat and is highest between beats', async () => {
  const { sigMove } = await import('../src/rules.js');
  const t = { sig: 'drop', x: 0, y: 0.2, z: -50 };
  sigMove(t, 0.01, 0); const low = t.y, squashed = t.sq;
  sigMove(t, 0.01, 0.5); const high = t.y;
  assert.ok(high - low > 0.4); assert.ok(squashed < 0.7); assert.ok(t.sq >= 1);
});

test('the current sways gently and stops in still water', async () => {
  const { currentAt } = await import('../src/rules.js');
  assert.deepEqual(currentAt(12.3, 0).map(Math.abs), [0, 0]);
  for (let t = 0; t < 60; t += 0.1) {
    const [x, y] = currentAt(t, 1), [x2, y2] = currentAt(t + 0.1, 1);
    assert.ok(Math.hypot(x, y) <= 1.5);
    // Slow enough to follow: under about a unit a second.
    assert.ok(Math.hypot(x2 - x, y2 - y) < 0.12);
  }
});

test('a world\'s senses must name real bands and looks', () => {
  const tidal = STAGES.find(s => s.id === 'tidal');
  assert.deepEqual(validateStage({ ...tidal, sense: { ...tidal.sense, band: 'kazoo' } }), ['sense.band']);
  assert.deepEqual(validateStage({ ...tidal, sense: { ...tidal.sense, bob: 9 } }), ['sense.bob']);
});

test('in the forest a missed target sprouts once, and only plain targets do', async () => {
  const { sprouts } = await import('../src/rules.js');
  const forest = { sprout: true };
  assert.equal(sprouts({ type: 'note' }, forest), true);
  assert.equal(sprouts({ type: 'big' }, forest), true);
  assert.equal(sprouts({ type: 'note', sprout: true }, forest), false);
  assert.equal(sprouts({ type: 'shard' }, forest), false);
  assert.equal(sprouts({ type: 'note' }, {}), false);
  assert.equal(sprouts({ type: 'note' }, undefined), false);
});

test('a full lock in Frost shatters the nearest plain target beside the one it breaks', async () => {
  const { shatterPick } = await import('../src/rules.js');
  const t = { type: 'note', x: 0, y: 0, z: -40 };
  const near = { type: 'note', x: 0.2, y: 0.1, z: -45 }, far = { type: 'note', x: 1.5, y: 0, z: -40 };
  const behind = { type: 'note', x: 0.05, y: 0, z: -90 }, locked = { type: 'note', x: 0.1, y: 0, z: -40, pend: 1 };
  const boss = { type: 'core', x: 0, y: 0, z: -40 }, shard = { type: 'shard', x: 0.01, y: 0, z: -40 };
  assert.equal(shatterPick(t, [t, far, behind, locked, boss, shard, near]), near);
  assert.equal(shatterPick(t, [t, far, behind, locked, boss, shard]), null);
});

test('in Orbit a volley of five or more makes a constellation worth half again', async () => {
  const { constellationMult } = await import('../src/rules.js');
  const orbit = { constellation: true };
  assert.equal(constellationMult(4, orbit), 1);
  assert.equal(constellationMult(5, orbit), 1.5);
  assert.equal(constellationMult(8, orbit), 1.5);
  assert.equal(constellationMult(8, {}), 1);
});

test('swing moves only the off sixteenths, and only by the swing amount', async () => {
  const { swung } = await import('../src/rules.js');
  const q = 0.1, lb = 2;
  assert.equal(swung(2.4, lb, q, 0.3), 2.4);
  assert.ok(Math.abs(swung(2.5, lb, q, 0.3) - 2.53) < 1e-9);
  assert.equal(swung(2.5, lb, q, 0), 2.5);
  assert.equal(swung(2.5, lb, q), 2.5);
});

test('eruptions: only plain targets in a volcano, rising from deep to their place', async () => {
  const { erupts, eruptDrop, ERUPT_DEPTH } = await import('../src/rules.js');
  const lava = { erupt: true };
  assert.equal(erupts({ type: 'note' }, lava, 0.1), true);
  assert.equal(erupts({ type: 'note' }, lava, 0.9), false);
  assert.equal(erupts({ type: 'core' }, lava, 0), false);
  assert.equal(erupts({ type: 'note' }, {}, 0), false);
  assert.equal(eruptDrop(1), ERUPT_DEPTH);
  assert.equal(eruptDrop(0), 0);
  assert.ok(eruptDrop(0.5) < ERUPT_DEPTH / 2);
});

test('every world has two foes and two patterns of its own, and every pattern is used', async () => {
  const { PATTERNS } = await import('../src/stages.js');
  const { SIG_HP, sigPool } = await import('../src/rules.js');
  const foes = STAGES.flatMap(s => s.foes);
  assert.equal(new Set(foes).size, STAGES.length * 2);
  assert.ok(foes.every(k => ENEMIES[k] && SIG_HP[k]));
  const used = new Set(STAGES.flatMap(s => s.waves.flatMap(w => w.split('+'))));
  for (const p of PATTERNS) assert.ok(used.has(p), p);
  // Foes join one at a time: own enemy first, then one foe each wave.
  const s = STAGES[0];
  assert.deepEqual(sigPool(s, 0), [s.enemy]); assert.deepEqual(sigPool(s, 1), [s.enemy, s.foes[0]]); assert.deepEqual(sigPool(s, 3), [s.enemy, ...s.foes]);
  assert.ok(validateStage({ ...s, foes: ['dragon'] }).includes('foes'));
  assert.ok(validateStage({ ...s, waves: ['rain+tide', 'rain', 'rain', 'rain'] }).includes('waves'));
});

test('waves bring the foes, and a group foe arrives with all its members', async () => {
  const { buildWave, seeded, GROUP } = await import('../src/rules.js');
  for (const s of STAGES) {
    const kinds = new Set(); for (let seed = 1; seed < 40; seed++) buildWave(s, 3, 1.5, seeded(seed)).forEach(e => e.sig && kinds.add(e.sig));
    for (const f of s.foes) assert.ok(kinds.has(f), `${s.id} ${f}`);
  }
  const s = STAGES.find(x => x.foes.includes('eel'));
  for (let seed = 1; seed < 40; seed++) {
    const eels = buildWave(s, 3, 1.5, seeded(seed)).filter(e => e.sig === 'eel');
    const byGrp = Object.groupBy(eels, e => e.grp);
    for (const g of Object.values(byGrp)) assert.deepEqual(g.map(e => e.seg).sort(), [0, 1, 2, 3].slice(0, GROUP.eel));
  }
});

test('the newer foes move to the beat', async () => {
  const { sigMove } = await import('../src/rules.js');
  const run = (t, phases) => phases.map(p => { sigMove(t, 0.05, p); return { ...t }; });
  const um = run({ sig: 'umbrella', x: 0, y: 0 }, [0.2, 0.9, 0.1, 0.9, 0.1]);
  assert.equal(um[0].hide, true); assert.equal(um[2].hide, false); assert.equal(um[4].hide, true);
  const pu = run({ sig: 'puffer', x: 0, y: 0 }, [0.1, 0.7]); assert.equal(pu[0].puffed, true); assert.equal(pu[1].puffed, false);
  const fw = { sig: 'firewall', seg: 2, x: 0, y: 0 }; sigMove(fw, 0.01, 0); assert.equal(fw.hide, true); fw.open = true; sigMove(fw, 0.01, 0); assert.equal(fw.hide, false);
  const ic = run({ sig: 'icicle', x: 0.3, y: 1 }, Array(40).fill(0.3)); assert.ok(ic[39].y < ic[0].y - 0.5);
  const gm = run({ sig: 'gummy', seg: 1, x: 0, y: 0 }, [0, 0.5]); assert.ok(gm[1].x - gm[0].x > 0.3);
  const wm = run({ sig: 'worm', x: 0, y: 0 }, [0.9, 0.3, 0.9, 0.3]); assert.notEqual(wm[1].x, wm[3].x);
  for (const sig of ['eel', 'vine', 'binary', 'swarm', 'comet', 'snowflake', 'bomb', 'bubble', 'dancers', 'dandelion']) {
    const t = { sig, seg: 1, x: 0.2, y: 0, vz: 1 }; for (let i = 0; i < 30; i++) sigMove(t, 0.05, (i % 10) / 10);
    assert.ok(Math.abs(t.x) <= 1.8 && Math.abs(t.y) <= 1.2 && Number.isFinite(t.x + t.y), sig);
  }
});

test('every guardian moves, lunges when angry, and fires its own volleys', async () => {
  const { GUARD, guardianPos, guardianPhase, guardianVolley } = await import('../src/rules.js');
  assert.deepEqual([guardianPhase(100, 100), guardianPhase(50, 100), guardianPhase(10, 100)], [0, 1, 2]);
  for (const s of STAGES) {
    assert.ok(GUARD[s.id], s.id);
    const ps = Array.from({ length: 200 }, (_, i) => guardianPos(s.id, i * 0.1, 0.5, 0));
    const span = Math.max(...ps.map(p => p.x)) - Math.min(...ps.map(p => p.x));
    assert.ok(span > 0.8, `${s.id} moves (${span.toFixed(2)})`);
    assert.ok(ps.every(p => Math.abs(p.x) <= 1.3 && p.y >= -1.1 && p.y <= 0.8 && p.dz === 0), s.id);
    const angry = Array.from({ length: 200 }, (_, i) => guardianPos(s.id, i * 0.05, 0.5, 1));
    assert.ok(Math.max(...angry.map(p => p.dz)) > 9, `${s.id} comes at you`);
    for (const at of GUARD[s.id].attacks) { const v0 = guardianVolley(at, 0), v2 = guardianVolley(at, 2); assert.ok(v0.length >= 1 && v2.length > v0.length, `${s.id} ${at}`); }
  }
});

test('every ride is planned afresh: own patterns lead, directions stay the world\'s own', async () => {
  const { ridePlan, buildWave, seeded } = await import('../src/rules.js');
  for (const s of STAGES) {
    const plans = Array.from({ length: 12 }, (_, i) => ridePlan(s, seeded(i + 1)));
    assert.ok(new Set(plans.map(p => p.waves.join())).size > 6, s.id);
    for (const p of plans) {
      assert.ok(validateStage({ ...s, waves: p.waves, views: p.views }).length === 0, s.id);
      assert.deepEqual(p.views, s.views); assert.equal(p.turns, undefined);
      p.waves.forEach((m, w) => { const [a, b] = m.split('+'); assert.notEqual(a, b); assert.ok(buildWave(s, w, 1, seeded(2), m).length > 8); });
    }
  }
});

test('waves flow without long pauses', async () => {
  const { buildWave, seeded } = await import('../src/rules.js');
  for (const s of STAGES) for (let w = 0; w < 4; w++) {
    const notes = buildWave(s, w, 1, seeded(5)).filter(e => e.type !== 'shard');
    for (let i = 1; i < notes.length; i++) assert.ok(notes[i].at - notes[i - 1].at <= 1.5 * 60 / s.bpm + 1e-9, `${s.id} ${w}`);
  }
});

test('enemies fight back from wave 2, never as part of a formation, and never sidestep', async () => {
  const { buildWave, seeded, fightBack } = await import('../src/rules.js');
  for (let i = 0; i < 50; i++) { assert.deepEqual(fightBack('big', 0, seeded(i)), {}); assert.ok(!fightBack('note', 1, seeded(i)).dodge); assert.ok(!fightBack('shard', 3, seeded(i)).fire); }
  for (const s of STAGES) {
    let fire = 0, dodge = 0;
    for (let seed = 1; seed < 20; seed++) for (const e of buildWave(s, 3, 1.4, seeded(seed))) { fire += !!e.fire; dodge += !!e.dodge; if (e.grp) assert.ok(!e.fire && !e.dodge); }
    assert.ok(fire > 5 && dodge === 0, `${s.id} fire ${fire} dodge ${dodge}`);
    assert.ok(!buildWave(s, 0, 1.4, seeded(3)).some(e => e.fire || e.dodge));
  }
});

test('guardians glide: no jump between frames is bigger than a smooth move', async () => {
  const { GUARD, guardianPos } = await import('../src/rules.js');
  for (const s of STAGES) for (const ph of [0, 1]) {
    if (['glitch', 'erupt', 'sway'].includes(GUARD[s.id].move)) continue; // stepped on purpose; main.js eases each step
    let prev = guardianPos(s.id, 0, 0.5, ph);
    for (let t = 1 / 60; t < 20; t += 1 / 60) { const p = guardianPos(s.id, t, 0.5, ph); assert.ok(Math.hypot(p.x - prev.x, p.y - prev.y) < 0.08, `${s.id} at ${t.toFixed(2)}`); prev = p; }
  }
});

test('no two guardians share a move or an attack, and each phase fights differently', async () => {
  const { GUARD, guardianAttack, guardianPos, guardianVolley } = await import('../src/rules.js');
  const gs = Object.values(GUARD);
  assert.equal(new Set(gs.flatMap(g => [g.move, g.move2])).size, gs.length * 2);
  assert.equal(new Set(gs.flatMap(g => g.attacks)).size, gs.length * 2);
  assert.equal(new Set(gs.map(g => g.rage)).size, gs.length);
  for (const s of STAGES) {
    const g = GUARD[s.id];
    assert.deepEqual([0, 1, 2, 3].map(n => guardianAttack(g, 0, n)), Array(4).fill(g.attacks[0]));
    assert.deepEqual(new Set([0, 1, 2, 3].map(n => guardianAttack(g, 2, n))), new Set(g.attacks));
    // The desperate move goes somewhere the calm one doesn't.
    const calm = Array.from({ length: 120 }, (_, i) => guardianPos(s.id, i * 0.1, 0.5, 0)), wild = Array.from({ length: 120 }, (_, i) => guardianPos(s.id, i * 0.1, 0.5, 2));
    assert.ok(calm.some((p, i) => Math.hypot(p.x - wild[i].x, p.y - wild[i].y) > 0.3), s.id);
    for (const p of wild) assert.ok(Math.abs(p.x) <= 1.3 && p.y >= -1.1 && p.y <= 0.8, s.id);
    for (const at of g.attacks) for (const v of guardianVolley(at, 2, 3)) assert.ok(Number.isFinite(v.dx + v.dy + v.vx + v.vy), at);
  }
});

test('every guardian has an arena that shifts each phase, with things to break', async () => {
  const { ARENA, NODE_SPOTS, arenaShift, HP, POINTS } = await import('../src/rules.js');
  for (const s of STAGES) { const a = ARENA[s.id]; assert.ok(a && /^#[0-9a-f]{6}$/i.test(a.rage) && a.node && a.shift, s.id); }
  assert.equal(new Set(Object.values(ARENA).map(a => a.ring)).size, STAGES.length);
  assert.deepEqual([0, 1, 2].map(arenaShift), [0, 0.55, 1]);
  assert.equal(NODE_SPOTS.length, 3); assert.ok(HP.node >= 1 && POINTS.node > 0);
});
