// La regata del giorno vista dal servizio: una classifica e un fantasma per ruolo, per un giorno solo. Le stesse regole su Cloudflare (worker.js) e su un computer di casa (node.mjs).
// Chi arriva manda i comandi della sua regata: qui la si rifa' (js/giorno.js) e in classifica va il tempo che esce, mai quello che dice la pagina.
const FRENO = 10 * 60e3, TANTE = 15, DOPO = 20 * 60e3, PESO = 1.5e6; // al massimo quindici arrivi in dieci minuti da un indirizzo; chi e' partito prima di mezzanotte ha venti minuti per arrivare; byte di un pacco
export const TIENI = 8 * 864e5; // dopo otto giorni si butta tutto

const impronta = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('giorno ' + t)))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
export const segnoBuono = t => typeof t === 'string' && /^[0-9a-f]{32}$/.test(t); // il segno di una pagina: un numero a caso che sta nel suo browser. Qui se ne tiene solo l'impronta, e nella classifica non si vede

export class Giornata {
  // G: js/giorno.js; leggi(k), metti(k, v): la memoria che resta; rifai(pacco): rifa' la regata, di solito altrove, cosi' intanto qui si risponde
  constructor({ G, giorno, leggi, metti, ora, rifai, nome }) { Object.assign(this, { G, giorno, leggi, metti, ora, rifai, nome }); this.ip = new Map(); }
  async sveglia() { const v = await this.leggi('classifica'); this.C = new this.G.Classifica(v?.v); this.fan = v?.fan || {}; return this; } // fan: di chi e' il fantasma, per ruolo: [id, nome, tempo]
  aperta() { const o = this.ora(); return this.G.giornoDi(o) === this.giorno || this.G.giornoDi(o - DOPO) === this.giorno; }
  vista(c, chi) { const f = this.fan[c]; return { giorno: this.giorno, ...this.C.righe(c, chi), fantasma: f ? { id: f[0], nome: f[1], t: f[2] } : null }; }
  async vedi(c, segno) { return this.vista(c, segnoBuono(segno) ? await impronta(segno) : ''); }
  // chi e' gia' in classifica cambia nome
  async chiama(c, segno, nome) { const chi = segnoBuono(segno) ? await impronta(segno) : '', v = chi && this.C.sua(c, chi), n = this.nome(nome); if (v && n && v[2] !== n) { v[2] = n; await this.salva(c, chi, n); } return this.vista(c, chi); }
  async nastro(c, id) { return this.fan[c]?.[0] === id ? await this.leggi('nastro:' + c) : null; }
  frena(ip) { const o = this.ora(), L = (this.ip.get(ip) || []).filter(t => o - t < FRENO); if (this.ip.size > 5000) this.ip.clear(); this.ip.set(ip, L); if (L.length >= TANTE) return true; L.push(o); return false; }
  async arriva({ ip, segno, nome, u }) {
    if (!segnoBuono(segno) || !u || u.length > PESO) return { no: 'rotto' }; if (!this.aperta()) return { no: 'ieri' }; if (this.frena(ip)) return { no: 'troppi' };
    let p = null; try { p = this.G.apri(await this.G.allarga(u)); } catch { } if (!p) return { no: 'rotto' }; if (p.giorno !== this.giorno) return { no: 'ieri' };
    const chi = await impronta(segno), c = this.G.classe(p.s), chiamato = this.nome(nome) || '?', v = this.C.sua(c, chi); if (v && p.t !== null && p.t >= v[0]) { if (v[2] !== chiamato) { v[2] = chiamato; await this.salva(c, chi, chiamato); } return { t: p.t, posto: this.C.v[c].indexOf(v) + 1, meglio: false, ...this.vista(c, chi) }; } // non e' la sua migliore: non serve rifarla
    const r = await this.rifai(p); if (!r || r.t === null) return { no: 'diverso' }; if (r.fermo) return { no: 'fermo' };
    const q = this.C.prendi(c, chi, chiamato, r.t, this.ora()); if (q.primo && r.nastro) { this.fan[c] = [chi.slice(0, 8) + Math.round(r.t * 1000).toString(36), chiamato, r.t, chi]; await this.metti('nastro:' + c, r.nastro); } await this.salva(c, chi, chiamato); return { t: r.t, ...q, ...this.vista(c, chi) };
  }
  async salva(c, chi, nome) { const f = this.fan[c]; if (f && f[3] === chi) f[1] = nome; await this.metti('classifica', { v: this.C.v, fan: this.fan }); }
}
