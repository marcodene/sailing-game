// Due persone in due metri di barca: nessuno passa dentro l'altro. Si misura sull'ultima posa disegnata, con una capsula per ogni parte del corpo, e ci si scosta: chi timona verso poppa, il prodiere verso prua, le ginocchia di lato.
import { clamp } from './wind.js';
import { V } from './hull3d.js';

const RAGGI = { bacino: .095, tronco: .115, spalle: .075, testa: .11, braccioL: .042, braccioR: .042, avambraccioL: .034, avambraccioR: .034, cosciaL: .068, cosciaR: .068, stincoL: .046, stincoR: .046 }, NOMI = Object.keys(RAGGI), OSSO = { bacino: [['thighL', 0], ['thighR', 0]], tronco: [['spine', 0], ['neck', 0]], spalle: [['uarmL', 0], ['uarmR', 0]] };
for (const s of ['L', 'R']) { OSSO['braccio' + s] = [['uarm' + s, 0], ['uarm' + s, 1]]; OSSO['avambraccio' + s] = [['farm' + s, 0], ['farm' + s, 1]]; OSSO['coscia' + s] = [['thigh' + s, 0], ['thigh' + s, 1]]; OSSO['stinco' + s] = [['shin' + s, 0], ['shin' + s, 1]]; }
const CAPO = V(0, .10, .02);
// K: il velista, dopo solve. Scrive in casa: { nome: [a, b, r] }, in coordinate barca
export function capsule(K, casa = {}) {
  const B = K.d.bones; for (const n of NOMI) { const c = casa[n] ||= [V(), V(), RAGGI[n]]; if (n === 'testa') { c[0].copy(B.head[0]).add(CAPO).applyMatrix4(K.M('head')); c[1].copy(c[0]); continue; } OSSO[n].forEach(([o, i], j) => c[j].copy(B[o][i]).applyMatrix4(K.M(o))); } return casa;
}
const d1 = V(), d2 = V(), rr = V(), P = V(), Q = V(), n0 = V(), fra = [V(), V(), V(), V()], PRESTO = [0, .13], SUBITO = .09; // ci si scosta gia' da dove l'altro sara' fra un decimo
// punti piu' vicini fra due segmenti: scrive P e Q, torna s (0..1 sul primo)
export function vicini(a, b, c, d) {
  d1.subVectors(b, a); d2.subVectors(d, c); rr.subVectors(a, c); const A = d1.lengthSq(), E = d2.lengthSq(), f = d2.dot(rr); let s = 0, t = 0;
  if (A < 1e-9) t = E < 1e-9 ? 0 : clamp(f / E, 0, 1); else { const g = d1.dot(rr); if (E < 1e-9) s = clamp(-g / A, 0, 1); else { const h = d1.dot(d2), den = A * E - h * h; s = den > 1e-9 ? clamp((h * f - g * E) / den, 0, 1) : 0; t = (h * s + f) / E; if (t < 0) { t = 0; s = clamp(-g / A, 0, 1); } else if (t > 1) { t = 1; s = clamp((h - g) / A, 0, 1); } } }
  P.copy(a).addScaledVector(d1, s); Q.copy(c).addScaledVector(d2, t); return s;
}
export const distanza = (a, b, c, d) => { vicini(a, b, c, d); return P.distanceTo(Q); };
export const TRONCO = ['bacino', 'tronco', 'spalle', 'cosciaL', 'cosciaR'];
const CORPO = ['bacino', 'tronco', 'spalle', 'cosciaL', 'cosciaR', 'braccioL', 'braccioR'];
// una mano (p) e il suo avambraccio, dal gomito g, restano fuori dal corpo dell'altro
export function scansaBraccio(casa, g, p) { let q = p; for (let k = 0; k < 2; k++) for (const n of CORPO) { const c = casa[n], s = vicini(g, q, c[0], c[1]), l = P.distanceTo(Q), d = c[2] + lerpR(s) - l; if (d <= 0 || s < .25) continue; if (q === p) q = p.clone(); q.addScaledVector(n0.subVectors(P, Q).divideScalar(l || 1), Math.min(d / Math.max(s, .5), .20)); } return q; }
const lerpR = s => .034 + .012 * s;
const TIM = ['cosciaL', 'cosciaR', 'stincoL', 'stincoR', 'tronco', 'testa'], PRO = ['bacino', 'tronco', 'cosciaL', 'cosciaR', 'stincoL', 'stincoR'], VISO = [...PRO, 'spalle', 'testa', 'braccioL', 'braccioR', 'avambraccioL', 'avambraccioR']; // il viso di chi timona sta lontano da tutto, gomiti compresi
export class Ingombri {
  constructor() { this.ch = {}; this.cc = {}; this.moto = [{}, {}]; this.via(); }
  via() { this.ok = false; this.h = 0; this.c = 0; this.asta = null; this.visti = [false, false]; }
  // dopo aver disegnato. Si tiene anche la velocita' di ogni capo, per sapere dove sara' fra un attimo
  misura(H, C, dt = 0) {
    this.okH = !!H; this.okC = !!C; [[H, this.ch], [C, this.cc]].forEach(([K, casa], i) => { if (!K) { this.visti[i] = false; return; } capsule(K, casa); const M = this.moto[i], e = 1 - Math.exp(-dt * 25); for (const n of NOMI) for (const j of [0, 1]) { const m = (M[n] ||= [{ p: V(), v: V() }, { p: V(), v: V() }])[j], p = casa[n][j]; if (!this.visti[i]) m.v.set(0, 0, 0); else if (dt > 0) m.v.lerp(d1.subVectors(p, m.p).divideScalar(dt).clampLength(0, 3), e); m.p.copy(p); } this.visti[i] = true; });
  }
  // quanto spostarsi lungo la barca (metri, h chi timona e c il prodiere) e quanto aprire o chiudere le ginocchia di chi timona. muove: 0 se il prodiere e' appeso o a prua, e non si sposta
  passo(H, C, dt, muove) {
    let su = 0, x = 0; const ap = { L: 0, R: 0 }; if (this.okH && this.okC) for (const a of TIM) for (const b of a === 'testa' ? VISO : PRO) { const A = this.ch[a], B = this.cc[b], mA = this.moto[0][a], mB = this.moto[1][b], g = a[a.length - 1]; for (const T of PRESTO) { vicini(fra[0].copy(A[0]).addScaledVector(mA[0].v, T), fra[1].copy(A[1]).addScaledVector(mA[1].v, T), fra[2].copy(B[0]).addScaledVector(mB[0].v, T), fra[3].copy(B[1]).addScaledVector(mB[1].v, T)); n0.subVectors(P, Q); const l = n0.length(), d = A[2] + B[2] + (a === 'testa' ? .075 : .012) - l; if (d <= 0) continue; n0.divideScalar(l || 1); x = Math.max(x, d * Math.max(.35, -n0.x)); if (!T && (a.startsWith('cos') || a.startsWith('sti'))) { const v = d * n0.dot(H.rt) * (g === 'R' ? 1 : -1); if (Math.abs(v) > Math.abs(ap[g])) ap[g] = v; } } }
    su = x; const e = 1 - Math.exp(-dt * 12), L = Math.exp(-dt * .9); this.h = clamp(this.h * L - (muove ? .62 : 1) * su * e, -.30, 0); this.c = clamp(this.c * (muove ? L : Math.exp(-dt * 6)) + (muove ? .38 : 0) * su * e, 0, .26); H.sco = this.h; C.sco = this.c; const Z = H.apri ||= { L: 0, R: 0 }; for (const g of ['L', 'R']) Z[g] = clamp(Z[g] * L + ap[g] * e * 6, -.6, 1.1);
  }
  // lo stick: dallo snodo tip verso hp, gira attorno allo snodo finche' non tocca nessuno. verso: da che parte del busto di chi timona deve passare (+1 il busto gli resta a destra), 0 dove capita. Le gambe e il prodiere li scavalca
  stick(tip, hp, dt, verso, mano) {
    const L0 = hp.distanceTo(tip), vuole = V().subVectors(hp, tip).divideScalar(L0 || 1), dir = vuole.clone(), lungo = Math.max(1.06, L0 + .05), a = V(), b = V(), u = V(), p = V();
    for (let k = 0; k < 4; k++) { let fermo = true; for (const [io, casa, ok, moto] of [[true, this.ch, this.okH, this.moto[0]], [false, this.cc, this.okC, this.moto[1]]]) { if (!ok) continue; for (const n of NOMI) { if (io && (n === 'braccio' + mano || n === 'avambraccio' + mano)) continue; const m = moto[n], c = [fra[0].copy(casa[n][0]).addScaledVector(m[0].v, SUBITO), fra[1].copy(casa[n][1]).addScaledVector(m[1].v, SUBITO)], r = casa[n][2] + .020; a.copy(tip).addScaledVector(dir, .16); b.copy(tip).addScaledVector(dir, lungo); const s = .16 + (lungo - .16) * vicini(a, b, c[0], c[1]); u.subVectors(P, Q); const l = u.length(), busto = io && (n === 'bacino' || n === 'tronco' || n === 'testa' || n === 'spalle');
          if (busto && verso) p.set(dir.z, 0, -dir.x).multiplyScalar(verso); else { p.subVectors(c[1], c[0]); const v = p.lengthSq() > 1e-6 ? Math.abs(p.normalize().y) : 0; p.set(io ? 0 : -v, 1 - v * (io ? .5 : .8), 0); } p.addScaledVector(dir, -p.dot(dir)).normalize(); // da che parte si scosta: sempre la stessa, cosi' non salta
          const g = u.dot(p); if (l >= r && !(busto && verso && g < 0 && l < r + .12)) continue; const t = Math.min(.28, -g + Math.sqrt(Math.max(0, g * g + r * r - l * l))); if (t < .001) continue; fermo = false; dir.addScaledVector(p, t / Math.max(s, .3)).normalize(); } } if (fermo) break; }
    // la mano arriva dove deve senza scatti
    const O = this.asta; if (!O || !(dt > 0)) this.asta = { d: dir.clone(), v: V() }; else { const w = 24, n = Math.max(1, Math.ceil(dt / .012)), h = dt / n, e = Math.exp(-2 * w * h); for (let i = 0; i < n; i++) { O.v.addScaledVector(u.subVectors(dir, O.d), w * w * h).multiplyScalar(e).clampLength(0, 9); O.d.addScaledVector(O.v, h); } O.d.normalize(); dir.copy(O.d); }
    return tip.clone().addScaledVector(dir, clamp(V().subVectors(hp, tip).dot(dir), .34, 1.12));
  }
}
