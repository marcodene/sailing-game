// Chi tocca l'acqua, dove e quanto. Una lista sola: la leggono onde, schiuma, spruzzi e suono, cosi' vanno sempre d'accordo.
// Legge la fisica e non la cambia mai. Niente grafica: le prove girano con Node (test/contatto.test.mjs).
import { clamp, lerp, smooth } from './wind.js';
import { FETTE, GAL } from './physics.js';
const G = 9.81, RW = 1000;

// Una barca nuova e' una riga nuova. Sezioni da poppa a prua a passo costante: chiglia, spigolo e falchetta sono il contorno che taglia il pelo dell'acqua.
// carico: quanti newton regge ogni sezione. pale: quello che resta immerso anche quando lo scafo salta
export const SCAFI = {
  '29er': {
    n: FETTE.n, passo: FETTE.d, x0: FETTE.x0, poppa: -2.15, prua: 2.30,
    chiglia: FETTE.k, spigolo: FETTE.l, largo: FETTE.w, alto: FETTE.g, fondo: FETTE.p, massa: GAL.ca, // fondo: pendenza del fondo; massa: quanta acqua si muove con lo scafo
    pale: [{ tipo: 'deriva', x: -.04, corda: .30, giu: b => .12 + .43 * b.der }, { tipo: 'timone', x: -2.42, corda: .22, giu: b => (b.noRud ? 0 : .45) }],
    carico: carico29
  }
};

// Le formule sono quelle di galleggia() in physics.js, rifatte da fuori: galleggiamento piu' la parte dovuta alla corsa.
// d: immersione, V: quanto in fretta l'acqua sale contro il fondo, ur: velocita' dell'acqua lungo lo scafo. Scrive in o: B (peso retto da ferma) e L (corsa e urto)
const AF = FETTE.l.map(l => 2 * l * FETTE.d), BF = FETTE.l.map((l, i) => 2.6 * (FETTE.w[i] - l) * FETTE.d);
function carico29(i, d, V, ur, u, o) {
  const q = d < GAL.su ? d / GAL.su : 1, ar = d < .0376 ? AF[i] * d * d * 13.3 : AF[i] * (d - .0188) + (d > .1 ? BF[i] * (d - .1) * (d - .1) : 0); let B = RW * G * ar;
  if (i < 2) B *= 1 - (i ? .25 : .5) * smooth(2.5, 5, u); // allo specchio di poppa l'acqua si stacca
  let c = RW * AF[i] * q * (.5 * GAL.cl * FETTE.r[i] * Math.abs(ur) + GAL.cw + .5 * GAL.cd * Math.abs(V)); if (V < 0) c *= lerp(1, GAL.cs, smooth(2.5, 5.5, u));
  const L = Math.max(-B, c * V); o.B = B; o.L = L; o.q = q; return o;
}

const FERMO = { y: 0, p: 0, r: 0 }, O = { B: 0, L: 0, q: 0 };
// una zona di contatto. lato: -1 sinistra, 1 dritta. Posizioni nel mondo (x est, y nord, q quota), forze in newton
const tocco = (tipo, i, lato) => ({
  tipo, i, lato, k: 0, // k: quanto tocca, 0..1
  x: 0, y: 0, q: 0, // centro della zona bagnata, e quota dell'acqua li'
  bx: 0, by: 0, bq: 0, nx: 0, ny: 0, // dove l'acqua si stacca dallo scafo, e verso che parte
  lun: 0, lar: 0, imm: 0, // lunghezza e larghezza della zona, immersione, metri
  N: 0, din: 0, colpo: 0, serbo: 0, // newton in tutto; quelli dovuti a corsa e urto; newton per secondo dell'acqua messa in moto rientrando, e quanti chi muove le onde deve ancora usare
  ur: 0, cad: 0, botta: 0 // velocita' dell'acqua lungo lo scafo; quanto in fretta la sezione affonda; a che velocita' ha picchiato, che si spegne in un decimo o due. m/s
});

export class Contatto {
  constructor(forma = '29er') {
    const F = this.F = SCAFI[forma]; this.t = null; this.scafo = []; for (let i = 0; i < F.n; i++) for (const s of [-1, 1]) this.scafo.push(tocco('scafo', i, s)); this.pale = F.pale.map((p, i) => tocco(p.tipo, i, 0)); this.lista = [...this.scafo, ...this.pale];
    this.A = new Float64Array(F.n * 8); this.E = new Float64Array(F.n * 4); this.Q = new Float64Array(F.n); this.d = new Float64Array(F.n); this.zs = F.chiglia.map((k, i) => k + Math.min(.13, (F.alto[i] - k) * .34)); this.azzera();
  }
  azzera() { this.Q.fill(1); this.t = null; for (const c of this.lista) c.k = c.N = c.din = c.colpo = c.serbo = c.botta = 0; this.bagnato = 1; this.peso = this.din = this.colpo = 0; this.stacco = this.F.prua; this.coda = this.F.poppa; this.aria = 0; this.vx = this.vy = this.u = 0; this.fx = 0; this.fy = 1; }
  // b: una barca della fisica; waves: le sue onde. posa: di quanto la barca disegnata si scosta da quella della fisica (boat3d: assetto). pelo(x, y): quota in piu' delle increspature disegnate
  leggi(b, waves, posa, pelo) {
    const F = this.F, n = F.n, A = this.A, E = this.E, P = posa || FERMO, dt = this.t === null ? 0 : clamp(b.t - this.t, 0, .1); if (this.t !== null && (b.t < this.t - 1e-6 || b.t - this.t > .5)) { this.azzera(); return this.leggi(b, waves, posa, pelo); } this.t = b.t;
    const sp = Math.sin(b.psi), cp = Math.cos(b.psi), vela = b.mode === 'sail'; if (waves) waves.fila(b.x + sp * F.x0, b.y + cp * F.x0, b.t, sp, cp, F.passo, n, A, E); else A.fill(0);
    const st = Math.sin(b.pitch), ct = Math.cos(b.pitch), pv = b.pitch + P.p, sv = Math.sin(pv), cv = Math.cos(pv), fi = vela ? b.phi + P.r : 0, sf = Math.sin(fi), cf = Math.cos(fi), u = b.u;
    this.vx = b.u * sp + b.v * cp; this.vy = b.u * cp - b.v * sp; this.u = u; this.fx = sp; this.fy = cp; let bag = 0, SL = 0, peso = 0, din = 0, colpo = 0, davanti = -9, dietro = 9, prima = null, ult = -1;
    for (let i = 0; i < n; i++) {
      const k = i * 8, X = F.x0 + i * F.passo, x = X * ct, l = F.spigolo[i], s = this.scafo[i * 2], r = this.scafo[i * 2 + 1], cx = b.x + sp * x, cy = b.y + cp * x, hw = A[k] + (pelo ? pelo(cx, cy) : 0), sy = A[k + 2]; SL += l;
      const d = this.d[i] = A[k] - b.heave - X * st - F.chiglia[i] * ct, ur = u - A[k + 3], V = vela ? ur * (st + F.fondo[i]) + A[k + 5] - b.heaveV - x * b.pitchV : 0;
      const V0 = Math.max(V, s.cad); s.k = r.k = s.N = r.N = s.din = r.din = s.colpo = r.colpo = s.imm = r.imm = s.lar = r.lar = 0; s.cad = r.cad = V; s.botta = r.botta = s.botta * Math.exp(-dt / .11); s.ur = r.ur = ur; s.lun = r.lun = F.passo;
      if (!vela) { O.B = d > -.3 ? 126 : 0; O.L = 0; O.q = d > -.3 ? 1 : 0; } // coricata: per ora pesa come prima, poco e uguale dappertutto
      else if (d > 0) F.carico(i, d, V, ur, u, O); else O.B = O.L = O.q = 0;
      // l'acqua che una sezione deve mettere in moto quando rientra: e' il colpo dell'atterraggio
      const J = vela && O.q > this.Q[i] ? F.massa * RW * Math.PI / 2 * l * l * F.passo * (O.q - this.Q[i]) * Math.max(0, V) : 0; if (vela && O.q > .02 && this.Q[i] <= .02 && dt > 0) s.botta = r.botta = Math.max(s.botta, V0); this.Q[i] = O.q;
      if (O.q > 0) { if (dietro > 8) dietro = prima === null ? F.poppa : X - F.passo * clamp(d / (d - prima), 0, 1); davanti = i === n - 1 ? X + (F.prua - X) * smooth(0, .12, d) : X; ult = i; } else if (ult === i - 1 && prima !== null) davanti += F.passo * clamp(prima / (prima - d), 0, 1); prima = d;
      bag += l * O.q; if (!(O.q > 0)) continue; peso += O.B + O.L; din += Math.max(0, O.L); colpo += J;
      // dove il pelo dell'acqua taglia il contorno, da una parte e dall'altra, con lo sbandamento vero
      const H0 = b.heave + P.y + X * sv - hw, alt = (y, z) => H0 + cv * (y * cf - z * sf) - sy * (z * cf + y * sf), hk = alt(F.chiglia[i], 0); let qs = 0, qr = 0;
      for (const c of [s, r]) {
        const g = c.lato, hs = alt(this.zs[i], g * l), hg = alt(F.alto[i], g * F.largo[i]); let a = 0, e = 0, fu = Math.min(hk, hs); // a, e: dove comincia e dove finisce la parte bagnata, in larghezza sulla barca; fu: il punto piu' fondo
        if (vela && fu < 0) { if (hs < 0) { e = hg >= 0 ? lerp(l, F.largo[i], hs / (hs - hg)) : F.largo[i]; a = hk >= 0 ? l * hk / (hk - hs) : 0; } else e = l * hk / (hk - hs); } else if (!vela) { e = l; fu = -.05; }
        const ye = e <= l ? lerp(F.chiglia[i], this.zs[i], e / l) : lerp(this.zs[i], F.alto[i], (e - l) / Math.max(.001, F.largo[i] - l)), ze = g * e * cf + ye * sf, zm = g * (a + e) / 2 * cf + F.chiglia[i] * sf;
        c.lar = Math.max(0, e - a) * cf; c.imm = Math.max(0, -fu); c.x = cx + cp * zm; c.y = cy - sp * zm; c.q = hw + sy * zm; c.bx = cx + cp * ze; c.by = cy - sp * ze; c.bq = hw + sy * ze; c.nx = cp * g; c.ny = -sp * g; c.k = O.q * smooth(0, .02, c.imm); if (g < 0) qs = c.lar * c.imm; else qr = c.lar * c.imm; }
      const S = qs + qr, ps = S > 1e-6 ? qs / S : .5; s.N = (O.B + O.L) * ps; r.N = (O.B + O.L) * (1 - ps); s.din = Math.max(0, O.L) * ps; r.din = Math.max(0, O.L) * (1 - ps); s.colpo = J * ps; r.colpo = J * (1 - ps); s.serbo += s.colpo; r.serbo += r.colpo; }
    this.bagnato = bag / SL; this.peso = peso; this.din = din; this.colpo = colpo; this.dt = dt; this.stacco = davanti > -8 ? Math.min(F.prua, davanti) : this.stacco; this.coda = dietro < 8 ? dietro : this.coda; this.aria = vela && bag < .02 * SL ? this.aria + dt : 0;
    for (let j = 0; j < this.pale.length; j++) { const c = this.pale[j], p = F.pale[j], X = p.x, x = X * ct, m = clamp(Math.round((X - F.x0) / F.passo), 0, n - 1) * 8, hw = A[m] + A[m + 1] * (X - F.x0 - F.passo * m / 8), giu = vela ? p.giu(b) : 0, pt = b.heave + X * st, imm = hw - (pt - giu * cf); // immersione della punta
      c.x = c.bx = b.x + sp * x; c.y = c.by = b.y + cp * x; c.q = c.bq = hw; c.nx = cp; c.ny = -sp; c.lun = p.corda; c.lar = .03; c.imm = clamp(imm, 0, giu + .3); c.k = giu > 0 ? smooth(0, .08, imm) : 0; c.ur = u - A[m + 3]; c.N = 0; c.cad = 0; }
    return this;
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
