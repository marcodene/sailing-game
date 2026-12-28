// L'analisi dopo la regata: dove si sono persi i secondi, e perche'. Nessun codice grafico: si prova in node (test/analisi.test.mjs, e contro le regate rifatte togliendo un errore solo: test/analisi_giudice.mjs).
// Mentre si gioca il Diario segna quattro volte al secondo dov'e' la barca, che vento sente, come sono messe vele e pesi, e quanto costa ogni regolazione secondo js/regola.js, che sta gia' lavorando. Non serve il nastro del replay, che dopo una ventina di minuti si copre: cosi' valgono anche le regate lunghe.
import { clamp, lerp, smooth, wrap, KN } from './wind.js';
import { DEG as D } from './physics.js';

// ---------- il diario di bordo ----------
export const PASSO = .25, ALTRE = 2; // secondi fra due righe; le altre barche una riga su due
// la mia barca: nome della colonna e come si legge. sb: gradi sottovento; y: metri sopravvento
const GAMBE = ['via', 'bolina', 'poppa', 'arrivo', 'fine'], w = b => b.windSide, k = kn => kn / KN;
export const COLONNE = {
  t: S => S.clock, x: S => S.b.x, y: S => S.b.y, psi: S => S.b.psi, u: S => S.b.u, v: S => S.b.vl * Math.cos(S.b.sb), r: S => S.b.r, sb: S => S.b.heelLee / D, twa: S => S.b.TWA / D, kn: S => k(S.b.w.tws), twd: S => S.b.w.twd,
  kn0: S => k(S.b.ar?.tws || S.b.w.tws), twd0: S => (S.b.ar?.tws ? S.b.ar.twd : S.b.w.twd), // il vento pulito, senza le altre barche
  leg: S => GAMBE.indexOf(S.me.leg), lap: S => S.me.lap, pen: S => S.me.pen, su: S => (S.b.mode === 'sail' ? 1 : 0), acqua: S => (S.b.uomo?.helm ? 1 : 0) + (S.b.uomo?.crew || S.b.cavo ? 2 : 0),
  main: S => S.b.sMain, jib: S => S.b.sJib, gen: S => S.b.sGen, out: S => S.b.out, vang: S => S.b.vang, cun: S => S.b.cun, der: S => S.b.der, issa: S => S.b.hoist, pieno: S => S.b.fill.gen, boma: S => S.b.boom / D,
  trap: S => S.b.trap, tim: S => S.b.helmY * w(S.b), pro: S => S.b.crewPos * w(S.b), aft: S => S.b.aft, plana: S => S.b.plane, randa: S => (S.b.holder === 'helm' ? 1 : 0),
  pm: S => S.meglio.o.perde.main, pj: S => S.meglio.o.perde.jib, pv: S => S.meglio.o.perde.vang, po: S => S.meglio.o.perde.out, pc: S => S.meglio.o.perde.cun, pd: S => S.meglio.o.perde.der, resa: S => S.meglio.o.resa, troppo: S => (S.meglio.o.troppo ? 1 : 0), mm: S => S.meglio.o.main,
};
const NOMI = Object.keys(COLONNE), LEGGE = Object.values(COLONNE), NA = 4; // delle altre: x, y, gamba e giro, tenuta (a vela, mure)
export class Diario {
  constructor() { this.S = null; }
  // comincia una regata: da qui in poi ogni suo passo passa di qui. La partita non se ne accorge
  nuovo(S) {
    this.stacca(); this.S = null; if (!S || S.demo || S.o.mode !== 'regata' || S.sfida) return; this.S = S; this.n = 0; this.na = 0; this.u = -1e9; this.C = Object.fromEntries(NOMI.map(q => [q, new Float32Array(2048)])); this.A = S.altri.map(() => new Float32Array(1024 * NA)); this.chi = S.altri.map(q => q.id); this.fatti = []; this.scarto = S.clock - S.b.t; this.finita = false;
    const passo = S.step, suo = Object.hasOwn(S, 'step'); S.step = (dt, i) => { const q = passo.call(S, dt, i); this.passo(S); return q; }; this.via = () => { if (suo) S.step = passo; else delete S.step; };
  }
  stacca() { this.via?.(); this.via = null; }
  passo(S) {
    const t = S.clock; if (t < this.u + PASSO - 1e-6 || this.finita) return; if (t < -3) { this.u = t; return; } this.u = t; const n = this.n, C = this.C; if (n >= C.t.length) for (const q of NOMI) C[q] = cresce(C[q]); for (let i = 0; i < NOMI.length; i++) C[NOMI[i]][n] = LEGGE[i](S); this.n++;
    if (S.b.mode !== 'sail' && this.giu !== S.b.capsizes) { this.giu = S.b.capsizes; this.fatti.push([t, 'scuffia', S.b.cause?.id || 'altro', S.b.cause?.txt || '']); } if (S.me.pen && !this.pen) this.fatti.push([t, 'penalita', S.me.penId || '']); this.pen = S.me.pen;
    if (n % ALTRE === 0) { const L = S.altri; for (const q of L) { let j = this.chi.indexOf(q.id); if (j < 0) { j = this.chi.push(q.id) - 1; this.A.push(new Float32Array(Math.max(1024, this.na + 1) * NA)); } let a = this.A[j]; if ((this.na + 1) * NA > a.length) a = this.A[j] = cresce(a); const o = this.na * NA; a[o] = q.b.x; a[o + 1] = q.b.y; a[o + 2] = GAMBE.indexOf(q.e.leg) + 8 * q.e.lap; a[o + 3] = (q.b.mode === 'sail' ? 1 : 2) * (q.b.windSide || 1); } this.na++; }
    if (S.me.done) this.finita = true;
  }
}
const cresce = a => { const b = new Float32Array(a.length * 2); b.set(a); return b; };
// quello che serve per i conti, staccato dalla partita: cosi' si puo' anche mettere da parte
export const raccogli = (G, S = G.S) => ({ C: G.C, n: G.n, A: G.A, na: G.na, chi: G.chi, fatti: G.fatti, race: S.race, field: S.field, scheda: S.b.scheda, seme: S.o.seed, vento: S.field.cfg, gara: { len: S.race.len, laps: S.race.laps, w: S.race.w }, tempo: S.me.done ? S.me.time : null, altri: S.altri.map(q => ({ id: q.id, nome: q.nome, livrea: q.livrea, t: q.e.done ? q.e.time : null, via: !!q.ritirata })), due: !!S.duo || !!S.insieme, ruolo: S.role });
