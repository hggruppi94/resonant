// Game rules with no three.js, audio or DOM in them, so node can test every one.
import { SCALES } from './stages.js';

export const MAX_LOCKS = 8;
export const BEAT_WINDOW = 0.09; // seconds either side of a beat that still count as "on beat"
export const POINTS = { note: 100, big: 300, petal: 150, core: 2500, seed: 50, shard: 75, sig: 200 };
export const HP = { note: 1, big: 3, petal: 2, core: 18, seed: 1, shard: 1, sig: 1 };
// A world's own enemy ('sig' targets): how many locks it takes. Everything else about it is in sigMove.
export const SIG_HP = { splitter: 1, bloomer: 1, shell: 2, orbiter: 1, blinker: 1, flare: 1, glitch: 1, drop: 1 };
// The depth at which an untouched bud bursts open into three notes.
export const BLOOM_Z = -55;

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
    // About one in six notes is the world's own enemy, a little more each wave.
    else if (stage.enemy && roll > 0.84 - wave * 0.02) e.type = 'sig';
    else if (roll < 0.15 + wave * 0.03) e.type = 'big';
    out.push(e);
  }
  const shards = Math.floor(n * 0.1 * diff);
  for (let i = 0; i < shards; i++) out.push({ at: r(1.5, Math.max(2, at)), type: 'shard', x: r(-1.4, 1.4), y: r(-0.9, 0.9), vx: 0, vy: 0, va: 0 });
  return out.sort((a, b) => a.at - b.at);
}

// Moves a world's own enemy for one frame. t has x, y, z, vz, sig and the fields set
// here; phase is the beat phase (0 on the beat, rising to 1). Returns nothing: it edits t.
export function sigMove(t, dt, phase) {
  t.sa = (t.sa || 0) + dt;
  if (t.sig === 'orbiter') {
    // Circles a centre that drifts in like a note, so the lock has to chase it.
    t.cx ??= t.x; t.cy ??= t.y; const a = t.sa * 3.2 + (t.ph || 0);
    t.x = t.cx + Math.cos(a) * 0.45; t.y = t.cy + Math.sin(a) * 0.32;
  } else if (t.sig === 'blinker') {
    // Open for the first half of each beat, shut for the second: lock it on the beat.
    t.hide = phase > 0.5;
  } else if (t.sig === 'flare') {
    t.vz *= 1 + dt * 0.9;
  } else if (t.sig === 'glitch') {
    // Jumps when a new beat starts (the phase wraps from near 1 back to near 0).
    if (t.lastPhase !== undefined && phase < t.lastPhase - 0.5) { t.x = Math.max(-1.5, Math.min(1.5, t.x + (t.jx = -(t.jx || 0.7)) )); t.y = -t.y * 0.8; }
    t.lastPhase = phase;
  } else if (t.sig === 'drop') {
    // Bounces like a ball of goo: it lands on every beat (phase 0) and is highest halfway between,
    // so the easiest moment to lock it is mid-air. sq is how squashed it is, 1 when round.
    t.by ??= t.y; t.y = t.by - 0.22 + 0.5 * 4 * phase * (1 - phase);
    t.sq = phase < 0.15 ? 0.6 + phase / 0.15 * 0.4 : 1 + 0.12 * Math.sin(phase * Math.PI);
  }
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

// ---- Soft play: the adventure and creative modes, where you walk a spirit round a world's island ----

// R is the island's radius. LIGHTS wake the guardian; HEARTS is how many bumps you can take before the
// song carries you home (never a game over). SPEED is how fast the spirit moves, in units a second.
export const SOFT = { R: 70, LIGHTS: 8, HEARTS: 3, SPEED: 13, STONES: 32, GRACE: 1.5, SECRETS: 3, SEEN: 16 };

// Secrets: three echo shards hide near the edge of each island, with no beam. They fade in only once
// you are close (SEEN units), so they have to be hunted for. Each one sings part of the world's hidden
// song; finding all three plays it whole and gives the spirit that world's secret form.
export const shardGlow = d => Math.max(0, Math.min(1, (SOFT.SEEN - d) / (SOFT.SEEN - 6)));
// The hidden song: six scale degrees, the same every visit to a world and different between worlds.
export function secretSong(id) {
  const rand = seeded([...id].reduce((a, c) => (a * 37 + c.charCodeAt(0)) >>> 0, 11));
  let d = 0; return Array.from({ length: 6 }, (_, i) => (i ? (d += [-2, -1, 1, 2, 3][Math.floor(rand() * 5)]) : d));
}

// Spreads n points over a ring of the island (between rMin and rMax from the middle), at least gap
// apart and clear of anything in avoid, so lights, flowers and landmarks never pile up. Seeded per
// world, so each world's island is laid out the same way every visit.
export function scatter(rand, n, rMin, rMax, gap, avoid = []) {
  const out = [];
  for (let tries = 0; out.length < n && tries < n * 200; tries++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rMin * rMin + rand() * (rMax * rMax - rMin * rMin));
    const p = { x: Math.cos(a) * r, z: Math.sin(a) * r };
    if ([...out, ...avoid].every(q => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 >= gap * gap)) out.push(p);
  }
  return out;
}

// Stick input to a walking direction on the ground, relative to the camera, which sits behind the
// spirit at angle yaw (three.js convention: yaw 0 looks along -z, positive yaw turns left).
// Up on the stick always walks away from the camera, right walks to the camera's right.
export function moveDir(ix, iy, yaw) {
  return { x: Math.cos(yaw) * ix + Math.sin(yaw) * iy, z: -Math.sin(yaw) * ix + Math.cos(yaw) * iy };
}

// Keeps the spirit on the island: at the edge it slides along it instead of falling off.
export function keepOn(x, z, R) {
  const d = Math.hypot(x, z);
  return d <= R ? { x, z } : { x: x / d * R, z: z / d * R };
}

// The island is a giant turntable sequencer. A stone's angle round the middle picks which of the bar's
// 16 sixteenths it plays on, and its distance from the middle picks the note: low near the middle,
// rising toward the edge across two octaves of the world's scale.
export function stoneNote(x, z, R, scaleLen) {
  const a = (Math.atan2(x, -z) + Math.PI * 2) % (Math.PI * 2);
  const step = Math.floor(a / (Math.PI * 2) * 16) % 16;
  const deg = Math.min(scaleLen * 2 - 1, Math.floor(Math.hypot(x, z) / R * scaleLen * 2));
  return { step, deg };
}

// A bump from a creature. In creative mode, or in the grace time after a bump, nothing happens. At no
// hearts left the player floats home with hearts refilled, and keeps every light they found.
export function bump(hearts, invincible, sinceHurt) {
  if (invincible || sinceHurt < SOFT.GRACE) return { hearts, hurt: false, home: false };
  if (hearts <= 1) return { hearts: SOFT.HEARTS, hurt: true, home: true };
  return { hearts: hearts - 1, hurt: true, home: false };
}

// The song grows as the lights come back: drums at 2 lights, more at 5, everything once all 8 are lit.
export const softLayer = lights => (lights >= SOFT.LIGHTS ? 3 : lights >= 5 ? 2 : lights >= 2 ? 1 : 0);

// ---- Senses ----

// Tidal's current: everything in the water sways together, slowly, side to side and a little up and
// down, so you lead your aim the way a diver does. k is the world's sense.current (0 is still water).
// Returns the offset in world units; it never goes past 1.5k and changes slowly enough to follow.
export const currentAt = (t, k) => [
  k * (1.0 * Math.sin(t * 0.45) + 0.35 * Math.sin(t * 1.1 + 1)),
  k * 0.5 * Math.sin(t * 0.33 + 2),
];

// Verdant's sprouting: a plain target you let past takes root and grows again further down the path, once
// (a sprout never sprouts again), so a miss in the forest comes back as a second, smaller chance.
export const sprouts = (t, sense) => !!sense?.sprout && !t.sprout && (t.type === 'note' || t.type === 'big');

// Frost's shatter: when a full lock of eight lands, each target it breaks cracks the nearest plain target near
// it (in the same part of the view and not far behind or ahead), which breaks too. The shatter goes one step,
// never on from a shattered target, and it never touches the guardian, its petals or its shards.
export function shatterPick(t, others, r = 0.7, dz = 30) {
  let best = null, bd = r;
  for (const o of others) {
    if (o === t || o.dead || o.gone || o.pend || !(o.type === 'note' || o.type === 'big' || o.type === 'sig') || Math.abs(o.z - t.z) > dz) continue;
    const d = Math.hypot(o.x - t.x, o.y - t.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// Orbit's constellations: a volley of five or more locked targets draws a constellation and scores half as much
// again, on top of the beat and full-lock bonuses.
export const CONSTELLATION_MIN = 5;
export const constellationMult = (n, sense) => (sense?.constellation && n >= CONSTELLATION_MIN ? 1.5 : 1);

// Swing (Neon's late-night jazz): every second sixteenth comes a little late, so the beat lilts instead
// of ticking. t is a time on the straight sixteenth grid counted from lastBeat; on an off sixteenth it
// moves later by sw of a sixteenth (0 is straight, a third is a soft triplet swing). The band and the shots
// both use it, so a shot still lands exactly with the music.
export function swung(t, lastBeat, q, sw = 0) {
  if (!sw) return t;
  const k = Math.round((t - lastBeat) / q);
  return k % 2 ? t + sw * q : t;
}

// Eruptions (Ember): some targets burst up out of the lava instead of flying in, so you have to catch
// them on the rise. ERUPT_CHANCE of the plain targets do it, never the guardian or its petals.
export const ERUPT_CHANCE = 0.3;
export const erupts = (t, sense, r = Math.random()) => !!sense?.erupt && (t.type === 'note' || t.type === 'big') && r < ERUPT_CHANCE;
// How far below its path an erupting target still is: it starts deep (k = 1) and rises quickly, slowing as
// it reaches its place (k = 0), like something thrown up that comes to a stop.
export const ERUPT_DEPTH = 9;
export const eruptDrop = k => ERUPT_DEPTH * Math.max(0, Math.min(1, k)) ** 2;
