// Game rules with no three.js, audio or DOM in them, so node can test every one.
import { SCALES } from './stages.js';

export const MAX_LOCKS = 8;
export const BEAT_WINDOW = 0.09; // seconds either side of a beat that still count as "on beat"
export const POINTS = { note: 100, big: 300, petal: 150, core: 2500, seed: 50, shard: 75 };
export const HP = { note: 1, big: 3, petal: 2, core: 18, seed: 1, shard: 1 };

// Scale degree to MIDI note. Degrees past the scale's length climb into the next octave,
// and negative degrees fall below the root.
export function degToMidi(stage, d) {
  const sc = SCALES[stage.scale], L = sc.length;
  return stage.root + sc[((d % L) + L) % L] + 12 * Math.floor(d / L);
}

export const sixteenth = bpm => 60 / bpm / 4;

// The first sixteenth-note boundary after t0, counted from the last downbeat. A shot is
// never scheduled closer than 15 ms ahead, because the audio clock needs that much warning.
export function nextSixteenth(t0, lastBeat, q) {
  let first = lastBeat + Math.ceil((t0 - lastBeat) / q + 1e-3) * q;
  if (first < t0 + 0.015) first += q;
  return first;
}

export function isOnBeat(t0, lastBeat, beatLen, win = BEAT_WINDOW) {
  const ph = (((t0 - lastBeat) % beatLen) + beatLen) % beatLen;
  return Math.min(ph, beatLen - ph) < win;
}

export const volleyMult = (n, onBeat) => (onBeat ? 1.5 : 1) * (n === MAX_LOCKS ? 2 : 1);
export const scoreFor = (type, combo, mult) => Math.round(POINTS[type] * (1 + combo * 0.03) * mult);

// Which notes a volley plays: stacked thirds up from the bar's chord, so eight shots
// sound like a rising arpeggio that always fits the song.
export const volleyDegrees = (chord, n) => Array.from({ length: n }, (_, i) => chord + i * 2);

// The bar's chord root as a scale degree: a I-V-III-IV loop.
export const chordForBar = bar => [0, 4, 2, 3][bar % 4];

// Music layers: drums join after the first wave, then a layer per 10-hit combo, up to 3.
export const layerFor = (combo, wave, inBoss) => Math.min(3, (wave > 0 || inBoss ? 1 : 0) + Math.floor(combo / 10));

// The director reads one wave's hits, misses and damage and nudges the intensity.
export function direct(diff, ws) {
  const acc = ws.hit / Math.max(1, ws.hit + ws.miss);
  if (acc > 0.8 && ws.dmg === 0) return { diff: Math.min(2.2, +(diff + 0.15).toFixed(2)), acc, msg: 'You’re in the pocket, so the world sends more.' };
  if (acc < 0.5 || ws.dmg >= 2) return { diff: Math.max(0.6, +(diff - 0.15).toFixed(2)), acc, msg: 'Easing off: fewer notes, more room.' };
  return { diff, acc, msg: 'Holding steady.' };
}

// One wave's spawn list. x is roughly -1.6..1.6 and y -1..1 (scaled to the world by the
// caller), at is seconds into the wave. rand is injected so tests can fix the seed.
export function buildWave(stage, wave, diff, rand = Math.random) {
  const pat = stage.waves[wave % 4];
  const n = Math.round((9 + wave * 2) * (stage.density || 1) * diff);
  const gap = (60 / stage.bpm) / Math.min(1.8, diff);
  const out = [];
  let at = 0.8;
  const r = (a, b) => a + rand() * (b - a);
  for (let i = 0; i < n; i++) {
    const e = { at, type: 'note', x: 0, y: 0, vx: 0, vy: 0, va: 0 };
    if (pat === 'rain') { e.x = r(-1.6, 1.6); e.y = r(-1, 1); at += gap * 1.1; }
    else if (pat === 'stream') { e.x = -1.6 + 3.2 * (i / Math.max(1, n - 1)); e.y = Math.sin(i * 0.6) * 0.7; at += gap * 0.5; }
    else if (pat === 'spiral') { const a = i * 0.75; e.x = Math.cos(a) * 1.3; e.y = Math.sin(a) * 0.85; e.va = 0.5; at += gap * 0.6; }
    else { const k = Math.floor(i / 6), a = (i % 6) / 6 * Math.PI * 2 + k; e.x = Math.cos(a) * 0.35; e.y = Math.sin(a) * 0.35; e.vx = Math.cos(a) * 0.18; e.vy = Math.sin(a) * 0.12; if (i % 6 === 5) at += gap * 3; }
    const roll = rand();
    if (roll < 0.07) e.type = 'seed';
    else if (roll < 0.15 + wave * 0.03) e.type = 'big';
    out.push(e);
  }
  const shards = Math.floor(n * 0.1 * diff);
  for (let i = 0; i < shards; i++) out.push({ at: r(1.5, Math.max(2, at)), type: 'shard', x: r(-1.4, 1.4), y: r(-0.9, 0.9), vx: 0, vy: 0, va: 0 });
  return out.sort((a, b) => a.at - b.at);
}

// A tiny seeded RNG for tests and recordings.
export function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Unit direction for a view's yaw and pitch. Yaw 0 looks down the tunnel (-z), positive yaw
// turns right, and yaw of pi looks back the way you came.
export function viewDir(v) {
  return [Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), -Math.cos(v.yaw) * Math.cos(v.pitch)];
}
// The shortest signed turn from angle a to angle b, so the camera never spins the long way.
export const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// Which realm a wave rides through. A portal every wave (five a stage, counting the lair) felt like
// too much transition to Hayden, so a stage keeps one realm for waves 1-2 and passes through one
// portal into a second realm for waves 3-4; the third portal leads to the guardian's lair.
export const realmFor = (stage, wave) => stage.realms[(wave % 4) < 2 ? 0 : 2];
