// La stanza (lobby) e il porto (elenco e codici). Solo regole: niente rete, niente orologio, niente disco. Li passa chi la usa: server/node.mjs o server/worker.js.
import { PROTOCOLLO, COMPUTER, quante, numero, pezzo, testata, unisci } from './messaggi.js';
import { Arbitro } from './arbitro.js';
import { NOMI } from '../nomi.js';
export const ALFABETO = '23456789BCDFGHJKMNPQRSTVWXYZ'; // 28 segni: senza 0 1 I L O U che si confondono e senza vocali, cosi' non escono parole
export const nuovoCodice = caso => Array.from({ length: 6 }, () => ALFABETO[Math.floor(caso() * ALFABETO.length)]).join('');
export const codicePulito = t => { const c = String(t || '').toUpperCase().replace(/[\s\-.#]/g, ''); return c.length === 6 && [...c].every(k => ALFABETO.includes(k)) ? c : null; };
const ruoloPulito = r => (r === 'prodiere' || r === 'due' ? r : 'timoniere'); // 'due': due persone sulla stessa tastiera
export const nomePulito = t => [...String(t || '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('');
export const MAX = 6, CONF = { vento: { mean: 11, gust: .25, gustFreq: .45, lull: .25, lullFreq: .35, shift: 5, waves: .45 }, len: 260, laps: 1, conto: 30, barche: 6, computer: 0, livello: 'buono', danni: true };
const num = (v, a, b, d) => (Number.isFinite(+v) && v !== null ? Math.min(b, Math.max(a, +v)) : d);
export const confPulita = (c = {}) => { c = c || {}; const w = c.vento || {}, V = CONF.vento, barche = Math.round(num(c.barche, 2, MAX, CONF.barche)); return { vento: { mean: num(w.mean, 2, 50, V.mean), onda: w.onda == null ? null : num(w.onda, 0, 6, .4), gust: num(w.gust, 0, .6, V.gust), gustFreq: num(w.gustFreq, 0, 1, V.gustFreq), lull: num(w.lull, 0, .7, V.lull), lullFreq: num(w.lullFreq, 0, 1, V.lullFreq), shift: num(w.shift, 0, 15, V.shift), waves: num(w.waves, 0, 1, V.waves) }, len: num(c.len, 120, 400, CONF.len), laps: Math.round(num(c.laps, 1, 3, 1)), conto: num(c.conto, 3, 60, CONF.conto), barche, computer: Math.round(num(c.computer, 0, Math.min(3, barche - 1), 0)), livello: ['principiante', 'buono', 'esperto'].includes(c.livello) ? c.livello : CONF.livello, danni: c.danni !== false }; };
const ATTESA = 20000, GARA = 60000, CAPO = 4000, VUOTA = 300000, FERMA = 45 * 60000, LIMITE = 240000; // ms: quanto si tiene il posto a chi e' caduto (in attesa, in regata), quando passa il comando, quando si chiude una stanza vuota o ferma, quanto si aspetta chi e' in ritardo dopo il primo arrivo

export class Stanza {
  // o: { codice, pubblica, ora: () => ms, caso: () => 0..1, manda: (n, dato), chiudi: (n, motivo), avvisa: riassunto => {}, salva: () => {} }
  constructor(o) { Object.assign(this, { avvisa() { }, salva() { }, chiudi() { } }, o); this.g = new Map(); this.capo = null; this.guida = null; this.stato = 'attesa'; this.conf = confPulita(o.conf); this.via = 0; this.seme = 0; this.regate = 0; this.banditi = new Set(); this.svuota(); this.mossa = this.ora(); this.secchi = new Map(); this.uso = { msg: 0, byte: 0, fuori: 0 }; }
  svuota() { this.barche = []; this.ultimo = new Map(); this.arrivi = []; this.ritiri = []; this.danni = {}; this.multe = {}; this.arb = null; this.limite = 0; }
  get vivi() { return [...this.g.values()].filter(p => p.su); }
  // --- entrare, rientrare, uscire ---
  // apri(n): il posto e' suo, da adesso gli si puo' scrivere. Torna il numero del posto, oppure { no: motivo }
  entra(m, apri) {
    if ((m.v | 0) !== PROTOCOLLO) return { no: 'versione' }; const t = typeof m.gettone === 'string' ? m.gettone : ''; if (t && this.banditi.has(t)) return { no: 'cacciato' };
    for (const p of this.g.values()) if (t && p.gettone === t) { if (p.su) this.chiudi(p.n, 'doppio'); p.su = true; p.giu = 0; apri(p.n); this.benvenuto(p); this.cambio(); return p.n; }
    let n = 0; while (this.g.has(n) || this.barche.some(b => b.n === n)) n++; if (this.g.size >= this.conf.barche - this.conf.computer) return { no: 'piena' };
    const usati = new Set([...this.g.values()].map(p => p.nome)), liberi = NOMI.filter(n => !usati.has(n)); let nome = nomePulito(m.nome); if (!nome || (this.pubblica && !liberi.includes(nome))) nome = liberi[Math.floor(this.caso() * liberi.length)]; if (usati.has(nome)) { let k = 2; while (usati.has(nome + ' ' + k)) k++; nome += ' ' + k; }
    const p = { n, nome, gettone: Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(this.caso() * 16)]).join(''), pronto: false, su: true, giu: 0, dal: this.ora(), corre: false, barca: n, ruolo: ruoloPulito(m.ruolo) }; this.g.set(n, p); if (this.capo === null) this.capo = n; apri(n); this.benvenuto(p); this.cambio(); return n;
  }
  // chi rientra a regata iniziata riceve i danni di tutti e l'ultima posizione di tutti, la sua compresa: da li' riparte
  benvenuto(p) { const r = this.stato === 'regata'; this.manda(p.n, { t: 'dentro', tu: p.n, gettone: p.gettone, ...this.foto(), ...(r ? { danni: this.danni, multe: this.multe, arrivi: this.arrivi, ritiri: this.ritiri } : null) }); if (r && this.ultimo.size) this.manda(p.n, unisci([...this.ultimo.values()])); }
  foto() { return { codice: this.codice, pubblica: this.pubblica, capo: this.capo, guida: this.guida, stato: this.stato, conf: this.conf, via: this.via, seme: this.seme, regate: this.regate, ora: this.ora(), gente: [...this.g.values()].map(({ n, nome, pronto, su, corre, barca, ruolo }) => ({ n, nome, pronto, su, corre, barca, ruolo })), barche: this.barche }; }
  cambio() { this.mossa = this.ora(); this.tutti({ t: 'stanza', ...this.foto() }); this.salva(); this.dillo(); }
  dillo() { const r = this.riassunto(), k = JSON.stringify(r); if (k !== this.detto) { this.detto = k; this.avvisa(r); } }
  riassunto() { const vuota = this.vivi.length === 0; return this.pubblica ? { codice: this.codice, pubblica: true, capo: this.g.get(this.capo)?.nome || '', gente: this.g.size, posti: this.conf.barche - this.conf.computer, stato: this.stato, vento: this.conf.vento.mean, vuota } : { codice: this.codice, pubblica: false, vuota }; }
  tutti(d, tranne = -1) { for (const p of this.g.values()) if (p.su && p.n !== tranne) { this.manda(p.n, d); this.uso.fuori++; } }
  caduta(n) { const p = this.g.get(n); if (!p || !p.su) return; p.su = false; p.pronto = false; p.giu = this.ora(); this.cambio(); }
  togli(n, motivo) { const p = this.g.get(n); if (!p) return; this.g.delete(n); this.secchi.delete(n); this.chiudi(n, motivo); const b = this.barche.find(b => b.n === n); if (b) { this.ultimo.delete(n); this.arb?.togli(n); b.via = true; } this.passa(true); this.cambio(); if (this.stato === 'regata') this.finita(); }
  // Due incarichi: chi comanda la stanza e chi porta le barche dei computer (guida), che di solito e' lui ma deve essere in regata. Passano a chi c'e' da piu' tempo.
  // Chi ricarica la pagina torna in mezzo secondo e li ritrova; chi manca di piu' li perde
  scegli(n, va, subito) { const c = this.g.get(n), ok = c && va(c); if (ok && (c.su || (!subito && this.ora() - c.giu < CAPO))) return n; const v = this.vivi.filter(va).sort((a, b) => a.dal - b.dal)[0]; return v ? v.n : ok ? n : null; }
  passa(subito) { const c = this.scegli(this.capo, () => true, subito), g = this.stato === 'regata' ? this.scegli(this.guida, p => p.corre, subito) : null, si = c !== this.capo || g !== this.guida; this.capo = c; this.guida = g; return si; }
  // --- il tempo che passa: lo chiede chi la usa, quando `prossimo` dice che c'e' qualcosa da fare ---
  prossimo() { const L = []; if (this.stato !== 'regata') L.push(this.mossa + (this.g.size ? FERMA : VUOTA)); else if (!this.vivi.length) L.push(this.mossa + VUOTA); for (const p of this.g.values()) if (!p.su) L.push(p.giu + (this.stato === 'regata' ? GARA : ATTESA)); for (const n of [this.capo, this.guida]) { const c = this.g.get(n); if (c && !c.su && this.vivi.length) L.push(c.giu + CAPO); } if (this.limite) L.push(this.limite); return L.length ? Math.max(this.ora() + 1000, Math.min(...L)) : null; }
  tic() { // torna true se la stanza va buttata
    const t = this.ora(); for (const p of [...this.g.values()]) if (!p.su && t - p.giu >= (this.stato === 'regata' ? GARA : ATTESA)) this.togli(p.n, 'assente'); if (this.passa()) this.cambio(); if (this.limite && t >= this.limite) this.fine();
    if (t - this.mossa >= (this.g.size ? FERMA : VUOTA) && this.stato !== 'regata') { for (const p of [...this.g.values()]) this.chiudi(p.n, 'ferma'); this.g.clear(); return true; } if (this.stato === 'regata' && !this.vivi.length && t - this.mossa >= VUOTA) return true; return false;
  }
  // --- messaggi ---
  // al piu' 40 messaggi al secondo a testa, con un po' di scorta. Falso: troppi
  frena(n) { const t = this.ora(), f = this.secchi.get(n) || { b: 120, t }; f.b = Math.min(120, f.b + (t - f.t) * .04) - 1; f.t = t; this.secchi.set(n, f); return f.b >= 0; }
  // chi porta la barca id? Ognuno la sua; i computer, la guida
  porta(n, id) { return id === n || (id >= COMPUTER && n === this.guida && this.barche.some(b => b.n === id)); }
  testo(n, m) {
    const p = this.g.get(n); if (!p || !m || typeof m !== 'object') return; const capo = n === this.capo, gara = this.stato === 'regata';
    if (m.t === 'ora') return this.manda(n, { t: 'ora', c: m.c, s: this.ora() });
    if (m.t === 'esci') return this.togli(n, 'uscito');
    if (m.t === 'pronto') { p.pronto = !!m.si; return this.cambio(); }
    if (m.t === 'ruolo') { p.ruolo = ruoloPulito(m.ruolo); return this.cambio(); }
    if (m.t === 'lascio' && gara && p.corre) { p.corre = false; if (!this.arrivi.some(a => a.n === n) && !this.ritiri.includes(n)) { this.ritiri.push(n); this.tutti({ t: 'ritiro', n }); } this.passa(); this.cambio(); return this.finita(); } // e' tornato nella stanza: la sua pagina non muove piu' barche
    if (gara && p.corre) {
      if (m.t === 'urto') { if (!this.porta(n, m.a | 0) && !this.porta(n, m.b | 0)) return; const v = this.arb.urto(n, m); if (!v) return; for (const [k, id] of [[0, v.a], [1, v.b]]) if (id >= 0 && v.D[k].length) { const L = this.danni[id] ||= []; L.push(...v.D[k]); if (L.length > 300) L.splice(0, L.length - 300); } if (v.paga !== undefined) (this.multe[v.paga] ||= []).push(v.p); this.tutti(v); if (v.D[0].length || v.D[1].length || v.paga !== undefined) this.salva(); return; }
      if ((m.t === 'arrivo' || m.t === 'ritiro') && this.porta(n, m.n | 0) && !this.arrivi.some(a => a.n === (m.n | 0)) && !this.ritiri.includes(m.n | 0)) {
        if (m.t === 'arrivo') { const a = { n: m.n | 0, tempo: num(m.tempo, 0, 7200, 0) }; this.arrivi.push(a); this.arrivi.sort((x, y) => x.tempo - y.tempo); if (!this.limite) this.limite = this.ora() + LIMITE; this.tutti({ t: 'arrivo', ...a, arrivi: this.arrivi }); } else { this.ritiri.push(m.n | 0); this.tutti({ t: 'ritiro', n: m.n | 0 }); } this.salva(); return this.finita(); }
    }
    if (!capo) return ['via', 'conf', 'caccia', 'capo', 'fine'].includes(m.t) ? this.manda(n, { t: 'no', perche: 'capo' }) : undefined; // da qui in poi comanda solo chi ha creato la stanza
    if (m.t === 'conf' && !gara) { const c = confPulita({ ...this.conf, ...m.conf, vento: { ...this.conf.vento, ...m.conf?.vento } }); if (c.barche < this.g.size) c.barche = Math.max(2, this.g.size); c.computer = Math.min(c.computer, c.barche - this.g.size); this.conf = c; return this.cambio(); }
    if (m.t === 'via' && !gara) { if (!m.forza && this.vivi.some(q => !q.pronto && q.n !== this.capo)) return this.manda(n, { t: 'no', perche: 'pronti' }); return this.parti(); }
    if (m.t === 'fine' && gara) return this.fine();
    if (m.t === 'caccia' && this.g.has(m.n) && m.n !== n) { this.banditi.add(this.g.get(m.n).gettone); return this.togli(m.n, 'cacciato'); }
    if (m.t === 'capo' && this.g.get(m.n)?.su) { this.capo = m.n; return this.cambio(); }
  }
  parti() {
    this.svuota(); this.stato = 'regata'; this.regate++; this.seme = 1 + Math.floor(this.caso() * 99998); this.via = Math.round(this.ora() + 1500 + this.conf.conto * 1000); this.arb = new Arbitro({ vento: this.conf.vento, seme: this.seme }); this.guida = this.capo;
    for (const q of this.g.values()) { q.corre = q.su; q.pronto = false; if (q.corre) this.barche.push({ n: q.n, nome: q.nome }); } const usati = new Set(this.barche.map(b => b.nome)), liberi = NOMI.filter(n => !usati.has(n)); const quanti = Math.min(this.conf.computer, MAX - this.barche.length); for (let k = 0; k < quanti; k++) this.barche.push({ n: COMPUTER + k, nome: liberi.splice(Math.floor(this.caso() * liberi.length), 1)[0], ai: true });
    const posti = this.barche.map((b, i) => i); for (let i = posti.length - 1; i > 0; i--) { const j = Math.floor(this.caso() * (i + 1)); [posti[i], posti[j]] = [posti[j], posti[i]]; } this.barche.forEach((b, i) => { b.posto = posti[i]; }); // il posto sulla linea si tira a sorte
    this.cambio();
  }
  finita() { const via = n => this.arrivi.some(a => a.n === n) || this.ritiri.includes(n); if (this.barche.filter(b => b.n < COMPUTER).every(b => b.via || via(b.n))) this.fine(); }
  fine() { const barche = this.barche, arrivi = this.arrivi, ritiri = this.ritiri; this.stato = 'attesa'; this.tutti({ t: 'fine', barche, arrivi, ritiri }); this.svuota(); this.guida = null; for (const p of this.g.values()) p.corre = false; this.cambio(); }
  // stati delle barche: ognuno parla solo per le sue
  binario(n, u) {
    const p = this.g.get(n), q = quante(u); if (!p || !p.corre || !q || q > 4 || this.stato !== 'regata') return; const L = []; this.uso.msg++; this.uso.byte += u.byteLength;
    for (let k = 0; k < q; k++) { const id = numero(u, k); if (!this.porta(n, id) || !this.arb.stato(testata(u, k))) continue; const z = pezzo(u, k); this.ultimo.set(id, z); L.push(z); }
    if (L.length) this.tutti(L.length === q ? u : unisci(L), n); if ((this.limite || !this.g.get(this.capo)?.su || !this.g.get(this.guida)?.su) && this.ora() >= (this.guarda || 0)) { this.guarda = this.ora() + 500; if (this.passa()) this.cambio(); if (this.limite && this.ora() >= this.limite) this.fine(); }
  }
  // --- per riaccendersi dopo un sonno o un riavvio del servitore ---
  serbo() { return { codice: this.codice, pubblica: this.pubblica, capo: this.capo, guida: this.guida, stato: this.stato, conf: this.conf, via: this.via, seme: this.seme, regate: this.regate, banditi: [...this.banditi], g: [...this.g.values()], barche: this.barche, danni: this.danni, multe: this.multe, arrivi: this.arrivi, ritiri: this.ritiri, limite: this.limite, mossa: this.mossa, detto: this.detto }; }
  riprendi(s) { const { banditi, g, ...x } = s; Object.assign(this, x); this.banditi = new Set(banditi); this.g = new Map(g.map(p => [p.n, { ...p, su: false, giu: p.giu || this.ora() }])); if (s.stato === 'regata') this.arb = new Arbitro({ vento: this.conf.vento, seme: this.seme }); return this; }
}

export class Porto { // un solo porto per tutti: assegna i codici, tiene l'elenco pubblico, frena chi prova codici a caso
  constructor({ ora, caso, max = 200 }) { this.ora = ora; this.caso = caso; this.max = max; this.vive = new Map(); this.prove = new Map(); }
  crea(chi) { if (this.freno(chi, 'crea', 6, 60000)) return { no: 'troppi' }; for (const [c, r] of this.vive) if (this.ora() - r.visto > 6 * 3600e3) this.vive.delete(c); if (this.vive.size >= this.max) return { no: 'pieno' }; let c; do c = nuovoCodice(this.caso); while (this.vive.has(c)); this.vive.set(c, { codice: c, pubblica: false, vuota: true, visto: this.ora() }); return { codice: c }; }
  cerca(testo, chi) { if (this.freno(chi, 'codice', 10, 60000, true)) return { no: 'troppi' }; const c = codicePulito(testo); if (c && this.vive.has(c)) return { codice: c }; this.freno(chi, 'codice', 10, 60000); return { no: 'codice' }; }
  aggiorna(r) { if (this.vive.has(r.codice)) this.vive.set(r.codice, { ...this.vive.get(r.codice), ...r, visto: this.ora() }); }
  togli(c) { this.vive.delete(c); }
  elenco() { return [...this.vive.values()].filter(r => r.pubblica && !r.vuota).sort((a, b) => (a.stato === b.stato ? b.visto - a.visto : a.stato === 'attesa' ? -1 : 1)).slice(0, 50).map(({ codice, capo, gente, posti, stato, vento }) => ({ codice, capo, gente, posti, stato, vento })); }
  freno(chi, che, n, ms, solo) { const k = che + chi, t = this.ora(), v = (this.prove.get(k) || []).filter(x => t - x < ms), pieno = v.length >= n; if (!solo && !pieno) v.push(t); if (v.length) this.prove.set(k, v); else this.prove.delete(k); if (this.prove.size > 5000) this.prove.clear(); return pieno; }
}
