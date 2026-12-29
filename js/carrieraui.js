// La carriera a schermo. Nel menu: i cinque campionati in fila e che prova viene adesso. Dopo ogni prova: l'ordine d'arrivo, la classifica del campionato, e alla fine che cosa si e' aperto. Il DOM nasce qui; in main.js ci sono solo i ganci. Le regole stanno in js/carriera.js, i punti in js/punti.js, il foglio della classifica in js/tabellone.js
import { $ } from './ui.js';
import { T } from './lingua.js';
import { tinte } from './flotta.js';
import { PERSONE } from './personaggi.js';
import { tabellone } from './tabellone.js';
import { SCARTI } from './punti.js';
import { diRegata } from './livelliui.js';
import { tastiera } from './barcaui.js';
import { CAMPIONATI, apri, aperti, prossima, parti, segna, finito, migliore, superato, soglia, quante, tabella, bilancio, ricomincia } from './carriera.js';
const E = (tag, cl, testo, ...figli) => { const e = document.createElement(tag); if (cl) e.className = cl; if (testo != null) e.textContent = testo; e.append(...figli); return e; }, B = (t, f, cl) => { const b = E('button', cl, T(t)); b.type = 'button'; b.onclick = f; return b; };
const PERCORSI = { bastone: 'Bastone', trapezio: 'Trapezio', slalom: 'Slalom' }, LUOGHI = { garda: 'Garda', sanfrancisco: 'San Francisco', nazare: 'Nazaré' }, MAREE = { calante: 'marea calante', crescente: 'marea crescente', stanca: 'marea stanca' }; // i nomi che si leggono: quelli di dove si corre davvero (js/carriera.js, CI_SONO)
const CHIUSO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="5" y="10.5" width="14" height="10" rx="2.2" fill="currentColor"/></svg>';

export class CarrieraUI {
  // a: { cfg, store, liv, refresh, begin, toMenu, rivedi, puoRivedere, inDue, due, tocco, barca(): la classe scelta, folla(), analisi(), luogo(id): come si chiama un posto }
  constructor(a) { this.a = a; this.giu = new Set(); this.vede = false; if (!document.getElementById('carcss')) { const l = E('link'); l.id = 'carcss'; l.rel = 'stylesheet'; l.href = new URL('../carriera.css', import.meta.url); document.head.append(l); } addEventListener('keydown', e => this.tasto(e)); addEventListener('keyup', e => this.giu.delete(e.code)); }
  get attiva() { return this.a.cfg.mode === 'carriera'; }
  get barca() { return this.a.barca(); }
  // la carriera di questa barca e di questo modo di giocare. Il seme si tira una volta sola, quando nasce
  get s() { const c = this.a.cfg, k = this.barca + this.a.inDue(); if (this.di !== k || c.carriera !== this.T) { this.di = k; this.c_ = apri(c, this.barca, this.a.inDue(), 1 + Math.floor(Math.random() * 4e9)); this.T = c.carriera; } return this.c_; }
  get k() { return this.s.sel; }
  prova(k = this.k) { return prossima(this.s, k, this.barca, this.a.tocco); }
  get vento() { return this.prova().gara.wind; }
  get luogo() { return this.prova().gara.luogo; }

  // ---------- menu ----------
  elenco(M) {
    const s = this.s, su = aperti(s, this.barca), k = this.k, Z = CAMPIONATI[k], c = s.c[k], n = quante(k), corse = finito(s, k) ? n : c.p.length, barche = this.prova().avversari.length + 1, via = E('ol', 'cammino'); via.setAttribute('role', 'radiogroup'); via.setAttribute('aria-label', T('Campionati'));
    CAMPIONATI.forEach((q, i) => { const m = migliore(s, i, this.barca), j = s.c[i].p.length, a = i < su, meta = !finito(s, i) && j > 0, b = E('button'), o = E('i', a ? (m && m < 4 ? 'g' + m : '') : 'no', m || ''); b.type = 'button'; b.dataset.v = i; b.disabled = !a; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(i === k)); if (!a) o.innerHTML = CHIUSO; else if (meta) o.style.setProperty('--fatto', j / quante(i)); if (meta) o.classList.add('meta'); b.append(o, E('span', null, T(q.breve))); b.onclick = () => { s.sel = i; this.vede = false; this.a.store(); this.a.refresh(); }; via.append(E('li', i < su - 1 ? 'fatto' : '', null, b)); });
    const p = soglia(k, barche), riga = [T('{0} prove', n) + (SCARTI(n) ? ', ' + T('uno scarto') : ''), ...(p && !superato(s, k, this.barca) ? [p > 1 ? T('passano i primi {0}', p) : T('passa il primo')] : [])].join(' · '), L = [via, E('p', 'camp', null, E('b', null, T(Z.nome)), ' ', riga), E('p', 'cprova', this.riga())];
    if (corse) { const b = B('Classifica', () => { this.vede = !this.vede; this.sicuro = false; this.a.refresh(); }, 'glink'); b.setAttribute('aria-expanded', String(this.vede)); L.push(b); if (this.vede) { L.push(this.foglio(k)); if (!finito(s, k)) { const r = B(this.sicuro ? 'Ricominciare davvero?' : 'Ricomincia il campionato', () => { clearTimeout(this.tS); if (this.sicuro) { this.sicuro = this.vede = false; ricomincia(s, k, this.barca); this.a.store(); } else { this.sicuro = true; this.tS = setTimeout(() => { this.sicuro = false; if (this.attiva && r.isConnected) r.textContent = T('Ricomincia il campionato'); }, 4000); } this.a.refresh(); }, 'glink'); L.push(r); } } }
    const fuoco = tastiera(M)?.dataset.v; M.replaceChildren(E('div', 'ccasa', null, ...L)); if (fuoco != null) M.querySelector(`[data-v="${fuoco}"]`)?.focus();
  }
  foglio(k) { return tabellone(tabella(this.s, k, this.barca, T(this.a.inDue() ? 'Voi' : 'Tu')), { io: 0, colore: l => tinte(l).segno, nota: r => this.nota(r) }); }
  // accanto al rivale, nella classifica: chi e' stato davanti all'altro piu' volte, contando tutta la carriera
  nota(r) { const s = this.s; if (!r.id || r.id === 0) return null; const id = PERSONE[r.l - 6]?.id; if (!id || id !== s.riv) return null; const [a, b] = bilancio(s, id); return T('{0} a {1}', a, b); }
  // la prossima: che prova e', dove, e che vento fa, dalla media alla raffica. Sta col campionato, non nella barra di «Salpa»
  riga() { const { gara: g } = this.prova(), w = g.wind; return [this.quale(this.prova()), T(LUOGHI[g.luogo] || LUOGHI.garda), T(PERCORSI[g.percorso] || PERCORSI.bastone), T('{0} nodi', w.mean + '–' + Math.round(w.mean * (1 + w.gust))), ...(g.marea ? [T(MAREE[g.marea])] : [])].join(' · '); }
  // «Prova 2 di 8», o «Finale 1 di 2» dove l'ultimo giorno c'e' la finale
  quale({ j, n, gara: g }) { return g.finale ? T('Finale {0} di {1}', g.finale, n - j - 1 + g.finale) : T('Prova {0} di {1}', j + 1, n); }

  // ---------- in acqua ----------
  // vento, percorso, posto e avversari li dice il calendario; aiuti, ruolo e compagno restano quelli scelti da chi gioca
  opzioni(base) { const { k, gara: g, avversari } = this.prova(); return { ...base, mode: 'regata', wind: { ...g.wind }, seed: g.seed, len: g.len, laps: g.laps, percorso: g.percorso, luogo: g.luogo, ...(g.marea ? { marea: g.marea } : null), pubblico: g.pubblico, rival: CAMPIONATI[k].forza, avversari: [...avversari] }; }
  parte(S) { const P = parti(this.s, this.k, this.barca, this.a.tocco); this.a.store(); this.S = S; S.carriera = { ...P, s: this.s, barca: this.barca, nomi: T(S.duo ? 'Voi' : 'Tu') }; S.say(this.quale(P), 2, 3); }
  // una prova di campionato non si ricomincia: chi la lascia si e' ritirato
  pausa(aperta) { const c = aperta && !!this.a.S()?.carriera; if (c === !!this.pausata) return; this.pausata = c; $('pagain').hidden = $('plez').hidden = c; const m = $('pmenu'); if (c) { this.detto = m.textContent; m.textContent = T('Ritirati'); } else m.textContent = this.detto; }
  ritirati() { const S = this.a.S(); S.flotta.ritira(S.io); S.over = { ritiro: true, time: null, caps: S.stats.caps }; $('pause').hidden = true; this.pausa(false); }

  // ---------- il foglio ----------
  fine(S, o) {
    const P = S.carriera, el = $('end'); el.classList.add('carriera'); if ($('emed')) $('emed').hidden = true; $('estat').hidden = true; this.P = P; this.o = o; this.E = null; this.t0 = performance.now(); if (!this.bach) $('ebtn').before(this.bach = E('div', 'cbacheca')); this.bach.replaceChildren(); el.hidden = false; this.a.folla().classifica(S, $('eclas'), P.nomi, (L, aperta) => this.arrivi(L, aperta)); this.tasti(); this.a.analisi(); this.a.liv.premia('regata', diRegata(S, o)); if (!this.aperta) this.chiudi(); $('ebtn').firstElementChild.focus({ preventScroll: true }); el.scrollTop = 0;
  }
  // L'ordine d'arrivo, ogni volta che cambia. Chi e' ancora in acqua tiene per adesso il posto che ha; quando sono arrivati tutti e' quello vero. Si mette da parte subito: se la pagina si chiude la prova e' corsa
  arrivi(L, aperta) {
    const { P, o } = this, n = q => 1 + P.avversari.indexOf(PERSONE.find(p => p.nome === q.nome)?.id), arrivi = [], sigle = {}; for (const q of L) { if (q.io) { if (o.time) arrivi.push(0); else sigle[0] = o.late ? 'DNF' : 'RET'; } else if (q.t !== null || aperta && !q.via) arrivi.push(n(q)); else sigle[n(q)] = q.via ? 'RET' : 'DNF'; }
    this.mio = o.time ? 1 + arrivi.indexOf(0) : 0; this.aperta = aperta; this.E = segna(P.s, P.k, P.j, { arrivi, sigle }, P.barca); this.a.store(); this.scrivi(); if (!aperta && this.a.liv.riga?.isConnected) this.chiudi();
  }
  // Il campionato e' finito e sono arrivati tutti: adesso si sa chi l'ha vinto, e il livello conta anche quello. Una volta sola; chi se ne va prima che siano arrivati prende la classifica com'e'
  chiudi() { const { P, E: R } = this; if (!R?.fine || P.premiato) return; P.premiato = true; if (R.primo) this.a.campione?.(); this.a.liv.ancora('campionato', { k: P.k, prove: P.n, titolo: R.primo }); }
  scrivi() {
    const { P, o, E: R } = this, Z = CAMPIONATI[P.k], i = this.mio;
    $('etit').textContent = R.fine ? R.posto === 1 ? T(Z.titolo) : T('{0}º posto', R.posto) : o.ritiro ? T('Ritirato') : o.late ? T('Tempo scaduto') : o.albero ? T('Albero rotto') : i > 2 ? T('Arrivato {0}º', i) : T(i === 1 ? 'Primo al traguardo' : 'Arrivato secondo');
    const L = [R.fine ? T(Z.nome) : T(Z.nome) + ' · ' + this.quale(P)]; if (R.sale) L.push(T('Si apre: {0}', T(CAMPIONATI[P.k + 1].nome))); if (R.rivale) L.push(T('Rivale della stagione: {0}', PERSONE.find(p => p.id === R.rivale).nome)); $('etxt').textContent = L.join('. ');
    this.bach.replaceChildren(this.foglio(P.k)); const b = $('ebtn').firstElementChild; if (b) b.textContent = this.nome();
  }
  nome() { const R = this.E; return T(R?.fine ? 'Avanti' : 'Prossima prova'); }
  tasti() {
    const via = f => () => { if (performance.now() - this.t0 > 350) f(); }, S = this.a.S(); this.avanti = via(() => { this.chiudi(); if (this.E?.fine) { if (this.E.sale) this.s.sel = this.P.k + 1; this.a.store(); this.a.toMenu(); return; } if (S.duo) this.a.due.vai = true; this.a.begin(true); }); const p = B('Prossima prova', this.avanti, 'pri'); p.textContent = this.nome(); // un tasto ancora premuto dalla regata non deve far partire la prossima
    $('ebtn').replaceChildren(p, ...(this.a.puoRivedere ? [B('Rivedi', () => this.a.rivedi())] : []), B('Menu', () => { this.chiudi(); this.a.toMenu(); }));
  }
  // il foglio di fine regata e' uno per tutto il gioco: quello che ci ha messo la carriera se ne va con lei
  pulisci() { $('end').classList.remove('carriera'); $('estat').hidden = false; this.bach?.remove(); this.bach = null; }
  // in due si va avanti con le due maiuscole, come sempre
  tasto(e) { if (!/^Shift/.test(e.code) || $('end').hidden || !$('end').classList.contains('carriera') || !this.a.S()?.duo) return; this.giu.add(e.code); if (this.giu.size > 1) { this.giu.clear(); this.avanti?.(); } }
}
