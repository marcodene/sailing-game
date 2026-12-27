// Un lago di prova senza rete vera: piu' pagine, una stanza e un filo finto con ritardo, tremolio e pacchetti persi, tutto nello stesso processo e con un orologio finto. Cosi' una regata intera si prova in pochi secondi, sempre uguale.
import { Stanza } from '../../js/rete/stanza.js';
import { PROTOCOLLO, TIPO_MANO } from '../../js/rete/messaggi.js';
import { garaRete, giocoDi } from '../../js/rete/gara.js';
import { Finta } from './persone.mjs';
export class Lago {
  // o: { ritardo: ms andata e ritorno (numero o uno per pagina), tremolio: ms, persi: 0..1, conf, seme }
  constructor(o = {}) {
    this.o = { ritardo: 60, tremolio: 6, persi: 0, ...o }; this.T = 1e6; this.s = o.seme || 5; this.coda = []; this.pagine = []; this.n = 0; const io = this;
    this.fili = { codice: 'K7MPQ4', pubblica: false, conf: { conto: 8, ...o.conf }, ora: () => io.T, caso: () => io.caso(), manda: (n, d) => { const P = io.pagine.find(p => p.filo.io === n || p.entra === n); if (P) io.spedisci(P, 'scende', d); }, chiudi: () => { } }; this.S = new Stanza(this.fili);
  }
  // il servitore si spegne e si riaccende: sa solo quello che aveva messo da parte. Le pagine si ricollegano da sole, col loro gettone
  riavvia(ms = 1500) { this.S = new Stanza(this.fili).riprendi(JSON.parse(JSON.stringify(this.S.serbo()))); this.coda = []; for (const P of this.pagine) { P.giu = true; P.filo.su = false; P.torna = this.T + ms * (.6 + .8 * this.caso()); } }
  caso() { this.s = (this.s * 1664525 + 1013904223) >>> 0; return this.s / 4294967296; }
  // TCP: i messaggi arrivano in ordine; un pacchetto perso ritarda tutti quelli dietro
  spedisci(P, verso, d) { if (P.giu) return; const R = (Array.isArray(this.o.ritardo) ? this.o.ritardo[P.i] : this.o.ritardo) / 2, x = d instanceof Uint8Array ? d.slice() : JSON.parse(JSON.stringify(d)); let t = this.T + R + this.caso() * this.o.tremolio + (this.caso() < this.o.persi ? 2 * R + 40 : 0); t = Math.max(t, P[verso] || 0); P[verso] = t; this.coda.push({ t, k: this.n++, P, verso, d: x }); }
  // o: preferenze di chi gioca; guida(S, passo): che cosa fa il giocatore, null = la porta il computer
  pagina(nome, o = {}, guida = null) {
    const io = this, P = { i: this.pagine.length, nome, o: { role: 'timoniere', holder: 'crew', help: 'normale', mate: 'buono', ...o }, guida, sfasa: (this.caso() - .5) * 2, posta: [], fps: 1000 / 60, T: 0, conta: { n: 0, byte: 0 } };
    P.filo = { su: true, io: null, S: null, esatto: (via, t) => (io.T + P.sfasa - via) * .12, passo(via) { return Math.floor(this.esatto(via)); }, manda: d => { P.conta.n++; P.conta.byte += d instanceof Uint8Array ? d.byteLength : JSON.stringify(d).length; if (P.giu) return false; io.spedisci(P, 'sale', d); return true; } };
    this.pagine.push(P); const n = this.S.entra({ v: PROTOCOLLO, nome }, n => { P.entra = n; }); if (typeof n !== 'number') throw new Error(n.no); return P;
  }
  arriva(P, d) {
    if (d instanceof Uint8Array) { if (d[0] === TIPO_MANO) { P.G?.flotta.mano(d); return; } if (P.G) { if (P.primi) { const m = P.primi; P.primi = null; P.G.flotta.miaDa(d); P.G.flotta.riprendi(m); } P.G.flotta.stati(d); } return; } P.posta.push(d); const F = P.filo;
    if (d.t === 'dentro') { F.io = d.tu; P.gettone = d.gettone; F.S = d; if (d.stato === 'regata' && d.gente.find(g => g.n === d.tu).corre) { if (P.G?.flotta.via === d.via) { P.G.flotta.riprendi(d); P.G.flotta.stanza(d); } else if (giocoDi(d.conf)) { P.vecchia = P.G; P.G = P.finta = null; this.spedisci(P, 'sale', { t: 'lascio', via: d.via }); } else { this.comincia(P, d); P.primi = d; } } else if (P.G) { if (d.ultima?.via === P.G.flotta.via) P.fine = d.ultima; P.vecchia = P.G; P.G = null; P.finta = null; } return; }
    if (d.t === 'stanza') { const era = F.S?.stato; F.S = d; if (d.stato === 'regata' && era !== 'regata') this.comincia(P, d); else if (P.G) P.G.flotta.stanza(d); return; }
    if (d.t === 'fine') { P.fine = d; P.vecchia = P.G; P.G = null; P.finta = null; return; } if (P.G && ['urto', 'arrivo'].includes(d.t)) P.G.flotta[d.t === 'urto' ? 'verdetto' : 'arrivo'](d); if (P.G && d.t === 'ritiro') P.G.flotta.ritiro(d.n); if (d.t === 'dice') P.G?.comp?.sente(d.c); if (d.t === 'riparata') P.G?.flotta.riparata(d.n); if (d.t === 'punto' && P.G) P.G.flotta.punti[d.n] = d.v;
  }
  comincia(P, m) { P.G = garaRete(P.filo, m, P.o); P.G.detto = []; const say = P.G.say.bind(P.G); P.G.say = (t, ...a) => { P.G.detto.push([P.G.flotta?.passo, t]); say(t, ...a); }; if (P.guida === 'persona') P.finta = P.mano ? P.mano(P.G) : new Finta(P.G, 11 + P.i * 31, P.o.finta); else if (!P.guida) { P.G.flotta.assente = true; P.G.pilota(true); } }
  // apre il menu, o cambia pagina: il gioco non riceve piu' tasti
  via(P, si) { P.pausa = si; P.G.flotta.assenza(si); }
  // torna nella stanza mentre gli altri restano in acqua
  lascia(P) { this.S.testo(P.filo.io, { t: 'lascio', via: P.G?.flotta.via }); P.vecchia = P.G; P.G = null; P.finta = null; }
  // la pagina si chiude e si riapre: collegamento nuovo, stesso gettone, niente memoria
  ricarica(P, ms = 400) { P.giu = true; P.G = null; this.coda = this.coda.filter(m => m.P !== P); this.S.caduta(P.filo.io); P.torna = this.T + ms; }
  cade(P, ms) { P.giu = true; this.coda = this.coda.filter(m => m.P !== P); this.S.caduta(P.filo.io); P.torna = this.T + ms; P.filo.su = false; P.tiene = true; }
  // il filo resta aperto ma verso il servitore non passa piu' niente: quello che la pagina manda resta in coda. Poi si scioglie, e arriva tutto insieme
  ferma(P) { P.sale = 1e15; }
  sciogli(P) { for (const m of this.coda) if (m.P === P && m.verso === 'sale') m.t = Math.min(m.t, this.T); P.sale = this.T; }
  avanti(ms, f) {
    const fine = this.T + ms; while (this.T < fine) {
      this.T += 1; this.coda.sort((a, b) => a.t - b.t || a.k - b.k); while (this.coda.length && this.coda[0].t <= this.T) { const m = this.coda.shift(); if (m.verso === 'scende') this.arriva(m.P, m.d); else if (m.P.filo.io !== null) { if (m.d instanceof Uint8Array) this.S.binario(m.P.filo.io, m.d); else this.S.testo(m.P.filo.io, m.d); } }
      for (const P of this.pagine) { if (P.torna && this.T >= P.torna) { P.torna = 0; P.giu = false; P.scende = P.sale = 0; P.filo.su = true; this.S.entra({ v: PROTOCOLLO, gettone: P.gettone }, n => { P.entra = n; }); } if (P.G && !P.ferma && this.T >= P.T) { P.T = this.T + P.fps * (.9 + .2 * this.caso()); if (P.finta) P.input = P.pausa ? {} : P.finta.comanda(P.fps / 1000); else if (P.guida !== 'persona') P.guida?.(P.G, P.G.flotta.passo); P.G.flotta.corri(P.input || {}, null); P.G.ev.length = 0; for (const q of P.G.altri) q.fantasma?.sciogli(P.fps / 1000); const v = P.G.flotta.trucca(P.fps / 1000); P.dopo?.(P.G, P); v?.(); } }
      if (this.T % 1000 === 0) this.S.tic(); if (f && this.T % 100 === 0 && f(this) === false) return false;
    } return true;
  }
}
// due barche con gli stessi danni: colpi uguali, vele uguali a meno dell'arrotondamento con cui viaggiano (1/255)
export const stessi = (a, b, tol = .012) => { const f = q => JSON.stringify([danniDi(q).replace(/"vele".*?\},/, '')]), A = a.dn.str, B = b.dn.str; return f(a) === f(b) && Object.keys(A).every(k => A[k].every((t, j) => Math.abs(t - B[k][j]) < tol)); };
export const danniDi = b => JSON.stringify({ segni: b.dn.segni.map(s => [s.x, s.y, s.tipo, +s.Q.toFixed(3), s.seme]), palo: b.dn.palo, timone: b.dn.timone, albero: b.dn.albero, vele: Object.fromEntries(Object.entries(b.dn.str).map(([k, T]) => [k, T.map(t => +t.toFixed(2))])), tagli: Object.fromEntries(Object.entries(b.dn.tagli).map(([k, g]) => [k, g && [g.i, g.seme]])) });
