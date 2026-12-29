// L'acqua mossa da chi la tocca (contatto.js): onde che corrono ognuna alla sua velocita', schiuma che resta nel mondo, scia lunga.
// Tre griglie, tutte ferme rispetto al lago: onde (maglia larga), schiuma (maglia fine), mappa larga per la scia lontana. Niente torna alla fisica.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
import { Pass } from './water.js';
const G = 9.81, RW = 1000, HF = THREE.HalfFloatType, MAXO = 224, MAXS = 480, COL = new THREE.Color();

// Le onde in acqua profonda: la velocita' dipende dalla lunghezza, w^2 = g|k|. Il filtro qui sotto vale |k| volte la maglia: somma di tre prodotti di filtri corti, uno per riga e uno per colonna.
// Sbaglia la velocita' di meno del 5% fra una lunghezza di 3 e una di 21 maglie. Coefficienti trovati ai minimi quadrati; le prove li controllano (test/contatto.test.mjs)
export const FILTRO = { a: [[1.729, .0359, .0387, -.049, .0345, .0078, -.0332, .0379, -.0776], [.9879, .6, .1208, -.0346, .0359, .0228, -.0311, .0329, -.0782], [-.1436, .1866, .0386, .1605, .0132, -.0291, .1755, -.199, .2698]], s: [1, -1, -1] };
const K = m => `vec3(${FILTRO.a.map(r => (m ? r[m] / 2 : r[0]).toFixed(6)).join(',')})`, KS = `const vec3 K[9]=vec3[9](${Array.from({ length: 9 }, (_, m) => K(m)).join(',')});`;

// impronte: tanti riquadri orientati in un disegno solo, che si sommano a quello che c'e' gia'. n: quanti numeri a quattro per impronta, oltre a centro e mezzo lato lungo (aC)
class Impronte {
  constructor(max, extra, vert, frag, uniforms) {
    this.max = max; this.n = 0; const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.d = ['aC', ...extra].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); this.u = uniforms;
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `in vec4 aC; ${extra.map(k => 'in vec4 ' + k + ';').join(' ')} uniform vec3 uW; out vec2 vQ; ${vert} void main(){ vQ=position.xy; vec2 a=aC.zw, l=length(a)>1e-6?vec2(a.y,-a.x)/length(a):vec2(1.,0.); vec2 p=aC.xy+a*position.x+l*mezza()*position.y+sposta(); vv(p); gl_Position=vec4((p-uW.xy)/uW.z*2.,0.,1.); }`, fragmentShader: 'precision highp float; in vec2 vQ; layout(location=0) out vec4 o;\n' + frag })); this.m.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.m); this.c = new THREE.Camera();
  }
  metti(...v) { if (this.n >= this.max) return; const i = this.n++ * 4; for (let k = 0; k < this.d.length; k++) { const a = this.d[k].array; for (let j = 0; j < 4; j++) a[i + j] = v[k * 4 + j] || 0; } }
  manda() { this.g.instanceCount = this.n; for (const a of this.d) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
  disegna(r, rt, daCapo) { if (!this.n && !daCapo) return; const o = r.getRenderTarget(), c = r.autoClear, k = daCapo && r.getClearColor(COL), a = r.getClearAlpha(); if (daCapo) r.setClearColor(0, 0); r.autoClear = !!daCapo; r.setRenderTarget(rt); r.render(this.s, this.c); r.setRenderTarget(o); r.autoClear = c; if (daCapo) r.setClearColor(k, a); }
}

export class Scia {
  // schiuma: lato della griglia fine; onde: lato di quella larga (la fine deve esserne un multiplo); larga: lato della mappa della scia lontana; dx: metri coperti
  constructor({ schiuma = 384, onde = 128, larga = 1024, dx = 48, lontano = 300 } = {}) {
    this.n = schiuma; this.no = onde; this.nl = larga; this.size = dx; this.dx = dx / schiuma; this.passo = dx / onde; this.rap = schiuma / onde; this.lontano = lontano; this.c = [0, 0]; this.cl = [0, 0]; this.first = true; this.co = [0, 0]; this.spl = []; this.cadute = []; this.uG = { value: new THREE.Vector2() }; // uG: di quanti metri l'acqua e' andata via con la corrente. Le griglie vanno con lei
   
    const mk = (n, f = THREE.LinearFilter, type = HF) => new THREE.WebGLRenderTarget(n, n, { type, depthBuffer: false, minFilter: f, magFilter: f }), N = THREE.NearestFilter; this.a = mk(schiuma); this.b = mk(schiuma); this.sa = mk(onde, N); this.sb = mk(onde, N); this.sx = mk(onde, N); this.sp = mk(onde, N); this.vista = mk(onde); this.larga = mk(larga, THREE.LinearFilter, THREE.UnsignedByteType);
    const D = this.passo, uW = this.uW = { value: new THREE.Vector3(0, 0, dx) }, uNoise = { value: null }, uT = { value: 0 };
    // ---- onde. In ogni casella: x quota, y velocita' in su. A parte, chi tocca: x spinta (metri d'acqua), y quanto tocca, z quota del fondo (per y)
    this.preme = new Impronte(MAXO, ['aD', 'aE'], 'uniform float uTau; out vec4 vA; float mezza(){ return aD.x; } vec2 sposta(){ return -aD.zw*uTau; } void vv(vec2 p){ vA=vec4(aD.y,aE.xyz); }', 'in vec4 vA; void main(){ float r=dot(vQ,vQ)*4.5, w=vA.y*smoothstep(1.6,.35,r); o=vec4(vA.x*exp(-r),w,w*vA.z,0.); }', { uW, uTau: { value: 0 } });
    this.fx = new Pass(`uniform sampler2D uS,uP; layout(location=0) out vec4 o; ${KS} const int N=${onde}; float z(int x,int y){ ivec2 c=ivec2(clamp(x,0,N-1),y); float h=texelFetch(uS,c,0).x, p=texelFetch(uP,c,0).x; return h+p*smoothstep(-.42,-.14,p>0.?h:-h); } /* dove l'acqua e' gia' scavata chi cade non la scava piu': molti colpi vicini non fanno una buca */ void main(){ ivec2 c=ivec2(gl_FragCoord.xy); vec3 s=z(c.x,c.y)*K[0]; for(int m=1;m<9;m++) s+=(z(c.x+m,c.y)+z(c.x-m,c.y))*K[m]; o=vec4(s,1.); }`, { uS: { value: null }, uP: { value: null } });
    this.fy = new Pass(`uniform sampler2D uS,uX,uP; uniform vec2 uO; uniform float uK,uDt; layout(location=0) out vec4 o; ${KS} const int N=${onde}; vec3 X(int x,int y){ return texelFetch(uX,ivec2(x,clamp(y,0,N-1)),0).rgb; }
      void main(){ ivec2 c=ivec2(gl_FragCoord.xy)+ivec2(uO); if(c.x<0||c.y<0||c.x>=N||c.y>=N){ o=vec4(0.); return; } vec3 s=X(c.x,c.y)*K[0]; for(int m=1;m<9;m++) s+=(X(c.x,c.y+m)+X(c.x,c.y-m))*K[m]; vec4 f=texelFetch(uS,c,0); float v=(f.y-uK*(s.x-s.y-s.z))*exp(-uDt*.05); vec4 q=texelFetch(uP,c,0); if(q.y>.01) v=mix(v,max(v,(q.z/q.y-f.x)/(uDt*2.5)),min(q.y,1.)); float h=f.x+uDt*v; // dove lo scafo tocca, l'acqua non scende mai sotto il suo fondo: niente vuoto fra i due
        vec2 e=smoothstep(vec2(0.),vec2(.10),vU)*smoothstep(vec2(0.),vec2(.10),1.-vU); float d=mix(exp(-uDt*7.),1.,e.x*e.y); h=clamp(h*d,-1.,1.); v=clamp(v*d,-6.,6.); o=vec4(h,v,0.,1.); }`, { uS: { value: null }, uX: { value: null }, uP: { value: null }, uO: { value: new THREE.Vector2() }, uK: { value: 0 }, uDt: { value: 1 / 60 } });
    // quota e pendenze lisce (superficie di spline), portate avanti fino all'istante del disegno: chi disegna l'acqua legge una volta sola
    this.liscia = new Pass(`uniform sampler2D uS; uniform float uTau; layout(location=0) out vec4 o; const int N=${onde}; float H(int x,int y){ vec4 f=texelFetch(uS,clamp(ivec2(gl_FragCoord.xy)+ivec2(x,y),ivec2(0),ivec2(N-1)),0); return f.x+f.y*uTau; }
      void main(){ float a=H(-1,-1),b=H(0,-1),c=H(1,-1),d=H(-1,0),e=H(0,0),f=H(1,0),g=H(-1,1),h=H(0,1),i=H(1,1); o=vec4((16.*e+4.*(b+d+f+h)+a+c+g+i)/36., vec2(c+4.*f+i-a-4.*d-g, g+4.*h+i-a-4.*b-c)/(12.*${D.toFixed(5)}), 1.); }`, { uS: { value: null }, uTau: { value: 0 } });
    // ---- schiuma. x solchi stretti, troppo piccoli per la griglia delle onde: quota in metri; y quanto l'acqua e' spianata e rimescolata, z schiuma, w bolle sotto il pelo
    this.u = { uF: { value: null }, uNoise, uT, uO: { value: new THREE.Vector2() }, uW, uDt: { value: 0 }, uClr: { value: 1 }, uG: this.uG };
    this.pass = new Pass(`uniform sampler2D uF,uNoise; uniform vec2 uO,uG; uniform vec3 uW; uniform float uT,uDt,uClr; layout(location=0) out vec4 o; const float N=${schiuma}.;
      float R(vec2 p){ return texture(uNoise,p*.13+vec2(uT*.011,-uT*.007)).r; }
      void main(){ vec2 px=vec2(1./N), p=uW.xy-uG+(vU-.5)*uW.z, u=vU+uO*px; vec4 f=vec4(0.); if(uClr<.5&&u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.){
          vec4 c=texture(uF,u); if(c.y>.01){ float e=.35, a=R(p+vec2(e,0.)),b=R(p-vec2(e,0.)),q=R(p+vec2(0.,e)),g=R(p-vec2(0.,e)); u-=vec2(q-g,b-a)*4.5*min(c.y,1.)*uDt/uW.z; } // l'acqua rimescolata gira piano su se stessa: allunga la schiuma e la strappa
          f=texture(uF,u); vec4 l=texture(uF,u-vec2(px.x,0.)),r=texture(uF,u+vec2(px.x,0.)),d=texture(uF,u-vec2(0.,px.y)),t=texture(uF,u+vec2(0.,px.y)), m=(l+r+d+t)*.25; float nz=texture(uNoise,p*.35+uT*.02).r, k=uDt*60.;
          f.z=mix(f.z,m.z,min(1.,k*(.012+.030*nz))); f.z*=exp(-uDt*(.10+.26*nz+.55*f.z*f.z)); f.w=mix(f.w,m.w,min(1.,k*.16))*exp(-uDt*.42); f.y=mix(f.y,m.y,min(1.,k*.05))*exp(-uDt*.16); f.x=mix(f.x,m.x,min(1.,k*.09))*exp(-uDt*2.8); if(abs(f.x)<.0004) f.x=0.; }
        o=vec4(clamp(f.x,-.25,.15),clamp(f.y,0.,1.4),clamp(f.z-.012*uDt,0.,1.6),clamp(f.w,0.,1.5)); }`, this.u);
    // aD: mezza larghezza, forma (0 macchia tonda, 1 striscia, 2 getto a strie), seme, quanto e' fondo il solco (m). aE: spianata, schiuma, bolle, quanto e' sgranata
    this.timbra = new Impronte(MAXS, ['aD', 'aE'], 'uniform vec2 uG; out vec4 vD,vE; out vec2 vP; float mezza(){ return aD.x; } vec2 sposta(){ return vec2(0.); } void vv(vec2 p){ vD=aD; vE=aE; vP=p-uG; }', `uniform sampler2D uNoise; uniform float uT; in vec4 vD,vE; in vec2 vP;
      void main(){ float k; if(vD.y<.5){ k=1.-smoothstep(.25,1.,length(vQ)); } else k=smoothstep(1.,.55,abs(vQ.y))*smoothstep(1.,.70,abs(vQ.x)); if(k<=0.) discard; float a=texture(uNoise,vP*.55).r, b=texture(uNoise,vP*1.9+vD.z).r, g=mix(1.,smoothstep(.36,.62,a*.5+b*.55)*1.9,vE.w); if(vD.y>1.5){ float r=vQ.y*vD.x; g*=.18+1.45*smoothstep(.40,.62,texture(uNoise,vec2(r*.52+.17,uT*.21)).r*.55+texture(uNoise,vec2(r*1.35+.4,uT*.52)).r*.50); } // strie: chiare e scure restano allineate con la corsa
        float s=vD.y<.5?dot(vQ,vQ):vQ.y*vQ.y; // solco: fondo in mezzo, due labbra ai lati
        o=vec4(vD.w*k*(2.6*s-1.)*exp(-2.2*s),vE.x*k,vE.y*k*g,vE.z*k); }`, { uW, uNoise, uT, uG: this.uG });
    // ---- scia lunga: un nastro per barca disegnato nella mappa larga. r schiuma, g spianata, b bolle
    this.uL = { value: new THREE.Vector3(0, 0, lontano) }; this.tracce = new Map(); this.sL = new THREE.Scene(); this.cL = new THREE.Camera();
    this.matL = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uW: this.uL, uNoise, uG: this.uG }, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'in vec4 aA; in vec4 aB; uniform vec3 uW; uniform vec2 uG; out vec4 vA,vB; out vec2 vP; void main(){ vA=aA; vB=aB; vP=position.xy-uG; gl_Position=vec4((position.xy-uW.xy)/uW.z*2.,0.,1.); }',
      // aA: distanza dalla mezzeria (m), eta' (s), schiuma del getto, schiuma delle ricadute; aB: dove cadono le lame (m), mezza larghezza, spianata, 1 per le altre barche: il loro nastro comincia subito dietro la poppa, il mio dove la schiuma fine si dirada
      fragmentShader: `precision highp float; uniform sampler2D uNoise; in vec4 vA,vB; in vec2 vP; layout(location=0) out vec4 o; void main(){ float y=vA.x, e=vA.y, n=texture(uNoise,vP*.09).r-.5, g=.42+.26*sqrt(e), dentro=mix(smoothstep(.9,2.2,e),smoothstep(0.,.12,e),vB.w);
        float getto=vA.z*exp(-pow((y+n*.5*min(e,3.))/g,2.))*exp(-e*.17), f=.16+.10*sqrt(e), rica=vA.w*exp(-pow((abs(y)-vB.x-.10*e+n*.6)/f,2.))*exp(-e*.21); float fine=smoothstep(1.,.80,abs(y)/vB.y);
        o=vec4(max(getto,rica)*dentro*fine/1.4, vB.z*smoothstep(1.,.45,abs(y)/vB.y)*exp(-e*.07), vA.z*.8*exp(-pow(y/(g*1.5),2.))*exp(-e*.20), 1.); }` });
  }
  get tex() { return this.a.texture; }
  get passList() { return [this.fx, this.fy, this.liscia, this.pass].map(p => [p.s, p.c]).concat([[this.preme.s, this.preme.c], [this.timbra.s, this.timbra.c]]); }
  // un pezzo di scia lunga lasciato nel passato: lo rifa' il replay quando salta nel tempo
  ricorda(id, c, b) { this.traccia(id).update(c, b, id ? 1 : 0); }
  traccia(id) { let T = this.tracce.get(id); if (!T) { this.tracce.set(id, T = new Traccia(this.matL)); this.sL.add(T.m); } return T; }
  // un colpo sull'acqua che nessun contatto descrive: la prua che si infila e l'onda che le si chiude sopra (fx.js). r raggio, k forza (0..1,6)
  splash(x, y, r, k) { if (this.spl.length < 24) this.spl.push([x, y, r, k]); }
  // schiuma dove ricade l'acqua lanciata: gocce (r piccolo) e lame. [x, y, mezzo lato lungo x, y, mezza larghezza, schiuma]
  caduta(x, y, ax, ay, w, k) { if (this.cadute.length < 200) this.cadute.push([x, y, ax, ay, w, k]); }
  reset() { this.first = true; this.spl.length = this.cadute.length = 0; for (const T of this.tracce.values()) T.azzera(); }
  // contatti: [{ c: Contatto, b: barca, id, forza }] di questo fotogramma, la mia barca per prima. forza: 0 chi e' troppo lontano per muovere onde e schiuma, e lascia solo la scia lunga. n: passi da un sessantesimo; resto: secondi gia' passati oltre l'ultimo passo.
  // fuoco: chi si guarda da vicino quando non e' la barca, per esempio chi e' rimasto indietro nel lago. La finestra gli resta attorno (entro quattordici metri dal centro) e ci arriva scorrendo, senza cancellare niente
  update(r, contatti, t, n, resto = 0, fuoco = null) {
    n = clamp(n, 0, 4); const B = contatti[0]; if (!B) return; const dt = n / 60, b = B.b, D = this.passo, q = .22 * clamp(b.u / 4, 0, 1) * this.size; let X = b.x - Math.sin(b.psi) * q, Y = b.y - Math.cos(b.psi) * q; if (fuoco) { const dx = fuoco.x - X, dy = fuoco.y - Y, k = Math.max(0, 1 - 14 / (Math.hypot(dx, dy) || 1)); X += dx * k; Y += dy * k; } const g = this.uG.value, e = t - (this.tp ?? t); this.tp = t; if (b.w.cx !== undefined && e > 0 && e < 1) { g.x += b.w.cx * e; g.y += b.w.cy * e; } X -= g.x; Y -= g.y; const nx = Math.round(X / D), ny = Math.round(Y / D), W = this.uW.value; this.u.uT.value = t % 1000;
    const nuovo = this.first || Math.hypot(nx - this.co[0], ny - this.co[1]) > this.no / 3; if (nuovo) { this.co = [nx, ny]; this.first = false; this.pulisci(r); } W.set(this.co[0] * D + g.x, this.co[1] * D + g.y, this.size);
    if (n) { // la finestra scorre di caselle intere: nessuna sfocatura
      const ox = nx - this.co[0], oy = ny - this.co[1], P = this.preme, F = this.fy.u; P.n = 0; for (const q of contatti) if (q.forza !== 0) this.spinte(q, dt); for (const [x, y, R, k] of this.spl) this.onda(x, y, 0, 0, R, .012 * k * (1 + k) / dt, 0, 0); P.manda();
      for (let s = 0; s < n; s++) { P.u.uTau.value = (n - 1 - s) / 60; P.disegna(r, this.sp, true); this.fx.u.uP.value = F.uP.value = this.sp.texture; this.fx.u.uS.value = F.uS.value = this.sa.texture; this.fx.run(r, this.sx); F.uX.value = this.sx.texture; F.uO.value.set(s ? 0 : ox, s ? 0 : oy); F.uK.value = G / D / 60; this.fy.run(r, this.sb);[this.sa, this.sb] = [this.sb, this.sa]; if (!s) { this.co = [nx, ny]; W.set(nx * D + g.x, ny * D + g.y, this.size); } }
      // la schiuma fa un passo solo a fotogramma, poi si timbra
      const U = this.u, T = this.timbra; U.uO.value.set(ox * this.rap, oy * this.rap); U.uF.value = this.a.texture; U.uDt.value = dt; U.uClr.value = nuovo ? 1 : 0; this.pass.run(r, this.b);[this.a, this.b] = [this.b, this.a]; T.n = 0; for (const q of contatti) if (q.forza !== 0) { this.schiuma(q, dt, t); this.pezzi(q, dt); }
      for (const [x, y, R, k] of this.spl) { const g = Math.min(1, k); T.metti(x, y, R * 1.6, 0, R * 1.6, 0, x % 1, 0, .5 * g, 1.15 * g, .8 * k, .8); } for (const [x, y, ax, ay, w, k] of this.cadute) T.metti(x, y, ax, ay, w, 0, (x + y) % 1, 0, k * .15, k, k * .30, .35); this.spl.length = this.cadute.length = 0; T.manda(); T.disegna(r, this.a); }
    this.c[0] = this.co[0] * this.rap; this.c[1] = this.co[1] * this.rap; this.liscia.u.uS.value = this.sa.texture; this.liscia.u.uTau.value = resto; this.liscia.run(r, this.vista); if (nuovo || (this.giro = (this.giro || 0) + 1) % 2) this.lunga(r, contatti, t); // la scia lontana e' ferma nel mondo: basta rifarla a fotogrammi alterni
  }
  pulisci(r) { const o = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0, 0); for (const t of [this.sa, this.sb, this.a, this.b, this.larga]) { r.setRenderTarget(t); r.clear(); } r.setRenderTarget(o); r.setClearColor(c, a); }

  // una spinta sull'acqua: vol metri cubi (newton / rho g) su una macchia liscia, mai piu' stretta di quello che la maglia sa portare. ax, ay: mezzo lato lungo; w: mezza larghezza
  onda(x, y, ax, ay, w, vol, vx, vy, tocca = 0, fondo = 0) { const m = this.passo * .85, l = Math.hypot(ax, ay), L = Math.max(l, m), S = Math.max(w, m), k = l > 1e-6 ? L * 3 / l : 0; this.preme.metti(x, y, k ? ax * k : L * 3, ay * k, S * 3, vol / (2 * Math.PI * L * S), vx, vy, tocca, fondo); }
  spinte({ c, forza = 1 }, dt) { for (const q of c.scafo) { if (q.N > 0 || q.serbo > 0) this.onda(q.x, q.y, c.fx * q.lun * .5, c.fy * q.lun * .5, q.lar * .5, (q.N + q.serbo / dt) * forza / (RW * G), c.vx, c.vy, q.k * forza, -c.d[q.i]); q.serbo = 0; }
    for (const z of c.vivi) if (z.N || z.serbo) { this.onda(z.x, z.y, z.ax, z.ay, z.w, clamp((z.N + z.serbo / dt) * forza / (RW * G), -.12, .3), z.vx, z.vy); z.serbo = 0; } }

  // Schiuma dal contatto. Ogni zona lascia sull'acqua che passa una quantita' che non dipende dai fotogrammi: per = quanta ne tocca a questo fotogramma
  schiuma({ c, b, forza = 1 }, dt) {
    if (b.mode !== 'sail') return; const T = this.timbra, S = c.scafo, u = Math.abs(c.u), via = u * dt, pl = (b.plane || 0) * smooth(3.4, 7, u), F = c.F, per = L => via / (2 * L + via) * 1.18 * forza, qui = X => [b.x + c.fx * X, b.y + c.fy * X];
    const poppa = Math.max(S[0].k, S[1].k), lar = F.spigolo[0] / .522; // lar: quanto lo specchio e' piu' largo di quello del 29er
    // lo specchio lascia un getto compatto, largo quanto e' bagnato; piano, solo un filo di merletto
    if (poppa > .02 && u > .8) { const L = .5, [x, y] = qui(F.poppa - .35), k = poppa * per(L), C = lerp(.70 * smooth(1.8, 4.4, u), 1.75, pl); T.metti(x, y, c.fx * (L + via / 2), c.fy * (L + via / 2), lerp(.40, .56, pl) * lar, 2, b.t * .37 % 1, 0, 0, C * k, lerp(.55, 1, pl) * smooth(1, 3, u) * k, lerp(.8, .45, pl)); }
    // dove passa lo scafo l'acqua resta liscia e rimescolata
    if (c.bagnato > .05 && u > .8) { const a = c.coda, z = c.stacco, L = Math.max(.3, (z - a) / 2), [x, y] = qui((a + z) / 2); T.metti(x, y, c.fx * (L + via / 2), c.fy * (L + via / 2), lerp(.70, 1.0, pl) * lar, 1, 0, 0, smooth(.8, 3, u) * per(L), 0, .10 * pl * per(L), 0); }
    for (const q of S) { // lungo il bordo bagnato l'acqua si rompe dove lo scafo la spinge via in fretta
      if (!(q.k > .02)) continue; const f = q.din / q.lun, k = smooth(50, 420, f) * smooth(1.5, 4.5, u); if (k > .02) { const L = q.lun / 2, w = .10 + .10 * k; T.metti(q.bx + q.nx * w * .5, q.by + q.ny * w * .5, c.fx * (L + via / 2), c.fy * (L + via / 2), w, 1, q.i * .13 % 1, 0, 0, .75 * k * per(L), .4 * k * per(L), .7); }
      const B = q.colpo > .5 ? smooth(.9, 3.8, q.botta) * forza : 0; if (B > .02) { const R = .40 + .50 * B, g = B * Math.min(1, dt * 22); T.metti(q.bx + q.nx * R * .5, q.by + q.ny * R * .5, c.fx * R, c.fy * R, R, 0, q.i * .21 % 1, 0, 1.5 * g, 3.2 * g, 3.0 * g, .45); } }
    for (const q of c.pale) if (q.tipo === 'timone' && q.k > .1 && u > 3) { const L = .18, k = smooth(3.5, 8, u) * per(L); T.metti(q.x - c.fx * .25, q.y - c.fy * .25, c.fx * (L + via / 2), c.fy * (L + via / 2), .13, 1, .5, 0, 0, .30 * k, .25 * k, .5); }
  }

  // Corpi, albero, vele e boma: una regola sola. Chi corre vicino al pelo apre un solco e lo sbianca, chi entra di colpo lascia una chiazza, una vela distesa sull'acqua spegne le increspature
  pezzi({ c, forza = 1 }, dt) {
    const T = this.timbra; for (const z of c.vivi) {
      if (!(z.k > 0)) continue; const la = Math.hypot(z.ax, z.ay), ur = z.ur, via = ur * dt, dx = ur > .05 ? z.rx / ur : 0, dy = ur > .05 ? z.ry / ur : 0, alto = Math.exp(-Math.max(0, z.imm - 2 * z.r) / .22) * Math.min(1, z.k * 1.8) * forza, seme = (z.i * .37 + z.x) % 1;
      if (z.tela) { T.metti(z.x, z.y, z.ax, z.ay, z.w, 1, 0, 0, 3 * dt * alto, 0, 0, 0); const f = z.ia <= 0 !== z.ib <= 0 ? z.ia / (z.ia - z.ib) : -1, v = Math.abs(z.cad); // f: dove il pelo dell'acqua taglia la tela. Li' corre un filo di schiuma
        if (ur > .5) { const s = smooth(.5, 2.4, ur) * via / (la * 2 + via) * alto; if (s > .003) T.metti(z.x, z.y, z.ax, z.ay, z.w, 1, seme, 0, 0, .55 * s, .6 * s, .95); } // trascinata sull'acqua, la tela la sbianca
        if (f >= 0 && v > .3) { const P = z.P, g = smooth(.3, 1.8, v) * Math.min(1, dt * 7) * forza; T.metti(P[0] + (P[3] - P[0]) * f, P[1] + (P[4] - P[1]) * f, z.tx * z.w, z.ty * z.w, .11 + .08 * v, 1, seme, 0, 0, 1.5 * g, .8 * g, .6); } }
      else { const al = la > z.w ? Math.abs(z.ax * dx + z.ay * dy) / la : 1, ux = la > z.w ? z.ax / la : dx || 1, uy = la > z.w ? z.ay / la : dy, l = Math.max(la, z.w), e = l * al + z.w * (1 - al), per = via / (2 * e + via) * 1.18, su = Math.min(1, dt * 5) * smooth(1.2, 3.6, Math.abs(z.cad)) + Math.min(1, dt * 14) * smooth(1.5, 26, z.calcio) / (alto + .1), k = smooth(1.1, 4.4, ur) * per; // per: quanto ne tocca a questo fotogramma, perche' il segno lasciato non dipenda da quanti sono
        if (k + su > .004) T.metti(z.x, z.y, ux * (l + via / 2 * al), uy * (l + via / 2 * al), z.w + .03 + via / 2 * (1 - al), 1, seme, Math.min(.14, .02 + .035 * ur) * smooth(.5, 2.5, ur) * per * alto, .35 * k * alto, (.36 * k + .42 * su) * alto, (.45 * k + .5 * su) * alto, .85); }
      if (z.colpo > 0) { const J = .5 * z.colpo * z.cad, B = Math.min(1, Math.sqrt(J) / (z.tela ? 9 : 5)) * forza, C = z.tela ? .22 * B : Math.min(.55, J / 60 + (z.i > 1 && z.i < 6 ? .11 * Math.sqrt(Math.min(J, 4)) : 0)) * forza; /* una mano che entra lascia il suo segno anche con poca forza */ if (B > .04) { const m = /* C: quanta schiuma, in proporzione all'energia: chi entra piano a ogni onda non fa un tappeto */ z.w + (z.tela ? 0 : .10 + .30 * B), l = la + m, ux = la > .02 ? z.ax / la : 1, uy = la > .02 ? z.ay / la : 0; T.metti(z.x, z.y, ux * l, uy * l, m, 0, seme, 0, .2 * B, C, 1.35 * C, .75); } } }
  }

  // la scia lontana: un nastro per barca, dove la poppa e' passata. In aria il nastro si interrompe. altre: chi si muove a motore e non tocca niente (js/pubblico.js), solo la scia
  lunga(r, contatti, t) {
    const b = contatti[0].b, d = this.lontano / this.nl, q = .08 * clamp(b.u / 4, 0, 1) * this.lontano; this.cl = [Math.round((b.x - Math.sin(b.psi) * q) / d), Math.round((b.y - Math.cos(b.psi) * q) / d)]; this.uL.value.set(this.cl[0] * d, this.cl[1] * d, this.lontano); let n = 0;
    for (const q of this.altre?.length ? [...contatti, ...this.altre] : contatti) { const T = this.traccia(q.id); T.update(q.c, q.b, q === contatti[0] ? 0 : 1); T.viva = true; n += T.s.length; } for (const T of this.tracce.values()) { T.m.visible = !!T.viva; if (!T.viva && T.s.length) T.azzera(); T.viva = false; } this.acqua?.disegna(this.uL.value, contatti[0].b, t); // chi non c'e' piu' non lascia scia. acqua: quello che fa la corrente da sola, scie delle boe e fili di schiuma (acquaviva.js)
    const o = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0, 0); r.setRenderTarget(this.larga); r.render(this.sL, this.cL); r.setRenderTarget(o); r.setClearColor(c, a);
  }
}

const NT = 150, PASSO = .85; // 127 metri di scia
class Traccia {
  constructor(mat) {
    const g = this.g = new THREE.BufferGeometry(), A = k => { const a = new THREE.BufferAttribute(new Float32Array(NT * 2 * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; }, idx = []; for (let i = 0; i < NT - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', this.p = A(3)); g.setAttribute('aA', this.a = A(4)); g.setAttribute('aB', this.b = A(4)); g.setIndex(idx); this.m = new THREE.Mesh(g, mat); this.m.frustumCulled = false; this.s = []; g.setDrawRange(0, 0);
  }
  azzera() { this.s.length = 0; this.g.setDrawRange(0, 0); }
  update(c, b, altra = 0) {
    const S = this.s, F = c.F, x = b.x + c.fx * F.poppa, y = b.y + c.fy * F.poppa, l = S[1] || S[0], via = q => Math.hypot(x - q.x - q.cx * (b.t - q.t), y - q.y - q.cy * (b.t - q.t)); if (l && via(l) > 25) S.length = 0; // ogni pezzo di scia va con l'acqua dov'e' nato
    if (S.length < 2 || via(S[1]) > PASSO) { S.unshift({}); if (S.length > NT) S.pop(); }
    const u = Math.abs(c.u), pl = (b.plane || 0) * smooth(3.4, 7, u), vela = b.mode === 'sail', k = vela ? Math.max(c.scafo[0].k, c.scafo[1].k) : 0, v = Math.hypot(c.vx, c.vy) || 1; let r0 = 0, r1 = 0; if (vela) for (const q of c.scafo) if (q.lato < 0) r0 += q.din; else r1 += q.din;
    Object.assign(S[0], { x, y, t: b.t, cx: b.w.cx || 0, cy: b.w.cy || 0, dx: v > .3 ? c.vx / v : c.fx, dy: v > .3 ? c.vy / v : c.fy, g: k * lerp(.50 * smooth(1.8, 4.4, u), 1.25, pl), s: smooth(120, 900, r0) * smooth(4, 7, u), d: smooth(120, 900, r1) * smooth(4, 7, u), y0: .55 * (F.spigolo[0] / .522) + .13 * u, sp: vela ? Math.min(1, c.bagnato * 1.5) * smooth(.8, 3, u) : 0 });
    const P = this.p.array, A = this.a.array, B = this.b.array; for (let i = 0; i < S.length; i++) { const q = S[i], e = b.t - q.t, w = q.y0 + 1.0 + .16 * e, qx = q.x + q.cx * e, qy = q.y + q.cy * e; for (let j = 0; j < 2; j++) { const g = j ? 1 : -1, k3 = (i * 2 + j) * 3, k4 = (i * 2 + j) * 4; P[k3] = qx + q.dy * w * g; P[k3 + 1] = qy - q.dx * w * g; P[k3 + 2] = 0; A[k4] = w * g; A[k4 + 1] = e; A[k4 + 2] = q.g; A[k4 + 3] = j ? q.d : q.s; B[k4] = q.y0; B[k4 + 1] = w; B[k4 + 2] = q.sp; B[k4 + 3] = altra; } }
    this.g.setDrawRange(0, Math.max(0, S.length - 1) * 6); this.p.needsUpdate = this.a.needsUpdate = this.b.needsUpdate = true;
  }
}
