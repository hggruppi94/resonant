// Cuts the captured stretches into the trailer: each cut fades into the next (picture and song
// together), then the end card. Reads cuts.json next to this file.
//
//   node tools/trailer/make.mjs <capture-dir> <out.mp4>
//
// cuts.json lists { "seg": "<folder in capture-dir>", "from": seconds into the capture, "len": seconds }.
// A guardian cut may say "len": "kill+1.5" to end 1.5 seconds after the core breaks.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const [cap, outFile] = process.argv.slice(2);
const { cuts, fade, card } = JSON.parse(await readFile(join(here, 'cuts.json'), 'utf8'));

// Draw the end card at the capture's size.
const meta0 = JSON.parse(await readFile(join(cap, cuts[0].seg, 'meta.json'), 'utf8'));
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await pg.route(/fonts\.(googleapis|gstatic)\.com/, async r => {
  try { const body = execFileSync('curl', ['-sfL', '-A', 'Mozilla/5.0 Chrome/130', r.request().url()], { maxBuffer: 1 << 24 });
    await r.fulfill({ body, contentType: r.request().url().includes('css2') ? 'text/css' : 'font/woff2' }); } catch { await r.abort(); }
});
await pg.goto('file://' + join(here, 'card.html')); await pg.evaluate(() => document.fonts.ready);
await pg.screenshot({ path: join(cap, 'card.png') }); await b.close();

const args = ['-y', '-v', 'error'], fv = [], fa = [];
const pieces = [];
for (const c of cuts) {
  const m = JSON.parse(await readFile(join(cap, c.seg, 'meta.json'), 'utf8'));
  let len = c.len;
  if (typeof len === 'string') { // "kill+N": the core broke at m.bossDead on the song's clock.
    if (m.bossDead == null) throw new Error(`${c.seg}: the guardian was not beaten in the capture`);
    len = m.bossDead - m.pre - c.from + +len.split('+')[1];
  }
  pieces.push({ ...c, len, m });
}
pieces.forEach((p, i) => {
  args.push('-framerate', String(p.m.fps), '-start_number', String(Math.round(p.from * p.m.fps)), '-i', join(cap, p.seg, 'f%05d.jpg'));
  args.push('-ss', String(p.m.pre + p.from), '-t', String(p.len), '-i', join(cap, p.seg, 'song.wav'));
  fv.push(`[${i * 2}:v]trim=duration=${p.len},setpts=PTS-STARTPTS,fps=30,format=yuv420p[v${i}]`);
  fa.push(`[${i * 2 + 1}:a]aresample=48000,asetpts=PTS-STARTPTS[a${i}]`);
});
const ci = pieces.length * 2;
args.push('-loop', '1', '-framerate', '30', '-t', String(card), '-i', join(cap, 'card.png'));
fv.push(`[${ci}:v]format=yuv420p,setsar=1[v${pieces.length}]`);
// The song rings out under the card: the last cut's audio fades over the card's length.
const all = [...pieces.map(p => p.len), card];
let vchain = 'v0', achain = 'a0', t = all[0];
for (let i = 1; i < all.length; i++) {
  const off = (t - fade).toFixed(3);
  fv.push(`[${vchain}][v${i}]xfade=transition=fade:duration=${fade}:offset=${off}[x${i}]`); vchain = `x${i}`;
  if (i < pieces.length) { fa.push(`[${achain}][a${i}]acrossfade=d=${fade}[y${i}]`); achain = `y${i}`; }
  t += all[i] - fade;
}
fv.push(`[${vchain}]fade=t=in:d=0.8,fade=t=out:st=${(t - 1).toFixed(3)}:d=1[vout]`);
fa.push(`[${achain}]apad,atrim=duration=${t.toFixed(3)},afade=t=in:d=0.5,afade=t=out:st=${(t - card).toFixed(3)}:d=${card}[aout]`);
args.push('-filter_complex', [...fv, ...fa].join(';'), '-map', '[vout]', '-map', '[aout]',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', outFile);
execFileSync('ffmpeg', args, { stdio: 'inherit' });
console.log(`${outFile}: ${t.toFixed(1)} s`);
