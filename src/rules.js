// Game rules with no three.js, audio or DOM in them, so node can test every one.
import { SCALES } from './stages.js';

export const MAX_LOCKS = 8;
export const BEAT_WINDOW = 0.09; // seconds either side of a beat that still count as "on beat"
export const POINTS = { note: 100, big: 300, petal: 150, core: 2500, seed: 50, shard: 75, sig: 200, node: 250 };
export const HP = { note: 1, big: 3, petal: 2, core: 18, seed: 1, shard: 1, sig: 1, node: 2 };
// A world's own enemy ('sig' targets): how many locks it takes. Everything else about it is in sigMove.
export const SIG_HP = { splitter: 1, bloomer: 1, shell: 2, orbiter: 1, blinker: 1, flare: 1, glitch: 1, drop: 1,
  eel: 1, puffer: 1, vine: 1, dandelion: 1, snowflake: 1, icicle: 1, comet: 1, binary: 1,
  umbrella: 1, dancers: 1, bomb: 1, swarm: 1, firewall: 1, worm: 1, bubble: 1, gummy: 1 };
// Enemies that come as a group: how many members. Each member is its own target (seg 0, 1, ...), and
// sigMove places it from the group's shared centre, so the group moves as one.
export const GROUP = { eel: 4, vine: 5, binary: 2, dancers: 2, swarm: 5, firewall: 4, worm: 4, gummy: 2 };
// Enemies that hurt if they get past, like a shard. They are drawn red, the colour that means danger.
export const HURTS = ['flare', 'icicle'];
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
// Where one note of a pattern starts and how long until the next: i counts notes in the wave, n is
// the wave's size and gap one beat (shortened by the director). The four shared patterns come first,
// then each world's own two. Every start stays inside x -1.6..1.6 and y -1..1.
const CONSTELLATION = [[-1, 0.4], [-0.6, 0.6], [-0.2, 0.45], [0.2, 0.55], [0.45, 0.15], [0.95, 0.25], [0.75, -0.3]];
function place(pat, i, n, gap, r) {
  const e = { x: 0, y: 0, vx: 0, vy: 0, va: 0 };
  let step = gap;
  if (pat === 'rain') { e.x = r(-1.6, 1.6); e.y = r(-1, 1); step = gap * 1.1; }
  else if (pat === 'stream') { e.x = -1.6 + 3.2 * (i / Math.max(1, n - 1)); e.y = Math.sin(i * 0.6) * 0.7; step = gap * 0.5; }
  else if (pat === 'spiral') { const a = i * 0.75; e.x = Math.cos(a) * 1.3; e.y = Math.sin(a) * 0.85; e.va = 0.5; step = gap * 0.6; }
  else if (pat === 'bloom') { const k = Math.floor(i / 6), a = (i % 6) / 6 * Math.PI * 2 + k; e.x = Math.cos(a) * 0.35; e.y = Math.sin(a) * 0.35; e.vx = Math.cos(a) * 0.18; e.vy = Math.sin(a) * 0.12; step = i % 6 === 5 ? gap * 3 : 0; }
  // Tidal: a shoal that turns together, and rows that rise and fall like a swell.
  else if (pat === 'school') { e.x = Math.sin(i * 0.35) * 1.1 + r(-0.25, 0.25); e.y = Math.cos(i * 0.27) * 0.5 + r(-0.2, 0.2); e.vx = Math.cos(i * 0.35) * 0.25; step = gap * 0.45; }
  else if (pat === 'swell') { const k = i % 6; e.x = -1.5 + 0.6 * k; e.y = Math.sin(k * 0.9 + Math.floor(i / 6)) * 0.6; e.vy = Math.cos(k * 0.9) * 0.2; step = k === 5 ? gap * 2 : gap * 0.25; }
  // Verdant: clusters falling from the canopy, and tendrils curling in from both edges.
  else if (pat === 'canopy') { const c = Math.floor(i / 3); e.x = Math.sin(c * 2.4) * 1.2 + r(-0.25, 0.25); e.y = 0.9; e.vy = -0.28; step = i % 3 === 2 ? gap * 1.6 : gap * 0.15; }
  else if (pat === 'creeper') { const side = i % 2 ? 1 : -1; e.x = side * 1.55; e.y = Math.sin(i * 0.8) * 0.7; e.vx = -side * 0.3; e.va = side * 0.25; step = gap * 0.6; }
  // Frost: a six-armed crystal that turns, and an avalanche sweeping down.
  else if (pat === 'crystal') { const arm = i % 6, a = arm / 6 * Math.PI * 2, rad = 0.35 * (1 + Math.floor(i / 6) % 3); e.x = Math.cos(a) * rad; e.y = Math.sin(a) * rad * 0.8; e.va = 0.35; step = arm === 5 ? gap * 2.5 : gap * 0.12; }
  else if (pat === 'avalanche') { const k = i % 5; e.x = -1.5 + 0.75 * k + r(-0.1, 0.1); e.y = 1; e.vy = -0.35; step = k === 4 ? gap * 1.6 : gap * 0.15; }
  // Orbit: notes drawing a star sign, then a ring that closes in on the centre.
  else if (pat === 'constellation') { const k = i % 7, [cx, cy] = CONSTELLATION[k], o = Math.floor(i / 7) % 2 ? -0.35 : 0.2; e.x = cx; e.y = cy + o; step = k === 6 ? gap * 2.5 : gap * 0.5; }
  else if (pat === 'eclipse') { const k = i % 8, a = k / 8 * Math.PI * 2; e.x = Math.cos(a) * 1.5; e.y = Math.sin(a) * 0.95; e.vx = -Math.cos(a) * 0.25; e.vy = -Math.sin(a) * 0.16; step = k === 7 ? gap * 3 : gap * 0.12; }
  // Neon: a conga line stepping in swing time (long, short), and two lines crossing in an X.
  else if (pat === 'conga') { const k = i % 10; e.x = -1.5 + k * 0.33; e.y = Math.sin(i * 0.5) * 0.5; step = i % 2 ? gap * 0.34 : gap * 0.66; }
  else if (pat === 'crosswalk') { const k = i % 10, side = i % 2 ? 1 : -1; e.x = side * 1.5; e.y = -side * (0.7 - 0.14 * k); e.vx = -side * 0.4; step = gap * 0.5; }
  // Ember: a geyser bursting up from below, and a fissure cracking open from the middle.
  else if (pat === 'geyser') { const k = i % 5; e.x = Math.sin(Math.floor(i / 5) * 2.1) * 1.1 + r(-0.12, 0.12); e.y = -1; e.vy = 0.5 + k * 0.06; step = k === 4 ? gap * 1.8 : gap * 0.12; }
  else if (pat === 'fissure') { const k = i % 8, side = k % 2 ? 1 : -1; e.x = side * 0.08 * k; e.y = r(-0.15, 0.15) + (Math.floor(i / 8) % 2 ? 0.4 : -0.3); e.vx = side * 0.3; step = k === 7 ? gap * 2 : gap * 0.2; }
  // Cipher: a matrix that fills in row by row, and a scanline sweeping down the screen.
  else if (pat === 'grid') { const col = i % 4, row = Math.floor(i / 4) % 3; e.x = -1.2 + 0.8 * col; e.y = 0.7 - 0.7 * row; step = col === 3 ? gap * (row === 2 ? 2.5 : 0.8) : gap * 0.1; }
  else if (pat === 'scanline') { const k = i % 6; e.x = -1.5 + 0.6 * k; e.y = 0.95 - (Math.floor(i / 6) % 4) * 0.6; step = k === 5 ? gap * 1.5 : gap * 0.05; }
  // Opal: drips that fall from the top and bounce (main.js bounces them), and two spirals swirled together.
  else if (pat === 'drip') { e.x = r(-1.4, 1.4); e.y = 1; e.vy = -0.5; e.bounce = true; step = gap * 0.8; }
  else if (pat === 'marble') { const arm = i % 2, a = i * 0.5 + arm * Math.PI, rad = 0.3 + (i % 16) * 0.06; e.x = Math.cos(a) * rad * 1.2; e.y = Math.sin(a) * rad * 0.75; e.va = arm ? 0.6 : -0.6; step = gap * 0.4; }
  return [e, step];
}

// Enemies that fight back (Hayden: "attacks"): from wave 2 some big targets and world enemies fire one shard at
// you as they come in (fire), more each wave. Group members don't, so a formation still reads as one. Enemies no
// longer sidestep your aim: Hayden (Dec 15) wants movement consistent enough to follow.
export const FIRE_Z = -55;
export function fightBack(type, wave, rand) {
  const f = {};
  if ((type === 'big' || type === 'sig') && wave >= 1 && rand() < 0.35 + wave * 0.12) f.fire = true;
  return f;
}

// Which of a world's enemies a wave can bring: its own from the start, the first foe from wave 2 and
// the second from wave 3, so each one gets a moment to be learned before the next arrives.
export const sigPool = (stage, wave) => stage.enemy ? [stage.enemy, ...(stage.foes || []).slice(0, wave)] : [];

// One wave's spawn list. x is roughly -1.6..1.6 and y -1..1 (scaled to the world by the
// caller), at is seconds into the wave. rand is injected so tests can fix the seed.
// A wave of two patterns ('a+b') takes turns between them, six notes at a time.
// Hayden asked for "more consistent waves", so a wave is a little fuller than before and no pause inside it
// runs past about a beat and a half: patterns that used to wait between groups now flow into the next.
// mix overrides the stage's own pattern mix for this wave (a ride plan shuffles them, see ridePlan).
export function buildWave(stage, wave, diff, rand = Math.random, mix) {
  const pats = (mix || stage.waves[wave % 4]).split('+');
  const n = Math.round((15 + wave * 4) * (stage.density || 1) * diff);
  const gap = (60 / stage.bpm) / Math.min(1.8, diff) / 1.15;
  const pool = sigPool(stage, wave);
  const out = [];
  let at = 0.4, grp = 0;
  const r = (a, b) => a + rand() * (b - a);
  for (let i = 0; i < n; i++) {
    const [p, step] = place(pats[Math.floor(i / 6) % pats.length], i, n, gap, r);
    const e = { at, type: 'note', ...p };
    at += Math.min(step, gap * 1.5);
    const roll = rand();
    if (roll < 0.07) e.type = 'seed';
    // About one in six notes is one of the world's enemies, a little more each wave.
    else if (pool.length && roll > 0.84 - wave * 0.02) {
      e.type = 'sig'; e.sig = pool[Math.floor(rand() * pool.length)];
      // A group enemy fills its slot with all its members, which move from the shared start.
      if (GROUP[e.sig]) { grp++; for (let k = 1; k < GROUP[e.sig]; k++) out.push({ ...e, seg: k, grp }); e.seg = 0; e.grp = grp; e.group = true; }
    }
    else if (roll < 0.15 + wave * 0.03) e.type = 'big';
    if (!e.group) Object.assign(e, fightBack(e.type, wave, rand));
    delete e.group;
    out.push(e);
  }
  // The charges are spread through the wave, one from each side in turn.
  const dives = chargesIn(wave);
  for (let i = 0; i < dives; i++) out.push(...chargeSquad(at * (i + 1) / (dives + 1), (i % 2 ? 1 : -1) * r(0.3, 0.9), r(-0.5, 0.4)));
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
  } else foeMove(t, dt, phase);
}

// The sixteen newer enemies (two a world). Groups move around a centre (cx, cy) fixed at spawn, each
// member offset by its seg. beats counts whole beats since the enemy appeared, for the ones that step.
function foeMove(t, dt, phase) {
  t.cx ??= t.x; t.cy ??= t.y; const k = t.seg || 0, s = t.sa;
  if (t.lastPhase !== undefined && phase < t.lastPhase - 0.5) t.beats = (t.beats || 0) + 1;
  t.lastPhase = phase;
  const beats = t.beats || 0;
  if (t.sig === 'eel') { t.x = t.cx + Math.sin(s * 2.4 - k * 0.7) * 0.5 + (k - 1.5) * 0.3; t.y = t.cy + Math.cos(s * 1.7 - k * 0.7) * 0.25; }
  // A puffer is puffed up for the first half of each beat: bigger, and worth double.
  else if (t.sig === 'puffer') { t.puffed = phase < 0.5; t.y = t.cy + Math.sin(s * 1.3) * 0.15; }
  // A vine's buds trail one another round a widening curl.
  else if (t.sig === 'vine') { const a = s * 1.5 - k * 0.55, rr = 0.25 + k * 0.1; t.x = t.cx + Math.cos(a) * rr; t.y = t.cy + Math.sin(a) * rr * 0.8; }
  else if (t.sig === 'dandelion') { t.y = t.cy + Math.sin(s * 0.9) * 0.12; }
  // A snowflake falls slowly and sways like a real one.
  else if (t.sig === 'snowflake') { t.x = t.cx + Math.sin(s * 1.2) * 0.4; t.y = Math.max(-1, t.cy + 0.3 - s * 0.12); }
  // An icicle hangs, then drops faster and faster.
  else if (t.sig === 'icicle') { t.y = Math.max(-1.05, 1 - 0.18 * s * s); t.x = t.cx; }
  else if (t.sig === 'comet') { t.x = Math.max(-1.7, Math.min(1.7, t.cx + (t.cx > 0 ? -1 : 1) * s * 0.7)); t.y = t.cy - s * 0.15; t.vz *= 1 + dt * 0.4; }
  else if (t.sig === 'binary') { const a = s * 2.6 + k * Math.PI; t.x = t.cx + Math.cos(a) * 0.35; t.y = t.cy + Math.sin(a) * 0.25; }
  // An umbrella opens on beats two and four (odd counts here) and is shut, and can't be locked, otherwise.
  else if (t.sig === 'umbrella') { t.hide = beats % 2 === 0; }
  // Dancers step apart on the swung off-beat (two-thirds through the beat) and back together on the beat.
  else if (t.sig === 'dancers') { const out = phase > 0.66 ? 1 : 0, side = k ? 1 : -1; t.ds = (t.ds || 0) + (out - (t.ds || 0)) * Math.min(1, dt * 14); t.x = t.cx + side * (0.15 + 0.35 * t.ds); }
  // A lava bomb is thrown up out of the lava and falls back.
  else if (t.sig === 'bomb') { t.y = Math.max(-1.05, Math.min(1, -1 + 1.9 * s - 0.75 * s * s)); }
  // A swarm hums close together until one of it is hit (main.js scatters the rest).
  else if (t.sig === 'swarm') { const a = s * 3 + k * 1.26; t.x = t.cx + Math.cos(a) * 0.18 + (t.sx || 0) * s; t.y = t.cy + Math.sin(a) * 0.14 + (t.sy || 0) * s; }
  // A firewall is a 2x2 block; the back pair (seg 2, 3) can't be locked while the front pair stands.
  else if (t.sig === 'firewall') { t.x = t.cx + (k % 2 ? 0.22 : -0.22); t.y = t.cy + (k < 2 ? -0.2 : 0.2); t.hide = k >= 2 && !t.open; }
  // A worm moves one square on each beat along a zigzag, and each segment follows one beat behind.
  else if (t.sig === 'worm') { const b = Math.max(0, beats - k) + Math.min(1, phase * 4) * (beats >= k ? 1 : 0); const col = b % 8, x = col < 4 ? col : 8 - col; t.x = t.cx + (x - 2) * 0.22; t.y = t.cy + (Math.floor(b / 4) % 2 ? 0.2 : -0.2); }
  // A bubble floats up out of the goo.
  else if (t.sig === 'bubble') { t.y = Math.min(1, t.cy - 0.4 + s * 0.12); t.x = t.cx + Math.sin(s * 2) * 0.12; }
  // Gummy twins snap together on the beat and stretch apart in between.
  else if (t.sig === 'gummy') { const side = k ? 1 : -1; t.x = t.cx + side * (0.12 + 0.4 * Math.sin(phase * Math.PI)); }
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

// ---- Guardians that move (Hayden, Dec 14: "have guardians that actually move") ----

// Each guardian's own way of moving and attacking. Every path is smooth and repeats, so you can read where it is
// going (Hayden, Dec 15: "the movements need to make more sense"), and no two guardians share a move or an attack
// (Hayden, Dec 22: "give each guardian unique attack patterns and movements"). move is its calm and angry path,
// move2 its desperate one (phase 3). attacks: its first attack, used alone while calm; from the angry phase it
// alternates with the second, and when desperate both come faster and fuller (see guardianVolley).
//   Tidal, the Lantern Mother: drifts and surges / whirls round in a wide circle; bubble rings / a tide that sweeps across.
//   Verdant, the First Seed: sweeps side to side, dipping / lashes from corner to corner; seed fans / spore bursts.
//   Frost, the Glass Bell: swings like a bell / tolls up and down as well; icefall / a shattered column.
//   Orbit, the Sleeping Moon: circles the view / traces a figure eight; star spirals / a meteor shower.
//   Neon, the Lantern Keeper: side-steps in swing / zigzags like a searchlight; lantern lines / crossfire from the edges.
//   Ember, the Magma Choir: rises from the lava left, centre, right / stomps low then high; aimed fireballs / an eruption from below.
//   Cipher, the Glitch Regent: steps round a square / scans fast across the screen; a grid / packets from the corners.
//   Opal, the Molten Pearl: bounces / squishes in wide, low bounces; a splash that falls back / slow big blobs.
export const GUARD = {
  tidal: { rage: 'surge', move: 'drift', move2: 'whirl', attacks: ['ring', 'tide'] },
  verdant: { rage: 'lash', move: 'root', move2: 'lash', attacks: ['fan', 'spores'] },
  frost: { rage: 'swing', move: 'toll', move2: 'peal', attacks: ['icefall', 'column'] },
  orbit: { rage: 'eclipse', move: 'orbit', move2: 'eight', attacks: ['spiral', 'meteors'] },
  neon: { rage: 'dash', move: 'sway', move2: 'search', attacks: ['line', 'crossfire'] },
  ember: { rage: 'dive', move: 'erupt', move2: 'stomp', attacks: ['aimed', 'eruption'] },
  cipher: { rage: 'blink', move: 'glitch', move2: 'scan', attacks: ['grid', 'corners'] },
  opal: { rage: 'squash', move: 'bounce', move2: 'squish', attacks: ['splash', 'blobs'] },
};
// rage (angry phase only): how each guardian comes at you instead of one shared lunge, and what the toast says.
export const RAGE_LINE = {
  surge: 'rises like a wave and crashes in!', lash: 'lashes straight at you!', swing: 'swings in close at the bottom of each swing!',
  eclipse: 'pulls in to the centre, then flings out!', dash: 'dances on every beat now!', dive: 'dives and bursts up at you!',
  blink: 'blinks to the opposite corner!', squash: 'splats at you on every landing!',
};
// Which attack a guardian uses for its nth volley in a phase: the first alone while calm, then the two in turn.
export const guardianAttack = (g, phase, n) => phase === 0 ? g.attacks[0] : g.attacks[(n + 1) % 2];

// Three phases by health left: calm, angry (faster, lunges at you), and desperate (calls in its world's enemies).
export const guardianPhase = (hp, max) => hp > max * 0.66 ? 0 : hp > max * 0.33 ? 1 : 2;
// Beats between volleys, by phase.
export const VOLLEY_BEATS = [4, 3, 2];


// Where a guardian is at time t (seconds into the fight). beat is one beat in seconds. Returns x, y in the
// usual -1.6..1.6 by -1..1 space, and dz: how far it has lunged toward you (0 at rest, up to 14).
export function guardianPos(stageId, t, beat, phase) {
  const g = GUARD[stageId] || GUARD.tidal, move = phase === 2 ? g.move2 : g.move, bar = beat * 4, sp = 1 + phase * 0.45, b = Math.floor(t / bar), f = (t % bar) / bar;
  let x = 0, y = 0;
  if (move === 'drift') { x = Math.sin(t * 0.45 * sp) * 0.9; y = Math.sin(t * 0.3 * sp) * 0.35 + Math.max(0, Math.sin(t * 1.2)) * 0.15; }
  else if (move === 'root') { const a = t * 0.35 * sp; x = Math.sin(a) * 1.0; y = -0.15 - Math.abs(Math.sin(a)) * 0.25; }
  else if (move === 'toll') { x = Math.sin(t * Math.PI / (beat * 2) * Math.min(1.6, sp)) * 1.0; y = 0.25 - Math.abs(x) * 0.25; }
  else if (move === 'orbit') { const a = t * 0.55 * sp; x = Math.cos(a) * 1.0; y = Math.sin(a) * 0.5; }
  else if (move === 'sway') { const step = Math.floor(t / (beat * 2)) % 4, xs = [-0.8, 0, 0.8, 0][step]; x = xs + Math.sin(t * 2) * 0.1; y = Math.sin(t * 0.7) * 0.3; }
  else if (move === 'erupt') { const k = f < 0.3 ? f / 0.3 : 1; x = [-0.8, 0, 0.8, 0][b % 4]; y = -0.8 + k * 0.8 + Math.sin(t * 3) * 0.05 * k; }
  else if (move === 'glitch') { const every = phase === 2 ? beat * 2 : phase === 1 ? beat * 3 : bar, n = Math.floor(t / every); x = [-0.8, 0.8, 0.8, -0.8][n % 4]; y = [0.35, 0.35, -0.35, -0.35][n % 4]; }
  else if (move === 'bounce') { const p = (t % (beat * 2)) / (beat * 2); x = Math.sin(t * 0.5 * sp) * 1.0; y = -0.5 + 4 * p * (1 - p) * 0.9; }
  // The desperate moves, one per guardian.
  else if (move === 'whirl') { const a = t * 0.9; x = Math.cos(a) * 1.15; y = Math.sin(a) * 0.6; }
  else if (move === 'lash') { const p = (t % (bar * 2)) / (bar * 2), q = p < 0.5 ? p * 2 : 2 - p * 2, e = q * q * (3 - 2 * q); x = -1.1 + 2.2 * e; y = 0.5 - 1.0 * e; }
  else if (move === 'peal') { const a = t * Math.PI / (beat * 2); x = Math.sin(a) * 1.1; y = Math.cos(a * 2) * 0.4; }
  else if (move === 'eight') { const a = t * 0.7; x = Math.sin(a) * 1.15; y = Math.sin(a * 2) * 0.45; }
  else if (move === 'search') { const p = (t % bar) / bar, tri = p < 0.5 ? p * 2 : 2 - p * 2; x = -1.1 + 2.2 * tri; y = Math.sin(t * 2.4) * 0.35; }
  else if (move === 'stomp') { const p = (t % (beat * 2)) / (beat * 2); x = Math.sin(t * 0.6) * 0.9; y = p < 0.5 ? 0.6 - p * 3 : -0.9 + (p - 0.5) * 3; }
  else if (move === 'scan') { const p = (t % (beat * 2)) / (beat * 2), e = p * p * (3 - 2 * p); x = (Math.floor(t / (beat * 2)) % 2 ? 1.1 - 2.2 * e : -1.1 + 2.2 * e); y = Math.floor(t / (beat * 4)) % 2 ? 0.4 : -0.4; }
  else if (move === 'squish') { const p = (t % beat) / beat; x = Math.sin(t * 0.8) * 1.2; y = -0.8 + 4 * p * (1 - p) * 0.5; }
  // Angry (phase 2 of 3): each guardian comes at you its own way (its rage), building to a peak over the last quarter
  // of every two bars (pulse). Desperate, it keeps its own second move and lunges on that same pulse.
  let dz = 0;
  const lp = (t % (bar * 2)) / (bar * 2), pulse = phase >= 1 && lp > 0.75 ? Math.sin((lp - 0.75) / 0.25 * Math.PI) : 0;
  if (phase === 1) {
    const r = g.rage;
    if (r === 'surge') { y += pulse * 0.3; dz = pulse * 14; }
    else if (r === 'lash') { x *= 1 - pulse; dz = pulse * 12; }
    else if (r === 'swing') dz = Math.max(0, 1 - Math.abs(x) / 0.6) * 12;
    else if (r === 'eclipse') { x *= 1 - 0.8 * pulse; y *= 1 - 0.8 * pulse; dz = pulse * 12; }
    else if (r === 'dash') { const sx = [-0.8, 0, 0.8, 0][Math.floor(t / beat) % 4]; x = sx; dz = pulse * 10; }
    else if (r === 'dive') { y -= pulse * 0.5; x *= 1 - pulse; dz = pulse * 14; }
    else if (r === 'blink') { if (Math.floor(t / (beat * 3)) % 2) { x = -x; y = -y; } dz = pulse * 11; }
    else if (r === 'squash') { const p = (t % (beat * 2)) / (beat * 2); dz = (1 - 4 * p * (1 - p)) ** 4 * 11; }
  } else if (phase === 2) dz = pulse * 14;
  return { x: Math.max(-1.3, Math.min(1.3, x)), y: Math.max(-1.1, Math.min(0.8, y)), dz };
}

// One volley of shards as offsets and drifts from the guardian: dx, dy start offset, vx, vy sideways speed,
// aim true when the shard homes on the centre of the view (where you are). Bigger and wider when angrier.
export function guardianVolley(attack, phase, n = 0) {
  const k = 1 + phase; const out = [];
  const push = (dx, dy, vx, vy, o = {}) => out.push({ dx, dy, vx, vy, aim: false, ...o });
  // Tidal: a ring of bubbles spreading out, and a tide sweeping across in a row from one side.
  if (attack === 'ring') for (let i = 0; i < 4 + k * 2; i++) { const a = i / (4 + k * 2) * Math.PI * 2 + n; push(0, 0, Math.cos(a) * 0.35, Math.sin(a) * 0.25); }
  else if (attack === 'tide') { const side = n % 2 ? 1 : -1; for (let i = 0; i < 3 + k; i++) push(side * 1.5, -0.8 + i * 1.6 / (2 + k), -side * 0.5, 0, { abs: true }); }
  // Verdant: a fan of seeds, and a burst of spores from a pod that drifts out in every direction.
  else if (attack === 'fan') for (let i = 0; i < 2 + k; i++) { const a = (i / (1 + k) - 0.5) * 1.6; push(0, 0, Math.sin(a) * 0.4, -Math.cos(a) * 0.08); }
  else if (attack === 'spores') { const cx = ((n * 0.37) % 1) * 2 - 1; for (let i = 0; i < 4 + k; i++) { const a = i / (4 + k) * Math.PI * 2; push(cx, 0.3, Math.cos(a) * 0.15, Math.sin(a) * 0.12, { abs: true, sp: 0.7 }); } }
  // Frost: icicles falling across the top, and a column of shards straight down through the bell.
  else if (attack === 'icefall') for (let i = 0; i < 2 + k; i++) push(-1.2 + 2.4 * ((i + 0.5) / (2 + k)), 1.0, 0, -0.3, { abs: true });
  else if (attack === 'column') for (let i = 0; i < 2 + k; i++) push(0, 0.6 - i * 0.4, 0, 0, { sp: 1 + i * 0.15 });
  // Orbit: stars thrown out on a turning spiral, and a meteor shower slanting in from a top corner.
  else if (attack === 'spiral') for (let i = 0; i < 2 + k; i++) { const a = n * 0.9 + i * 2.1; push(Math.cos(a) * 0.3, Math.sin(a) * 0.3, Math.cos(a) * 0.3, Math.sin(a) * 0.2); }
  else if (attack === 'meteors') { const side = n % 2 ? 1 : -1; for (let i = 0; i < 2 + k; i++) push(side * (1.4 - i * 0.3), 1.0, -side * 0.35, -0.3, { abs: true, sp: 1.2 }); }
  // Neon: a line of lanterns, and crossfire aimed at you from both edges at once.
  else if (attack === 'line') for (let i = 0; i < 2 + k; i++) push((i - (1 + k) / 2) * 0.45, 0, 0, 0);
  else if (attack === 'crossfire') for (let i = 0; i < k; i++) for (const side of [-1, 1]) push(side * 1.5, 0.5 - i * 0.5, 0, 0, { abs: true, aim: true });
  // Ember: fireballs aimed straight at you, and an eruption bursting up from the lava below.
  else if (attack === 'aimed') for (let i = 0; i < k; i++) push((i - (k - 1) / 2) * 0.3, 0, 0, 0, { aim: true, sp: 1.15 });
  else if (attack === 'eruption') for (let i = 0; i < 2 + k; i++) push(-1.2 + 2.4 * ((i + 0.5) / (2 + k)), -1.0, 0, 0.45, { abs: true });
  // Cipher: a grid that blinks in, and fast packets from the four corners, aimed at you.
  else if (attack === 'grid') for (let i = 0; i < 2 + k; i++) push(-1.2 + 0.8 * (i % 4), 0.6 - 0.6 * Math.floor(i / 4), 0, 0, { abs: true });
  else if (attack === 'corners') for (let i = 0; i < Math.min(4, 1 + k); i++) push(i % 2 ? 1.4 : -1.4, i < 2 ? 0.9 : -0.9, 0, 0, { abs: true, aim: true, sp: 1.3 });
  // Opal: a splash thrown up that falls back down, and a few big slow blobs aimed at you.
  else if (attack === 'splash') for (let i = 0; i < 2 + k; i++) { const a = (i / (1 + k) - 0.5) * 1.4; push(0, 0, Math.sin(a) * 0.35, 0.4, { fall: true }); }
  else if (attack === 'blobs') for (let i = 0; i < k; i++) push((i - (k - 1) / 2) * 0.5, -0.1, 0, 0, { aim: true, sp: 0.7, big: true });
  return out;
}

// ---- Random rides (Hayden, Dec 14: "more immersion and unpredictable ... randomized patterns, direction changes") ----

// A fresh plan for one ride: each wave's pattern mix is drawn from the world's own patterns and the shared four.
// The camera directions stay the world's own, in order, and there are no turns mid-wave: Hayden (Dec 15) found
// the shuffled and surprise turns made enemies hard to keep track of, and wants the camera consistent.
// rand is injected so a recording or a test can fix it. The world's own patterns always lead.
const SHARED = ['rain', 'stream', 'spiral', 'bloom'];
export function ridePlan(stage, rand = Math.random) {
  const own = [...new Set(stage.waves.flatMap(w => w.split('+')).filter(p => !SHARED.includes(p)))];
  const pick = a => a[Math.floor(rand() * a.length)];
  const waves = [];
  for (let w = 0; w < 4; w++) {
    const a = own.length ? pick(own) : pick(SHARED);
    let b = rand() < 0.5 && own.length > 1 ? pick(own) : pick(SHARED); if (b === a) b = pick(SHARED.filter(x => x !== a));
    waves.push(a + '+' + b);
  }
  return { waves, views: [...stage.views] };
}

// ---- Guardian arenas (Hayden, Dec 22: "interactive bosses that change the world around you and have phases") ----

// What each guardian's lair turns into as the fight goes on (built in arena.js), and the world objects that
// appear with each new phase. Break all of a phase's objects and the guardian is stunned: its petals fall, it
// stops moving and attacking, and every hit on it counts double for a while. rage is the colour the sky and fog
// shift towards, ring the kind of thing that closes in around you, node what the breakable objects are called.
export const ARENA = {
  tidal: { rage: '#02060f', ring: 'whirlpool', node: 'pearls', shift: 'The water darkens and starts to spin' },
  verdant: { rage: '#1a0d06', ring: 'thorns', node: 'seed pods', shift: 'Thorns close in around you' },
  frost: { rage: '#200814', ring: 'shards', node: 'bells', shift: 'The ice cracks and the aurora turns red' },
  orbit: { rage: '#1c0f02', ring: 'meteors', node: 'stars', shift: 'An eclipse falls over the sky' },
  neon: { rage: '#020103', ring: 'lanterns', node: 'lanterns', shift: 'The city lights go out' },
  ember: { rage: '#3a0800', ring: 'lava', node: 'vents', shift: 'The lava rises' },
  cipher: { rage: '#2a3600', ring: 'firewall', node: 'nodes', shift: 'The system turns inside out' },
  opal: { rage: '#3a0a2a', ring: 'drips', node: 'bubbles', shift: 'The sky melts' },
};
// Where a phase's breakable objects sit, around the guardian (x, y in the usual -1.6..1.6 by -1..1 space).
export const NODE_SPOTS = [[-1.2, 0.55], [1.2, 0.55], [0, -0.8]];
// How long a stun lasts, in beats, and how long before a phase's objects come back after one.
export const STUN_BEATS = 8, NODE_RETURN_BEATS = 8;
// How strongly the lair has shifted in each phase (0 = as it was, 1 = fully changed).
export const arenaShift = phase => [0, 0.55, 1][phase] ?? 1;
// ---- Crescendo: the power-up (Hayden, Dec 22: "chain shot and double enemies") ----

// Kills fill a meter, more of it for playing well, and the player chooses when to let it go. For BARS bars every
// shot that lands jumps on to the nearest enemy, HOPS times, and every enemy comes as a pair, so there is twice as
// much to hit and twice as much that can hit you. REACH is how far (in wave units) a jump can go.
export const CRES = { KILL: 0.014, HURT: 0.1, BARS: 8, HOPS: 2, REACH: 2 };
// How much of the meter one kill is worth: an on-beat release and a full lock each count half as much again.
export const chargeFor = (onBeat, full) => CRES.KILL * (onBeat ? 1.5 : 1) * (full ? 1.5 : 1);
export const cresSeconds = bpm => CRES.BARS * 4 * 60 / bpm;
// An enemy's double: mirrored across the view, or stepped aside when it is too near the middle to mirror. A group's
// doubles get a group of their own, so the two groups move and break separately.
export function twinOf(e) {
  const grp = e.grp ? e.grp + 1000 : 0;
  if (Math.abs(e.x) < 0.3) return { ...e, x: e.x + (e.x < 0 ? -0.75 : 0.75), grp, twin: true };
  return { ...e, x: -e.x, vx: -(e.vx || 0), va: -(e.va || 0), grp, twin: true };
}
// One missed note used to throw the whole combo away, so it rarely grew and the music kept thinning out.
// A miss now costs half of it; being hit still costs all of it.
export const missCombo = combo => Math.floor(combo / 2);
// Combo milestones worth calling out: every 25.
export const comboMark = combo => combo > 0 && combo % 25 === 0;
// During a guardian fight there are no waves to double, so pairs of notes rush in from both sides instead.
export const bonusSpot = i => { const a = i * 0.7; return { x: 0.75 + 0.45 * Math.sin(a), y: 0.75 * Math.cos(a) }; };

// ---- More action (Hayden, Dec 22: "Then I want you to up the action") ----

// A charge: five notes in a V that dive in at RUSH times the usual speed, so each wave has moments that spike
// above its steady flow. They fly dead straight, because Hayden (Dec 15) wants movement he can follow.
export const RUSH = 1.9;
export const chargesIn = wave => 1 + Math.floor(wave / 2);
export const chargeSquad = (at, x, y) => [0, 1, 2, 3, 4].map(k => { const d = Math.abs(k - 2); return { at: at + d * 0.07, type: 'note', x: x + (k - 2) * 0.26, y: y + d * 0.16, vx: 0, vy: 0, va: 0, rush: true }; });
// After a hit nothing else can hurt you for this many seconds, so a busy field can't take half your harmony at once.
export const HIT_GRACE = 0.6;
