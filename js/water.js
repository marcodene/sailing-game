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

export class Field { // superficie locale: altezza, velocita', schiuma, bolle sotto il pelo
  constructor(n = 384, size = 48) {
    this.n = n; this.size = size; this.dx = size / n; const mk = () => new THREE.WebGLRenderTarget(n, n, { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.a = mk(); this.b = mk(); this.c = [0, 0]; this.first = true; this.prev = []; this.spl = []; const V4 = k => Array.from({ length: k }, () => new THREE.Vector4());
    this.u = { uF: { value: null }, uO: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector2() }, uS: { value: size }, uN: { value: n }, uB: { value: V4(2) }, uQ: { value: V4(2) }, uE: { value: V4(2) }, uX: { value: V4(12) }, uXn: { value: 0 }, uT: { value: 0 }, uClr: { value: 1 }, uNoise: { value: null } };
    this.pass = new Pass(`uniform sampler2D uF,uNoise; uniform vec2 uO,uC; uniform float uS,uN,uT,uClr; uniform vec4 uB[2],uQ[2],uE[2],uX[12]; uniform int uXn; layout(location=0) out vec4 o;
      vec2 loc(vec2 p, vec4 b){ vec2 d=p-b.xy; float s=sin(b.z),c=cos(b.z); return vec2(d.x*s+d.y*c, d.x*c-d.y*s); } // avanti, a dritta
      float wid(float x){ float t=clamp((x+.2)/2.45,0.,1.); return .50*(1.-pow(t,2.3)); }
      float hull(vec2 l, float dr){ float w=wid(l.x)+.03; float e=smoothstep(-2.25,-1.95,l.x)*smoothstep(2.30,2.05,l.x); return dr*e*smoothstep(w+.14,w-.14,abs(l.y)); }
      void main(){ vec2 px=1./vec2(uN); vec2 u=vU+uO*px; vec2 p=uC+(vU-.5)*uS; vec4 f=vec4(0.); if(uClr<.5 && u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){ f=texture(uF,u); vec4 l=texture(uF,u-vec2(px.x,0.)),r=texture(uF,u+vec2(px.x,0.)),d=texture(uF,u-vec2(0.,px.y)),t=texture(uF,u+vec2(0.,px.y));
          float av=(l.x+r.x+d.x+t.x)*.25; f.y+=(av-f.x)*.42; f.y*=.988; f.x+=f.y; f.x*=.9965; float nz=texture(uNoise,p*.35+uT*.02).r; f.z=mix(f.z,(l.z+r.z+d.z+t.z)*.25,.10+.10*nz); f.z*=.9950-.006*nz-.010*f.z; f.w=mix(f.w,(l.w+r.w+d.w+t.w)*.25,.30)*.9925; }
        float n1=texture(uNoise,p*.55+vec2(uT*.7,-uT*.4)).r, n2=texture(uNoise,p*1.9-vec2(uT*1.3,uT*.9)).r;
        for(int i=0;i<2;i++){ if(uE[i].x<=0.) continue; vec2 a=loc(p,uB[i]), b=loc(p,uQ[i]); float dr=uE[i].y; f.x+=(hull(b,dr)-hull(a,dr))*uE[i].x; float v=uE[i].z; // v: velocita' m/s
          float w=wid(a.x), e=abs(a.y)-w; float k=smoothstep(1.1,6.5,v);
          float bow=smoothstep(1.95,1.2,a.x)*smoothstep(-2.4,-.6,a.x)*smoothstep(-.10,.0,e)*smoothstep(.16+.26*k,.02,e); f.z+=bow*(.02+.30*k)*smoothstep(.42,.62,n1*.6+n2*.5)*.5;
          { // onda di prua che si apre, cavo a mezza barca, specchio di poppa asciutto e gobba dietro: altezze proporzionali a v2/2g
            float pl=uE[i].w, H=min(v*v*.051,.60)*mix(1.,.60,pl)*smoothstep(.5,1.6,v), ls=a.y*uB[i].w>0.?1.28:.82, bx=mix(1.70,.45,pl), ep=max(e,0.), s=bx-a.x, sr=max(-2.12-a.x,0.);
            float cr=exp(-pow((a.x-bx)/.48,2.))*exp(-pow(ep/.24,2.)), ar=s>0.?exp(-pow((e-s*.27-.03)/(.13+.03*s),2.))*exp(-s/mix(1.7,2.6,pl))*smoothstep(0.,.35,s):0., cv=exp(-pow((a.x+.35)/1.05,2.))*exp(-pow(ep/.30,2.));
            float hp=exp(-pow((sr-(.70+.19*v))/.55,2.))*exp(-pow(a.y/.42,2.)), hl=exp(-pow((sr-.12)/.30,2.))*exp(-pow(a.y/.60,2.))*step(a.x,-2.02); float tg=H*((cr*.21+ar*.17)*ls-cv*.13+hp*.20-hl*.17); tg+=(n2-.5)*.05*H*(cr+ar+hp);
            float mk=exp(-pow(ep/.62,2.))*smoothstep(-4.4,-3.3,a.x)*smoothstep(2.85,2.2,a.x)*smoothstep(.4,1.4,v); f.x=mix(f.x,tg,mk*.26); f.y*=1.-mk*.26;
            float vk=smoothstep(1.6,3.4,v), nn=n1*.55+n2*.55; f.z+=(cr*.55+ar*.42)*ls*vk*smoothstep(.40,.66,nn)*.16; // la cresta che si rompe
            float filo=smoothstep(.085,.0,abs(e-.015))*smoothstep(-2.25,-2.0,a.x)*smoothstep(2.25,1.9,a.x); f.z=max(f.z,filo*(.16+.62*smoothstep(.7,2.8,v))*smoothstep(.30,.62,nn)); f.w+=(filo*.10+cr*.12+hp*.20)*vk; }
          float st=smoothstep(-1.85,-2.1,a.x)*smoothstep(-3.0,-2.3,a.x)*smoothstep(.62,.30,abs(a.y)); float jet=.55+.75*smoothstep(.40,.62,texture(uNoise,vec2(a.y*.42+uT*.35,uT*.9)).r); f.z+=st*(.02+.40*k)*smoothstep(.34,.70,n1*.5+n2*.55)*jet; f.y+=st*(n2-.5)*.026*k; f.w+=(st*.42+bow*.16)*k; }
        { // qualcosa che cade in acqua. L'acqua spostata non sparisce: quella che scende al centro si alza attorno, e molti colpi vicini non scavano ognuno piu' giu' dell'altro. Prima si sommavano: sotto una scuffia si apriva una buca di sessanta centimetri larga dieci metri
          float im=0., sc=0.; for(int i=0;i<12;i++){ if(i>=uXn) break; vec2 d=p-uX[i].xy; float q=dot(d,d)/(uX[i].z*uX[i].z), g=exp(-q), k=uX[i].w; im+=g*(1.-q)*k; sc+=g*min(k,1.); f.w+=g*k*.8; }
          float I=clamp(im,-.8,1.2)*.016*(.6+.8*n2); float z=f.x+f.y*5.; f.y-=I>0.?I*smoothstep(-.17,-.03,z):I*smoothstep(.14,.03,z); f.z+=min(sc,1.2)*(.35+smoothstep(.35,.6,n1*.5+n2*.55))*1.05*(1.-.55*clamp(f.z,0.,1.)); }
        float ed=smoothstep(0.,.05,vU.x)*smoothstep(0.,.05,vU.y)*smoothstep(1.,.95,vU.x)*smoothstep(1.,.95,vU.y); f.xy*=mix(.90,1.,ed); f.x=clamp(f.x,-.34,.42); f.y=clamp(f.y,-.12,.12); f.z=clamp(f.z,0.,1.6); f.w=clamp(f.w,0.,1.5); o=f; }`, this.u);
  }
  splash(x, y, r, k) { if (this.spl.length < 12) this.spl.push([x, y, r, k]); }
  reset() { this.first = true; this.prev = []; this.spl.length = 0; }
  update(r, boats, t, steps) { // boats: [{x,y,psi,u,draft}]
    const b0 = boats[0], cx = b0.x - Math.sin(b0.psi) * this.size * .22 * clamp(b0.u / 4, 0, 1), cy = b0.y - Math.cos(b0.psi) * this.size * .22 * clamp(b0.u / 4, 0, 1), d = this.dx, U = this.u; steps = clamp(steps, 0, 3); if (!steps) return;
    let nx = Math.round(cx / d), ny = Math.round(cy / d); if (this.first || Math.abs(nx - this.c[0]) > this.n / 3 || Math.abs(ny - this.c[1]) > this.n / 3) { this.c = [nx, ny]; U.uClr.value = 1; this.first = false; this.prev = boats.map(b => ({ ...b })); } else U.uClr.value = 0; // lo scorrimento e' a celle intere: nessuna sfocatura
    nx = this.c[0] + clamp(nx - this.c[0], -4, 4); ny = this.c[1] + clamp(ny - this.c[1], -4, 4); U.uT.value = t % 1000;
    for (let s = 0; s < steps; s++) { const q0 = s / steps, q1 = (s + 1) / steps; U.uO.value.set(s ? 0 : nx - this.c[0], s ? 0 : ny - this.c[1]); this.c = [nx, ny]; U.uC.value.set(nx * d, ny * d); for (let i = 0; i < 2; i++) { const b = boats[i], p = this.prev[i]; if (!b || !p) { U.uE.value[i].set(0, 0, 0, 0); continue; } const da = Math.atan2(Math.sin(b.psi - p.psi), Math.cos(b.psi - p.psi)), at = q => [lerp(p.x, b.x, q), lerp(p.y, b.y, q), p.psi + da * q]; U.uQ.value[i].set(...at(q0), 0); U.uB.value[i].set(...at(q1), b.lato || 0); U.uE.value[i].set(b.on ? .58 : 0, b.draft, b.u, b.pl || 0); } this.spl.forEach((q, i) => U.uX.value[i].set(...q)); U.uXn.value = s ? 0 : this.spl.length; U.uF.value = this.a.texture; this.pass.run(r, this.b);[this.a, this.b] = [this.b, this.a]; U.uClr.value = 0; }
    this.spl.length = 0; this.prev = boats.map(b => b && { ...b });
  }
  get tex() { return this.a.texture; }
}

export class Foam { // creste che si rompono: la schiuma nasce dove la superficie si stringe e poi svanisce piano
  constructor(cas, res = 256) { const mk = () => { const t = new THREE.WebGLRenderTarget(res, res, { type: HF, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping; return t; }; this.a = mk(); this.b = mk(); this.u = { uJ: { value: cas.rt.textures[1] }, uF: { value: null }, uTh: { value: 1 }, uD: { value: 0 }, uPx: { value: 1 / res } }; this.p = new Pass('uniform sampler2D uJ,uF; uniform float uTh,uD,uPx; layout(location=0) out vec4 o; void main(){ float j=texture(uJ,vU).z; float n=smoothstep(uTh,uTh*1.45,j); float f=texture(uF,vU+vec2(0.,-uPx*uD*9.)).r; float a=(texture(uF,vU+vec2(uPx,0.)).r+texture(uF,vU-vec2(uPx,0.)).r)*.5; f=mix(f,a,.06); o=vec4(max(f*exp(-uD*.62),n),n,0.,1.); }', this.u); }
  update(r, dt, th) { this.u.uTh.value = th; this.u.uD.value = dt; this.u.uF.value = this.a.texture; this.p.run(r, this.b);[this.a, this.b] = [this.b, this.a]; }
  get tex() { return this.a.texture; }
}
