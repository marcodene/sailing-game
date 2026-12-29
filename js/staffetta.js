// La staffetta: tre squadre di tre barche, una frazione a testa (il percorso e' in js/percorsi.js). Chi aspetta puo' tagliare la linea solo quando il compagno e' arrivato: il suo via e' quello, e chi passa prima e' partito prima.
// Chi gioca fa l'ultima frazione. Le prime le navigano i computer adesso, con la stessa fisica ma senza disegno e in fretta (corri), finche' al suo compagno manca mezzo minuto: da li' si comincia a giocare. Nessun codice grafico
import { Flotta, tinte } from './flotta.js';
import { DT, DEG as D } from './physics.js';
import { persona, scelti } from './personaggi.js';
import { leggi, scrivi } from './aspetto.js';
import { upTWA, dnTWA } from './ai.js';
import { KN, clamp } from './wind.js';
import { T } from './lingua.js';

export const SQUADRE = 3, FRAZIONI = 3;
const PRIMA = 30, ENTRA = 42, ESCE = 25, MASSIMO = 1500; // secondi: quanto prima del cambio si comincia a giocare; quanto prima chi aspetta scende in acqua; dopo quanto chi e' arrivato non conta piu'; oltre i quali non si aspetta nessuno
const COLORI = [5, 1, 0], VELE = [null, { g1: 4, g2: 16 }, { g1: 6, g2: 5 }]; // le squadre si riconoscono dal gennaker: la mia e' vestita come la mia barca, poi una rossa e una gialla. COLORI: sulla mappa e nel foglio (LIVREE, js/flotta.js); VELE: js/aspetto.js. Il numero e' di chi la porta

export class Squadre extends Flotta {
  constructor(S) { super(S); this.tutte = []; this.pronta = false; this.fatto = 0; Object.assign(S.io, { sq: 0, turno: FRAZIONI - 1, livrea: COLORI[0] }); }
  get squadre() { return SQUADRE; }
  // otto persone: i miei due compagni, poi le altre squadre
  schiera(n, a) {
    const S = this.S, o = S.o, voluti = (o.avversari || []).map(persona).filter(Boolean), L = [...voluti, ...scelti(o.seed, 10).filter(p => !voluti.includes(p))].slice(0, SQUADRE * FRAZIONI - 1);
    L.forEach((p, k) => { const sq = k < FRAZIONI - 1 ? 0 : 1 + Math.floor((k - FRAZIONI + 1) / FRAZIONI), turno = sq ? (k - FRAZIONI + 1) % FRAZIONI : k, q = this.computer(k, a, p, sq, SQUADRE); q.sq = sq; q.turno = turno; q.livrea = COLORI[sq]; q.aspetto = scrivi({ ...leggi(sq ? '' : o.aspetto), ...VELE[sq], segno: 0, naz: p.naz, num: p.num }); if (turno < FRAZIONI - 1) q.b.dn.on = false; }); // chi corre prima non si rompe: nessuno lo vede, e la squadra resterebbe a terra
    this.tutte = [...this.altri]; this.altri = this.tutte.filter(q => !q.turno); const b = S.b; this.casa = { x: b.x, y: b.y, psi: b.psi, u: b.u }; b.x = 1e6;
  }
  di(e) { return e === this.S.me ? this.S.io : this.tutte.find(q => q.e === e); }
  membri(s) { const L = this.tutte.filter(q => q.sq === s); if (s === this.S.io.sq) L.push(this.S.io); return L.sort((p, q) => p.turno - q.turno); }
  // chi corre prima di lui nella stessa squadra
  prima(q) { return q.turno ? this.membri(q.sq)[q.turno - 1] : null; }
  get compagno() { return this.prima(this.S.io); }

  // --- i cambi ---
  // fra quanti secondi arriva: la strada che gli resta, al passo che si tiene con quel vento. Gli ultimi metri con la velocita' che ha
  quanto(q) {
    const S = this.S, R = S.race, e = q.e, b = q.b, P = b.scheda; if (e.done) return 0; const kn = Math.max(3, (b.ar?.tws || b.w.tws) / KN), su = upTWA(kn, P), giu = dnTWA(kn, P), L = R.B[1].q[0], [a] = R.ar(b.x, b.y), vSu = P.possibile(kn, su / D, false) * Math.cos(su) * KN * .86, vGiu = -P.possibile(kn, giu / D, true) * Math.cos(giu) * KN * .84, h = clamp(a, 0, L); if (e.leg === 'arrivo') { const [a0, r0] = R.ar(b.x, b.y), [a1, r1] = R.ar(b.x + Math.sin(b.psi), b.y + Math.cos(b.psi)), x = a1 < a0 ? r0 + (r1 - r0) * a0 / (a0 - a1) : 1e4, v = -Math.cos(b.w.twd - b.psi) * b.u, storto = h < 25 && Math.abs(x - R.arrivo.c[1]) > R.arrivo.w ? 12 : 0; return h / Math.max(1.2, h > 60 ? vGiu : (vGiu + 2 * Math.max(0, v)) / 3) + storto; } // storto: va fuori dalla linea, dovra' tornare
   
    return (L - (e.leg === 'bolina' ? h : 0)) / vSu + L / vGiu + (e.leg === 'via' ? Math.max(0, -this.S.race.ora(e, S.clock)) : 0);
  }
  // Il via di chi aspetta e' l'arrivo del compagno. Finche' non e' arrivato e' una stima: il computer ci regola la partenza, e chi passa la linea e' in anticipo
  cambi(c) {
    const S = this.S; for (const q of [...this.tutte, S.io]) { const p = this.prima(q), e = q.e; if (!p || e.vero) continue; if (p.ritirata) { q.ritirata = q !== S.io; continue; } if (p.e.done) { e.via0 = p.e.time; e.vero = true; if (q === S.io && this.pronta) { S.ev.push(['horn']); S.say(T('Vai!'), 8, 1.8); } } else e.via0 = c + Math.max(.15, this.quanto(p)); if (q !== S.io && !this.altri.includes(q) && e.via0 - c < ENTRA) this.entra(q); }
  }
  entra(q) { const b = q.b, S = this.S; b.t = S.b.t; b.posa(S.waves); q.e.pa = null; this.altri.push(q); this.altri.sort((p, q) => p.k - q.k); }

  // --- le frazioni prima della mia ---
  // gli stessi passi di Session.step e raceTick per le sole altre barche, come Resto (js/flotta.js)
  passo() {
    const S = this.S, R = S.race, m = this.compagno, h = this.passo_ || DT; S.t += h; S.b.t += h; this.aria(h); for (const q of this.altri) S.girata(q.e, h); S.clock += h; S.rn = (S.rn || 0) + 1;
    if (S.rn % Math.round(.1 / h) === 0) {
      const c = S.clock; this.cambi(c); for (const q of this.altri) if (q.e.ocs && R.ora(q.e, c) >= 0 && !q.e.pen && q.e.leg === 'via') S.penalita(q.e, 'partenza'); for (const q of this.altri) { if (q.ritirata) continue; R.update(q.e, c); if (q.ai) R.steer(q.e, q.ai, c, this.vicini(q)); } this.altri = this.altri.filter(q => !(q.e.done && c > q.e.time + ESCE));
      const manca = this.quanto(m); this.fatto = clamp(c / Math.max(60, c + manca + (m.e.leg === 'via' ? 120 : 0)), 0, 1); if (manca < PRIMA && m.e.leg === 'arrivo' || c > MASSIMO) this.comincia();
    }
    this.muovi(h); this.contatti(h); this.eventi(); S.ev.length = S.msgs.length = 0; S.msg = null;
  }
  // va avanti per ms millisecondi; vero quando tocca a chi gioca
  corri(ms = Infinity) {
    const t = performance.now(); while (!this.pronta && performance.now() - t < ms) for (let i = 0; i < 24 && !this.pronta; i++) this.passo();
    if (this.pronta && !this.detto) { this.detto = true; this.S.say(T('{0} sta arrivando: parti quando taglia la linea', this.compagno.nome), 2, 4.2); } return this.pronta;
  }
  comincia() {
    const S = this.S, b = S.b; for (const q of this.tutte) if (q.turno === FRAZIONI - 1 && !this.altri.includes(q)) this.entra(q); Object.assign(b, this.casa); S.field.sample(b.x, b.y, b.t, b.w); b.posa(S.waves); S.me.pa = null; this.pronta = true; this.fatto = 1; this.coppie.clear(); if (S.auto) S.auto.manT = 9;
  }

  // --- chi e' davanti: contano le squadre ---
  strada(e) { return this.S.race.strada(e); }
  passata(s) { const L = this.membri(s); let k = 0; while (k < L.length - 1 && L[k].e.done) k++; return (k + (L[k].e.done ? 1 : 0)) * 1e4 + (L[k].e.done ? -L[k].e.time : this.strada(L[k].e)); }
  get posto() { const io = this.S.io.sq, mia = this.passata(io); return 1 + [0, 1, 2].filter(s => s !== io && this.passata(s) > mia).length; }
  get arrivati() { return this.altri.filter(q => q.turno === FRAZIONI - 1 && q.sq !== this.S.io.sq && q.e.done); }
  arriva(q) { if (q.turno === FRAZIONI - 1) super.arriva(q); }
  // la riga accanto al cronometro: prima del cambio dov'e' il compagno, poi a che posto e' la squadra
  riga(posto) { const S = this.S, m = this.compagno; if (S.me.leg !== 'via') return S.me.done ? '' : T('{0}º di {1}', posto, SQUADRE); if (S.me.vero) return T('attraversa la linea'); return T('{0} a {1} m', m.nome, Math.round(Math.hypot(m.b.x - S.race.arrivo.x, m.b.y - S.race.arrivo.y) / 5) * 5); }
  // per il foglio: una riga per squadra, coi nomi in ordine di frazione
  ordine() {
    const S = this.S; return Array.from({ length: SQUADRE }, (_, s) => { const L = this.membri(s), u = L[L.length - 1], io = s === S.io.sq, nome = L.map(q => (q === S.io ? T('Tu') : q.nome)).join(', '); return { io, nome, squadra: nome, colore: tinte(COLORI[s]).segno, t: u.e.done ? u.e.time : null, via: L.some(q => q.ritirata), s: this.passata(s) }; }).sort((p, q) => (p.t ?? 1e7) + (p.via ? 1e8 : 0) - (q.t ?? 1e7) - (q.via ? 1e8 : 0) || q.s - p.s);
  }
}
