// La regolazione giusta adesso, per ogni comando, e quanto margine c'e'. E' l'unico posto dove si decide: fasce verdi, finestra, filetti, assistente, compagno e marinaio al computer leggono tutti di qui.
// Nessuna tabella. Si prende il vento che c'e' e la velocita' che la barca puo' tenere, e si provano le vele con le stesse formule della fisica, senza toccare la barca. Una forma vale quanto spinge avanti, meno quanto costa di lato (scarroccio e deriva), meno quanto frena lo sbandamento che resta quando i due sono gia' tutti fuori.
// Una barca sbandata, lenta o mezza in prua al vento sente poca aria, e in quell'aria qualunque vela sembra buona: percio' si giudica la barca come andrebbe se fosse portata bene. Nessun codice grafico
import { clamp, lerp, wrap, smooth, KN } from './wind.js';
import { P, S, sail, DEG as D, svergV, svergC, giuBoma, grasso, limBoma, limScotta, FIOCCO } from './physics.js';
import { Influssi, vela } from './influssi.js';
import { possibile } from './polare.js';
const RA = 1.225, RW = 1000, G = 9.81, giro = a => { a = wrap(a); return a < -Math.PI / 2 ? a + 2 * Math.PI : a; }, HM = P.main.map(s => Math.pow(s.z / 3, .11)), HJ = P.jib.map(s => Math.pow(s.z / 3, .11)), AM = P.main.reduce((a, s) => a + s.a, 0), SF = P.main.reduce((a, s) => a + s.f * s.a, 0) / AM, SF2 = P.main.reduce((a, s) => a + s.f * s.f * s.a, 0) / AM;
// Quanto si sbanda quando le vele spingono di lato piu' di quanto i due, tutti fuori, possono tenere, e quanto frena: le curve dello scafo (js/physics.js, rollio e resistenza). Una riga ogni due gradi: momento che lo scafo regge da solo (Nm), freno in rapporto alla resistenza
const SB = Array.from({ length: 13 }, (_, i) => { const h = i * 2, W = (P.mBoat + 2 * P.mMan) * G; return [W * .44 * Math.tanh(h / 15) - P.mBoat * G * .42 * Math.sin(h * D), .55 * (h / 20) ** 2 * smooth(4, 14, h)]; });
export const frenoSband = E => { if (E <= 0) return 0; let i = 0; while (i < SB.length - 2 && SB[i + 1][0] < E) i++; const a = SB[i], b = SB[i + 1]; return a[1] + (b[1] - a[1]) * (E - a[0]) / (b[0] - a[0]); };
// Il vento non sta mai fermo: ogni regolazione si prova col vento medio, in un buco e in una raffica, con la scotta giusta per ognuno. Quanto vento, quanto conta
export const VENTI = [[1, .5], [.86, .25], [1.14, .25]];
const DE = 280; // la barca dondola: il momento va su e giu' di tanto attorno alla media, e sbandare un po' di piu' costa molto piu' di quanto rende sbandare un po' di meno
const MANO = .7; // chi ha la scotta in mano segue raffiche e buchi, ma non del tutto: il resto se lo prende la barca
export const MARG = { main: .025, jib: .015, vang: .012, out: .012, cun: .012, der: .015 }; // quanta spinta (in rapporto a quella che c'e') si puo' lasciare per strada restando nel verde. Meno spinta e' anche meno vento in faccia: l'uno per cento di spinta e' circa l'uno per cento di velocita' (misurato: test/regola.test.mjs)
export const TOLL = [3, 3, 3.5, 4].map(x => x * D); // quanto si puo' sbagliare l'angolo a ogni altezza senza che cambi niente, dal basso in alto
const N = 9, PASSI = Array.from({ length: N }, (_, i) => i / (N - 1)), CHI = ['vang', 'cun', 'out', 'jib', 'der'], IX = { vang: 0, out: 1, cun: 2, jib: 3, der: 4 };
const colpo = f => ({ f, tw: 0, u: 1, V: 5, qA: 15, m0: 0, bo: 10 * D, lx: new Float64Array(4), ly: new Float64Array(4), jlx: new Float64Array(2), jly: new Float64Array(2), w: new Float64Array(4), c: new Float64Array(4), s: new Float64Array(4), q: new Float64Array(4), d: new Float64Array(4), jx: 0, jy: 0, jm: 0, gx: 0, gy: 0, gm: 0 });
const aria = L => ({ tws: 0, c: 1, s: 0, u: 0, l: 0, L: L.map(([f]) => colpo(f)) });
export class Meglio {
  constructor() {
    this.lento = aria(VENTI); this.pronto = aria([[1, 1]]); this.inf = new Influssi(); // lento: il vento medio, da cui si scelgono le regolazioni; pronto: quello di adesso, raffica compresa, da cui si sceglie la scotta
    const T = { main: [0, 1, 2, 3].map(() => ({ ang: 0 })), jib: [0, 1].map(() => ({ ang: 0 })) }; this.T = T; this.geo = { main: vela(P.alb, P.main, T.main), jib: vela(P.str, P.jib, T.jib) }; this.C = { main: [0, 0, 0, 0], jib: [0, 0] }; this.iJ = new Float64Array(16); this.iM = new Float64Array(8); this.iG = new Float64Array(16); this.ora = new Float64Array(16); this.rj = 1; this.gen = { x: 0, y: 0, m: 0 };
    this.sp = this.sq = .02; this.x = [.4, .5, 0, 1, 1]; this.k = 0; this.t = this.tR = 0; this.bs = 0; this.R = 200; this.L = new Float64Array(N); this.r = { fx: 0, fy: 0, m: 0 }; this.F2 = new Float64Array(4); this.nuovo = true;
    // main: la scotta giusta con le regolazioni che ci sono; lo, hi: fra quanto e quanto va bene; resa: quanto spinge la barca rispetto al meglio, resaS: quanto ne toglie la sola scotta; perde: quanta spinta costa ogni regolazione, col segno (sopra zero va tirata, sotto lascata); troppo: i due sono gia' tutti fuori e non bastano
    const z = v => ({ main: v, vang: v, out: v, cun: v, jib: v, der: v }); this.o = { main: .6, fermo: .6, vang: .4, out: .5, cun: 0, jib: 1, der: 1, lo: z(0), hi: z(1), perde: { ...z(0) }, resa: 1, resaS: 1, boma: 10 * D, vista: 0, ang: new Float64Array(4), da: new Float64Array(4), a: new Float64Array(4), ora: new Float64Array(4), grasso: new Float64Array(4), grassoV: new Float64Array(4), troppo: false };
  }
  // --- l'aria ---
  // il vento a ogni altezza, a barca piatta: vento vero, velocita' della barca, scarroccio
  arriva(A, b) {
    const n = Math.hypot(A.c, A.s) || 1, c = A.c / n, s = A.s / n, u = Math.max(A.u, .92 * possibile(A.tws / KN, Math.atan2(s, c) / D, b.hoist > .5) * KN); A.co = c; // la velocita' che si puo' tenere, non quella di una barca ferma o regolata male
    A.si = s; A.v = u;
    for (const F of A.L) { const tw = F.tw = A.tws * F.f; F.V = Math.hypot(tw * c + u, tw * s - A.l); F.qA = .5 * RA * F.V * F.V; F.m0 = .46 * F.V * Math.max(0, tw * s); for (let i = 0; i < 4; i++) { F.lx[i] = -tw * HM[i] * c - u; F.ly[i] = tw * HM[i] * s - A.l; } for (let i = 0; i < 2; i++) { F.jlx[i] = -tw * HJ[i] * c - u; F.jly[i] = tw * HJ[i] * s - A.l; } F.gx = this.gen.x * F.V * F.V; F.gy = this.gen.y * F.V * F.V; F.gm = this.gen.m * F.V * F.V; }
    // che cosa costa la spinta di lato: resistenza indotta della deriva (cresce col quadrato) e strada persa sottovento, che pesa di bolina e dal traverso in giu' non conta
    A.qw = .5 * RW * u * u; A.k2 = Math.max(0, 2 * s * c); A.rolla = (.14 * smooth(4, 9, A.tws / KN) + .14 * smooth(10, 16, A.tws / KN)) * smooth(60, 80, Math.atan2(s, c) / D);
  }
  // il fiocco a questa scotta, e l'aria che manda sulla randa. a: usa l'aria piegata di adesso (I, sulla randa) invece di quella calcolata
  metti(F, xj, b, I) {
    const V = F.V, iM = this.iM; F.jx = F.jy = F.jm = 0; let g = 0, g0 = 0; if (this.coperto < 1) for (let j = 0; j < 2; j++) { const s = P.jib[j], k = j * 4, w = Math.atan2(F.jly[j] + iM[k + 1] * V, -(F.jlx[j] + iM[k] * V)), x = F.jlx[j] + iM[k + 2] * V, y = F.jly[j] + iM[k + 3] * V, v2 = x * x + y * y, v = Math.sqrt(v2) + 1e-6, a = (w - (FIOCCO + 28 * (1 - xj) + (3 + 8 * (1 - xj)) * s.f) * D) / D; const dj = Math.sqrt((this.sp * s.z * x / v) ** 2 + (this.sq * s.z * y / v) ** 2 + (.02 * v) ** 2) / v / D; let cl = 0, cd = 0; for (let e = -1; e < 2; e += 2) { const h = a + e * dj; sail(Math.abs(h), .5, 7.6, 1, false); cl += (h < 0 ? -S.cl : S.cl) / 2; cd += S.cd / 2; } const q = .5 * RA * v2 * s.a * b.dn.eff.jib[j] * (1 - this.coperto), fy = q * (cl * -x + cd * y) / v; F.jx += q * (cl * y + cd * x) / v; F.jy += fy; F.jm += fy * s.z; const G = .5 * cl * v * s.c; g += G * s.a; g0 += this.C.jib[j] * s.a; if (F === this.lento.L[0]) this.F2[j] = G; }
    const r = I ? 1 : g0 > .3 ? clamp(g / g0, 0, 1.6) : 1, J = I || this.iJ, K = I ? null : this.iG; for (let i = 0; i < 4; i++) { const k = i * 4, x3 = F.lx[i] + (J[k] * r + (K ? K[k] : 0)) * V, y3 = F.ly[i] + (J[k + 1] * r + (K ? K[k + 1] : 0)) * V, x = F.lx[i] + (J[k + 2] * r + (K ? K[k + 2] : 0)) * V, y = F.ly[i] + (J[k + 3] * r + (K ? K[k + 3] : 0)) * V, v = Math.hypot(x, y) + 1e-6; F.w[i] = giro(Math.atan2(y3, -x3)); F.c[i] = -x / v; F.s[i] = y / v; F.q[i] = .5 * RA * v * v * P.main[i].a * b.dn.eff.main[i]; const z = P.main[i].z; F.d[i] = Math.sqrt((this.sp * z * F.c[i]) ** 2 + (this.sq * z * F.s[i]) ** 2 + (.02 * v) ** 2) / v / D; }
  }
  // --- quanto vale una randa: boma (rad), vang, tesabase, cunningham; e la deriva ---
  randa(F, bo, vang, out, cun) {
    const sc = limScotta(bo / D), tV = svergV(giuBoma(sc, vang), F.qA), tC = svergC(cun, F.qA), k = 1 + 9 * ((tV + tC) * .5) ** 2 * 2, r = this.r, g0 = grasso(0, out, vang, cun, F.qA), g2 = grasso(2, out, vang, cun, F.qA); r.fx = r.fy = r.m = 0;
    for (let i = 0; i < 4; i++) { const s = P.main[i], a = (F.w[i] - bo - tV * s.f - tC * s.f * s.f) / D; let cl = 0, cd = 0; for (let e = -1; e < 2; e += 2) { const h = a + e * F.d[i], giu = h < 0; sail(giu ? -h : h, i < 2 ? g0 : g2, 6.0, k, false); cl += (giu ? -.2 : 1) * S.cl / 2; cd += S.cd / 2; } const fy = F.q[i] * (cl * F.c[i] + cd * F.s[i]); r.fx += F.q[i] * (cl * F.s[i] - cd * F.c[i]); r.fy += fy; r.m += fy * s.z; } return r;
  }
  // il conto di tutta la barca, in newton
  conto(A, F, r, der) {
    const df = .13 + .87 * der, Y = Math.max(0, r.fy + F.jy + F.gy), bd = .12 + .43 * df, E = r.m + F.jm + F.gm + F.m0 + Y * bd - this.reg, qb = A.qw * P.board.A * df, AR = 5.2 * df, sl = 2 * Math.PI / (1 + 2.06 / AR), Kl = qb * sl + A.qw * .05 + 60 * A.v, lee = Y / Kl, cl = lee * sl, stal = Math.max(0, lee - .16 - .06 * (1 - df)); // il timone di lato non puo' portare quasi niente: se spingesse, la barca girerebbe
    return r.fx + F.jx + F.gx - qb * (.0095 + cl * cl / (Math.PI * AR * .9)) - this.R * A.k2 * lee - 9 * this.R * stal - this.R * ((frenoSband(E - DE) + frenoSband(E + DE)) / 2 + .25 * smooth(.55, 0, der) * smooth(2, 5, A.v) + A.rolla * (1 - der)); // con poca deriva in acqua la barca rolla: sotto meta' sempre, al largo anche prima. Alzarla toglie attrito, ma chi l'ha provato nel gioco col gennaker scuffia piu' spesso; e la guida di classe la vuole giu' a ogni vento
  }
  vale(A, F, bo, x) { return this.conto(A, F, this.randa(F, bo, x[0], x[1], x[2]), x[4]); }
  // la scotta migliore con questa forma: si prova il boma da dove la vela stalla a dove sventola, poi si stringe. Restituisce il voto, l'angolo resta in F.bo
  scotta(A, F, x) {
    const wm = (F.w[0] * 2.75 + F.w[1] * 2.55 + F.w[2] * 2.15 + F.w[3] * 1.45) / 8.9 - svergV(x[0], F.qA) * SF - svergC(x[2], F.qA) * SF2, a = clamp(Math.min(wm - 34 * D, 58 * D), 3 * D, 80 * D), z = clamp(wm + 3 * D, a + 3 * D, 80 * D), n = Math.max(3, Math.ceil((z - a) / (3.6 * D))), h = (z - a) / n; let best = -1e9, bo = a; for (let i = 0; i <= n; i++) { const v = this.vale(A, F, a + i * h, x); if (v > best) { best = v; bo = a + i * h; } }
    for (let q = h / 2, j = 0; j < 4; j++, q /= 2) for (const e of [-q, q]) { const c = bo + e; if (c < 3 * D || c > 80 * D) continue; const v = this.vale(A, F, c, x); if (v > best) { best = v; bo = c; break; } } F.bo = bo; return best;
  }
  voto(A, x) { const L = A.L; let v = VENTI[0][1] * this.scotta(A, L[0], x); const b0 = L[0].bo, m = MANO; for (let i = 1; i < L.length; i++) { this.scotta(A, L[i], x); v += VENTI[i][1] * this.vale(A, L[i], b0 + (L[i].bo - b0) * m, x); } return v; }
  // una regolazione alla volta: quanto vale in nove punti, dove rende di piu', fin dove non cambia quasi niente
  gira(nome, b, svelto) {
    const A = this.lento, j = IX[nome], x = this.x, L = this.L, o = this.o, x0 = nome === 'der' ? o.der : x[j]; x[4] = b.der; if (nome !== 'jib') for (const F of A.L) this.metti(F, x[3], b); let mx = -1e9, im = 0; for (let i = 0; i < N; i++) { x[j] = PASSI[i]; if (nome === 'jib') for (const F of A.L) this.metti(F, x[3], b); L[i] = this.voto(A, x); if (L[i] > mx) { mx = L[i]; im = i; } }
    // il punto buono: la media pesata di quelli che rendono quasi uguale. Sta in mezzo al verde e non salta da un capo all'altro quando la differenza e' un soffio
    const tol = MARG[nome] * this.R; let sw = 0, sx = 0; for (let i = 0; i < N; i++) { const p = Math.exp(-6 * (mx - L[i]) / tol); sw += p; sx += p * PASSI[i]; } const m = sx / sw, giu = mx - tol; let lo = 0, hi = 1; for (let i = im; i > 0; i--) if (L[i - 1] < giu) { lo = lerp(PASSI[i - 1], PASSI[i], (giu - L[i - 1]) / (L[i] - L[i - 1])); break; } for (let i = im; i < N - 1; i++) if (L[i + 1] < giu) { hi = lerp(PASSI[i + 1], PASSI[i], (giu - L[i + 1]) / (L[i] - L[i + 1])); break; }
    const e = svelto ? 1 : .4, c = clamp(m, lo, hi); x[j] = svelto ? c : x0 + (c - x0) * .6; const c1 = x[j]; x[4] = b.der; o.lo[nome] += (lo - o.lo[nome]) * e; o.hi[nome] += (hi - o.hi[nome]) * e; o[nome] += (c1 - o[nome]) * e; const q = this.qui(b, nome), p = q * (N - 1), i = Math.min(N - 2, Math.floor(p)), v = (mx - lerp(L[i], L[i + 1], p - i)) / this.R; o.perde[nome] += (v * (q < c ? 1 : -1) - o.perde[nome]) * e; this.mx = mx;
  }
  // la finestra: a ogni altezza l'angolo della vela con le regolazioni giuste e la scotta giusta per questo vento, e fin dove puo' stare restando nel verde (dal vang piu' lasco al piu' tirato che vanno ancora bene)
  disegno(b, A, F, y, k) {
    const o = this.o, x = this.z || (this.z = [0, 0, 0, 0, 0]), T = b.tt.main, bs = this.bs, X = this.x; for (let i = 0; i < 5; i++) x[i] = X[i]; const forma = (vang, ang) => { x[0] = vang; this.scotta(A, F, x); const tV = svergV(giuBoma(limScotta(F.bo / D), vang), F.qA), tC = svergC(x[2], F.qA); for (let i = 0; i < 4; i++) { const f = P.main[i].f; ang[i] = F.bo + tV * f + tC * f * f; } return F.bo; }, a = this.a1 || (this.a1 = new Float64Array(4)), c = this.a2 || (this.a2 = new Float64Array(4)), d = this.a3 || (this.a3 = new Float64Array(4));
    forma(o.lo.vang, a); forma(o.hi.vang, c); const be = forma(X[0], d); o.boma += (be - o.boma) * k; o.vista += (Math.max(0, be - 9 * D) - o.vista) * .12;
    for (let i = 0; i < 4; i++) { o.ang[i] += (d[i] - o.ang[i]) * k; o.da[i] += (Math.min(a[i], c[i], d[i]) - TOLL[i] - o.da[i]) * k; o.a[i] += (Math.max(a[i], c[i], d[i]) + TOLL[i] - o.a[i]) * k; o.ora[i] = Math.abs(b.boom) + ((T[i].ang ?? 0) * bs - Math.abs(b.boom)); o.grasso[i] = grasso(i, b.out, b.vang, b.cun, b.AWS * b.AWS * .5 * RA); o.grassoV[i] = grasso(i, X[1], X[0], X[2], F.qA); }
  }
  qui(b, k) { return k === 'main' ? b.sMain : k === 'jib' ? b.sJib : b[k]; }
  // l'aria che le due vele si mandano, calcolata per la forma migliore e non per quella che c'e'
  piega(b) {
    const A = this.lento, F = A.L[0], x = this.x, T = this.T, C = this.C, I = this.inf, bo = F.bo, tV = svergV(giuBoma(limScotta(bo / D), x[0]), F.qA), tC = svergC(x[2], F.qA); this.metti(F, x[3], b); for (let i = 0; i < 4; i++) { const s = P.main[i], an = bo + tV * s.f + tC * s.f * s.f, a = (F.w[i] - an) / D; T.main[i].ang = an; sail(Math.abs(a), grasso(i, x[1], x[0], x[2], F.qA), 6.0, 1, false); C.main[i] += (.5 * (a < 0 ? -.2 : 1) * S.cl * Math.sqrt(F.q[i] / (.5 * RA * s.a)) * s.c - C.main[i]) * .6; } for (let j = 0; j < 2; j++) { T.jib[j].ang = (FIOCCO + 28 * (1 - x[3]) + (3 + 8 * (1 - x[3])) * P.jib[j].f) * D; C.jib[j] += (this.F2[j] * (1 - this.coperto) - C.jib[j]) * .6; }
    const V = F.V, o = I.calcola(this.geo, C, F.lx[2] / V, F.ly[2] / V); for (let i = 0; i < 16; i++) this.iJ[i] = o.main[i] / V; for (let i = 0; i < 8; i++) this.iM[i] = o.jib[i] / V;
  }
  segui(A, b, dt, tau) { const e = Math.min(1, dt / tau), g = Math.min(1, dt / Math.min(tau, 2.5)), bs = this.bs; A.tws += (b.w.tws - A.tws) * e; A.c += (Math.cos(b.TWA) - A.c) * g; A.s += (-bs * Math.sin(b.TWA) - A.s) * g; A.u += (b.u - A.u) * Math.min(1, dt / Math.max(tau, 3)); A.l += (clamp(b.v * bs, 0, .8) - A.l) * Math.min(1, dt / Math.max(tau, 3)); this.arriva(A, b); }
  // da capo: nuove mure, o prima di partire
  subito(b) {
    const bs = this.bs = Math.abs(b.TWA) < 170 * D ? -Math.sign(b.TWA) || 1 : Math.sign(b.boom) || 1; for (const A of [this.lento, this.pronto]) { if (!A.tws) A.u = b.u; A.tws = b.w.tws; A.s = -bs * Math.sin(b.TWA); A.c = Math.cos(b.TWA); A.l = clamp(b.v * bs, 0, .8); this.arriva(A, b); } this.sente(b, 1); for (let g = 0; g < 4; g++) { for (const k of CHI) this.gira(k, b, true); this.piega(b); this.R = Math.max(60, this.spinta()); } this.nuovo = false;
    for (let i = 0; i < 16; i++) this.ora[i] = this.iJ[i] + this.iG[i]; const o = this.o, A = this.pronto, F = A.L[0]; this.metti(F, this.x[3], b, this.ora); this.scotta(A, F, this.x); const s = limScotta(F.bo / D); o.main = o.fermo = s; o.lo.main = s - .03; o.hi.main = s + .03; o.perde.main = 0; return o;
  }
  spinta() { const F = this.lento.L[0]; return this.randa(F, F.bo, this.x[0], this.x[1], this.x[2]).fx + F.jx + F.gx; }
  // quello che si misura a bordo: il gennaker com'e' adesso, quanto la randa copre il fiocco, quanto possono tenere i due
  sente(b, e) {
    const V2 = Math.max(2, b.AWS * b.AWS), f = b.f.gen, h = b.hoist > .3, g = this.gen; g.x += ((h ? Math.max(0, f[0]) / V2 : 0) - g.x) * e; g.y += ((h ? Math.max(0, f[1] * this.bs) / V2 : 0) - g.y) * e; g.m = g.y * 2.95; this.coperto = clamp(h ? .08 + .80 * smooth(125, 160, Math.abs(b.AWA) / D) : .92 * (b.copJ || 0), 0, 1); this.reg = P.mMan * G * (P.yCinghie * b.abH + P.yTrap * b.abC);
    if (h) { const I = b.inf.o.main, V = Math.max(1.5, b.AWS); for (let i = 0; i < 16; i++) this.iG[i] += ((b.fill.gen > .3 ? I[i] * (i & 1 ? this.bs : 1) / V : this.iG[i]) - this.iG[i]) * e; for (let i = 0; i < 16; i++) this.iJ[i] = 0; } else this.iG.fill(0);
  }
  // da chiamare spesso: la scotta la rifa' dieci volte al secondo, le regolazioni una alla volta, tutte in poco piu' di un secondo
  step(b, dt) {
    const o = this.o; if ((this.t -= dt) > 0 || !(b.w.tws > 0)) return o; const q = .1 - this.t; this.t = .1; if (b.mode !== 'sail' || b.dn.albero) { o.resa = o.resaS = 1; this.nuovo = true; return o; }
    const L = this.lento, A0 = this.pronto, lato = Math.abs(b.TWA) < 170 * D || !this.bs ? -Math.sign(b.TWA) || 1 : this.bs; if (this.nuovo) this.subito(b); else if (lato !== this.bs) { this.bs = lato; for (const A of [L, A0]) { A.s = -lato * Math.sin(b.TWA); A.c = Math.cos(b.TWA); } } // cambiate le mure: le regolazioni sono le stesse, a specchio
    { const e = q / 6; this.sp = Math.sqrt(this.sp ** 2 + (Math.min(.3, Math.abs(b.p)) ** 2 - this.sp ** 2) * e); this.sq = Math.sqrt(this.sq ** 2 + (Math.min(.3, Math.abs(b.pitchV)) ** 2 - this.sq ** 2) * e); } // quanto si muove la barca: in alto l'angolo del vento oscilla, e una vela troppo tesa stalla e sventola a ogni onda
    this.segui(L, b, q, 7); this.segui(A0, b, q, 1.4); this.sente(b, Math.min(1, q / 2));
    if ((this.tR -= q) <= 0) { this.tR = .2; const k = CHI[this.k++ % CHI.length]; this.gira(k, b, false); if (k === 'der' && b.hoist < .3) this.piega(b); this.R += (Math.max(60, this.spinta()) - this.R) * .3; }
    // la scotta, col vento di adesso e l'aria che arriva davvero alla randa
    const A = A0, F = A.L[0], I = b.inf.o.main, V = Math.max(1.5, b.AWS), bs = this.bs, y = this.y || (this.y = [0, 0, 0, 0, 0]); { const e = Math.min(1, q / 1.2); for (let i = 0; i < 16; i++) this.ora[i] += (I[i] * (i & 1 ? bs : 1) / V - this.ora[i]) * e; } y[0] = b.vang; y[1] = b.out; y[2] = b.cun; y[3] = b.sJib; y[4] = b.der; this.metti(F, b.sJib, b, this.ora);
    const reg = this.reg, hl = b.heelLee / D; this.scotta(A, F, y); o.fermo += (limScotta(F.bo / D) - o.fermo) * .3; this.reg -= 60 * clamp(hl - 11, 0, 14); const tutto = this.scotta(A, F, this.x), best = this.scotta(A, F, y), bo = F.bo; this.sS = (this.sS ?? b.sMain) + (b.sMain - (this.sS ?? b.sMain)) * Math.min(1, q / 1.2); const adesso = this.vale(A, F, limBoma(this.sS), y), tol = MARG.main * this.R, k = .3; let lo = bo, hi = bo; for (let g = 0; g < 14; g++) { const c = lo - 1.2 * D; if (c < 3 * D || this.vale(A, F, c, y) < best - tol) break; lo = c; } for (let g = 0; g < 14; g++) { const c = hi + 1.2 * D; if (c > 80 * D || this.vale(A, F, c, y) < best - tol) break; hi = c; } this.reg = reg;
    const s = limScotta(bo / D); this.disegno(b, A, F, y, k); o.main += (s - o.main) * k; o.lo.main += (Math.min(limScotta(hi / D), s - .03) - o.lo.main) * k; o.hi.main += (Math.max(limScotta(lo / D), s + .03) - o.hi.main) * k; o.perde.main += ((best - adesso) / this.R * (b.sMain < s ? 1 : -1) - o.perde.main) * k; o.resaS += (clamp(1 - Math.max(0, best - adesso) / this.R, 0, 1) - o.resaS) * k;
    // tutta insieme: quanto spinge adesso rispetto a tutto regolato bene
    { const x = this.x, m = Math.max(best, tutto), v = this.sS > o.lo.main && this.sS < o.hi.main ? best : adesso; o.resa += (clamp(1 - Math.max(0, m - v) / this.R, 0, 1) - o.resa) * k * .5; const F0 = L.L[0]; o.troppo = this.randa(F0, F0.bo, x[0], x[1], x[2]).m + F0.jm + F0.gm + F0.m0 > this.reg - 100; }
    return o;
  }
}
