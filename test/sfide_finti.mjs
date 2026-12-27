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
// rit: secondi fra vedere e fare; pausa: fra un colpetto e l'altro; morto: gradi di errore che lascia correre; tutto: usa anche pesi e scotte, non solo il timone
export const MANI = { principiante: { rit: .42, pausa: .55, morto: 7, tutto: false }, bravo: { rit: .32, pausa: .40, morto: 4.5, tutto: true }, campione: { rit: .24, pausa: .26, morto: 3, tutto: true } };
export class Persona1 {
  constructor(S, mani = MANI.bravo, seme = 7) { this.S = S; this.m = mani; this.buf = []; this.seme = seme * 7919 + 13; const c = () => this.rnd(); for (const k of ['rud', 'sheet', 'body', 'fore', 'corso']) this[k] = new Dito(mani, c); this.t = 0; this.st = {}; } // la mano non e' mai uguale due volte: ogni dado e' un altro tentativo
  rnd() { this.seme = (this.seme * 16807) % 2147483647; return this.seme / 2147483647; }
  vede() { const b = this.S.b; this.buf.push({ psi: b.psi, r: b.r, TWA: b.TWA, h: b.heelLee / D, x: b.x, y: b.y, u: b.u, t: b.t, ear: b.ear, curl: b.curl[1], kn: b.w.tws / KN, plan: b.onPlane }); if (this.buf.length > Math.round(this.m.rit / DT)) this.buf.shift(); return this.buf[0]; }
  // porta la prua su una rotta (radianti bussola): un colpetto lungo quanto l'errore, tenuto premuto se e' grande
  prua(h, v, k = .024) { const e = wrap(h - v.psi - v.r * .42) / D; if (Math.abs(e) > 26) { this.rud.v = Math.sign(e); this.rud.on = Math.max(this.rud.on, .10); this.rud.off = this.m.pausa * .5; } else if (this.rud.libero() && Math.abs(e) > this.m.morto) this.rud.premi(Math.sign(e), clamp(Math.abs(e) * k, .07, .6)); }
  step() {
    const S = this.S, v = this.vede(), q = this.st; this.t += DT; const i = {}; (S.role === 'timoniere' ? TIMONE : PRUA)[S.sfida.id]?.(this, S, v, q); const w = S.b.windSide;
    if (this.m.tutto) this.resto(S, v, q, w); i.rud = this.rud.passo(DT); i.sheet = this.sheet.passo(DT); i.body = this.body.passo(DT); i.fore = this.fore.passo(DT); i.course = this.corso.passo(DT); S.step(DT, i);
  }
  // chi e' bravo porta anche i pesi avanti e indietro, e la scotta che ha in mano
  resto(S, v, q, w) {
    const b = S.b, gen = b.hoist > .5, va = this.fore.libero(); if (b.mode !== 'sail') return; const vuole = gen || v.u > 4 ? .9 : -.1; if (va && Math.abs(b.aft - vuole) > .35) this.fore.premi(b.aft < vuole ? -1 : 1, clamp(Math.abs(b.aft - vuole) * .5, .1, .8));
    if (gen && S.role === 'prodiere' && this.sheet.libero()) { if (v.curl > .35) this.sheet.premi(1, .18); else if (v.ear < .04 && b.sGen > .05) this.sheet.premi(-1, .10); }
    else if (S.meHolds && !gen && S.o.mode !== 'regata' && this.sheet.libero()) { const g = S.good(), e = g.main - b.sMain; if (v.h > 20) this.sheet.premi(-1, .22); else if (Math.abs(e) > .07) this.sheet.premi(Math.sign(e), clamp(Math.abs(e) * 1.4, .08, .4)); }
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
  slalom(P, S, v) { const Z = S.sfida, g = Z.d, [ux, uy, lx, ly] = Z.asse, [a, l] = g.dove(Z, v), B = Z.boe[Z.k]; if (!B) return; const N = Z.boe[Z.k + 1], M = B.a - a - v.u * .35, fuori = P.m.rit < .3 ? 2.9 : 4, lp = B.l + B.lato * fuori, dopo = N ? N.l + N.lato * fuori : lp, k = smooth(12, 1, M), da = Math.max(6, lerp(M, M + g.passo_ * .55, k)), dl = lerp(lp, lerp(lp, dopo, .55), k) - l; P.prua(Math.atan2(ux * da + lx * dl, uy * da + ly * dl), v); },
  strambate(P, S, v, q) { const b = S.b, Z = S.sfida, w = b.windSide; if (b.mode !== 'sail') return; const twd = b.w.twd; if (Z.w === w && Z.p === 0 && b.hoist > .95 && (q.fatte !== Z.fatte)) { if ((q.att = (q.att || 0) + DT) > P.m.rit) { q.fatte = Z.fatte; q.att = 0; q.gira = w; } } if (q.gira) { const oltre = w !== q.gira, a = Math.abs(v.TWA) / D; if (oltre && a < 158) q.gira = 0; const lento = Math.abs(v.r) > (oltre ? .30 : .42); if (!lento) { P.rud.v = -q.gira; P.rud.on = .06; P.rud.off = .05; } return; } P.prua(twd - w * dnTWA(v.kn), v); },
  velocita(P, S, v) { const b = S.b; P.prua(b.w.twd - b.windSide * (v.h > 14 ? 150 : v.kn > 22 ? 142 : P.m.tutto ? 136 : 130) * D, v); },
  burrasca(P, S, v) { const b = S.b, Z = S.sfida; if (b.mode !== 'sail') { if (b.mode === 'capsized' && !b.wantR && b.capT > 1.5) S.righting(); return; } const h = verso(S, ...Z.porto), a = Math.abs(wrap(b.w.twd - h)) / D; P.prua(b.w.twd - b.windSide * clamp(a - clamp((v.h - 10) * 1.1, 0, 28), 42, 100) * D, v); },
  nazare(P, S, v, q) { const b = S.b, Z = S.sfida, W = S.waves, o = q.o ||= {}; W.lunga(v.x, v.y, v.t, o); const f = o.fase; if (f < -.3 || f > 2.4) { P.prua(b.w.twd - b.windSide * 138 * D, v); q.lato = b.windSide; return; } const s = Math.sin(v.psi), c = Math.cos(v.psi), corre = v.u * (s * W.dx + c * W.dy) - W.c0; P.prua(Math.atan2(W.dx, W.dy) + (q.lato || 1) * clamp(12 + (f - .9) * 35 + corre * 6, 4, 55) * D, v); },
};
const PRUA = {
  strambate(P, S, v, q) { const b = S.b, Z = S.sfida; if (Z.w === b.windSide && Z.p === 0 && b.hoist > .95 && !S.ai.man && q.fatte !== Z.fatte) { if ((q.att = (q.att || 0) + DT) > P.m.rit) { q.fatte = Z.fatte; q.att = 0; S.turnKey(); } } },
};
export function persona(id, ruolo = 'timoniere', mani = 'bravo', o = {}, vede) {
  const S = new Session({ ...opzioni(id, { role: ruolo, help: 'normale' }), ...o }), P = new Persona1(S, MANI[mani], o.dado ?? 7); for (let i = 0; i < LIM && !S.over; i++) { P.step(); if (S.role === 'prodiere' && S.b.mode === 'capsized' && !S.b.wantR && S.b.capT > 1.2) S.righting(); vede?.(S, i * DT); S.ev.length = 0; } return S.over?.sfida || null;
}

// ---------- due persone sulla stessa tastiera ----------
// chi si e' messo d'accordo: il prodiere parte alla chiamata, non quando vede girare la barca. Dal trapezio ci mette piu' di un secondo a rientrare, quindi deve partire prima
class Affiatata extends Persona { prua(dt, v, s) { const P = this.g.piano, m = this.m, a = Math.abs(v.TWA) / D; if (!m.x && P.lato !== v.w && v.mode === 'sail' && v.u > 1.5 && !s.b.genBusy) { if ((this.att = (this.att || 0) + dt) > (a > 95 ? (this.poi ?? 1.5) : this.prima ?? .1)) m.x = { da: v.w, t: 0, su: a < 95, via: true }; } else this.att = 0; super.prua(dt, v, s); } }
const COPPIE = { affiatati: [{ rit: .22 }, { rit: .24 }, null, true], svelti: [{ rit: .22 }, { rit: .24 }], normali: [{ rit: .30 }, { rit: .34 }], lenti: [{ rit: .45 }, { rit: .48 }], scoordinati: [{ rit: 1.1 }, { rit: .32 }], solo: [{ rit: .28 }, { rit: .28 }, 'sx'] };
const REGIA = {
  virate(g) { const s = g.s, b = s.b, P = g.piano, kn = b.w.tws / KN; P.twa = upTWA(kn) + 2 * D; P.gen = false; P.trapezio = kn > 8.5; P.randaAlProdiere = false; g.tT = (g.tT ?? 6) + 1 / 60; if (b.mode !== 'sail') g.tT = 0; if (g.tT > 12.5) { g.tT = 0; P.lato = -b.windSide; } },
  giro(g) {
    const s = g.s, b = s.b, P = g.piano, Z = s.sfida, kn = b.w.tws / KN, [A, B] = Z.boe, w = b.windSide; P.randaAlProdiere = false; P.trapezio = kn > 8.5 && b.hoist < .02;
    if (Z.k === 0) { P.gen = false; P.lato = w; const h = Math.atan2(A.x + 5 - b.x, A.y - 4 - b.y); P.twa = clamp(Math.abs(wrap(b.w.twd - h)), 50 * D, 150 * D); if (b.x > A.x - 3) P.twa = 135 * D; if (Math.abs(b.TWA) > 95 * D) P.gen = true; return; }
    if (Z.k === 1) { const dx = B.x - 3 - b.x, dy = B.y + 4 - b.y, h = Math.atan2(dx, dy), T = wrap(b.w.twd - h), d = Math.hypot(dx, dy), dn = dnTWA(kn); P.gen = d > 18 + b.u * 4.2; if (Math.sign(T) !== w && Math.abs(T) < dn + 6 * D && b.hoist > .9 || Math.sign(T) !== w && d < 90) P.lato = -w; P.twa = Math.sign(T) === w ? clamp(Math.abs(T), 95 * D, 160 * D) : dn; if (b.y > B.y + 1) P.twa = 60 * D; return; }
    P.gen = false; P.lato = w; P.twa = upTWA(kn) + 2 * D; P.randaAlProdiere = false; },
  piatti(g) { const s = g.s, b = s.b, P = g.piano, kn = b.w.tws / KN; P.twa = upTWA(kn) + 2 * D; P.gen = false; P.trapezio = kn > 8.5; P.lato = b.windSide; P.randaAlProdiere = false; },
};
export function coppia(id, chi = 'normali', o = {}, vede) {
  const [sx, dx, fermo, dacc] = COPPIE[chi], seed = o.dado ?? 3, col = o.colpetto ?? true, g = new Tavolo('libera', { seed, sx: { ...sx, colpetto: col }, dx: { ...dx, colpetto: col } }); g.s = new Session({ ...opzioni(id, opzioniDuo('libera', { help: 'normale' }, { timoniere: 'dx', prodiere: 'sx' })), ...o }); g.piano.lato = g.s.b.windSide; g.piano.twa = Math.abs(g.s.b.TWA);
  if (dacc) { const p = new Affiatata(g, 'sx', { ...sx, seme: 11 + seed }); Object.assign(p, sx, { colpetto: false }); g.sx = p; } // tiene premuto: un colpetto prima che la barca giri sposta di un posto solo
  if (fermo) g[fermo].step = function (dt) { this.t += dt; }; g.regia = REGIA[id]; g.vai(LIM * DT, g => vede?.(g.s, g.t, g)); return g.s.over?.sfida || null;
}
export { COPPIE };
