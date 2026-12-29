// Portare la barca fra onde piu' grandi di lei. Serve al computer quando timona e all'assistente che consiglia la rotta. Nessun codice grafico.
// Un'onda alta venti metri che non si rompe e' una collina che passa: la barca sale, scende, e scendendo corre. Quella che si rompe e' un muro d'acqua bianca a trenta nodi: di traverso rovescia la barca, da dietro la spinge e la gira, da davanti la ributta indietro.
// Si rompe solo nei picchi. Percio' si guarda avanti di un'onda e mezza e si cerca la strada che passa dalle spalle; se non c'e', la si prende con la poppa dritta all'onda, o la si supera prima che crolli.
import { clamp, lerp, smooth, wrap, KN } from './wind.js';
const D = Math.PI / 180, G = 9.81, N = 22, H = .8, ROTTE = [0, -10, 10, -22, 22, -38, 38, -56, 56, -78, 78];
// velocita' di un 29er sull'acqua piatta, m/s: basta a immaginare dove saremo
export const passoBarca = (kn, twa, gen) => { const a = twa / D, su = Math.min(9, .53 * kn), lar = gen ? Math.min(18, 1.05 * kn) : Math.min(13, .72 * kn); return KN * (a < 45 ? su * smooth(25, 45, a) : lerp(su, lar, smooth(45, gen ? 125 : 100, a)) * (gen ? 1 : lerp(1, .72, smooth(120, 172, a)))); };
export class Oceano {
  constructor() { this.t = 0; this.d = 0; this.o = { alta: 0, fase: 0, quota: 0, rompe: 0, pend: 0 }; this.rischio = 0; this.meglio = 0; this.arriva = 9; }
  // che cosa succede a tenere quella rotta: quanta acqua bianca ci arriva addosso e come la si prende. psi0: prua di adesso, P: prua voluta
  strada(b, W, P, kn, gen, twd) {
    const o = this.o; let x = b.x, y = b.y, psi = b.psi, V = Math.max(1, b.u), J = 0, t = b.t, quando = 99; const cx = b.w.cx || 0, cy = b.w.cy || 0; const di = Math.atan2(W.dx, W.dy);
    for (let i = 1; i <= N; i++) {
      psi += clamp(wrap(P - psi), -.6 * H, .6 * H); const s = Math.sin(psi), c = Math.cos(psi); t += H; const dl = Math.cos(psi - di); // dl: 1 con la poppa all'onda, -1 con la prua
      W.lunga(x, y, t, o); const uo = G / W.c0 * o.quota * dl, Vp = passoBarca(kn, Math.abs(wrap(twd - psi)), gen); V += clamp(-G * o.pend * dl - (V - uo - Vp) * .33, -4, 4) * H; V = clamp(V, .5, 20); x += s * V * H + cx * H; y += c * V * H + cy * H;
      const f = o.fase, dentro = o.rompe * smooth(-.75, -.25, f) * smooth(2.2, 1.5, f); // un po' di margine davanti e dietro la cresta
      if (dentro > .02) { const tr = 1 - dl * dl, urto = clamp(1 - V * dl / W.c0, 0, 2); J += dentro * (.30 + 1.6 * tr + (dl < 0 ? 1.2 : 0)) * (.35 + urto) * (i < 8 ? 1.25 : 1) * H; if (dentro > .25 && quando > 90) quando = i * H; }
      else { const ripida = Math.max(0, Math.abs(o.pend) - .34); if (ripida > 0) J += ripida * (1 - dl * dl) * 1.2 * H; } // anche senza frangente, di traverso su una faccia di trenta gradi si sta male
    }
    this.fuori = quando; return J;
  }
  // La rotta da tenere: quella voluta, se e' libera; altrimenti la piu' vicina che lo e'. twa e min in radianti, lato: +1 vento da dritta
  rotta(b, W, twa, lato, dt, o = {}) {
    if ((this.t -= dt) <= 0) {
      this.t = .4; const kn = b.w.tws / KN, gen = b.hoist > .5, twd = b.w.twd, lo = o.min ?? 44 * D, hi = o.max ?? (gen ? 150 : 166) * D; let best = 1e9, bd = 0, ora = 1e9; this.rischio = this.strada(b, W, wrap(twd - lato * clamp(twa, lo, hi)), kn, gen, twd); this.arriva = this.fuori;
      for (const g of ROTTE) { const a = clamp(twa + g * D, lo, hi), J = (g ? this.strada(b, W, wrap(twd - lato * a), kn, gen, twd) : this.rischio) + Math.abs(a - twa) / D * .0085, q = Math.abs(g * D - this.d) < 1e-6 ? J - .12 : J; if (q < best) { best = q; bd = g * D; } if (!g) ora = J; }
      this.d = bd; this.meglio = best; }
    return this.d;
  }
}
