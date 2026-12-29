// La mappa delle distanze dalla riva (tools/luoghi.py, tappa distanza): serve all'acqua per la schiuma contro scogli, muri e spiagge (js/world.js, RIVA)
import * as THREE from '../../vendor/three.module.min.js';
export async function riva(D, dir) {
  if (!D.bagna) return null; const r = await fetch(dir + 'riva.webp'); if (!r.ok) throw new Error('manca riva.webp'); const t = new THREE.Texture(await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }));
  t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return { t, ...D.bagna };
}
