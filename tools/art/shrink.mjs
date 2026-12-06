// Shrinks generated realm art so the live page loads in seconds: TRELLIS.2 props come out at 8-13 MB each with
// 2048 px PNG textures, about 107 MB for all six realms; this brings them to about 7 MB with no visible change.
// The game draws props unlit (MeshBasicMaterial), so only the colour texture is kept. three's GLTFLoader reads
// quantized meshes and WebP textures without any extra decoder.
//   npm install --no-save @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 sharp meshoptimizer
//   node tools/art/shrink.mjs            (make_art.py runs this at the end)
import { readdirSync, existsSync, statSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplify, textureCompress, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

// Shrinks assets/realms by default, or the folder given (make_art.py passes assets/worlds for --spec worlds).
const OUT = process.argv[2] || new URL('../../assets/realms/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
// A prop already this small has been shrunk; shrinking again would only lose detail.
const DONE = 2.5e6;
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
    await doc.transform(prune(), dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.25, error: 0.002 }),
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }), quantize(), prune());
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
