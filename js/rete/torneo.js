// Un torneo: piu' prove nella stessa stanza e una classifica sola, per equipaggi. Solo regole, come stanza.js che lo usa: chi e' iscritto, com'e' finita ogni prova, chi torna dopo aver perso il posto, quando si chiude. I punti li fa js/punti.js, uguali nel servitore e nelle pagine.
// Un equipaggio e' una barca. n: il numero della barca, sempre quello; nomi: come sta scritto in classifica; l: la livrea; gente: una o due persone, col gettone che da qui non esce mai. Le barche del computer (ai) non hanno gente.
import { classifica } from '../punti.js';
export const PROVE = 8, ISCRITTI = 12; // quante prove al massimo, e quanti equipaggi contando anche chi se n'e' andato
export const TIENE = 600000, PAUSA = 3 * 3600000; // ms: quanto si tiene la barca a chi ha perso il filo, e quanto resta aperta una stanza ferma col torneo a meta'
const LIVREE = 6; // quante ce ne sono in js/flotta.js per le barche in rete

export class Torneo {
  // s: un torneo nuovo { n: quante prove, capo: chi l'ha aperto }, oppure quello messo da parte
  constructor(s) { Object.assign(this, { n: 1, capo: null, eq: [], prove: [], finito: false }, s); }
  di(n) { return this.eq.find(e => e.n === n); }
  // la persona che risponde a f, col suo equipaggio: [equipaggio, persona]
  membro(f) { for (const e of this.eq) for (const p of e.gente) if (f(p)) return [e, p]; return null; }
  // i numeri gia' presi, di barche e di persone: chi arriva dopo non deve ritrovarsi quello di un altro
  get numeri() { return this.eq.flatMap(e => [e.n, ...e.gente.map(p => p.n)]); }
  get nomi() { return this.eq.flatMap(e => [...e.nomi, ...e.gente.map(p => p.nome)]); }
  // Alla partenza: ogni barca trova il suo equipaggio, chi corre per la prima volta si iscrive. gente: tutte le persone della stanza. Torna true se la classifica ha qualcosa di nuovo
  iscrivi(barche, gente) {
    let nuovo = false; const L = barche.map(b => {
      let e = this.di(b.n); if (!e) { this.eq.push(e = { n: b.n, nomi: b.ai ? [b.nome] : [], l: -1, gente: [], fino: 0, ...(b.ai ? { ai: true } : null) }); nuovo = true; } e.fino = 0;
      const suoi = gente.filter(p => p.barca === b.n && !b.ai).sort((p, q) => (b.eq?.indexOf(p.n) ?? 0) - (b.eq?.indexOf(q.n) ?? 0)); for (const p of suoi) { const x = e.gente.find(x => x.n === p.n); if (x) x.ruolo = p.ruolo; else { e.gente.push({ n: p.n, nome: p.nome, gettone: p.gettone, ruolo: p.ruolo }); e.nomi.push(p.nome); nuovo = true; } } b.nome = e.nomi.join(' + '); return e;
    });
    // ognuno tiene la sua livrea; chi non ce l'ha, o l'ha uguale a uno che corre adesso, ne prende una libera, se si puo' mai vista in questo torneo
    const usate = new Set(), senza = []; for (const e of L) if (e.l < 0 || usate.has(e.l)) senza.push(e); else usate.add(e.l); for (const e of senza) { const libere = Array.from({ length: LIVREE }, (_, i) => i).filter(i => !usate.has(i)); e.l = libere.find(i => !this.eq.some(x => x !== e && x.l === i)) ?? libere[0]; usate.add(e.l); nuovo = true; } barche.forEach((b, i) => { b.livrea = L[i].l; }); return nuovo;
  }
  // La prova e' finita. arrivi: [{ n, tempo }] in ordine; senza: [[n, sigla]]. Vale se almeno una barca e' arrivata (regole 35 e 90.3 a), altrimenti si rifa'
  segna(arrivi, senza) {
    if (!arrivi.length) return false; const A = []; for (const [i, a] of arrivi.entries()) { const p = arrivi[i - 1]; if (p && a.tempo !== null && a.tempo === p.tempo) { if (!Array.isArray(A.at(-1))) A.push([A.pop()]); A.at(-1).push(a.n); } else A.push(a.n); }
    this.prove.push({ arrivi: A, sigle: Object.fromEntries(senza) }); this.finito = this.prove.length >= this.n; return true;
  }
  // Le prove si possono solo togliere, mai sotto quelle gia' corse: chiederne tante quante se ne sono corse chiude il torneo
  accorcia(n) { this.n = Math.max(this.prove.length, 1, Math.min(this.n, n)); this.finito = this.prove.length >= this.n; return this.n; }
  // Una persona ha perso il posto nella stanza. Chi ha perso il filo ritrova la barca libera per un po', chi e' uscito o e' stato mandato via no. In classifica resta comunque
  via(p, perso, ora) { const e = this.membro(x => x.n === p.n)?.[0]; if (e) e.fino = perso ? ora + TIENE : e.fino; if (!perso && this.capo === p.n) this.capo = null; }
  tenute(ora) { return this.eq.filter(e => e.fino > ora).map(e => e.n); }
  // quello che si puo' far vedere a tutti: gli equipaggi e le prove, come le vuole js/punti.js
  tabella() { return { n: this.n, finito: this.finito, eq: this.eq.map(({ n, nomi, l, ai }) => ({ n, nomi, l, ...(ai ? { ai } : null) })), prove: this.prove }; }
}
// la classifica di una tabella
export const graduatoria = t => classifica(t.eq.map(e => e.n), t.prove);
