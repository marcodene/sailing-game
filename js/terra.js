// L'Alto Garda vero: rilievo TINITALY e ortofoto della Provincia di Trento, gia' illuminati fuori linea col sole del gioco (tools/terra.py).
// Maglia a raggi: le colonne partono dal centro del lago, le righe si infittiscono dove dal lago si vede di piu'.
import * as THREE from '../vendor/three.module.min.js';
const R0 = 1000, PI = Math.PI;
let D = null, attesa = null;
const image = async u => createImageBitmap(await (await fetch(u)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
const b16 = (t, col) => { const s = atob(t), n = s.length >> 1, o = new Uint16Array(n); for (let i = 0; i < n; i++) o[i] = s.charCodeAt(i * 2) | s.charCodeAt(i * 2 + 1) << 8; for (let i = col; i < n; i++) o[i] += o[i - col]; return o; };
export function loadTerra(dir = 'data/') { // scarica una volta sola
  return attesa ??= (async () => { const [j, ...im] = await Promise.all([fetch(dir + 'terra.json').then(r => r.json()), ...[0, 1, 2, 3].map(k => image(dir + 'terra' + k + '.webp'))]); const w = j.nv + 1; D = { ...j, d: Float32Array.from(b16(j.d, w), v => j.da * Math.exp(j.db * v)), z: Float32Array.from(b16(j.z, w), v => v * j.zb - j.za), im }; return D; })().catch(e => { attesa = null; throw e; });
}
// raggio alla posizione q lungo il giro: base e direzione (x est, y nord)
function ray(q) { const [sx, s, n] = D.seg, L = n - s, a = PI * R0, P = 2 * (L + a); q = ((q % P) + P) % P; if (q < L) return [sx, s + q, -1, 0]; q -= L; if (q < a) { const t = q / R0 - PI / 2; return [sx, n, Math.sin(t), Math.cos(t)]; } q -= a; if (q < L) return [sx, n - q, 1, 0]; const t = PI / 2 + (q - L) / R0; return [sx, s, Math.sin(t), Math.cos(t)]; }
function where(x, y) { const [sx, s, n] = D.seg, L = n - s, a = PI * R0; if (y >= s && y <= n) return x < sx ? [y - s, sx - x] : [L + a + n - y, x - sx]; const N = y > n, dx = x - sx, dy = y - (N ? n : s), t = Math.atan2(dx, dy); return [N ? L + (t + PI / 2) * R0 : 2 * L + a + ((t < 0 ? t + 2 * PI : t) - PI / 2) * R0, Math.hypot(dx, dy)]; }
export function height(x, y) { // quota in metri sul lago; negativa in acqua
  if (!D) return -1; const [q, r] = where(x, y), Q = D.q, w = D.nv + 1; let a = 0, b = D.nu; while (b - a > 1) { const m = (a + b) >> 1; Q[m] <= q ? a = m : b = m; } const f = (q - Q[a]) / (Q[a + 1] - Q[a]);
  const col = c => { const o = c * w; if (r <= D.d[o]) return -1.6; let i = 0, j = D.nv; while (j - i > 1) { const m = (i + j) >> 1; D.d[o + m] <= r ? i = m : j = m; } const g = Math.min(1, (r - D.d[o + i]) / (D.d[o + i + 1] - D.d[o + i])); return D.z[o + i] * (1 - g) + D.z[o + i + 1] * g; }; return col(a) * (1 - f) + col(a + 1) * f;
}
export const shoreline = () => (D ? D.riva : []); // linee di riva semplificate, coordinate di gioco
export class Terra {
  // shared: uSun, uNoise, uLow; glsl: { SKY, HAZEF }; dir: cartella dei dati
  constructor(scene, shared, glsl) { this.scene = scene; this.shared = shared; this.glsl = glsl; this.g = new THREE.Group(); this.tris = 0; }
  async build(tick = async () => { }) {
    await loadTerra(); await tick(); const nu = D.nu / D.ns, nv = D.nv, w = nv + 1, idx = new Uint32Array(nu * nv * 6); let k = 0; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * w + j, b = a + w; idx[k++] = a; idx[k++] = a + 1; idx[k++] = b + 1; idx[k++] = a; idx[k++] = b + 1; idx[k++] = b; }
    const index = new THREE.BufferAttribute(idx, 1); this.mats = [];
    for (let s = 0; s < D.ns; s++) {
      const pos = new Float32Array((nu + 1) * w * 3), uv = new Float32Array((nu + 1) * w * 2); let p = 0, u = 0; for (let i = 0; i <= nu; i++) { const c = s * nu + i, [bx, by, dx, dy] = ray(D.q[c]); for (let j = 0; j <= nv; j++) { const o = c * w + j, r = D.d[o]; pos[p++] = bx + dx * r; pos[p++] = D.z[o]; pos[p++] = -(by + dy * r); uv[u++] = i / nu; uv[u++] = j / nv; } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(index); g.computeBoundingSphere();
      const t = new THREE.Texture(D.im[s]); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
      const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...this.shared, tA: { value: t }, uK: { value: D.luce } }, vertexShader: 'varying vec3 vP; varying vec2 vT; void main(){ vP=position; vT=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
        fragmentShader: this.glsl.SKY + this.glsl.HAZEF + '\n' + /* glsl */`varying vec3 vP; varying vec2 vT; uniform sampler2D tA; uniform float uK;
          void main(){ vec3 V=vP-cameraPosition; float dist=length(V); vec3 c=texture2D(tA,vT).rgb*uK; c=haze(c,V/dist,dist*1.55); gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          }` });
      const M = new THREE.Mesh(g, m); this.mats.push(m); this.g.add(M); this.tris += nu * nv * 2; await tick();
    }
    this.scene.add(this.g); return this;
  }
}
