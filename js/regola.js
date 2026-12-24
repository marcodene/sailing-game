// Dove sarebbe la forma migliore della randa, adesso. Prende il vento che ogni altezza della vela riceve davvero (lo sa la fisica) e prova le regolazioni con le stesse formule della fisica, senza toccare la barca:
// quanto spingono avanti, quanto costano di lato, quanto fanno sbandare. Serve alla finestra delle regolazioni e all'assistente. Nessun codice grafico
import { clamp, wrap, smooth } from './wind.js';
import { P, S, sail, DEG as D, svergV, svergC, giuBoma, grasso, limBoma, limScotta, advice } from './physics.js';
const RA = 1.225, giro = a => { a = wrap(a); return a < -Math.PI / 2 ? a + 2 * Math.PI : a; };
export class Meglio {
  constructor() { this.w = new Float64Array(4); this.q = new Float64Array(4); this.o = { main: .6, vang: .4, out: .5, cun: 0, outV: .5, boma: 10 * D, vista: 0, ang: new Float64Array(4), ora: new Float64Array(4), grasso: new Float64Array(4), grassoV: new Float64Array(4), resa: 1, troppo: false }; this.a = {}; this.sb = 0; this.t = 0; this.r = { fx: 0, fy: 0, m: 0 }; } // outV: la tesabase che si consiglia, piu' prudente del conto: contano anche le raffiche
  // spinta avanti, di lato e momento di una forma: boma (rad), svergolamento gia' pronto, grasso dalle regolazioni
  forza(boma, scotta, vang, out, cun) {
    const tV = svergV(giuBoma(scotta, vang), this.qA), tC = svergC(cun, this.qA), k = 1 + 9 * ((tV + tC) * .5) ** 2 * 2, r = this.r; r.fx = r.fy = r.m = 0;
    for (let i = 0; i < 4; i++) { const s = P.main[i], w = this.w[i], a = (w - boma - tV * s.f - tC * s.f * s.f) / D, giu = a < 0; sail(giu ? -a : a, grasso(i, out, vang, cun), 6.0, k, false); const cl = giu ? -.2 * S.cl : S.cl, sn = Math.sin(w), cs = Math.cos(w), fy = this.q[i] * (cl * cs + S.cd * sn); r.fx += this.q[i] * (cl * sn - S.cd * cs); r.fy += fy; r.m += fy * (s.z + .55); }
    return r;
  }
  voto(scotta, vang, out, cun) { const r = this.forza(limBoma(scotta), scotta, vang, out, cun); return r.fx - this.costo * r.fy - Math.max(0, r.m - this.tetto); }
  // da chiamare spesso: rifa' i conti dieci volte al secondo
  step(b, dt) {
    this.sb += ((b.q.sb || 0) - this.sb) * Math.min(1, dt / 1.2); if ((this.t -= dt) > 0) return this.o; this.t = .1;
    const T = b.tt.main, bs = Math.sign(b.boom) || 1, o = this.o; this.qA = .5 * RA * b.AWS * b.AWS; if (b.mode !== 'sail' || b.dn.albero || T[0].vento === undefined) { o.resa = 1; return o; }
    for (let i = 0; i < 4; i++) { const w = giro(T[i].vento * bs), V = T[i].V; o.grasso[i] = grasso(i, b.out, b.vang, b.cun); this.w[i] += (w - this.w[i]) * (Math.abs(w - this.w[i]) > .5 ? 1 : .35); this.q[i] += (.5 * RA * V * V * P.main[i].a * b.dn.eff.main[i] - this.q[i]) * .35; o.ora[i] = Math.abs(b.boom) * (Math.sign(b.boom) === bs ? 1 : -1) + (T[i].ang * bs - Math.abs(b.boom)); }
    // il lato costa: lo scafo scarroccia e la deriva frena. Il peso piu' fuori possibile e' il tetto dello sbandamento
    this.costo = .10 + .10 * Math.max(0, Math.cos(b.TWA)); const boma = Math.abs(b.boom), r = this.forza(boma, b.sMain, b.vang, b.out, b.cun), m0 = r.m; this.tetto = Math.max(150, b.rm - (this.sb - m0)); const adesso = r.fx - this.costo * r.fy - Math.max(0, m0 - this.tetto), fx0 = r.fx;
    let { main: s, vang: v, out: u, cun: c } = advice(b, this.a), best = this.voto(s, v, u, c); const prova = (S1, V1, U1, C1) => { const x = this.voto(S1, V1, U1, C1); if (x > best + 1e-6) { best = x; s = S1; v = V1; u = U1; c = C1; } };
    for (let g = 0; g < 3; g++) { for (let x = 0; x <= .98; x += .02) prova(x, v, u, c); const s0 = s; for (let y = 0; y <= 1.001; y += .1) for (let x = -3; x <= 3; x++) prova(clamp(s0 + x * .02, 0, .98), Math.min(1, y), u, c); for (let y = 0; y <= 1.001; y += .125) prova(s, v, y, c); for (let y = 0; y <= 1.001; y += .125) prova(s, v, u, y); }
    // la scelta cambia piano: due forme quasi uguali non si alternano
    const k = .25, tV = svergV(giuBoma(s, v), this.qA), tC = svergC(c, this.qA); o.main += (s - o.main) * k; o.vang += (v - o.vang) * k; o.out += (u - o.out) * k; o.outV += (.5 * (u + this.a.out) - o.outV) * k; for (let i = 0; i < 4; i++) o.grassoV[i] = grasso(i, i < 2 ? o.outV : b.out, b.vang, i < 2 ? b.cun : o.cun); o.vista += (Math.max(0, limBoma(s) - 9 * D) - o.vista) * .12; o.cun += (c - o.cun) * k; const be = limBoma(s); o.boma += (be - o.boma) * k; for (let i = 0; i < 4; i++) { const f = P.main[i].f; o.ang[i] += (be + tV * f + tC * f * f - o.ang[i]) * k; }
    const tot = Math.max(60, Math.abs(fx0 + b.f.jib[0] + b.f.gen[0])); o.resa += (clamp(1 - Math.max(0, best - adesso) / tot, 0, 1) - o.resa) * k; o.troppo = this.tetto < 700; return o;
  }
}
