// Quello che la corrente fa vedere: i dettagli dell'acqua che vanno via con lei, le boe che si coricano e lasciano la scia, i fili di schiuma dove due acque si strisciano. Solo figura: alla fisica non torna niente.
// Sta tutto nella mappa della scia lontana (scia.js, lunga), che l'acqua legge gia': qui non c'e' uno shader dell'acqua in piu'
import * as THREE from '../vendor/three.module.min.js';
import { clamp, smooth } from './wind.js';

// Increspature, bolle e macchie sono immagini che si ripetono: il punto dove si leggono va spostato di quanto l'acqua e' andata (uGiu, dalla scia). Si cambia il testo degli shader gia' scritti, cosi' vale per l'acqua di ogni luogo. Senza corrente uGiu e' zero
export function corre(m) {
  const qui = (s, a, b) => { if (!s.includes(a)) console.warn('acquaviva: nello shader dell’acqua non c’e’ ' + a); return s.split(a).join(b); }, D = 'uniform vec2 uGiu;\n', imm = s => { const i = s.lastIndexOf('void main()'); return s.slice(0, i) + s.slice(i).replace(/(uNoise|tBub|uRip),p\*/g, '$1,pw*'); }; // solo dentro main: cielo e foschia usano gli stessi nomi per altro
  m.vertexShader = D + imm(qui(qui(m.vertexShader, 'vQ=p;', 'vQ=p; vec2 pw=p-uGiu;'), 'vec2(dot(p,bx),dot(p,uDrift))', 'vec2(dot(pw,bx),dot(pw,uDrift))'));
  m.fragmentShader = D + imm(qui(qui(m.fragmentShader, 'vec2 p=vec2(vP.x,-vP.z);', 'vec2 p=vec2(vP.x,-vP.z), pw=p-uGiu;'), 'vec2(dot(vQ,bx),dot(vQ,uDrift))', 'vec2(dot(vQ-uGiu,bx),dot(vQ-uGiu,uDrift))').replace(/\b(pn|pm)=p\*/g, '$1=pw*')); return m;
}

// Una boa nella corrente si corica da quella parte e affonda un poco. Si chiama dopo course.update, che la mette sulle onde
const O = {};
export function corica(course, C, t) { for (const i of course.items || []) { C.in(i.x, i.y, t, O); const v = Math.hypot(O.cx, O.cy); if (v < .05) continue; const barca = i.o === course.com || course.barche?.includes(i.o), a = Math.min(.46, .19 * v * v + .02) * (barca ? .10 : 1) / v; i.o.rotation.z -= a * O.cx; i.o.rotation.x -= a * O.cy; if (!barca) i.o.position.y -= Math.min(.16, .09 * v * v); } }

const CELLA = 20, NB = 30, Q0 = .0018, Q1 = .0046; // metri fra due punti della mappa; pezzi della scia di una boa; quanto in fretta deve cambiare l'acqua (1/s) perche' si veda un filo di schiuma, e perche' si veda bene
export class AcquaViva {
  // scia: le mappe della scia; C: la corrente (corrente.js); L: il luogo
  constructor(scia, C, L) {
    this.scia = scia; this.C = C; const Q = L.limiti, nx = this.nx = Math.ceil((Q.e - Q.w) / CELLA) + 1, ny = this.ny = Math.ceil((Q.n - Q.s) / CELLA) + 1; this.x0 = Q.w; this.y0 = Q.s; this.scie = []; this.quando = 0;
    this.dati = new Uint16Array(nx * ny * 4); const T = this.mappa = new THREE.DataTexture(this.dati, nx, ny, THREE.RGBAFormat, THREE.HalfFloatType); T.magFilter = T.minFilter = THREE.LinearFilter; for (const _ of this.traccia(0)) ; T.needsUpdate = true;
    this.fili = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uW: scia.uL, uG: scia.uG, uNoise: scia.u.uNoise, uC: { value: T }, uL: { value: Math.max(1, 1.3 * scia.lontano / scia.nl) }, uR: { value: new THREE.Vector4(Q.w - CELLA / 2, Q.s - CELLA / 2, nx * CELLA, ny * CELLA) } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'uniform vec3 uW; out vec2 vP; void main(){ vP=uW.xy+position.xy*.5*uW.z; gl_Position=vec4(position.xy,0.,1.); }',
      // c.x: metri dalla linea dove l'acqua cambia piu' in fretta; c.y quanto. La linea serpeggia, si spezza, e se ne vedono altre due piu' deboli accanto: schiuma raccolta dove due acque si incontrano. uL: mai piu' sottili di un punto della mappa, che sui telefoni e' larga
      fragmentShader: `precision highp float; uniform sampler2D uNoise,uC; uniform vec4 uR; uniform vec2 uG; uniform float uL; in vec2 vP; layout(location=0) out vec4 o;
      void main(){ vec4 c=texture(uC,(vP-uR.xy)/uR.zw); if(c.y<.02) discard; vec2 p=vP-uG; float a=texture(uNoise,p*.0093).r-.5,b=texture(uNoise,p*.037+.3).r-.5,n=texture(uNoise,p*.15).r,m=texture(uNoise,p*.52+.1).r,d=c.x+a*34.+b*9.; // d: metri dal filo, che serpeggia
        float d2=d-8.-a*22.,d3=d+11.+b*16., filo=exp(-d*d/(1.1*uL*uL))+.62*exp(-d2*d2/(.55*uL*uL))+.45*exp(-d3*d3/(.65*uL*uL)), rotto=smoothstep(.34,.56,n*.62+m*.46); o=vec4(filo*rotto*c.y*.85,c.y*.42*exp(-d*d/70.),filo*rotto*c.y*.40,1.); }` }));
    this.fili.frustumCulled = false; scia.sL.add(this.fili); scia.acqua = this;
  }
  // la mappa: per ogni punto quanto manca alla linea dove l'acqua cambia piu' in fretta, camminando di traverso alla corrente. Un pezzo per volta: rifarla tutta insieme si vedrebbe
  *traccia(t) {
    const { C, nx, ny, dati } = this, o = {}, H = THREE.DataUtils.toHalfFloat, q = (x, y) => { C.in(x, y, t, o); return Math.sqrt(Math.abs(o.yx - o.xy) * Math.hypot(o.xx - o.yy, o.xy + o.yx)); }; let n = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = this.x0 + i * CELLA, y = this.y0 + j * CELLA, k = (j * nx + i) * 4, s0 = q(x, y); let d = 60, m = 0; if (s0 > Q0 * .5) {
        const v = Math.hypot(o.cx, o.cy) || 1; let gx = (o.cx * o.xx + o.cy * o.yx) / v, gy = (o.cx * o.xy + o.cy * o.yy) / v; const l = Math.hypot(gx, gy) || 1; gx /= l; gy /= l; let meglio = -1, sm = 0; const S = []; for (let e = -5; e <= 5; e++) { const w = e ? q(x + gx * e * 12, y + gy * e * 12) : s0; S.push(w); if (w > meglio) { meglio = w; sm = e; } }
        const A = S[sm + 4], B = S[sm + 5], D = S[sm + 6], f = sm > -5 && sm < 5 ? clamp(.5 * (A - D) / (A - 2 * B + D || 1), -.5, .5) : 0; d = -(sm + f) * 12; m = smooth(Q0, Q1, meglio) * (1 - smooth(44, 58, Math.abs(d))); }
      dati[k] = H(d); dati[k + 1] = H(m); if (++n % 500 === 0) yield; }
  }
  // boe: [{ x, y, r }] quelle che stanno ferme sul fondo: dietro ognuna l'acqua si apre
  boe(L) { for (const s of this.scie) { this.scia.sL.remove(s.m); s.g.dispose(); } this.scie = L.map(b => { const g = new THREE.BufferGeometry(), A = k => new THREE.BufferAttribute(new Float32Array(NB * 2 * k), k), I = []; for (let i = 0; i < NB - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); const s = { ...b, g, p: A(3), a: A(4), b: A(4) }; g.setAttribute('position', s.p); g.setAttribute('aA', s.a); g.setAttribute('aB', s.b); g.setIndex(I); s.m = new THREE.Mesh(g, this.scia.matL); s.m.frustumCulled = false; this.scia.sL.add(s.m); return s; }); }
  // prima di ogni disegno della mappa lontana. W: centro e lato di quello che copre
  disegna(W, b, t) {
    if (Math.abs(t - this.quando) > 90 && !this.lavoro) { this.quando = t; this.lavoro = this.traccia(t); } if (this.lavoro && this.lavoro.next().done) { this.lavoro = null; this.mappa.needsUpdate = true; }
    for (const s of this.scie) {
      if (!(s.m.visible = Math.max(Math.abs(s.x - W.x), Math.abs(s.y - W.y)) < W.z / 2 + 25)) continue; this.C.in(s.x, s.y, t, O); const v = Math.hypot(O.cx, O.cy), f = smooth(.22, 1.1, v); if (!(s.m.visible = f > .01)) continue; const dx = O.cx / v, dy = O.cy / v, L = Math.min(34, 5 + 20 * v), P = s.p.array, A = s.a.array, B = s.b.array;
      for (let i = 0; i < NB; i++) { const q = L * (i / (NB - 1)) ** 1.3, e = q / v, y0 = s.r * .95 + .20 * q, w = y0 + 1.1 + .1 * e, fine = 1 - smooth(.6, 1, i / (NB - 1)); for (let j = 0; j < 2; j++) { const g = j ? 1 : -1, k3 = (i * 2 + j) * 3, k4 = (i * 2 + j) * 4; P[k3] = s.x + dx * (q + s.r * .4) + dy * w * g; P[k3 + 1] = s.y + dy * (q + s.r * .4) - dx * w * g; A[k4] = w * g; A[k4 + 1] = e; A[k4 + 2] = 1.05 * f * fine * Math.min(1.3, s.r / .7); A[k4 + 3] = 1.0 * f * fine; B[k4] = y0; B[k4 + 1] = w; B[k4 + 2] = .8 * f * fine; B[k4 + 3] = 1; } }
      s.p.needsUpdate = s.a.needsUpdate = s.b.needsUpdate = true; }
  }
  via() { this.boe([]); this.scia.sL.remove(this.fili); this.fili.geometry.dispose(); this.fili.material.dispose(); this.mappa.dispose(); if (this.scia.acqua === this) this.scia.acqua = null; }
}
// a ogni partita: dove l'acqua corre si costruisce, dove sta ferma si toglie
export function acquaviva(scia, S, course) { const C = S.corrente || null, ora = scia.acqua; if (ora && ora.C !== C) ora.via(); if (!C) return; const A = scia.acqua || new AcquaViva(scia, C, S.luogo); A.boe((course?.items || []).filter(i => i.id !== '').map(i => ({ x: i.x, y: i.y, r: i.o === course.com || course.barche?.includes(i.o) ? 1.2 : String(i.id).startsWith('pin') ? .42 : .76 * (i.o.scale?.x || 1) }))); }
