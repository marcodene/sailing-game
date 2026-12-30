// Il filo fra questa pagina e la stanza: collegamento, orologio comune, ripresa dopo una caduta. Non sa niente di vela.
import { PROTOCOLLO } from './messaggi.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const RAPIDI = 8, RIPOSO = 25000; // controlli dell'orologio: otto subito, poi uno ogni 25 secondi e solo in regata
export class Filo {
  constructor(base = location.origin) { this.base = base.replace(/\/$/, ''); this.fn = {}; this.conta = { inB: 0, outB: 0, inM: 0, outM: 0 }; this.pulisci(); }
  pulisci() { this.ws = null; this.su = false; this.S = null; this.io = null; this.gettone = null; this.codice = null; this.camp = []; this.off = null; this.mira = 0; this.rtt = null; this.chiuso = true; this.prove = 0; this.tS = 0; }
  on(t, f) { (this.fn[t] ||= []).push(f); return this; }
  di(t, d) { for (const f of this.fn[t] || []) f(d); }
  // --- prima di entrare ---
  async chiedi(via, o) { let r; try { r = await fetch(this.base + via, { ...o, signal: AbortSignal.timeout(8000) }); } catch { throw new Error('rete'); } let d = null; try { d = await r.json(); } catch { } if (d?.no) throw new Error(d.no); if (!r.ok || !d) throw new Error('rete'); return d; }
  async crea({ pubblica, conf }) { return (await this.chiedi('/api/crea', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pubblica, conf }) })).codice; }
  elenco() { return this.chiedi('/api/elenco'); }
  // --- collegamento ---
  entra(codice, { nome, gettone, ricordo, ruolo, aspetto } = {}) { this.molla(); this.pulisci(); Object.assign(this, { codice, nome, ruolo, aspetto, gettone: gettone || null, ricordo: gettone ? null : ricordo || null, chiuso: false }); this.apri(); }
  apri() {
    let w; try { w = this.ws = new WebSocket(this.base.replace(/^http/, 'ws') + '/api/stanza/' + encodeURIComponent(this.codice)); } catch { return this.caduto(null, {}); } w.binaryType = 'arraybuffer'; clearTimeout(this.tA); this.tA = setTimeout(() => { if (this.ws === w && !this.su) { this.ws = null; try { w.close(); } catch { } this.caduto(w, {}); } }, 8000);
    w.onopen = () => this.manda({ t: 'entra', v: PROTOCOLLO, nome: this.nome, gettone: this.gettone, ...(this.gettone || !this.ricordo ? null : { ricordo: this.ricordo }), ruolo: this.ruolo, ...(this.aspetto ? { aspetto: this.aspetto } : null) });
    w.onmessage = e => {
      if (this.ws !== w) return; const b = typeof e.data !== 'string'; this.tS = performance.now(); this.conta.inM++; this.conta.inB += b ? e.data.byteLength : e.data.length; if (b) return this.di('stati', new Uint8Array(e.data)); if (e.data === 'pong') return; const m = JSON.parse(e.data);
      if (m.t === 'ora') return this.ora(m); if (m.t === 'no' && !this.su) this.rifiuto = m.perche;
      if (m.t === 'dentro') { clearTimeout(this.tA); const prima = this.io !== null; this.io = m.tu; this.gettone = m.gettone; this.su = true; this.prove = 0; this.rifiuto = null; this.camp.length = 0; if (this.off === null) { this.mira = this.off = m.ora - performance.now(); this.tO = performance.now(); } this.S = m; this.batti(); if (m.stato === 'regata') this.regola(); m.ripresa = prima; this.di('dentro', m); this.di('stanza', m); return; }
      if (m.t === 'stanza') { const p = this.S; this.S = m; if (m.stato === 'regata' && p?.stato !== 'regata') this.regola(); } this.di(m.t, m); };
    w.onclose = e => { if (this.ws === w) this.caduto(w, e); };
  }
  caduto(w, e) {
    const era = this.su; this.su = false; clearTimeout(this.tA); clearTimeout(this.tP); clearTimeout(this.tB); if (this.chiuso) return; const p = e.reason || this.rifiuto; if ((e.code >= 4000 && e.code !== 4002 && e.code !== 4003) || this.rifiuto) { this.chiuso = true; return this.di('fuori', p || 'codice'); }
    if (++this.prove > (this.io === null ? 1 : 12)) { this.chiuso = true; return this.di('fuori', 'rete'); } if (era || this.prove === 1) this.di('caduta'); this.tR = setTimeout(() => !this.chiuso && this.apri(), Math.min(5000, 150 * 2 ** Math.min(this.prove, 6)));
  }
  molla() { this.chiuso = true; clearTimeout(this.tA); clearTimeout(this.tP); clearTimeout(this.tB); clearTimeout(this.tR); const w = this.ws; this.ws = null; this.su = false; if (w && w.readyState < 2) { try { w.close(1000); } catch { } } }
  esci() { if (this.su) this.manda({ t: 'esci' }); const w = this.ws; this.chiuso = true; this.su = false; this.ws = null; clearTimeout(this.tP); clearTimeout(this.tB); clearTimeout(this.tR); if (w) setTimeout(() => { try { w.close(1000); } catch { } }, 300); this.S = null; }
  manda(d) { if (this.ws?.readyState !== 1) return false; const x = d instanceof Uint8Array || typeof d === 'string' ? d : JSON.stringify(d); this.conta.outM++; this.conta.outB += x.byteLength ?? x.length; this.ws.send(x); return true; }
  // fuori dalla regata basta sapere che il filo c'e': il servitore risponde nel sonno. Se per dieci secondi non torna niente si riapre
  batti() { clearTimeout(this.tB); this.tB = setTimeout(() => { if (!this.su) return; const t = performance.now(); if (t - this.tS < 20000) return this.batti(); this.manda('ping'); this.tB = setTimeout(() => { if (this.tS < t && this.su) { const w = this.ws; this.ws = null; try { w.close(); } catch { } this.caduto(w, {}); } else this.batti(); }, 10000); }, 25000); }
  // Un telefono torna da un'altra applicazione: il filo puo' essere morto senza che nessuno l'abbia detto. Si chiede, e se in due secondi e mezzo non torna niente si riapre; se si stava gia' aspettando di riprovare, si riprova adesso
  sveglia() {
    if (this.chiuso) return; if (!this.su) { if (this.ws?.readyState !== 0) { clearTimeout(this.tR); this.apri(); } return; }
    const t = performance.now(), w = this.ws; this.manda('ping'); setTimeout(() => { if (!this.su || this.ws !== w || this.tS >= t) return; this.ws = null; try { w.close(); } catch { } this.caduto(w, {}); }, 2500);
  }
  // --- orologio comune: fra gli ultimi campioni vale quello col giro piu' breve, il meno disturbato dalla rete ---
  regola() { clearTimeout(this.tP); this.camp.length = 0; let k = 0; const f = () => { this.manda({ t: 'ora', c: performance.now() }); if (++k < RAPIDI) this.tP = setTimeout(f, 130); else if (this.S?.stato === 'regata') this.tP = setTimeout(f, RIPOSO); }; f(); }
  ora(m) { const t = performance.now(), rtt = t - m.c; this.camp.push({ rtt, off: m.s + rtt / 2 - t, t }); if (this.camp.length > 16) this.camp.shift(); const v = c => c.rtt + (t - c.t) * 1e-4, b = this.camp.reduce((a, c) => (v(c) < v(a) ? c : a)); this.rtt = this.camp.slice(-5).map(c => c.rtt).sort((a, c) => a - c)[Math.min(2, this.camp.length - 1)]; this.mira = b.off; if (this.off === null || Math.abs(this.off - b.off) > 250 || (this.camp.length < RAPIDI && !this.corsa)) this.off = b.off; this.tO ??= t; }
  // corsa: la regata e' partita, da qui l'orologio si corregge al massimo di 10 ms al secondo e il tempo non salta mai
  // t: istante del fotogramma; i fotogrammi sono regolari, il momento in cui il codice gira no
  adesso(t = performance.now()) { if (this.off === null) return null; const d = clamp(t - (this.tO ?? t), 0, 200); this.tO = Math.max(t, this.tO ?? t); const e = this.mira - this.off; this.off += Math.sign(e) * Math.min(Math.abs(e), d * .01); return t + this.off; }
  esatto(via, t) { const a = this.adesso(t); return a === null || !via ? null : (a - via) * .12; }
  passo(via = this.S?.via) { const x = this.esatto(via); return x === null ? null : Math.floor(x); }
  // secondi da quando non arriva piu' niente: in regata dovrebbero arrivare notizie dieci volte al secondo
  get silenzio() { return (performance.now() - this.tS) / 1000; }
}
