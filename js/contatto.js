// Chi tocca l'acqua, dove e quanto. Una lista sola: la leggono onde, schiuma, spruzzi e suono, cosi' vanno sempre d'accordo.
// Legge la fisica e non la cambia mai. Niente grafica: le prove girano con Node (test/contatto.test.mjs).
import { clamp, lerp, smooth } from './wind.js';
import { FETTE, GAL, P as BARCA } from './physics.js';
import { LEGGI, savitsky, taglia as sezione } from './carena.js';
import { ricava } from './scheda.js';
import { S49 } from './barche/49er.js';
import { disegno } from './disegni.js';
const G = 9.81, RW = 1000, D = Math.PI / 180;

// Una barca nuova e' una riga nuova. Sezioni da poppa a prua a passo costante: chiglia, spigolo e falchetta sono il contorno che taglia il pelo dell'acqua.
// lun: quanto le sezioni del 29er sono piu' lunghe delle sue, per confrontare i newton di una con quelli dell'altra. carico: quanti newton regge ogni sezione. pale: quello che resta immerso anche quando lo scafo salta. kg: quanto pesa la barca coricata, senza equipaggio
// ala: se ne ha, [da x, a x, a che distanza dalla mezzeria comincia, quota li', quanto sale per metro, bordo]: tocca quando la barca sbanda, e ferma gli spruzzi che le arrivano da sotto
// armo: albero, vele, boma, in coordinate della barca (x prua, y alto, z dritta). Ogni vela e' fatta di strisce orizzontali: quota, mezza altezza, inferitura e balumina
export const SCAFI = {
  '29er': {
    n: FETTE.n, passo: FETTE.d, lun: 1, x0: FETTE.x0, poppa: -2.15, prua: 2.30,
    chiglia: FETTE.k, spigolo: FETTE.l, largo: FETTE.w, alto: FETTE.g, fondo: FETTE.p, massa: GAL.ca, // fondo: pendenza del fondo; massa: quanta acqua si muove con lo scafo
    pale: [{ tipo: 'deriva', x: -.04, corda: .30, giu: b => .12 + .43 * b.der }, { tipo: 'timone', x: -2.42, corda: .22, giu: b => (b.noRud ? 0 : .45) }],
    carico: carico29, kg: BARCA.mBoat, armo: { albero: [.45, 1.6, 2.75, 3.9, 5.05, 6.3], x: BARCA.alb, boma: { y: 1.28, l: 2.3 }, bordo: [-1.9, .46, .87, .35, .47, .79], deriva: b => .15 + .80 * b.der, vele: vele29 }
  }
};
// strisce di vela: randa (4), fiocco (2), gennaker (3). a: inferitura, b: balumina, h: mezza altezza; si: c'e'
const RAN = [[.125, 2.13], [.375, 1.80], [.625, 1.36], [.875, .77]], FIO = [[.25, 1.22], [.72, .46]], GEN = [.17, .5, .82];
function vele29(b, f) {
  const s = Math.sign(b.boom) || 1, sj = Math.sign(b.jibA) || 1; RAN.forEach(([v, c], i) => { const y = 1.3 + 5.2 * v, a = b.boom + s * (b.twist || 0) * v, x = BARCA.alb(y); f(i, x, y, 0, x - c * Math.cos(a), y, c * Math.sin(a), .65, true); });
  FIO.forEach(([v, c], i) => { const y = .55 + 4.04 * v, a = b.jibA + sj * .12 * v, x = lerp(2.105, .10, v); f(4 + i, x, y, 0, x - c * Math.cos(a), y, c * Math.sin(a), i ? .95 : 1.0, true); });
  const su = b.hoist > .5 && b.mode === 'sail', A = b.genA, g = b.genSide; /* a barca coricata il gennaker galleggia: vedi sciolte */ GEN.forEach((v, i) => { const y = .55 + 4.9 * v, r = Math.pow(v, 1.12), x = lerp(3.85, .14, v); f(6 + i, x, y, 0, lerp(3.85 - 3.75 * Math.cos(A), .14, r), lerp(.95, 5.46, r), g * 3.75 * Math.sin(A) * (1 - r), .80, su); });
}

// Le formule sono quelle di galleggia() in physics.js, rifatte da fuori: galleggiamento piu' la parte dovuta alla corsa.
// d: immersione, V: quanto in fretta l'acqua sale contro il fondo, ur: velocita' dell'acqua lungo lo scafo. Scrive in o: B (peso retto da ferma) e L (corsa e urto)
const AF = FETTE.l.map(l => 2 * l * FETTE.d), BF = FETTE.l.map((l, i) => 2.6 * (FETTE.w[i] - l) * FETTE.d);
function carico29(i, d, V, ur, u, o) {
  const q = d < GAL.su ? d / GAL.su : 1, ar = d < .0376 ? AF[i] * d * d * 13.3 : AF[i] * (d - .0188) + (d > .1 ? BF[i] * (d - .1) * (d - .1) : 0); let B = RW * G * ar;
  if (i < 2) B *= 1 - (i ? .25 : .5) * smooth(2.5, 5, u); // allo specchio di poppa l'acqua si stacca
  let c = RW * AF[i] * q * (.5 * GAL.cl * FETTE.r[i] * Math.abs(ur) + GAL.cw + .5 * GAL.cd * Math.abs(V)); if (V < 0) c *= lerp(1, GAL.cs, smooth(2.5, 5.5, u));
  const L = Math.max(-B, c * V); o.B = B; o.L = L; o.q = q; return o;
}

// Una barca che corre sta seduta sulla propria onda: sotto di lei l'acqua pende all'indietro (js/carena.js). Di quanto, per ogni velocita', in radianti
function seduta(H) {
  const W = H.T, Q = LEGGI, w = H.m0 * G, T = []; for (let u = 0; u <= 14; u += .25) { const Fn = u / Math.sqrt(G * H.L), pl = smooth(Q.plana[0], Q.plana[1], Fn), j = clamp((u - W.u0) / W.du, 0, W.r.length - 1.001), i = Math.floor(j); let k = 0; while (k < Q.froude.length - 2 && Q.froude[k + 1] < Fn) k++; const c = lerp(Q.giusta[k], Q.giusta[k + 1], clamp((Fn - Q.froude[k]) / (Q.froude[k + 1] - Q.froude[k]), 0, 1)); T.push(Q.siede * ((1 - pl) * lerp(W.r[i], W.r[i + 1], j - i) * smooth(0, W.u0, u) * (H.tara ? lerp(1, H.tara.gobba, smooth(.36, .56, Fn)) : 1) * c / w + (pl > 0 ? pl * Math.tan(savitsky(w, u, -.3 - H.C.xp, H.C.piana, H.L)) : 0))); }
  return u => { const q = clamp(Math.abs(u) / .25, 0, T.length - 1.001), i = Math.floor(q); return lerp(T[i], T[i + 1], q - i); };
}
// Una barca con lo scafo a formule (js/moto.js) si descrive da sola: sezioni, pale e quanto regge ognuna vengono dalla scheda della fisica, le vele dal disegno. Le stesse leggi di js/carena.js, sezione per sezione
function daScheda(S, piu) {
  const K = ricava(S), F = K.fette, C = K.H.C, Z = disegno(S.id), dv = S.pale.find(p => p.che === 'deriva'), tm = S.pale.find(p => p.che === 'timone'), H = Z.SAILTOP - Z.BOOM - .02, L = S.boma.L, PD = .02, spi = [], zs = [];
  // di ogni sezione vera, dalla chiglia in su ogni due centimetri: metri quadri immersi e larghezza al pelo dell'acqua. Lo spigolo e' il punto dove il fondo finisce e comincia il fianco
  const tav = C.P.map((P, i) => { let m = -9; for (let j = 1; j < C.m[i] / 2; j++) { const y = P[j * 2], z = P[j * 2 + 1], e = y - .9 * (z - C.k[i]); if (e > m) { m = e; spi[i] = y; zs[i] = z; } } const a = [], b = []; for (let d = 0; d <= C.g[i] - C.k[i] + .10; d += PD) { const r = sezione(P, C.L[i], C.m[i], 0, 1, C.k[i] + d); a.push(r.a); b.push(r.b); } return { a, b }; });
  const carico = (i, d, V, ur, u, o, sola) => {
    const T = tav[i], q = Math.min(d / PD, T.a.length - 1.001), j = Math.floor(q), m = lerp(T.b[j], T.b[j + 1], q - j); let B = RW * G * F.d * lerp(T.a[j], T.a[j + 1], q - j); if (i < 2) B *= 1 - (i ? .2 : .4) * smooth(2.5, 5, u); // m: larghezza al pelo dell'acqua
    const s = RW * m * F.d, kl = .5 * LEGGI.cl * F.r[i] * Math.abs(ur) * (V < 0 ? lerp(1, LEGGI.cs, smooth(2.5, 5.5, u)) : 1); o.B = B; o.L = Math.max(-B, s * ((kl + .5 * LEGGI.cd * Math.abs(V)) * V + LEGGI.cw * Math.sqrt(G * m) * sola)); o.q = Math.min(1, d / .05); o.P = .6 * B * smooth(LEGGI.plana[0], LEGGI.plana[1], u / Math.sqrt(G * K.H.L)); return o; }; // sola: quanto la fetta batte da se', tolta la corsa. P: a chi plana il peso lo regge la corsa, e quell'acqua scappa di lato; nella fisica resta scritto nell'immersione
  const RAN = [.125, .375, .625, .875], FIO = [.25, .72], GEN = [.17, .5, .82], J = Z.fiocco, Q = Z.gen, X = Z.palo.fuori, giuG = L * 1.8; // quanto la bugna del gennaker sta dietro la mura
  const vele = (b, f) => { const s = Math.sign(b.boom) || 1, sj = Math.sign(b.jibA) || 1; RAN.forEach((v, i) => { const y = Z.BOOM + H * v, a = b.boom + s * (b.twist || 0) * v, x = S.alb(y), c = Z.randa.corda(v); f(i, x, y, 0, x - c * Math.cos(a), y, c * Math.sin(a), H / 8, true); });
    FIO.forEach((v, i) => { const y = lerp(J.y0, J.y1, v), a = b.jibA + sj * .12 * v, x = lerp(J.x0, Z.mastX(J.y1) + J.dx, v), c = J.corda(v); f(4 + i, x, y, 0, x - c * Math.cos(a), y, c * Math.sin(a), (J.y1 - J.y0) / 4, true); });
    const su = b.hoist > .5 && b.mode === 'sail', A = b.genA, g = b.genSide, xt = Z.mastX(Z.HEADGEN) + Q.testa; GEN.forEach((v, i) => { const y = lerp(Q.y0, Z.HEADGEN, v), r = Math.pow(v, 1.12), x = S.gx(y); f(6 + i, x, y, 0, lerp(X - giuG * Math.cos(A), xt, r), lerp(Q.bugna[0], Z.HEADGEN, r), g * giuG * Math.sin(A) * (1 - r), (Z.HEADGEN - Q.y0) / 6, su); }); };
  return { n: F.n, passo: F.d, lun: FETTE.d / F.d, x0: F.x0, poppa: F.x0 - F.d / 2, prua: F.x0 + (F.n - .5) * F.d, chiglia: F.k, spigolo: spi, zs, largo: F.w, alto: F.g, fondo: F.p, massa: LEGGI.ca, carico, siede: seduta(K.H), xg: S.xg, kg: S.mBoat,
    pale: [{ tipo: 'deriva', x: dv.x, corda: dv.c, giu: b => .15 + .50 * b.der }, { tipo: 'timone', x: tm.x, corda: tm.c, giu: b => (b.noRud ? 0 : .5) }], ...piu, armo: { albero: [.45, .22, .43, .64, .82, .985].map((q, i) => (i ? q * Z.SAILTOP : q)), x: S.alb, boma: { y: S.boma.z, l: L }, lama: dv.x, deriva: b => .35 + .80 * b.der, vele, ...piu.armo } };
}
SCAFI['49er'] = daScheda(S49, { ala: [-2.47, .08, .872, .405, .287, 1.44], armo: { bordo: [-2.42, .555, 1.43, -.10, .53, 1.12] } });

const FERMO = { y: 0, p: 0, r: 0 }, O = { B: 0, L: 0, q: 0, P: 0 }, W0 = { h: 0, sx: 0, sy: 0 }, W8 = new Float64Array(8), W4 = new Float64Array(4);
// La parte di una sezione che sta sotto il pelo dell'acqua, a qualunque sbandamento. h: quota dell'acqua rispetto al centro della sezione, sy: sua pendenza di lato. Scrive in o: area, da dove (a) a dove (b) l'acqua la taglia, quanto e' profonda
const PO = new Float64Array(12);
function taglia(F, zs, i, sf, cf, ct, h, sy, o) {
  const k = F.chiglia[i], l = F.spigolo[i], w = F.largo[i], g = F.alto[i], q = zs[i]; PO[0] = k; PO[1] = 0; PO[2] = q; PO[3] = l; PO[4] = g; PO[5] = w; PO[6] = g - .12; PO[7] = 0; PO[8] = g; PO[9] = -w; PO[10] = q; PO[11] = -l; let S = 0, a = 9, b = -9, giu = 0, x0 = 0, d0 = 0, xp = 0, dp = 0, n = 0; o.S = o.a = o.b = o.giu = 0;
  const metti = (x, d) => { if (!n++) { x0 = x; d0 = d; } else S += xp * d - x * dp; xp = x; dp = d; if (d > giu) giu = d; }; // x di lato, d quanto e' sotto
  for (let j = 0; j < 6; j++) { const y1 = PO[j * 2], z1 = PO[j * 2 + 1], m = (j + 1) % 6 * 2, y2 = PO[m], z2 = PO[m + 1], e1 = y1 * sf + z1 * cf, e2 = y2 * sf + z2 * cf, d1 = h + sy * e1 - ct * (y1 * cf - z1 * sf), d2 = h + sy * e2 - ct * (y2 * cf - z2 * sf); if (d1 > 0) metti(e1, d1); if (d1 > 0 !== d2 > 0) { const e = lerp(e1, e2, d1 / (d1 - d2)); metti(e, 0); if (e < a) a = e; if (e > b) b = e; } }
  if (n < 3) return; S += xp * d0 - x0 * dp; o.S = Math.abs(S) / 2; o.a = a < 9 ? a : 0; o.b = b > -9 ? b : 0; o.giu = giu;
}
// una zona di contatto. lato: -1 sinistra, 1 dritta. Posizioni nel mondo (x est, y nord, q quota), forze in newton
const tocco = (tipo, i, lato) => ({
  tipo, i, lato, k: 0, // k: quanto tocca, 0..1
  x: 0, y: 0, q: 0, // centro della zona bagnata, e quota dell'acqua li'
  bx: 0, by: 0, bq: 0, nx: 0, ny: 0, // dove l'acqua si stacca dallo scafo, e verso che parte
  lun: 0, lar: 0, imm: 0, // lunghezza e larghezza della zona, immersione, metri
  N: 0, din: 0, colpo: 0, serbo: 0, // newton in tutto; quelli dovuti a corsa e urto; newton per secondo dell'acqua messa in moto rientrando, e quanti chi muove le onde deve ancora usare
  ur: 0, cad: 0, botta: 0 // velocita' dell'acqua lungo lo scafo; quanto in fretta la sezione affonda; a che velocita' ha picchiato, che si spegne in un decimo o due. m/s
});

// Quello che non e' scafo: corpi, albero, vele, boma, deriva. Un pezzo e' un segmento da un capo all'altro. Le grandezze hanno gli stessi nomi delle sezioni di scafo, cosi' onde, schiuma, spruzzi e suono li leggono allo stesso modo.
// r: raggio; m: chili d'acqua che mette in moto per metro (per le vele: metri d'acqua sotto la tela); v: metri cubi per metro; w: mezza larghezza. tela: conta solo il moto di piatto
const pezzo = (tipo, i, r, m, v, w = r, tela = false) => ({
  ...tocco(tipo, i, 0), r, m, v, w, tela, ax: 0, ay: 0, z: 0, // mezza lunghezza della parte bagnata; quota del pezzo
  vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, ia: 0, ib: 0, umido: 0, calcio: 0, q0: 0, V: 0, ha: 0, hb: 0, vera: false, tx: 0, ty: 0, tz: 1, P: new Float64Array(6) // tx, ty, tz: da che parte e' larga la tela; velocita' nel mondo e rispetto all'acqua; immersione dei due capi; quanto e' ancora bagnato; watt che butta in su chi sale svelto appena sotto il pelo dell'acqua e lo rompe da sotto; capi
});
const SVELTO = 14; // m/s: oltre non e' un moto, e' una posa cambiata di colpo

// Quanto del pezzo e' sotto, dove, e come si muove rispetto all'acqua (ux, uy: quella che corre li'). A e B i due capi, ha e hb la quota dell'acqua sopra di loro. vel: velocita' gia' note dei due capi, altrimenti si ricavano da dove stavano prima. n: la normale della tela
export function bagna(z, xa, ya, za, xb, yb, zb, ha, hb, dt, ux, uy, vel, n) {
  const P = z.P, r = z.r, ia = ha + r - za, ib = hb + r - zb, L = Math.max(r, Math.hypot(xb - xa, yb - ya, zb - za)); let prima = z.vera && dt > 0, s0 = 0, s1 = 1; if (ia <= 0 && ib <= 0) s1 = 0; else if (ia <= 0) s0 = ia / (ia - ib); else if (ib <= 0) s1 = ia / (ia - ib);
  const pa = Math.max(0, ia), pb = Math.max(0, ib), lun = s1 - s0, im = (pa + pb) / 2, s = lun > 0 ? s0 + lun * (pa + 2 * pb) / (3 * (pa + pb)) : ia > ib ? 0 : 1, q = z.tela ? lun : lun * Math.min(1, im / (2 * r)), f = 1 - s; // s: il centro della parte bagnata, o il capo piu' vicino all'acqua
  let vx = 0, vy = 0, vz = 0, giu = 0; if (prima) { const g = 1 / dt; if (vel) { vx = vel[0] * f + vel[3] * s; vy = vel[1] * f + vel[4] * s; vz = vel[2] * f + vel[5] * s; } else { vx = ((xa - P[0]) * f + (xb - P[3]) * s) * g; vy = ((ya - P[1]) * f + (yb - P[4]) * s) * g; vz = ((za - P[2]) * f + (zb - P[5]) * s) * g; } giu = ((ha - z.ha) * f + (hb - z.hb) * s) * g - vz; if (vx * vx + vy * vy + vz * vz > SVELTO * SVELTO) { vx = vy = vz = giu = 0; prima = false; } }
  P[0] = xa; P[1] = ya; P[2] = za; P[3] = xb; P[4] = yb; P[5] = zb; z.ia = ia; z.ib = ib; z.ha = ha; z.hb = hb; z.vera = true; z.x = xa * f + xb * s; z.y = ya * f + yb * s; z.z = za * f + zb * s; z.q = ha * f + hb * s; z.vx = vx; z.vy = vy; z.vz = vz;
  const rx = z.rx = vx - ux, ry = z.ry = vy - uy, ur = z.ur = Math.hypot(rx, ry), m = lun > 0 ? lun / 2 : .5; z.ax = (xb - xa) * m; z.ay = (yb - ya) * m; z.lun = L * lun; z.lar = 2 * z.w; z.imm = im; z.k = q; z.N = z.din = z.colpo = z.calcio = 0; z.botta *= Math.exp(-dt / .11);
  const sopra = Math.exp(-Math.max(0, im - 2 * r) / .35); // quello che si muove in profondita' non arriva in superficie
  if (z.tela) { const vn = rx * n[0] + ry * n[1] - giu * n[2], c = z.cad = -vn * n[2], S = 2 * z.w * L * lun, dS = 2 * z.w * L * (q - z.q0); if (prima) { if (dS > 0 && c > .2) z.colpo = RW * z.m * dS * c; z.N = q > 0 ? clamp(600 * S * Math.abs(vn) * c, -900 * S, 1800 * S) * sopra : 0; z.din = Math.abs(z.N); } }
  else { z.cad = giu; const V1 = z.v * L * q; z.V = prima ? z.V + (V1 - z.V) * (1 - Math.exp(-dt / .7)) : V1; // chi galleggia fermo non scava una buca: conta solo l'acqua che sposta muovendosi
    if (q > 0 && prima) { if (q > z.q0 && giu > .3) z.colpo = z.m * L * (q - z.q0) * giu; if (giu < -.6 && q > .9) z.calcio = 1000 * r * L * Math.min(60, -giu * giu * giu) * Math.exp(-Math.max(0, im - 2 * r) / .10); const c = ur > .05 && L > .01 ? Math.abs((xb - xa) * rx + (yb - ya) * ry) / (L * ur) : 0, S = 2 * r * L * q, g = clamp(giu, -4.5, 4.5); /* oltre, attorno a chi cade l'acqua si stacca e non viene spinta di piu' */ z.din = 500 * ur * ur * (S * Math.sqrt(Math.max(0, 1 - c * c)) + 3.1 * r * r * q * c); z.N = (RW * G * (V1 - z.V) + 120 * S * Math.min(ur * ur, 40) + 550 * S * g * Math.abs(g)) * sopra; } }
  if (z.colpo > 0) { z.serbo += z.colpo; z.botta = Math.max(z.botta, z.cad); } z.q0 = q; z.umido = q > .02 ? Math.max(z.umido * Math.exp(-dt / 9), Math.min(1, z.tela ? lun : q * 3)) : z.umido * Math.exp(-dt / (z.tela ? 3.6 : 2.8)); return z;
}
// i dodici pezzi di un corpo, fra i quindici punti che da' sailor3d.js (punti): bacino, collo, testa, spalle, gomiti, mani, ginocchia, caviglie, punte dei piedi. Insieme fanno settantacinque chili
export const MEMBRA = [[0, 1, .155], [2, 2, .105], [3, 5, .052], [4, 6, .052], [5, 7, .044], [6, 8, .044], [0, 9, .085], [0, 10, .085], [9, 11, .058], [10, 12, .058], [11, 13, .046], [12, 14, .046]];

export class Contatto {
  constructor(forma = '29er') {
    const F = this.F = SCAFI[forma]; this.Z = disegno(forma); this.t = null; this.scafo = []; for (let i = 0; i < F.n; i++) for (const s of [-1, 1]) this.scafo.push(tocco('scafo', i, s)); this.pale = F.pale.map((p, i) => tocco(p.tipo, i, 0)); this.lista = [...this.scafo, ...this.pale];
    this.A = new Float64Array(F.n * 8); this.E = new Float64Array(F.n * 4); this.Q = new Float64Array(F.n); this.d = new Float64Array(F.n); this.zs = F.zs || F.chiglia.map((k, i) => k + Math.min(.13, (F.alto[i] - k) * .34));
    const T = Math.PI, R = F.armo; this.corpi = [0, 1].map(chi => MEMBRA.map(([, , r], i) => Object.assign(pezzo('corpo', i, r, 1000 * T * r * r, T * r * r, r + .03), { chi }))); // peso dell'acqua spostata = peso del corpo: si galleggia
    this.albero = R ? R.albero.slice(1).map((y, i) => pezzo('albero', i, .034, 16, .0036, .10)) : []; this.vele = R ? Array.from({ length: 9 }, (_, i) => pezzo('vela', i, .02, i < 6 ? .11 : .08, 0, .6, true)) : []; this.boma = R ? [0, 1].map(i => pezzo('boma', i, .045, 9, .0063, .09)) : []; this.lama = pezzo('deriva', 0, .02, 10, 0, .10); this.bordi = R ? [0, 1].map(i => pezzo('bordo', i, .03, 14, .0028, .10)) : []; this.ali = F.ala ? [0, 1].map(i => pezzo('ala', i, .03, .16, 0, .28, true)) : []; // ali: la tavola larga che batte di piatto quando la barca si corica // albero e boma: sartie, drizze e tela attorno si portano dietro piu' acqua del tubo da solo
    this.telo = R ? Array.from({ length: 6 }, (_, i) => pezzo('vela', 9 + i, .02, .05, 0, .6, true)) : []; this.randa = this.vele.slice(0, 4); this.fiocco = this.vele.slice(4, 6); // telo: il gennaker quando galleggia, a riquadri
    this.fermi = [...this.boma, ...this.bordi, ...this.ali, this.lama]; this.armo = [...this.albero, ...this.vele, ...this.fermi]; this.tutti = [...this.corpi[0], ...this.corpi[1], ...this.armo, ...this.telo]; this.vivi = []; this.M = new Float64Array(12); this.bp = new Float64Array(F.n); this.po = new Float64Array(48); this.taglio = { S: 0, e: 0, a: 0, b: 0, giu: 0 }; this.azzera();
  }
  azzera() { this.Q.fill(1); this.t = this.boma0 = null; this.rotto = false; for (const z of this.tutti) this.spegni(z); this.vivi.length = 0; this.bp.fill(0); this.zO = null; this.vO = 0; this.tonfo = this.tira = 0; for (const c of this.lista) c.k = c.N = c.din = c.colpo = c.serbo = c.botta = 0; this.bagnato = 1; this.peso = this.din = this.colpo = 0; this.stacco = this.F.prua; this.coda = this.F.poppa; this.aria = 0; this.vx = this.vy = this.u = 0; this.fx = 0; this.fy = 1; }
  spegni(z) { z.vera = false; z.k = z.N = z.din = z.colpo = z.calcio = z.serbo = z.botta = z.umido = z.q0 = z.V = z.ur = 0; }
  // b: una barca della fisica; waves: le sue onde. posa: di quanto la barca disegnata si scosta da quella della fisica (boat3d: assetto). pelo(x, y): quota in piu' delle increspature disegnate
  leggi(b, waves, posa, pelo) {
    this.vivi.length = 0; this.tonfo = this.tira = 0; const F = this.F, n = F.n, A = this.A, E = this.E, P = posa || FERMO, dt = this.t === null ? 0 : clamp(b.t - this.t, 0, .1); if (this.t !== null && (b.t < this.t - 1e-6 || b.t - this.t > .5)) { this.azzera(); return this.leggi(b, waves, posa, pelo); } this.t = b.t; this.waves = waves; this.b = b; this.dt = dt;
    const sp = Math.sin(b.psi), cp = Math.cos(b.psi), vela = b.mode === 'sail'; if (waves) waves.fila(b.x + sp * F.x0, b.y + cp * F.x0, b.t, sp, cp, F.passo, n, A, E); else A.fill(0);
    this.posa(b, P, dt); if (!vela) { this.vx = b.u * sp + b.v * cp * Math.cos(b.phi); this.vy = b.u * cp - b.v * sp * Math.cos(b.phi); this.u = b.u; this.fx = sp; this.fy = cp; this.coricata(b, dt, pelo); this.attrezzi(b, dt); return this; }
    const st = Math.sin(b.pitch), ct = Math.cos(b.pitch), pv = b.pitch + P.p, sv = Math.sin(pv), cv = Math.cos(pv), fi = b.phi + P.r, sf = Math.sin(fi), cf = Math.cos(fi), u = b.u;
    const tw = F.siede ? F.siede(u) : 0, sw = st - tw; this.vx = b.u * sp + b.v * cp; this.vy = b.u * cp - b.v * sp; this.u = u; this.fx = sp; this.fy = cp; let bag = 0, SL = 0, peso = 0, din = 0, colpo = 0, davanti = -9, dietro = 9, prima = null, ult = -1;
    for (let i = 0; i < n; i++) {
      const k = i * 8, X = F.x0 + i * F.passo, x = X * ct, l = F.spigolo[i], s = this.scafo[i * 2], r = this.scafo[i * 2 + 1], cx = b.x + sp * x, cy = b.y + cp * x, hw = A[k] + (pelo ? pelo(cx, cy) : 0), sy = A[k + 2]; SL += l;
      const d = this.d[i] = A[k] - b.heave - X * st - F.chiglia[i] * ct + (tw ? tw * (X - F.xg) : 0), ur = u - A[k + 3], V = ur * (sw + F.fondo[i]) + A[k + 5] - b.heaveV - x * b.pitchV;
      const V0 = Math.max(V, s.cad); s.k = r.k = s.N = r.N = s.din = r.din = s.colpo = r.colpo = s.imm = r.imm = s.lar = r.lar = 0; s.cad = r.cad = V; s.botta = r.botta = s.botta * Math.exp(-dt / .11); s.ur = r.ur = ur; s.lun = r.lun = F.passo;
      O.P = 0; if (d > 0) F.carico(i, d, V, ur, u, O, V - ur * (sw + F.fondo[i])); else O.B = O.L = O.q = 0;
      // l'acqua che una sezione deve mettere in moto quando rientra: e' il colpo dell'atterraggio
      const J = O.q > this.Q[i] ? F.massa * RW * Math.PI / 2 * l * l * F.passo * (O.q - this.Q[i]) * Math.max(0, V) : 0; if (O.q > .02 && this.Q[i] <= .02 && dt > 0) s.botta = r.botta = Math.max(s.botta, V0); this.Q[i] = O.q;
      if (O.q > 0) { if (dietro > 8) dietro = prima === null ? F.poppa : X - F.passo * clamp(d / (d - prima), 0, 1); davanti = i === n - 1 ? X + (F.prua - X) * smooth(0, .12, d) : X; ult = i; } else if (ult === i - 1 && prima !== null) davanti += F.passo * clamp(prima / (prima - d), 0, 1); prima = d;
      bag += l * O.q; if (!(O.q > 0)) continue; const DI = Math.max(0, O.L) + O.P; peso += O.B + O.L; din += DI; colpo += J;
      // dove il pelo dell'acqua taglia il contorno, da una parte e dall'altra, con lo sbandamento vero
      const H0 = b.heave + P.y + X * sv - hw, alt = (y, z) => H0 + cv * (y * cf - z * sf) - sy * (z * cf + y * sf), hk = alt(F.chiglia[i], 0); let qs = 0, qr = 0;
      for (const c of [s, r]) {
        const g = c.lato, hs = alt(this.zs[i], g * l), hg = alt(F.alto[i], g * F.largo[i]); let a = 0, e = 0, fu = Math.min(hk, hs); // a, e: dove comincia e dove finisce la parte bagnata, in larghezza sulla barca; fu: il punto piu' fondo
        if (fu < 0) { if (hs < 0) { e = hg >= 0 ? lerp(l, F.largo[i], hs / (hs - hg)) : F.largo[i]; a = hk >= 0 ? l * hk / (hk - hs) : 0; } else e = l * hk / (hk - hs); }
        const ye = e <= l ? lerp(F.chiglia[i], this.zs[i], e / l) : lerp(this.zs[i], F.alto[i], (e - l) / Math.max(.001, F.largo[i] - l)), ze = g * e * cf + ye * sf, zm = g * (a + e) / 2 * cf + F.chiglia[i] * sf;
        c.lar = Math.max(0, e - a) * cf; c.imm = Math.max(0, -fu); c.x = cx + cp * zm; c.y = cy - sp * zm; c.q = hw + sy * zm; c.bx = cx + cp * ze; c.by = cy - sp * ze; c.bq = hw + sy * ze; c.nx = cp * g; c.ny = -sp * g; c.k = O.q * smooth(0, .02, c.imm); if (g < 0) qs = c.lar * c.imm; else qr = c.lar * c.imm; }
      const S = qs + qr, ps = S > 1e-6 ? qs / S : .5; s.N = (O.B + O.L) * ps; r.N = (O.B + O.L) * (1 - ps); s.din = DI * ps; r.din = DI * (1 - ps); s.colpo = J * ps; r.colpo = J * (1 - ps); s.serbo += s.colpo; r.serbo += r.colpo; }
    this.bagnato = bag / SL; this.peso = peso; this.din = din; this.colpo = colpo; this.dt = dt; this.stacco = davanti > -8 ? Math.min(F.prua, davanti) : this.stacco; this.coda = dietro < 8 ? dietro : this.coda; this.aria = bag < .02 * SL ? this.aria + dt : 0;
    for (let j = 0; j < this.pale.length; j++) { const c = this.pale[j], p = F.pale[j], X = p.x, x = X * ct, m = clamp(Math.round((X - F.x0) / F.passo), 0, n - 1) * 8, hw = A[m] + A[m + 1] * (X - F.x0 - F.passo * m / 8), giu = p.giu(b), pt = b.heave + X * st, imm = hw - (pt - giu * cf); // immersione della punta
      c.x = c.bx = b.x + sp * x; c.y = c.by = b.y + cp * x; c.q = c.bq = hw; c.nx = cp; c.ny = -sp; c.lun = p.corda; c.lar = .03; c.imm = clamp(imm, 0, giu + .3); c.k = giu > 0 ? smooth(0, .08, imm) : 0; c.ur = u - A[m + 3]; c.N = 0; c.cad = 0; }
    this.attrezzi(b, dt); return this;
  }
  // dove sta la barca che si disegna: gli stessi tre giri della radice in boat3d.js. M porta un punto della barca nel mondo (est, nord, quota)
  posa(b, P, dt) {
    const M = this.M, sp = Math.sin(b.psi), cp = Math.cos(b.psi), f = b.phi + P.r, t = (b.pitch + P.p) * Math.cos(b.phi), sf = Math.sin(f), cf = Math.cos(f), st = Math.sin(t), ct = Math.cos(t), a = Math.abs(b.phi), su = b.mode === 'sail' ? 0 : this.Z.galla(Math.abs(b.phi)); this.sf = sf; this.cf = cf; this.st = st; this.ct = ct;
    M[0] = sp * ct; M[1] = -sp * st * cf + cp * sf; M[2] = sp * st * sf + cp * cf; M[3] = b.x; M[4] = cp * ct; M[5] = -cp * st * cf - sp * sf; M[6] = cp * st * sf - sp * cf; M[7] = b.y; M[8] = st; M[9] = ct * cf; M[10] = -ct * sf; M[11] = b.heave + P.y + su; if (dt > 0) { const v = this.zO === null ? 0 : clamp((M[11] - this.zO) / dt, -4, 4); this.vO += (v - this.vO) * Math.min(1, dt / .05); } this.zO = M[11];
  }
  nel(x, y, z, o, k) { const M = this.M; o[k] = M[0] * x + M[1] * y + M[2] * z + M[3]; o[k + 1] = M[4] * x + M[5] * y + M[6] * z + M[7]; o[k + 2] = M[8] * x + M[9] * y + M[10] * z + M[11]; }
  // quanto corre un punto fermo sulla barca che rotola e gira. w: quanto in fretta gira col boma attorno all'albero, a: quanto l'albero e' avanti
  corre(x, y, z, o, k, w = 0, a = 0) { const M = this.M, p = this.b.p, r = this.b.r, X = M[0] * x + M[1] * y + M[2] * z, Y = M[4] * x + M[5] * y + M[6] * z, bx = z * w, bz = (a - x) * w; o[k] = this.vx + p * (y * M[2] - z * M[1]) + r * Y + M[0] * bx + M[2] * bz; o[k + 1] = this.vy + p * (y * M[6] - z * M[5]) - r * X + M[4] * bx + M[6] * bz; o[k + 2] = this.vO + p * (y * M[10] - z * M[9]) + M[8] * bx + M[10] * bz; }
  // l'acqua attorno alla barca come un piano: basta per sapere dove ricadono gli spruzzi delle altre
  piano = (x, y) => { const F = this.F, A = this.A, dx = x - this.b.x, dy = y - this.b.y, a = dx * this.fx + dy * this.fy, l = dx * this.fy - dy * this.fx, i = clamp(Math.round((a - F.x0) / F.passo), 0, F.n - 1), k = i * 8; return A[k] + A[k + 1] * (a - F.x0 - i * F.passo) + A[k + 2] * l; };
  // L'acqua che sale contro la pancia dell'ala ci sbatte ed esce di lato, non le passa attraverso. P e V: posizione e velocita' in una lista, da j, nell'ordine del disegno (est, quota, -nord). Torna true se l'ha presa, e le cambia
  sotto(P, V, j) {
    const A = this.F.ala, M = this.M; if (!A || !this.b || this.b.mode !== 'sail') return false; const dx = P[j] - M[3], dy = -P[j + 2] - M[7], dq = P[j + 1] - M[11]; if (dx * dx + dy * dy > 9 || dq > 2) return false; const X = M[0] * dx + M[4] * dy + M[8] * dq; if (X < A[0] || X > A[1]) return false;
    const Z = M[2] * dx + M[6] * dy + M[10] * dq, z = Math.abs(Z); if (z < A[2] - .30 || z > A[5] - .42 * Math.max(0, X + .9)) return false; const d = M[1] * dx + M[5] * dy + M[9] * dq - (A[3] - .06 + A[4] * Math.max(0, z - A[2])); if (d < 0 || d > .20) return false;
    const vx = V[j] - this.vx, vy = -V[j + 2] - this.vy, vz = V[j + 1] - this.vO, n = M[1] * vx + M[5] * vy + M[9] * vz; if (n <= 0) return false; const s = Z < 0 ? -1 : 1, f = .5 * n * s, g = 1.15 * n; V[j] += M[2] * f - M[1] * g; V[j + 2] -= M[6] * f - M[5] * g; V[j + 1] += M[10] * f - M[9] * g; P[j] -= M[1] * d; P[j + 2] += M[5] * d; P[j + 1] -= M[9] * d; return true;
  }
  quota(x, y) { return this.waves ? this.waves.at(x, y, this.b.t, W0).h : 0; }

  // Lo scafo sul fianco o capovolto: di ogni sezione si taglia il contorno col pelo dell'acqua. Il peso e' quello della barca, diviso secondo quanto ogni sezione e' sotto; quando rotola, i fianchi che scendono spingono via l'acqua e quelli che salgono se la tirano dietro
  coricata(b, dt, pelo) {
    const F = this.F, A = this.A, T = this.taglio, { sf, cf, st, ct, M } = this, sp = this.fx, cp = this.fy; let som = 0; const su = b.mob ? b.mob.crew.st : '', kg = F.kg + (/^(sale|deriva|scavalca|bordo|appeso|gatto)$/.test(su) ? 65 : su === 'dentro' ? 65 * b.abC : 0) + (b.mob ? (/^(posto|dentro)$/.test(b.mob.helm.st) ? 65 * b.abH : /^(bordo|appeso)$/.test(b.mob.helm.st) ? 65 : 0) : 0), W = (this.Sz ||= []); // W: area immersa, centro, larghezza e fondo di ogni sezione
    for (let i = 0; i < F.n; i++) {
      const X = F.x0 + i * F.passo, k = i * 8, cx = b.x + sp * X * ct, cy = b.y + cp * X * ct, h = A[k] + (pelo ? pelo(cx, cy) : 0) - M[11] - X * st, sy = A[k + 2], w = W[i] ||= { S: 0, e: 0, a: 0, b: 0, giu: 0, h: 0 }; taglia(F, this.zs, i, sf, cf, ct, h, sy, T); Object.assign(w, T); w.h = h + M[11] + X * st; som += T.S; }
    let peso = 0, colpo = 0, din = 0; for (let i = 0; i < F.n; i++) {
      const w = W[i], k = i * 8, X = F.x0 + i * F.passo, B = (w.b - w.a) / 2, em = (w.a + w.b) / 2, b0 = this.bp[i], s = this.scafo[i * 2], r = this.scafo[i * 2 + 1], cx = b.x + sp * X * ct, cy = b.y + cp * X * ct, sy = A[k + 2], ur = b.u - A[k + 3]; this.bp[i] = B; this.Q[i] = 1; this.d[i] = w.giu;
      for (const c of [s, r]) { const g = c.lato, e = w.S > 0 ? em + g * B * .5 : 0, bo = g < 0 ? w.a : w.b, V = A[k + 5] - this.vO + ct * e * b.p, gi = Math.max(0, V); c.k = w.S > 0 ? smooth(0, .03, w.S) : 0; c.x = cx + cp * e; c.y = cy - sp * e; c.q = w.h + sy * e; c.bx = cx + cp * bo; c.by = cy - sp * bo; c.bq = w.h + sy * bo; c.nx = cp * g; c.ny = -sp * g; c.lun = F.passo; c.lar = B; c.imm = w.giu; c.ur = ur; c.cad = V; c.botta *= Math.exp(-dt / .11); // V: quanto in fretta questa meta' va sotto
        const dr = 600 * B * F.passo * V * Math.abs(V), J = dt > 0 && B > b0 ? RW * Math.PI / 4 * F.massa * (B * B - b0 * b0) * F.passo * gi : 0; c.N = som > 0 ? kg * G * w.S / som / 2 + clamp(dr, -300, 600) : 0; c.din = Math.abs(dr); c.colpo = J; c.serbo += J; if (J > 3 && V > .3) c.botta = Math.max(c.botta, V); peso += c.N; colpo += J; din += c.din; } }
    this.bagnato = som > 0 ? 1 : 0; this.peso = peso; this.colpo = colpo; this.din = din; this.stacco = F.prua; this.coda = F.poppa; this.aria = 0; for (const c of this.pale) c.k = c.N = c.imm = 0; if (dt > 0) this.tonfo += colpo * .4;
  }
  // Albero, vele, boma e deriva. Si guardano solo quando possono toccare l'acqua, o finche' gocciolano. Con l'albero rotto albero e vele stanno altrove: vedi sciolte
  attrezzi(b, dt) {
    const R = this.F.armo, vela = b.mode === 'sail', giu = !!(b.dn && b.dn.albero); if (!R) return; const w = dt > 0 && this.boma0 !== null ? clamp((b.boom - this.boma0) / dt, -7, 7) : 0; this.boma0 = b.boom; if (giu !== this.rotto) { this.rotto = giu; for (const z of this.albero) this.spegni(z); for (const z of this.vele) this.spegni(z); }
    const ala = this.F.ala, poco = vela && Math.abs(b.phi) < .60 && !(b.varea > 0), solo = ala && poco && !this.altri; // solo: sbandata quanto basta perche' tocchi un'ala, e niente altro
    if (poco && !this.umidi && !(ala && Math.abs(b.phi) > .20)) { if (this.acceso) { for (const z of giu ? this.fermi : this.armo) this.spegni(z); this.acceso = this.umidi = false; } return; }
    this.acceso = true; const o = this.po, v = o.subarray(6), n = o.subarray(12), k = 3 * 8, ux = this.A[k + 3] * this.fx + this.A[k + 4] * this.fy, uy = this.A[k + 3] * this.fy - this.A[k + 4] * this.fx, M = this.M; let umidi = false, altri = false;
    const fai = (z, xa, ya, za, xb, yb, zb, w = 0, g = null) => { this.nel(xa, ya, za, o, 0); this.nel(xb, yb, zb, o, 3); this.corre(xa, ya, za, v, 0, w, w && R.x(ya)); this.corre(xb, yb, zb, v, 3, w, w && R.x(yb)); if (z.tela) { if (g) { z.tx = M[1] * g[0] + M[2] * g[1]; z.ty = M[5] * g[0] + M[6] * g[1]; z.tz = M[9] * g[0] + M[10] * g[1]; } else { z.tx = M[1]; z.ty = M[5]; z.tz = M[9]; } const cx = o[3] - o[0], cy = o[4] - o[1], cz = o[5] - o[2]; let nx = cy * z.tz - cz * z.ty, ny = cz * z.tx - cx * z.tz, nz = cx * z.ty - cy * z.tx; const l = Math.hypot(nx, ny, nz) || 1; n[0] = nx / l; n[1] = ny / l; n[2] = nz / l; }
      bagna(z, o[0], o[1], o[2], o[3], o[4], o[5], this.quota(o[0], o[1]), this.quota(o[3], o[4]), dt, ux, uy, v, n); if (z.umido > .03) { umidi = true; if (z.tipo !== 'bordo' && z.tipo !== 'ala') altri = true; } if (z.k > 0 || z.umido > .03) this.vivi.push(z); this.tonfo += .5 * z.colpo * z.cad; };
    if (ala) { const [xa, xb, z0, y0, p, z1] = ala, zm = (z0 + z1) / 2, l = Math.hypot(1, p); this.ali.forEach((z, i) => { const s = i ? 1 : -1; z.w = (z1 - z0) / 2; fai(z, xa, y0 + p * (zm - z0), zm * s, xb - .2, y0 + p * (zm - z0), zm * s, 0, [p / l, s / l]); }); }
    if (!giu && !solo) { this.albero.forEach((z, i) => { const a = R.albero[i], c = R.albero[i + 1]; fai(z, R.x(a), a, 0, R.x(c), c, 0); }); R.vele(b, (i, xa, ya, za, xb, yb, zb, h, su) => { const z = this.vele[i]; if (!su) { if (z.vera) this.spegni(z); return; } z.w = h; fai(z, xa, ya, za, xb, yb, zb, i < 4 ? w : 0); }); }
    if (!solo) { const c = Math.cos(b.boom), s = Math.sin(b.boom), x = R.x(R.boma.y), y = R.boma.y, L = R.boma.l, q = Math.sin(b.alzo || 0); this.boma.forEach((z, i) => { const a = L * (.40 + .30 * i), e = L * (.70 + .30 * i); fai(z, x - c * a, y + q * a, s * a, x - c * e, y + q * e, s * e, w); }); }
    { const q = R.bordo; this.bordi.forEach((z, i) => { const s = i ? 1 : -1; fai(z, q[0], q[1], q[2] * s, q[3], q[4], q[5] * s); }); } // le falchette: quella bassa va sotto, e rialzandosi scola
    if (!vela) { const l = R.deriva(b), x = R.lama ?? -.02; fai(this.lama, x, -.14, 0, x, -.14 - l, 0); } else if (this.lama.vera) this.spegni(this.lama); this.umidi = umidi; this.altri = altri; // navigando la deriva e' una pala, sta gia' in quelle
  }
  // Quello che non segue piu' la barca: il gennaker che galleggia a barca coricata, e l'albero spezzato con randa e fiocco. Dove stanno lo sa solo chi li disegna (telo.js, caduto.js), quindi si leggono li', come i corpi.
  // o: { gen, main, jib: reti di punti { nu, nv, p: [est, quota, -nord], h: quota dell'acqua sotto ogni punto }, albero: i sei punti dell'armo (est, nord, quota) }, quello che c'e'. dt: secondi dall'ultima volta
  sciolte(o, dt) {
    const k = 3 * 8, ux = this.A[k + 3] * this.fx + this.A[k + 4] * this.fy, uy = this.A[k + 3] * this.fy - this.A[k + 4] * this.fx; if (o.gen) this.rete(this.telo, o.gen, 2, 3, dt, ux, uy); else if (this.telo.length && this.telo[0].vera) for (const z of this.telo) this.spegni(z);
    if (o.main) this.rete(this.randa, o.main, 1, 4, dt, ux, uy); if (o.jib) this.rete(this.fiocco, o.jib, 1, 2, dt, ux, uy); if (o.albero) { const A = o.albero; this.albero.forEach((z, i) => { const a = i * 3, b = a + 3; this.segna(bagna(z, A[a], A[a + 1], A[a + 2], A[b], A[b + 1], A[b + 2], this.quota(A[a], A[a + 1]), this.quota(A[b], A[b + 1]), dt, ux, uy)); }); }
  }
  segna(z) { if (z.k > 0 || z.umido > .03) this.vivi.push(z); this.tonfo += .5 * z.colpo * z.cad; }
  // una rete di punti a riquadri, nu lungo la corda e nv in altezza. Ogni riquadro va dal suo bordo di sinistra a quello di destra; larghezza e giacitura vengono dagli altri due. Una tela ammucchiata ha riquadri piccoli, e conta poco
  rete(Z, T, nu, nv, dt, ux, uy) {
    const { p, h } = T, N = T.nu + 1, e = this.po, n = e.subarray(20); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const z = Z[j * nu + i], i0 = Math.round(i / nu * T.nu), i1 = Math.round((i + 1) / nu * T.nu), j0 = Math.round(j / nv * T.nv), j1 = Math.round((j + 1) / nv * T.nv); e.fill(0, 0, 16);
      for (let g = 0; g < 4; g++) { const lungo = g < 2, m = lungo ? j1 - j0 + 1 : i1 - i0 + 1, q = g * 4; for (let s = 0; s < m; s++) { const k = lungo ? (j0 + s) * N + (g ? i1 : i0) : (g > 2 ? j1 : j0) * N + i0 + s, a = k * 3; e[q] += p[a] / m; e[q + 1] -= p[a + 2] / m; e[q + 2] += p[a + 1] / m; e[q + 3] += h[k] / m; } } // sinistra, destra, sotto, sopra: est, nord, quota, acqua
      const tx = e[12] - e[8], ty = e[13] - e[9], tz = e[14] - e[10], l = Math.hypot(tx, ty, tz) || 1; z.tx = tx / l; z.ty = ty / l; z.tz = tz / l; z.w = Math.max(.03, l / 2); const cx = e[4] - e[0], cy = e[5] - e[1], cz = e[6] - e[2]; n[0] = cy * z.tz - cz * z.ty; n[1] = cz * z.tx - cx * z.tz; n[2] = cx * z.ty - cy * z.tx; const L = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= L; n[1] /= L; n[2] /= L;
      this.segna(bagna(z, e[0], e[1], e[2], e[4], e[5], e[6], e[3], e[7], dt, ux, uy, null, n)); }
  }
  // tonfo: energia degli urti di questo fotogramma (J); tira: quanta fatica fanno i corpi trascinati (W). Li legge il suono
  // P: i quindici punti di ogni persona a bordo o in acqua (est, nord, quota), come stanno nel disegno. quota(x, y, chi): il pelo dell'acqua. dt: secondi dall'ultima volta, che per le barche lontane possono essere piu' fotogrammi
  persone(P, dt, quota) {
    for (let c = 0; c < P.length; c++) { const p = P[c]; if (!p) continue; const h = (this.hq ||= [new Float64Array(15), new Float64Array(15)])[c]; let su = 9; for (let i = 0; i < 45; i += 3) { h[i / 3] = quota(p[i], p[i + 1], c); su = Math.min(su, p[i + 2] - h[i / 3]); }
      const L = this.corpi[c], vivo = su < .3 || L.umidi; if (!vivo) { if (L.acceso) { for (const z of L) this.spegni(z); L.acceso = false; } continue; } L.acceso = true; L.umidi = false; let ux = 0, uy = 0; if (this.waves) { this.waves.fila(p[0], p[1], this.b.t, 0, 1, 1, 1, W8, W4); ux = W8[4]; uy = W8[3]; } // su: quanto sta sopra l'acqua il punto piu' basso; ux, uy: come corre l'acqua li', che per chi nuota lontano non e' quella della barca
      MEMBRA.forEach(([a, e], i) => { const z = L[i], j = a * 3, q = e * 3; bagna(z, p[j], p[j + 1], p[j + 2], p[q], p[q + 1], p[q + 2], h[a], h[e], dt, ux, uy); if (z.umido > .03) L.umidi = true; if (z.k > 0 || z.umido > .03) this.vivi.push(z); this.tonfo += .5 * z.colpo * z.cad + z.calcio * dt; this.tira += z.din * z.ur; }); }
  }
  // lo stesso bordo bagnato, ma in un punto qualunque della barca: s da 0 (dove lo scafo incontra l'acqua) a 1 (dove la lascia, a poppa). Scrive in o; o.k = 0 se li' non tocca
  bordo(lato, s, o) {
    const F = this.F, X = lerp(this.stacco, this.coda, s), q = clamp((X - F.x0) / F.passo, 0, F.n - 1), i = Math.min(F.n - 2, Math.floor(q)), f = q - i, a = this.scafo[i * 2 + (lato > 0 ? 1 : 0)], b = this.scafo[i * 2 + 2 + (lato > 0 ? 1 : 0)]; o.X = X; if (a.k <= 0 && b.k <= 0) { o.k = 0; return o; }
    // fra una sezione bagnata e una asciutta vale il bordo di quella bagnata, portato avanti lungo lo scafo
    const wa = a.k > 0 ? 1 - f : 0, wb = b.k > 0 ? f : 0, w = Math.max(.001, wa + wb), m = (p, r) => (p * wa + r * wb) / w, av = m(-f, 1 - f) * F.passo;
    o.x = m(a.bx, b.bx) - this.fx * av; o.y = m(a.by, b.by) - this.fy * av; o.q = m(a.bq, b.bq); o.nx = a.nx; o.ny = a.ny; o.k = lerp(a.k, b.k, f); o.din = lerp(a.din, b.din, f) / F.passo; o.cad = m(a.cad, b.cad); o.imm = lerp(a.imm, b.imm, f); o.lar = lerp(a.lar, b.lar, f); o.botta = Math.max(a.k > 0 ? a.botta : 0, b.k > 0 ? b.botta : 0);
    const A = this.A, k = i * 8, z = j => lerp(A[k + j], A[k + 8 + j], f); o.pf = z(1); o.ps = z(2); o.pt = z(5) - z(3) * o.pf - z(4) * o.ps; return o; // pendenza dell'acqua verso prua e verso dritta, e quanto in fretta sale li'
  }
}

// La quota delle onde attorno alla barca su una griglia piccola: le gocce chiedono migliaia di volte a fotogramma dove ricadono
export class Pelo {
  constructor(n = 17, passo = .9) { this.n = n; this.passo = passo; this.h = new Float32Array(n * n); this.x0 = this.y0 = 0; this.w = { h: 0, sx: 0, sy: 0 }; this.at = this.at.bind(this); }
  rifai(waves, t, x, y) { const { n, passo: d, w, h } = this, m = (n - 1) / 2 * d; this.x0 = x - m; this.y0 = y - m; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = waves.at(this.x0 + i * d, this.y0 + j * d, t, w).h; return this; }
  at(x, y) { const { n, h } = this, u = (x - this.x0) / this.passo, v = (y - this.y0) / this.passo; if (!(u >= 0 && v >= 0 && u < n - 1 && v < n - 1)) return null; const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * b; } // null: troppo lontano
}
