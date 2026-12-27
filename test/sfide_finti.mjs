// Chi gioca le sfide nelle prove: il marinaio del computer ai tre livelli, una persona finta sola alla tastiera (timoniere o prodiere), due persone finte sulla stessa tastiera (test/duo_persone.mjs).
// Le persone finte vedono in ritardo e usano solo i tasti, a colpetti. Servono a tarare le medaglie (test/sfide_tara.mjs) e a provare che si possono prendere.
import { Session } from '../js/session.js'; import { Computer, upTWA, dnTWA } from '../js/ai.js'; import { opzioni, sfida } from '../js/sfide.js'; import { opzioniDuo } from '../js/duo.js'; import { Tavolo, Persona } from './duo_persone.mjs';
import { DT, DEG as D } from '../js/physics.js'; import { KN, clamp, lerp, smooth, wrap } from '../js/wind.js';
export { DT, D, KN, sfida };
const LIM = 260 / DT;

// ---------- il computer porta tutta la barca ----------
export function computer(id, skill = 'buono', o = {}, vede) {
  const S = new Session({ ...opzioni(id, { role: 'timoniere', help: 'normale' }), ...o }), b = S.b, ai = S.auto = new Computer(b, S.field, { skill, seed: o.dado ?? 71, solo: true, meglio: S.meglio }); ai.goal = { ...S.ai.goal, side: b.windSide }; ai.hoistWant = b.hoist > .3; ai.trapWant = b.trap > .3; ai.manT = 2; ai.upT = 2; ai.lateStart = { principiante: -3, buono: -1, esperto: .2 }[skill];
  for (let i = 0; i < LIM && !S.over; i++) { S.step(DT, {}); vede?.(S, i * DT); S.ev.length = 0; } return S.over?.sfida || null;
}

// ---------- una persona sola ----------
// Un dito: colpetti lunghi quanto serve, poi si aspetta di vedere l'effetto
class Dito { constructor(o, caso) { this.o = o; this.caso = caso; this.on = 0; this.off = 0; this.v = 0; } libero() { return this.on <= 0 && this.off <= 0; } premi(v, dur) { this.v = v; this.on = dur * (.85 + .3 * this.caso()); this.off = this.o.pausa * (.75 + .5 * this.caso()); } passo(dt) { if (this.on > 0) { this.on -= dt; return this.v; } this.off -= dt; return 0; } }
// rit: secondi fra vedere e fare; pausa: fra un colpetto e l'altro; morto: gradi di errore che lascia correre; tutto: porta anche i pesi e il gennaker; randa: si prende anche la scotta della randa (gli altri la lasciano in automatico, come fa chi gioca); fiato: secondi fra una strambata e la prossima, per rimettersi in ordine
export const MANI = { principiante: { rit: .42, pausa: .55, morto: 7, tutto: false, fiato: 2.4 }, bravo: { rit: .32, pausa: .40, morto: 4.5, tutto: true, fiato: 1.1 }, campione: { rit: .24, pausa: .26, morto: 3, tutto: true, randa: true, fiato: .1 } };
export class Persona1 {
  constructor(S, mani = MANI.bravo, seme = 7) { this.S = S; this.m = mani; this.buf = []; this.seme = seme * 7919 + 13; const c = () => this.rnd(); for (const k of ['rud', 'sheet', 'body', 'fore', 'corso']) this[k] = new Dito(mani, c); this.t = 0; this.st = {}; } // la mano non e' mai uguale due volte: ogni dado e' un altro tentativo
  rnd() { this.seme = (this.seme * 16807) % 2147483647; return this.seme / 2147483647; }
  vede() { const b = this.S.b; this.buf.push({ psi: b.psi, r: b.r, TWA: b.TWA, h: b.heelLee / D, x: b.x, y: b.y, u: b.u, t: b.t, ear: b.ear, curl: b.curl[1], kn: b.w.tws / KN, plan: b.onPlane }); if (this.buf.length > Math.round(this.m.rit / DT)) this.buf.shift(); return this.buf[0]; }
  // da prodiere: la freccia chiede al timoniere di poggiare o di orzare, finche' la barca non va dove si vuole (gradi dal vento)
  chiede(g, v, morto) { const S = this.S, ora = (S.ask ?? Math.abs(v.TWA)) / D, e = g - ora; if (this.corso.libero() && Math.abs(e) > morto) this.corso.premi(-Math.sign(e) * S.b.windSide, clamp(Math.abs(e) / 16, .08, 2)); }
  // porta la prua su una rotta (radianti bussola): un colpetto lungo quanto l'errore, tenuto premuto se e' grande
  prua(h, v, k = .024) { const e = wrap(h - v.psi - v.r * .42) / D; if (Math.abs(e) > 26) { this.rud.v = Math.sign(e); this.rud.on = Math.max(this.rud.on, .10); this.rud.off = this.m.pausa * .5; } else if (this.rud.libero() && Math.abs(e) > this.m.morto) this.rud.premi(Math.sign(e), clamp(Math.abs(e) * k, .07, .6)); }
  step() {
    const S = this.S, v = this.vede(), q = this.st; this.t += DT; const i = {}; (S.role === 'timoniere' ? TIMONE : PRUA)[S.sfida.id]?.(this, S, v, q); const w = S.b.windSide;
    this.resto(S, v, q, w); i.rud = this.rud.passo(DT); i.sheet = this.sheet.passo(DT); i.body = this.body.passo(DT); i.fore = this.fore.passo(DT); i.course = this.corso.passo(DT); S.step(DT, i);
  }
  // i pesi avanti e indietro li porta chi gioca: al lasco con vento a poppa, chi comincia ci pensa un attimo dopo. Chi e' bravo porta anche il gennaker
  resto(S, v, q, w) {
    const b = S.b, gen = b.hoist > .5, va = this.fore.libero(); if (b.mode !== 'sail') { this.giuT = 0; return; } const giu = Math.abs(v.TWA) > 100 * D && v.kn > 11; this.giuT = giu ? (this.giuT || 0) + DT : 0; const vuole = this.lungo ?? (this.giuT > (this.m.tutto ? .2 : 1) || gen || this.m.tutto && v.u > 4 ? .9 : this.m.tutto ? -.2 : 0); if (va && Math.abs(b.aft - vuole) > .22) this.fore.premi(b.aft < vuole ? -1 : 1, clamp(Math.abs(b.aft - vuole) * .5, .1, .8));
    if (!this.m.tutto || this.auto) return; if (gen && S.role === 'prodiere' && this.sheet.libero()) { if (v.curl > .35) this.sheet.premi(1, .18); else if (v.ear < .04 && b.sGen > .05) this.sheet.premi(-1, .10); }
    else if (this.m.randa && S.meHolds && S.o.mode !== 'regata' && this.sheet.libero()) { const g = S.good(), e = g.main - b.sMain; if (v.h > 20) this.sheet.premi(-1, .22); else if (Math.abs(e) > .07) this.sheet.premi(Math.sign(e), clamp(Math.abs(e) * 1.4, .08, .4)); }
    if (S.role === 'timoniere' && b.mode === 'capsized' && !b.wantR && b.capT > 1.2) S.righting();
  }
}
const verso = (S, x, y) => Math.atan2(x - S.b.x, y - S.b.y);
const TIMONE = {
  // 2,15 m/s verso il vento a tutta velocita', e due secondi e mezzo per riprenderla. sbaglio: l'occhio non misura uguale due volte
  // distanza e tempo: si va verso la linea di bolina larga; se si arriva presto si lasca, a dieci secondi si cazza e si va
  partenza(P, S, v, q) {
    const b = S.b, R = S.race, [a, r] = R.ar(b.x, b.y), c = S.clock, kn = v.kn, up = upTWA(kn), manca = -a / 2.15 + 2.6 * smooth(3.4, 1.8, v.u); let twa = up + 2 * D; const presto = -c - manca + (P.m.rit < .3 ? 1.2 : P.m.rit < .4 ? 2 : 3.4) + (P.sbaglio ??= (P.rnd() - .5) * 4 * P.m.rit); if (c < 0) { q.lento = q.lento ? presto > .3 : presto > 1; if (q.lento) twa = up + 12 * D; if (S.meHolds && P.sheet.libero()) { const g = q.lento ? .05 : S.good().main; if (Math.abs(b.sMain - g) > .08) P.sheet.premi(Math.sign(g - b.sMain), clamp(Math.abs(g - b.sMain) * 1.5, .12, 1.2)); } } else if (S.meHolds && P.sheet.libero()) { const e = S.good().main - b.sMain; if (Math.abs(e) > .06) P.sheet.premi(Math.sign(e), clamp(Math.abs(e) * 1.4, .1, .5)); }
    if (!q.trap && c > -8 && S.b.holder === 'helm') { q.trap = true; S.trapKey(); } if (r > R.w - 8 && c < -12) twa = up - 1 * D; P.prua(b.w.twd - b.windSide * twa, v); },
  slalom(P, S, v) { const Z = S.sfida, g = Z.d, [ux, uy, lx, ly] = Z.asse, [a, l] = g.dove(Z, v), av = v.u * P.m.rit, da = 6 + v.u * 1.0, dl = g.traccia(Z, a + av + da, ...(P.strada ?? (P.m.rit < .3 ? [3.4, 2.8] : [3.8, 3.4]))) - l - (Math.sin(v.psi) * lx + Math.cos(v.psi) * ly) * av; P.prua(Math.atan2(ux * da + lx * dl, uy * da + ly * dl), v); },
  strambate(P, S, v, q) { const b = S.b, Z = S.sfida, w = b.windSide; if (b.mode !== 'sail') return; const twd = b.w.twd; if (Z.w === w && Z.p === 0 && b.hoist > .95 && (q.fatte !== Z.fatte)) { if ((q.att = (q.att || 0) + DT) > P.m.rit + P.m.fiato) { q.fatte = Z.fatte; q.att = 0; q.gira = w; } } if (q.gira) { const oltre = w !== q.gira, a = Math.abs(v.TWA) / D; if (oltre && a < 158) q.gira = 0; const lento = Math.abs(v.r) > (oltre ? .30 : .42); if (!lento) { P.rud.v = -q.gira; P.rud.on = .06; P.rud.off = .05; } return; } P.prua(twd - w * dnTWA(v.kn), v); },
  velocita(P, S, v, q) { const b = S.b; if (b.mode !== 'sail') { q.att = 0; return; } if (!b.cmd.gen_up && S.ai.hoistReq !== true && Math.abs(v.TWA) > 100 * D && b.aft > .5 && (q.att = (q.att || 0) + DT) > P.m.rit + .3) { q.att = -4; S.hoistKey(); } P.prua(b.w.twd - b.windSide * (v.h > 14 ? 150 : P.m.tutto ? 138 : 132) * D, v); },
  burrasca(P, S, v) { const b = S.b, Z = S.sfida; if (b.mode !== 'sail') { if (b.mode === 'capsized' && !b.wantR && b.capT > 1.5) S.righting(); return; } const h = verso(S, ...Z.porto), a = Math.abs(wrap(b.w.twd - h)) / D; P.prua(b.w.twd - b.windSide * clamp(a - clamp((v.h - 10) * 1.1, 0, 28), 42, 100) * D, v); },
  // chi comincia tiene il lasco e lascia che l'onda lo spinga; gli altri scendono la faccia e poi corrono di traverso
  nazare(P, S, v, q) { const b = S.b, Z = S.sfida, W = S.waves, o = q.o ||= {}; if (!P.m.tutto) { P.prua(b.w.twd - b.windSide * (v.h > 14 ? 154 : 142) * D, v); return; } W.lunga(v.x, v.y, v.t, o); const f = o.fase; if (f < -.3 || f > 2.4) { P.prua(b.w.twd - b.windSide * 138 * D, v); q.lato = b.windSide; return; } const s = Math.sin(v.psi), c = Math.cos(v.psi), corre = v.u * (s * W.dx + c * W.dy) - W.c0; P.prua(Math.atan2(W.dx, W.dy) + (q.lato || 1) * clamp(12 + (f - .9) * 35 + corre * 6, 4, 55) * D, v); },
};
// la rotta la porta il computer, che va dove dice la sfida. Il prodiere finto fa il suo: drizza, gennaker, randa se ce l'ha in mano, pesi, e chiama
const PRUA = {
  // pesi un po' avanti negli ultimi venti secondi, e chi e' bravo davvero fa orzare un attimo quando la barca e' lanciata
  partenza(P, S, v, q) { const b = S.b; P.lungo = S.clock > (P.m.tutto ? -20 : -10) ? -.35 : 0; if (P.m.rit < .3 && !q.orza && S.clock > -11.5) { q.orza = true; P.corso.premi(b.windSide, .3); } },
  velocita(P, S, v, q) { const b = S.b; if (b.mode !== 'sail') { q.att = 0; return; } P.chiede(P.m.tutto ? 138 : 134, v, 7); if (!b.cmd.gen_up && Math.abs(v.TWA) > 100 * D && b.aft > .5 && (q.att = (q.att || 0) + DT) > P.m.rit + .3) { q.att = -4; S.hoistKey(); } },
  burrasca(P, S, v) { const b = S.b, h = verso(S, ...S.sfida.porto), a = Math.abs(wrap(b.w.twd - h)) / D; P.chiede(clamp(a - clamp((v.h - 14) * .8, 0, 24), 44, 100), v, 6); },
  // quando la faccia arriva si fa poggiare, quando le si scappa davanti si fa orzare
  nazare(P, S, v, q) { P.auto = true; const o = q.o ||= {}, W = S.waves; W.lunga(v.x, v.y, v.t, o); const f = o.fase, corre = v.u * (Math.sin(v.psi) * W.dx + Math.cos(v.psi) * W.dy) - W.c0; if (P.m.rit > .3 && P.m.tutto) P.chiede(f > -.3 && f < 2.4 ? 180 - clamp(18 + (f - .9) * 35 + corre * 4, 10, 50) : 138, v, 5); else P.chiede(f > .3 && f < 2.2 ? 168 : P.m.tutto ? 145 : 138, v, 8); }, // il gennaker resta in automatico: sull'onda le mani servono per la rotta
  strambate(P, S, v, q) { const b = S.b, Z = S.sfida; if (Z.w === b.windSide && Z.p === 0 && b.hoist > .95 && !S.ai.man && q.fatte !== Z.fatte) { if ((q.att = (q.att || 0) + DT) > P.m.rit + P.m.fiato) { q.fatte = Z.fatte; q.att = 0; S.turnKey(); } } },
};
export function persona(id, ruolo = 'timoniere', mani = 'bravo', o = {}, vede) {
  const S = new Session({ ...opzioni(id, { role: ruolo, help: 'normale' }), ...o }), P = new Persona1(S, MANI[mani], o.dado ?? 7); for (let i = 0; i < LIM && !S.over; i++) { P.step(); if (S.role === 'prodiere' && S.b.mode === 'capsized' && !S.b.wantR && S.b.capT > 1.2) S.righting(); vede?.(S, i * DT); S.ev.length = 0; } return S.over?.sfida || null;
}

// ---------- due persone sulla stessa tastiera ----------
// il prodiere che col gennaker e vento forte esce al trapezio, come si fa davvero: quando la barca sbanda, un posto per volta; rientra appena si scarica
class Fuori extends Persona {
  prua(dt, v, s) {
    const P = this.g.piano, y = v.cy * v.w; if (P.volo && v.hoist > .97 && v.mode === 'sail' && !this.m.x && !s.b.genBusy && P.lato === v.w && Math.abs(v.TWA) < 165 * D) {
      if (y > .98 || y > .7 && this.hP > 6) { this.pT = this.t + .3; if (this.t > (this.vT || 0)) { if (this.hP > 6 && y < 1.7) { this.premi(v.w > 0 ? 'des' : 'sin', .1); this.vT = this.t + .45; } else if (this.hP < -2 && y > .98) { this.premi(v.w > 0 ? 'sin' : 'des', .1); this.vT = this.t + .35; } } } }
    super.prua(dt, v, s);
  }
}
// chi si e' messo d'accordo: il prodiere parte alla chiamata, non quando vede girare la barca. Dal trapezio ci mette piu' di un secondo a rientrare, quindi deve partire prima
class Affiatata extends Fuori {
  // la scotta tenuta in mano, non a colpetti: lasca appena la barca parte, ricazza appena torna piatta
  scotta(v, s, cosa, buona) { if (cosa !== 'main') return super.scotta(v, s, cosa, buona); const P = this.g.piano, vuole = P.aspetta ? .1 : buona - clamp((this.hP - (this.molle ?? 4)) * (this.forte ?? .02), 0, .55), e = vuole - v.main; this.inMano = true; this.tieni('giu', e < -.05); this.tieni('su', e > .05); }
  prua(dt, v, s) {
    const gen = v.hoist > .97 && !this.m.x && v.mode === 'sail'; if (this.inMano && (v.holder !== 'crew' && !gen || v.hoist > .5 && !gen || this.m.x)) { this.inMano = false; for (const c of ['su', 'giu']) this.tieni(c, false); }
    if (gen) { const e = s.good().gen - v.gen; this.sT = this.t + 1; this.inMano = true; this.tieni('giu', e < -.06); this.tieni('su', e > .05); } // il bordo che si piega appena: lo si sente in mano
    const P = this.g.piano, m = this.m, a = Math.abs(v.TWA) / D; if (!m.x && P.lato !== v.w && v.mode === 'sail' && v.u > 1.5 && !s.b.genBusy) { if ((this.att = (this.att || 0) + dt) > (a > 95 ? (this.poi ?? 2) : this.prima ?? .1)) m.x = { da: v.w, t: 0, su: a < 95, via: true }; } else this.att = 0; if (P.cazza && v.trap < .5 && v.hoist < .05 && !m.x) { if (this.t > (this.pT || 0)) { this.premi(v.w > 0 ? 'des' : 'sin', .08); this.pT = this.t + .2; } return; } super.prua(dt, v, s);
  }
}
// e il timoniere che non perde tempo fra una manovra e l'altra: appena la barca e' uscita, e' pronto per la prossima
class Pronto extends Persona {
  scotta(v, s, cosa, buona) { const e = buona - clamp((this.hP - 8) * .02, 0, .4) - v.main; this.tieni('giu', e < -.06); this.tieni('su', e > .06); this.cz = true; }
  timone(dt, v, s) { const cz = this.g.piano.cazza && v.holder === 'helm' && s.b.hoist < .3 && s.b.sMain < s.good().main - .04 && this.hP < 22; if (cz || this.cz) { this.tieni('su', cz); if (!cz) this.tieni('giu', false); } this.cz = cz; super.timone(dt, v, s); const G = this.m.giro; if (!G) return; if (G.ph === 0 && G.t > .15) G.t = 1; if (G.ph === 2 && G.t > .8) { for (const c of ['asin', 'ades', 'sin', 'des']) this.tieni(c, false); this.m.giro = null; this.dopo = this.t; } }
}
const COPPIE = { affiatati: [{ rit: .22, prima: .7 }, { rit: .24 }, null, true], svelti: [{ rit: .22 }, { rit: .24 }], normali: [{ rit: .30 }, { rit: .34 }], lenti: [{ rit: .45 }, { rit: .48 }], scoordinati: [{ rit: 1.1 }, { rit: .32 }], solo: [{ rit: .28 }, { rit: .28 }, 'sx'] };
const REGIA = {
  // le sei di tutti, fatte in due: il piano (rotta, bordo, gennaker) e' quello che i due si dicono, a farlo sono le quattro mani
  partenza(g) { const s = g.s, b = s.b, P = g.piano, kn = b.w.tws / KN, up = upTWA(kn), c = s.clock, presto = -c + s.race.ar(b.x, b.y)[0] / 2.15 - 2.6 * smooth(3.4, 1.8, b.u) + (g.margine ?? (g.dacc ? -.6 : 2.6)); g.lento = c < 0 && (g.lento ? presto > .3 : presto > 1.6); P.aspetta = g.lento; P.twa = up + (g.lento ? 13 : 2) * D; P.lato = b.windSide; P.gen = false; P.trapezio = kn > 8.5; P.randaAlProdiere = true; },
  slalom(g) { const s = g.s, b = s.b, P = g.piano, Z = s.sfida, q = Z.d, [ux, uy, lx, ly] = Z.asse, [a, l] = q.dove(Z, b), da = (g.da ?? 10) + b.u * 1.5, dl = q.traccia(Z, a + da, ...(g.strada ?? [5.6, 5])) - l; P.gen = false; P.trapezio = false; P.randaAlProdiere = false; P.lato = b.windSide; P.twa = Math.abs(wrap(b.w.twd - Math.atan2(ux * da + lx * dl, uy * da + ly * dl))); },
  strambate(g) { const s = g.s, b = s.b, P = g.piano, Z = s.sfida; P.gen = true; P.trapezio = false; P.randaAlProdiere = false; P.twa = dnTWA(b.w.tws / KN); if (Z.w === b.windSide && Z.p === 0 && g.fatte !== Z.fatte && b.hoist > .95) { g.fatte = Z.fatte; P.lato = -Z.w; } },
  velocita(g) { const b = g.s.b, P = g.piano; P.randaAlProdiere = false; P.trapezio = false; P.lato = b.windSide; P.twa = 138 * D; P.volo = true; P.gen = Math.abs(b.TWA) > 105 * D || b.cmd.gen_up; },
  burrasca(g) { const s = g.s, b = s.b, P = g.piano, h = Math.atan2(s.sfida.porto[0] - b.x, s.sfida.porto[1] - b.y); P.gen = false; P.trapezio = true; P.randaAlProdiere = true; P.lato = b.windSide; P.twa = clamp(Math.abs(wrap(b.w.twd - h)), 48 * D, 100 * D); },
  nazare(g) { const s = g.s, b = s.b, P = g.piano, W = s.waves, o = g.o ||= {}; P.gen = true; P.trapezio = false; P.randaAlProdiere = false; W.lunga(b.x, b.y, b.t, o); const f = o.fase, sp = Math.sin(b.psi), cp = Math.cos(b.psi), corre = b.u * (sp * W.dx + cp * W.dy) - W.c0, w = b.windSide; P.lato = w; P.twa = f < -.3 || f > 2.4 ? 138 * D : clamp(180 - clamp(18 + (f - .9) * 35 + corre * 4, 12, 55), 120, 166) * D; },
  virate(g) { const s = g.s, b = s.b, P = g.piano, kn = b.w.tws / KN; P.twa = upTWA(kn) + 2 * D; P.gen = false; P.trapezio = kn > 8.5; P.randaAlProdiere = false; g.tT = (g.tT ?? 6) + 1 / 60; if (b.mode !== 'sail') g.tT = 0; if (g.tT > 12.5) { g.tT = 0; P.lato = -b.windSide; } },
  giro(g) {
    const s = g.s, b = s.b, P = g.piano, Z = s.sfida, kn = b.w.tws / KN, [A, B] = Z.boe, w = b.windSide; P.randaAlProdiere = false; P.trapezio = kn > 8.5 && b.hoist < .02;
    if (Z.k === 0) { P.gen = false; P.lato = w; const h = Math.atan2(A.x + 5 - b.x, A.y - 4 - b.y); P.twa = clamp(Math.abs(wrap(b.w.twd - h)), 50 * D, 150 * D); if (b.x > A.x - 3) P.twa = 135 * D; if (Math.abs(b.TWA) > 95 * D) P.gen = true; return; }
    if (Z.k === 1) { const dx = B.x - 3 - b.x, dy = B.y + 4 - b.y, h = Math.atan2(dx, dy), T = wrap(b.w.twd - h), d = Math.hypot(dx, dy), dn = dnTWA(kn); P.gen = d > 6 + b.u * 3; if (Math.sign(T) !== w && Math.abs(T) < dn + 6 * D && b.hoist > .9 || Math.sign(T) !== w && d < 90) P.lato = -w; P.twa = Math.sign(T) === w ? clamp(Math.abs(T), 95 * D, 160 * D) : dn; if (b.y > B.y + 1) P.twa = 60 * D; return; }
    P.gen = false; P.lato = w; P.twa = upTWA(kn) + 2 * D; P.cazza = b.hoist < .05; P.randaAlProdiere = false; },
  piatti(g) { const s = g.s, b = s.b, P = g.piano, kn = b.w.tws / KN; P.twa = upTWA(kn) + 2 * D; P.gen = false; P.trapezio = kn > 8.5; P.lato = b.windSide; P.randaAlProdiere = false; },
};
export function coppia(id, chi = 'normali', o = {}, vede) {
  const [sx, dx, fermo, dacc] = COPPIE[chi], seed = o.dado ?? 3, col = o.colpetto ?? true, g = new Tavolo('libera', { seed, sx: { ...sx, colpetto: col }, dx: { ...dx, colpetto: col } }); g.s = new Session({ ...opzioni(id, opzioniDuo('libera', { help: 'normale' }, { timoniere: 'dx', prodiere: 'sx' })), ...o }); g.piano.lato = g.s.b.windSide; g.piano.twa = Math.abs(g.s.b.TWA);
  g.dacc = dacc; if (!dacc) { const p = new Fuori(g, 'sx', { ...sx, seme: 11 + seed }); Object.assign(p, sx, { colpetto: col }); g.sx = p; } else { const p = new Affiatata(g, 'sx', { ...sx, seme: 11 + seed }), h = new Pronto(g, 'dx', { ...dx, seme: 29 + seed }); Object.assign(p, sx, { colpetto: false }); Object.assign(h, { colpetto: false }, dx); g.sx = p; g.dx = h; } // tiene premuto: un colpetto prima che la barca giri sposta di un posto solo
  if (fermo) g[fermo].step = function (dt) { this.t += dt; }; g.regia = REGIA[id]; Object.assign(g, o.tavolo); g.vai(LIM * DT, g => vede?.(g.s, g.t, g)); return g.s.over?.sfida || null;
}
export { COPPIE };
