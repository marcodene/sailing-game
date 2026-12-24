// La stanza (lobby) e il porto (elenco e codici). Solo regole: niente rete, niente orologio, niente disco. Li passa chi la usa: Node (server-node.mjs) o Cloudflare (cloudflare/worker.js).
import { PROTOCOLLO, BYTE, testata } from './messaggi.js';
import { Arbitro } from './arbitro.js';
export const ALFABETO = '23456789BCDFGHJKMNPQRSTVWXYZ'; // 28 segni: senza 0 1 I L O U che si confondono e senza vocali, cosi' non escono parole
export const nuovoCodice = caso => Array.from({ length: 6 }, () => ALFABETO[Math.floor(caso() * ALFABETO.length)]).join('');
export const codicePulito = t => { const c = String(t || '').toUpperCase().replace(/[\s\-.]/g, ''); return c.length === 6 && [...c].every(k => ALFABETO.includes(k)) ? c : null; };
export const nomePulito = t => [...String(t || '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('');
// Nelle stanze pubbliche il nome si sceglie da qui: niente testo libero fra sconosciuti, niente da moderare
export const NOMI = ['Ora', 'Peler', 'Ander', 'Ponale', 'Vinessa', 'Sarca', 'Tremosine', 'Limone', 'Campione', 'Torbole', 'Malcesine', 'Brenzone', 'Tignale', 'Ledro', 'Tenno', 'Altissimo', 'Stivo', 'Brione'];
export const CONF = { vento: { mean: 11, gust: .25, gustFreq: .45, lull: .25, lullFreq: .35, shift: 5, waves: .45 }, len: 260, laps: 1, conto: 30, barche: 6 };
const num = (v, a, b, d) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d);
export const confPulita = (c = {}) => { const w = c.vento || {}, V = CONF.vento; return { vento: { mean: num(w.mean, 4, 22, V.mean), gust: num(w.gust, 0, .6, V.gust), gustFreq: num(w.gustFreq, 0, 1, V.gustFreq), lull: num(w.lull, 0, .7, V.lull), lullFreq: num(w.lullFreq, 0, 1, V.lullFreq), shift: num(w.shift, 0, 15, V.shift), waves: num(w.waves, 0, 1, V.waves) }, len: num(c.len, 120, 400, CONF.len), laps: Math.round(num(c.laps, 1, 3, 1)), conto: num(c.conto, 3, 180, CONF.conto), barche: Math.round(num(c.barche, 2, 12, CONF.barche)) }; };

export class Stanza {
  // o: { codice, pubblica, ora: () => ms, caso: () => 0..1, manda: (n, dato), chiudi: (n, motivo), avvisa: riassunto => {} , salva: () => {} }
  constructor(o) { Object.assign(this, { avvisa() { }, salva() { }, chiudi() { } }, o); this.g = new Map(); this.capo = null; this.stato = 'attesa'; this.conf = confPulita(o.conf); this.via = 0; this.seme = 0; this.regate = 0; this.banditi = new Set(); this.ultimo = new Map(); this.arrivi = []; this.arb = null; this.nata = this.ora(); this.uso = { msg: 0, byte: 0, fuori: 0 }; }
  get vivi() { return [...this.g.values()].filter(p => p.su); }
  // --- entrare, rientrare, uscire ---
  entra(m) { // -> numero del posto, oppure { no: motivo }
    if ((m.v | 0) !== PROTOCOLLO) return { no: 'versione' }; const t = typeof m.gettone === 'string' ? m.gettone : ''; if (t && this.banditi.has(t)) return { no: 'bandito' };
    for (const p of this.g.values()) if (t && p.gettone === t) { if (p.su) this.chiudi(p.n, 'doppio'); p.su = true; p.giu = 0; this.manda(p.n, this.benvenuto(p)); this.passato(p.n); this.cambio(); return p.n; }
    let n = 0; while (this.g.has(n)) n++; if (n >= this.conf.barche) return { no: 'piena' };
    let nome = nomePulito(m.nome); if (this.pubblica && !NOMI.includes(nome)) nome = NOMI[Math.floor(this.caso() * NOMI.length)]; if (!nome) nome = 'Barca ' + (n + 1); const usati = new Set([...this.g.values()].map(p => p.nome)); if (usati.has(nome)) { let k = 2; while (usati.has(nome + ' ' + k)) k++; nome += ' ' + k; }
    const p = { n, nome, gettone: Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(this.caso() * 16)]).join(''), pronto: false, su: true, giu: 0, dal: this.ora(), corre: this.stato === 'attesa', barca: n, ruolo: 'timone' }; this.g.set(n, p); if (this.capo === null) this.capo = n; this.manda(n, this.benvenuto(p)); this.passato(n); this.cambio(); return n;
  }
  benvenuto(p) { return { t: 'dentro', tu: p.n, gettone: p.gettone, ...this.foto() }; }
  passato(n) { if (this.stato === 'regata') for (const b of this.ultimo.values()) this.manda(n, b); } // chi entra a regata iniziata riceve subito l'ultima posizione di tutti
  foto() { return { codice: this.codice, pubblica: this.pubblica, capo: this.capo, stato: this.stato, conf: this.conf, via: this.via, seme: this.seme, ora: this.ora(), gente: [...this.g.values()].map(({ n, nome, pronto, su, corre, barca, ruolo }) => ({ n, nome, pronto, su, corre, barca, ruolo })) }; }
  cambio() { this.tutti({ t: 'stanza', ...this.foto() }); this.salva(); this.avvisa(this.riassunto()); }
  riassunto() { return { codice: this.codice, pubblica: this.pubblica, capo: this.g.get(this.capo)?.nome || '', gente: this.g.size, posti: this.conf.barche, stato: this.stato, vento: this.conf.vento.mean, vuota: this.vivi.length === 0 }; }
  tutti(d, tranne = -1) { for (const p of this.g.values()) if (p.su && p.n !== tranne) { this.manda(p.n, d); this.uso.fuori++; } }
  caduta(n) { const p = this.g.get(n); if (!p) return; p.su = false; p.giu = this.ora(); if (this.stato === 'attesa' && !this.vivi.length) { this.salva(); this.avvisa(this.riassunto()); return; } this.passaCapo(); this.cambio(); }
  passaCapo() { const c = this.g.get(this.capo); if (c && c.su) return; const v = this.vivi.sort((a, b) => a.dal - b.dal)[0]; if (v) this.capo = v.n; }
  via_(n, motivo) { const p = this.g.get(n); if (!p) return; this.g.delete(n); this.ultimo.delete(n); this.chiudi(n, motivo); this.passaCapo(); if (!this.g.size) this.capo = null; this.cambio(); }
  // ogni tanto: chi manca da troppo lascia il posto
  tic() { const t = this.ora(); for (const p of [...this.g.values()]) if (!p.su && t - p.giu > (this.stato === 'regata' ? 60000 : 20000)) this.via_(p.n, 'assente'); }
  // --- messaggi ---
  testo(n, m) {
    const p = this.g.get(n); if (!p || !m) return; const capo = n === this.capo;
    if (m.t === 'ping') return this.manda(n, { t: 'pong', c: m.c, s: this.ora() });
    if (m.t === 'pronto') { p.pronto = !!m.si; return this.cambio(); }
    if (m.t === 'esci') return this.via_(n, 'uscito');
    if (m.t === 'arrivo' && this.stato === 'regata' && p.corre) { this.arrivi.push({ n, tempo: +m.tempo || 0 }); this.tutti({ t: 'arrivo', n, tempo: +m.tempo || 0, posto: this.arrivi.length }); if (this.vivi.filter(q => q.corre).every(q => this.arrivi.some(a => a.n === q.n))) this.fine(); return; }
    if (m.t === 'tocco') { const u = this.stato === 'regata' && p.corre && this.arb.tocco(n, m); if (u) this.tutti(u); return; }
    if (!capo) return m.t === 'via' || m.t === 'conf' || m.t === 'caccia' || m.t === 'capo' || m.t === 'fine' ? this.manda(n, { t: 'no', perche: 'capo' }) : undefined; // da qui in poi comanda solo chi ha creato la stanza
    if (m.t === 'conf' && this.stato === 'attesa') { this.conf = confPulita({ ...this.conf, ...m.conf }); for (const q of this.g.values()) q.pronto = false; return this.cambio(); }
    if (m.t === 'via' && this.stato === 'attesa') { if (!m.forza && this.vivi.some(q => !q.pronto && q.n !== this.capo)) return this.manda(n, { t: 'no', perche: 'pronti' }); this.stato = 'regata'; this.regate++; this.seme = 1 + Math.floor(this.caso() * 99998); this.via = Math.round(this.ora() + 1000 + this.conf.conto * 1000); this.arrivi = []; this.ultimo.clear(); this.arb = new Arbitro(); for (const q of this.g.values()) { q.corre = q.su; q.pronto = false; } return this.cambio(); }
    if (m.t === 'fine' && this.stato === 'regata') return this.fine();
    if (m.t === 'caccia' && this.g.has(m.n) && m.n !== n) { this.banditi.add(this.g.get(m.n).gettone); return this.via_(m.n, 'cacciato'); }
    if (m.t === 'capo' && this.g.get(m.n)?.su) { this.capo = m.n; return this.cambio(); }
  }
  fine() { this.stato = 'attesa'; this.arb = null; this.tutti({ t: 'fine', arrivi: this.arrivi }); this.cambio(); }
  // stato di una barca: il posto lo scrive il servitore, cosi' nessuno puo' parlare per un altro
  binario(n, u8) {
    const p = this.g.get(n); if (!p || !p.corre || this.stato !== 'regata' || u8.byteLength !== BYTE) return; u8[1] = n; this.uso.msg++; this.uso.byte += u8.byteLength; this.ultimo.set(n, u8.slice()); this.tutti(u8, n);
    for (const u of this.arb.stato(testata(new DataView(u8.buffer, u8.byteOffset, BYTE)))) this.tutti(u);
  }
  // --- per riaccendersi dopo un riavvio del servitore ---
  serbo() { return { codice: this.codice, pubblica: this.pubblica, capo: this.capo, stato: this.stato, conf: this.conf, via: this.via, seme: this.seme, regate: this.regate, banditi: [...this.banditi], g: [...this.g.values()] }; }
  riprendi(s) { Object.assign(this, { codice: s.codice, pubblica: s.pubblica, capo: s.capo, stato: s.stato, conf: s.conf, via: s.via, seme: s.seme, regate: s.regate }); this.banditi = new Set(s.banditi); this.g = new Map(s.g.map(p => [p.n, { ...p, su: false, giu: this.ora() }])); if (s.stato === 'regata') this.arb = new Arbitro(); return this; }
}

export class Porto { // un solo porto per tutti: assegna i codici, tiene l'elenco pubblico, frena chi prova codici a caso
  constructor({ ora, caso, max = 200 }) { this.ora = ora; this.caso = caso; this.max = max; this.vive = new Map(); this.prove = new Map(); }
  crea(chi) { const f = this.freno(chi, 'crea', 6, 60000); if (f) return { no: 'troppi' }; for (const [c, r] of this.vive) if (this.ora() - r.visto > 6 * 3600e3) this.vive.delete(c); if (this.vive.size >= this.max) return { no: 'pieno' }; let c; do c = nuovoCodice(this.caso); while (this.vive.has(c)); this.vive.set(c, { codice: c, pubblica: false, vuota: true, visto: this.ora() }); return { codice: c }; }
  cerca(testo, chi) { if (this.freno(chi, 'codice', 10, 60000, true)) return { no: 'troppi' }; const c = codicePulito(testo); if (c && this.vive.has(c)) return { codice: c }; this.freno(chi, 'codice', 10, 60000); return { no: 'codice' }; }
  aggiorna(r) { if (r.vuota) { const v = this.vive.get(r.codice); this.vive.set(r.codice, { ...v, ...r, visto: this.ora() }); } else this.vive.set(r.codice, { ...r, visto: this.ora() }); }
  togli(c) { this.vive.delete(c); }
  elenco() { return [...this.vive.values()].filter(r => r.pubblica && !r.vuota).sort((a, b) => (a.stato === b.stato ? b.visto - a.visto : a.stato === 'attesa' ? -1 : 1)).slice(0, 50).map(({ codice, capo, gente, posti, stato, vento }) => ({ codice, capo, gente, posti, stato, vento })); }
  freno(chi, che, n, ms, solo) { const k = che + chi, t = this.ora(), v = (this.prove.get(k) || []).filter(x => t - x < ms); if (!solo && v.length < n) v.push(t); this.prove.set(k, v); if (this.prove.size > 5000) this.prove.clear(); return v.length >= n && (solo || v[v.length - 1] !== t); }
}
