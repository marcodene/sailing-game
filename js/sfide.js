// Le sfide: da uno a tre minuti, una medaglia in fondo. Un meccanismo solo per tutte.
// Nessun codice grafico e nessuna pagina: Sfida sta accanto a Session, guarda la barca a ogni passo, tiene boe e cronometro, conta, decide quando e' finita. Si prova con node (test/sfide.test.mjs) e la puo' usare la rete: fa i conti chi porta la barca.
// Senza pagina: new Session(opzioni('slalom', { role: 'timoniere' })), poi S.step(DT, ingressi) finche' S.over; in S.over.sfida il risultato: id, modo, valore, medaglia, perche
// Le condizioni sono sempre le stesse, per tutti e a ogni tentativo: vento, raffiche, onde, posto e assetto di partenza. La fisica e' quella del resto del gioco, e gli aiuti pure.
import { DT, DEG as D } from './physics.js';
import { KN, clamp, lerp, smooth, wrap } from './wind.js';
import { T, num } from './lingua.js';
import { ostacoli } from './urti.js';

const LONTANO = [1e6, 1e6];
// da una rotta (gradi bussola) al vettore: est, nord
const verso = g => [Math.sin(g * D), Math.cos(g * D)];

// ---------- l'elenco ----------
// Ogni voce: id; nome; riga, che cosa si fa, otto parole al massimo; due: solo per due persone; misura: come si scrive il risultato (tempo, metri, nodi, punti); meno: vince il numero piu' piccolo; sec: quanto dura al massimo
// o: le condizioni (opzioni di Session); prepara, passo: all'inizio e a ogni passo di fisica; rotta: dove va il computer quando il timone e' suo, dieci volte al secondo; ora: l'orologio; stato: la riga a schermo
// soglie: bronzo, argento, oro, secondo come la si fa: da timoniere, da prodiere, in due. Tarate con le prove (test/sfide_tara.mjs), non a occhio
export const SFIDE = [
  { id: 'partenza', nome: 'Partenza perfetta', riga: 'Sulla linea, al via, a tutta velocità', misura: 'metri', meno: true, sec: 60,
    o: { mode: 'regata', wind: { mean: 12, gust: .14, gustFreq: .45, lull: .12, lullFreq: .35, shift: 3, waves: .35 }, seed: 11, count: 40, laps: 1, len: 260, holder: 'crew', rival: 'buono', avversari: ['jonas', 'nina', 'luca', 'greta', 'sofie'] },
    soglie: { timoniere: [25, 12, 5], prodiere: [25, 12, 5], due: [25, 12, 5] },
    dopo: 15, ideale: 38, // quanti secondi dopo il via si misura, e quanti metri verso il vento ha fatto a quel punto chi e' partito perfetto
    prepara(Z, S) { S.ocsMsg = 1; },
    passo(Z, dt, S, b) {
      const a = S.race.ar(b.x, b.y)[0], c = S.clock, q = this; Z.dalla = -a; if (S.me.pen > 0 && !S.me.ocs) { Z.chiudi(null, 'Contatto: avevi torto'); return; } if (c < 0) return;
      if (S.me.ocs && S.me.leg === 'via') { S.dice(T('Partenza anticipata'), 6, 3); Z.oltre = Math.max(0, a); Z.chiudi(null, 'Partenza anticipata'); return; }
      Z.persi = Math.max(0, q.ideale * c / q.dopo - a); if (c >= q.dopo) Z.chiudi(Math.max(0, q.ideale - a)); },
    ora: (Z, S) => S.clock, stato: (Z, S) => (S.clock < 0 ? T('{0} m alla linea', Math.max(0, Math.round(Z.dalla))) : T('persi {0} m', Math.round(Z.persi || 0))) },

  { id: 'slalom', nome: 'Slalom', riga: 'Arancio a sinistra, gialle a destra', misura: 'tempo', meno: true, sec: 180,
    o: { mode: 'libera', wind: { mean: 13, gust: .16, gustFreq: .45, lull: .12, lullFreq: .3, shift: 3, waves: .35 }, seed: 7, start: 'lasco', holder: 'helm' },
    soglie: { timoniere: [95, 80, 70], prodiere: [95, 80, 70], due: [95, 80, 70] },
    twa: 102, boe: 10, passo_: 38, largo: 7, prima: 55, costa: 5, // rotta della fila rispetto al vento; quante boe, ogni quanti metri, di quanto sono sfalsate; metri prima della prima; secondi per ogni boa saltata o toccata
    prepara(Z, S) {
      const q = this, g = 180 - q.twa, [ux, uy] = verso(g), [lx, ly] = verso(g - 90), x0 = -200, y0 = -150; Z.asse = [ux, uy, lx, ly, x0, y0]; // u: avanti lungo la fila; l: a sinistra
      Z.boe = Array.from({ length: q.boe }, (_, i) => { const lato = i % 2 ? 1 : -1, a = q.prima + i * q.passo_, l = -lato * q.largo; return { x: x0 + ux * a + lx * l, y: y0 + uy * a + ly * l, a, l, lato, id: 'b' + i, fatta: 0 }; }); // lato: -1 si lascia a sinistra, 1 a destra
      Z.metti(x0, y0, q.twa); Z.k = 0; Z.err = 0; },
    dove(Z, b) { const [ux, uy, lx, ly, x0, y0] = Z.asse, dx = b.x - x0, dy = b.y - y0; return [dx * ux + dy * uy, dx * lx + dy * ly]; },
    passo(Z, dt, S, b) {
      const q = this, [a, l] = q.dove(Z, b), B = Z.boe[Z.k]; Z.tocca(dt, B2 => { if (B2.toccata) return; B2.toccata = true; Z.err++; S.dice(T('Boa toccata: +{0} s', q.costa), 5, 1.8); S.ev.push(['tocco']); });
      if (a > B.a && b.mode === 'sail') { const bene = (l - B.l) * B.lato > 0; B.fatta = bene ? 1 : -1; if (!bene) { Z.err++; S.dice(T('Boa saltata: +{0} s', q.costa), 5, 1.8); S.ev.push(['blocked']); } else S.ev.push(['mark']); Z.k++; }
      if (Z.k >= q.boe) { Z.chiudi(Z.t + Z.err * q.costa); return; } if (Z.t > q.sec) Z.chiudi(null, 'Tempo scaduto'); const M = Z.boe[Z.k]; Z.meta = { x: M.x, y: M.y, lato: M.lato, h: 2.7 }; },
    rotta(Z, S, ai, b) { const q = this, [ux, uy, lx, ly] = Z.asse, [a, l] = q.dove(Z, b), B = Z.boe[Z.k]; if (!B) return; const N = Z.boe[Z.k + 1], M = B.a - a, fuori = 3.4, lp = B.l + B.lato * fuori, dopo = N ? N.l + N.lato * fuori : lp, k = smooth(14, 2, M), da = Math.max(6, lerp(M, M + q.passo_ * .55, k)), dl = lerp(lp, lerp(lp, dopo, .55), k) - l, x = ux * da + lx * dl, y = uy * da + ly * dl; Z.vaiA(ai, Math.atan2(x, y)); },
    ora: Z => Z.t, stato: Z => T('Boa {0} di {1}', Math.min(Z.k + 1, Z.boe.length), Z.boe.length) + (Z.err ? ' · +' + T('{0} s', Z.err * 5) : '') },

  { id: 'strambate', nome: 'Dieci strambate', riga: 'Il più in fretta possibile. Chi scuffia ha finito', misura: 'tempo', meno: true, sec: 180,
    o: { mode: 'libera', wind: { mean: 14.5, gust: .20, gustFreq: .5, lull: .15, lullFreq: .3, shift: 4, waves: .4 }, seed: 3, start: 'lasco', gen: true, holder: 'helm', dove: [0, -1000] },
    soglie: { timoniere: [110, 85, 70], prodiere: [110, 85, 70], due: [110, 85, 70] },
    quante: 10,
    prepara(Z, S, b) { Z.fatte = 0; Z.w = b.windSide; Z.p = 0; },
    // una strambata vale quando il gennaker e' pieno dalla parte nuova, e la barca e' uscita dalla poppa piena: dondolare attorno al vento non conta
    passo(Z, dt, S, b) {
      const w = b.windSide, a = Math.abs(b.TWA) / D, su = b.hoist > .95; if (b.mode !== 'sail') { Z.chiudi(null, 'Scuffia'); return; } if (Z.t > this.sec) { Z.chiudi(null, 'Tempo scaduto'); return; }
      const nuova = su && w !== Z.w && a < 160 && Math.sign(b.boom) === -w && b.genSwap >= 1 && b.fill.gen > .6; Z.p = nuova ? Z.p + dt : 0; if (Z.p < .35) return; Z.w = w; Z.p = 0; Z.fatte++; S.ev.push(['mark']); if (Z.fatte >= this.quante) Z.chiudi(Z.t); },
    rotta(Z, S, ai, b) { ai.goal.mode = 'lasco'; ai.goal.twa = null; ai.goal.hold = false; if (!ai.man && ai.goal.side === Z.w && b.windSide === Z.w && b.hoist > .95) { ai.manT = Math.max(ai.manT, 2); ai.request('strambata'); } },
    ora: Z => Z.t, stato(Z) { return T('{0} di {1}', Z.fatte, this.quante); } },

  { id: 'velocita', nome: 'Velocità massima', riga: 'Dieci secondi filati, i più veloci', misura: 'nodi', sec: 90,
    o: { mode: 'libera', wind: { mean: 21, gust: .30, gustFreq: .6, lull: .12, lullFreq: .25, shift: 4, waves: .35 }, seed: 4, start: 'lasco', gen: true, holder: 'helm', dove: [-300, -1500] },
    soglie: { timoniere: [18, 21, 24], prodiere: [18, 21, 24], due: [18, 21, 24] },
    finestra: 10, // secondi: la media si fa sulla strada percorsa, come le classifiche col GPS
    prepara(Z, S, b) { Z.nastro = new Float64Array(Math.round(this.finestra / DT)); Z.i = Z.piene = Z.somma = 0; Z.best = 0; Z.ora10 = 0; Z.px = b.x; Z.py = b.y; },
    passo(Z, dt, S, b) {
      const N = Z.nastro, n = N.length; let d = Math.hypot(b.x - Z.px, b.y - Z.py); Z.px = b.x; Z.py = b.y; if (d > 1) { N.fill(0); Z.piene = Z.somma = 0; d = 0; } // riportati al largo: non e' strada fatta
      Z.somma += d - N[Z.i]; N[Z.i] = d; Z.i = (Z.i + 1) % n; Z.piene = Math.min(n, Z.piene + 1); if (Z.piene === n) { Z.ora10 = Z.somma / this.finestra / KN; if (Z.ora10 > Z.best) Z.best = Z.ora10; }
      if (Z.t >= this.sec) Z.chiudi(Z.best); },
    rotta(Z, S, ai, b) { ai.goal = { mode: 'lasco', side: ai.goal.side, twa: 138 * D, hold: false }; },
    ora(Z) { return this.sec - Z.t; }, stato: Z => T('{0} nodi', num(Z.best)) },

  { id: 'burrasca', nome: 'Burrasca', riga: 'Porta la barca verso il porto', misura: 'metri', sec: 120,
    o: { mode: 'libera', wind: { mean: 32, gust: .30, gustFreq: .60, lull: .20, lullFreq: .30, shift: 7, waves: .60, onda: 2.5 }, seed: 4, holder: 'crew', dove: [-650, -200] },
    soglie: { timoniere: [250, 450, 650], prodiere: [250, 450, 650], due: [250, 450, 650] },
    twa: 74, lontano: 1500, // il porto: rotta rispetto al vento medio, e metri. Alla deriva ci si allontana
    prepara(Z, S, b) { const [ux, uy] = verso(180 - this.twa); Z.porto = [b.x + ux * this.lontano, b.y + uy * this.lontano]; Z.d0 = this.manca(Z, b); Z.fatti = 0; Z.meta = { x: Z.porto[0], y: Z.porto[1], testo: 'Porto', h: 6 }; S.ai.noGen = true; },
    manca: (Z, b) => Math.hypot(b.x - Z.porto[0], b.y - Z.porto[1]),
    passo(Z, dt, S, b) { Z.fatti = Z.d0 - this.manca(Z, b); if (Z.t >= this.sec) Z.chiudi(Math.max(0, Z.fatti)); },
    rotta(Z, S, ai, b) { ai.noGen = true; Z.vaiA(ai, Math.atan2(Z.porto[0] - b.x, Z.porto[1] - b.y)); },
    ora(Z) { return this.sec - Z.t; }, stato: Z => T('{0} m', Math.round(Z.fatti)) },

  { id: 'nazare', nome: 'Surf a Nazaré', riga: 'Più metri che puoi su un’onda sola', misura: 'metri', sec: 120,
    o: { mode: 'libera', wind: { mean: 15, gust: .12, gustFreq: .30, lull: .12, lullFreq: .20, shift: 3, waves: 1, onda: 13, ogni: 12 }, seed: 5, start: 'lasco', gen: true, holder: 'helm', dove: [0, -1300] },
    soglie: { timoniere: [40, 100, 180], prodiere: [40, 100, 180], due: [40, 100, 180] },
    prepara(Z, S, b) { Z.metri = Z.best = 0; Z.q = {}; Z.z = {}; Z.px = b.x; Z.py = b.y; Z.lato = 1; },
    passo(Z, dt, S, b) {
      const d = Math.hypot(b.x - Z.px, b.y - Z.py); Z.px = b.x; Z.py = b.y; if (b.mode !== 'sail') { Z.chiudi(Z.best > 0 ? Z.best : null, 'Sotto l’onda'); return; }
      if (b.suOnda) { Z.metri += d; if (Z.metri > Z.best) Z.best = Z.metri; } else Z.metri = 0; if (Z.t >= this.sec) Z.chiudi(Z.best); },
    // la strada sulla faccia dell'onda: dritti in giu' per prenderla, di traverso per restarci, dalla parte dove non si rompe
    rotta(Z, S, ai, b) {
      const W = S.waves, { q, z } = Z; W.lunga(b.x, b.y, b.t, q); const f = q.fase, giu = [-1, 1].map(s => { let R = 0; for (const d of [15, 35, 60]) { W.lunga(b.x + W.dy * s * d, b.y - W.dx * s * d, b.t, z); R = Math.max(R, z.rompe); } return R; }); if (giu[Z.lato > 0 ? 1 : 0] > giu[Z.lato > 0 ? 0 : 1] + .25) Z.lato = -Z.lato;
      ai.oce ||= {}; ai.oce.rotta = () => 0; Z.vaiA(ai, Math.atan2(W.dx, W.dy) + Z.lato * (f > -.4 && f < 2.6 ? clamp(20 + (f - .8) * 45, 12, 60) : 40) * D, 165); },
    ora(Z) { return this.sec - Z.t; }, stato: Z => T('{0} m', Math.round(Z.best)) + (Z.metri > 3 ? ' · ' + T('onda {0} m', Math.round(Z.metri)) : '') },
];
export const sfida = id => SFIDE.find(q => q.id === id) || null;
export const MODI = ['timoniere', 'prodiere', 'due'];
// quali si possono fare cosi' come si e' adesso: da soli o in due
export const possibili = inDue => SFIDE.filter(q => inDue || !q.due);

// le opzioni di una partita con dentro la sfida: le condizioni sono sue, chi gioca porta il ruolo e i suoi aiuti
export const opzioni = (id, base = {}) => { const q = sfida(id); return { ...base, danni: true, mate: 'buono', dove: undefined, ...q.o, wind: { ...q.o.wind }, sfida: id }; };

// ---------- il risultato ----------
// 0 niente, 1 bronzo, 2 argento, 3 oro
export function medaglia(id, modo, v) { const q = sfida(id), S = q.soglie[modo]; if (v === null || v === undefined) return 0; let n = 0; for (const s of S) if (q.meno ? v <= s : v >= s) n++; return n; }
export const meglio = (id, a, b) => (b === null || b === undefined ? a !== null && a !== undefined : a === null || a === undefined ? false : sfida(id).meno ? a < b : a > b);
// il numero come lo direbbe un velista
export function scrivi(id, v) {
  const m = sfida(id).misura; if (v === null || v === undefined) return '–'; if (m === 'tempo') { const d = Math.round(v * 10), s = Math.floor(d / 10); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + num(d % 10 / 10).slice(1); }
  return m === 'nodi' ? T('{0} nodi', num(v)) : m === 'metri' ? T('{0} m', v < 20 && sfida(id).meno ? num(v) : Math.round(v)) : String(Math.round(v)); }

// ---------- la sfida in corso ----------
export class Sfida {
  constructor(S, id) { this.S = S; this.id = id; this.d = sfida(id); this.t = 0; this.n = 0; this.finita = false; this.esito = null; this.boe = null; this.meta = null; this.d.prepara?.(this, S, S.b); S.b.dn.ripara(); }
  // come la si sta facendo: il record e la medaglia si tengono per ognuno dei tre modi
  get modo() { const S = this.S; return S.duo || S.comp ? 'due' : S.role; }
  get ora() { return this.d.ora(this, this.S); }
  get stato() { return this.d.stato(this, this.S); }
  // la barca in quel punto, a tanti gradi dal vento (vento da dritta), gia' in assetto e in velocita'
  metti(x, y, twa) { const S = this.S, b = S.b, ai = S.ai; b.x = x; b.y = y; b.psi = wrap(S.field.sample(x, y, 0, b.w).twd - twa * D); b.TWA = twa * D; ai.goal = { mode: 'libero', side: 1, twa: twa * D, hold: false }; S.assesta(true); b.posa(S.waves); S.duo?.siedi(); }
  // la rotta voluta (radianti bussola) come meta del computer
  vaiA(ai, h, max = 168) { const S = this.S, b = S.b, w = wrap((ai.twdS ?? b.w.twd) - h), a = clamp(Math.abs(w), 40 * D, max * D); ai.goal.mode = b.hoist > .4 && a > 100 * D ? 'lasco' : 'libero'; ai.goal.side = Math.abs(w) > 170 * D ? b.windSide : Math.sign(w) || 1; ai.goal.twa = a; ai.goal.hold = false; }
  // le boe della sfida: cedono, si spostano e tornano a posto come quelle della regata. f: che cosa fare quando la barca ne tocca una
  tocca(dt, f) {
    const S = this.S, b = S.b, O = S.race.ost, R = { up: S.race.up, rt: S.race.rt, windMark: LONTANO, leeMark: LONTANO, pin: LONTANO, com: LONTANO };
    for (const B of this.boe) { const o = B.o || (B.o = {}), q = o.bolina, vicina = Math.hypot(b.x - B.x, b.y - B.y) < 7; if (!vicina && !(q && Math.abs(q.x) + Math.abs(q.y) + Math.abs(q.vx) + Math.abs(q.vy) > .004)) { if (q) q.t += dt; continue; } R.windMark = [B.x, B.y]; const L = ostacoli(b, R, dt, o); O[B.id] = o.bolina; if (L.length && b.mode === 'sail') f(B); } }
  passo(dt) {
    if (this.finita) return; const S = this.S, b = S.b; this.t += dt; if (this.n++ % 12 === 0) this.timona(); this.d.passo(this, dt, S, b);
    if (this.finita) return; this.senza = b.dn.albero ? (this.senza || 0) + dt : 0; if (this.senza > 3) this.chiudi(this.d.meno ? null : this.valore, 'Albero rotto'); // senza albero non c'e' piu' niente da fare: vale quello che si era fatto
  }
  get valore() { return this.best ?? (this.fatti !== undefined ? Math.max(0, this.fatti) : null); }
  // quando il timone e' del computer (chi gioca fa il prodiere, o manca il timoniere) la rotta la dice la sfida, finche' il prodiere non chiede altro
  timona() { const S = this.S, ai = S.auto || (S.ai.ctl.rud ? S.ai : null); if (!ai || !this.d.rotta || S.o.mode === 'regata' || S.b.mode !== 'sail') return; if (ai === S.ai && S.tactic > 0) { S.tactic -= .1; return; } S.ask = null; if (!ai.man) this.d.rotta(this, S, ai, S.b); }
  // valore null: non riuscita. perche: una riga, quando non e' finita da se'
  chiudi(valore, perche = null) { const S = this.S; this.finita = true; this.meta = null; this.esito = { id: this.id, modo: this.modo, valore, medaglia: medaglia(this.id, this.modo, valore), perche, t: this.t, caps: S.stats.caps, top: S.stats.top }; S.over = { sfida: this.esito }; S.ev.push([valore === null ? 'blocked' : 'horn']); }
}
