// Draws the trailer's animated titles (title.html) frame by frame, and renders the score that
// sits under the whole cut (risers, hits, the opening and closing volleys) with the game's
// own synth, offline. Reads cine.json.
//
//   node tools/trailer/titles.mjs <capture-dir> [fps]
//
// Writes <capture-dir>/<title name>/f00000.jpg ... and <capture-dir>/score.wav.
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
const { chromium } = createRequire(import.meta.url)('playwright');
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', '..');
const [cap, fps = '30'] = process.argv.slice(2);
const cine = JSON.parse(await readFile(join(here, process.env.CINE || 'cine.json'), 'utf8')) // CINE=action.json picks another cut;

const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = []; page.on('pageerror', e => errors.push(String(e)));
await page.route('http://resonant.local/**', async r => {
  const f = join(root, decodeURIComponent(new URL(r.request().url()).pathname));
  try { await r.fulfill({ body: await readFile(f), contentType: extname(f) === '.js' ? 'text/javascript' : 'text/html' }); } catch { await r.fulfill({ status: 404 }); }
});
// Fonts come through curl, which knows the machine's proxy; headless Chrome sometimes does not.
await page.route(/fonts\.(googleapis|gstatic)\.com/, async r => {
  try { const { stdout } = await run('curl', ['-sfL', '-A', 'Mozilla/5.0 Chrome/130', r.request().url()], { encoding: 'buffer', maxBuffer: 1 << 24 });
    await r.fulfill({ body: stdout, contentType: r.request().url().includes('css2') ? 'text/css' : 'font/woff2' }); } catch { await r.abort(); }
});
await page.goto('http://resonant.local/tools/trailer/title.html');
await page.evaluate(() => window.ready);

for (const t of cine.titles) {
  const dir = join(cap, t.name); await mkdir(dir, { recursive: true });
  const n = Math.round(t.len * +fps);
  for (let i = 0; i < n; i++) {
    const url = await page.evaluate(([k, s, x]) => { window.render(k, s, x); return document.getElementById('c').toDataURL('image/jpeg', 0.93); }, [t.kind, i / +fps, t.text || '']);
    await writeFile(join(dir, `f${String(i).padStart(5, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await writeFile(join(dir, 'meta.json'), JSON.stringify({ title: true, fps: +fps, pre: 0 }));
  console.log(t.name, n, 'frames');
}

// The score: the game's own synth on the trailer's grid (120 BPM, B flat minor).
const wav = await page.evaluate(async ({ cues, length }) => {
  const { Music } = await import('/src/audio.js');
  const m = new Music(); m.offline = length + 2; m.clock = () => 0; m.init();
  m.stage = { bpm: 120, root: 46, scale: 'minor', sense: {} };
  const Q = 0.125, d = k => m.deg(k);
  const noise = (t, dur, vol, f0, f1) => {
    // A riser: noise through a band-pass that sweeps up, getting louder, cut dead at the end.
    const ac = m.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = m.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + dur * 0.95); v.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f); f.connect(v); v.connect(m.master); s.start(t); s.stop(t + dur + 0.05);
  };
  for (const [kind, t, a, b] of cues) {
    if (kind === 'pad') { m.pad(d(0) - 12, t, a, b); m.pad(d(4) - 12, t, a, b * 0.7); m.pad(d(2), t, a, b * 0.5); }
    // The dreamlike cues (draft 5): chords that glow and fade instead of drums that hit.
    else if (kind === 'bed') {
      // A slow chord bed under the whole cut, i - VI - III - VII, a new chord every two bars.
      const chords = [[0, 2, 4], [-2, 0, 2], [2, 4, 6], [-1, 1, 3]];
      for (let x = t, i = 0; x < t + a; x += 4, i++) chords[i % 4].forEach((k, j) => m.pad(d(k) - 12 + (j ? 12 : 0), x, 4.8, b * (j ? 0.6 : 1), d(k) - 12 + (j ? 12 : 0), 1400));
    }
    else if (kind === 'box') {
      // A music box: soft bells climbing the chord on the eighth notes.
      for (let x = t, i = 0; x < t + a; x += 0.25, i++) if (i % 8 !== 7) m.bell(d([0, 2, 4, 7, 4, 2, 7, 9][i % 8]) + 24, x, 1.2, b || 0.025);
    }
    else if (kind === 'chime') { m.bell(d(4) + 24, t, 2, 0.035); m.bell(d(0) + 24, t + 0.25, 2, 0.025); }
    else if (kind === 'bloom') {
      // Where draft 4 hit a drum: a chord that swells open with a bell on top. No sub or noise (Hayden
      // found them jarring in draft 5).
      const v = a || 1;
      [0, 2, 4].forEach((k, j) => m.pad(d(k) + (j ? 0 : -12), t - 0.3, 3.2 * v, 0.05 * v, d(k) + (j ? 0 : -12), 2000));
      m.bell(d(7) + 24, t, 3, 0.05 * v);
    }
    else if (kind === 'groove') {
      // A laid-back beat (draft 6): a soft thump on beats one and three, a brush on the off-beats and a round
      // bass on the chord's root, following the bed's chords. b scales it, so it can come in quietly.
      const roots = [0, -2, 2, -1], v = b || 1;
      for (let x = t; x < t + a - 0.01; x += 0.5) {
        const beat = Math.round((x - t) / 0.5), root = roots[Math.floor(x / 4) % 4];
        if (beat % 2 === 0) m.thump(x, 0.35 * v);
        m.brush(x + 0.25, 0.05 * v, beat % 2 ? 0.18 : 0.1);
        if (beat % 2 === 0) m.tone(d(root) - 24, x, 0.9, 'triangle', 0.16 * v, false, 380);
      }
    }
    else if (kind === 'drive') {
      // The upbeat beat for the action cut (Hayden: "doesnt look fun enough"): four on the floor, claps on two
      // and four, sixteenth-note brushes and a bass pumping eighths on the chord root. Soft attacks, no sub or noise bursts.
      const roots = [0, -2, 2, -1], v = b || 1;
      for (let x = t; x < t + a - 0.01; x += 0.125) {
        const s16 = Math.round((x - t) / 0.125), root = roots[Math.floor(x / 4) % 4];
        if (s16 % 4 === 0) m.thump(x, 0.4 * v);
        if (s16 % 8 === 4) m.hiss(x, 0.12 * v, 0.14, 'bandpass', 1500);
        m.brush(x, (s16 % 2 ? 0.025 : 0.045) * v, 0.06);
        if (s16 % 2 === 0) m.tone(d(root) - 24 + (s16 % 4 === 2 ? 12 : 0), x, 0.22, 'triangle', 0.15 * v, false, 600);
      }
    }
    else if (kind === 'air') m.swell(t, a, 0.18);
    else if (kind === 'glow') { m.pad(d(0) - 24, t, a, 0.05, d(0) - 24, 500); m.pad(d(4) + 12, t, a, 0.02, d(4) + 12, 3000); m.pad(d(7) + 12, t + 1, a - 1, 0.015, d(7) + 12, 3000); }
    else if (kind === 'breath') for (let x = t; x < t + a - 0.5; x += 2) m.swell(x, 2, 0.1);
    else if (kind === 'volley' && a === 'soft') {
      // The opening lights with the drum and gong swapped for a bloom.
      for (let i = 0; i < 8; i++) { m.tone(d(i * 2) + 24, t + 0.6 + i * Q * 1.2, 0.09, 'sine', 0.04); m.bell(d(i) + 24, t + 1.8 + i * Q + 0.32, 1.4, 0.05); }
      const hit = t + 1.8 + 7 * Q + 0.32; [0, 2, 4].forEach((k, j) => m.pad(d(k) + (j ? 0 : -12), hit - 0.2, 4, 0.06, d(k) + (j ? 0 : -12), 2200));
    }
    else if (kind === 'volley') {
      // The same timing as the title's lights: eight locks, then eight shots on the sixteenths.
      for (let i = 0; i < 8; i++) { m.tone(d(i * 2) + 24, t + 0.6 + i * Q * 1.2, 0.09, 'sine', 0.05); m.tone(d(i) + 12, t + 1.8 + i * Q + 0.32, 0.6, 'triangle', 0.13, true); }
      const hit = t + 1.8 + 7 * Q + 0.32; m.taiko(hit, 0.9, 1); m.gong(d(0) - 12, hit, 4, 0.18); m.sub(d(0) - 24, hit, 2.5, 0.5); m.hiss(hit, 0.3, 1.6, 'lowpass', 3000);
    }
    else if (kind === 'hit') { m.taiko(t, 0.8, 1); m.sub(d(0) - 24, t, 1.4, 0.4); m.hiss(t, 0.2, 1.2, 'lowpass', 2500); }
    else if (kind === 'soft') { m.taiko(t, 0.35, 0.6); }
    else if (kind === 'riser') noise(t, a, 0.35, 300, 9000);
    else if (kind === 'drone') { m.rumble(t, a, 0.35); m.pad(d(0) - 24, t, a, 0.06, d(0) - 24, 400); }
    else if (kind === 'heart') for (let x = t; x < t + a - 0.6; x += 1) { m.kick(x); m.kick(x + 0.28); }
    else if (kind === 'drop') { m.taiko(t, 1, 1); m.gong(d(0) - 12, t, 5, 0.22); m.sub(d(0) - 24, t, 3, 0.6); m.hiss(t, 0.45, 2.2, 'lowpass', 4000); }
  }
  const buf = await m.ac.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), n = buf.length;
  const v = new DataView(new ArrayBuffer(44 + n * 4)), str = (o, x) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, 48000, true); v.setUint32(28, 192000, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
  const u = new Uint8Array(v.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
}, { cues: cine.score, length: cine.length });
await writeFile(join(cap, 'score.wav'), Buffer.from(wav, 'base64'));
console.log(errors.length ? 'errors: ' + errors.join(' | ') : 'no page errors');
await b.close();
