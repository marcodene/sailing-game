// Dove sarebbe la forma migliore della randa, adesso, e quanto costa quella che c'e'. Usa le stesse formule della fisica, senza toccare la barca.
// Si giudica con la barca piatta e alla sua velocita', nel vento vero che c'e': una barca sbandata a venti gradi, lenta e mezza in prua al vento sente poca aria, e in quell'aria qualunque vela sembra buona.
// Ogni forma vale quanto spinge avanti, meno quanto costa di lato, meno lo sbandamento che i due non riescono a tenere. Serve alla finestra delle regolazioni e all'assistente. Nessun codice grafico
import { clamp, wrap, smooth, KN } from './wind.js';
import { P, S, sail, DEG as D, svergV, svergC, giuBoma, grasso, limBoma, advice } from './physics.js';
const RA = 1.225, giro = a => { a = wrap(a); return a < -Math.PI / 2 ? a + 2 * Math.PI : a; }, QUALI = ['main', 'vang', 'out', 'cun'], G4 = P.main.map(s => Math.pow(s.z / 3, .11));
const aria = () => ({ w: new Float64Array(4), q: new Float64Array(4), qA: 0, tetto: 1500, costo: .15, tws: 0, c: 1, s: 0, u: 0 }), FOLATE = [.86, 1.14]; // il vento non sta mai fermo: una regolazione deve andare bene anche un po' sopra e un po' sotto, con la scotta dov'e'
export class Meglio {
  constructor() {
    this.lento = aria(); this.pronto = aria(); this.lento.folate = FOLATE.map(aria); // lento: il vento medio, da cui si scelgono le regolazioni; pronto: quello di adesso, raffica compresa, da cui si sceglie la scotta
    this.ind = new Float64Array(16); this.mo = 0; this.bs = 0; this.a = {}; this.t = this.tR = 0; this.r = { fx: 0, fy: 0, m: 0 }; this.x = [.6, .4, .5, 0]; this.y = [0, 0, 0, 0];
    this.o = { main: .6, vang: .4, out: .5, cun: 0, boma: 10 * D, vista: 0, ang: new Float64Array(4), ora: new Float64Array(4), grasso: new Float64Array(4), grassoV: new Float64Array(4), resa: 1, resaS: 1, perde: { vang: 0, out: 0, cun: 0 }, troppo: false }; // main: la scotta giusta con le regolazioni che ci sono; resa: quanto rende la randa rispetto al meglio, resaS: quanto ne toglie la sola scotta; perde: quanta spinta costa ogni regolazione, col segno (sopra zero va tirata, sotto lascata)
  }
  // l'aria sulla randa a barca piatta: vento vero, velocita' della barca, e quanto la piegano fiocco e gennaker
  prendi(A, b, dt, tau) {
    const e = Math.min(1, dt / tau), bs = this.bs; A.tws += (b.w.tws - A.tws) * e; A.c += (Math.cos(b.TWA) - A.c) * e; A.s += (-bs * Math.sin(b.TWA) - A.s) * e; A.u += (b.u - A.u) * Math.min(1, dt / Math.max(tau, 3)); this.arriva(A, A, b, 1); if (A.folate) A.folate.forEach((F, i) => this.arriva(F, A, b, FOLATE[i]));
  }
  arriva(F, A, b, f) {
    const n = Math.hypot(A.c, A.s) || 1, c = A.c / n, s = A.s / n, tw = A.tws * f, u = Math.max(A.u, .85 * Math.min(9, .53 * A.tws / KN) * KN), I = this.ind, V = Math.hypot(tw * c + u, tw * s); F.qA = .5 * RA * V * V;
    for (let i = 0; i < 4; i++) { const g = G4[i], k = i * 4, lx = -tw * g * c - u, ly = tw * g * s, x = lx + I[k + 2] * V, y = ly + I[k + 3] * V; F.w[i] = giro(Math.atan2(ly + I[k + 1] * V, -(lx + I[k] * V))); F.q[i] = .5 * RA * (x * x + y * y) * P.main[i].a * b.dn.eff.main[i]; }
    F.costo = .10 + .10 * Math.max(0, c); F.tetto = Math.max(150, b.rm - this.mo * V * V); // il peso piu' fuori possibile, tolto quello che serve per fiocco e gennaker
  }
  // spinta avanti, di lato e momento di una forma: boma (rad) e regolazioni
  forza(A, boma, scotta, vang, out, cun) {
    const tV = svergV(giuBoma(scotta, vang), A.qA), tC = svergC(cun, A.qA), k = 1 + 9 * ((tV + tC) * .5) ** 2 * 2, r = this.r; r.fx = r.fy = r.m = 0;
    for (let i = 0; i < 4; i++) { const s = P.main[i], w = A.w[i], a = (w - boma - tV * s.f - tC * s.f * s.f) / D, giu = a < 0; sail(giu ? -a : a, grasso(i, out, vang, cun, A.qA), 6.0, k, false); const cl = giu ? -.2 * S.cl : S.cl, sn = Math.sin(w), cs = Math.cos(w), fy = A.q[i] * (cl * cs + S.cd * sn); r.fx += A.q[i] * (cl * sn - S.cd * cs); r.fy += fy; r.m += fy * (s.z + .55); }
    return r;
  }
  // il voto di una forma, in newton. duro: a cercare la migliore, lo sbandamento che nessuno tiene non si accetta; a misurare quella che c'e' costa quanto costa davvero navigare sbandati, e dieci gradi si portano ancora bene
  voto(A, x, duro = 1) { const r = this.forza(A, limBoma(x[0]), x[0], x[1], x[2], x[3]), v = r.fx - A.costo * r.fy - duro * Math.max(0, r.m - A.tetto - (duro < .5 ? 200 : 0)); return A.folate ? .4 * v + .3 * (this.voto(A.folate[0], x, duro) + this.voto(A.folate[1], x, duro * .35)) : v; }
  // la forma migliore partendo da x (che cambia), tenendo ferma la regolazione numero f
  cerca(A, x, f = -1, giri = 3) {
    let best = this.voto(A, x); const p = (k, v, j = -1, z = 0) => { const a = x[k], b = j < 0 ? 0 : x[j]; x[k] = v; if (j >= 0) x[j] = z; const q = this.voto(A, x); if (q > best + 1e-6) best = q; else { x[k] = a; if (j >= 0) x[j] = b; } };
    for (let g = 0; g < giri; g++) { if (f !== 0) { for (let s = 0; s <= .98; s += .07) p(0, s); const s0 = x[0]; for (let i = -6; i <= 6; i++) p(0, clamp(s0 + i * .012, 0, .98)); } for (let k = 1; k < 4; k++) if (k !== f) { const s0 = x[0]; for (let v = 0; v <= 1.001; v += .125) for (let i = f === 0 ? 0 : -2; i <= (f === 0 ? 0 : 2); i++) p(k, Math.min(1, v), 0, clamp(s0 + i * .03, 0, .98)); } }
    return best;
  }
  // da chiamare spesso: la scotta la rifa' dieci volte al secondo, le regolazioni due
  step(b, dt) {
    const o = this.o, T = b.tt.main; if ((this.t -= dt) > 0) return o; const q = .1 - this.t; this.t = .1; if (b.mode !== 'sail' || b.dn.albero || T[0].vento === undefined) { o.resa = o.resaS = 1; return o; }
    const bs = Math.sign(b.boom) || 1, nuovo = bs !== this.bs, piatta = Math.abs(b.phi) < 18 * D; if (nuovo) { this.bs = bs; for (const A of [this.lento, this.pronto]) { A.s = -bs * Math.sin(b.TWA); A.c = Math.cos(b.TWA); if (!A.tws) { A.tws = b.w.tws; A.u = b.u; } } }
    { const V = Math.max(1.5, b.AWS), I = b.inf.o.main, e = nuovo ? .5 : piatta ? Math.min(1, q / 2) : 0; for (let i = 0; i < 16; i++) this.ind[i] += (I[i] * (i & 1 ? bs : 1) / V - this.ind[i]) * e; this.mo += (Math.max(0, -b.windSide * (b.f.jib[1] * 2.6 + b.f.gen[1] * 3.55)) / (V * V) + .95 - this.mo) * e; }
    this.prendi(this.lento, b, q, 7); this.prendi(this.pronto, b, q, 1.4); const L = this.lento, A = this.pronto, x = this.x, y = this.y, qui = [b.sMain, b.vang, b.out, b.cun], tot = Math.max(60, Math.abs(b.f.jib[0]) + Math.abs(b.f.gen[0]) + Math.max(0, this.voto(L, x))), k = nuovo ? 1 : .25;
    if ((this.tR -= q) <= 0 || nuovo) { // le regolazioni: la migliore, e quanto costerebbe ognuna di quelle che ci sono se le altre fossero giuste
      this.tR = .5; const a = advice(b, this.a); for (let i = 0; i < 4; i++) y[i] = a[QUALI[i]]; const vy = this.voto(L, y), vx = this.voto(L, x); if (vy > vx) for (let i = 0; i < 4; i++) x[i] = y[i]; const best = this.cerca(L, x); o.vang += (x[1] - o.vang) * (nuovo ? 1 : .5); o.out += (x[2] - o.out) * (nuovo ? 1 : .5); o.cun += (x[3] - o.cun) * (nuovo ? 1 : .5);
      for (let j = 1; j < 4; j++) { for (let i = 0; i < 4; i++) y[i] = x[i]; y[j] = qui[j]; const v = this.cerca(L, y, j, 2), n = QUALI[j], p = Math.max(0, best - v) / tot * (x[j] >= qui[j] ? 1 : -1); o.perde[n] += (p - o.perde[n]) * (nuovo ? 1 : .5); } }
    // la scotta, col vento di adesso: con le regolazioni giuste (il verde della finestra) e con quelle che ci sono (quello che si puo' dire a chi ha la scotta in mano)
    y[0] = x[0]; for (let i = 1; i < 4; i++) y[i] = x[i]; const M = this.solaScotta(A, y), sB = y[0]; y[0] = b.sMain; for (let i = 1; i < 4; i++) y[i] = qui[i]; const adesso = this.voto(A, qui, .22), m = this.solaScotta(A, y); o.main += (y[0] - o.main) * k; const te = Math.max(60, Math.abs(b.f.jib[0]) + Math.abs(b.f.gen[0]) + Math.max(0, M));
    o.resa += (clamp(1 - Math.max(0, M - adesso) / te, 0, 1) - o.resa) * k; o.resaS += (clamp(1 - Math.max(0, m - adesso) / te, 0, 1) - o.resaS) * k; o.troppo = A.tetto < 700;
    const be = limBoma(sB), tV = svergV(giuBoma(sB, x[1]), A.qA), tC = svergC(x[3], A.qA); o.boma += (be - o.boma) * k; o.vista += (Math.max(0, be - 9 * D) - o.vista) * .12;
    for (let i = 0; i < 4; i++) { const f = P.main[i].f; o.ang[i] += (be + tV * f + tC * f * f - o.ang[i]) * k; o.ora[i] = Math.abs(b.boom) + (T[i].ang * bs - Math.abs(b.boom)); o.grasso[i] = grasso(i, b.out, b.vang, b.cun, b.AWS * b.AWS * .5 * RA); o.grassoV[i] = grasso(i, x[2], x[1], x[3], A.qA); }
    return o;
  }
  solaScotta(A, x) { let best = -1e9, s = x[0]; for (let v = 0; v <= .981; v += .07) { x[0] = v; const q = this.voto(A, x); if (q > best) { best = q; s = v; } } const s0 = s; for (let i = -6; i <= 6; i++) { x[0] = clamp(s0 + i * .012, 0, .98); const q = this.voto(A, x); if (q > best + 1e-6) { best = q; s = x[0]; } } x[0] = s; return best; }
}
