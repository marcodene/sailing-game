// Lame d'acqua: fogli che partono da dove qualcosa incontra l'acqua, volano bassi verso l'esterno e ricadono lasciando schiuma. I fianchi dello scafo, la corona attorno a chi cade, l'acqua che un corpo trascinato alza davanti a se', quella che scappa da sotto una vela che si corica.
// Ogni riga e' acqua partita nello stesso istante e vola per conto suo: se chi la spinge si stacca il foglio smette di nascere, e quello gia' in volo ricade.
// Qui si muovono solo le righe, trecento punti per foglio; velo e gocce li disegna la scheda grafica leggendo quei punti.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
const K = 13, R = 26, OGNI = 1 / 44, VITA = (R - 1) * OGNI; // punti lungo il bordo, righe, ogni quanto ne nasce una
const S = Array.from({ length: K }, (_, k) => Math.pow(k / (K - 1), 1.35)), O = {}, U = { x: 0, y: 0, q: 0, vx: 0, vy: 0, vz: 0, w: 0 };
const MIEI = 6; // fogli della mia barca: due fianchi, due corpi, i due bordi della vela. Dopo vengono i fianchi delle altre barche, due a testa

// punto e velocita' in un posto qualunque del foglio: s lungo il bordo, r riga (le prime R sono del lato sinistro, le altre del destro), h fra quella riga e la successiva. Vuoto se le due righe non sono nate una dopo l'altra
const LEGGI = `uniform sampler2D tP,tV; const int K=${K},R=${R}; vec4 su(sampler2D t,float x,int r){ int i=min(int(x),K-2); return mix(texelFetch(t,ivec2(i,r),0),texelFetch(t,ivec2(i+1,r),0),x-float(i)); }
  bool foglio(float s,int r,float h,out vec4 p,out vec4 v){ int l=r/R*R, q=l+(r-l+1)%R; float x=s*float(K-1); vec4 a=su(tV,x,r),b=su(tV,x,q); if(a.w<b.w||a.w-b.w>.07||a.w>${VITA.toFixed(3)}) return false; p=mix(su(tP,x,r),su(tP,x,q),h); v=mix(a,b,h); return p.w>.01; }`;
const COLORE = `vec3 bianca(float d,vec3 V){ return mix(vec3(.42,.55,.61),vec3(1.10,1.03,.93),d)+vec3(1.,.86,.62)*pow(max(dot(V,uSun),0.),5.)*1.7; }`, FINE = `
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*t,t); }`;

export class Lame {
  // gocce: spruzzi dei miei fianchi; altre: quante altre barche hanno le lame, e quanti spruzzi ciascuna
  constructor(scene, world, macchie, gocce = 4200, altre = 0, poche = 700) {
    const N = this.N = MIEI + altre * 2, riga = i => ({ i, t: 9, sc: 1, giu: new Uint8Array(K), poi: new Float32Array(K) }); this.altre = altre; this.fogli = Array.from({ length: N }, (_, l) => ({ ora: 0, viva: 0, righe: Array.from({ length: R }, (_, i) => riga(l * R + i)) })); this.acc = 0; this.forza = 0;
    const T = () => { const t = new THREE.DataTexture(new Float32Array(K * R * N * 4), K, R * N, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; return t; }; this.tP = T(); this.tV = T(); this.P = this.tP.image.data; this.V = this.tV.image.data; for (let i = 3; i < this.V.length; i += 4) this.V[i] = 9;
    const w = world.wu, UN = this.u = { uNoise: w.uNoise, uSun: w.uSun, tA: macchie, tP: { value: this.tP }, tV: { value: this.tV }, uV: { value: new Float32Array(N).fill(1) } }, mat = (vertexShader, fragmentShader) => new THREE.ShaderMaterial({ uniforms: UN, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    { // il velo: bianco e fitto vicino allo scafo, poi si apre in strie e sparisce
      const n = N * R * 2 * K, a = new Float32Array(n * 3), ix = []; for (let r = 0; r < N * R; r++) for (let h = 0; h < 2; h++) for (let k = 0; k < K; k++) { const i = (r * 2 + h) * K + k; a[i * 3] = k / (K - 1); a[i * 3 + 1] = r; a[i * 3 + 2] = h; if (!h && k < K - 1) ix.push(i, i + 1, i + K, i + 1, i + K + 1, i + K); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setIndex(ix); this.velo = new THREE.Mesh(g, mat(`${LEGGI} uniform float uV[${N}]; varying vec4 vL; varying vec3 vP; varying float vT; void main(){ vec4 p,v; vL=vec4(0.); vP=vec3(0.); vT=uV[int(position.y/${R}.+.01)]; if(!foglio(position.x,int(position.y+.5),position.z,p,v)){ gl_Position=vec4(9.,9.,9.,1.); return; } vL=vec4(p.w,v.w/${VITA.toFixed(3)},position.x*3.2+floor(position.y/${R}.)*7.3,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p.xyz,1.); }`,
        `uniform sampler2D uNoise; uniform vec3 uSun; varying vec4 vL; varying vec3 vP; varying float vT; ${COLORE} void main(){ if(vL.w<.999) discard; float f=min(vL.x,1.2), e=vL.y; vec2 m=vec2(vL.z,vP.x*.31+vP.z*.27); float a=texture2D(uNoise,vec2(m.x*.55,m.y*.45)).r, b=texture2D(uNoise,vec2(m.x*1.9+a*.5,m.y*.8)+.3).r, c=texture2D(uNoise,vP.xz*1.7+vP.y).r, d=a*.40+b*.36+c*.24;
          float sg=mix(.12,.74,sqrt(e))+(1.-min(f,1.))*.22, t=smoothstep(sg-.06,sg+.30,d)*smoothstep(.75,.30,e)*smoothstep(.01,.12,f)*.86*vT; if(t<.006) discard; gl_FragColor=vec4(bianca(.10+.80*smoothstep(sg-.05,sg+.45,d),normalize(vP-cameraPosition)),1.);${FINE}`)); }
    { // gli spruzzi: ognuno sta sempre nello stesso posto del foglio e si allarga man mano che l'acqua vola. Le macchie sono quelle di Spray
      const mie = Math.round(gocce * .15), qui = this.quante = Array.from({ length: N }, (_, l) => (l < 2 ? gocce / 2 : l < MIEI ? mie : poche / 2)); let tot = 0; this.fine = qui.map(n => (tot += n)); const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(tot * 4), e = new Float32Array(tot * 4); let q = 4711; const c = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < tot; i++) { const l = this.fine.findIndex(f => i < f); a.set([Math.pow(c(), l < 2 || l >= MIEI ? 1.15 : 1), l < 2 ? Math.floor(c() * 2 * R) : l * R + Math.floor(c() * R), c(), c()], i * 4); e.set([c() - .5 + c() - .5, c() - .5 + c() - .5, c() - .5 + c() - .5, c()], i * 4); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aG', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aE', new THREE.InstancedBufferAttribute(e, 4)); g.instanceCount = gocce; this.gI = g;
      this.gocce = new THREE.Mesh(g, mat(`${LEGGI} attribute vec4 aG,aE; varying vec2 vU; varying float vA; varying vec3 vP; void main(){ vec4 p,v; if(!foglio(aG.x,int(aG.y+.5),aG.z,p,v)||aG.w>p.w*.46){ gl_Position=vec4(9.,9.,9.,1.); return; } float e=v.w; vec3 w=p.xyz+aE.xyz*vec3(.04+.80*e,.03+.60*e,.04+.80*e), vv=v.xyz+aE.xyz*1.1; vP=w;
          float m=fract(aE.w*7.13), tipo=m<.46?0.:m<.72?1.:2.; float g=mix(.07,.26,aE.w*aE.w)*(1.+e*1.7)*(tipo>1.5?1.35:1.)*(.85+.25*min(p.w,2.2)); vec4 c=viewMatrix*vec4(w,1.); vec3 q=(viewMatrix*vec4(vv,0.)).xyz; float l=length(q.xy); vec2 x=l>.05?q.xy/l:vec2(1.,0.), y=vec2(-x.y,x.x); float st=1.+min(l*.10,.9); c.xy+=(x*position.x*st+y*position.y/sqrt(st))*g;
          vU=vec2((position.x+.5+tipo)/4.,position.y+.5); vA=smoothstep(${VITA.toFixed(3)},${(VITA * .45).toFixed(3)},e)*(tipo>1.5?.34:.80)*smoothstep(0.,.35,p.w)*smoothstep(.15,.9,-c.z); gl_Position=projectionMatrix*c; }`,
        `uniform sampler2D tA; uniform vec3 uSun; varying vec2 vU; varying float vA; varying vec3 vP; ${COLORE} void main(){ float m=texture2D(tA,vU).a, t=min(1.,m*vA*1.55); if(t<.004) discard; gl_FragColor=vec4(bianca(.30+.55*m,normalize(vP-cameraPosition)),1.);${FINE}`)); }
    this.velo.renderOrder = 5; this.gocce.renderOrder = 6; for (const m of [this.velo, this.gocce]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
  }
  // il posto k passa a un'altra barca: le righe di quella di prima spariscono, altrimenti il foglio si tenderebbe fra le due
  libera(k) { for (const l of [0, 1]) { const L = this.fogli[MIEI + k * 2 + l]; L.viva = 0; for (const r of L.righe) { r.t = 9; for (let i = 0; i < K; i++) { const j = (r.i * K + i) * 4 + 3; this.P[j] = 0; this.V[j] = 9; } } } }
  azzera() { this.P.fill(0); for (let i = 3; i < this.V.length; i += 4) this.V[i] = 9; for (const L of this.fogli) { L.viva = 0; for (const r of L.righe) r.t = 9; } this.velo.visible = this.gocce.visible = false; this.tP.needsUpdate = this.tV.needsUpdate = true; }
  // c: Contatto della barca; vento: aria vera [x, y] m/s; pelo(x, y): quota dell'acqua; cade(x, y, ax, ay, w, k): schiuma dove ricade; altre: [{ c, b }] delle barche vicine, o null dove il posto e' vuoto
  update(c, b, dt, vento, pelo, cade, altre = []) {
    if (!(dt > 0)) return; const t = b.t; this.acc += dt; let nuove = 0; while (this.acc >= OGNI) { this.acc -= OGNI; if (nuove < 3) nuove++; } const giro = (l, f, q = pelo) => { if (f || this.fogli[l].viva > 0) this.foglio(l, nuove, dt, f, c, vento, q, cade); };
    for (const l of [0, 1]) giro(l, b.mode === 'sail' && (s => fianco(c, l ? 1 : -1, s, t))); for (const k of [0, 1]) giro(2 + k, corpo(c, k, dt, t)); for (const k of [0, 1]) giro(4 + k, bordi(c, k, dt, t) || (k ? null : colata(c, t)));
    for (let k = 0; k < this.altre; k++) { const q = altre[k], C = q && q.c; for (const l of [0, 1]) if (C) this.foglio(MIEI + k * 2 + l, nuove, dt, q.b.mode === 'sail' && (s => fianco(C, l ? 1 : -1, s, t + k * 7)), C, vento, C.piano, cade); else if (this.fogli[MIEI + k * 2 + l].viva > 0) this.foglio(MIEI + k * 2 + l, nuove, dt, null, c, vento, () => null, cade); }
    this.forza = Math.max(this.fogli[0].viva, this.fogli[1].viva); let ult = -1; this.fogli.forEach((L, l) => { if (L.viva > .02) ult = l; }); this.velo.visible = this.gocce.visible = ult >= 0; if (ult < 0) return; this.gI.instanceCount = this.fine[Math.max(1, ult)]; this.velo.geometry.setDrawRange(0, (Math.max(1, ult) + 1) * R * (K - 1) * 6); this.tP.needsUpdate = this.tV.needsUpdate = true;
  }
  foglio(l, nuove, dt, f, c, vento, pelo, cade) {
    const L = this.fogli[l], { P, V } = this; if (f) this.u.uV.value[l] = f.velo ?? 1; for (const r of L.righe) { if (r.t > VITA + .1) continue; r.t += dt; if (r !== L.righe[L.ora]) this.vola(r, dt, vento, pelo, cade, l < 2 && c.F.ala ? c : null); }
    for (let i = nuove; i > 0; i--) { L.ora = (L.ora + 1) % R; const r = L.righe[L.ora]; r.giu.fill(0); r.poi.fill(0); r.sc = f ? f.sc ?? 1 : 1; this.nasce(r, f, c, (i - 1) * OGNI); } if (!nuove) this.nasce(L.righe[L.ora], f, c, 0);
    let viva = 0; for (const r of L.righe) { const q = r.i * K * 4; for (let k = 0; k < K; k++) { V[q + k * 4 + 3] = r.t; if (r.t < VITA) viva = Math.max(viva, P[q + k * 4 + 3]); } } L.viva = viva;
  }
  // sc: quanta schiuma lascia ricadendo, 1 per le lame dello scafo
  // la riga attaccata a chi spinge l'acqua: f(s) dice, a s fra 0 e 1 lungo il bordo, da dove parte, con che velocita' e quanta. eta: secondi fa, quando in un fotogramma ne nascono due
  nasce(r, f, c, eta) {
    r.t = eta; const { P, V } = this; for (let k = 0; k < K; k++) {
      const j = (r.i * K + k) * 4, o = f ? f(S[k], k) : null; if (!o || !(o.w > 0)) { P[j + 3] = 0; if (k) for (let i = 0; i < 3; i++) { P[j + i] = P[j - 4 + i]; V[j + i] = V[j - 4 + i]; } else { P[j] = c.scafo[0].x; P[j + 1] = -3; P[j + 2] = -c.scafo[0].y; V[j] = V[j + 1] = V[j + 2] = 0; } continue; }
      P[j] = o.x; P[j + 1] = o.q; P[j + 2] = -o.y; P[j + 3] = o.w; V[j] = o.vx; V[j + 1] = o.vz; V[j + 2] = -o.vy; if (eta) { P[j] += (V[j] - c.vx) * eta; P[j + 1] += V[j + 1] * eta; P[j + 2] += (V[j + 2] + c.vy) * eta; } }
  }
  vola(r, dt, w, pelo, cade, ala) {
    const { P, V } = this, [gx, gy] = this.giu || [0, 0], q = r.i * K * 4, d = Math.min(1, dt * (.5 + 2.2 * r.t)); for (let j = q; j < q + K * 4; j += 4) { V[j + 1] -= 9.4 * dt; V[j] += (w[0] - V[j]) * d; V[j + 2] += (-w[1] - V[j + 2]) * d; P[j] += (V[j] + gx) * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += (V[j + 2] - gy) * dt; if (ala) ala.sotto(P, V, j); }
    // ricade? La quota dell'acqua si chiede solo quando il punto puo' esserci arrivato: a meta' del tempo che gli serve se l'onda gli sale incontro a 1,5 m/s
    for (let k = 0; k < K; k++) { const j = q + k * 4, f = P[j + 3]; if (r.giu[k] || f < .03 || r.t < r.poi[k]) continue; const x = P[j], y = -P[j + 2], h = pelo(x, y); if (h === null) continue; const su = P[j + 1] - h; if (su > 0) { const v = V[j + 1] - 1.5; r.poi[k] = r.t + .5 * (v + Math.sqrt(v * v + 18.8 * su)) / 9.4; continue; } r.giu[k] = 1; const i = q + (k ? k - 1 : 1) * 4, ax = (P[i] - x) * .55, ay = (-P[i + 2] - y) * .55, l = Math.hypot(ax, ay) || 1, m = clamp(1, .34 / l, .8 / l); cade(x, y, ax * m, ay * m, .22 + .08 * f, .46 * Math.min(f, 1.6) * r.sc); }
  }
}

// --- chi alza l'acqua. Ognuna di queste scrive in U: punto (x, y, q quota), velocita', quanta acqua (w, 0: niente)
const poca = (sc, f, velo = 1) => { f.sc = sc; f.velo = velo; return f; }; // sc: quanta schiuma lascia ricadendo; velo: quanto e' un foglio intero e quanto solo spruzzi
// un fianco dello scafo: posizione e velocita' vengono dal contatto di adesso
export function fianco(c, lato, s, t) {
  const o = c.bordo(lato, s, O), u = Math.abs(c.u); if (!(o.k > 0)) return null;
  // av: davanti, dove lo scafo incontra l'acqua, il foglio parte piu' alto. b: la sezione che ha appena picchiato lo manda lontano, tanto piu' quanto piu' in fretta cadeva
  const av = 1 - smooth(0, .75, s), b = Math.max(0, Math.max(o.cad, o.botta) - .45), pulsa = 1 + .20 * Math.sin(t * 13.1 + s * 5 + lato) + .16 * Math.sin(t * 23.7 - s * 9 + lato * 2.1), preme = smooth(10, 230, o.din * c.F.lun), colpo = smooth(.25, 2.8, b);
  const fuori = (u * lerp(.20, .40, av) * lerp(.6, 1, preme) + 1.45 * b) * pulsa, su = (u * lerp(.12, .34, av) * lerp(.55, 1, preme) + .85 * b) * pulsa, avanti = u * lerp(.55, .38, av);
  U.x = o.x + o.nx * .02; U.y = o.y + o.ny * .02; U.q = o.q + .02; U.w = clamp(o.k * (preme * smooth(2.6, 6.2, u) * lerp(.45, 1.1, av) + 1.9 * colpo), 0, 2.4);
  U.vx = c.fx * avanti + o.nx * fuori; U.vy = c.fy * avanti + o.ny * fuori; U.vz = su + o.pt + avanti * o.pf + fuori * lato * o.ps; if (c.F.ala && o.X < c.F.ala[1] + .3) U.vz = Math.min(U.vz, 2.1 + o.pt); return U; // sotto l'ala non c'e' posto per salire. su: rispetto alla faccia dell'onda, non al piatto
}
// Un corpo. Se entra di colpo alza una corona attorno a se', tanto piu' alta quanto e' svelto; se l'acqua lo trascina ne alza un ventaglio davanti, lungo busto e gambe
const FILO = [[0, 1], [0, 0], [6, 1], [8, 1]], FILO2 = [[0, 1], [0, 0], [7, 1], [9, 1]]; // dal collo al bacino, al ginocchio, alla caviglia: pezzo di MEMBRA e quale capo
function corpo(c, chi, dt, t) {
  const L = c.corpi[chi]; if (!L.acceso) return null; let J = 0, E = 0, x = 0, y = 0, q = 0, vx = 0, vy = 0, tira = 0; for (const z of L) { if (z.colpo > 0) { J += z.colpo; E += z.colpo * z.cad; x += z.x * z.colpo; y += z.y * z.colpo; q += z.q * z.colpo; vx += z.vx * z.colpo; vy += z.vy * z.colpo; } if (z.k > .05 && z.imm < 5.5 * z.r) tira = Math.max(tira, z.ur); }
  const W = .5 * E / dt; if (W > 90) { const v = Math.min(5.5, E / J), g = clamp(Math.sqrt(W / 2600), .1, 1.5), T = L[0], a = Math.hypot(T.ax, T.ay), ax = a > .02 ? T.ax / a : 1, ay = a > .02 ? T.ay / a : 0, R0 = .14 + .10 * g; x /= J; y /= J; q /= J; vx /= J; vy /= J; // corona
    return poca(.5, s => { const h = s * 6.2832, l = Math.cos(h), m = Math.sin(h), nx = ax * l - ay * m, ny = ay * l + ax * m, ru = 1 + .30 * Math.sin(h * 3 + chi * 2 + t * 5) + .18 * Math.sin(h * 7 + t * 9); U.x = x + ax * l * (R0 + a * .8) - ay * m * R0; U.y = y + ay * l * (R0 + a * .8) + ax * m * R0; U.q = q + .02; U.vx = vx * .30 + nx * v * .40; U.vy = vy * .30 + ny * v * .40; U.vz = v * .74 * ru; U.w = g * (.75 + .35 * ru); return U; }); }
  if (tira < 1.4) return null; const F = L[8].imm > L[9].imm ? FILO : FILO2, X = F.map(([i, e]) => { const z = L[i], P = z.P, k = e * 3, im = e ? z.ib : z.ia; return { x: P[k], y: P[k + 1], q: e ? z.hb : z.ha, im, z, su: im > 0 ? smooth(0, .07, im) * smooth(5.5 * z.r, 2.6 * z.r, im) * (1 + .7 * smooth(.4, 1.6, z.cad)) : 0 }; }); if (!X.some(p => p.su > .05)) return null; // im: quanto e' sotto quel punto; troppo sotto non alza piu' niente
  return poca(.24, s => { const m = s * 2.999, i = m | 0, f = m - i, A = X[i], B = X[i + 1], z = f < .5 ? A.z : B.z, u = z.ur, dx = u > 0 ? z.rx / u : 0, dy = u > 0 ? z.ry / u : 0, ru = 1 + .24 * Math.sin(t * 15 + s * 11 + chi) + .16 * Math.sin(t * 27 - s * 17), g = lerp(A.su, B.su, f) * smooth(1.4, 5, u); U.x = lerp(A.x, B.x, f) + dx * .10; U.y = lerp(A.y, B.y, f) + dy * .10; U.q = lerp(A.q, B.q, f) + .02; U.vx = dx * u * .50 - dy * u * .16 * (s - .5) * 2; U.vy = dy * u * .50 + dx * u * .16 * (s - .5) * 2; U.vz = u * .50 * ru; U.w = clamp(1.35 * g, 0, 1.7) * smooth(-.02, .16, s) * smooth(1.02, .84, s); return U; }, .16);
}
// Una vela che si corica: l'acqua le scappa da sotto, dalla balumina (q = 0) e lungo l'albero (q = 1), forte quanto la tela scende
function bordi(c, q, dt, t) {
  const L = c.vele; let ok = false; for (let i = 0; i < 4; i++) if (L[i] && L[i].colpo > 0 && L[i].cad > .5) ok = true; if (!ok) return null;
  return poca(.45, s => { const m = s * 2.999, i = m | 0, f = m - i, A = L[i], B = L[i + 1], g = z => (z.colpo > 0 ? Math.sqrt(.5 * z.colpo * z.cad / dt / (z.w * 2)) : 0), w = lerp(g(A), g(B), f), v = lerp(A.colpo > 0 ? A.cad : 0, B.colpo > 0 ? B.cad : 0, f); if (!(w > 3)) return null; const e = z => { const P = z.P, d = q ? z.ia : z.ib; let k = q ? 0 : 1; if (d <= 0) { const o = z.ia / (z.ia - z.ib); k = clamp(o, 0, 1); } return [P[0] + (P[3] - P[0]) * k, P[1] + (P[4] - P[1]) * k, z.ha + (z.hb - z.ha) * k, P[3] - P[0], P[4] - P[1]]; }, a = e(A), b = e(B), dx = lerp(a[3], b[3], f), dy = lerp(a[4], b[4], f), l = (Math.hypot(dx, dy) || 1) * (q ? -1 : 1), ru = 1 + .3 * Math.sin(t * 11 + s * 19 + q * 3); // o: dove il pelo dell'acqua taglia la striscia
    U.x = lerp(a[0], b[0], f); U.y = lerp(a[1], b[1], f); U.q = lerp(a[2], b[2], f) + .02; U.vx = dx / l * v * .85 + c.vx * .3; U.vy = dy / l * v * .85 + c.vy * .3; U.vz = v * 1.05 * ru; U.w = clamp(w / 26, 0, 1.4); return U; });
}
// la barca si rialza: l'acqua rimasta sulla randa scorre giu' per la tela e cade dal boma, come da una grondaia
function colata(c, t) {
  const [A, B] = c.boma; if (!A || !A.vera) return null; const g = smooth(.10, .62, (c.vele[0].umido + c.vele[1].umido + c.vele[2].umido) / 3); if (g < .02 || B.ib > -.08) return null; const P = A.P, Q = B.P;
  return poca(.07, s => { if (lerp(A.ia, B.ib, s) > -.08) return null; U.x = lerp(P[0], Q[3], s); U.y = lerp(P[1], Q[4], s); U.q = lerp(P[2], Q[5], s) - .05; U.vx = lerp(A.vx, B.vx, s) * .8; U.vy = lerp(A.vy, B.vy, s) * .8; U.vz = lerp(A.vz, B.vz, s) * .5 - .5; U.w = g * (.45 + .55 * s) * (.55 + .45 * Math.sin(s * 23 + t * 3) * Math.sin(s * 9 - t * 7)); return U; });
}
