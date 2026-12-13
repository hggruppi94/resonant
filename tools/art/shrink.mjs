// Shrinks generated realm art so the live page loads in seconds: TRELLIS.2 props come out at 8-13 MB each with
// 2048 px PNG textures, about 107 MB for all six realms; this brings them to about 7 MB with no visible change.
// The game shades props itself (propMat in src/art.js) from the colour texture, so only that texture is kept. three's GLTFLoader reads
// quantized meshes and WebP textures without any extra decoder.
//   npm install --no-save @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 sharp meshoptimizer
//   node tools/art/shrink.mjs            (make_art.py runs this at the end)
//   node tools/art/shrink.mjs <folder> --fine   keeps half the triangles and 2048 px textures, for props that
//                                        looked too soft after the normal shrink (about twice the size).
import { readdirSync, existsSync, statSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplify, textureCompress, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

// Shrinks assets/realms by default, or the folder given (make_art.py passes assets/worlds for --spec worlds).
const FINE = process.argv.includes('--fine'), ARGS = process.argv.slice(2).filter(a => a !== '--fine');
const OUT = ARGS[0] || new URL('../../assets/realms/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
// A prop already this small has been shrunk (TRELLIS.2 makes 8-13 MB, a --fine shrink up to about 3 MB);
// shrinking again would only lose detail.
const DONE = 4e6;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;
for (const realm of readdirSync(OUT)) {
  const dir = join(OUT, realm), man = join(dir, 'manifest.json');
  if (!existsSync(man)) continue;
  for (const f of readdirSync(dir).filter(f => f.endsWith('.glb'))) {
    const p = join(dir, f), before = statSync(p).size;
    if (before < DONE) continue;
    const doc = await io.read(p);
    for (const m of doc.getRoot().listMaterials()) { m.setMetallicRoughnessTexture(null); m.setNormalTexture(null); m.setOcclusionTexture(null); m.setEmissiveTexture(null); }
    await doc.transform(prune(), dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: FINE ? 0.5 : 0.25, error: FINE ? 0.001 : 0.002 }),
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: FINE ? [2048, 2048] : [1024, 1024], quality: FINE ? 88 : 82 }), quantize(), prune());
    await io.write(p, doc);
    console.log(`${realm}/${f}: ${(before / 1e6).toFixed(1)} MB to ${(statSync(p).size / 1e6).toFixed(1)} MB`);
  }
  // The backdrop becomes WebP, and the manifest points at it.
  const png = join(dir, 'backdrop.png');
  if (existsSync(png)) {
    await sharp(png).webp({ quality: 80 }).toFile(join(dir, 'backdrop.webp')); unlinkSync(png);
    const m = JSON.parse(readFileSync(man, 'utf8')); m.backdrop = 'backdrop.webp'; writeFileSync(man, JSON.stringify(m, null, 2));
    console.log(`${realm}/backdrop.png to backdrop.webp`);
  }
}
