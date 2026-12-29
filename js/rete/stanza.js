// La stanza (lobby) e il porto (elenco e codici). Solo regole: niente rete, niente orologio, niente disco. Li passa chi la usa: server/node.mjs o server/worker.js.
import { PROTOCOLLO, COMPUTER, TIPO_MANO, quante, numero, pezzo, testata, unisci, manoBuona, esitoPulito } from './messaggi.js';
import { Arbitro } from './arbitro.js';
import { NOMI } from '../nomi.js';
import { BARCHE } from '../barche/tutte.js';
import { luogo, marea, bordo } from '../luoghi.js';
import { Torneo, PROVE, ISCRITTI, PAUSA } from './torneo.js';
import { aspettoPulito, equipaggio as vestiti } from '../aspetto.js';
import { strada, percorsoBuono } from '../tracciati.js';
export { strada };
export const ALFABETO = '23456789BCDFGHJKMNPQRSTVWXYZ'; // 28 segni: senza 0 1 I L O U che si confondono e senza vocali, cosi' non escono parole
export const nuovoCodice = caso => Array.from({ length: 6 }, () => ALFABETO[Math.floor(caso() * ALFABETO.length)]).join('');
export const codicePulito = t => { const c = String(t || '').toUpperCase().replace(/[\s\-.#]/g, ''); return c.length === 6 && [...c].every(k => ALFABETO.includes(k)) ? c : null; };
const ruoloPulito = r => (r === 'prodiere' || r === 'due' ? r : 'timoniere'); // 'due': due persone sulla stessa tastiera
export const nomePulito = t => [...String(t || '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('');
export const MAX = 6, GIRI = 6, CONF = { vento: { mean: 11, gust: .25, gustFreq: .45, lull: .25, lullFreq: .35, shift: 5, waves: .45 }, tipo: 'regata', barca: '29er', sfida: 'slalom', prove: 1, percorso: 'bastone', len: 260, laps: 1, conto: 30, barche: 6, computer: 0, livello: 'buono', danni: true };
const TIPI = ['regata', 'libera', 'sfida']; // che cosa si fa nella stanza. Quali sfide ci sono e come si misurano lo sanno le pagine (js/sfide.js): qui passa solo il nome
const num = (v, a, b, d) => (Number.isFinite(+v) && v !== null ? Math.min(b, Math.max(a, +v)) : d);
export const confPulita = (c = {}) => { c = c || {}; const w = c.vento || {}, V = CONF.vento, barche = Math.round(num(c.barche, 2, MAX, CONF.barche)); return { vento: { mean: num(w.mean, 2, 50, V.mean), onda: w.onda == null ? null : num(w.onda, 0, 30, .4), ogni: w.ogni == null ? null : num(w.ogni, 1, 20, 3), gust: num(w.gust, 0, .6, V.gust), gustFreq: num(w.gustFreq, 0, 1, V.gustFreq), lull: num(w.lull, 0, .7, V.lull), lullFreq: num(w.lullFreq, 0, 1, V.lullFreq), shift: num(w.shift, 0, 15, V.shift), waves: num(w.waves, 0, 1, V.waves) }, tipo: TIPI.includes(c.tipo) ? c.tipo : TIPI[0], barca: BARCHE.includes(c.barca) ? c.barca : CONF.barca, sfida: /^[a-z]{2,16}$/.test(c.sfida) ? c.sfida : CONF.sfida, prove: Math.round(num(c.prove, 1, PROVE, 1)), percorso: percorsoBuono(c.percorso, c.luogo), len: num(c.len, 120, 400, CONF.len), laps: Math.round(num(c.laps, 1, GIRI, 1)), conto: num(c.conto, 3, 60, CONF.conto), barche, computer: Math.round(num(c.computer, 0, Math.min(3, barche - 1), 0)), livello: ['principiante', 'buono', 'esperto'].includes(c.livello) ? c.livello : CONF.livello, danni: c.danni !== false, luogo: luogo(c.luogo).id, marea: marea(c.marea) }; }; // luogo e marea (js/luoghi.js): una stanza di prima, che non li dice, resta sul Garda
const ATTESA = 20000, GARA = 60000, CAPO = 4000, VUOTA = 300000, FERMA = 45 * 60000, LIMITE = 240000; // ms: quanto si tiene il posto a chi e' caduto (in attesa, in acqua), quando passa il comando, quando si chiude una stanza vuota o ferma, quanto si aspetta chi e' in ritardo dopo il primo arrivo
const CONTO = 3000, DURA = 240000; // una sfida: tre, due, uno; e quanto puo' durare al massimo, contando chi ha il filo che va e viene
const PASSA = 2000, MUTO = 2500, AVANTI = 360, ALTRO = { timoniere: 'prodiere', prodiere: 'timoniere' }, VOCI = ['chiede', 'trapezio', 'entra', 'issa', 'ammaina', 'orza', 'poggia', 'vira', 'stramba']; // in due su una barca: dopo quanto la porta l'altro se chi la porta cade, o se il suo filo resta aperto ma muto; di quanti passi uno stato puo' essere avanti (di piu': e' di una prova di prima, rimasto in coda in un filo fermo, e coprirebbe quelli nuovi per minuti); che cosa ci si puo' dire a bordo

export class Stanza {
  // o: { codice, pubblica, ora: () => ms, caso: () => 0..1, manda: (n, dato), chiudi: (n, motivo), avvisa: riassunto => {}, salva: () => {} }
  constructor(o) { Object.assign(this, { avvisa() { }, salva() { }, chiudi() { } }, o); this.g = new Map(); this.capo = null; this.guida = null; this.stato = 'attesa'; this.conf = confPulita(o.conf); this.via = 0; this.seme = 0; this.regate = 0; this.torneo = this.ultima = null; this.banditi = new Set(); this.svuota(); this.mossa = this.ora(); this.secchi = new Map(); this.uso = { msg: 0, byte: 0, fuori: 0 }; }
  svuota() { this.barche = []; this.ultimo = new Map(); this.arrivi = []; this.ritiri = []; this.danni = {}; this.multe = {}; this.fasi = {}; this.esiti = {}; this.arb = null; this.limite = 0; }
  // vela libera: niente partenza, boe e arrivi. Si entra e si esce quando si vuole, finisce quando non c'e' piu' nessuno o la chiude chi comanda. Per il resto e' una regata come le altre (stato 'regata' = in acqua)
  get libera() { return this.conf.tipo === 'libera'; }
  // una sfida: tutti la stessa, nello stesso momento, ognuno nella sua corsia. Finisce quando l'hanno finita tutti; conta il risultato, non chi arriva prima. Niente boe della regata e niente computer
  get sfida() { return this.conf.tipo === 'sfida'; }
  get soli() { return this.libera || this.sfida; }
  // di che classe sono tutte le barche: la sceglie chi comanda. Le sfide si fanno col 29er
  get barca() { return this.sfida ? CONF.barca : this.conf.barca; }
  // dove si naviga: lo sceglie chi comanda. Le sfide si fanno sul Garda
  get luogo() { return luogo(this.sfida ? null : this.conf.luogo); }
  arbitro() { return new Arbitro({ vento: this.conf.vento, seme: this.seme, barca: this.barca, luogo: this.luogo.id, marea: this.conf.marea }); }
  // --- tornei (torneo.js): piu' prove di fila con le stesse barche. In mezzo si possono cambiare vento e percorso, non chi corre ---
  // il torneo a meta', se c'e': dopo l'ultima prova la classifica si vede ancora, ma la stanza torna come prima
  get aperto() { return this.torneo && !this.torneo.finito ? this.torneo : null; }
  // l'equipaggio di chi ha gia' corso in questo torneo
  iscritto(p) { return this.aperto?.membro(x => x.n === p.n)?.[0]; }
  annuncia() { this.tutti({ t: 'torneo', torneo: this.torneo ? this.torneo.tabella() : null }); }
  // chi non ha un posto nella prova: mai visto, mai partito, partito prima e mai rientrato, ritirato, non arrivato. In una sfida: ritirato chi se ne va, non arrivato chi non ce la fa o e' ancora in acqua quando si chiude
  sigla(b) { const f = this.fasi[b.n]; if (this.sfida && f) return this.ritiri.includes(b.n) && !this.esiti[b.n] ? 'RET' : 'DNF'; return !f ? 'DNC' : f === 1 ? 'DNS' : f === 2 ? 'OCS' : this.ritiri.includes(b.n) ? 'RET' : 'DNF'; }
  // --- la staffetta: squadre da due barche, una frazione a testa. I posti vuoti li prende il computer: quattro barche, sei se le persone sono piu' di quattro ---
  get squadre() { return !this.soli && this.conf.percorso === 'staffetta'; }
  // Chi sta con chi si tira a sorte, prima una persona per squadra; chi ha per compagno un computer fa l'ultima frazione. Chi parte per primo ha i primi posti sulla linea
  dividi() {
    const mischia = L => { for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(this.caso() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; }, B = this.barche, n = B.length >> 1, S = Array.from({ length: n }, () => []); [...mischia(B.filter(b => !b.ai)), ...B.filter(b => b.ai)].forEach((b, i) => S[i % n].push(b));
    S.forEach((L, s) => { mischia(L).sort((a, b) => (b.ai ? 1 : 0) - (a.ai ? 1 : 0)); L.forEach((b, t) => { b.sq = s; b.turno = t; }); }); const P = mischia(S.map((_, s) => s)); for (const b of B) b.posto = P[b.sq] + n * b.turno;
  }
  // com'e' finita per squadre: { sq, tempo, resta }, prima chi e' arrivato, poi chi e' piu' avanti. tempo: quello dell'ultima frazione, null se non e' arrivata
  classificaSquadre() {
    const T = n => this.arrivi.find(a => a.n === n)?.tempo ?? null, n = 1 + Math.max(...this.barche.map(b => b.sq)); return Array.from({ length: n }, (_, sq) => { const [a, b] = this.barche.filter(q => q.sq === sq).sort((p, q) => p.turno - q.turno), t = T(b.n), z = T(a.n) === null ? a : b, u = this.ultimo.get(z.n); return { sq, tempo: t, fuori: [a, b].some(q => q.via || this.ritiri.includes(q.n)), resta: (z === b ? 1e4 : 0) + (u ? strada(testata(unisci([u]), 0), this.conf) : -1e3) }; }).sort((p, q) => (p.tempo ?? 1e6) + (p.fuori ? 1e7 : 0) - (q.tempo ?? 1e6) - (q.fuori ? 1e7 : 0) || q.resta - p.resta);
  }
  get posti() { return this.conf.barche - (this.soli || this.squadre && !this.aperto ? 0 : this.conf.computer); }
  get vivi() { return [...this.g.values()].filter(p => p.su); }
  // --- entrare, rientrare, uscire ---
  // apri(n): il posto e' suo, da adesso gli si puo' scrivere. Torna il numero del posto, oppure { no: motivo }
  entra(m, apri) {
    if ((m.v | 0) !== PROTOCOLLO) return { no: 'versione' }; const t = typeof m.gettone === 'string' ? m.gettone : ''; if ((t && this.banditi.has(t)) || this.banditi.has(m.ricordo)) return { no: 'cacciato' };
    const v = this.vecchia(m, t); if (v?.no) return v; if (v) { if (typeof m.aspetto === 'string') v.aspetto = aspettoPulito(m.aspetto); return this.rientra(v, apri); } const T = this.aperto; if (T && T.eq.length + new Set([...this.g.values()].filter(p => !T.di(p.barca)).map(p => p.barca)).size >= ISCRITTI) return { no: 'piena' };
    let n = 0; const presi = new Set([...this.barche.map(b => b.n), ...[...this.g.values()].map(p => p.barca), ...(this.torneo?.numeri || [])]); while (this.g.has(n) || presi.has(n)) n++; if (this.scafi >= this.posti) return { no: 'piena' };
    const usati = new Set([...[...this.g.values()].map(p => p.nome), ...(this.torneo?.nomi || [])]), liberi = NOMI.filter(n => !usati.has(n)); let nome = nomePulito(m.nome); if (!nome || (this.pubblica && !liberi.includes(nome))) { const L = liberi.length ? liberi : NOMI; nome = L[Math.floor(this.caso() * L.length)]; } if (usati.has(nome)) { let k = 2; while (usati.has(nome + ' ' + k)) k++; nome += ' ' + k; }
    const p = this.persona({ n, nome, gettone: Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(this.caso() * 16)]).join(''), barca: n, ruolo: ruoloPulito(m.ruolo), aspetto: aspettoPulito(m.aspetto) }); this.g.set(n, p); if (this.capo === null) this.capo = n; apri(n); this.benvenuto(p); this.cambio(); return n;
  }
  persona(p) { return { pronto: false, su: true, giu: 0, dal: this.ora(), visto: this.ora(), corre: false, assente: false, muto: false, ...p }; }
  // Chi c'era gia'. Il gettone dice chi e' (ricordo: quello di una scheda chiusa sullo stesso computer, vale solo se lei non c'e' piu'); in un torneo ritrova barca e punti anche chi aveva perso il posto, e basta lo stesso nome se viene da un altro computer (nelle stanze pubbliche no: li' i nomi si pescano da un elenco)
  vecchia(m, t) {
    const r = typeof m.ricordo === 'string' ? m.ricordo : ''; for (const p of this.g.values()) if ((t && p.gettone === t) || (r && p.gettone === r && !p.su)) return p; const T = this.aperto, nome = this.pubblica ? '' : nomePulito(m.nome), [e, x] = T?.membro(x => (t && x.gettone === t) || (r && x.gettone === r && !this.g.get(x.n)?.su)) || T?.membro(x => nome && x.nome === nome && !this.banditi.has(x.gettone) && !this.g.get(x.n)?.su) || []; if (!e) return null; let p = this.g.get(x.n);
    if (!p) { const q = [...this.g.values()].find(q => q.barca === e.n); if (!q && !this.occupate.has(e.n) && this.scafi >= this.posti) return { no: 'piena' }; if (q?.ruolo === 'due') q.ruolo = ALTRO[x.ruolo] || 'timoniere'; p = this.persona({ n: x.n, nome: x.nome, gettone: x.gettone, barca: e.n, ruolo: q ? ALTRO[q.ruolo] : x.ruolo, su: false }); this.g.set(p.n, p); } e.fino = 0; return p;
  }
  // chi ha aperto il torneo quando torna riprende il comando
  rientra(p, apri) { if (p.su) this.chiudi(p.n, 'doppio'); p.su = true; p.giu = 0; p.assente = p.muto = false; p.visto = this.ora(); apri(p.n); if (this.capo === null || this.aperto?.capo === p.n) this.capo = p.n; this.benvenuto(p); this.passa(); this.cambio(); return p.n; }
  // chi rientra a regata iniziata riceve i danni di tutti e l'ultima posizione di tutti, la sua compresa: da li' riparte. A regata finita riceve com'e' andata, se c'era: puo' aver perso il filo proprio mentre si chiudeva
  benvenuto(p) { const r = this.stato === 'regata'; this.manda(p.n, { t: 'dentro', tu: p.n, gettone: p.gettone, ...this.foto(), ...(this.torneo ? { torneo: this.torneo.tabella() } : null), ...(r ? { danni: this.danni, multe: this.multe, arrivi: this.arrivi, ritiri: this.ritiri, ...(this.sfida ? { esiti: this.esiti } : null) } : this.ultima && p.dal <= this.ultima.via ? { ultima: this.ultima } : null) }); if (r && this.ultimo.size) this.manda(p.n, unisci([...this.ultimo.values()])); }
  foto() { return { codice: this.codice, pubblica: this.pubblica, capo: this.capo, guida: this.guida, stato: this.stato, conf: this.conf, via: this.via, seme: this.seme, regate: this.regate, ora: this.ora(), gente: [...this.g.values()].map(({ n, nome, pronto, su, corre, barca, ruolo, assente, muto }) => ({ n, nome, pronto, su: su && !muto, corre, barca, ruolo, ...(assente ? { assente } : null) })), barche: this.barche }; }
  cambio() { this.mossa = this.ora(); this.tutti({ t: 'stanza', ...this.foto() }); this.salva(); this.dillo(); }
  dillo() { const r = this.riassunto(), k = JSON.stringify(r); if (k !== this.detto) { this.detto = k; this.avvisa(r); } }
  riassunto() { const vuota = this.vivi.length === 0; return this.pubblica ? { codice: this.codice, pubblica: true, capo: this.g.get(this.capo)?.nome || '', gente: this.scafi, posti: this.posti, stato: this.stato, vento: this.conf.vento.mean, tipo: this.conf.tipo, ...(this.barca !== CONF.barca ? { barca: this.barca } : null), ...(!this.soli && this.conf.percorso !== CONF.percorso ? { percorso: this.conf.percorso } : null), ...(this.luogo.id !== 'garda' ? { luogo: this.luogo.id } : null), ...(this.sfida ? { sfida: this.conf.sfida } : null), ...(!this.libera && this.conf.prove > 1 ? { prova: (this.aperto?.prove.length || 0) + 1, prove: this.conf.prove } : null), vuota } : { codice: this.codice, pubblica: false, vuota }; }
  tutti(d, tranne = -1) { for (const p of this.g.values()) if (p.su && p.n !== tranne) { this.manda(p.n, d); this.uso.fuori++; } }
  caduta(n) { const p = this.g.get(n); if (!p || !p.su) return; p.su = false; p.pronto = false; p.giu = this.ora(); this.cambio(); }
  togli(n, motivo) { const p = this.g.get(n), T = this.aperto, perso = motivo === 'assente'; if (!p) return; T?.via(p, perso, this.ora()); if (!perso || !this.iscritto(p)) this.separa(p); this.g.delete(n); this.secchi.delete(n); this.chiudi(n, motivo); const b = this.sua(n); if (b && !this.sbarca(b, n)) this.esce(b); this.passa(true); if (T && T.capo === null) T.capo = this.capo; this.cambio(); if (this.stato === 'regata') this.finita(); }
  // --- chi sta con chi. barca: un numero uguale per chi e' sulla stessa barca, il proprio per chi e' da solo. Vale per la prossima partenza; in regata conta l'equipaggio scritto in barche (eq: timoniere e prodiere, null = computer) ---
  // barche che hanno un posto: quelle di chi c'e' e, nei tornei, per un po' quelle di chi ha perso il filo
  get occupate() { return new Set([...[...this.g.values()].map(p => p.barca), ...(this.aperto?.tenute(this.ora()) || [])]); }
  get scafi() { return this.occupate.size; }
  compagno(p) { for (const q of this.g.values()) if (q !== p && q.barca === p.barca) return q; return null; }
  separa(p) { const q = this.compagno(p); for (const x of [p, q]) if (x && !this.iscritto(x)) x.barca = x.n; return !!q; } // chi ha gia' corso in un torneo tiene la sua barca
  // una barca in piu': se non c'e' posto se ne aggiunge una, e se sono gia' sei la lascia un computer
  posto() { const c = this.conf, serve = this.scafi + 1; if (serve > MAX) return false; if (serve + c.computer > MAX) { if (this.aperto) return false; c.computer = MAX - serve; } const tutte = serve + (this.soli ? 0 : c.computer); if (tutte > c.barche) c.barche = tutte; return true; }
  // con: il numero di una persona che ha un posto libero; niente = una barca a testa. In un torneo l'equipaggio non si cambia piu': puo' solo salire chi arriva adesso, con chi e' da solo
  insieme(p, con) {
    const io = this.iscritto(p); if (!Number.isInteger(con)) { const q = this.compagno(p); if (!q || (io && this.iscritto(q))) return; if (!this.posto()) return this.manda(p.n, { t: 'no', perche: 'piena' }); this.separa(p); return this.cambio(); }
    const q = this.g.get(con); if (!q || q === p || q.barca === p.barca || !q.su || q.ruolo === 'due' || this.compagno(q) || io || this.iscritto(q)?.gente.length > 1) return this.manda(p.n, { t: 'no', perche: 'occupata' }); this.separa(p); p.barca = q.barca; p.ruolo = ALTRO[q.ruolo]; this.cambio();
  }
  ruolo(p, r) { const q = this.compagno(p); if (q && r === 'due') { if (this.iscritto(p) && this.iscritto(q)) return; if (!this.posto()) return this.manda(p.n, { t: 'no', perche: 'piena' }); this.separa(p); } else if (q && q.ruolo === r) q.ruolo = p.ruolo; p.ruolo = r; this.cambio(); }
  // una barca che non c'e' piu'
  esce(b) { this.ultimo.delete(b.n); this.arb?.togli(b.n); b.via = true; }
  // la barca di n nella regata in corso
  sua(n) { return this.barche.find(b => b.eq?.includes(n) && !b.via); }
  // n lascia il suo posto a bordo. Torna true se sulla barca resta qualcuno
  sbarca(b, n) { const [h, c] = b.eq, resta = h === n ? c : h; if (h === c || resta === null || !this.g.get(resta)?.corre) return false; b.eq = b.eq.map(k => (k === n ? null : k)); if (this.libera) b.nome = this.g.get(resta).nome; return true; }
  // chi porta la barca: il timoniere finche' c'e', altrimenti il prodiere. Chi cade ha due secondi per tornare, chi apre il menu la cede subito
  chiPorta(b, subito) {
    const [h, c] = b.eq, t = this.ora(), H = this.g.get(h), C = this.g.get(c); if (h === null || c === null || h === c) return h ?? c; const qui = p => p && p.corre && !p.muto && (p.su || (!subito && t - p.giu < PASSA)); if (qui(H) && !H.assente) return h; if (qui(C) && C.su && !C.assente) return c; return qui(H) ? h : qui(C) && C.su ? c : b.porta;
  }
  // il filo di chi porta puo' restare aperto senza che arrivi piu' niente: se ne accorge il compagno, che invece parla
  muti() { const t = this.ora(); for (const b of this.barche) { if (!b.eq || b.via || b.eq[0] === b.eq[1]) continue; const p = this.g.get(b.porta), q = this.g.get(b.eq.find(k => k !== null && k !== b.porta)); if (p?.su && q?.su && !p.muto && t - p.visto > MUTO && t - q.visto < 1000) p.muto = true; } }
  sente(p) { p.visto = this.ora(); if (!p.muto) return; p.muto = false; if (this.passa()) this.cambio(); }
  // Due incarichi: chi comanda la stanza e chi porta le barche dei computer (guida), che di solito e' lui ma deve essere in regata. Passano a chi c'e' da piu' tempo.
  // Chi ricarica la pagina torna in mezzo secondo e li ritrova; chi manca di piu' li perde
  scegli(n, va, subito) { const c = this.g.get(n), ok = c && va(c); if (ok && (c.su || (!subito && this.ora() - c.giu < CAPO))) return n; const v = this.vivi.filter(va).sort((a, b) => a.dal - b.dal)[0]; return v ? v.n : ok ? n : null; }
  passa(subito) { const c = this.scegli(this.capo, () => true, subito), g = this.stato === 'regata' ? this.scegli(this.guida, p => p.corre, subito) : null; let si = c !== this.capo || g !== this.guida; this.capo = c; this.guida = g; for (const b of this.barche) if (b.eq && !b.via) { const x = this.chiPorta(b, subito); if (x !== b.porta) { b.porta = x; si = true; } } return si; }
  // --- il tempo che passa: lo chiede chi la usa, quando `prossimo` dice che c'e' qualcosa da fare ---
  get dura() { return this.aperto ? PAUSA : this.g.size ? FERMA : VUOTA; }
  // da quando non c'e' nessuno: l'ultimo che e' caduto. Non l'ultima cosa successa, che in regata puo' essere di minuti prima: dopo un riavvio del servitore la stanza si buttava via prima che le pagine tornassero
  get sola() { return Math.max(this.mossa, ...[...this.g.values()].map(p => p.giu)); }
  prossimo() { const L = []; if (this.stato !== 'regata') L.push(this.mossa + this.dura); else if (!this.vivi.length) L.push(this.sola + VUOTA); for (const p of this.g.values()) if (!p.su) L.push(p.giu + (this.stato === 'regata' ? GARA : ATTESA)); for (const n of [this.capo, this.guida]) { const c = this.g.get(n); if (c && !c.su && this.vivi.length) L.push(c.giu + CAPO); } for (const b of this.barche) { const c = this.g.get(b.porta); if (b.eq && !b.via && b.eq[0] !== b.eq[1] && c && !c.su && b.eq.some(k => k !== b.porta && this.g.get(k)?.su)) L.push(c.giu + PASSA); } if (this.limite) L.push(this.limite); if (this.pubblica && this.aperto) for (const e of this.aperto.eq) if (e.fino > this.ora()) L.push(e.fino); return L.length ? Math.max(this.ora() + 1000, Math.min(...L)) : null; }
  tic() { // torna true se la stanza va buttata
    const t = this.ora(); for (const p of [...this.g.values()]) if (!p.su && t - p.giu >= (this.stato === 'regata' ? GARA : ATTESA)) this.togli(p.n, 'assente'); if (this.passa()) this.cambio(); if (this.limite && t >= this.limite) this.fine();
    if (t - this.mossa >= this.dura && this.stato !== 'regata') { for (const p of [...this.g.values()]) this.chiudi(p.n, 'ferma'); this.g.clear(); return true; } if (this.stato === 'regata' && !this.vivi.length && t - this.sola >= VUOTA) return true; if (this.pubblica) this.dillo(); return false; // un posto tenuto a chi non e' tornato si libera senza che succeda niente: l'elenco lo deve sapere
  }
  // --- messaggi ---
  // al piu' 40 messaggi al secondo a testa, con un po' di scorta. Falso: troppi
  frena(n) { const t = this.ora(), f = this.secchi.get(n) || { b: 120, t }; f.b = Math.min(120, f.b + (t - f.t) * .04) - 1; f.t = t; this.secchi.set(n, f); return f.b >= 0; }
  // chi porta la barca id? Ognuno la sua, in due uno solo per volta; i computer, la guida
  porta(n, id) { const b = this.barche.find(b => b.n === id); return !!b && (b.ai ? n === this.guida : b.porta === n); }
  testo(n, m) {
    const p = this.g.get(n); if (!p || !m || typeof m !== 'object') return; this.sente(p); const capo = n === this.capo, gara = this.stato === 'regata';
    if (m.t === 'ora') return this.manda(n, { t: 'ora', c: m.c, s: this.ora() });
    if (m.t === 'esci') return this.togli(n, 'uscito'); if (m.via !== undefined && m.via !== this.via) return; // parla di una prova di prima: il suo filo era fermo
    if (m.t === 'pronto') { p.pronto = !!m.si; return this.cambio(); }
    if (m.t === 'ruolo') return this.ruolo(p, ruoloPulito(m.ruolo));
    if (m.t === 'aspetto') { p.aspetto = aspettoPulito(m.aspetto); return; } // si vede dalla prossima partenza
    if (m.t === 'barca') return this.insieme(p, m.con);
    if (m.t === 'entro' && gara && this.libera && !p.corre) return this.entro(p);
    if (m.t === 'riparata' && gara && p.corre && this.libera) { const b = this.sua(n); if (!b || b.porta !== n) return; delete this.danni[b.n]; this.tutti({ t: 'riparata', n: b.n }); return this.salva(); } // fuori dalla regata la barca si rimette a posto: chi arriva dopo non deve ritrovarla rotta
    if (m.t === 'assente' && gara && p.corre) { if (p.assente === !!m.si) return; p.assente = !!m.si; this.passa(); return this.cambio(); } // menu aperto o pagina nascosta: in due la barca passa subito al compagno
    if (m.t === 'dice' && gara && p.corre) { const b = this.sua(n), q = b && b.eq.find(k => k !== null && k !== n); if (q != null && VOCI.includes(m.c) && this.g.get(q)?.su) this.manda(q, { t: 'dice', c: m.c }); return; }
    if (m.t === 'lascio' && gara && p.corre) { const b = this.sua(n); p.corre = false; if (b && this.libera) { if (!this.sbarca(b, n)) this.esce(b); } else if (b && !this.sbarca(b, n) && !this.arrivi.some(a => a.n === b.n) && !this.ritiri.includes(b.n)) { this.ritiri.push(b.n); this.tutti({ t: 'ritiro', n: b.n }); } this.passa(); this.cambio(); return this.finita(); } // e' tornato nella stanza: la sua pagina non muove piu' barche
    if (gara && p.corre) {
      if (m.t === 'urto') { if (!this.porta(n, m.a | 0) && !this.porta(n, m.b | 0)) return; const v = this.arb.urto(n, m); if (!v) return; if (this.soli) { v.contatto = v.paga !== undefined; delete v.paga; delete v.chi; delete v.id; } for (const [k, id] of [[0, v.a], [1, v.b]]) if (id >= 0 && v.D[k].length) { const L = this.danni[id] ||= []; L.push(...v.D[k]); if (L.length > 300) L.splice(0, L.length - 300); } if (v.paga !== undefined) (this.multe[v.paga] ||= []).push(v.p); this.tutti(v); if (v.D[0].length || v.D[1].length || v.paga !== undefined) this.salva(); return; }
      if (this.sfida && this.porta(n, m.n | 0) && !this.esiti[m.n | 0] && !this.ritiri.includes(m.n | 0)) {
        if (m.t === 'punto' && Number.isFinite(m.v)) return this.tutti({ t: 'punto', n: m.n | 0, v: num(m.v, -1e4, 1e4, 0) }, n);
        if (m.t === 'arrivo') { const k = m.n | 0, e = this.esiti[k] = esitoPulito(m.esito); if (e.v === null) this.ritiri.push(k); else { this.arrivi.push({ n: k, tempo: e.k }); this.arrivi.sort((x, y) => x.tempo - y.tempo); } this.tutti({ t: 'arrivo', n: k, esito: e, arrivi: this.arrivi, ritiri: this.ritiri }); this.salva(); return this.finita(); }
      }
      if (!this.soli && (m.t === 'arrivo' || m.t === 'ritiro') && this.porta(n, m.n | 0) && !this.arrivi.some(a => a.n === (m.n | 0)) && !this.ritiri.includes(m.n | 0)) {
        if (m.t === 'arrivo') { const a = { n: m.n | 0, tempo: num(m.tempo, 0, 7200, 0) }; this.arrivi.push(a); this.arrivi.sort((x, y) => x.tempo - y.tempo); if (!this.limite && !(this.squadre && !this.barche.find(b => b.n === a.n)?.turno)) this.limite = this.ora() + LIMITE * (1 + .4 * (this.conf.laps - 1)) * (this.conf.percorso === 'lunga' ? 1.6 : 1); this.tutti({ t: 'arrivo', ...a, arrivi: this.arrivi }); } else { this.ritiri.push(m.n | 0); this.tutti({ t: 'ritiro', n: m.n | 0 }); } this.salva(); return this.finita(); }
    }
    if (!capo) return ['via', 'conf', 'caccia', 'capo', 'fine'].includes(m.t) ? this.manda(n, { t: 'no', perche: 'capo' }) : undefined; // da qui in poi comanda solo chi ha creato la stanza
    if (m.t === 'conf' && !gara) { const c = confPulita({ ...this.conf, ...m.conf, vento: { ...this.conf.vento, ...m.conf?.vento } }); const u = this.scafi, T = this.aperto; if (T) { for (const k of ['tipo', 'barca', 'computer', 'livello', 'danni']) c[k] = this.conf[k]; c.barche = Math.max(c.barche, u + c.computer); const n = T.n; c.prove = T.accorcia(c.prove); this.conf = c; if (T.n !== n || T.finito) this.annuncia(); return this.cambio(); } if (c.tipo !== 'regata') { if (c.barche < u) c.barche = Math.max(2, u); this.conf = c; return this.cambio(); } if (c.barche < u) c.barche = Math.max(2, u); c.computer = Math.min(c.computer, c.barche - u); this.conf = c; return this.cambio(); }
    if (m.t === 'via' && !gara) { if (!m.forza && this.vivi.some(q => !q.pronto && q.n !== this.capo)) return this.manda(n, { t: 'no', perche: 'pronti' }); return this.parti(); }
    if (m.t === 'fine' && gara) return this.fine();
    if (m.t === 'caccia' && this.g.has(m.n) && m.n !== n) { this.banditi.add(this.g.get(m.n).gettone); return this.togli(m.n, 'cacciato'); }
    if (m.t === 'capo' && this.g.get(m.n)?.su) { this.capo = m.n; if (this.aperto) this.aperto.capo = m.n; return this.cambio(); }
  }
  parti() {
    this.svuota(); this.ultima = null; this.stato = 'regata'; this.regate++; { const s = 1 + Math.floor(this.caso() * 99998); this.seme = s === this.seme ? s + 1 : s; } const c = this.conf, prima = this.torneo; if (this.libera || !(c.prove > 1)) this.torneo = null; else if (!this.aperto) this.torneo = new Torneo({ n: c.prove, capo: this.capo }); const T = this.torneo; this.via = Math.round(this.ora() + (this.libera ? 300 : this.sfida ? 1000 + CONTO : 1500 + this.conf.conto * 1000)); if (this.sfida) this.limite = this.via + DURA; this.arb = this.arbitro(); this.guida = this.capo;
    for (const q of this.g.values()) { q.corre = q.su || !!T; q.pronto = q.assente = q.muto = false; q.visto = this.ora(); } for (const q of this.g.values()) if (q.corre && !this.barche.some(b => b.n === q.barca)) { const x = this.compagno(q); this.barche.push({ n: q.barca, ...this.equipaggio(q, x?.corre ? x : null), porta: q.n }); } for (const b of this.barche) b.porta = this.chiPorta(b); const usati = new Set([...this.g.values()].map(p => p.nome)), liberi = NOMI.filter(n => !usati.has(n)), fissi = T?.eq.filter(e => e.ai) || []; if (T?.eq.length) for (const e of fissi) this.barche.push({ n: e.n, nome: e.nomi[0], ai: true }); else { const quanti = this.soli || this.squadre ? 0 : Math.min(c.computer, MAX - this.barche.length); this.computer(quanti, liberi); if (T) c.computer = quanti; } if (this.squadre) { this.computer((this.barche.length > 4 ? 6 : 4) - this.barche.length, liberi); if (T) { c.computer = this.barche.filter(b => b.ai).length; c.barche = Math.max(c.barche, this.barche.length); } }
    const posti = this.barche.map((b, i) => i); for (let i = posti.length - 1; i > 0; i--) { const j = Math.floor(this.caso() * (i + 1)); [posti[i], posti[j]] = [posti[j], posti[i]]; } this.barche.forEach((b, i) => { b.posto = posti[i]; }); if (this.squadre) this.dividi(); // il posto sulla linea si tira a sorte
    if (T ? T.iscrivi(this.barche, [...this.g.values()]) || T !== prima : prima) this.annuncia(); this.cambio();
  }
  computer(quanti, liberi) { const n0 = this.barche.filter(b => b.ai).reduce((m, b) => Math.max(m, b.n + 1), COMPUTER); for (let k = 0; k < quanti; k++) this.barche.push({ n: n0 + k, nome: liberi.splice(Math.floor(this.caso() * liberi.length), 1)[0], ai: true }); }
  // aspetto: com'e' vestita la barca (js/aspetto.js). In due vele, scafo e numero sono di chi ha il numero della barca, cioe' di chi c'era per primo
  equipaggio(q, x) { const [h, c] = !x ? [q] : q.ruolo === 'timoniere' ? [q, x] : [x, q], a = x ? vestiti((q.n === q.barca ? q : x).aspetto, h.aspetto, c.aspetto) : q.aspetto; return { ...(a ? { aspetto: a } : null), nome: x ? h.nome + ' + ' + c.nome : q.nome, eq: x ? [h.n, c.n] : q.ruolo === 'due' ? [q.n, q.n] : q.ruolo === 'prodiere' ? [null, q.n] : [q.n, null] }; }
  // vela libera: si entra nel lago quando si vuole. Chi ha un compagno gia' in acqua sale sulla sua barca, gli altri partono vicino a chi c'e'
  entro(p) {
    const q = this.compagno(p), b = q?.corre && this.sua(q.n); p.corre = true; p.pronto = p.assente = p.muto = false; if (b) Object.assign(b, this.equipaggio(p, q)); else { let n = p.barca; while (this.barche.some(b => b.n === n && !b.via)) n++; const usati = new Set(this.barche.filter(b => !b.via).map(b => b.posto)); let posto = 0; while (usati.has(posto)) posto++; const dove = this.vicino(); this.barche = this.barche.filter(b => b.n !== n); this.barche.push({ n, ...this.equipaggio(p), porta: p.n, posto, ...(dove ? { dove } : null) }); delete this.danni[n]; delete this.multe[n]; this.ultimo.delete(n); this.arb.togli(n); }
    this.benvenuto(p); this.passa(); this.cambio();
  }
  // un posto libero a una ventina di metri dalla prima barca che si trova, dentro il lago
  vicino() { const L = [...this.ultimo.values()].map(z => testata(unisci([z]), 0)), P = this.luogo, Q = P.limiti, [w, e, n, s] = P.riva ? [Q.w + 60, Q.e - 60, Q.n - 60, Q.s + 60] : [-670, 780, 1060, -2480]; if (!L.length) return null; const a = L[0]; for (const r of [18, 26, 36, 50]) for (let k = 0; k < 8; k++) { const t = k * Math.PI / 4 + .4, x = Math.min(e, Math.max(w, a.x + Math.sin(t) * r)), y = Math.min(n, Math.max(s, a.y + Math.cos(t) * r)); if ((!P.riva || bordo(P, x, y).d > 25) && L.every(b => Math.hypot(b.x - x, b.y - y) > 13)) return [Math.round(x * 10) / 10, Math.round(y * 10) / 10]; } return null; }
  // nella staffetta si aspettano anche i computer: senza l'ultima frazione non si sa chi ha vinto. Se in acqua non c'e' piu' nessuno a guardare, si chiude
  finita() { if (this.stato !== 'regata') return; const via = n => this.arrivi.some(a => a.n === n) || this.ritiri.includes(n), sq = this.squadre && [...this.g.values()].some(p => p.corre); if (this.barche.filter(b => (sq ? b.turno : !b.ai)).every(b => b.via || via(b.n))) this.fine(true); }
  // tutti: gli equipaggi hanno finito, in acqua possono restare solo i computer. In un torneo prendono il posto che hanno in quel momento, come si fa nelle regate dei 29er con chi e' in coda (fonti in MULTIPLAYER.md); se la prova si chiude prima, per il tempo massimo o perche' la ferma chi comanda, chi e' in acqua non e' arrivato. Nella staffetta il posto della squadra vale per tutte e due le barche
  fine(tutti) {
    const barche = this.barche, arrivi = this.arrivi, ritiri = this.ritiri, T = this.aperto, senza = b => !arrivi.some(a => a.n === b.n); if (T && tutti && !this.squadre) for (const [n] of barche.filter(b => b.ai && !b.via && senza(b) && !ritiri.includes(b.n) && this.fasi[b.n] === 3 && this.ultimo.has(b.n)).map(b => [b.n, strada(testata(unisci([this.ultimo.get(b.n)]), 0), this.conf)]).sort((a, b) => b[1] - a[1])) arrivi.push({ n, tempo: null });
    const L = this.squadre ? this.classificaSquadre().filter(q => q.tempo !== null && !q.fuori).flatMap(q => barche.filter(b => b.sq === q.sq).map(b => ({ n: b.n, tempo: q.tempo }))) : arrivi, nulla = !!T && !T.segna(L, barche.filter(b => !L.some(a => a.n === b.n)).map(b => [b.n, this.sigla(b)])); this.stato = 'attesa'; if (T && !nulla) this.annuncia(); const com = { barche, arrivi, ritiri, ...(this.sfida ? { sfida: this.conf.sfida, esiti: this.esiti } : null), ...(nulla ? { nulla } : null) }; this.ultima = this.libera ? null : { via: this.via, ...com }; this.tutti({ t: 'fine', ...com }); this.svuota(); this.guida = null; for (const p of this.g.values()) p.corre = p.assente = p.muto = false; this.cambio();
  }
  // stati delle barche: ognuno parla solo per le sue
  binario(n, u) {
    const p = this.g.get(n); if (!p || !p.corre || this.stato !== 'regata') return; this.sente(p); this.uso.msg++; this.uso.byte += u.byteLength; const q = quante(u), L = [];
    if (u[0] === TIPO_MANO) { const b = this.sua(n); if (b && manoBuona(u) && b.n === u[1] && b.porta !== n && this.g.get(b.porta)?.su) this.manda(b.porta, u); return this.occhio(); } if (!q || q > MAX) return; // il prodiere parla solo a chi porta la sua barca
    const adesso = (this.ora() - this.via) * .12 + AVANTI; for (let k = 0; k < q; k++) { const id = numero(u, k), s = testata(u, k); if (!this.porta(n, id) || s.passo > adesso || !this.arb.stato(s)) continue; const z = pezzo(u, k); this.fase(id, s); this.ultimo.set(id, z); L.push(z); }
    if (L.length) this.tutti(L.length === q ? u : unisci(L), n); this.occhio();
  }
  // com'e' messa una barca: 1 non ancora partita, 2 di la' dalla linea prima del via, 3 partita. Nei tornei si mette da parte: se il servitore si riavvia deve sapere chi era partito
  fase(id, s) { const f = s.leg === 'via' ? (s.ocs ? 2 : 1) : 3, p = this.fasi[id]; if (f === p) return; this.fasi[id] = f; if (this.aperto && (!p || f === 3)) this.salva(); }
  // due volte al secondo, finche' qualcuno parla: chi manca, chi tace, il tempo massimo
  occhio() { const t = this.ora(); if (t < (this.guarda || 0)) return; this.guarda = t + 500; this.muti(); if (this.passa()) this.cambio(); if (this.limite && t >= this.limite) this.fine(); }
  // --- per riaccendersi dopo un sonno o un riavvio del servitore ---
  serbo() { return { codice: this.codice, pubblica: this.pubblica, capo: this.capo, guida: this.guida, stato: this.stato, conf: this.conf, via: this.via, seme: this.seme, regate: this.regate, banditi: [...this.banditi], g: [...this.g.values()], barche: this.barche, danni: this.danni, multe: this.multe, arrivi: this.arrivi, ritiri: this.ritiri, esiti: this.esiti, limite: this.limite, mossa: this.mossa, detto: this.detto, fasi: this.fasi, ultima: this.ultima, torneo: this.torneo && { ...this.torneo } }; }
  riprendi(s) { const { banditi, g, torneo, ...x } = s; Object.assign(this, x); this.torneo = torneo ? new Torneo(torneo) : null; this.banditi = new Set(banditi); this.g = new Map(g.map(p => [p.n, { ...p, su: false, giu: p.giu || this.ora() }])); for (const b of this.barche) if (!b.ai && !b.eq) { b.eq = [b.n, null]; b.porta = b.n; } if (s.stato === 'regata') this.arb = this.arbitro(); return this; }
}

export class Porto { // un solo porto per tutti: assegna i codici, tiene l'elenco pubblico, frena chi prova codici a caso
  constructor({ ora, caso, max = 200 }) { this.ora = ora; this.caso = caso; this.max = max; this.vive = new Map(); this.prove = new Map(); }
  crea(chi) { if (this.freno(chi, 'crea', 6, 60000)) return { no: 'troppi' }; for (const [c, r] of this.vive) if (this.ora() - r.visto > 6 * 3600e3) this.vive.delete(c); if (this.vive.size >= this.max) return { no: 'pieno' }; let c; do c = nuovoCodice(this.caso); while (this.vive.has(c)); this.vive.set(c, { codice: c, pubblica: false, vuota: true, visto: this.ora() }); return { codice: c }; }
  cerca(testo, chi) { if (this.freno(chi, 'codice', 10, 60000, true)) return { no: 'troppi' }; const c = codicePulito(testo); if (c && this.vive.has(c)) return { codice: c }; this.freno(chi, 'codice', 10, 60000); return { no: 'codice' }; }
  aggiorna(r) { if (this.vive.has(r.codice)) this.vive.set(r.codice, { ...r, visto: this.ora() }); } // tutto da capo: quello che non c'e' piu' (una serie, una sfida) non deve restare scritto
  togli(c) { this.vive.delete(c); }
  elenco() { return [...this.vive.values()].filter(r => r.pubblica && !r.vuota).sort((a, b) => (a.stato === b.stato ? b.visto - a.visto : a.stato === 'attesa' ? -1 : 1)).slice(0, 50).map(({ codice, capo, gente, posti, stato, vento, tipo, barca, percorso, sfida, prova, prove }) => ({ codice, capo, gente, posti, stato, vento, tipo, ...(barca ? { barca } : null), ...(percorso ? { percorso } : null), sfida, prova, prove })); }
  freno(chi, che, n, ms, solo) { const k = che + chi, t = this.ora(), v = (this.prove.get(k) || []).filter(x => t - x < ms), pieno = v.length >= n; if (!solo && !pieno) v.push(t); if (v.length) this.prove.set(k, v); else this.prove.delete(k); if (this.prove.size > 5000) this.prove.clear(); return pieno; }
}
