// Soft play rules: the island layout, walking, the turntable sequencer and the gentle bumps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOFT, scatter, moveDir, keepOn, stoneNote, bump, softLayer, seeded } from '../src/rules.js';

test('scatter keeps points on the ring, apart, and clear of what to avoid', () => {
  const avoid = [{ x: 0, z: 30 }];
  const pts = scatter(seeded(7), SOFT.LIGHTS, 14, 60, 12, avoid);
  assert.equal(pts.length, SOFT.LIGHTS);
  for (const p of pts) {
    const r = Math.hypot(p.x, p.z); assert.ok(r >= 14 - 1e-9 && r <= 60 + 1e-9);
    for (const q of [...pts.filter(o => o !== p), ...avoid]) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) >= 12);
  }
  assert.deepEqual(scatter(seeded(7), 8, 14, 60, 12, avoid), pts, 'same seed, same island');
});

test('up on the stick walks away from the camera, right walks right', () => {
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
  let v = moveDir(0, -1, 0); close(v.x, 0); close(v.z, -1);
  v = moveDir(1, 0, 0); close(v.x, 1); close(v.z, 0);
  // Camera turned a quarter left (looking along -x): up walks along -x, right walks along -z.
  v = moveDir(0, -1, Math.PI / 2); close(v.x, -1); close(v.z, 0);
  v = moveDir(1, 0, Math.PI / 2); close(v.x, 0); close(v.z, -1);
});

test('the island edge holds the spirit in', () => {
  assert.deepEqual(keepOn(3, 4, 70), { x: 3, z: 4 });
  const p = keepOn(100, 0, 70); assert.equal(p.x, 70); assert.equal(p.z, 0);
});

test('stones map angle to the sixteenth and distance to the note', () => {
  assert.deepEqual(stoneNote(0, -10, 70, 5), { step: 0, deg: 1 });
  assert.equal(stoneNote(10, 0, 70, 5).step, 4);
  assert.equal(stoneNote(0, 10, 70, 5).step, 8);
  assert.equal(stoneNote(-10, 0, 70, 5).step, 12);
  assert.equal(stoneNote(0, -70, 70, 5).deg, 9, 'the edge is the top note');
});

test('bumps cost a heart, never end the game, and do nothing when invincible', () => {
  assert.deepEqual(bump(3, false, 9), { hearts: 2, hurt: true, home: false });
  assert.deepEqual(bump(1, false, 9), { hearts: SOFT.HEARTS, hurt: true, home: true });
  assert.equal(bump(3, false, 0.5).hurt, false, 'grace after a bump');
  assert.equal(bump(1, true, 9).hurt, false, 'creative is invincible');
});

test('the song fills in as lights return', () => {
  assert.deepEqual([0, 1, 2, 4, 5, 7, 8].map(softLayer), [0, 0, 1, 1, 2, 2, 3]);
});

test('secret shards fade in only up close, and each world has its own hidden song', async () => {
  const { shardGlow, secretSong, SOFT } = await import('../src/rules.js');
  const { STAGES } = await import('../src/stages.js');
  assert.equal(shardGlow(SOFT.SEEN + 1), 0); assert.equal(shardGlow(3), 1); assert.ok(shardGlow(11) > 0 && shardGlow(11) < 1);
  assert.deepEqual(secretSong('tidal'), secretSong('tidal'));
  const songs = new Set(STAGES.map(s => secretSong(s.id).join()));
  assert.equal(songs.size, STAGES.length);
  assert.ok(STAGES.every(s => secretSong(s.id).length === 6));
});
