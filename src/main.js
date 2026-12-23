// The game: state, waves, lock-on, scoring, the director, the HUD and the menus.
import { STAGES, SCALE_NAMES, REALMS, ENEMIES } from './stages.js';
import { MAX_LOCKS, HP, sixteenth, nextSixteenth, isOnBeat, volleyMult, scoreFor, volleyDegrees, layerFor, direct, buildWave, realmFor, SIG_HP, HURTS, sigMove, GUARD, ridePlan, seeded, guardianPhase, guardianPos, guardianVolley, VOLLEY_BEATS, FIRE_Z, BLOOM_Z, sprouts, shatterPick, CRES, chargeFor, cresSeconds, twinOf, RUSH, HIT_GRACE, missCombo, comboMark, bonusSpot, constellationMult, swung, erupts, guardianAttack, RAGE_LINE, ARENA, NODE_SPOTS, STUN_BEATS, NODE_RETURN_BEATS } from './rules.js';
import { Music } from './audio.js';
import { World, SPAWN_Z, PASS_Z, BOSS_Z } from './world.js';
import { loadAllArt, loadWorldArt } from './art.js';
import { Pad, AIM_SPEED, ASSIST } from './pad.js';
import { Adventure, secretsFound } from './adventure.js';
import { SOFT } from './rules.js';
import { reticleSVG } from './reticle.js';
import { Indicators, edgeSpot, TOO_LATE } from './indicators.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { return +localStorage.getItem(k) || d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

// #record=stage,wave,seconds,layer plays one stretch of a stage by itself on a virtual clock, so
// tools/trailer can draw it frame by frame and render the song offline, in perfect time, on a
// machine far too slow to play it live. Wave 4 is the guardian.
// An optional shot name, warm-up and length after that turn it into a film shot: no HUD, and
// the camera makes that move (World.shotCamera) over the take.
const REC = (() => { const m = location.hash.match(/^#record=(\d+),(\d+),([\d.]+),(\d)(?:,(\w+),([\d.]+),([\d.]+))?$/); return m && { si: +m[1], wave: +m[2], secs: +m[3], layer: +m[4], shot: m[5], pre: +m[6], len: +m[7], idle: 0, vt: 0 }; })();
const cv = $('cv'), world = new World(cv), music = new Music();
// The 'play' shot keeps the HUD and the game camera (a gameplay take for the trailer) but still plays at the
// trailer's tempo and key below, so gameplay takes join into one song like film shots do.
if (REC?.shot && REC.shot !== 'play') { document.documentElement.classList.add('cine'); world.shot = { name: REC.shot, t0: REC.pre, len: REC.len }; }
if (REC) { document.documentElement.classList.add('rec'); music.clock = () => REC.vt; music.offline = REC.secs; }
// Soft play (adventure and creative) draws its own island scene with the same renderer.
const adv = new Adventure(world.renderer);
const ro = new ResizeObserver(() => { const r = cv.getBoundingClientRect(); world.resize(r.width, r.height); adv.resize(r.width, r.height); }); ro.observe(cv);
window.__app = { renderer: world.renderer, world, adv, charge(v) { charge = v; }, crescendo: () => crescendo() }; // crescendo() lets the trailer capture fire it on cue.

// A device set to reduce motion gets no camera drift.
world.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Missed targets waiting to sprout again (Verdant), gathered during the update and spawned after it.
const sprouted = [];
let si = 0, stage = STAGES[0], state = 'ready', diff = 1, score = 0, combo = 0, harmony = 100, wave = 0, boss = null, bossT = 0, bossClock = 0, bossPhase = 0, bossVolley = 0, bossCall = 0, bossStun = 0, nodeBack = 0;
// artReady: this world's own art (and so its guardian model) has arrived. artHold: how much longer the
// guardian will wait for it before rising as the plain core instead.
let artReady = false, artHold = 0;
let plan = null, sigSeen = new Set(), pieceAt = -1, bossWait = 0, view = 'ahead', queue = [], waveT = 0, flash = 0, attractT = 0, ws, tot, dlog = [], targets = [], shots = [], locks = [];
// Crescendo (CRES in rules.js): charge fills from 0 to 1; power is the seconds left while it is running.
let charge = 0, power = 0, bonusT = 0, bonusN = 0, cresTold = false, hurtAt = -9;
let best = store.get('resonant-best', 0), unlocked = Math.max(1, store.get('resonant-unlocked', 1));
const ptr = { x: -99, y: -99, down: false, in: false };
const pad = new Pad(); let padDown = false;
// mode: 'ride' (the rail shooter), 'adventure' or 'creative' (soft play, see adventure.js).
// #adventure or #creative in the URL picks that mode, for testing.
let mode = location.hash === '#adventure' || location.hash === '#creative' ? location.hash.slice(1) : 'ride', actDown = false, actBtn = false, actPrev = false;
pad.onConnect = (g, on) => toast(on ? 'Controller connected. Stick to aim, hold A or a trigger, let go to fire.' : 'Controller disconnected');

// Light pulse setting. Gentle is the default; Off is the default when the device asks for
// reduced motion. Saved per browser.
const PULSE = { off: 0, gentle: 0.35, full: 1 };
let glitchT = 0;
let pulseMode = (() => { try { const v = localStorage.getItem('resonant-pulse'); if (PULSE[v] !== undefined) return v; } catch { /* private mode */ } return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'gentle'; })();
function setPulse(v) {
  pulseMode = v; world.pulseK = PULSE[v];
  try { localStorage.setItem('resonant-pulse', v); } catch { /* private mode */ }
  document.querySelectorAll('#pulse button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
}
document.getElementById('pulse').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (b) setPulse(b.dataset.v); });
setPulse(pulseMode);
// HUD-less mode: a cinematic way to play, with only the world and the reticle on screen.
// Saved per browser, and H flips it mid-ride.
function setHud(on) {
  document.documentElement.classList.toggle('hudless', !on);
  try { localStorage.setItem('resonant-hud', on ? 'on' : 'off'); } catch { /* private mode */ }
  document.querySelectorAll('#hud button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.v === 'on') === on));
}
document.getElementById('hud').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (b) setHud(b.dataset.v === 'on'); });
setHud((() => { try { return localStorage.getItem('resonant-hud') !== 'off'; } catch { return true; } })());

world.setStage(stage);
music.stage = stage;

function speedOf() { return (0.13 + 0.03 * diff) * (stage.bpm / 110); }
function spawn(type, x, y, o = {}) {
  const t = { type, x, y, z: o.z ?? SPAWN_Z, vx: o.vx || 0, vy: o.vy || 0, va: o.va || 0, vz: o.vz ?? speedOf() * 135, sig: type === 'sig' ? o.sig || stage.enemy : null, seg: o.seg || 0, grp: o.grp || 0, bounce: !!o.bounce, fire: !!o.fire, ph: Math.random() * 6, pend: 0, ll: 0,
    rot: Math.random() * 6, spin: (Math.random() - 0.5) * 3, shape: stage.shapes[Math.floor(Math.random() * stage.shapes.length)], ci: Math.random() < 0.5 ? 1 : 2, dead: false, gone: false };
  t.hp = t.sig ? SIG_HP[t.sig] : HP[type];
  // Each target belongs to the view it spawned in, so it keeps coming from that side even
  // after the camera turns again.
  t.basis = world.basis(o.view || view); t.fz = 0;
  // The first time each of a world's enemies shows up in a ride, say what it does.
  if (t.sig && !sigSeen.has(t.sig) && state === 'play') { sigSeen.add(t.sig); toast('New: ' + ENEMIES[t.sig]); }
  // In the volcano some plain targets burst up out of the lava (world.pos draws them below their path).
  if (state === 'play' && erupts(t, stage.sense)) t.erupt = 1;
  t.max = t.hp; targets.push(t); world.addTarget(t); return t;
}
// One enemy from the wave list, and during a Crescendo its double with it. Doubles are extra: missing one costs
// nothing and the director ignores them, but a doubled shard still hurts.
function spawnEntry(e) {
  for (const x of power > 0 ? [e, twinOf(e)] : [e]) {
    const t = spawn(x.type, x.x, x.y, { ...x, vz: x.type === 'shard' ? speedOf() * 330 : x.rush ? speedOf() * 135 * RUSH : undefined });
    t.twin = !!x.twin; t.rush = !!x.rush;
  }
}
function toast(m) { const e = $('toast'); e.textContent = m; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2800); }
// Words that float up from the reticle, or from a place on screen when one is given.
function pop(txt, x = ptr.x, y = ptr.y, cls = '') { const e = document.createElement('div'); e.className = 'pop ' + cls; e.textContent = txt; e.style.left = x + 'px'; e.style.top = y + 'px'; $('stage').append(e); setTimeout(() => e.remove(), 1000); }

function startWave() {
  // Turn to face this wave's direction first; when the view changes, the first enemies wait
  // a beat or two longer so they arrive after the turn has settled.
  // The ride plan (ridePlan in rules.js) picks this ride's pattern mixes; the directions are the world's own.
  const next = plan.views[wave % 4]; let delay = next === view ? 0 : 0.8; view = next;
  // A new realm comes through a portal (twice a stage, see realmFor); the wave waits until you are through it.
  delay = Math.max(delay, world.portalTo(realmFor(stage, wave), view));
  queue = buildWave(stage, wave, diff, Math.random, plan.waves[wave % 4]).map(e => ({ ...e, at: e.at + delay })); waveT = 0; ws = { hit: 0, miss: 0, dmg: 0 };
  const pat = plan.waves[wave % 4].replace('+', ' + '), from = view === 'ahead' ? '' : view === 'behind' ? ' · from behind' : view === 'up' ? ' · from above' : ` · from the ${view}`;
  // The third wave opens with the world's set piece, after the second portal, as the song builds.
  // It runs on game time (waveT), so a pause or a recording's virtual clock holds it too.
  pieceAt = wave === 2 ? delay : -1;
  $('wv').textContent = `Wave ${wave + 1} of 4 · ${pat}${from}`; toast(`Wave ${wave + 1}: ${pat}${from}`);
}
function endWave() {
  const d = direct(diff, ws); diff = d.diff;
  dlog.push(`Wave ${wave + 1}: ${Math.round(d.acc * 100)}% hits. ${d.msg}`); toast('Director: ' + d.msg);
  // A recording stays in its one realm: the same wave comes round again instead of the next.
  if (REC) { startWave(); return; }
  wave++; if (wave >= 4) startBoss(); else startWave();
}
function startBoss() {
  view = 'ahead';
  // The guardian waits in its lair: go through the portal first, then it rises.
  const wait = world.portalTo(stage.lair, 'ahead');
  // The guardian always rises from the game loop, so it can hold back until its model has loaded.
  bossWait = Math.max(wait, 1e-6); artHold = 6; $('wv').textContent = 'Guardian ahead';
  if (wait) toast('A portal opens…');
}
function spawnBoss() {
  boss = spawn('core', 0, 0, { z: BOSS_Z, vz: 0 }); boss.hp = boss.max = Math.round(HP.core * diff * (REC ? 3 : 1)); boss.shield = true; // A recorded fight is longer, so it lasts long enough to show.
  for (let i = 0; i < 6; i++) { const p = spawn('petal', 0, 0, { z: BOSS_Z + 1, vz: 0 }); p.ang = i / 6 * Math.PI * 2; }
  bossT = 0; bossClock = 0; bossPhase = 0; bossVolley = 0; bossCall = 0; bossStun = 0; nodeBack = 0; world.setArena(stage.id); $('wv').textContent = 'Guardian: ' + stage.boss; $('bb').hidden = false; toast(stage.boss + ' awakens. Break its petals first.');
}
// A phase's breakable world objects (rules.js ARENA, NODE_SPOTS): three crystals around the guardian. Break all
// three and it is stunned (see the guardian block in update and kill below).
function spawnNodes() {
  for (const [x, y] of NODE_SPOTS) spawn('node', x, y, { z: BOSS_Z + 6, vz: 0 });
  toast(`Break the ${ARENA[stage.id]?.node || 'crystals'} to stun ${stage.boss}!`);
}
function damage() {
  if (music.now - hurtAt < HIT_GRACE) return;
  hurtAt = music.now;
  if (REC) { flash = 1; return; }
  if (power <= 0) charge = Math.max(0, charge - CRES.HURT);
  harmony -= 10; flash = 1; combo = 0; ws.dmg++; tot.dmg++; music.hurt(); pad.rumble(0.8, 0.4, 220);
  if (harmony <= 0) gameOver();
}
function kill(t, mult) {
  const core = t.type === 'core', big = t.type === 'big';
  t.dead = true; world.burst(t, core ? 220 : big ? 70 : 34); world.shatter(t, core ? 90 : big ? 22 : 9, core ? 26 : big ? 8 : 4.5);
  // A puffer popped while it is puffed up is worth double.
  const got = scoreFor(t.type, combo, mult * (t.puffed ? 2 : 1)); score += got; combo++;
  bump($('cb')); if (comboMark(combo) && (power <= 0 || combo % 100 === 0)) pop(`${combo} combo!`, world.W / 2, world.H * 0.34, 'big');
  if (t.puffed) pop('Puffed ×2');
  if (t.type !== 'seed' && t.type !== 'shard' && !t.twin) { ws.hit++; tot.hit++; }
  // Some worlds' own enemies leave something behind: a twin jelly splits, a frost shell slows the field.
  if (t.sig === 'splitter') for (const d of [-1, 1]) spawn('note', t.x + d * 0.15, t.y, { z: t.z, vz: t.vz * 0.8, vx: d * 0.45 }).basis = t.basis;
  if (t.sig === 'shell') { targets.forEach(o => { if (o !== t && o.type !== 'core' && o.type !== 'petal') o.vz *= 0.6; }); pop('Frozen'); }
  foeKilled(t);
  if (t.type === 'seed') { harmony = Math.min(100, harmony + 20); toast('+ Harmony'); }
  // The last of a phase's world objects broken: the guardian is stunned, and its petals shatter with it.
  if (t.type === 'node' && boss && !targets.some(o => o !== t && o.type === 'node' && !o.dead && !o.gone)) {
    bossStun = 60 / stage.bpm * STUN_BEATS; boss.stunned = true; flash = 0.5; pad.rumble(0.7, 0.6, 300);
    targets.forEach(o => { if (o.type === 'petal' && !o.dead) { o.dead = true; world.burst(o, 20); } });
    toast(`${stage.boss} is stunned! Every hit counts double`);
  }
  if (t.type === 'core') { music.boom(); flash = 0.8; if (REC) REC.bossDead = music.now; else setTimeout(() => { if (state === 'play') stageClear(); }, 1600); }
  return got;
}

// What the newer enemies leave behind or change when one is popped. Group members find each other by grp.
function foeKilled(t) {
  const mates = t.grp ? targets.filter(o => o.grp === t.grp && o !== t && !o.dead && !o.gone) : [];
  const near = (vx, vy) => { const s = spawn('note', t.x, t.y, { z: t.z, vz: t.vz, vx, vy }); s.basis = t.basis; s.scale *= 0.55; return s; };
  if (t.sig === 'dandelion') for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; near(Math.cos(a) * 0.35, Math.sin(a) * 0.25 + 0.15); }
  else if (t.sig === 'bubble') near(0, 0.1);
  else if (t.sig === 'binary') mates.forEach(o => { o.vz *= 1.6; o.spin *= 3; });
  else if (t.sig === 'swarm') mates.forEach(o => { const a = Math.random() * Math.PI * 2; o.sx = Math.cos(a) * 0.5; o.sy = Math.sin(a) * 0.35; o.sa = 0; o.cx = o.x; o.cy = o.y; });
  else if (t.sig === 'firewall' && t.seg < 2 && !mates.some(o => o.seg < 2)) mates.forEach(o => { o.open = true; });
}

// Restarts a one-shot CSS animation, such as the combo number's hop on each kill.
function bump(e) { e.classList.remove('hop'); void e.offsetWidth; e.classList.add('hop'); }

function addCharge(v) {
  if (power > 0 || charge >= 1) return;
  charge = Math.min(1, charge + v);
  if (charge >= 1 && !cresTold) { cresTold = true; toast(`Crescendo ready: ${pad.active ? 'press X' : matchMedia('(pointer: coarse)').matches ? 'tap the glowing button' : 'right-click or press F'}`); }
}
// Lets the Crescendo go: everything in view splits in two, and for the next BARS bars every enemy comes with its double and every shot chains.
function crescendo() {
  if (state !== 'play' || adv.on || charge < 1 || power > 0) return;
  power = cresSeconds(stage.bpm); bonusT = 0; bonusN = 0; music.power = true;
  music.surge(nextSixteenth(music.now, music.lastBeat, sixteenth(stage.bpm)), sixteenth(stage.bpm)); world.blast(); pad.rumble(1, 0.8, 400);
  // Groups are left whole, because half-way through their dance a new member would have no place in it.
  for (const t of [...targets]) if (!t.dead && !t.gone && !t.grp && !t.rush && (t.type === 'note' || t.type === 'big' || t.type === 'sig')) {
    const e = twinOf(t), c = spawn(e.type, e.x, e.y, { z: t.z, vz: t.vz, vx: e.vx, vy: e.vy, va: e.va, sig: t.sig, bounce: t.bounce, fire: t.fire && !t.fired });
    c.basis = t.basis; c.fz = t.fz; c.twin = true;
  }
}
function endPower() { power = 0; charge = 0; music.power = false; }

function tryLock() {
  if (!ptr.down || state !== 'play' || locks.length >= MAX_LOCKS) return;
  const now = music.now;
  for (const t of targets) {
    if (t.dead || t.gone || t.pend >= t.hp || now - t.ll < 0.12 || t.z < SPAWN_Z + 8 || (t.type === 'core' && t.shield) || t.hide) continue;
    const s = world.screen(t), r = s.r + 18;
    if (s.front && (s.x - ptr.x) ** 2 + (s.y - ptr.y) ** 2 < r * r) {
      t.pend++; t.ll = now; locks.push(t); music.blip(locks.length);
      if (locks.length >= MAX_LOCKS) break;
    }
  }
  drawLockPips();
}
function release() {
  if (!locks.length || state !== 'play') { locks.forEach(t => (t.pend = 0)); locks = []; drawLockPips(); return; }
  const t0 = music.now, q = sixteenth(stage.bpm), bd = 60 / stage.bpm;
  const first = nextSixteenth(t0, music.lastBeat, q), on = isOnBeat(t0, music.lastBeat, bd), n = locks.length, star = constellationMult(n, stage.sense), mult = volleyMult(n, on) * star;
  const degs = volleyDegrees(music.chord, n);
  // The volley's own tally: its last shot shows what the whole volley earned.
  const volley = { n, left: n, kills: 0, pts: 0 };
  locks.forEach((target, i) => { const t = swung(first + i * q, music.lastBeat, q, stage.sense?.swing); shots.push({ target, t, t0, mult, on, volley, deg: degs[i], hops: power > 0 ? CRES.HOPS : 0, full: n === MAX_LOCKS, side: (i % 2 ? 1 : -1) * (0.4 + 0.1 * i) }); music.note(degs[i], t); music.hit(music.chord, t, i === n - 1 && n >= 4 ? 0.42 : 0.12 + 0.02 * i); });
  tot.bv = Math.max(tot.bv, n); pad.rumble(0, 0.15 + 0.05 * n, 60 + 10 * n);
  if (n === MAX_LOCKS) music.full(first);
  // In a Crescendo volleys come too fast for their names to be read, so only their totals show.
  if (power > 0) { /* no name */ } else if (n === MAX_LOCKS) pop('OCTAVE ×2'); else if (star > 1) pop('Constellation ×1.5'); else if (on) pop('On beat ×1.5');
  locks = []; drawLockPips();
}
function drawLockPips() {
  [...$('lk').children].forEach((e, i) => e.classList.toggle('on', i < locks.length));
  $('ret').querySelectorAll('.p').forEach((e, i) => e.classList.toggle('on', i < locks.length));
}

function stats() { return { acc: tot.hit / Math.max(1, tot.hit + tot.miss), bv: tot.bv, diff }; }
function showOv(h) { const o = $('ov'); o.innerHTML = `<div class="card">${h}</div>`; o.hidden = false; drawChips(); (o.querySelector('button.go') || o.querySelector('button'))?.focus({ preventScroll: true }); }
function hideOv() { $('ov').hidden = true; drawChips(); }
function drawChips() {
  // Every world is open in soft play; only the ride unlocks them one by one.
  const shut = i => i >= unlocked && mode === 'ride';
  const found = secretsFound();
  $('chips').innerHTML = STAGES.map((s, i) => `<button type="button" data-i="${i}" ${shut(i) ? 'disabled' : ''} aria-pressed="${i === si}" style="--c:${s.palette[1]};--d:${s.palette[2]}"><small>${shut(i) ? (i + 1) + ' · Locked' : 'World ' + (i + 1)}</small>${esc(s.name)}${found.includes(s.id) ? ' <span title="Hidden song found">✦</span>' : ''}</button>`).join('');
}
function applyStage() {
  world.setStage(stage); music.stage = stage; $('nm').textContent = stage.name;
  // Fetch this world's own art when it is chosen, then rebuild the realm so it appears (if still on that world).
  // A guardian that rose before its model arrived (a quick #guardian jump on a slow line) swaps to the model.
  const id = stage.id; artReady = false;
  loadWorldArt([id]).then(() => {
    if (stage.id !== id) return;
    artReady = true;
    if (world.realm && !world.portal) world.setRealm(world.realm.name);
    if (boss && !boss.dead && !boss.guardianMat) { world.removeTarget(boss); world.addTarget(boss); }
    if (adv.on) adv.addArt();
  });
  // The palette goes on the root, not just the stage, so the page around the game takes on the world's colours.
  stage.palette.forEach((c, i) => document.documentElement.style.setProperty('--w' + i, c));
  // Each world can bring its own lettering (Tidal's is soft and round); the rest keep Unbounded.
  document.body.style.setProperty('--hud', stage.sense?.font ? `'${stage.sense.font}'` : 'Unbounded');
  document.body.dataset.reticle = stage.sense?.reticle || 'diamond';
  // The aim reticle is redrawn for each world, with one pip per lock a volley can hold.
  $('ret').innerHTML = reticleSVG(stage.sense?.reticle, MAX_LOCKS);
}
function showReady() {
  state = 'ready'; applyStage(); $('wv').textContent = 'Ready'; $('bb').hidden = true;
  showOv(`<p class="k">Stage ${si + 1} of ${STAGES.length}</p><h2>${esc(stage.name)}</h2><p>${esc(stage.line)}</p>
  <ul class="tags"><li>${SCALE_NAMES[stage.scale]}</li><li>${stage.bpm} BPM</li><li>${stage.shapes.join(' · ')}</li><li>Guardian: ${esc(stage.boss)}</li></ul>
  <div class="modes" role="group" aria-label="Mode">${[['ride', 'Ride'], ['adventure', 'Adventure'], ['creative', 'Creative']].map(([m, n]) => `<button type="button" data-mode="${m}" aria-pressed="${m === mode}">${n}</button>`).join('')}</div>
  <p class="small" id="mdesc">${MODE_TEXT[mode]}</p>
  <button class="go" data-act="play">Play</button>`);
}
// Soft play is gentler than the ride: you move a spirit freely round the world's island.
const MODE_TEXT = {
  ride: 'The rail shooter: sweep to lock, release on the beat, face the guardian.',
  adventure: 'Move freely round the island. Find 8 lights to wake the guardian, and hunt the edges for 3 hidden echo shards; calm creatures with a volley. A bump costs a heart, but you can’t lose.',
  creative: 'Nothing can hurt you. Drop stones on the island and they loop as a tune, like a giant turntable.',
};
function clearField() { endPower(); targets.forEach(t => world.removeTarget(t)); targets = []; shots = []; locks = []; }
function play() {
  music.init(); if (!REC) music.ac.resume?.();
  if (mode !== 'ride' && !REC) { playSoft(); return; }
  leaveSoft();
  world.clearArena(); clearField(); plan = ridePlan(stage, REC ? seeded(REC.si * 7 + 1) : Math.random); sigSeen = new Set(); view = 'ahead'; bossWait = 0; world.setRealm(stage.realms[0]); score = 0; combo = 0; harmony = 100; endPower(); cresTold = false; wave = 0; boss = null; tot = { hit: 0, miss: 0, dmg: 0, bv: 0 }; dlog = [];
  state = 'play'; hideOv(); applyStage(); music.start(stage);
  // #guardian in the URL skips straight to the guardian, for testing and recording.
  if (REC) { wave = REC.wave; ws = { hit: 0, miss: 0, dmg: 0 }; if (wave >= 4) startBoss(); else startWave(); } else if (location.hash === '#guardian') { wave = 4; ws = { hit: 0, miss: 0, dmg: 0 }; startBoss(); } else startWave();
  drawLockPips();
}
function playSoft() {
  clearField(); state = 'play'; hideOv(); applyStage(); music.layer = 0; music.start(stage);
  document.body.classList.add('soft'); adv.enter(stage, mode, music); updateSoftHud();
  $('bb').hidden = true;
  toast(mode === 'creative' ? 'Move with the stick, WASD or by holding on the island. Space, A or ✦ drops a stone.' : 'Move with the stick, WASD or by holding on the island. Find the 8 lights.');
}
function leaveSoft() { if (adv.on) { adv.exit(); music.layer = 0; } document.body.classList.remove('soft'); $('lk').style.display = ''; }
function updateSoftHud() {
  $('nm').textContent = stage.name + (mode === 'creative' ? ' · Creative' : ' · Adventure');
  $('wv').textContent = mode === 'creative' ? `${adv.stones.length} of ${SOFT.STONES} stones` : adv.awake ? `${stage.boss} is awake` : `Lights ${adv.found} of ${SOFT.LIGHTS}`;
  $('sc').textContent = mode === 'creative' ? '∞' : '♥'.repeat(adv.hearts) + '♡'.repeat(SOFT.HEARTS - adv.hearts);
  $('cb').textContent = mode === 'creative' ? 'Invincible' : 'Hearts';
  $('act').textContent = mode === 'creative' ? '✦ Stone' : '✦ Calm';
  $('lk').style.display = mode === 'creative' ? 'none' : '';
}
function softEvents(ev) {
  for (const e of ev) {
    if (e.type === 'light' && e.n < SOFT.LIGHTS) toast(`A light returns: ${e.n} of ${SOFT.LIGHTS}`);
    else if (e.type === 'awake') { toast(`${stage.boss} wakes and sings with you`); setTimeout(() => { if (state === 'play' && adv.on) { state = 'pause'; music.stop(); showOv(`<p class="k">World awakened</p><h2>${esc(stage.name)}</h2><p>All eight lights are back and ${esc(stage.boss)} is singing. Keep exploring, or try another world.</p><button class="go" data-act="resume">Keep exploring</button><button class="go alt" data-act="menu">Choose a world</button>`); } }, 3500); }
    else if (e.type === 'hurt') { flash = 1; pad.rumble(0.6, 0.3, 180); if (e.home) toast('The song carries you home. Your lights are safe.'); }
    else if (e.type === 'secret') toast(`Echo shard ${e.n} of ${SOFT.SECRETS}: part of a hidden song`);
    else if (e.type === 'secretAll') toast(`${stage.name}'s hidden song! Your spirit takes its secret form.`);
    else if (e.type === 'calm') toast('Calmed: it blooms into a flower');
    else if (e.type === 'lock') [...$('lk').children].forEach((x, i) => x.classList.toggle('on', i < e.n));
  }
  if (ev.length) updateSoftHud();
}
function saveBest() { if (score > best) { best = score; store.set('resonant-best', best); } }
function stageClear() {
  state = 'clear'; music.stop(); saveBest(); $('bb').hidden = true;
  if (si + 1 < STAGES.length && unlocked < si + 2) { unlocked = si + 2; store.set('resonant-unlocked', unlocked); }
  const s = stats(), next = si + 1 < STAGES.length;
  showOv(`<p class="k">Stage cleared</p><h2>${esc(stage.name)}</h2>
  <div class="stats"><div><b>${score.toLocaleString()}</b><span>Score</span></div><div><b>${Math.round(s.acc * 100)}%</b><span>Hits</span></div><div><b>${s.bv}</b><span>Best volley</span></div><div><b>${s.diff.toFixed(2)}×</b><span>Intensity</span></div></div>
  <ul class="log">${dlog.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
  ${next ? `<button class="go" data-act="next">Next: ${esc(STAGES[si + 1].name)}</button>` : `<p><b>All ${STAGES.length} worlds cleared.</b></p>`}<button class="go alt" data-act="play">Play again</button>
  <p class="small">Best score ${best.toLocaleString()}. The director carries your intensity into the next stage.</p>`);
}
function gameOver() {
  state = 'over'; music.stop(); saveBest(); $('bb').hidden = true;
  showOv(`<p class="k">The song faded</p><h2>${score.toLocaleString()}</h2><p>You reached ${boss ? 'the guardian' : 'wave ' + (wave + 1)}. The director will go a little gentler.</p><button class="go" data-act="retry">Try again</button>`);
}

$('chips').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b || state === 'play') return; const i = +b.dataset.i; if (i >= unlocked && mode === 'ride') return; si = i; stage = STAGES[i]; showReady(); });
$('ov').addEventListener('click', e => {
  const a = e.target.closest('[data-act]')?.dataset.act; if (!a) return;
  if (a === 'play') play();
  else if (a === 'retry') { diff = Math.max(0.6, diff - 0.2); play(); }
  else if (a === 'next') { si++; stage = STAGES[si]; showReady(); }
  else if (a === 'resume') { state = 'play'; hideOv(); music.start(stage); }
  else if (a === 'menu') { leaveSoft(); showReady(); }
});
$('ov').addEventListener('click', e => {
  const b = e.target.closest('button[data-mode]'); if (!b) return;
  mode = b.dataset.mode; $('ov').querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x === b));
  $('mdesc').textContent = MODE_TEXT[mode]; drawChips();
});
// The on-screen action button, for touch screens in soft play (Space and A do the same).
const actOn = e => { e.preventDefault(); actBtn = true; }, actOff = () => { actBtn = false; };
$('act').addEventListener('pointerdown', actOn); $('act').addEventListener('pointerup', actOff); $('act').addEventListener('pointerleave', actOff); $('act').addEventListener('pointercancel', actOff);
const setPtr = e => { const r = cv.getBoundingClientRect(); ptr.x = Math.min(r.width, Math.max(0, e.clientX - r.left)); ptr.y = Math.min(r.height, Math.max(0, e.clientY - r.top)); };
addEventListener('pointerdown', () => document.body.classList.remove('pad'));
// In soft play the pointer walks the spirit (adventure.js), so it never locks or fires here.
// The right button lets the Crescendo go. While the left is held to lock, the browser reports a second
// button as a pointermove, not a new pointerdown, so both are read here.
cv.addEventListener('contextmenu', e => e.preventDefault());
$('cres').addEventListener('pointerdown', e => { e.preventDefault(); crescendo(); });
cv.addEventListener('pointerdown', e => { if (state !== 'play') return; e.preventDefault(); if (e.button === 2) { crescendo(); return; } try { cv.setPointerCapture(e.pointerId); } catch { /* old browsers */ } ptr.down = true; setPtr(e); if (!adv.on) tryLock(); });
cv.addEventListener('pointermove', e => { if (e.button === 2 && e.buttons & 2) crescendo(); if (ptr.down && e.pointerType === 'mouse' && !(e.buttons & 1)) up(); setPtr(e); ptr.in = true; $('ret').style.transform = `translate(${ptr.x}px,${ptr.y}px)`; if (!adv.on) tryLock(); });
// A mouse that runs off the game during play pins the reticle to the nearest edge, so pushing
// past the edge keeps turning the camera (src/steer.js) instead of dropping the aim.
cv.addEventListener('pointerleave', e => { if (!(e.pointerType === 'mouse' && state === 'play' && !adv.on)) ptr.in = false; });
addEventListener('pointermove', e => { if (state !== 'play' || adv.on || e.pointerType !== 'mouse' || e.target === cv) return; setPtr(e); ptr.in = true; $('ret').style.transform = `translate(${ptr.x}px,${ptr.y}px)`; });
const up = () => { if (ptr.down) { ptr.down = false; if (!adv.on) release(); } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
function pause() { state = 'pause'; music.stop(); showOv(`<p class="k">Paused</p><h2>${esc(stage.name)}</h2><button class="go" data-act="resume">Resume</button>${adv.on ? '<button class="go alt" data-act="menu">Choose a world</button>' : ''}`); }
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });
// Space and the arrows would scroll the page during play; they aim and lock instead.
addEventListener('keydown', e => {
  if (state === 'play' && /^(Space|Arrow)/.test(e.code)) e.preventDefault();
  if (e.code === 'KeyH' && !e.repeat) setHud(document.documentElement.classList.contains('hudless'));
  if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { if (state === 'play') pause(); else if (state === 'pause') $('ov').querySelector('[data-act=resume]')?.click(); }
});

// The recording's player: glide the reticle to the nearest target it can lock, hold while it
// sweeps, and let go when the volley is full or nothing is left in reach.
function autopilot(dt) {
  let best = null, bd = Infinity;
  for (const t of targets) {
    if (t.dead || t.gone || t.pend >= t.hp || t.z < SPAWN_Z + 8 || (t.type === 'core' && t.shield) || t.hide) continue;
    const s = world.screen(t);
    if (!s.front || s.x < 40 || s.y < 40 || s.x > world.W - 40 || s.y > world.H - 40) continue;
    const d = (s.x - ptr.x) ** 2 + (s.y - ptr.y) ** 2; if (d < bd) { bd = d; best = s; }
  }
  if (best) { const k = Math.min(1, dt * 10); ptr.x += (best.x - ptr.x) * k; ptr.y += (best.y - ptr.y) * k; ptr.down = true; REC.idle = 0; } else REC.idle += dt;
  if (locks.length && (locks.length >= MAX_LOCKS || REC.idle > 0.25)) { ptr.down = false; release(); }
  ptr.in = true; $('ret').style.transform = `translate(${ptr.x}px,${ptr.y}px)`;
}

// The visible buttons a controller can move between: the menu card first, then the world
// chips and the light-pulse setting.
function menuButtons() {
  const list = [...$('ov').querySelectorAll('button'), ...$('chips').querySelectorAll('button:not([disabled])'), ...document.querySelectorAll('#pulse button')];
  return list.filter(b => b.offsetParent !== null);
}
function moveFocus(d) {
  // Programmatic focus does not always show a focus ring, so the page says a controller is driving.
  document.body.classList.add('pad');
  const list = menuButtons(); if (!list.length) return;
  const i = list.indexOf(document.activeElement);
  list[i < 0 ? 0 : (i + d + list.length) % list.length].focus();
}
// Reads the controller and keyboard once a frame: in play it moves the reticle and holds
// the lock; in the menus it moves focus and presses buttons.
function padInput(dt) {
  const s = pad.poll(), p = s.pressed;
  if (state === 'play' && adv.on) {
    if (p.start) { pause(); return; }
    actDown = s.lock || actBtn; softIn = s;
    return;
  }
  if (state === 'play') {
    if (p.start) { pause(); return; }
    if (p.power) crescendo();
    if (s.aim.x || s.aim.y) {
      const r = cv.getBoundingClientRect();
      if (!ptr.in || ptr.x < 0) { ptr.x = r.width / 2; ptr.y = r.height / 2; }
      // Aim assist: the reticle slows over anything it could lock, so sweeps catch each target.
      const over = targets.some(t => { if (t.dead || t.gone || t.z < SPAWN_Z + 8) return false; const q = world.screen(t), rr = q.r + 18; return q.front && (q.x - ptr.x) ** 2 + (q.y - ptr.y) ** 2 < rr * rr; });
      const v = AIM_SPEED * r.width * dt * (over ? ASSIST : 1);
      ptr.x = Math.min(r.width, Math.max(0, ptr.x + s.aim.x * v)); ptr.y = Math.min(r.height, Math.max(0, ptr.y + s.aim.y * v));
      ptr.in = true; $('ret').style.transform = `translate(${ptr.x}px,${ptr.y}px)`;
    }
    if (p.lock && !padDown) { padDown = true; ptr.down = true; if (!ptr.in) { const r = cv.getBoundingClientRect(); ptr.x = r.width / 2; ptr.y = r.height / 2; ptr.in = true; $('ret').style.transform = `translate(${ptr.x}px,${ptr.y}px)`; } }
    else if (!s.lock && padDown) { padDown = false; up(); }
    return;
  }
  padDown = false;
  if (state === 'pause' && (p.start || p.ok)) { $('ov').querySelector('[data-act=resume]')?.click(); return; }
  // Keyboard menus already work with Tab and Enter, so only the controller drives focus here.
  if (!pad.active) return;
  if (p.up || p.left) moveFocus(-1);
  if (p.down || p.right) moveFocus(1);
  if (p.ok || p.start) { const f = document.activeElement; if (menuButtons().includes(f)) f.click(); else moveFocus(0); }
}

function update(dt) {
  const now = music.now; music.update();
  if (REC && state === 'play') autopilot(dt);
  if (state === 'play') {
    waveT += dt; if (pieceAt >= 0 && waveT >= pieceAt) { pieceAt = -1; world.setPiece(view); }
    while (queue.length && queue[0].at <= waveT) { spawnEntry(queue.shift()); }
    // A self-playing recording lets it go as soon as it is ready; a film shot never does, to keep its framing.
    if (REC && !REC.shot && charge >= 1) crescendo();
    if (power > 0) {
      power -= dt;
      // A guardian comes alone, so its fight is doubled with a pair of notes rushing in on every beat.
      bonusT -= dt;
      if (boss && !boss.dead && bonusT <= 0) { bonusT += 60 / stage.bpm; const b = bonusSpot(bonusN++); for (const d of [-1, 1]) spawn('note', b.x * d, b.y, { z: -75, vz: 40 }).twin = true; }
      if (power <= 0) endPower();
    }
    tryLock();
    if (bossWait > 0) {
      bossWait -= dt;
      // On a slow line the guardian's model can still be downloading: it waits in its lair (up to six
      // seconds) rather than rising as the plain core and swapping to the model in front of the player.
      if (bossWait <= 0) { if (!artReady && artHold > 0) { artHold -= dt; bossWait = 1e-6; } else spawnBoss(); }
    }
    if (boss && !boss.dead) {
      boss.shield = targets.some(t => t.type === 'petal' && !t.dead);
      bossT += dt;
      // The guardian moves its own way (GUARD in rules.js), and fights in three phases as its health falls:
      // calm, then angry (faster, lunging at you, its petals grow back once), then desperate (it calls in its
      // world's enemies). Its volleys come every four, three, then two beats, in its own shape.
      const beat = 60 / stage.bpm, g = GUARD[stage.id] || GUARD.tidal, ph = guardianPhase(boss.hp, boss.max);
      if (bossStun <= 0) bossClock += dt;
      if (ph > bossPhase) {
        // A new phase changes the lair around you (arena.js) and brings three new things to break.
        bossPhase = ph; flash = 0.6; music.boom(); pad.rumble(0.6, 0.5, 300); world.arena?.setPhase(ph);
        toast(ph === 1 ? `${ARENA[stage.id]?.shift || 'The lair changes'}. ${stage.boss} ${RAGE_LINE[g.rage] || 'is angry!'}` : `${ARENA[stage.id]?.shift || 'The lair changes'}. ${stage.boss} is desperate!`);
        if (ph === 1) for (let i = 0; i < 3; i++) { const p = spawn('petal', boss.x, boss.y, { z: boss.z + 1, vz: 0 }); p.ang = i / 3 * Math.PI * 2; }
        targets.forEach(t => { if (t.type === 'node') t.gone = true; }); spawnNodes(); nodeBack = 0;
      }
      // Stunned: it hangs still where it is and holds its fire until the stun wears off.
      if (bossStun > 0) { bossStun -= dt; bossT = 0; boss.stunned = bossStun > 0; if (!boss.stunned) toast(`${stage.boss} recovers`); }
      else {
        // On a narrow (phone) screen the guardian keeps to a narrower path, so it never moves half off the edge.
        const gp = guardianPos(stage.id, bossClock, beat, bossPhase), narrow = Math.min(1, cv.clientWidth / Math.max(1, cv.clientHeight) / 1.5);
        boss.gx = gp.x * narrow; boss.gy = gp.y; boss.z = BOSS_Z + gp.dz;
        // Once a phase's objects are all broken, a fresh set comes back after a while, so a stun can be earned again.
        if (bossPhase > 0 && !targets.some(t => t.type === 'node' && !t.dead && !t.gone) && (nodeBack += dt) > beat * NODE_RETURN_BEATS) { nodeBack = 0; spawnNodes(); }
      }
      if (bossT > beat * VOLLEY_BEATS[bossPhase] / Math.min(1.4, diff)) {
        bossT = 0;
        const n = bossVolley++;
        for (const v of guardianVolley(guardianAttack(g, bossPhase, n), bossPhase, n)) {
          const s = spawn('shard', v.abs ? v.dx : boss.x + v.dx, v.abs ? v.dy : boss.y + v.dy, { z: boss.z + 2, vz: speedOf() * 190 * (v.sp || 1), vx: v.vx, vy: v.vy });
          s.free = !v.aim; s.fall = !!v.fall; if (v.big) s.scale *= 1.6;
        }
      }
      // Desperate: one of the world's own enemies every two bars, from beside the guardian.
      if (bossPhase === 2 && stage.enemy && (bossCall += dt) > beat * 8) {
        bossCall = 0; const kinds = [stage.enemy, ...(stage.foes || [])], k = kinds[Math.floor(Math.random() * kinds.length)];
        spawn('sig', boss.x + (Math.random() - 0.5), boss.y, { z: boss.z + 3, vz: speedOf() * 120, sig: k });
      }
      $('bf').style.width = (boss.hp / boss.max * 100) + '%';
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]; if (now < s.t) continue;
      shots.splice(i, 1); const t = s.target, v = s.volley;
      // Chain shot: a shot that lands jumps on to the nearest enemy nobody has locked, a sixteenth later and a third
      // higher, so the chain is heard as well as seen. A jump counts as part of the volley that started it.
      const o = s.hops > 0 && !t.gone && shatterPick(t, targets, CRES.REACH, 60);
      if (o) {
        const q = sixteenth(stage.bpm), at = Math.max(s.t + q, now + 0.02); o.pend++; o.ll = now; v.left++;
        shots.push({ target: o, t: at, t0: now, from: world.pos(t).clone(), mult: s.mult, on: s.on, volley: v, deg: s.deg + 2, hops: s.hops - 1, side: s.side }); music.note(s.deg + 2, at); music.hit(music.chord, at, 0.16);
      }
      const last = --v.left === 0;
      if (last && v.n >= 4) { const p = world.screen(t); s.at = [Math.min(world.W - 70, Math.max(70, p.x)), Math.min(world.H - 30, Math.max(120, p.y))]; }
      // The end of a volley of four or more shows its total where it landed, with one wide ring behind it.
      const tally = () => { if (!s.at || !v.kills) return; pop(`${v.kills} hit${v.kills > 1 ? 's' : ''} +${v.pts.toLocaleString()}`, ...s.at, 'tally'); };
      if (t.dead || t.gone) { tally(); continue; }
      // A stunned guardian takes double damage from every hit.
      t.hp -= t.type === 'core' && t.stunned ? 2 : 1; t.pend = Math.max(0, t.pend - 1); t.hitFlash = 1; world.burst(t, 8, world.pal[3]);
      if (t.hp <= 0) {
        v.pts += kill(t, s.mult); v.kills++; if (last && v.n >= 4) world.ring(world.pos(t).clone(), world.pal[3], 6 + v.n * 1.4, 0.6);
        if (t.type !== 'seed') addCharge(chargeFor(s.on, s.full));
        // Cipher: the screen glitches for a moment on each kill (not with the light pulse off, and not too often).
        if (stage.sense?.glitch && pulseMode !== 'off' && now - glitchT > 0.12) { glitchT = now; const e = $('stage'); e.classList.remove('glitch'); void e.offsetWidth; e.classList.add('glitch'); }
        // Frost: a full lock shatters the nearest target beside each one it breaks.
        const c = s.full && stage.sense?.shatter && shatterPick(t, targets);
        if (c) { c.hp = 0; world.burst(c, 40, world.pal[3]); v.pts += kill(c, s.mult); v.kills++; }
      }
      tally();
    }
  } else if (state !== 'pause') {
    attractT += dt; if (attractT > 0.5 && targets.length < 18) { attractT = 0; spawn('note', Math.random() * 3.2 - 1.6, Math.random() * 2 - 1, { vz: 16 }); }
  }
  for (const t of targets) {
    if (t.dead || t.gone) continue;
    t.rot += t.spin * dt;
    if (t.type === 'petal' && boss) { t.ang += dt * 0.9 * (1 + bossPhase * 0.5); t.x = boss.x + Math.cos(t.ang) * 0.95; t.y = boss.y + Math.sin(t.ang) * 0.75; t.z = boss.z + 1; continue; }
    // The guardian eases toward where its move puts it (set above), so jumps read as quick glides, not pops.
    if (t.type === 'core') { const k = Math.min(1, dt * 6); t.x += ((t.gx ?? 0) - t.x) * k; t.y += ((t.gy ?? 0) - t.y) * k; continue; }
    if (t.sig) {
      sigMove(t, dt, music.phase());
      // A bud nobody popped bursts into three notes as it nears.
      if (t.sig === 'bloomer' && t.z > BLOOM_Z && !t.pend) {
        t.gone = true; world.burst(t, 24);
        for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; spawn('note', t.x, t.y, { z: t.z, vz: t.vz, vx: Math.cos(a) * 0.5, vy: Math.sin(a) * 0.4 }).basis = t.basis; }
        continue;
      }
    }
    if (t.va) { const a = Math.atan2(t.y, t.x) + t.va * dt, r = Math.hypot(t.x, t.y); t.x = Math.cos(a) * r; t.y = Math.sin(a) * r; }
    if (t.type === 'shard' && !t.free) { t.x *= 1 - dt * 0.6; t.y *= 1 - dt * 0.6; }
    // Opal's splash is thrown up and falls back down.
    if (t.fall) t.vy -= dt * 0.9;
    // Enemies that fight back: one fires a shard at you as it comes in range (it glows first, see world.js).
    if (t.fire && !t.fired && t.z > FIRE_Z && state === 'play') {
      t.fired = true; world.burst(t, 10); spawn('shard', t.x, t.y, { z: t.z + 2, vz: speedOf() * 230 }).basis = t.basis;
      if (!sigSeen.has('fire')) { sigSeen.add('fire'); toast('Some enemies shoot back: pop their shards'); }
    }
    // Opal's drips bounce off the bottom of the view instead of falling out of it.
    if (t.bounce && t.y < -1 && t.vy < 0) t.vy = -t.vy * 0.8;
    t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt;
    if (t.erupt) t.erupt = Math.max(0, t.erupt - dt * 1.4);
    // Enemies from the walls also drift back with the ride, sliding past beside you.
    t.fz += t.basis.side * stage.bpm / 110 * 9 * dt;
    if (t.z > PASS_Z || t.fz > 45) {
      t.gone = true;
      if (state === 'play') { if ((t.type === 'shard' || HURTS.includes(t.sig)) && t.z > PASS_Z) damage(); else if (t.type === 'note' || t.type === 'big' || t.type === 'sig') { if (!t.twin) { ws.miss++; tot.miss++; combo = missCombo(combo); } } }
      if (state === 'play' && !t.twin && sprouts(t, stage.sense)) sprouted.push(t);
    }
  }
  // Sprouts are added after the loop, so the list isn't growing while it is walked.
  for (const t of sprouted.splice(0)) { const s = spawn('note', t.x * 0.8, t.y * 0.8, { z: SPAWN_Z * 0.6, vz: t.vz }); s.sprout = true; s.basis = t.basis; s.scale *= 0.75; }
  targets = targets.filter(t => { if (t.dead || t.gone) { world.removeTarget(t); return false; } return true; });
  // The next wave rolls in while the last few stragglers are still out (Hayden: "more consistent waves").
  if (state === 'play' && !boss && bossWait <= 0 && !queue.length && targets.filter(t => t.type !== 'shard' && !t.twin).length <= 5 && waveT > 1) endWave();
  music.layer = power > 0 ? 3 : REC ? REC.layer : layerFor(combo, wave, !!boss);
  flash = Math.max(0, flash - dt * 2);
  $('sc').textContent = score.toLocaleString(); $('cb').textContent = 'Combo ' + combo; $('hf').style.width = Math.max(0, harmony) + '%';
  [...$('lp').children].forEach((e, i) => e.classList.toggle('on', i <= music.layer));
  // The meter fills as you play and drains as you spend it; the button and the reticle glow when it is ready.
  const ready = state === 'play' && charge >= 1 && power <= 0;
  $('cf').style.transform = `scaleX(${(power > 0 ? power / cresSeconds(stage.bpm) : charge).toFixed(3)})`;
  $('cm').classList.toggle('ready', ready || power > 0); $('cres').classList.toggle('on', ready); $('ret').classList.toggle('ready', ready || power > 0); $('stage').classList.toggle('power', power > 0 && state === 'play');
  $('hurt').style.opacity = Math.min(1, flash).toFixed(2);
  $('ret').classList.toggle('on', state === 'play' && ptr.in); $('ret').classList.toggle('down', ptr.down);
  // The reticle's centre swells on each beat and settles before the next, so aim and song share a pulse.
  $('ret').style.setProperty('--b', ((1 - music.phase()) ** 4).toFixed(3));
}

// The arrows at the edge of the view (indicators.js). Drawn after the camera has moved, so they match this frame.
const marks = new Indicators($('marks'));
function drawMarks() {
  if (state === 'pause') return;
  if (state !== 'play') { marks.clear(); return; }
  const list = [];
  for (const t of targets) {
    // Petals circle the guardian, which has its own arrow, and seeds are gifts rather than enemies.
    if (t.dead || t.gone || t.hide || t.type === 'petal' || t.type === 'seed') continue;
    const s = world.screen(t);
    if (s.front && s.x > -s.r * 0.5 && s.x < world.W + s.r * 0.5 && s.y > -s.r * 0.5 && s.y < world.H + s.r * 0.5) continue;
    // About to be gone, either past you or (from the walls) carried back by the ride, as in update().
    const slide = t.basis.side * stage.bpm / 110 * 9;
    if ((t.vz > 0 && (PASS_Z - t.z) / t.vz < TOO_LATE) || (slide > 0 && (45 - t.fz) / slide < TOO_LATE)) continue;
    const p = world.inView(t);
    list.push({ ...edgeSpot(p.x, p.y, p.z, world.W, world.H), danger: t.type === 'shard' || HURTS.includes(t.sig), near: Math.min(1, Math.max(0, 1 - (PASS_Z - t.z) / (PASS_Z - SPAWN_Z))), key: t });
  }
  marks.draw(list);
}

let last = performance.now() / 1000, t = 0, softIn = null;
function frame() {
  const tp = performance.now() / 1000, dt = Math.min(0.05, tp - last); last = tp;
  padInput(dt); step(dt); requestAnimationFrame(frame);
}
function step(dt, noRender = false) {
  if (adv.on) {
    marks.clear();
    // Soft play runs its own island instead of the tunnel; the song keeps time underneath.
    if (state === 'play') {
      music.update(); t += dt;
      const s = softIn || { move: { x: 0, y: 0 }, look: { x: 0, y: 0 } }, act = actDown || actBtn;
      const r = cv.getBoundingClientRect();
      const ev = adv.update(dt, { move: s.move, look: s.look, act, actPressed: act && !actPrev, ptr: { down: ptr.down, x: ptr.x / r.width * 2 - 1, y: -(ptr.y / r.height * 2 - 1) } }, music.phase());
      actPrev = act; softEvents(ev);
    }
    flash = Math.max(0, flash - dt * 2); $('hurt').style.opacity = Math.min(1, flash).toFixed(2);
    [...$('lp').children].forEach((e, i) => e.classList.toggle('on', i <= music.layer));
    if (!noRender) adv.render(state === 'pause' ? 0 : dt);
    return;
  }
  if (state !== 'pause') { update(dt); t += dt; }
  // In the menus the camera looks around the tunnel on its own, a new direction every 9 seconds.
  if (state !== 'play' && state !== 'pause') {
    view = ['ahead', 'right', 'behind', 'left', 'up'][Math.floor(t / 9) % 5];
    // The menus tour the chosen world's own realms through portals, one every 14 seconds.
    const own = [...new Set([...stage.realms, stage.lair])], tour = own[Math.floor(t / 14) % own.length];
    if (tour !== world.realmName) world.portalTo(tour, view);
  }
  world.frame(state === 'pause' ? 0 : dt, { phase: music.phase(), speed: stage.bpm / 110, targets, shots, now: music.now, pointer: ptr, flash, t, view, noRender, power: power > 0, steer: state === 'play' && !REC });
  if (!noRender) drawMarks();
}
showReady();
if (REC) {
  si = REC.si; stage = STAGES[si];
  // A film shot plays at the trailer's tempo and key (120 BPM, root B flat), so every world's
  // own band, and every shot's note, joins up into one song when the takes are cut on the bar.
  if (REC.shot) stage = { ...stage, bpm: 120, root: 46 }; ptr.x = cv.clientWidth / 2; ptr.y = cv.clientHeight / 2;
  // The capture script calls __step once per frame, then __song once at the end for the audio.
  window.__step = (dt, noRender) => { REC.vt += dt; if (music.running) music.tick(); step(dt, noRender); return { bossDead: REC.bossDead ?? null }; };
  // The song comes back as a 16-bit stereo WAV in base64, small enough to pass out of the page.
  window.__song = async () => {
    music.stop(); const b = await music.ac.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), n = b.length;
    const v = new DataView(new ArrayBuffer(44 + n * 4)), str = (o, x) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
    v.setUint32(24, 48000, true); v.setUint32(28, 192000, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
    const u = new Uint8Array(v.buffer); let bin = ''; for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(bin);
  };
  window.__go = () => play();
} else requestAnimationFrame(frame);
// Load whatever generated realm art exists, then rebuild the current realm so it shows up.
window.__art = Promise.all([loadAllArt(REALMS), loadWorldArt([stage.id])]).then(() => { if (world.realm && !world.portal) world.setRealm(world.realm.name); });
window.__ready = true;
