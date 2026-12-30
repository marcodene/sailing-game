// La staffetta: squadre da due barche, una frazione a testa (il percorso e' in js/tracciati.js). Chi aspetta puo' tagliare la linea solo quando il compagno e' arrivato: il suo via e' quello, e chi passa prima e' partito prima.
// Da soli si fa la seconda. La prima la navigano i computer adesso, con la stessa fisica ma senza disegno e in fretta (corri), finche' al compagno manca mezzo minuto: da li' si comincia a giocare. In rete ognuno fa la sua, in tempo vero (js/rete/gara.js). Nessun codice grafico
import { Flotta, tinte } from './flotta.js';
import { DT, DEG as D } from './physics.js';
import { persona, scelti } from './personaggi.js';
import { leggi, scrivi } from './aspetto.js';
import { upTWA, dnTWA } from './ai.js';
import { aMonte } from './stratega.js';
import { KN, clamp } from './wind.js';
import { T } from './lingua.js';

export const SQUADRE = 3, FRAZIONI = 2; // da soli. In rete lo dice la stanza
const PRIMA = 30, ENTRA = 42, ESCE = 25, MASSIMO = 1500; // secondi: quanto prima del cambio si comincia a giocare; quanto prima chi aspetta scende in acqua; dopo quanto chi e' arrivato non conta piu'; oltre i quali non si aspetta nessuno
export const COLORI = [5, 1, 0], VELE = [null, { g1: 4, g2: 16 }, { g1: 6, g2: 5 }]; // le squadre si riconoscono dal gennaker: la prima e' vestita come la barca di chi gioca, poi una rossa e una gialla. COLORI: sulla mappa e nel foglio (LIVREE, js/flotta.js); VELE: js/aspetto.js. Il numero e' di chi la porta

// fra quanti secondi arriva la barca q: la strada che le resta, al passo che si tiene con quel vento. Gli ultimi metri con la velocita' che ha. Undici secondi per virate, giro di boa e gennaker
export function quanto(S, q) {
  const R = S.race, e = q.e, b = q.b, P = b.scheda; if (e.done) return 0; const kn = Math.max(3, (b.ar?.tws || b.w.tws) / KN), poco = clamp((11 - kn) / 4, 0, 1), su = upTWA(kn, P), giu = dnTWA(kn, P), L = R.B[1].q[0], [a, r] = R.ar(b.x, b.y), vSu = P.possibile(kn, su / D, false) * Math.cos(su) * KN * (.80 - .12 * poco), vGiu = -P.possibile(kn, giu / D, true) * Math.cos(giu) * KN * (1 - .08 * poco), h = clamp(a, 0, L);
  const giuT = b.mode === 'sail' ? 0 : b.righting ? 9 : 20; // coricata: prima bisogna raddrizzarla
  if (e.leg === 'arrivo') { const A = R.arrivo, [a1, r1] = R.ar(b.x + Math.sin(b.psi), b.y + Math.cos(b.psi)), x = a1 < a ? r + (r1 - r) * a / (a - a1) : 1e4, v = -Math.cos(b.w.twd - b.psi) * b.u, vg = Math.max(1.2, h > 60 || giuT ? vGiu : (vGiu + 2 * Math.max(0, v)) / 3), di = Math.max(0, Math.abs(r - A.c[1]) - A.w + 5), fuori = Math.abs(x - A.c[1]) > A.w; return giuT + Math.max(h / vg, Math.hypot(h, di) / (1.3 * vg)) + (a < 0 ? 14 : fuori ? (h < 18 ? 12 : 3) : 0) + (h > 60 ? 4 * (1 - b.hoist) : 0); } // di: quanto sta di lato; fuori: cosi' com'e' passa fuori dalla linea, deve strambare o tornare
  return giuT + (L - (e.leg === 'bolina' ? h : 0)) / vSu + L / vGiu + 11 + (e.leg === 'via' ? Math.max(0, -R.ora(e, S.clock)) : 0);
}

// il posto sulla linea di chi parte al cambio, metri dal suo centro: una squadra accanto all'altra, piu' verso il comitato che verso la boa
export const POSTO = sq => 22 - 12 * sq;
// dove comincia in rete chi fa la seconda frazione: dietro a chi parte adesso
export const aspetta = (R, sq, kn, P) => ({ p: R.pt(...R.dietro(62, POSTO(sq), kn, P)), gradi: 58, rv: POSTO(sq) });
// al cambio sono tutti svegli: chi in regata si prende sei secondi qui non fa aspettare la squadra
export const pronto = ai => clamp(ai.lateStart || 0, -.8, .3);

// Quello che una flotta deve sapere per correre a squadre: chi viene prima di chi, quando tocca a ognuno, chi e' davanti. q.sq: di che squadra e', q.turno: che frazione fa, da zero
export const aSquadre = Base => class extends Base {
  get squadre() { return this.nSq || 0; } get persone() { return [this.S.io, ...(this.tutte || this.altri)]; }
  iscrivi(q, sq, turno) { q.sq = sq; q.turno = turno; if (turno) q.e.via0 = 1e6; }
  membri(s) { return this.persone.filter(q => q.sq === s).sort((p, q) => p.turno - q.turno); }
  // chi corre prima di lui nella stessa squadra. null se e' il primo, o se il compagno non c'e' piu'
  prima(q) { return q.turno ? this.persone.find(p => p.sq === q.sq && p.turno === q.turno - 1) || null : null; }
  get compagno() { return this.prima(this.S.io); }
  // il mio compagno non ha finito la sua frazione: si corre lo stesso, ma la squadra sta dietro a quelle intere
  get incompleta() { const m = this.compagno; return this.S.io.turno > 0 && (!m || !!m.ritirata); }
  // Il via di chi aspetta e' l'arrivo del compagno. Finche' non e' arrivato e' una stima: il computer ci regola la partenza, e chi passa la linea e' in anticipo. Se il compagno si ritira tocca a lui subito
  cambi(c) {
    if (!this.nSq) return; const S = this.S; for (const q of this.persone) {
      const e = q.e, p = this.prima(q); if (!q.turno || e.vero) continue; const via = !p || p.ritirata, ok = via || p.e.done && p.e.time != null; if (!ok) { e.via0 = c + Math.max(.15, quanto(S, p)); this.scende?.(q, e.via0 - c); continue; }
      e.via0 = via ? c : p.e.time; e.vero = true; this.scende?.(q, 0); if (e.ocs && e.ocsT >= e.via0) { e.ocs = false; S.race.partito(e); if (q === S.io) S.raceEv('partito'); } // in rete la notizia dell'arrivo ci mette un attimo: chi era passato subito dopo non era in anticipo
      if (q === S.io && !this.muta && e.leg === 'via') { S.ev.push(['horn']); S.say(T('Vai!'), 8, 1.8); } }
  }
  // --- chi e' davanti: contano le squadre ---
  passata(s) { const L = this.membri(s); let k = 0; while (k < L.length - 1 && L[k].e.done) k++; const q = L[k]; return !q ? -1e6 : (q.turno + (q.e.done ? 1 : 0)) * 1e4 + (q.e.done ? -(q.e.time || 0) : this.S.race.strada(q.e)); }
  classificaSquadre() { return Array.from({ length: this.squadre }, (_, s) => s).sort((p, q) => this.passata(q) - this.passata(p)); }
  // la riga accanto al cronometro: prima del cambio dov'e' il compagno, poi a che posto e' la squadra
  riga(posto) { const S = this.S, m = this.compagno; if (S.me.leg !== 'via') return S.me.done ? '' : T('{0}º di {1}', posto, this.squadre); if (!S.io.turno) return T(S.clock < 0 ? 'attraversa la linea allo zero' : 'attraversa la linea'); if (S.me.vero || !m) return T('attraversa la linea'); return T('{0} a {1} m', m.nome, Math.round(Math.hypot(m.b.x - S.race.arrivo.x, m.b.y - S.race.arrivo.y) / 5) * 5); }
};

export class Squadre extends aSquadre(Flotta) {
  constructor(S) { super(S); this.nSq = SQUADRE; this.tutte = []; this.pronta = false; this.muta = true; this.fatto = 0; this.iscrivi(S.io, 0, FRAZIONI - 1); S.io.livrea = COLORI[0]; }
  // cinque persone: il mio compagno, poi le altre squadre
  schiera(n, a) {
    const S = this.S, o = S.o, voluti = (o.avversari || []).map(persona).filter(Boolean), L = [...voluti, ...scelti(o.seed, 10).filter(p => !voluti.includes(p))].slice(0, SQUADRE * FRAZIONI - 1);
    L.forEach((p, k) => { const sq = k < FRAZIONI - 1 ? 0 : 1 + Math.floor((k - FRAZIONI + 1) / FRAZIONI), turno = sq ? (k - FRAZIONI + 1) % FRAZIONI : k, q = this.computer(k, a, p, sq, SQUADRE); this.iscrivi(q, sq, turno); if (turno) { q.ai.lateStart = pronto(q.ai); q.e.rv = POSTO(sq); } q.livrea = COLORI[sq]; q.aspetto = scrivi({ ...leggi(sq ? '' : o.aspetto), ...VELE[sq], segno: 0, naz: p.naz, num: p.num }); if (turno < FRAZIONI - 1) q.b.dn.on = false; }); // chi corre prima non si rompe: nessuno lo vede, e la squadra resterebbe a terra
    this.tutte = [...this.altri]; this.altri = this.tutte.filter(q => !q.turno); const b = S.b, R = S.race, [x, y] = aMonte(R, { p: R.pt(...R.dietro(PRIMA, POSTO(0), S.ventoVia, b.scheda)) }, PRIMA, b.t); this.casa = { x, y, psi: b.psi, u: b.u }; S.me.rv = POSTO(0); b.x = 1e6;
  }
  di(e) { return this.persone.find(q => q.e === e); }
  // il posto in acqua piu' vicino ad [a, r] dove non c'e' gia' qualcuno
  largo(L, [a, r]) { const R = this.S.race, P = L.map(q => R.ar(q.b.x, q.b.y)); while (P.some(p => Math.hypot(p[0] - a, p[1] - r) < 15)) { a -= 3; r += 8; } return R.pt(a, r); }
  // chi aspetta sta a terra finche' non gli manca poco
  scende(q, manca) { if (q !== this.S.io && manca < ENTRA && !this.altri.includes(q)) this.entra(q); }
  entra(q) { const b = q.b, S = this.S, R = S.race; [b.x, b.y] = this.largo([...this.altri, { b: this.casa }], R.dietro(q.e.via0 - S.clock, q.e.rv, S.ventoVia, b.scheda)); b.t = S.b.t; b.posa(S.waves); q.e.pa = null; this.altri.push(q); this.altri.sort((p, q) => p.k - q.k); }

  // --- le frazioni prima della mia ---
  // gli stessi passi di Session.step e raceTick per le sole altre barche, come Resto (js/flotta.js)
  passo() {
    const S = this.S, R = S.race, m = this.compagno; S.t += DT; S.b.t += DT; this.aria(DT); for (const q of this.altri) S.girata(q.e, DT); S.clock += DT; S.rn = (S.rn || 0) + 1;
    if (S.rn % 12 === 0) {
      const c = S.clock; this.cambi(c); for (const q of this.altri) if (q.e.ocs && R.ora(q.e, c) >= 0 && !q.e.pen && q.e.leg === 'via') S.penalita(q.e, 'partenza'); for (const q of this.altri) { if (q.ritirata) continue; R.update(q.e, c); if (q.ai) R.steer(q.e, q.ai, c, this.vicini(q)); } this.altri = this.altri.filter(q => !(q.e.done && c > q.e.time + ESCE));
      const manca = quanto(S, m), g = c + (S.o.count ?? 30); this.fatto = Math.max(this.fatto, clamp(g / (g + Math.max(0, manca - PRIMA)), 0, 1)); if (manca < PRIMA && m.e.leg === 'arrivo' || c > MASSIMO) this.comincia();
    }
    this.muovi(DT); this.contatti(DT); this.eventi(); S.ev.length = S.msgs.length = 0; S.msg = null; for (const q of this.altri) if (!q.turno && q.e.pen > 0 && q.e.penId !== 'partenza') q.e.pen = 0; // un tocco che nessuno ha visto non costa un giro
  }
  // va avanti per ms millisecondi; vero quando tocca a chi gioca
  corri(ms = Infinity) {
    const t = performance.now(); while (!this.pronta && performance.now() - t < ms) for (let i = 0; i < 24 && !this.pronta; i++) this.passo();
    if (this.pronta && this.muta) { this.muta = false; this.S.say(T('{0} sta arrivando: parti quando taglia la linea', this.compagno.nome), 2, 4.2); } return this.pronta;
  }
  comincia() {
    const S = this.S, b = S.b; for (const q of this.tutte) if (q.turno === FRAZIONI - 1 && !this.altri.includes(q)) this.entra(q); Object.assign(b, this.casa); [b.x, b.y] = this.largo(this.altri, S.race.ar(b.x, b.y)); S.rn = 0; S.field.sample(b.x, b.y, b.t, b.w); b.posa(S.waves); S.me.pa = null; this.pronta = true; this.fatto = 1; this.coppie.clear(); if (S.auto) S.auto.manT = 9;
  }

  get posto() { return this.classificaSquadre().indexOf(this.S.io.sq) + 1; }
  get arrivati() { return this.altri.filter(q => q.turno === FRAZIONI - 1 && q.sq !== this.S.io.sq && q.e.done); }
  arriva(q) { if (q.turno === FRAZIONI - 1) super.arriva(q); }
  // per il foglio: una riga per squadra, coi nomi in ordine di frazione
  ordine() {
    const S = this.S, U = S.o.umani, noi = T(U?.timoniere && U.prodiere ? 'Voi' : 'Tu'); return Array.from({ length: SQUADRE }, (_, s) => { const L = this.membri(s), u = L[L.length - 1], io = s === S.io.sq, nome = L.map(q => (q === S.io ? noi : q.nome)).join(', '); return { io, nome, squadra: nome, colore: tinte(COLORI[s]).segno, t: u.e.done ? u.e.time : null, via: L.some(q => q.ritirata), s: this.passata(s) }; }).sort((p, q) => (p.t ?? 1e7) + (p.via ? 1e8 : 0) - (q.t ?? 1e7) - (q.via ? 1e8 : 0) || q.s - p.s);
  }
}
