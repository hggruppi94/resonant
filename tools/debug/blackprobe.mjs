// Finds what turns a world black on one machine's graphics card: it plays a stretch of the ride on the real GPU,
// then hides each part of the scene in turn (each realm part, the life, the bloom, the dimming pass, the action)
// and reports how much of the middle of the screen is black with and without it. The part whose hiding clears
// the black is the one making the bad pixels. Debugging only; nothing in the game uses it.
//
//   npm install playwright-core (once, anywhere on the module path)
//   node tools/debug/blackprobe.mjs [stage] [wave] [channel]      e.g.  node tools/debug/blackprobe.mjs 0 1 chrome
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright-core'); } catch { pw = req('playwright'); }
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const [si = '0', wave = '1', channel = 'chrome'] = process.argv.slice(2);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.css': 'text/css' };
// channel 'none' runs the bundled Chromium in software, only to check this script itself works.
const browser = await pw.chromium.launch(channel === 'none' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : { channel, headless: false, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
await page.route('http://resonant.local/**', async r => {
  const p = decodeURIComponent(new URL(r.request().url()).pathname); const f = join(root, p === '/' ? 'index.html' : p);
  try { await r.fulfill({ body: await readFile(f), contentType: TYPES[extname(f)] || 'application/octet-stream' }); } catch { await r.fulfill({ status: 404 }); }
});
if (process.env.THREE_DIR) await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/**', async r => {
  const p = new URL(r.request().url()).pathname.replace('/npm/three@0.169.0/', '');
  await r.fulfill({ body: await readFile(join(process.env.THREE_DIR, p)), contentType: 'text/javascript' });
});
await page.goto(`http://resonant.local/#record=${si},${wave},60,3`);
await page.waitForFunction(() => window.__step && window.__art, null, { timeout: 60000 });
await page.evaluate(() => window.__art);
await page.evaluate(() => window.__go());
await page.evaluate(() => { for (let i = 0; i < 240; i++) window.__step(1 / 30, true); });
const gpu = await page.evaluate(() => { const gl = window.__app.renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?'; });

// One frame is drawn and read back in the same task (the canvas is cleared after it is shown), then the share of
// near-black pixels in the middle half of the screen is counted.
const black = () => page.evaluate(async () => {
  window.__step(1 / 120); const url = window.__app.renderer.domElement.toDataURL();
  const img = new Image(); img.src = url; await img.decode();
  const c = new OffscreenCanvas(img.width, img.height), x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const d = x.getImageData(img.width / 4, img.height / 4, img.width / 2, img.height / 2).data; let b = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 12) b++;
  return Math.round(100 * b / (d.length / 4));
});
const base = await black();
console.log(`GPU: ${gpu}\nblack in the middle with everything on: ${base}%`);
const parts = await page.evaluate(() => {
  const w = window.__app.world, list = [];
  w.realm.group.children.forEach((o, i) => list.push(`realm part ${i}: ${o.type} ${o.material?.type || ''} ${o.material?.blending === 2 ? '(additive)' : ''}`.trim()));
  return list;
});
const toggle = (k, on) => page.evaluate(([k, on]) => {
  const w = window.__app.world;
  if (k === 'bloom') w.bloom.enabled = on; else if (k === 'dim') w.envDim.enabled = on;
  else if (k === 'life') { if (w.life) w.life.group.visible = on; } else if (k === 'action') w.scene.visible = on;
  else w.realm.group.children[k].visible = on;
}, [k, on]);
for (const k of ['bloom', 'dim', 'life', 'action', ...parts.map((_, i) => i)]) {
  await toggle(k, false); const b = await black(); await toggle(k, true);
  console.log(`${String(b).padStart(3)}% black with ${typeof k === 'number' ? parts[k] : k} hidden`);
}
console.log(errors.length ? 'errors: ' + errors.join(' | ') : 'no page errors');
await browser.close();
