// Acqua: due superfici d'onda sintetizzate a ogni fotogramma, e la schiuma delle creste che resta e si sfalda.
// Quella mossa da scafo, corpi e vele sta in scia.js.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp } from './wind.js';
const NW = 44, HF = THREE.HalfFloatType;
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
class Pass { constructor(frag, uniforms, defs) { this.u = uniforms; this.s = new THREE.Scene(); this.c = new THREE.Camera(); this.m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, defines: defs || {}, depthTest: false, depthWrite: false, vertexShader: 'out vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'precision highp float; in vec2 vU;\n' + frag })); this.m.frustumCulled = false; this.s.add(this.m); }
  run(r, rt) { const o = r.getRenderTarget(); r.setRenderTarget(rt); r.render(this.s, this.c); r.setRenderTarget(o); } }
export { Pass };

export function foamTexture(n = 512) { // rete di bolle: distanza fra celle, due scale, ripetibile
  const d = new Uint8Array(n * n * 4), R = rng(515), lay = [[14, .62], [37, .38]].map(([g, w]) => ({ g, w, p: Float32Array.from({ length: g * g * 2 }, R) })); const F = new Float32Array(n * n);
  for (const L of lay) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * L.g, v = y / n * L.g, i = u | 0, j = v | 0; let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let e = -1; e < 2; e++) { const c = (((j + q) % L.g + L.g) % L.g) * L.g + (((i + e) % L.g + L.g) % L.g), dx = i + e + L.p[c * 2] - u, dy = j + q + L.p[c * 2 + 1] - v, z = dx * dx + dy * dy; if (z < a) { b = a; a = z; } else if (z < b) b = z; } F[y * n + x] += L.w * (1 - clamp((Math.sqrt(b) - Math.sqrt(a)) * 2.1, 0, 1)); }
  for (let i = 0; i < n * n; i++) { const v = clamp(F[i] * 1.15 * 255 + (R() - .5) * 26, 0, 255); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } const T = new THREE.DataTexture(d, n, n); T.wrapS = T.wrapT = THREE.RepeatWrapping; T.magFilter = THREE.LinearFilter; T.minFilter = THREE.LinearMipmapLinearFilter; T.generateMipmaps = true; T.anisotropy = 4; T.needsUpdate = true; return T;
}

export class Cascade { // onde di un riquadro ripetibile di lato L
  constructor(L, kmin, kmax, seed, res) { this.L = L; this.k = Array.from({ length: NW }, () => new THREE.Vector4()); this.b = []; const r = rng(seed); while (this.b.length < NW) { const m = lerp(kmin, kmax, Math.pow(r(), 1.35)), a = (r() + r() + r() - 1.5) * 1.25, nx = Math.round(Math.sin(a) * m), ny = Math.round(Math.cos(a) * m); if (!nx && !ny || ny < 0) continue; this.b.push([nx, ny, r() * 6.283]); }
    this.rt = new THREE.WebGLRenderTarget(res, res, { count: 2, type: HF, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.rt.textures.forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; });
    this.pass = new Pass(`uniform vec4 uK[${NW}]; uniform float uT,uL; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; void main(){ vec2 d=vec2(0.),s=vec2(0.); float h=0.,j=0.; for(int i=0;i<${NW};i++){ vec4 k=uK[i]; float m=length(k.xy)*6.2831853/uL; float f=6.2831853*dot(k.xy,vU)-sqrt(9.81*m*(1.+m*m*7.4e-5))*uT+k.z, S=sin(f),C=cos(f); vec2 n=normalize(k.xy); h+=k.w*S; d+=n*k.w*C; s+=n*(k.w*m*C); j+=k.w*m*S; } o0=vec4(d,h,1.); o1=vec4(s,j,1.); }`, { uK: { value: this.k }, uT: { value: 0 }, uL: { value: L } }); }
  wind(rms) { let v = 0; const s = this.b.map(([x, y]) => { const m = Math.hypot(x, y), q = Math.pow(m, -.45) * (.35 + .65 * (y / m) ** 2); v += q * q / 2; return q; }), g = rms / Math.sqrt(v); this.rms = rms; this.b.forEach(([x, y, p], i) => { const k = Math.hypot(x, y) * 2 * Math.PI / this.L; this.k[i].set(x, y, p, s[i] * g / k); }); this.c = this.b.map(([x, y, p], i) => { const m = Math.hypot(x, y), k = m * 2 * Math.PI / this.L; return [2 * Math.PI * x / this.L, 2 * Math.PI * y / this.L, Math.sqrt(9.81 * k * (1 + k * k * 7.4e-5)), p, this.k[i].w, x / m, y / m]; }); }
  // la stessa superficie calcolata a mano in un punto (coordinate del riquadro): serve allo scafo per stare sull'acqua che si vede
  punto(x, y, t, o) { let h = 0, dx = 0, dy = 0; t %= 3600; for (const c of this.c) { const f = c[0] * x + c[1] * y - c[2] * t + c[3], S = Math.sin(f), C = Math.cos(f); h += c[4] * S; dx += c[5] * c[4] * C; dy += c[6] * c[4] * C; } o[0] = dx; o[1] = dy; o[2] = h; return o; }
  update(r, t) { this.pass.u.uT.value = t % 3600; this.pass.run(r, this.rt); }
}

export class Foam { // creste che si rompono: la schiuma nasce dove la superficie si stringe e poi svanisce piano
  constructor(cas, res = 256) { const mk = () => { const t = new THREE.WebGLRenderTarget(res, res, { type: HF, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping; return t; }; this.a = mk(); this.b = mk(); this.u = { uJ: { value: cas.rt.textures[1] }, uF: { value: null }, uTh: { value: 1 }, uD: { value: 0 }, uPx: { value: 1 / res } }; this.p = new Pass('uniform sampler2D uJ,uF; uniform float uTh,uD,uPx; layout(location=0) out vec4 o; void main(){ float j=texture(uJ,vU).z; float n=smoothstep(uTh,uTh*1.45,j); float f=texture(uF,vU+vec2(0.,-uPx*uD*9.)).r; float a=(texture(uF,vU+vec2(uPx,0.)).r+texture(uF,vU-vec2(uPx,0.)).r)*.5; f=mix(f,a,.06); o=vec4(max(f*exp(-uD*.62),n),n,0.,1.); }', this.u); }
  update(r, dt, th) { this.u.uTh.value = th; this.u.uD.value = dt; this.u.uF.value = this.a.texture; this.p.run(r, this.b);[this.a, this.b] = [this.b, this.a]; }
  get tex() { return this.a.texture; }
}
