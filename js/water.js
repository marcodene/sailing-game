// Acqua: due superfici d'onda sintetizzate a ogni fotogramma, schiuma che resta e si sfalda,
// e un campo d'onda intorno alla barca dove scafo, corpi e vele spostano davvero la superficie.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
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

// La superficie attorno alla barca, su una griglia che la segue: 48 metri di lago. In ogni cella: quota (m), velocita' con cui sale (m/s), schiuma, bolle sotto il pelo.
// Le onde sono quelle vere dell'acqua profonda: le lunghe corrono piu' delle corte (w2 = g k). Il numero d'onda k si ottiene confrontando il campo con le sue versioni sfocate, che sono i livelli piu' piccoli della stessa immagine.
// Lo scafo non disegna onde: preme. Dove passa schiaccia l'acqua quanto e' affondato li' (js/scafo.js), e il resto viene da solo: baffo, solco dietro lo specchio, onda di poppa, ventaglio della scia.
export const LAM = [[1, 1.5689], [3, .148], [4, .0805], [6, .0471]], RIGHE = 32, PUNTI = 160; // livello della sfocatura e peso: k giusto entro il 5% per onde da mezzo metro a venti metri
export class Field {
  constructor(n = 384, size = 48) {
    this.n = n; this.size = size; this.dx = size / n; const mk = () => new THREE.WebGLRenderTarget(n, n, { type: HF, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapNearestFilter, generateMipmaps: true }); this.a = mk(); this.b = mk(); this.c = [0, 0]; this.first = true; this.prev = []; const V4 = k => Array.from({ length: k }, () => new THREE.Vector4());
    this.righe = new Uint16Array(RIGHE * 8 * 4); const R = this.tR = new THREE.DataTexture(this.righe, RIGHE, 8, THREE.RGBAFormat, HF); R.magFilter = R.minFilter = THREE.LinearFilter; R.needsUpdate = true; // il contatto di due scafi, adesso (righe 0-3) e al passo prima (4-7)
    this.u = { uF: { value: null }, uR: { value: R }, uO: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector2() }, uX: { value: [new THREE.Vector2(-2.2, 4.5), new THREE.Vector2(-2.2, 4.5)] }, uS: { value: size }, uN: { value: n }, uB: { value: V4(2) }, uQ: { value: V4(2) }, uE: { value: V4(2) }, uPr: { value: 0 }, uT: { value: 0 }, uClr: { value: 1 }, uNoise: { value: null } };
    this.pass = new Pass(`uniform sampler2D uF,uR,uNoise; uniform vec2 uO,uC,uX[2]; uniform float uS,uN,uT,uClr,uPr; uniform vec4 uB[2],uQ[2],uE[2]; layout(location=0) out vec4 o; const float DT=1./60.,GONFIA=1.25;
      vec2 loc(vec2 p, vec4 b){ vec2 d=p-b.xy; float s=sin(b.z),c=cos(b.z); return vec2(d.x*s+d.y*c, d.x*c-d.y*s); } // avanti, a dritta
      vec4 riga(vec2 X, float x, float r){ return texture(uR,vec2(clamp((x-X.x)/X.y,.015,.985),(r+.5)/8.)); } // X: dov'e' lo specchio e quanto e' lungo quello scafo
      float preme(vec2 X, vec2 l, vec4 g){ float e=max(l.y-g.x,g.y-l.y), m=(g.x+g.y)*.5; return smoothstep(.08,-.08,e)*smoothstep(-.07,.07,l.x-X.x)*smoothstep(.10,-.10,l.x-X.x-X.y)*mix(g.w,g.z,smoothstep(-.12,.12,l.y-m)); } // metri d'acqua che lo scafo schiaccia in quel punto
      vec4 sfoca(vec2 u, float j){ float w=exp2(j)*.25/uN; return (textureLod(uF,u+vec2(w,w),j)+textureLod(uF,u+vec2(-w,w),j)+textureLod(uF,u+vec2(w,-w),j)+textureLod(uF,u+vec2(-w,-w),j))*.25; }
      void main(){ vec2 px=1./vec2(uN); vec2 u=vU+uO*px; vec2 p=uC+(vU-.5)*uS; vec4 f=vec4(0.); float n1=texture(uNoise,p*.55+vec2(uT*.7,-uT*.4)).r, n2=texture(uNoise,p*1.9-vec2(uT*1.3,uT*.9)).r;
        if(uClr<.5 && u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){ f=textureLod(uF,u,0.); vec4 s1=sfoca(u,1.); float k=(${LAM.map(([l, a]) => `(f.x-${l === 1 ? 's1.x' : `sfoca(u,${l}.).x`})*${a.toFixed(4)}`).join('+')})*uN/uS;
          f.y-=9.81*DT*k; f.y=mix(f.y,s1.y,.045); f.y*=.9985; f.x+=DT*f.y; // le increspature piu' corte di mezzo metro si spengono subito, le altre corrono
          float nz=texture(uNoise,p*.35+uT*.02).r; f.z=mix(f.z,s1.z,.07+.06*nz)*(.9945+.0024*nz); f.w=mix(f.w,s1.w,.16)*.9930; } // sul lago la schiuma dura meno che in mare: si dimezza in meno di due secondi (Monahan e Zietlow 1969)
        for(int i=0;i<2;i++){ if(uE[i].x<=0.) continue; vec2 a=loc(p,uB[i]); if(abs(a.x)>9.||abs(a.y)>4.) continue; float r=float(i)*2.; vec2 X=uX[i]; vec4 g=riga(X,a.x,r), q=riga(X,a.x,r+1.); vec2 b=loc(p,uQ[i]); f.x+=preme(X,a,g)-preme(X,b,riga(X,b.x,r+uPr));
          float v=uE[i].y, su=a.x-X.x, e=max(a.y-g.x,g.y-a.y), lungo=smoothstep(-.05,.10,su)*smoothstep(.05,-.10,su-X.y), I=a.y>(g.x+g.y)*.5?q.x:q.y; // I: quanta acqua lancia quel fianco (m2/s)
          float C=a.y>(g.x+g.y)*.5?q.z:q.w; f.x+=DT*GONFIA*max(C,C*.25)*smoothstep(-.05,.05,e)*exp(-max(e,0.)/.17)/.17*lungo; // l'acqua che lo scafo sposta deve pur andare da qualche parte: si alza contro il fianco dove lo scafo si allarga, scende dove si stringe
          float rad=smoothstep(.20,.02,e)*smoothstep(-.22,-.02,e)*lungo, bi=smoothstep(.006,.09,I); f.z=max(f.z,rad*bi*(.45+.75*smoothstep(.30,.62,n1*.5+n2*.55))); f.w=max(f.w,rad*bi*.8);
          // dietro lo specchio: liscia e cava appena si stacca, poi le due pareti si chiudono e ribolle
          float dl=-su, L=uE[i].z, z=smoothstep(L*.35,L,dl)*smoothstep(L+1.1,L+.35,dl), la=smoothstep(.16,-.10,e), ae=uE[i].w, fila=texture(uNoise,vec2(a.y*.42+uT*.35,uT*.9)).r, fil2=texture(uNoise,vec2(a.y*1.9-uT*.5,uT*2.3)).r; f.z=max(f.z,z*la*ae*(.15+1.25*smoothstep(.34,.66,fila*.55+fil2*.30+n2*.28))); f.w=max(f.w,z*la*ae); f.y+=z*la*ae*(n2-.5)*.55; }
        float ed=smoothstep(0.,.05,vU.x)*smoothstep(0.,.05,vU.y)*smoothstep(1.,.95,vU.x)*smoothstep(1.,.95,vU.y); f.xy*=mix(.90,1.,ed); f.x=clamp(f.x,-.8,.8); f.y=clamp(f.y,-4.,4.); f.z=clamp(f.z,0.,1.6); f.w=clamp(f.w,0.,1.5); o=f; }`, this.u);
    // schizzi che ricadono, boma, corpi: macchie tonde aggiunte sopra. Ogni punto: dove, raggio, forza. L'acqua spostata non sparisce: quella che scende al centro si alza attorno
    const g = this.pg = new THREE.BufferGeometry(); this.spl = 0; this.colpi = []; this.sp = new Float32Array(PUNTI * 4); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUNTI * 3), 3)); const A = new THREE.BufferAttribute(this.sp, 4); A.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aS', A);
    this.punti = new THREE.Points(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uC: this.u.uC, uS: this.u.uS, uN: this.u.uN }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, vertexShader: 'uniform vec2 uC; uniform float uS,uN; in vec4 aS; out float vF; void main(){ vF=aS.w; gl_Position=vec4((aS.xy-uC)/uS*2.,0.,1.); gl_PointSize=max(2.,aS.z*3.4/uS*uN); }',
      fragmentShader: 'precision highp float; in float vF; layout(location=0) out vec4 o; void main(){ vec2 d=gl_PointCoord*2.-1.; float q=dot(d,d)*5.5, g=exp(-q), s=max(0.,g-.02); if(q>5.5) discard; o=vec4(0.,-g*(1.-q)*smoothstep(5.5,3.6,q)*vF*1.1,s*min(abs(vF),1.4)*.62,s*min(abs(vF),1.4)*.5); }' })); this.punti.frustumCulled = false; this.ps = new THREE.Scene(); this.ps.add(this.punti); this.pc = new THREE.Camera();
  }
  // un colpo sull'acqua: raggio in metri, k forza (sopra 1 un tuffo)
  splash(x, y, r, k) {
    if (this.spl >= PUNTI) return; if (r > .3) { let s = 0; for (const q of this.colpi) s += q.k * Math.exp(-((x - q.x) ** 2 + (y - q.y) ** 2) / (r * r + q.r * q.r)); this.colpi.push({ x, y, r, k: Math.abs(k) }); if (this.colpi.length > 40) this.colpi.shift(); k /= 1 + s; } // molti colpi vicini non scavano ognuno piu' giu' dell'altro: l'acqua e' gia' stata spostata
    this.sp.set([x, y, r, k], this.spl++ * 4);
  }
  reset() { this.first = true; this.prev = []; this.spl = 0; this.colpi = []; }
  // il contatto dei due scafi nelle otto righe dell'immagine: bordo del pelo a dritta e a sinistra, quanto preme ogni lato; acqua lanciata dai due fianchi
  scrivi(boats) {
    const T = this.righe, H = THREE.DataUtils.toHalfFloat, q = RIGHE * 4 * 4; T.copyWithin(q, 0, q); T.fill(0, 0, q);
    boats.forEach((b, i) => { const c = b?.c; if (!c || !c.ok || i > 1) return; const n = c.n, k = c.sopra, xp = lerp(c.s.x0, c.s.x1, c.prua); this.u.uX.value[i].set(c.s.x0, c.s.x1 - c.s.x0); for (let j = 0; j < RIGHE; j++) { const s = Math.floor((j + .5) / RIGHE * n), a = (i * 2 * RIGHE + j) * 4, d = a + RIGHE * 4; T[a] = H(c.dD[s]); T[a + 1] = H(c.dS[s]); T[a + 2] = H(c.fD[s] * k); T[a + 3] = H(c.fS[s] * k); T[d] = H(c.I[s]); T[d + 1] = H(c.I[n + s]); const r = 1 + 1.6 * Math.exp(-(xp - c.s.X[s]) / .45); T[d + 2] = H(c.cD[s] * (c.cD[s] > 0 ? r : 1)); T[d + 3] = H(c.cS[s] * (c.cS[s] > 0 ? r : 1)); } }); // r: sul dritto di prua l'acqua si ferma contro lo scafo e sale di piu'
    this.tR.needsUpdate = true;
  }
  update(r, boats, t, steps) { // boats: [{x,y,psi,u,c}]; c: il contatto fra quello scafo e l'acqua
    const b0 = boats[0], cx = b0.x - Math.sin(b0.psi) * this.size * .22 * clamp(b0.u / 4, 0, 1), cy = b0.y - Math.cos(b0.psi) * this.size * .22 * clamp(b0.u / 4, 0, 1), d = this.dx, U = this.u; steps = clamp(steps, 0, 3); if (!steps) return;
    { const e = Math.exp(-steps / 36); for (const q of this.colpi) q.k *= e; this.colpi = this.colpi.filter(q => q.k > .03); }
    let nx = Math.round(cx / d), ny = Math.round(cy / d); if (this.first || Math.abs(nx - this.c[0]) > this.n / 3 || Math.abs(ny - this.c[1]) > this.n / 3) { this.c = [nx, ny]; U.uClr.value = 1; this.first = false; this.prev = boats.map(b => ({ ...b })); this.righe.fill(0); } else U.uClr.value = 0; // lo scorrimento e' a celle intere: nessuna sfocatura
    nx = this.c[0] + clamp(nx - this.c[0], -4, 4); ny = this.c[1] + clamp(ny - this.c[1], -4, 4); U.uT.value = t % 1000; this.scrivi(boats);
    for (let s = 0; s < steps; s++) {
      const q0 = s / steps, q1 = (s + 1) / steps; U.uO.value.set(s ? 0 : nx - this.c[0], s ? 0 : ny - this.c[1]); this.c = [nx, ny]; U.uC.value.set(nx * d, ny * d); U.uPr.value = s ? 0 : 4;
      for (let i = 0; i < 2; i++) { const b = boats[i], p = this.prev[i]; if (!b || !p) { U.uE.value[i].set(0, 0, 0, 0); continue; } const da = Math.atan2(Math.sin(b.psi - p.psi), Math.cos(b.psi - p.psi)), at = q => [lerp(p.x, b.x, q), lerp(p.y, b.y, q), p.psi + da * q, 0], v = Math.max(0, b.u), se = b.c?.poppa.secco ?? 0; U.uQ.value[i].set(...at(q0)); U.uB.value[i].set(...at(q1)); U.uE.value[i].set(b.c ? 1 : 0, v, .10 + .11 * v * se, smooth(1.5, 5.2, v)); }
      U.uF.value = this.a.texture; this.pass.run(r, this.b); [this.a, this.b] = [this.b, this.a]; U.uClr.value = 0;
    }
    if (this.spl) { const o = r.getRenderTarget(), ac = r.autoClear, T = this.a.texture; this.pg.attributes.aS.needsUpdate = true; this.pg.setDrawRange(0, this.spl); T.generateMipmaps = false; r.autoClear = false; r.setRenderTarget(this.a); r.render(this.ps, this.pc); r.setRenderTarget(o); r.autoClear = ac; T.generateMipmaps = true; this.spl = 0; }
    this.prev = boats.map(b => b && { ...b });
  }
  get tex() { return this.a.texture; }
}

export class Foam { // creste che si rompono: la schiuma nasce dove la superficie si stringe e poi svanisce piano
  constructor(cas, res = 256) { const mk = () => { const t = new THREE.WebGLRenderTarget(res, res, { type: HF, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping; return t; }; this.a = mk(); this.b = mk(); this.u = { uJ: { value: cas.rt.textures[1] }, uF: { value: null }, uTh: { value: 1 }, uD: { value: 0 }, uPx: { value: 1 / res } }; this.p = new Pass('uniform sampler2D uJ,uF; uniform float uTh,uD,uPx; layout(location=0) out vec4 o; void main(){ float j=texture(uJ,vU).z; float n=smoothstep(uTh,uTh*1.45,j); float f=texture(uF,vU+vec2(0.,-uPx*uD*9.)).r; float a=(texture(uF,vU+vec2(uPx,0.)).r+texture(uF,vU-vec2(uPx,0.)).r)*.5; f=mix(f,a,.06); o=vec4(max(f*exp(-uD*.62),n),n,0.,1.); }', this.u); }
  update(r, dt, th) { this.u.uTh.value = th; this.u.uD.value = dt; this.u.uF.value = this.a.texture; this.p.run(r, this.b);[this.a, this.b] = [this.b, this.a]; }
  get tex() { return this.a.texture; }
}
