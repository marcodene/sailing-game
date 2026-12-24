// L'assistente: chi e' a bordo con te e vede che cosa ti frena. Una frase alla volta, con il tasto, e resta finche' non l'hai fatta. Quando la barca va bene sta zitto.
// Parla solo di quello che comandi tu. Niente regolazioni fini: rotta, scotta, peso, gennaker. Ordine: prima non cadere, poi ripartire, poi la scotta, poi il gennaker, poi la direzione.
import { KN, clamp, lerp } from './wind.js';
import { DEG as D, advice } from './physics.js';
import { upTWA, dnTWA } from './ai.js';

// quanto si puo' andare, in nodi: la velocita' tenuta dal computer a ogni andatura e vento (test/polare.mjs). Righe: vento 4 6 8 10 12 15 18 22
const VENTI = [4, 6, 8, 10, 12, 15, 18, 22], ANG = [34, 38, 42, 46, 50, 60, 75, 90, 110, 130, 150, 170], ANGG = [100, 110, 120, 128, 136, 145, 155];
const SENZA = [[3.1, 3.3, 3.3, 3.4, 3.5, 3.6, 3.7, 3.6, 3.3, 3.2, 2.5, 1.9], [3.6, 3.8, 4, 4.1, 4.3, 4.5, 4.7, 4.7, 4.2, 3.5, 3, 2.2], [4.1, 4.3, 4.6, 4.8, 5, 5.4, 5.8, 5.8, 5, 4, 3.9, 3.5], [4.7, 5.1, 5.4, 5.8, 6.2, 7, 8.2, 9.3, 6.5, 5, 4.5, 4.3], [5.3, 5.9, 6.4, 6.9, 7.3, 8.1, 10.7, 11.7, 10.3, 6.1, 6, 5.3], [5.4, 6.1, 6.7, 7.4, 8.4, 10, 11.6, 13.5, 13.5, 9, 8.8, 6], [5.2, 6.2, 6.9, 8.4, 9.1, 10.8, 11.8, 14.6, 15.3, 12.4, 9.9, 8.6], [5.1, 6.3, 7.5, 8.5, 8.9, 10, 10.5, 13.1, 15.9, 14.9, 12.5, 9.1]];
const COLG = [[4.4, 4.3, 4.2, 3.9, 3.5, 3.2, 3.1], [6.4, 6.4, 5.8, 5.5, 4.9, 4.2, 3.8], [8.7, 9.2, 8.6, 7.7, 6.6, 5.3, 4.8], [11.8, 13, 13.4, 12.2, 9.4, 7.1, 6.4], [11.7, 13.5, 14.3, 14.9, 14.2, 9.3, 7.2], [12, 14.9, 15.9, 16.8, 17.3, 14, 9.8], [15, 16.3, 17.2, 18.5, 19.3, 17, 13.7], [14.7, 16.2, 18, 18.6, 20.7, 19.1, 16.2]];
const posto = (L, x) => { let i = 0; while (i < L.length - 2 && L[i + 1] < x) i++; return [i, clamp((x - L[i]) / (L[i + 1] - L[i]), 0, 1)]; };
export function possibile(kn, a, gen) { const T = gen ? COLG : SENZA, [i, p] = posto(VENTI, kn), [j, q] = posto(gen ? ANGG : ANG, a); return lerp(lerp(T[i][j], T[i][j + 1], q), lerp(T[i + 1][j], T[i + 1][j + 1], q), p) * clamp(kn / 4, 0, 1); }

// Le regole, dalla piu' urgente. tipo: 'p' pericolo, 'g' da fare adesso, 's' spunto (si puo' anche ignorare). d: secondi prima di parlare. se(c, on): [frase, gesto] o niente; on = sta gia' parlando, quindi si tace solo a cosa fatta
const REGOLE = [
  // sbanda troppo: basta un colpo. Appena la barca comincia a tornare si tace, altrimenti chi ubbidisce finisce con la prua al vento. Senza gennaker si orza fino al traverso e si poggia oltre, col gennaker si poggia sempre: lo dice la fisica (test/aiuto.test.mjs)
  { id: 'giu', tipo: 'p', d: .3, se(c, on) { if (on ? c.h < 17 || c.hr < -7 : !(c.h > 27 || c.h > 20 && c.hr > 16)) return null; const giu = c.gen ? c.a > 68 : c.a > 96, piena = c.io.main && c.b.sMain > c.m.vuota + .03;
      if (piena && (!c.io.rud || c.h > 31 || c.v < 2.2 || !giu && c.a < c.su - 3)) return ['Lasca la randa!', 'lasca']; if (c.gen && c.io.gen) return ['Lasca il gennaker!', 'lasca']; if (c.io.rud && c.v > 2.2) return giu ? ['Poggia!', 'poggia'] : c.a > c.su - 3 && !c.gen ? ['Orza!', 'orza'] : null; return c.io.peso && c.puoFuori ? ['Fuori il peso!', 'fuori'] : null; } },
  { id: 'su', tipo: 'p', d: .45, se(c, on) { if (c.h > (on ? -5 : -15) || c.v < 2.4 && c.a < 45 && c.h > -24) return null; if (c.io.peso && c.puoDentro) return ['Rientra!', 'dentro']; if (c.io.main && !c.gen && c.b.sMain < .85) return ['Cazza la randa!', 'cazza']; return c.io.rud ? (c.gen ? ['Orza!', 'orza'] : ['Poggia!', 'poggia']) : null; } },
  { id: 'prua', tipo: 'g', d: 1.1, tieni: true, se(c, on) { if (c.pre || !(on ? c.a < 40 && c.v < 3 : c.a < 33 && c.v < 1.7)) return null; if (c.io.main && c.b.sMain > (on ? .25 : .45)) return ['Fermo controvento: lasca la randa', 'lasca']; return c.io.rud ? ['Fermo controvento: poggia', 'poggia'] : null; } },
  { id: 'gensu', tipo: 'g', d: .9, se(c, on) { return c.gen && c.io.rud && (on ? c.ap < 100 : c.a < 90) ? ['Col gennaker non si stringe così: poggia', 'poggia'] : null; } },
  { id: 'prora', tipo: 'g', d: .8, se(c, on) { return c.io.lungo && c.a > 95 && c.b.prua > (on ? -.24 : -.10) && c.b.aft < 1 && c.v > 5 ? ['Pesi a poppa!', 'poppa'] : null; } },
  { id: 'randa', tipo: 'g', d: 2, dopo: 5, tieni: true, se(c, on) { if (!c.io.main || c.pre) return null; const e = c.m.main - c.b.sMain, forte = c.m.resa < (on ? .97 : .90) || Math.abs(e) > .35; if (!forte || Math.abs(e) < (on ? .05 : .11)) return null; return e > 0 ? [e > .30 ? 'Cazza la randa' : 'Cazza un po’ la randa', 'cazza'] : [c.m.main < .2 && e < -.3 ? 'Lasca tutta la randa' : e < -.30 ? 'Lasca la randa' : 'Lasca un po’ la randa', 'lasca']; } },
  { id: 'gen', tipo: 'g', d: 1.4, dopo: 7, tieni: true, se(c, on) { if (!c.gen || !c.io.gen || c.a < 95) return null; const e = c.adv.gen - c.b.sGen, chiuso = c.b.curl[0] > .5 || c.b.curl[1] > .6, st = (c.b.tt.gen[0].st + c.b.tt.gen[1].st + c.b.tt.gen[2].st) / 3; return chiuso && e > -.03 ? ['Cazza il gennaker', 'cazza'] : !chiuso && e < (on ? -.05 : -.13) && st > (on ? .12 : .35) ? ['Lasca un po’ il gennaker', 'lasca'] : null; } }, // si lasca finche' il bordo si arriccia: li' tira di piu'
  { id: 'fiocco', tipo: 'g', d: 3, tieni: true, se(c, on) { if (!c.io.jib || c.gen || c.a > 125) return null; const e = c.adv.jib - c.b.sJib; return Math.abs(e) < (on ? .08 : .24) ? null : e > 0 ? ['Cazza il fiocco', 'cazzaF'] : ['Lasca il fiocco', 'lascaF']; } },
  { id: 'peso', tipo: 'g', d: 1.8, se(c, on) { if (c.hl > (on ? 7 : 11.5) && c.a > 34) { if (c.io.peso && c.puoFuori) return ['Fuori col peso', 'fuori']; if (c.io.trap && c.b.trapPhase === 'in' && !c.b.genBusy) return ['Esci al trapezio', 'trapezio']; if (c.io.chiama) return ['Chiama il trapezio', 'trapezio']; } return c.hl < (on ? -2 : -6.5) && c.io.peso && c.puoDentro ? ['Rientra un po’ col peso', 'dentro'] : null; } },
  { id: 'plana', tipo: 'g', d: 1.1, se(c, on) { const p = c.b.pl; return c.io.lungo && !c.b.onPlane && (on || p.vel && p.piatta && (p.vele || c.kn > 10.5)) && !p.pesi && c.v > 5.8 && c.poss > 8 ? ['Pesi a poppa: parti in planata', 'poppa'] : null; } },
  { id: 'coda', tipo: 'g', d: 3, se(c, on) { return c.io.lungo && !c.b.onPlane && c.v < 5.4 && c.poss < 8.2 && c.b.aft > (on ? .15 : .5) ? ['Pesi avanti: la poppa frena', 'prua'] : null; } },
  { id: 'stretto', tipo: 'g', d: 2.2, se(c, on) { return c.io.rud && !c.gen && !c.pre && c.a > 28 && (on ? c.ap < c.su + 1 && c.v < c.possSu : c.a < c.su - 4 && c.v < .86 * c.possSu || c.a < c.su - 8 && c.v < c.possSu) ? ['Poggia un filo: prima la velocità', 'poggia'] : null; } },
  { id: 'lancio', tipo: 'g', d: 2.2, se(c, on) { return c.io.rud && c.gen && !c.b.onPlane && c.kn > 8.6 && c.v < 9 && (on ? c.ap > c.giu - 8 : c.a > c.giu - 2) && c.b.aft > .3 ? ['Orza un po’: prendi velocità, poi poggia', 'orza'] : null; } },
  { id: 'vuoto', tipo: 'g', d: 1.6, se(c, on) { return c.io.rud && c.gen && (on ? c.ap > 150 : c.a > 158) ? ['Orza un po’: il gennaker non si gonfia', 'orza'] : null; } },
  { id: 'scendi', tipo: 's', d: 3.5, dopo: 14, se(c, on) { return c.io.rud && c.gen && c.b.onPlane && (on || c.b.res > .55 && c.dritto) && c.verso !== 'su' && (on ? c.ap < c.giu - 3 : c.a < c.giu - 8) ? ['Adesso poggia un filo', 'poggia'] : null; } },
  { id: 'bolina', tipo: 's', d: 4.5, dopo: 14, se(c, on) { return c.io.rud && !c.gen && (on || c.dritto) && c.verso !== 'giu' && (on ? c.ap > c.su + 2 : c.a > c.su + 5) && c.a < (c.verso === 'su' ? 72 : 61) && (on || c.v > .82 * c.poss) && !(c.b.onPlane && c.a < 55) ? ['Puoi orzare ancora: bolina stretta', 'orza'] : null; } },
  { id: 'issa', tipo: 's', d: 3.5, se(c) { return c.io.issa && !c.gen && !c.b.genBusy && c.b.hoist < .02 && c.a > 112 && c.a < 160 && c.v > 2 && c.kn < 24 && c.dritto && c.verso !== 'su' && !c.b.dn.palo ? ['Issa il gennaker', 'issa'] : null; } },
  { id: 'poppa', tipo: 's', d: 3.5, se(c, on) { return c.io.rud && !c.gen && !(c.b.farf > .3) && (on ? c.ap > 152 : c.a > 166) && c.v > 1 ? ['Di poppa piena si va piano: orza un po’', 'orza'] : null; } },
];

export class Aiuto {
  constructor(ruolo) { this.ruolo = ruolo; this.reset(); }
  reset() { this.cur = null; this.fatto = null; this.tm = {}; this.zitto = {}; this.q = 0; this.pausa = 0; this.c = { io: {}, adv: {} }; this.v = null; this.a0 = undefined; }
  // chi comanda che cosa: si consiglia solo quello
  mani(s) {
    const b = s.b, io = this.c.io, r = this.ruolo, tim = r === 'timoniere', vero = !!(s.duo || s.insieme), man = s.manual, holds = (b.holder === 'helm') === tim && b.passT <= 0; io.rud = tim && !b.noRud; io.main = holds && (vero || !!man.main) && !(b.farf > .3); io.gen = !tim && b.hoist > .5 && (vero || !!man.gen); io.jib = !tim && !!man.jib;
    io.peso = vero || !!(tim ? man.helmY : man.crewY); io.lungo = !!man.aft; io.trap = !tim && (vero || !!man.crewY || !s.help.autoTrap && s.help.auto === false); io.issa = vero ? !tim : true; io.chiama = tim && !vero && b.holder === 'helm' && s.ai.trapCall !== true && !s.help.autoTrap && s.ai.need > 1.4 && b.trapPhase === 'in' && b.hoist < .02; return io;
  }
  contesto(s, dt) {
    const c = this.c, b = c.b = s.b, k = x => Math.min(1, dt * x), w = b.windSide; c.w = w; c.m = s.meglio.o; this.mani(s); advice(b, c.adv); c.m.vuota = c.adv.vuota ?? 0; c.gen = b.hoist > .5; c.a = Math.abs(b.TWA) / D; const h = b.heelLee / D; if (this.v === null) { this.v = b.speedKn; c.h = c.hl = h; c.hr = 0; c.kn = b.w.tws / KN; c.gira = 0; }
    { const da = this.a0 === undefined ? 0 : clamp((c.a - this.a0) / dt, -60, 60); this.a0 = c.a; c.da = (c.da || 0) + (da - (c.da || 0)) * k(6); c.ap = c.a + c.da * .5; } c.v = this.v += (b.speedKn - this.v) * k(2); const h0 = c.h; c.h += (h - c.h) * k(8); c.hr += ((c.h - h0) / dt - c.hr) * k(6); c.hl += (h - c.hl) * k(.7); c.kn += (b.w.tws / KN - c.kn) * k(.35); c.gira += (Math.abs(b.r) - c.gira) * k(1.2); c.dritto = c.gira < .07;
    c.su = upTWA(c.kn) / D; c.giu = dnTWA(c.kn) / D; c.poss = possibile(c.kn, c.a, c.gen); c.possSu = possibile(c.kn, c.su, false); const y = this.ruolo === 'timoniere' ? b.helmY : b.crewY; c.puoFuori = y * w < (this.ruolo === 'timoniere' ? .98 : .82); c.puoDentro = y * w > -.5;
    const R = s.o.mode === 'regata'; c.pre = R && s.clock < 0; c.verso = R && s.me ? (s.me.leg === 'bolina' || s.me.leg === 'via' ? 'su' : s.me.leg === 'poppa' || s.me.leg === 'arrivo' && s.race.laps ? (s.me.leg === 'poppa' ? 'giu' : '') : '') : ''; return c;
  }
  step(s, dt) {
    this.pausa = Math.max(0, this.pausa - dt); if (this.fatto && (this.fatto.t -= dt) <= 0) this.fatto = null; if ((this.q += dt) < .1) return; const q = this.q; this.q = 0; const b = s.b; if (b.mode !== 'sail' || b.dn.albero || s.demo || s.auto) { this.cur = null; this.tm = {}; this.v = null; return; }
    const c = this.contesto(s, q), giro = !!s.ai.turning || !!s.ai.man || b.genBusy || b.passT > 0, gira = giro || Math.abs(b.r) > .35 && c.v > 2 || s.t < 3; for (const k in this.zitto) this.zitto[k] -= q; const cur = this.cur; if (cur) cur.t += q;
    let nuovo = null; for (const r of REGOLE) { const on = cur?.id === r.id, x = (on ? giro && r.id !== 'prua' : gira) && r.tipo !== 'p' ? null : r.se(c, on); this.tm[r.id] = x ? (this.tm[r.id] || 0) + q : 0; if (!x) { if (on) this.chiudi(r, giro); continue; }
      if (on) { if (x[1] !== cur.gesto && r.id !== 'prua' && r.tipo !== 'p') { this.chiudi(r, true); this.tm[r.id] = 0; continue; } if (r.tieni ? x[1] !== cur.gesto : x[0] !== cur.txt) { cur.txt = x[0]; cur.gesto = x[1]; } if (r.tipo === 's' && cur.t > 7) { this.zitto[r.id] = 45; this.cur = null; } else if (r.tipo === 'g' && cur.t > 13) { this.zitto[r.id] = 25; this.cur = null; } }
      if (!nuovo && this.tm[r.id] >= r.d && !(this.zitto[r.id] > 0)) nuovo = { r, x }; }
    if (!nuovo) return; const { r, x } = nuovo, ora = this.cur; if (ora && ora.id === r.id) return; const peso = { p: 3, g: 2, s: 1 }; if (ora && !(peso[r.tipo] > peso[ora.tipo] || ora.t > 3.5 && REGOLE.indexOf(r) < REGOLE.findIndex(k => k.id === ora.id))) return; if (!ora && this.pausa > 0 && r.tipo !== 'p') return;
    this.cur = { id: r.id, tipo: r.tipo, txt: x[0], gesto: x[1], t: 0 }; this.fatto = null;
  }
  // fatto: si dice con un segno, poi un momento di silenzio
  chiudi(r, giro) { const u = this.cur; this.cur = null; this.zitto[r.id] = r.dopo || 0; this.pausa = r.tipo === 'p' ? .4 : 1.2; if (!giro && u.t > .6 && r.tipo !== 's') this.fatto = { txt: u.txt, t: .9 }; }
}
