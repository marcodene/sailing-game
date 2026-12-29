// Uno e' in acqua e la barca la porta il computer: come si torna a prenderlo. Prima ci si ferma, vele in bando; se lui e' li' accanto arriva a nuoto. Altrimenti si torna: via al traverso quanto basta per girare, si vira (da soli non si stramba), si passa sottovento a lui e si risale di bolina larga, piano, fino a fermarsi con lui sopravvento.
// E' il modo che si insegna sulle derive (docs/FONTI.md). step() decide la meta (ai.goal): il timone resta quello di sempre. porta() e' chi e' rimasto solo a bordo: peso, randa e fiocco per una barca pensata per due. Nessun codice grafico
import { clamp, lerp, smooth, wrap, KN } from './wind.js';
const D = Math.PI / 180, G = 9.81;
export const VICINO = 11; // metri: sotto questa distanza conviene fermarsi e aspettare che arrivi a nuoto
// quanto ci mette una barca a fermarsi: frena, secondi concessi con le vele in bando prima di decidere; piano, metri al secondo a cui la si puo' dire ferma; aspetta, secondi che si sta fermi ad aspettarlo. Una scheda puo' avere i suoi (marinaio.uomo)
const FERMARSI = { vicino: VICINO, frena: 2.5, piano: 1.6, aspetta: 14, prova: 4, prua: 36, orza: null }; // prova: secondi prima di giudicare se lui si avvicina; prua: gradi dal vento a cui si sta fermi; orza: da che angolo, quanto per grado e quanto al massimo si cazza la randa per restarci
export class Recupero {
  constructor(ai) { this.ai = ai; this.N = { ...FERMARSI, ...ai.uso.uomo }; this.fase = ''; this.t = 0; this.x = 0; this.Vt = 0; }
  chi() { const u = this.ai.b.uomo; return u.crew || u.helm; }
  inizia() { const a = this.ai; this.fase = 'frena'; this.t = this.tot = 0; this.prima = { noGen: a.noGen, goal: { ...a.goal } }; this.d1 = undefined; this.dV = 0; a.man = null; a.manReq = null; a.I = 0; }
  fine() { const a = this.ai, b = a.b; a.noGen = this.prima.noGen; a.goal = { ...this.prima.goal, side: b.windSide, hold: false, frena: false }; a.manT = 0; a.upT = Math.min(a.upT, .5); a.trapWant = false; this.fase = ''; }
  cambia(f) { if (this.fase !== f) { this.fase = f; this.t = 0; this.d1 = undefined; this.dV = 0; } return true; }
  // trenta volte al secondo, prima di timone e scotte. Torna falso quando non c'e' piu' niente da fare
  step(dt) {
    const a = this.ai, b = a.b, N = this.N, u = this.chi(); if (!u) { if (this.fase) this.fine(); return false; } if (!this.fase) this.inizia(); this.t += dt; this.tot += dt; if (!a.ctl.rud) return this.umano(b, u); const g = a.goal; a.manReq = null; a.noGen = true; a.hoistWant = false; if (a.ctl.hoist && b.hoist > 0) b.cmd.gen_up = false;
    const twd = a.twdS ?? b.w.twd, ux = Math.sin(twd), uy = Math.cos(twd), dx = u.x - b.x, dy = u.y - b.y, d = Math.hypot(dx, dy), U = dx * ux + dy * uy, de = dx * uy - dy * ux, kn = (a.twsS ?? b.w.tws) / KN, w = b.windSide, V = Math.hypot(b.u, b.v), aW = Math.abs(b.TWA) / D; // U: quanti metri sta sopravvento a noi, de: quanti a dritta guardando il vento
    this.d = d; g.hold = g.frena = false; g.mode = 'libero'; g.side = w; if (a.man) { this.Vt = 3; return true; } // sta virando
    if (u.st === 'tiene' || u.st === 'sale') { this.cambia('ferma'); return this.ferma(g, kn); } // attaccato alla barca: fermi, vele in bando
    if (b.hoist > .02) { this.Vt = 2; g.twa = aW > 80 ? clamp(aW, 118, 150) * D : 60 * D; return true; } // prima giu' il gennaker, larghi, dove la randa lo copre
    if (this.fase === 'frena') { if (V < 1.2 || this.t > N.frena || d > N.vicino) this.cambia(d < N.vicino && V < N.piano ? 'ferma' : 'torna'); return this.ferma(g, kn); }
    if (this.fase === 'ferma') { this.dV = lerp(this.dV, clamp((d - (this.d1 ?? d)) / dt, -3, 3), Math.min(1, dt)); this.d1 = d; if (d > N.vicino + 2 || this.t > N.prova && d > 2.5 && this.dV > (V > 1 ? -.1 : .1) || this.t > N.aspetta) this.cambia('torna'); return this.ferma(g, kn); } // si allontana: il vento porta via la barca piu' in fretta di quanto lui nuoti
    if (d < 4.5 && V < 1.6 || N.orza && U > .5 && V < 3.6 && d < V * V / 3 + 3.2) { this.cambia('ferma'); return this.ferma(g, kn); } // chi si ferma in pochi metri orzando si ferma appena lui e' li' sopravvento: ripartire per arrivarci meglio costa mezzo minuto
    // La linea su cui si risale verso di lui: una bolina larga che gli passa un metro sottovento. Per le mure s: r metri che restano fino a lui, c metri sottovento alla linea (sotto zero: sopravvento)
    const al = lerp(60, 53, smooth(10, 20, kn)) * D, giu = lerp(142, 122, smooth(10, 20, kn)) * D, sa = Math.sin(al), ca = Math.cos(al), linea = s => [U * ca - s * de * sa, U * sa + s * de * ca - 1], R = 8 + .25 * Math.max(0, kn - 12), resta = ([r, c]) => r - (c < 0 ? -c * Math.tan(Math.PI / 2 - giu + al) : c * 3.2), L = linea(w), M = linea(-w), puo = a.manT > 2.5 && aW < 76 && b.u > (this.giraT > 4 ? 1.1 : 1.8), avanti = -w * de; // avanti: metri di traverso che mancano, nel verso in cui si va
    const T = Math.atan2(avanti, U) / D; if (this.fase === 'accosta' ? avanti > .5 : resta(L) > R || L[0] > 5 && Math.abs(L[1]) < 1.5 || avanti > 3 && T > 40 && T < 125 && d < 26) { // ci si va: per la linea se c'e' posto, altrimenti dritti e piano, e a cinque metri si orza e ci si ferma
      const buona = resta(L) > (this.fase === 'accosta' ? 3 : 6); g.twa = buona ? clamp(al - L[1] * 9 * D, 45 * D, giu) : clamp(T + 5, 45, giu / D) * D; this.Vt = Math.min(3.2, Math.sqrt(.6 * Math.max(.5, d - 3.5 - (buona ? .4 * Math.min(0, L[1]) : 0)))); if (d < 16) this.cambia('accosta'); if (d < (buona ? 3 : lerp(4, 6, smooth(1.2, 2.6, V)))) this.cambia('ferma'); return true; }
    if (this.fase === 'accosta' && d < 9) { this.cambia('ferma'); return this.ferma(g, kn); } this.cambia('torna'); this.Vt = kn < 9 ? 6 : 3.4; const vira = resta(M) > R + 3 || U > R * ca + 2 && avanti < -6; this.giraT = vira ? (this.giraT || 0) + dt : 0; // giraT: da quanto vorrebbe virare
    if (resta(M) > R + 3) { g.twa = 60 * D; if (puo) g.side = -w; return true; } // di la' ci si va dritti: si vira
    if (U > R * ca + 2) { g.mode = 'bolina'; g.twa = null; if (vira && puo) g.side = -w; return true; } // e' sopravvento: a bordi
    g.twa = lerp(112, 96, smooth(8, 16, kn)) * D; return true; // sottovento o troppo vicino per girare: si prende spazio
  }
  // timona una persona: qui si decide solo quanta vela serve, se le scotte sono in automatico. Appena uno cade si molla tutto; poi si va finche' lui e' dietro, piano quando gli si va addosso, e in bando accanto a lui o con la prua al vento
  umano(b, u) { const dx = u.x - b.x, dy = u.y - b.y, d = Math.hypot(dx, dy) + 1e-6, q = (dx * Math.sin(b.psi) + dy * Math.cos(b.psi)) / d; this.d = d; this.fase = 'umano'; this.Vt = this.tot < 2.5 || u.st === 'tiene' || u.st === 'sale' || Math.abs(b.TWA) < 46 * D ? 0 : q < -.35 ? 3.4 : Math.min(3.4, Math.sqrt(.6 * Math.max(0, d - 3))); return true; }
  // fermi: prua vicina al vento, tutto in bando
  ferma(g, kn) { const N = this.N; if (N.orza) this.ai.manT = 0; /* la prua che passa il vento da sola non e' una virata */ g.twa = (N.prua + (N.orza ? 16 * clamp(-this.ai.b.u - .3, 0, 1.4) : 0)) * D; this.Vt = 0; return true; } // se la barca indietreggia si poggia un poco: chi nuota non prende uno scafo che scappa all'indietro

  // Da soli. Il peso segue la barca come su un singolo, senza posti fissi; la randa si cazza finche' la barca va quanto serve e si molla appena sbanda; il fiocco segue. Non si cerca la velocita', si resta in piedi
  porta(dt, s, c) {
    const a = this.ai, b = a.b, w = Math.sign(s.TWA) || 1, heel = -s.phi * w / D, hr = -s.p * w / D, P = b.scheda, m = P.mMan * G, solo = b.abH > .5 ? 'helm' : 'crew', V = Math.max(0, s.u), Vt = this.Vt, gira = a.turning, x = Math.abs(s.TWA) / D, kn = a.twsF / KN;
    // --- peso: dove il momento delle vele e quello dello scafo si pareggiano a tre gradi sottovento, piu' quello che ferma la caduta
    { const pt = gira ? 0 : -w * 3 * D, hull = b.K.tiene(pt); let K = a.kF; if (gira === 'virata') { const av = s.TWA - s.r * .75; K = Math.sign(av) !== w ? w * lerp(60, 460, smooth(6, 21, kn)) * a.mq : K * .6; } this.need = -(K + hull) / m - (2.6 * (s.phi - pt) + 1.5 * s.p); }
    if (solo === 'helm') { if (a.ctl.helmY) { c.vH = 0; c.trapH = false; c.helmY = this.N.orza ? w * clamp(this.need * w, -.35, P.yCinghie) : clamp(this.need, -P.yCinghie, P.yCinghie); a.seat = null; } } else if (a.ctl.crewY) { c.trap = false; c.crewY = this.N.orza ? w * clamp(this.need * w, -.35, P.dentro) : clamp(this.need, -P.dentro, P.dentro); } // con le ali non si va mai a sedersi sottovento: da soli non si torna indietro in tempo
    if (a.ctl.aft) { const l = clamp((s.prua + .24) / .16, -1, 1), q = Math.max(l, V > 3.4 ? .6 : 0); c.aftH = q; c.aftC = q; }
    // --- vele. x: quanta parte della forza che la randa puo' dare si usa
    const ps = heel + .35 * hr, tira = clamp((Vt - V) * .55, -1.8, .42) - clamp((ps - 11) * .05, 0, .8), adv = a.adv, vuota = Math.max(0, adv.vuota - .05), apre = clamp((ps - 6) * .032, 0, 1); this.x = Vt <= 0 ? 0 : clamp(this.x + tira * dt, 0, 1); // apre: la randa risponde subito a ogni grado di troppo
    let main = this.x <= 0 ? 0 : lerp(vuota, adv.main, this.x) - apre, jib = Vt <= 0 || V > Vt + .3 ? 0 : adv.jib * smooth(0, .3, this.x + .12) * smooth(28, 14, ps);
    const Z = this.N.orza; if (Z && Vt <= 0 && !gira) main = clamp((x - Z[0]) * Z[1] - s.r * w * .8, 0, Z[2]) * smooth(30, 18, ps); else if (Vt <= 0 && kn < 19 && ps < 14 && !gira) main = clamp((x - 42) * .035 - s.r * w * .8, 0, .6); // fermi: la randa e' orziera, e' lei che tiene la prua al vento quando il timone non prende piu'
    if (gira === 'virata' || a.man) { const oltre = gira && s.r * w < -.05; main = oltre ? 0 : ps > 9 ? .25 : lerp(.8, .55, smooth(8, 18, kn)); jib = oltre ? lerp(.5, 0, smooth(11, 19, kn)) : .3; }
    if (heel < -5 && x < 110 && !gira) main = Math.max(main, Math.min(adv.main, c.main + .1, this.N.orza ? .45 : 1)); // cade sopravvento: un filo di randa la tira su
    const k = Math.sqrt(a.k.trim); if (a.ctl.main && b.passT <= 0) c.main += clamp(clamp(main, 0, .97) - c.main, -2.2 * k * dt, 1.1 * k * dt); if (a.ctl.jib) c.jib += clamp(clamp(jib, 0, 1) - c.jib, -1.6 * dt, .8 * dt); c.boomPull = 0;
  }
}
