// Il contatto fra lo scafo e l'acqua, fetta per fetta. Legge la barca disegnata e l'acqua che si vede, non cambia niente.
// Da qui nascono baffo di prua, spruzzi, scia e schiuma: dove lo scafo entra nell'acqua, quanta ne sposta, quanto in fretta e da che parte la lancia.
//
// Un pezzo d'acqua fermo nel lago vede passare lo scafo dalla prua alla poppa: finche' la parte immersa cresce viene spinto in fuori, dove cala torna indietro.
// Quanto in fretta cresce lo dicono la velocita' (la barca avanza), il beccheggio, i sussulti e le onde: d/dt = d/dt a bordo - u d/dx.
import { clamp, lerp, smooth } from './wind.js';
const G = 9.81;
// quote a cui si misura ogni sezione, da 0 (chiglia) a 1 (falchetta): fitte in basso, dove il fondo e' piatto e pochi centimetri d'acqua fanno mezza barca
export const QUOTE = [0, .012, .035, .08, .145, .24, .38, .56, .78, 1];

// Sezioni dello scafo prese dal pezzo disegnato: vale per qualunque barca. pos e idx: vertici e triangoli della pelle; n fette da poppa a prua
export function sagoma(pos, idx, n = 32) {
  let x0 = 1e9, x1 = -1e9; for (let i = 0; i < pos.length; i += 3) { x0 = Math.min(x0, pos[i]); x1 = Math.max(x1, pos[i]); }
  const q = QUOTE.length, dx = (x1 - x0) / n, Y = new Float32Array(n * q), Z = new Float32Array(n * q), X = Float32Array.from({ length: n }, (_, i) => x0 + (i + .5) * dx), seg = Array.from({ length: n }, () => []), t = [0, 1, 2];
  for (let k = 0; k < idx.length; k += 3) { // i triangoli che ogni piano taglia, come segmenti (quota, lato)
    const v = t.map(e => idx[k + e] * 3), a = Math.min(...v.map(j => pos[j])), b = Math.max(...v.map(j => pos[j]));
    for (let i = Math.max(0, Math.ceil((a - X[0]) / dx)); i < n && X[i] <= b; i++) { const p = []; for (const e of t) { const A = v[e], B = v[(e + 1) % 3], da = pos[A] - X[i], db = pos[B] - X[i]; if (da * db < 0) { const f = da / (da - db); p.push(lerp(pos[A + 1], pos[B + 1], f), Math.abs(lerp(pos[A + 2], pos[B + 2], f))); } } if (p.length === 4) seg[i].push(p); }
  }
  for (let i = 0; i < n; i++) {
    let lo = 1e9, hi = -1e9; for (const s of seg[i]) { lo = Math.min(lo, s[0], s[2]); hi = Math.max(hi, s[0], s[2]); }
    for (let k = 0; k < q; k++) { const y = lerp(lo + 1e-4, hi - 1e-4, QUOTE[k]); let z = 0; if (k) for (const [a, za, b, zb] of seg[i]) if ((a - y) * (b - y) <= 0 && a !== b) z = Math.max(z, lerp(za, zb, (y - a) / (b - a))); Y[i * q + k] = y; Z[i * q + k] = k ? Math.max(z, Z[i * q + k - 1]) : 0; }
  }
  return { n, q, dx, x0, x1, X, Y, Z };
}

// Quello che si sa di ogni fetta. D dritta, S sinistra. Le posizioni sul pelo dell'acqua sono in metri: avanti dalla barca (la x della fetta) e a dritta (d, con segno)
const CAMPI = ['aD', 'aS', 'dD', 'dS', 'fD', 'fS', 'cD', 'cS', 'pD', 'pS', 'tD', 'tS', 'nD', 'nS'];
export class Contatto {
  constructor(sag, massa = 220) {
    const n = sag.n; this.s = sag; this.massa = massa; this.n = n;
    // a: area immersa di quel lato (m2). d: dove il pelo dell'acqua tocca lo scafo. f: quanto e' affondato, in media, quel lato (m). c: area spostata al secondo (m2/s), sopra zero verso fuori. p: velocita' con cui il contatto corre in fuori (m/s). t: inclinazione dello scafo dove esce dall'acqua (rad, 0 piatto)
    for (const c of CAMPI) this[c] = new Float32Array(n); this.oD = new Float32Array(n * 2); this.oS = new Float32Array(n * 2); // area e bordo del passo prima
    this.hD = new Float32Array(n); this.hS = new Float32Array(n); this.lD = new Float32Array(n); this.lS = new Float32Array(n); this.g1 = new Float32Array(n); this.g2 = new Float32Array(n); this.b = new Uint8Array(n); // quota dell'acqua ai due lati; b: fetta bagnata
    this.P = new Float32Array(n * 6); this.V = new Float32Array(n * 6); this.I = new Float32Array(n * 2); // punto del contatto e velocita' del getto nel mondo (x, y, z di three), dritta e poi sinistra; quanta acqua lancia (m2/s)
    this.ok = false; this.vol = 0; this.sopra = 1; this.poppa = { d: 0, s: 0, f: 0, secco: 0 }; this.prua = 0; this.tot = [0, 0]; this.qui = this.li = 0;
  }
  // M: matrice della barca disegnata; acqua(x, y): quota del pelo nel mondo; b: stato della barca (solo letto)
  passo(b, M, acqua, dt) {
    const { s, n } = this, q = s.q, up = M[5]; if (b.mode !== 'sail' || up < .5) { this.vuoto(); return this; }
    if (this.ok && Math.hypot(M[12] - this.qui, M[14] - this.li) > 1.5) this.vuoto(); this.qui = M[12]; this.li = M[14]; // barca spostata di colpo (nuova partenza): si ricomincia, senza uno schizzo finto
    const u = b.u, v = b.v, X = s.X, Y = s.Y, Z = s.Z, L = .42, k0 = this.ok ? clamp(dt / .030, 0, 1) : 1, k1 = this.ok ? clamp(dt / .10, 0, 1) : 1, g = this.g1, h2 = this.g2, inv = 1 / Math.max(dt, .004); let vol = 0, prua = -1;
    const lato = (i, z) => acqua(M[0] * X[i] + M[12] + M[8] * z, -(M[2] * X[i] + M[14] + M[10] * z)); for (let i = 0; i < n; i++) if (i % 2 === 0 || i === n - 1) { this.hD[i] = lato(i, L); this.hS[i] = lato(i, -L); } for (let i = 1; i < n - 1; i += 2) { this.hD[i] = (this.hD[i - 1] + this.hD[i + 1]) / 2; this.hS[i] = (this.hS[i - 1] + this.hS[i + 1]) / 2; } // una fetta ogni 14 cm: l'acqua si misura una fetta si' e una no
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), z = Math.min(n - 1, i + 2); this.lD[i] = (this.hD[a] + 2 * this.hD[i] + this.hD[z]) / 4; this.lS[i] = (this.hS[a] + 2 * this.hS[i] + this.hS[z]) / 4; } // le increspature piu' corte dello scafo ci sbattono contro e tornano indietro, non lo fanno affondare: si sentono le onde da un metro in su
    for (let i = 0; i < n; i++) {
      const x = X[i], cy = M[1] * x + M[13], hD = this.lD[i], hS = this.lS[i], a = ((hD + hS) / 2 - cy) / up, sg = ((hD - hS) / (2 * L) - M[9]) / up, o = i * q;
      // il pelo dell'acqua nella sezione e' la retta y = a + sg z: si percorre lo scafo dalla chiglia in su, da una parte e dall'altra
      for (let e = 0; e < 2; e++) {
        const g = e ? -sg : sg, A = e ? this.aS : this.aD, dove = e ? this.dS : this.dD, giu = e ? this.fS : this.fD, ang = e ? this.tS : this.tD; let ar = 0, z1 = -1, tg = 0, prima = Y[o] - a, primaZ = 0, pr = 0;
        for (let k = 1; k < q; k++) {
          const zk = Z[o + k], yk = Y[o + k], gk = yk - a - g * zk; if (prima < 0 || gk < 0) {
            let za = primaZ, ga = prima, zb = zk, gb = gk; if (ga > 0) { za = lerp(primaZ, zk, prima / (prima - gk)); ga = 0; } if (gb > 0) { zb = lerp(primaZ, zk, prima / (prima - gk)); gb = 0; z1 = zb; tg = Math.atan2(yk - Y[o + k - 1], Math.max(zk - primaZ, 1e-4)); } else { z1 = zk; tg = Math.atan2(yk - Y[o + k - 1], Math.max(zk - primaZ, 1e-4)); }
            ar -= (ga + gb) / 2 * (zb - za); pr = Math.max(pr, -ga, -gb); }
          prima = gk; primaZ = zk; }
        A[i] = ar; giu[i] = z1 > .02 ? ar / z1 : pr; ang[i] = tg; dove[i] = z1 < 0 ? NaN : e ? -z1 : z1;
      }
      if (this.aD[i] + this.aS[i] < 1e-5) { this.b[i] = 0; this.dD[i] = this.dS[i] = 0; } else { this.b[i] = 1; prua = i; // un fianco tutto fuori: il pelo finisce dall'altra parte della chiglia
        if (Number.isNaN(this.dD[i])) this.dD[i] = this.interno(o, a, -sg, -1); if (Number.isNaN(this.dS[i])) this.dS[i] = this.interno(o, a, sg, 1); }
      vol += (this.aD[i] + this.aS[i]) * s.dx;
    }
    // quanto in fretta la fetta d'acqua viene spinta in fuori
    for (let e = 0; e < 2; e++) {
      const A = e ? this.aS : this.aD, B = e ? this.dS : this.dD, C = e ? this.cS : this.cD, W = e ? this.pS : this.pD, O = e ? this.oS : this.oD, N = e ? this.nS : this.nD, sg = e ? -1 : 1;
      for (let i = 0; i < n; i++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), h = s.dx * (i1 === n - 1 && i === n - 1 ? 2 : i1 - i0), Aa = i === n - 1 ? 0 : A[i1], Ba = (i === n - 1 ? 0 : B[i1]) * sg, da = (Aa - A[i0]) / h, db = (Ba - B[i0] * sg) / h, ta = this.ok ? clamp((A[i] - O[i * 2]) * inv, -1.5, 1.5) : 0, tb = this.ok && this.b[i] ? clamp((B[i] * sg - O[i * 2 + 1]) * inv, -4, 4) : 0;
        const fi = v + b.r * s.X[i]; g[i] = ta - u * da + fi * sg * (e ? this.fS[i] : this.fD[i]); h2[i] = tb - u * db + fi * sg; }
      for (let i = 0; i < n; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), c = (g[i0] + 2 * g[i] + g[i1]) / 4, w = (h2[i0] + 2 * h2[i] + h2[i1]) / 4; C[i] += (c - C[i]) * (c > C[i] ? k0 : k1); W[i] = w; N[i] = c; }
      for (let i = 0; i < n; i++) { O[i * 2] = A[i]; O[i * 2 + 1] = B[i] * sg; }
    }
    this.vol = vol; this.prua = prua < 0 ? 0 : clamp((X[prua] - s.x0) / (s.x1 - s.x0), 0, 1);
    const V0 = this.massa / 1000 * clamp(b.peso ?? 1, 0, 4); this.sopra = vol > .004 ? clamp(V0 / vol, .3, 5) : 0; // in planata la barca sta su anche per la corsa: l'acqua la spinge piu' di quanto direbbe l'immersione
    { const f = (this.fD[0] + this.fS[0]) / 2, p = this.poppa; p.d = this.b[0] ? this.dD[0] : 0; p.s = this.b[0] ? this.dS[0] : 0; p.f = this.b[0] ? f : 0; p.secco = this.b[0] ? smooth(1.5, 3, u / Math.sqrt(G * Math.max(f, .015))) : 1; } // secco: l'acqua si stacca dallo specchio e non lo bagna piu'
    this.getti(b, M, k0, k1); this.ok = true; return this;
  }
  interno(o, a, g, lato) { const { q, Y, Z } = this.s; let p = Y[o] - a, z0 = 0; for (let k = 1; k < q; k++) { const z = Z[o + k], c = Y[o + k] - a - g * z; if (p >= 0 && c < 0) return lato * lerp(z0, z, p / (p - c)); p = c; z0 = z; } return 0; }
  // Il getto. Dove il contatto corre in fuori l'acqua schizza via col doppio della sua velocita', perpendicolare alla linea del contatto (la corrente si riflette sulla linea di ristagno: Savitsky e Morabito 2010) e lungo la pelle dello scafo
  getti(b, M, k0, k1) {
    const { s, n, P, V, I } = this, F = [Math.sin(b.psi), -Math.cos(b.psi)], R = [Math.cos(b.psi), Math.sin(b.psi)], u = Math.abs(b.u); let tot = 0; this.tot[0] = this.tot[1] = 0;
    for (let e = 0; e < 2; e++) {
      const B = e ? this.dS : this.dD, C = e ? this.nS : this.nD, W = e ? this.pS : this.pD, T = e ? this.tS : this.tD, f = e ? this.fS : this.fD, sg = e ? -1 : 1, H = e ? this.hS : this.hD;
      for (let i = 0; i < n; i++) {
        const j = (e * n + i) * 3, x = s.X[i], z = B[i], cx = M[0] * x + M[12], cy = M[1] * x + M[13], cz = M[2] * x + M[14], o = (this.hD[i] + this.hS[i]) / 2; P[j] = cx + M[8] * z; P[j + 1] = lerp(o, H[i], clamp(Math.abs(z) / .42, 0, 1.6)); P[j + 2] = cz + M[10] * z;
        const w = W[i], q = e * n + i; let k = 0; if (this.b[i] && w > 0) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), t = clamp(-((i === n - 1 ? 0 : B[i1]) - B[i0]) * sg / (s.dx * (i === n - 1 ? 2 : i1 - i0)), 0, 3), co = 1 / Math.sqrt(1 + t * t), cn = Math.min(2 * w * co, u + .6), out = cn * co, av = cn * t * co; // t: di quanto la linea del contatto si apre andando verso poppa
        const an = clamp(T[i] + sg * Math.asin(clamp(M[9], -1, 1)), .06, 1.05), ca = Math.cos(an), sa = Math.sin(an); // inclinazione dello scafo li', con lo sbandamento
        const e2 = (out * out) / (2 * G); k = smooth(.12, .45, e2) * Math.max(0, C[i]) * smooth(0, .02, f[i]);
        const z1 = k > I[q] ? 1 : k / Math.max(I[q], 1e-4); V[j] += (F[0] * av + R[0] * sg * out * ca - V[j]) * z1; V[j + 1] += (out * sa - V[j + 1]) * z1; V[j + 2] += (F[1] * av + R[1] * sg * out * ca - V[j + 2]) * z1; } // il velo tiene la direzione del colpo piu' forte
        I[q] += (k - I[q]) * (k > I[q] ? k0 : k1); if (I[q] < 1e-4) { I[q] = 0; if (!k) V[j] = V[j + 1] = V[j + 2] = 0; } tot += I[q] * s.dx; this.tot[e] += I[q] * s.dx; } } // l'acqua lanciata non si spegne di colpo: sale in tre centesimi, cala in un decimo
    this.getto = tot;
  }
  vuoto() { for (const c of CAMPI) this[c].fill(0); this.I.fill(0); this.b.fill(0); this.ok = false; this.vol = 0; this.sopra = 0; this.getto = 0; this.tot[0] = this.tot[1] = 0; Object.assign(this.poppa, { d: 0, s: 0, f: 0, secco: 1 }); }
}
