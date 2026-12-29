// Le altre barche in acqua: da nessuna a undici, ognuna portata da un computer oppure da qualcuno in rete.
// Qui stanno la lista, i contatti fra due barche qualsiasi e chi ha torto. Nessun codice grafico.
import { Boat, DT, DEG as D } from './physics.js';
import { Computer, schiera, posti } from './ai.js';
import { PERSONE, persona, scelti, indossa, parola } from './personaggi.js';
import { coppia, urto, ostacoli, precedenza, incrocio } from './urti.js';
import { Scie } from './aria.js';
import { clamp } from './wind.js';
import { T } from './lingua.js';
import { NOMI } from './nomi.js';

// colori delle altre barche: numero sulla vela, gennaker, mute; segno e' il colore sulla mappa e nella classifica
export const LIVREE = [
  { num: '3106', gen: ['#ffd02e', '#f3a712'], helm: '#c9ced2', crew: '#4a5fc4', helmA: '#6d757c', crewA: '#2c3f9a', segno: '#ffd21f' },
  { num: '1884', gen: ['#e8472b', '#b52a1a'], helm: '#f0f2f2', crew: '#b7372b', helmA: '#8d9699', crewA: '#7c1f17', segno: '#ff6a4d' },
  { num: '2571', gen: ['#2fb673', '#157a4b'], helm: '#3b4246', crew: '#2f9e68', helmA: '#1d2326', crewA: '#1b6b45', segno: '#4fd694' },
  { num: '3320', gen: ['#9a5be0', '#6a34ab'], helm: '#d9d2ea', crew: '#7d4cc2', helmA: '#968cb0', crewA: '#532d8a', segno: '#c08cff' },
  { num: '1207', gen: ['#ff8fb8', '#d9558a'], helm: '#26323a', crew: '#e06a9a', helmA: '#141c21', crewA: '#a43c68', segno: '#ff9dc2' },
  { num: '2045', gen: ['#3fa9f5', '#1b6fb3'], helm: '#e8ecef', crew: '#2f7fc0', helmA: '#8b959c', crewA: '#1c4f7d', segno: '#7cc8ff' },
];
// da 0 a 5 le livree della rete, poi una per persona: ognuno ha la sua barca, sempre quella
export const tinte = n => (n > 5 ? PERSONE[(n - 6) % PERSONE.length] : LIVREE[(n || 0) % LIVREE.length]);
// secondi dopo i quali un computer rimasto senza timone si ritira: alla deriva non torna piu' in regata
const SENZA = 25, NUDA = 9; // senza albero non c'e' da aspettare
// Un'altra barca: b la fisica, e il concorrente (gambe, penalita'), ai il computer che la porta o null se arriva dalla rete
export class Altra {
  // k: il suo posto in questa partita, da zero; livrea: di che colore e' la barca (tinte); aspetto: come l'ha voluta chi la porta, se l'ha detto (js/aspetto.js): si vede e basta
  constructor(o) { this.id = o.id; this.nome = o.nome || ''; this.b = o.b; this.e = o.e; this.ai = o.ai || null; this.k = o.k ?? 0; this.livrea = o.livrea ?? this.k; this.aspetto = o.aspetto || ''; this.chi = o.chi || null; }
  muovi(dt, S) {
    const b = this.b, c = b.cmd; if (!this.ai) return; if ((b.noRud || b.dn.albero) && !this.ritirata && (this.senza = (this.senza || 0) + dt) > (b.dn.albero ? NUDA : SENZA)) S.flotta.ritira(this);
    if (this.ritirata) { c.rud = c.main = c.jib = c.gen = c.aft = c.helmY = c.crewY = c.boomPull = 0; c.gen_up = c.trap = false; } else this.ai.step(dt);
    b.step(dt, S.field, S.waves); if (b.mode === 'capsized' && !b.righting && b.capT > 2.5) b.startRighting(); this.ai.calls.length = 0;
  }
}

export class Flotta {
  constructor(S) { this.S = S; this.altri = []; this.coppie = new Map(); this.ost = S.race.ost = {}; this.scie = S.b.scie = new Scie(); }
  // Gli avversari di una regata fuori dalla rete: n persone, scelte o chiamate per nome. Ognuna prende sotto la linea il posto che preferisce fra quelli che ci sono; il piu' prudente quello in seconda fila, se c'e'
  schiera(n, a) {
    const o = this.S.o, L = o.avversari ? o.avversari.map(persona).filter(Boolean) : scelti(o.seed, n), P = posti(L.length + 1, this.S.b.scheda), J = L.map((_, k) => k + 1), dove = new Map(), dietro = J.find(j => P[j][0] < -12); if (dietro) { const p = [...L].sort((p, q) => p.c.via - q.c.via)[0]; dove.set(p, dietro); J.splice(J.indexOf(dietro), 1); }
    J.sort((i, j) => P[i][1] - P[j][1]); L.filter(p => !dove.has(p)).sort((p, q) => p.c.posto - q.c.posto).forEach((p, i) => dove.set(p, J[i])); L.forEach((p, k) => this.computer(k, a, p, dove.get(p), L.length + 1));
  }
  // k: posto fra i modelli; p: chi e'; i: posto sotto la linea; n: quante barche in tutto
  computer(k, a, p = null, i = 1 + k % 5, n = 1) {
    const S = this.S, o = S.o, kn = o.wind?.mean ?? 12, [su, di] = schiera(i, kn, n, S.b.scheda), [x, y] = S.race.pt(su + (p?.c.avanti || 0), di), r = new Boat({ scheda: S.b.scheda, x, y, psi: (180 - 58) * D, u: .8 }); r.TWA = 58 * D; r.cmd.main = r.sMain = 0; r.cmd.jib = r.sJib = .1; r.holder = 'crew'; r.scie = this.scie; r.cmd.out = r.out = a.out; r.cmd.vang = r.vang = a.vang; r.cmd.cun = r.cun = a.cun; r.inAttesa(S.b.w.tws); r.dn.on = o.danni !== false; r.dn.forza = .94 + .12 * (((o.seed * 104729 + k * 31) % 89) / 89);
    const ai = new Computer(r, S.field, { skill: parola(o.rival), seed: o.seed * 29 + 11 + k * 1009, solo: true }); ai.lateStart = { principiante: -3, buono: -1, esperto: .5 }[o.rival] + [0, .9, -.6, 1.6, 2.4][k % 5]; if (p) indossa(ai, p, o.rival, kn);
    const q = new Altra({ id: k + 1, nome: p?.nome || NOMI[(o.seed + k * 5) % NOMI.length], b: r, e: S.race.entrant(r), ai, k, livrea: p ? 6 + PERSONE.indexOf(p) : k, chi: p }); q.e.rv = clamp(posti(n, S.b.scheda)[i][1], 6.5 - S.race.w, S.race.w - 6.5); this.altri.push(q); return q;
  }
  get tutti() { return [this.S.io, ...this.altri]; }
  // le altre barche che si muovono su questo computer: fuori rete tutte
  get mie() { return this.altri; }
  // le barche di cui x deve tenere conto
  vicini(x) { return this.tutti.filter(q => q !== x).map(q => q.b); }
  di(e) { return this.tutti.find(q => q.e === e); }
  // l'aria che ogni barca sporca alle altre: si guarda prima che si muovano, cosi' vale per tutte lo stesso istante
  aria(dt) { const A = this.scie; A.vuota(); if (!this.altri.length) return; A.metti(this.S.b, dt); for (const q of this.altri) if (this.sporca(q)) A.metti(q.b, dt); }
  sporca() { return true; }
  muovi(dt) { for (const q of this.altri) q.muovi(dt, this.S); }
  // che cosa e' successo alle altre: si sente, e se il rivale e' uno solo si dice
  eventi() {
    const S = this.S; for (const q of this.altri) { for (const e of q.b.ev) { const [k, v] = e, solo = this.altri.length === 1; if (solo && k === 'strappata' && v === 'main') S.say(T('Rivale con la randa strappata'), 3, 2.8); else if (solo && k === 'scafo' && v === 'falla') S.say(T('Rivale con una falla'), 3, 2.8); else if (solo && k === 'albero') S.say(T('Il rivale ha rotto l’albero'), 3, 2.8); else if (k === 'acqua' && v === 3 && q.ai) this.ritira(q); if (/^(strappo|strappata|palo|scafo|albero)$/.test(k)) S.ev.push(['lontano', k, v]); } q.b.ev.length = 0; }
  }
  // Un passo di contatti: ogni barca con boe e comitato, ogni barca con ogni altra. In regata chi non doveva essere li' paga con un 360
  contatti(dt) {
    const S = this.S, L = this.tutti; if (S.o.mode === 'regata') for (const q of L) if (q.b.mode === 'sail') for (const id of L.length > 2 ? ostacoli(q.b, S.race, dt, this.ost, q.ost ||= {}, 2 / L.length) : ostacoli(q.b, S.race, dt, this.ost)) S.toccaBoa(q.e, id, q === S.io);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) this.fra(L[i], L[j], dt);
  }
  coppia(A, B) { const k = A.id + '-' + B.id; let C = this.coppie.get(k); if (!C) this.coppie.set(k, C = { cp: coppia(), prS: [], prT: 0, inc: 0, ult: -9 }); return C; }
  // ogni quarto di secondo si annota chi aveva la precedenza: in un urto conta com'era prima
  guarda(A, B, Q, dt) {
    const S = this.S, a = A.b, r = B.b; if ((Q.prT -= dt) <= 0) { Q.prT = .25; const d2 = (a.x - r.x) ** 2 + (a.y - r.y) ** 2; if (d2 < 60 * 60) { Q.prS.push(precedenza(a, r, { penA: A.e.pen > 0, penB: B.e.pen > 0 })); if (Q.prS.length > 8) Q.prS.shift(); if (A === S.io) this.avviso(B, Q); } else Q.prS.length = 0; }
  }
  fra(A, B, dt) {
    const S = this.S, a = A.b, r = B.b, Q = this.coppia(A, B), C = Q.cp; this.guarda(A, B, Q, dt); urto(a, r, dt, C); if (C.t === 0) { if (S.t - Q.ult > 5) { Q.ult = S.t; if (A === S.io) S.noCrash = S.t; this.colpa(Q.prS[Math.max(0, Q.prS.length - 7)] || precedenza(a, r), A, B); } C.E = 0; } C.t += dt;
  }
  // chi paga. p.chi > 0: doveva stare alla larga A
  colpa(p, A, B) {
    const S = this.S, mia = p.chi > 0, io = A === S.io; if (io) S.stats.urti = (S.stats.urti || 0) + 1; if (S.o.mode !== 'regata' || A.e.leg === 'fine' || (!io && B.e.leg === 'fine')) { if (io) S.say(T('Contatto!'), 5, 2); return; }
    S.penalita((mia ? A : B).e, 'urto'); if (io) S.say(this.perche(p) + '. ' + T(mia ? 'Fai un 360' : 'Il 360 lo fa lui'), 5, 3.6);
  }
  perche(p) { return T({ mure: ['Contatto: eri mure a sinistra', 'Contatto: era mure a sinistra'], sopravvento: ['Contatto: eri sopravvento', 'Contatto: era sopravvento'], dietro: ['Contatto: arrivavi da dietro', 'Contatto: arrivava da dietro'], virata: ['Contatto: stavi virando', 'Contatto: stava virando'], penalita: ['Contatto: stavi facendo la penalità', 'Contatto: stava facendo la penalità'] }[p.id][p.chi > 0 ? 0 : 1]); }
  // quando due rotte si incrociano, chi deve dare acqua
  avviso(B, Q) {
    const S = this.S, a = S.b, r = B.b; if (!S.help.hints || S.o.mode !== 'regata' || a.mode !== 'sail' || r.mode !== 'sail' || a.noRud) return; const I = incrocio(a, r), p = Q.prS[Q.prS.length - 1]; Q.inc = I.t > 2.5 && I.t < 9 && I.d < 5 && I.dist > 8 ? Q.inc + 1 : 0;
    if (Q.inc > 2 && S.msgIdle('prec', 14)) S.say(T(p.chi > 0 ? { mure: 'Dai acqua: è mure a dritta', sopravvento: 'Dai acqua: sei sopravvento', dietro: 'Dai acqua: arrivi da dietro', virata: 'Dai acqua: stai virando', penalita: 'Dai acqua: hai la penalità' }[p.id] : 'Precedenza nostra: tieni la rotta'), 4, 2.6);
  }
  // metri di regata gia' fatti lungo il percorso: serve a dire chi e' davanti
  strada(e) { const R = this.S.race, [a] = R.ar(e.b.x, e.b.y), L = R.len, low = R.low, q = { via: 0, bolina: 1, poppa: 2, arrivo: 3, fine: 4 }[e.leg]; return (e.lap - 1) * 2 * (L + low) + (q === 1 ? a : q === 2 ? L + (L - a) : q === 3 ? 2 * L + low + (a + low) : q === 4 ? 1e5 - e.time : a); }
  classifica() { return this.tutti.map(q => [q.ritirata ? -1e6 : this.strada(q.e), q]).sort((p, q) => q[0] - p[0]).map(p => p[1]); }
  get posto() { return this.classifica().indexOf(this.S.io) + 1; }
  // per il foglio di fine regata: gli arrivati col loro tempo, poi chi e' ancora in acqua, in fondo i ritirati
  ordine() { return inOrdine(this.tutti.map(q => riga(this, q))); }
  // smette di regatare, lasca tutto e resta li'
  ritira(q) { if (q.ritirata || q.e.done) return; q.ritirata = true; if (this.altri.length === 1 || this.rete) this.S.say(this.altri.length === 1 ? T('Il rivale si ritira') : T('{0} si ritira', q.nome), 3, 3); }
  arriva(q) { const S = this.S; if (!S.me.done && this.arrivati.length < 2) S.say(this.altri.length > 1 ? T('{0}: arrivo', q.nome) : T('Il rivale è arrivato'), 2, 2.5); } // con tante barche si dice solo del primo
  get arrivati() { return this.altri.filter(q => q.e.done); }
}
const riga = (F, q) => ({ io: q === F.S.io, nome: q.nome, colore: tinte(q.livrea).segno, t: q.e.done ? q.e.time : null, via: !!q.ritirata, s: F.strada(q.e) }), inOrdine = L => L.sort((p, q) => (p.t ?? 1e7) + (p.via ? 1e8 : 0) - (q.t ?? 1e7) - (q.via ? 1e8 : 0) || q.s - p.s);

// Una copia di oggetti che si tengono fra loro, con le loro classi; gia: quello che non si copia, si tiene in comune; e cosi' cio' che e' congelato, come le schede delle barche
export function copia(o, gia = new Map()) {
  if (o === null || typeof o !== 'object' || Object.isFrozen(o)) return o; const c0 = gia.get(o); if (c0) return c0; if (ArrayBuffer.isView(o)) { const c = o.slice(); gia.set(o, c); return c; }
  if (o instanceof Map) { const c = new Map(); gia.set(o, c); for (const [k, v] of o) c.set(copia(k, gia), copia(v, gia)); return c; } if (o instanceof Set) { const c = new Set(); gia.set(o, c); for (const v of o) c.add(copia(v, gia)); return c; }
  const c = Array.isArray(o) ? [] : Object.create(Object.getPrototypeOf(o)); gia.set(o, c); for (const k of Object.keys(o)) c[k] = copia(o[k], gia); return c;
}
// Il resto della regata quando chi gioca ha finito: le altre barche, copiate, corrono fino all'arrivo in fretta e senza disegno. Quella che si vede dietro al foglio va avanti al suo passo.
// Chi si ferma a raccogliere un velista e arriva tardi e' solo una barca lenta: si aspetta anche lui
export class Resto {
  constructor(S) {
    const gia = new Map([S.field, S.waves, S.o, S.help].filter(Boolean).map(q => [q, q])), C = this.C = Object.create(Object.getPrototypeOf(S)); gia.set(S, C); for (const k of ['t', 'clock', 'rn', 'o', 'help', 'field', 'waves', 'race', 'b', 'me', 'io', 'flotta']) C[k] = copia(S[k], gia); C.stats = {}; C.ev = []; C.msgs = []; C.say = C.dice = () => { };
    this.io = riga(S.flotta, S.io); C.b.x = 1e6; C.me.pen = 0; const T = C.flotta.altri.filter(q => q.e.done).map(q => q.e.time); this.limite = Math.min(C.clock, ...T) + 600 * (1 + .4 * (C.race.laps - 1)); this.finita = false; this.prova(); // la mia barca e' fuori dal lago: chi e' arrivato non sta in mezzo
  }
  get arrivati() { return this.C.flotta.arrivati.length; }
  prova() { if (this.C.clock > this.limite || this.C.flotta.altri.every(q => q.e.done || q.ritirata)) this.finita = true; }
  // gli stessi passi di Session.step e raceTick, per le sole altre barche
  passo() {
    const C = this.C, F = C.flotta, R = C.race; C.t += DT; F.aria(DT); for (const q of F.altri) C.girata(q.e, DT); C.clock += DT; C.rn = (C.rn || 0) + 1;
    if (C.rn % 12 === 0) { const c = C.clock; for (const q of F.altri) if (q.e.ocs && c >= 0 && !q.e.pen && q.e.leg === 'via') C.penalita(q.e, 'partenza'); for (const q of F.altri) { if (q.ritirata) continue; R.update(q.e, c); if (q.ai) R.steer(q.e, q.ai, c, F.vicini(q)); } this.prova(); } F.muovi(DT); F.contatti(DT); F.eventi(); C.ev.length = C.msgs.length = 0;
  }
  corri(ms) { const t = performance.now(); do for (let i = 0; i < 12 && !this.finita; i++) this.passo(); while (!this.finita && performance.now() - t < ms); }
  ordine() { return inOrdine([this.io, ...this.C.flotta.altri.map(q => riga(this.C.flotta, q))]); }
}
