// Le altre barche in acqua: da nessuna a undici, ognuna portata da un computer oppure da qualcuno in rete.
// Qui stanno la lista, i contatti fra due barche qualsiasi e chi ha torto. Nessun codice grafico.
import { Boat, DEG as D } from './physics.js';
import { Computer } from './ai.js';
import { coppia, urto, ostacoli, precedenza, incrocio } from './urti.js';
import { Scie } from './aria.js';
import { T } from './lingua.js';
import { NOMI } from './nomi.js';

// da dove partono i computer, uno dopo l'altro: metri sotto la linea (negativi) e metri a destra guardando il vento. Chi gioca parte da [-42, 14]
export const GRIGLIA = [[-52, 50], [-57, 62], [-50, 87], [-54, 38], [-67, 66]]; // chi parte e va dritto arriva sulla linea allo sparo, dentro i due segni

// colori delle altre barche: numero sulla vela, gennaker, mute; segno e' il colore sulla mappa e nella classifica
export const LIVREE = [
  { num: '3106', gen: ['#ffd02e', '#f3a712'], helm: '#c9ced2', crew: '#4a5fc4', helmA: '#6d757c', crewA: '#2c3f9a', segno: '#ffd21f' },
  { num: '1884', gen: ['#e8472b', '#b52a1a'], helm: '#f0f2f2', crew: '#b7372b', helmA: '#8d9699', crewA: '#7c1f17', segno: '#ff6a4d' },
  { num: '2571', gen: ['#2fb673', '#157a4b'], helm: '#3b4246', crew: '#2f9e68', helmA: '#1d2326', crewA: '#1b6b45', segno: '#4fd694' },
  { num: '3320', gen: ['#9a5be0', '#6a34ab'], helm: '#d9d2ea', crew: '#7d4cc2', helmA: '#968cb0', crewA: '#532d8a', segno: '#c08cff' },
  { num: '1207', gen: ['#ff8fb8', '#d9558a'], helm: '#26323a', crew: '#e06a9a', helmA: '#141c21', crewA: '#a43c68', segno: '#ff9dc2' },
  { num: '2045', gen: ['#3fa9f5', '#1b6fb3'], helm: '#e8ecef', crew: '#2f7fc0', helmA: '#8b959c', crewA: '#1c4f7d', segno: '#7cc8ff' },
];
// secondi dopo i quali un computer rimasto senza timone si ritira: alla deriva non torna piu' in regata
const SENZA = 25, NUDA = 9; // senza albero non c'e' da aspettare
// Un'altra barca: b la fisica, e il concorrente (gambe, penalita'), ai il computer che la porta o null se arriva dalla rete
export class Altra {
  // k: posto fra i modelli in tre dimensioni, non cambia mai
  constructor(o) { this.id = o.id; this.nome = o.nome || ''; this.b = o.b; this.e = o.e; this.ai = o.ai || null; this.k = o.k ?? 0; this.livrea = o.livrea ?? this.k; }
  muovi(dt, S) {
    const b = this.b, c = b.cmd; if (!this.ai) return; if ((b.noRud || b.dn.albero) && !this.ritirata && (this.senza = (this.senza || 0) + dt) > (b.dn.albero ? NUDA : SENZA)) S.flotta.ritira(this);
    if (this.ritirata) { c.rud = c.main = c.jib = c.gen = c.aft = c.helmY = c.crewY = c.boomPull = 0; c.gen_up = c.trap = false; } else this.ai.step(dt);
    b.step(dt, S.field, S.waves); if (b.mode === 'capsized' && !b.righting && b.capT > 2.5) b.startRighting(); this.ai.calls.length = 0;
  }
}

export class Flotta {
  constructor(S) { this.S = S; this.altri = []; this.coppie = new Map(); this.ost = S.race.ost = {}; this.scie = S.b.scie = new Scie(); }
  // k: 0..4. Il primo e' il rivale di sempre, gli altri hanno solo posto, seme e nome diversi
  computer(k, a) {
    const S = this.S, o = S.o, [x, y] = S.race.pt(...GRIGLIA[k % GRIGLIA.length]), r = new Boat({ x, y, psi: (180 - 58) * D, u: .8 }); r.TWA = 58 * D; r.cmd.main = r.sMain = 0; r.cmd.jib = r.sJib = .1; r.holder = 'crew'; r.scie = this.scie; r.cmd.out = r.out = a.out; r.cmd.vang = r.vang = a.vang; r.cmd.cun = r.cun = a.cun; r.inAttesa(S.b.w.tws); r.dn.on = o.danni !== false; r.dn.forza = .94 + .12 * (((o.seed * 104729 + k * 31) % 89) / 89);
    const ai = new Computer(r, S.field, { skill: o.rival, seed: o.seed * 29 + 11 + k * 1009, solo: true }); ai.lateStart = { principiante: -3, buono: -1, esperto: .5 }[o.rival] + [0, .9, -.6, 1.6, 2.4][k % 5];
    const q = new Altra({ id: k + 1, nome: NOMI[(o.seed + k * 5) % NOMI.length], b: r, e: S.race.entrant(r), ai, k }); this.altri.push(q); return q;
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
  // smette di regatare, lasca tutto e resta li'
  ritira(q) { if (q.ritirata || q.e.done) return; q.ritirata = true; this.S.say(this.altri.length === 1 ? T('Il rivale si ritira') : T('{0} si ritira', q.nome), 3, 3); }
  arriva(q) { const S = this.S; if (!S.me.done) S.say(this.altri.length > 1 ? T('{0}: arrivo', q.nome) : T('Il rivale è arrivato'), 2, 2.5); }
  get arrivati() { return this.altri.filter(q => q.e.done); }
}
