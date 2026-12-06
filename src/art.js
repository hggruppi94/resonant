// Generated realm art (made on Hayden's PC by tools/art/make_art.py): a backdrop picture and a few
// 3D props per realm, listed in assets/realms/<realm>/manifest.json. Anything missing simply isn't
// used, and the realm falls back to its built-in shapes, so the game works with or without the art.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const ART = {};
const gltf = new GLTFLoader(), tex = new THREE.TextureLoader();

async function loadRealm(name) {
  try {
    const r = await fetch(`assets/realms/${name}/manifest.json`);
    if (!r.ok) return;
    const man = await r.json(), art = { props: {} };
    if (man.backdrop) {
      art.backdrop = await tex.loadAsync(`assets/realms/${name}/${man.backdrop}`);
      art.backdrop.colorSpace = THREE.SRGBColorSpace; art.backdrop.wrapS = THREE.MirroredRepeatWrapping;
    }
    for (const [key, file] of Object.entries(man.props || {})) {
      const g = await gltf.loadAsync(`assets/realms/${name}/${file}`);
      art.props[key] = normalise(g.scene);
    }
    ART[name] = art;
  } catch (e) { console.warn(`No art for ${name} yet`, e); }
}

// A prop becomes one geometry plus its texture, centred on its base and scaled to 1 unit tall,
// so a realm can place hundreds of copies cheaply as an InstancedMesh.
function normalise(scene) {
  let mesh = null; scene.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
  if (!mesh) return null;
  scene.updateMatrixWorld(true);
  const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  geo.computeBoundingBox(); const b = geo.boundingBox, size = b.getSize(new THREE.Vector3());
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  geo.scale(1 / size.y, 1 / size.y, 1 / size.y);
  return { geo, map: mesh.material.map || null, aspect: size.x / size.y };
}

// assets/realms/index.json lists the realms that have art (make_art.py writes it), so realms still
// waiting on their art cost no requests and leave no missing-file errors in the console.
export async function loadAllArt(names) {
  let have = [];
  try { const r = await fetch('assets/realms/index.json'); if (r.ok) have = await r.json(); } catch (e) { /* No art yet. */ }
  return Promise.all(names.filter(n => have.includes(n)).map(loadRealm));
}

// Copies of a prop, tinted to the stage colour (the props are painted pale, so a tint recolours them).
export function propMesh(art, key, count, color) {
  const p = art?.props?.[key];
  if (!p) return null;
  // The props are painted pale and the realms are unlit, so a full-strength tint renders them
  // near white and bloom blows big ones out over the whole screen. Dimming the tint keeps their
  // painted detail and lets the targets stay the brightest things in view.
  const mat = new THREE.MeshBasicMaterial({ map: p.map, color: color.clone().multiplyScalar(p.map ? 0.38 : 0.3) });
  return new THREE.InstancedMesh(p.geo, mat, count);
}

// The backdrop wraps all the way round as a tall band far away. It is painted in white light on
// black, and this shader maps its brightness onto the stage palette (dark, main, light), so one
// picture serves every stage.
export function backdrop(art, pal) {
  if (!art?.backdrop) return null;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { map: { value: art.backdrop }, c0: { value: pal[0] }, c1: { value: pal[1] }, c2: { value: pal[3] } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = vec2(uv.x * 2., uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform sampler2D map; uniform vec3 c0, c1, c2; varying vec2 vUv;
      void main(){ float l = dot(texture2D(map, vUv).rgb, vec3(.299, .587, .114));
        vec3 c = l < .5 ? mix(c0, c1, l * 2.) : mix(c1, c2, (l - .5) * 2.);
        float fade = smoothstep(0., .12, vUv.y) * smoothstep(1., .88, vUv.y);
        // Kept to about half strength so the backdrop sits behind the action and never glares.
        gl_FragColor = vec4(mix(c0, c, fade * .5), 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(700, 700, 900, 64, 1, true), mat);
  m.renderOrder = -2; return m;
}
