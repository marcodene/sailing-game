// Uno e' in acqua e la barca la porta il computer: come si torna a prenderlo. Vele giu' o lasche subito; se e' li' accanto ci si ferma e arriva lui; altrimenti si torna, si passa un po' sottovento e si risale verso di lui di bolina larga, piano, con le vele che si aprono per fermarsi.
// E' il modo che si insegna sulle derive (docs/FONTI.md). Decide solo la meta (ai.goal): timone, scotte e pesi restano quelli di sempre. Nessun codice grafico
import { clamp, lerp, smooth, wrap, KN } from './wind.js';
const D = Math.PI / 180;
export const VICINO = 13; // metri: sotto questa distanza conviene fermarsi e aspettare che arrivi a nuoto
export class Recupero {
  constructor(ai) { this.ai = ai; this.fase = ''; this.t = 0; }
  chi() { const u = this.ai.b.uomo; return u.crew || u.helm; }
  inizia() { const a = this.ai; this.fase = 'frena'; this.t = this.tot = 0; this.prima = { noGen: a.noGen, goal: { ...a.goal } }; this.lato = 0; this.d0 = 0; a.man = null; a.manReq = null; a.I = 0; }
  fine() { const a = this.ai, b = a.b; a.noGen = this.prima.noGen; a.goal = { ...this.prima.goal, side: b.windSide, hold: false, frena: false }; a.manT = 0; a.upT = Math.min(a.upT, .5); a.trapWant = false; this.fase = ''; }
  // trenta volte al secondo, prima di timone e scotte. Torna falso quando non c'e' piu' niente da fare
  step(dt) {
    const a = this.ai, b = a.b, u = this.chi(); if (!u) { if (this.fase) this.fine(); return false; } if (!this.fase) this.inizia(); this.t += dt; this.tot += dt; const g = a.goal; a.noGen = true; a.hoistWant = false; if (a.ctl.hoist && b.hoist > 0) b.cmd.gen_up = false;
    const twd = a.twdS ?? b.w.twd, ux = Math.sin(twd), uy = Math.cos(twd), dx = u.x - b.x, dy = u.y - b.y, d = Math.hypot(dx, dy), su = dx * ux + dy * uy, de = dx * uy - dy * ux, kn = b.w.tws / KN, w = b.windSide, V = Math.hypot(b.u, b.v), T = Math.atan2(-de, su), aT = Math.abs(T), sT = Math.sign(T) || 1; // T: dove sta lui rispetto al vento; sopra zero ci si va col vento da dritta
    this.d = d; g.hold = g.frena = false; const cambia = f => { if (this.fase !== f) { this.fase = f; this.t = 0; } };
    // attaccato alla barca o a due bracciate: fermi, vele lasche
    if (u.st === 'tiene' || u.st === 'sale') { this.ferma(g, w); cambia('ferma'); return true; }
    if (b.hoist > .02) { if (Math.abs(b.TWA) > 80 * D) { g.mode = 'libero'; g.side = w; g.twa = clamp(Math.abs(b.TWA), 118 * D, 150 * D); g.frena = false; } else this.ferma(g, w); return true; } // prima giu' il gennaker, larghi, dove la randa lo copre
    if (this.fase === 'frena') { this.ferma(g, w); if (V < 1.5 || this.t > 4 || d > VICINO) cambia(d < VICINO && (su < 3 || d < 5) ? 'ferma' : 'torna'); return true; }
    if (this.fase === 'ferma') { this.ferma(g, w); const e = this.dV = lerp(this.dV ?? 0, (d - (this.d1 ?? d)) / dt, dt); this.d1 = d; if (d > VICINO + 3 || this.t > 9 && d > 4 && e > -.12) { cambia('torna'); this.d1 = undefined; } return true; } // si allontana: il vento porta via la barca piu' in fretta di quanto lui nuoti
    // l'ultimo tratto: lui e' avanti, di bolina larga. Piano: a quindici metri a quattro nodi, a cinque quasi fermi
    const buono = aT > 40 * D && aT < (this.fase === 'accosta' ? 98 : 84) * D && sT === w && !a.man; if (buono && d < 26) { cambia('accosta'); g.mode = 'libero'; g.side = w; g.twa = Math.max(aT, 44 * D); const vuole = clamp(.24 * (d - 3), .5, 3.2); g.frena = V > vuole + .25; if (d < 4.5) { cambia('ferma'); this.d1 = undefined; } return true; }
    if (this.fase === 'accosta' && d < 7) { cambia('ferma'); this.d1 = undefined; this.ferma(g, w); return true; }
    cambia('torna'); if (d < 5 && V < 2.2) { cambia('ferma'); this.d1 = undefined; this.ferma(g, w); return true; }
    // verso un punto sottovento a lui, da cui risalire: dalla parte piu' vicina, e una volta scelta si tiene
    const R = 13 + .25 * Math.max(0, kn - 12), q = s => [su - R * Math.cos(62 * D), de + s * R * Math.sin(62 * D)], costa = s => { const [x, y] = q(s); return Math.hypot(x, y) + (s === w ? 0 : 9); }; if (!this.lato || Math.hypot(...q(this.lato)) < 6 && !buono) this.lato = costa(1) <= costa(-1) ? 1 : -1;
    const [qa, qr] = d < 9 ? [-R, -this.lato * 4] : q(this.lato), Q = Math.atan2(-qr, qa), aQ = Math.abs(Q), sQ = Math.sign(Q) || 1, up = 47 * D, puo = a.manT > 3 && b.u > 1.2;
    if (aQ < up + 3 * D) { g.mode = 'bolina'; g.twa = null; g.side = w; if (sQ !== w && aQ > 12 * D && puo && Math.abs(qr) > 5) g.side = -w; else if (sQ === w && aQ > up - 3 * D) g.twa = aQ; } // in prua: a bordi
    else if (aQ > 152 * D) { g.mode = 'libero'; g.side = w; g.twa = 150 * D; } else { g.mode = 'libero'; g.twa = Math.max(aQ, up); g.side = sQ === w || puo || b.u > 1.2 && this.t > 2 ? sQ : w; }
    g.frena = V > 5.5; return true;
  }
  // fermi: prua a sessanta gradi dal vento, vele che sbattono
  ferma(g, w) { g.mode = 'libero'; g.side = w; g.twa = 60 * D; g.hold = true; }
}
