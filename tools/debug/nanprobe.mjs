// Finds black flickers: it plays a stretch of a world on the real GPU and, frame by frame, counts the broken (NaN or
// endless) pixels each scene draws, names the part that drew them, and measures how black the finished picture came out.
// A flicker lasts a frame or two, so blackprobe.mjs, which looks at a single moment, walks past it.
//
//   npm install playwright-core (once, anywhere on the module path)
//   node tools/debug/nanprobe.mjs [stage] [wave] [channel] [frames] [folder of another checkout, to compare]
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright-core'); } catch { pw = req('playwright'); }
const [si = '7', wave = '1', channel = 'chrome', frames = '200', dir] = process.argv.slice(2);
const root = dir || join(dirname(fileURLToPath(import.meta.url)), '..', '..');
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
await page.evaluate(() => { for (let i = 0; i < 120; i++) window.__step(1 / 30, true); });
const out = await page.evaluate(async N => {
  const T = await import('three'), w = window.__app.world, r = window.__app.renderer, gl = r.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  const W = innerWidth >> 1, H = innerHeight >> 1, buf = new Float32Array(W * H * 4), rt = new T.WebGLRenderTarget(W, H, { type: T.FloatType, samples: 4 });
  const broken = s => {
    r.setRenderTarget(rt); r.clear(); r.render(s, w.camera); r.readRenderTargetPixels(rt, 0, 0, W, H, buf); r.setRenderTarget(null);
    let n = 0; for (let i = 0; i < buf.length; i += 4) if (!Number.isFinite(buf[i] + buf[i + 1] + buf[i + 2])) n++; return n;
  };
  const c = new OffscreenCanvas(160, 90), x = c.getContext('2d', { willReadFrequently: true }), parts = {}, black = [];
  let bad = 0, pixels = 0;
  for (let f = 0; f < N; f++) {
    // The picture is copied in the same task it is drawn in, because the canvas is cleared after it is shown.
    window.__step(1 / 60); x.drawImage(r.domElement, 0, 0, 160, 90);
    const d = x.getImageData(0, 0, 160, 90).data; let b = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 24) b++;
    black.push(b / (d.length / 4) * 100);
    for (const [name, s, kids] of [['world', w.env, [...w.realm.group.children, ...(w.life ? w.life.group.children : [])]], ['action', w.scene, w.scene.children]]) {
      const n = broken(s); if (!n) continue; bad++; pixels += n;
      for (const [i, k] of kids.entries()) { if (!k.visible) continue; k.visible = false; if (broken(s) < n) { const id = `${name} part ${i}: ${k.type} ${k.material?.type || ''}`; parts[id] = (parts[id] || 0) + 1; } k.visible = true; }
    }
  }
  return { gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '?', bad, pixels, parts, worst: Math.max(...black).toFixed(1), flashes: black.filter(b => b > 3).length };
}, +frames);
console.log(`GPU: ${out.gpu}\nstage ${si} wave ${wave}: ${out.bad} of ${frames} frames had broken pixels (${out.pixels} in all)`);
console.log(`finished picture: ${out.flashes} frames more than 3% black, worst ${out.worst}%`);
for (const [k, n] of Object.entries(out.parts)) console.log(`  ${k}: ${n} frames`);
console.log(errors.length ? 'errors: ' + errors.join(' | ') : 'no page errors');
await browser.close();
