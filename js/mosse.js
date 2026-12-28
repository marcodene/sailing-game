// I gesti che hanno un inizio e una fine. Attraversare la barca, in virata e in strambata: la fisica dice dove sta il peso, e da li' si legge a che punto del gesto si e' (f: 0 seduto da una parte, 1 seduto dall'altra).
// Le pose vengono da movimenti catturati, composti in tools/mosse. I piedi si spostano quando lo dice il gesto e restano fermi dove poggiano.
import { clamp, lerp, smooth } from './wind.js';
import { V, deckY, BD } from './hull3d.js';
import { pianta } from './trapezio.js';
import { MOSSE, PASSI } from './mosse_dati.js';

const SU = V(0, 1, 0), SEDE = .88, FONDO = .119, ALTRO = { L: 'R', R: 'L' }, S2 = ['L', 'R'], D = Math.PI / 180;
const sta = (A, f, n, k) => { const m = A.length / n - 1, x = clamp(f, 0, 1) * m, i = Math.min(m - 1, Math.floor(x)), u = x - i; return A[i * n + k] * (1 - u) + A[(i + 1) * n + k] * u; };
const num = (A, f) => sta(A, f, 1, 0), vet = (A, f, s) => V(sta(A, f, 3, 0), sta(A, f, 3, 1), s * sta(A, f, 3, 2));

// Un passo vero, con u da 0 a 1 mentre il piede e' in aria: strada fatta (0..1), altezza (0..1, per metri d'alzata), quanto si alza la punta (radianti)
export const passo = (nome, u) => { const P = PASSI[nome]; return { s: num(P.s, u), h: num(P.h, u), p: num(P.p, u) }; };
export const alzata = nome => PASSI[nome].alto;

// Il tallone si stacca quando la caviglia non si piega piu', o quando la gamba e' quasi tutta distesa: il piede gira sull'avampiede, che resta fermo. F: piede piatto; r: radianti di prima. Torna quanti ne servono adesso
const PUNTA = .11, PIEGA = 27 * D;
export function stacco(S, anca, F, polo, r) {
  const p = V(), toe = V(), up = V(), b = F.p.clone().addScaledVector(F.toe, PUNTA).addScaledVector(F.up, -S.ank); let q = r;
  for (let i = 0; i < 4; i++) { const c = Math.cos(q), z = Math.sin(q); toe.copy(F.toe).multiplyScalar(c).addScaledVector(F.up, -z); up.copy(F.up).multiplyScalar(c).addScaledVector(F.toe, z); p.copy(b).addScaledVector(toe, -PUNTA).addScaledVector(up, S.ank); const l = anca.distanceTo(p) / S.leg, st = S.ik(anca, p.clone(), S.len.th, S.len.sh, polo).m.sub(p).normalize(), do_ = Math.atan2(st.dot(F.toe), st.dot(F.up)); q = lerp(q, clamp(Math.max(do_ - PIEGA, (l - .955) * 9), 0, .85), .6); }
  return q;
}
export function sulla_punta(S, F, r, g) { const c = Math.cos(r), z = Math.sin(r), toe = F.toe.clone().multiplyScalar(c).addScaledVector(F.up, -z), up = F.up.clone().multiplyScalar(c).addScaledVector(F.toe, z); g.p = F.p.clone().addScaledVector(F.toe, PUNTA).addScaledVector(F.up, -S.ank).addScaledVector(toe, -PUNTA).addScaledVector(up, S.ank); g.toe = toe; g.up = up; g.bend += r; }

// la suola segue la coperta: dove il fondo sale verso il bordo la punta si alza. H: piede appoggiato, con la punta in orizzontale
export function suola(H, ank) { const a = deckY(H.p.x, H.p.z), r = Math.atan2(deckY(H.p.x + H.toe.x * PUNTA, H.p.z + H.toe.z * PUNTA) - a, PUNTA); if (r < .05 || r > 1) return; const c = Math.cos(r), z = Math.sin(r), t = V(H.toe.x, 0, H.toe.z).normalize(); H.toe.copy(t).multiplyScalar(c).setY(z); H.up.copy(t).multiplyScalar(-z).setY(c); H.p.y = a + ank / c; }
// un piede in aria passa sopra la coperta anche con la punta. su: radianti di prima, torna quelli di adesso
export function punta_su(g, ank, su, k) {
  const x = g.p.x - g.up.x * ank + g.toe.x * PUNTA, y = g.p.y - g.up.y * ank + g.toe.y * PUNTA, z = g.p.z - g.up.z * ank + g.toe.z * PUNTA, m = Math.abs(z) < .87 && Math.abs(x) < 2.1 ? deckY(x, z) + .012 - y : 0; su += (Math.asin(clamp(m / PUNTA, 0, .75)) * smooth(.24, .14, m) - su) * k;
  if (su > .004) { const c = Math.cos(su), s = Math.sin(su), t = g.toe; g.toe = t.clone().multiplyScalar(c).addScaledVector(g.up, s); g.up = g.up.clone().multiplyScalar(c).addScaledVector(t, -s); } return su;
}

// Sul 49er dal bordo dell'ala si arriva al pozzetto con due passi in piu': il piede di poppa sull'interno dell'ala (li' e' gia' chi e' appena rientrato dal filo), quello di prua sul fondo; poi uno per volta sul lato nuovo. su e giu si contano come nel movimento composto, sotto zero vuol dire ancora sull'ala. 
const daFuori = A => A.fuori ||= [{ n: 'L', su: -9, giu: -.13, x: -.13, z: .80, g: 75, p: 'alto' }, { n: 'R', su: -.12, giu: .08, x: .05, z: .20, g: 30, p: 'alto' }, { n: 'L', su: .17, giu: .40, x: .13, z: -.40, g: -40, p: 'alto2' }, { n: 'R', su: .52, giu: .80, x: -.165, z: -.42, g: -84, p: 'radente' }];

export class Traversata {
  constructor(c) { this.c = c; this.D = MOSSE[c.s.who]; this.via(); }
  via() { this.m = 0; this.s = 1; this.f = this.fo = this.v = 0; this.da = 9; this.alza = 0; this.salto = this.va = false; this.T = null; } // va: si e' mosso davvero: fino ad allora i piedi aspettano
  // dal trapezio, in piedi sul bordo: il gesto comincia gia' da li'
  arriva(su, y) { if (su > .5) { this.m = 1; this.alza = 1; this.salto = true; if (BD.posti.ala) this.s = y > 0 ? 1 : -1; } }
  // m: quanto comanda il gesto (0..1). s: +1 se va da dritta a sinistra, come il movimento composto; -1 specchiato.
  // o.passa: sta per attraversare, il busto e' gia' chino e i piedi pronti. libero: 0 se non e' il momento (davanti all'albero, alla drizza)
  tempo(o, dt, libero) {
    const Z = BD.posti, c = this.c, v = c.vy, a = Math.abs(v), y = this.y = o.y, fuori = y * v > 0 && Math.abs(y) > .8, pr = (o.passa || 0) * smooth(Z.pronto[0], Z.pronto[1], Math.abs(y)) * smooth(.55, .75, Math.abs(y)), k = r => 1 - Math.exp(-dt * r);
    if (a > (Math.abs(y) > .88 ? .08 : .30) && !fuori) this.s = v < 0 ? 1 : -1; else if (pr > .5 && this.m < .3) this.s = y > 0 ? 1 : -1; const s = this.s, dalle = !fuori && Math.abs(y) > .84 ? smooth(Z.pronto[2], Z.pronto[3], Math.abs(y)) : 0, vuole = libero * Math.max(fuori ? 0 : smooth(lerp(.30, .06, dalle), lerp(.75, .5, dalle), a), pr); this.cin = Math.max(dalle, (this.cin || 0) - dt * 2.5); this.m += (vuole - this.m) * k(vuole > this.m ? 17 - 7 * this.cin : 5.5); // chi era sporto sulle cinghie comincia col busto, appena il peso si muove
    if (this.m < .002) this.m = 0; if (this.m < .3) this.salto = false;
    if (a > .28 && !fuori) this.va = true; else if (this.m < .05) this.va = false; this.g = (SEDE - y * s) / (2 * SEDE); this.f = clamp(this.g, 0, 1); this.v = Math.max(0, -v * s) / (2 * SEDE); this.fo = this.f < .5 ? this.f : clamp(Math.max(this.f, Math.min(this.fo + dt * .55, this.f + .22)), 0, 1); this.da = this.m > .5 && this.f > .1 && this.f < .9 ? 0 : this.da + dt;
    const su = S2.some(n => c.f[n].edge && c.f[n].on); if (su && this.f < .12 && pr > .3) this.alza = Math.min(1, this.alza + dt * 6); else this.alza = Math.max(0, this.alza - dt * (this.f > .1 ? 4 : Z.ala && this.f <= 0 && this.salto ? 0 : 2)); return this.m;
  }
  // la posa, letta un attimo piu' avanti: chi la insegue e' in ritardo di lead secondi
  posa(o, lead = .10) {
    const A = this.D, s = this.s, x = this.c.x, z = o.y, f = Math.max(this.f + this.v * lead, .05 * (o.passa || 0), .10 * this.alza), fo = clamp(f + this.fo - this.f, 0, 1), Z = BD.posti, GY = deckY(x, Z.siede(Math.abs(z))), q = n => (s > 0 ? n : ALTRO[n]), T = { f };
    T.hip = V(x + num(A.dx, f), FONDO + num(A.h, f) + (GY + .092 - .552) * smooth(.5, .85, Math.abs(z)), z + s * num(A.dz, f)); if (this.alza) T.hip.y = lerp(T.hip.y, Z.ala ? GY + .40 : .80, this.alza * smooth(.40, .05, this.f));
    for (const k of ['pu', 'pf', 'cu', 'cf']) T[k] = vet(A[k], fo, s).normalize(); T.look = vet(A.g, fo, s).normalize(); if (Z.ala) { const w = s * .70 * smooth(1.40, 1.15, z * s) * smooth(.25, .55, z * s); if (w) for (const k of ['pu', 'pf', 'cu', 'cf']) T[k].applyAxisAngle(SU, k[0] === 'p' ? w * .5 : w); } /* venendo dall'ala il busto guarda dentro la barca, non a prua: la sartia resta davanti alla testa */ T.k = {}; T.mano = {}; T.gomito = {};
    for (const n of S2) { T.k[n] = vet(A['k' + q(n)], f, s); const h = vet(A['h' + q(n)], f, 1), e = vet(A['e' + q(n)], f, 1); T.mano[n] = V(-s * h.x, h.y, h.z); T.gomito[n] = V(-s * e.x, e.y, e.z); } // rispetto al torace: destra, alto, avanti
    return this.T = T;
  }
  // dove deve poggiare adesso il piede n, e quanto ci mette ad arrivarci
  piede(n) {
    const ala = BD.posti.ala, A = this.D, s = this.s, S = this.c.s, q = s > 0 ? n : ALTRO[n], F = this.c.f[n]; let [x, z, g] = A.da[q], P = null, i = 0; if (ala) { for (const p of this.salto ? daFuori(A) : A.passi) if (p.n === q && this.g >= p.su && (this.va || p.su < -1)) { P = p; x = p.x; z = p.z; g = p.g; } } else if (this.va) for (const p of A.passi) if (p.n === q && this.f >= (this.salto && ++i > 1 ? .80 : p.su)) { P = p; x = p.x; z = p.z; g = p.g; if (this.salto && i === 1 && q === 'R') z = -.10; }
    if (!P && this.alza > .5 && F.edge && F.on) return { p: F.p.clone(), toe: F.toe.clone(), up: F.up.clone(), edge: true }; // aspetta sul bordo: da li' parte il passo lungo
    if (ala && (!P && this.g < .02 || this.g > 1)) z = BD.posti.piede(Math.max(Math.abs(this.y), Math.abs(this.c.hip.z) - .03)) * (this.g > 1 ? -1 : 1); // seduti sull'ala i piedi seguono il bacino
    const toe = V(Math.cos(g * D), 0, -s * Math.sin(g * D)), p = V(this.c.x + (this.c.sco || 0) + x, 0, s * z); const d = P ? clamp((P.giu - (ala ? this.g : this.f)) / Math.max(this.v, .25), .22, .46) : .30, pr = P?.p || 'radente'; if (ala) return { ...pianta(p, toe, S.ank), edge: false, pr, d }; p.y = deckY(p.x + toe.x * .05, p.z + toe.z * .05) + S.ank; return { p, toe, up: V(0, 1, 0), edge: false, pr, d };
  }
}

// Pose chiave lungo un gesto: passa per tutti i punti senza tornare indietro fra l'uno e l'altro (Fritsch e Carlson), ferma ai due capi
export function curva(T, P) {
  const n = T.length, h = [], d = [], m = new Array(n).fill(0); for (let i = 0; i < n - 1; i++) { h[i] = T[i + 1] - T[i]; d[i] = (P[i + 1] - P[i]) / h[i]; }
  for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) { const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i]); }
  return t => { if (t <= T[0]) return P[0]; if (t >= T[n - 1]) return P[n - 1]; let i = 0; while (t > T[i + 1]) i++; const u = (t - T[i]) / h[i], u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * P[i] + (u3 - 2 * u2 + u) * h[i] * m[i] + (3 * u2 - 2 * u3) * P[i + 1] + (u3 - u2) * h[i] * m[i + 1]; };
}
// chiavi: [{ t, h bacino sopra il fondo, dx verso prua, l mezza larghezza dei piedi, p bacino e c busto (inclinazione, rotazione verso l'interno, in avanti), g dove guarda }]
export function gesto(K) { const T = K.map(k => k.t), uno = n => curva(T, K.map(k => k[n] ?? 0)), tre = n => [0, 1, 2].map(i => curva(T, K.map(k => k[n][i]))), H = { h: uno('h'), dx: uno('dx'), l: uno('l') }, V3 = { p: tre('p'), c: tre('c'), g: tre('g') }; return t => { const o = {}; for (const k in H) o[k] = H[k](t); for (const k in V3) o[k] = V3[k].map(f => f(t)); return o; }; }

// Strambata. q: a che punto si e'. 0 seduti o in piedi come sempre; 1 si sgonfia il gennaker, scotta vecchia in alto; 2 chini al centro; 3 sotto il boma che passa; 4 in piedi sul lato nuovo; 5 finita.
// Lo dicono la prua (gradi che mancano alla poppa) e il boma; il corpo ci arriva alla velocita' di una persona. Rotazioni rispetto al lato di partenza: sotto zero e' gia' girato verso quello nuovo
export const STRAMBA = {
  crew: gesto([{ t: 0, h: .74, l: .17, p: [90, 6, 8], c: [90, 8, 14], g: [1, .55, -.35] }, { t: 1, h: .80, dx: .02, l: .19, p: [90, 10, 2], c: [90, 12, -3], g: [1, .75, -.35] }, { t: 2, h: .60, dx: -.17, l: .25, p: [90, 8, 36], c: [90, 4, 68], g: [.8, -.62, .22] }, { t: 3, h: .47, dx: -.13, l: .24, p: [90, -4, 36], c: [90, -8, 72], g: [1, -.40, .10] }, { t: 4, h: .80, dx: .02, l: .19, p: [90, -12, 6], c: [90, -18, 9], g: [1, .55, .35] }, { t: 5, h: .74, l: .17, p: [90, -6, 8], c: [90, -8, 14], g: [1, .4, .3] }]),
  helm: gesto([{ t: 0, h: .74, l: .17, p: [90, 6, 8], c: [90, 8, 14], g: [1, .05, -.2] }, { t: 1, h: .63, dx: -.08, l: .21, p: [90, 22, 22], c: [90, 20, 40], g: [1, .12, -.3] }, { t: 2, h: .62, dx: -.13, l: .23, p: [90, 12, 28], c: [90, 6, 52], g: [1, .05, -.1] }, { t: 3, h: .49, dx: -.13, l: .23, p: [90, -4, 34], c: [90, -8, 69], g: [1, -.12, .05] }, { t: 4, h: .80, dx: .01, l: .20, p: [90, -14, 5], c: [90, -20, 9], g: [1, .10, .15] }, { t: 5, h: .74, l: .17, p: [90, -6, 8], c: [90, -8, 14], g: [1, .05, .2] }]),
};
export class Strambata {
  constructor() { this.via(); }
  via() { this.q = 0; this.v = 0; this.s = 1; this.on = false; this.lato = 0; this.tb = 99; this.m = 0; }
  passo(b, dt) {
    const lb = Math.sign(b.boom) || 1; if (!this.lato) this.lato = lb; if (b.mode !== 'sail') { this.via(); return this; }
    const sB = -lb, a = Math.PI - Math.abs(b.TWA), e = (Math.sign(b.TWA) === sB ? a : -a) / D; // e: gradi che mancano alla poppa, contati dalla parte del boma
    if (lb !== this.lato) { if (Math.abs(b.TWA) > 100 * D && this.on) { this.tb = 0; } this.lato = lb; } else this.tb += dt;
    const poggia = Math.sign(b.TWA) === sB ? Math.sign(b.TWA) * -b.r : 1; // sopra zero se la prua sta andando verso la poppa piena
    if (!this.on) { if (e < 27 && e > -40 && this.tb > 4 && poggia > .12 && Math.abs(b.TWA) > 140 * D) { this.on = true; this.s = sB; this.q = 0; this.tb = 50; } }
    let meta = 0, vel = 2.2; if (this.on) { if (this.tb < 20) meta = this.tb < .28 ? 3 : 4 + smooth(1.6, 2.6, this.tb); else if (Math.abs(b.boom) < 20 * D && b.boomV * lb < -.6) meta = 3; else if (e < 7) meta = 2.4; else if (e < 15) meta = 2; else if (e < 30) meta = 1; else meta = 0; if (this.tb < 20) vel = this.q < 4 ? 2.6 : 1.2; else if (meta === 3) vel = 4; }
    const w = clamp((meta - this.q) * 7, -1.8, vel); this.v += clamp(w - this.v, -14 * dt, 14 * dt); this.q = clamp(this.q + this.v * dt, 0, 5); if (this.on && (this.q > 4.97 || this.q < .02 && meta === 0 && e > 34)) { this.on = false; this.q = 0; this.v = 0; }
    this.m = smooth(0, .7, this.q) * smooth(5, 4.1, this.q); return this;
  }
}

// Drizza del gennaker. Issata: 0 come sta, 1 chino col tronco orizzontale, mano su mano dal petto fin dietro il ginocchio, 2 di nuovo in piedi. Ammainata: 1 chino a mollare lo strozzatore, 2 mezza alzata, 3 recupera tirando fin dietro la schiena, 4 mette a posto le scotte sul fondo, 5 finita
export const DRIZZA = {
  issa: gesto([{ t: 0, h: .62, l: .18, p: [90, 4, 16], c: [90, 6, 34], g: [1, -.2, 0] }, { t: 1, h: .76, dx: -.23, l: .27, p: [90, 0, 52], c: [90, 0, 86], g: [1, -.30, 0] }, { t: 2, h: .78, dx: 0, l: .20, p: [90, 4, 6], c: [90, 6, 8], g: [1, .75, -.30] }]),
  ammaina: gesto([{ t: 0, h: .70, l: .18, p: [90, 4, 10], c: [90, 6, 20], g: [1, -.2, 0] }, { t: 1, h: .62, dx: -.12, l: .27, p: [90, 2, 46], c: [90, 2, 88], g: [.7, -.9, 0] }, { t: 2, h: .74, dx: -.10, l: .27, p: [90, 0, 28], c: [90, 0, 50], g: [1, .25, -.2] }, { t: 3, h: .73, dx: -.19, l: .27, p: [90, 0, 42], c: [90, 0, 72], g: [1, -.05, -.1] }, { t: 4, h: .47, dx: -.10, l: .24, p: [90, -4, 36], c: [90, -8, 72], g: [.6, -.95, .1] }, { t: 5, h: .55, l: .17, p: [90, 4, 22], c: [90, 6, 40], g: [1, 0, 0] }]),
};
export class Drizza {
  constructor() { this.via(); }
  via() { this.che = null; this.q = this.v = this.m = this.t = this.fine = this.ph = 0; }
  // puo: il prodiere e' in barca con le mani libere
  passo(b, dt, puo) {
    const su = b.cmd.gen_up, lavora = puo && (su ? b.hoist < .98 : b.hoist > .01), che = su ? 'issa' : 'ammaina'; if (lavora && this.che !== che) { const a = !!this.che; this.che = che; this.t = a ? .7 : 0; this.fine = 0; if (a) this.q = su ? 1 : 3; }
    if (!this.che) { this.m = 0; return this; } this.t += dt; if (!lavora) this.fine += dt; else this.fine = 0; const I = this.che === 'issa', F = I ? 2 : 5, meta = I ? (lavora ? 1 : 2) : lavora ? (this.t < .42 ? 1 : this.t < .66 ? 2 : 3) : this.fine < .55 ? 4 : 5;
    const w = clamp((meta - this.q) * 8, -3, I && !lavora ? 2.4 : 3.4); this.v += clamp(w - this.v, -20 * dt, 20 * dt); this.q = clamp(this.q + this.v * dt, 0, F); this.m = smooth(0, .55, this.q) * smooth(F, F - .8, this.q); this.tira = I ? (lavora && this.q > .55 ? 1 : 0) : lavora && this.q > 2.2 ? 1 : 0; if (this.tira) this.ph += dt * (I ? 1.2 : 1.08); if (this.q > F - .02 && !lavora) this.via(); return this;
  }
}
