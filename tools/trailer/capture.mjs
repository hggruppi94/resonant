// Captures one stretch of Resonant for the trailer, frame by frame, with its song rendered offline.
// The game runs in #record mode on a virtual clock, so a slow machine (or one with no GPU) still
// gets every frame and every note exactly in time.
//
//   node tools/trailer/capture.mjs <out-dir> <stage> <wave> <seconds> <layer> [warm-up seconds] [fps] [width] [height]
//
// Wave 4 is the guardian. Writes out-dir/f00000.jpg ... and out-dir/song.wav (warm-up trimmed off by
// the edit script, which reads out-dir/meta.json). Set THREE_DIR to a local three@0.169.0 package to
// avoid fetching it from jsDelivr. SHOT=play is a gameplay take (HUD and game camera) at the trailer tempo;
// SHOT=push|drift|low|rise|reveal|orbit makes it a film shot (no HUD, a
// camera move over the take); SLOW=0.4 plays the take at 40% speed for slow motion.
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);

// Playwright is resolved like require() would, so a global install works too.
const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const [out, si, wave, secs, layer, pre = '4', fps = '30', W = '1920', H = '1080'] = process.argv.slice(2);
const slow = +(process.env.SLOW || 1), shot = process.env.SHOT;
const total = +pre + +secs * slow + 1;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.css': 'text/css' };

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1 });
const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
await page.route('http://resonant.local/**', async r => {
  const p = decodeURIComponent(new URL(r.request().url()).pathname); const f = join(root, p === '/' ? 'index.html' : p);
  try { await r.fulfill({ body: await readFile(f), contentType: TYPES[extname(f)] || 'application/octet-stream' }); } catch { await r.fulfill({ status: 404 }); }
});
if (process.env.THREE_DIR) await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/**', async r => {
  const p = new URL(r.request().url()).pathname.replace('/npm/three@0.169.0/', '');
  await r.fulfill({ body: await readFile(join(process.env.THREE_DIR, p)), contentType: 'text/javascript' });
});
// Fonts come through curl, which knows the machine's proxy; headless Chrome sometimes does not.
await page.route(/fonts\.(googleapis|gstatic)\.com/, async r => {
  try { const { stdout } = await run('curl', ['-sfL', '-A', 'Mozilla/5.0 Chrome/130', r.request().url()], { encoding: 'buffer', maxBuffer: 1 << 24 });
    await r.fulfill({ body: stdout, contentType: r.request().url().includes('css2') ? 'text/css' : 'font/woff2' }); } catch { await r.abort(); }
});
await page.goto(`http://resonant.local/#record=${si},${wave},${total},${layer}` + (shot ? `,${shot},${pre},${+secs * slow}` : ''));
await page.waitForFunction(() => window.__step && window.__art, null, { timeout: 60000 });
await page.evaluate(() => window.__art);
await page.evaluate(() => window.__go());

const dt = 1 / +fps, t0 = Date.now();
// Warm-up: run the game without drawing until the stretch we want, so the field is already busy.
await page.evaluate(([n, dt]) => { for (let i = 0; i < n; i++) window.__step(dt, true); }, [Math.round(+pre * +fps), dt]);
let bossDead = null;
const n = Math.round(+secs * +fps);
for (let i = 0; i < n; i++) {
  // CRESC=<seconds> fills the Crescendo meter and lets it go at that point in the take, so a film or play take shows it.
  if (process.env.CRESC && i === Math.round(+process.env.CRESC * +fps)) await page.evaluate(() => { window.__app.charge(1); window.__app.crescendo(); });
  const r = await page.evaluate(dt => window.__step(dt), dt * slow);
  if (r.bossDead != null && bossDead == null) bossDead = r.bossDead;
  await page.screenshot({ path: join(out, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 92 });
  if (i % 60 === 0) console.log(`frame ${i}/${n}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
const wav = await page.evaluate(() => window.__song());
await writeFile(join(out, 'song.wav'), Buffer.from(wav, 'base64'));
await writeFile(join(out, 'meta.json'), JSON.stringify({ shot, slow, si: +si, wave: +wave, secs: +secs, layer: +layer, pre: +pre, fps: +fps, bossDead, errors }, null, 2));
console.log(errors.length ? 'errors: ' + errors.join(' | ') : 'no page errors', 'bossDead', bossDead);
await browser.close();
