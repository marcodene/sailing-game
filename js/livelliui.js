// Il livello a schermo: una riga sottile sul foglio di fine partita, e basta. A che livello si e', quanto manca al prossimo, e se si e' aperto qualcosa che cosa, con la strada per andare a vederlo. Quanto vale ogni cosa sta in js/livelli.js
import { $ } from './ui.js';
import { T } from './lingua.js';
import { VALE, aggiungi, apriLivello, dove } from './livelli.js';
const E = (tag, cl, testo, ...figli) => { const e = document.createElement(tag); if (cl) e.className = cl; if (testo != null) e.textContent = testo; e.append(...figli); return e; };
const DOVE = { colore: 'Colore', gen: 'Gennaker', vele: 'Randa e fiocco', scafo: 'Scafo' };
// come si chiama una cosa che si e' aperta: «Gennaker: Onda», «Colore: Viola», «Muta»
const nome = q => (DOVE[q.che] ? T(DOVE[q.che]) + ': ' : '') + T(q.q.nome);

export class LivelliUI {
  // a: { cfg, store, barca(parte): apre «La mia barca» su quella parte }
  constructor(a) { this.a = a; }
  // una partita finita. che: quale regola (VALE), o: i suoi numeri; foglio: dove si scrive
  premia(che, o, foglio) { const r = aggiungi(this.a.cfg, VALE[che](o)); this.a.store(); this.scrivi(r, foglio); return r; }
  // altri punti sullo stesso foglio (il campionato che finisce dopo l'ultima prova): la riga si allunga, non se ne aggiunge una seconda
  ancora(che, o) { const p = this.r, r = aggiungi(this.a.cfg, VALE[che](o)); this.a.store(); if (!p || !this.riga?.isConnected) return; this.scrivi({ punti: p.punti + r.punti, prima: p.prima, dopo: r.dopo, nuovi: [...p.nuovi, ...r.nuovi] }, this.foglio); }
  scrivi(r, foglio = $('end').firstElementChild) {
    this.via(); this.r = r; this.foglio = foglio; const u = E('u'), b = E('i', null, null, u), l = this.riga = E('div', 'lriga', null, E('b', null, T('Livello {0}', r.dopo.n)), b); l.setAttribute('role', 'status'); b.setAttribute('role', 'progressbar'); b.setAttribute('aria-valuenow', Math.round(r.dopo.k * 100)); b.setAttribute('aria-label', T('Livello {0}', r.dopo.n)); u.style.width = 100 * (r.dopo.n > r.prima.n ? 0 : r.prima.k) + '%'; requestAnimationFrame(() => requestAnimationFrame(() => { u.style.width = 100 * r.dopo.k + '%'; }));
    if (r.nuovi.length) { const q = r.nuovi.at(-1), v = E('button', 'glink', T('Si apre: {0}', r.nuovi.map(nome).join(', '))); v.type = 'button'; if (q.che === 'colore') { const c = E('s'); c.style.background = q.q.hex; v.prepend(c); } v.onclick = () => this.a.barca({ colore: 'gen', capo: 't', bandiera: 'vele' }[q.che] || q.che); l.append(v); } foglio.append(l);
  }
  via() { this.riga?.remove(); this.riga = this.r = null; }
  get ora() { return dove(apriLivello(this.a.cfg).p); }
}
// i numeri di una regata, da come l'ha chiusa la partita (S.over): quante barche si sono lasciate dietro si sa quando si arriva
export const diRegata = (S, o) => { const altri = S.flotta.squadre ? S.flotta.squadre - 1 : S.altri.length, posto = o.posto || (o.win ? 1 : 2); return { arrivato: !!o.time && !o.late, dietro: Math.max(0, altri + 1 - posto), primo: posto === 1 }; };
