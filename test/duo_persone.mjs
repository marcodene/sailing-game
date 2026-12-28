// Due persone simulate alla stessa tastiera: vedono con 0,25-0,4 s di ritardo, premono tasti veri (KeyboardEvent.code) con dita vere e capiscono la manovra da come si muove la barca.
import { Session } from '../js/session.js'; import { Duo, Tastiera, META, opzioniDuo, POSTI } from '../js/duo.js'; import { Computer, upTWA, dnTWA } from '../js/ai.js'; import { PRESETS, KN, clamp, wrap } from '../js/wind.js'; import { Boat, DT, DEG as D } from '../js/physics.js';
export const FR = 1 / 60;
const tastoDi = (lato, cmd) => Object.keys(META[lato]).find(c => META[lato][c] === cmd);
export class Persona {
  constructor(g, lato, o = {}) { this.g = g; this.lato = lato; this.rit = o.rit ?? .32; this.seme = o.seme || 5; this.buf = []; this.giu = new Map(); this.t = 0; this.libera = {}; this.m = {}; this.visto = null; }
  rnd() { this.seme = (this.seme * 16807) % 2147483647; return this.seme / 2147483647; }
  get ruolo() { return this.g.k.ruolo[this.lato]; }
  // un dito: preme per un certo tempo. Lo stesso comando non si ripreme prima che il dito sia tornato su
  premi(cmd, dur = .11) { const c = tastoDi(this.lato, cmd); if (this.giu.has(c) || this.t < (this.libera[c] || 0)) return false; this.giu.set(c, this.t + dur * (.85 + .3 * this.rnd())); this.g.tasto(c, true); return true; }
  tieni(cmd, on) { const c = tastoDi(this.lato, cmd); if (on) { if (!this.giu.has(c)) this.g.tasto(c, true); this.giu.set(c, 1e9); } else if (this.giu.has(c)) { this.giu.delete(c); this.libera[c] = this.t + .05; this.g.tasto(c, false); } }
  molla() { for (const c of [...this.giu.keys()]) { this.giu.delete(c); this.g.tasto(c, false); } }
  step(dt) {
    this.t += dt; for (const [c, f] of [...this.giu]) if (this.t >= f) { this.giu.delete(c); this.libera[c] = this.t + .05; this.g.tasto(c, false); }
    const s = this.g.s, b = s.b; this.buf.push({ t: this.t, TWA: b.TWA, r: b.r, phi: b.phi, p: b.p, u: b.speedKn, holder: b.holder, passT: b.passT, main: b.sMain, gen: b.sGen, jib: b.sJib, curl: b.curl[1], ear: b.ear, hoist: b.hoist, trap: b.trap, hy: b.helmY, cy: b.crewPos, mode: b.mode, off: s.duo.off, gat: b.gatOpen, w: b.windSide, fermo: s.duo.off && s.duo.off.r, capT: b.capT, wantR: b.wantR });
    while (this.buf.length > 1 && this.buf[1].t <= this.t - this.rit) this.buf.shift(); this.v = this.buf[0]; const v = this.v; const hv = -v.phi * v.w / D, pv = -v.p * v.w / D; this.hS = this.hS === undefined ? hv : this.hS + (hv - this.hS) * dt / .30; this.pS = (this.pS || 0) + (pv - (this.pS || 0)) * dt / .22; this.hP = this.hS + clamp(this.pS, -25, 25) * (this.rit + .25); // sbandamento visto e dove sta andando: chi va in barca lo sente
    if (this.ruolo !== this.r0) { this.r0 = this.ruolo; this.m = {}; this.molla(); } if (this.ruolo === 'timoniere') this.timone(dt, v, s); else this.prua(dt, v, s);
  }
  // chi e' alla randa: lasca se sbanda troppo, ricazza piano quando la barca e' di nuovo piatta
  scotta(v, s, cosa, buona) {
    this.prua0 = Math.abs(v.TWA) < 32 * D && v.u < 1.6 ? (this.prua0 || 0) + FR : 0; if (this.prua0 > 1.6 && cosa === 'main') { if (v.main > .12 && this.t > (this.sT || 0)) { this.premi('giu', .5); this.sT = this.t + .6; } return; } // fermi in prua: si lasca e si lascia cadere la prua
    if (this.t < (this.sT || 0)) return; const h = this.hP, P = this.g.piano, fuori = v.cy * v.w > 1.5; if (P.aspetta) { if (v[cosa] > .2) { this.premi('giu', .3); this.sT = this.t + .4; } return; }
    const lim = fuori ? 13 : 17, sale = this.pS > 3; if (h > lim && (this.sL !== 1 || sale || this.t > this.sM + 1)) { this.premi('giu', clamp((h - lim + 4) * .013, .08, .24)); this.sL = 1; this.sM = this.t; this.sT = this.t + (sale ? .45 : .8); } else if (h < (this.sL === 1 ? 1 : -6) && v.main < .97) { this.premi('su', clamp((3 - h) * .016, .12, .4)); this.sL = 0; this.sT = this.t + .45; } else { const e = buona - v[cosa]; if (e < -.08) { this.premi('giu', clamp(-e, .08, .3)); this.sT = this.t + .7; } else if (e > .06 && h < 9) { this.premi('su', clamp(e * 1.1, .1, .3)); this.sT = this.t + .7; } }
  }
  comune(v, s) {
    const d = s.duo, q = d.off; if (q && q.r !== this.ruolo) { this.vistoOff = (this.vistoOff || 0) + FR; if (this.vistoOff > this.rit + (this.lento || 0)) { this.vistoOff = 0; if (!this.sordo) { this.premi('randa', .09); return true; } } } else this.vistoOff = 0;
    if (v.mode !== 'sail') { this.m = {}; for (const c of ['sin', 'des', 'asin', 'ades']) this.tieni(c, false); if (v.mode === 'capsized' && v.capT > 1.6 && !v.wantR && !d.pronti[this.ruolo] && this.t > (this.rT || 0)) { this.premi('randa', .1); this.rT = this.t + 1.2; } return true; } return false;
  }
  timone(dt, v, s) {
    if (this.comune(v, s)) return; const P = this.g.piano, a = Math.abs(v.TWA) / D, w = Math.sign(v.TWA) || 1, m = this.m, h = this.hP;
    if (m.giro) { this.gira(dt, v, s, a, w, m); return; }
    if (P.penale || m.pen) { // il 360: prima ci si mette quasi al centro e si prende velocita', poi si poggia, si stramba, si orza e si vira sempre dalla stessa parte
      const Q = m.pen || (m.pen = { t: 0, ph: 0, w: v.w }), y = v.hy * w; Q.t += dt; const fatto = !P.penale || Q.t > 40; if (fatto) { m.pen = null; for (const c of ['sin', 'des']) this.tieni(c, false); return; }
      if (Math.abs(v.hy) > .6 && this.t > (this.pT || 0)) { this.premi(v.hy > 0 ? 'asin' : 'ades', .08); this.pT = this.t + .5; } else if (y < -.2 && this.t > (this.pT || 0)) { this.premi(w > 0 ? 'ades' : 'asin', .08); this.pT = this.t + .6; }
      if (Q.ph === 0) { if (Q.t > 2 && v.u > 2.2 && Math.abs(h) < 14) { Q.ph = 1; Q.dir = -w; } else if (Q.t > .3 && this.t > (this.tT || 0) && a < 85) { this.premi(w > 0 ? 'sin' : 'des', .2); this.tT = this.t + .6; } return; } this.tieni(Q.dir > 0 ? 'des' : 'sin', Math.abs(v.r) < (a > 140 ? .34 : a > 70 ? .45 : .62)); if (v.holder === 'helm' && this.t > (this.sT || 0)) { const vuole = a > 100 ? .25 : a > 50 ? .55 : .7; if (Math.abs(vuole - v.main) > .1) { this.premi(vuole > v.main ? 'su' : 'giu', .2); this.sT = this.t + .4; } } return; }
    if (P.lato !== v.w && this.t > (this.dopo || 0) && v.passT <= 0 && !(s.b.genBusy) && v.u > 1.5) { m.giro = { ph: 0, t: 0, da: v.w, su: a < 95 }; return; }
    // rotta: colpetti di timone, poi si aspetta di vedere l'effetto
    const see = Math.abs(v.TWA + v.r * -.45), t = P.twa + (a < 75 ? -clamp((h - 13) * .8, 0, 8) * D : a > 100 ? clamp((h - 12) * 1.0, 0, 18) * D : 0), e = see - t; if (this.t > (this.tT || 0) && Math.abs(e) > (a < 75 ? 3.2 : 5) * D) { const dir = Math.sign(e) * w; this.premi(dir > 0 ? 'des' : 'sin', clamp(Math.abs(e) / D * .026, .09, .9)); this.tT = this.t + clamp(Math.abs(e) / D * .026, .09, .9) + .5; }
    if (v.holder === 'helm' && v.passT <= 0) this.scotta(v, s, 'main', s.good().main);
    // peso: un posto per volta, e solo se dura
    const y = v.hy * w; this.hL = this.hL === undefined ? h : this.hL + (this.hS - this.hL) * dt / 1.1; if (this.t > (this.pT || 0)) { const L = this.hL, vuole = P.aspetta ? .42 : a > 100 ? (L > 9 ? 1.05 : L < -4 ? .42 : null) : L > 8 ? 1.05 : L < -7 && v.cy * w < .6 ? .42 : null; if (vuole !== null && Math.abs(vuole - y) > .2) { this.premi((vuole > y) === (w > 0) ? 'ades' : 'asin', .10); this.pT = this.t + .9; } }
    // prima di issare e dopo aver ammainato: la randa cambia mano
    if (v.holder === 'helm' && a < 62 && v.hoist < .02 && P.randaAlProdiere && v.passT <= 0 && !s.duo.off && this.t > (this.rT || 0)) { this.premi('randa', .1); this.rT = this.t + 5; }
  }
  gira(dt, v, s, a, w, m) {
    const G = m.giro, verso = G.su ? G.da : -G.da; G.t += dt; if (G.ph === 0) { if (G.t > .75 + (this.lento || 0)) { G.ph = 1; G.t = 0; } return; }
    const fatto = v.w !== G.da; if (G.ph === 1) {
      const vicino = G.su ? a < 13 || fatto : a > 174 || fatto; if (G.su) this.tieni(verso > 0 ? 'des' : 'sin', !(fatto && a > 24)); else { const lento = Math.abs(v.r) > (fatto ? .34 : .40); this.tieni(verso > 0 ? 'des' : 'sin', !lento && !(fatto && a < 156)); }
      if (vicino && !G.peso) { G.peso = true; } const dove = G.su ? .72 : .06; if (G.peso && this.colpetto) { if (!G.c) { G.c = true; this.premi(-G.da > 0 ? 'ades' : 'asin', .12); } } else if (G.peso) this.tieni(-G.da > 0 ? 'ades' : 'asin', !(v.hy * -G.da > dove)); if (v.holder === 'helm' && G.su && fatto && v.main > .72 && !G.l) { G.l = true; this.premi('giu', .3); }
      if ((fatto && (G.su ? a > 24 : a < 154)) || G.t > 7) { G.ph = 2; G.t = 0; for (const c of ['sin', 'des']) this.tieni(c, false); } return; }
    if (G.ph === 2) { if (!this.colpetto) this.tieni(-G.da > 0 ? 'ades' : 'asin', !(v.hy * -G.da > (G.su ? .72 : .06)) && G.t < 2.2); if (G.t > .7 && this.t > (this.tT || 0)) { const e = Math.abs(v.TWA + v.r * -.45) - this.g.piano.twa; if (Math.abs(e) > 6 * D) { this.premi(Math.sign(e) * w > 0 ? 'des' : 'sin', clamp(Math.abs(e) / D * .022, .1, .6)); this.tT = this.t + .6; } } if (G.t > 2.4) { for (const c of ['asin', 'ades']) this.tieni(c, false); m.giro = null; this.dopo = this.t + 2; } }
  }
  prua(dt, v, s) {
    if (v.gat > 0 && v.gat < 2 && this.gatto && this.t > (this.gT || 0)) { this.premi('ades', .1); this.gT = this.t + 3; } if (this.comune(v, s)) return; const P = this.g.piano, a = Math.abs(v.TWA) / D, w = Math.sign(v.TWA) || 1, h = this.hP, m = this.m, y = v.cy * w, gen = v.hoist > .5;
    // la manovra si legge dalla barca: quando la prua (o la poppa) sta per passare nel vento si attraversa
    const giraSu = a < 38 && v.r * w > .22, giraGiu = a > 160 && -v.r * w > .06; if (!m.x && (giraSu || giraGiu)) m.x = { da: v.w, t: 0, su: giraSu };
    if (m.x) { const X = m.x; X.t += dt; const parti = X.su ? a < (v.trap > .3 ? 27 : 12) || v.w !== X.da : a > 174 || v.w !== X.da, lato = -X.da, fatto = v.w !== X.da, dove = P.penale ? .06 : X.su ? (P.trapezio ? 1.3 : .72) : .08; if (parti || X.via) { X.via = true; const ok = v.cy * lato > (this.colpetto ? .1 : dove); if (this.colpetto) { if (!X.c) { X.c = true; this.premi(lato > 0 ? 'des' : 'sin', .12); } } else this.tieni(lato > 0 ? 'des' : 'sin', !ok); if ((ok && fatto) || X.t > 7) { this.tieni('des', false); this.tieni('sin', false); m.x = null; this.pT = this.t + .5; } } else if (X.t > 3.5) m.x = null; return; }
    if (v.holder === 'crew' && !gen && v.passT <= 0) this.scotta(v, s, 'main', s.good().main);
    if (gen && v.hoist > .97 && this.t > (this.sT || 0)) { if (v.curl > .35) { this.premi('su', .2); this.sT = this.t + .5; } else if (v.ear < .04 && v.gen > .05) { this.premi('giu', .11); this.sT = this.t + .7; } }
    // barca piatta: ogni posto vale una decina di gradi; ci si sposta di quel che serve, un po' meno, e si aspetta di vedere
    if (this.t > (this.pT || 0) && !s.b.genBusy) {
      if (P.aspetta) { if (y > .6) { this.premi(w > 0 ? 'sin' : 'des', .09); this.pT = this.t + .5; } } else { const S = POSTI.prodiere, i = s.duo.peso.prodiere.i * w, top = gen || v.u < 3 ? 2 : 4, vuole = y + (h - 4) * .062, q = [-2, -1, 0, 1, 2, 3, 4].filter(k => k <= top).reduce((A, k) => (Math.abs(Math.sign(k) * S[Math.abs(k)] - vuole) < Math.abs(Math.sign(A) * S[Math.abs(A)] - vuole) ? k : A), 0); const mano = v.holder === 'crew' && !gen && v.passT <= 0 && a < 100, margine = mano && v.main < s.good().main - .07; if (Math.abs(h - 4) > 4.5 && q !== i && !(q < i && margine && h > -16)) { this.premi((q > i) === (w > 0) ? 'des' : 'sin', .08); this.pT = this.t + (Math.abs(q - i) > 1 || Math.abs(h - 4) > 14 ? .20 : .85); } } }
    if (this.t > (this.gT || 0)) { const su = s.b.cmd.gen_up; if (P.gen && !su && a > 108 && a < 165 && v.u > 1.5) { this.premi('ades', .1); this.gT = this.t + 5; } else if (!P.gen && su) { this.premi('ades', .1); this.gT = this.t + 5; } }
  }
}
// tavolo di gioco: una tastiera, una partita, due persone, 60 fotogrammi al secondo
export class Tavolo {
  constructor(id, o = {}) {
    this.k = new Tastiera(o.ruolo); this.s = new Session(opzioniDuo(id, { holder: o.holder || 'crew', wind: { ...PRESETS.medio, ...o.wind }, seed: o.seed ?? 3, help: o.help || 'normale', mate: 'buono', rival: o.rival ?? 'buono', laps: 1, len: o.len || 180, danni: o.danni !== false, count: 30 }, { timoniere: this.k.ruolo.sx === 'timoniere' ? 'sx' : 'dx', prodiere: this.k.ruolo.sx === 'timoniere' ? 'dx' : 'sx' }));
    this.sx = new Persona(this, 'sx', { rit: .30, seme: 11 + (o.seed || 3), ...o.sx }); this.dx = new Persona(this, 'dx', { rit: .34, seme: 29 + (o.seed || 3), ...o.dx }); Object.assign(this.sx, o.sx); Object.assign(this.dx, o.dx); this.piano = { lato: this.s.b.windSide, twa: upTWA(this.s.b.w.tws / KN), gen: false, trapezio: true, randaAlProdiere: true, aspetta: false }; this.giu = new Set(); this.max = [0, 0, 0, 0, 0, 0, 0]; this.combo = new Map(); this.t = 0; this.filtro = o.filtro || null; this.visti = new Set(); this.messi = {};
  }
  tasto(code, su) { // passa per il modello di tastiera, se c'e'
    if (su) this.giu.add(code); else this.giu.delete(code); if (!this.filtro) { if (su) this.k.premi(code, false); else this.k.lascia(code); return; } const V = this.filtro(this.giu, this.visti); for (const c of this.visti) if (!V.has(c)) this.k.lascia(c); for (const c of V) if (!this.visti.has(c)) this.k.premi(c, false); this.visti = V;
  }
  frame(extra) {
    const s = this.s; this.t += FR; this.regia?.(this); this.sx.step(FR); this.dx.step(FR); const n = this.giu.size; this.max[Math.min(6, n)]++; if (n > 2) { const q = [...this.giu].sort().join(' '); this.combo.set(q, (this.combo.get(q) || 0) + 1); }
    const I = this.k.leggi(); if (extra) extra(I); for (let i = 0; i < 2; i++) s.step(DT, I); for (const [r, a] of this.k.colpi.splice(0)) s.duo.azione(r, a); for (const e of s.duo.ev.splice(0)) { this.messi[e[0]] = (this.messi[e[0]] || 0) + 1; } if (s.msg && s.msg !== this._m) { this._m = s.msg; (this.detti || (this.detti = [])).push([s.t.toFixed(0), s.msg.txt]); } s.ev.length = 0;
  }
  vai(sec, f) { const n = Math.round(sec / FR); for (let i = 0; i < n && !s_over(this); i++) { this.frame(); if (f && f(this) === false) break; } return this; }
}
const s_over = g => !!g.s.over;
// la regata: la strada la dice la stessa tattica del rivale, ma a portare la barca sono i tasti
export function regista(g) {
  const s = g.s, P = g.piano, b = s.b; g.n = (g.n || 0) + 1; if (g.n % 6) return; s.race.steer(s.me, s.ai, s.clock, s.flotta.vicini(s.io)); const G = s.ai.goal, kn = (s.ai.twsF || b.w.tws) / KN; P.lato = G.side; P.aspetta = !!G.hold; P.gen = s.me.leg === 'poppa' && !s.ai.noGen && !s.b.dn.palo; P.trapezio = kn > 8.5;
  P.twa = G.twa ?? (G.mode === 'bolina' ? upTWA(kn) + 2 * D : dnTWA(kn)); if (P.aspetta) P.twa = 60 * D; P.randaAlProdiere = s.me.leg === 'bolina' && kn > 6.5; P.penale = s.me.pen > 0 && s.clock > 0 && b.hoist < .02 && s.me.leg !== 'fine'; if (s.me.pen > 0) { P.gen = false; P.lato = b.windSide; P.trapezio = false; } if (b.hoist < .5 && Math.abs(b.TWA) > 95 * D && P.gen) P.twa = 135 * D;
}
// lo stesso, ma guarda e basta: `regista` mette le mani nel computer della partita, e quelle mani nel registro non ci sono
export const guarda = g => { const s = g.s, P = g.piano, b = s.b, a = g.occhio ||= new Computer(Object.create(b, { cmd: { value: new Boat().cmd, writable: true } }), s.field, { skill: 'buono', seed: 7 }), e = g.e ||= { ...s.me }; g.n = (g.n || 0) + 1; if (g.n % 6) return; if (e.leg !== s.me.leg || e.lap !== s.me.lap) e.wp = 0; Object.assign(e, { leg: s.me.leg, lap: s.me.lap, pen: s.me.pen }); a.man = null; s.race.steer(e, a, s.clock, []); const m = a.goal, kn = b.w.tws / KN;
  P.lato = m.side; P.aspetta = !!m.hold; P.gen = e.leg === 'poppa' && !b.dn.palo; P.trapezio = kn > 8.5; P.twa = m.twa ?? (m.mode === 'bolina' ? upTWA(kn) + 2 * D : dnTWA(kn)); if (P.aspetta) P.twa = 60 * D; P.randaAlProdiere = e.leg === 'bolina' && kn > 6.5; P.penale = e.pen > 0 && s.clock > 0 && b.hoist < .02 && e.leg !== 'fine'; if (e.pen > 0) { P.gen = false; P.lato = b.windSide; P.trapezio = false; } if (b.hoist < .5 && Math.abs(b.TWA) > 95 * D && P.gen) P.twa = 135 * D; };
