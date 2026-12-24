// Lato giocatore: collegamento, orologio comune, ripresa dopo una caduta. Non sa niente di vela.
import { PROTOCOLLO } from './messaggi.js';
export class Rete {
  constructor(base) { this.base = base.replace(/\/$/, ''); this.ws = null; this.su = false; this.fn = {}; this.S = null; this.io = null; this.gettone = null; this.codice = null; this.camp = []; this.off = null; this.rtt = null; this.conta = { inB: 0, outB: 0, inM: 0, outM: 0 }; this.chiuso = true; this.prove = 0; }
  on(t, f) { (this.fn[t] ||= []).push(f); return this; } di(t, d) { for (const f of this.fn[t] || []) f(d); }
  async crea({ pubblica, conf }) { const r = await fetch(this.base + '/api/crea', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pubblica, conf }) }), d = await r.json(); if (d.no) throw new Error(d.no); return d.codice; }
  async elenco() { return (await fetch(this.base + '/api/elenco')).json(); }
  entra(codice, nome, gettone) { this.codice = codice; this.nome = nome; if (gettone) this.gettone = gettone; this.chiuso = false; this.apri(); }
  apri() {
    const w = this.ws = new WebSocket(this.base.replace(/^http/, 'ws') + '/api/stanza/' + encodeURIComponent(this.codice)); w.binaryType = 'arraybuffer';
    w.onopen = () => { this.manda({ t: 'entra', v: PROTOCOLLO, nome: this.nome, gettone: this.gettone }); this.camp.length = 0; for (let i = 0; i < 8; i++) setTimeout(() => this.ping(), i * 120); };
    w.onmessage = e => { const b = typeof e.data !== 'string'; this.conta.inM++; this.conta.inB += b ? e.data.byteLength : e.data.length; if (b) return this.di('stato', new Uint8Array(e.data)); const m = JSON.parse(e.data); if (m.t === 'pong') return this.pong(m); if (m.t === 'dentro') { this.io = m.tu; this.gettone = m.gettone; this.su = true; this.prove = 0; this.S = m; this.di('dentro', m); this.di('stanza', m); return; } if (m.t === 'stanza') this.S = m; this.di(m.t, m); };
    w.onclose = e => { if (this.ws !== w) return; this.su = false; clearTimeout(this.tP); if (this.chiuso || (e.code >= 4000 && e.code !== 4002)) { this.chiuso = true; this.di('fuori', e.reason || ''); return; } this.di('caduta', ++this.prove); if (this.prove > 14) { this.chiuso = true; this.di('fuori', 'rete'); return; } setTimeout(() => !this.chiuso && this.apri(), Math.min(5000, 250 * 2 ** Math.min(this.prove, 5))); };
  }
  esci() { this.chiuso = true; this.manda({ t: 'esci' }); }
  manda(d) { if (this.ws?.readyState !== 1) return false; const x = d instanceof ArrayBuffer ? d : JSON.stringify(d); this.conta.outM++; this.conta.outB += x.byteLength ?? x.length; this.ws.send(x); return true; }
  // --- orologio comune: fra gli ultimi campioni vale quello col giro piu' breve, il meno disturbato dalla rete ---
  ping() { clearTimeout(this.tP); this.manda({ t: 'ping', c: performance.now() }); this.tP = setTimeout(() => this.ping(), 2000); }
  pong(m) { const t = performance.now(), rtt = t - m.c; this.camp.push({ rtt, off: m.s + rtt / 2 - t, t }); if (this.camp.length > 24) this.camp.shift(); const b = this.camp.reduce((a, c) => (c.rtt < a.rtt ? c : a)); this.rtt = this.camp.slice(-5).map(c => c.rtt).sort((a, c) => a - c)[Math.min(2, this.camp.length - 1)]; this.mira = b.off; if (this.off === null || Math.abs(this.off - b.off) > 250 || this.camp.length < 9) this.off = b.off; this.tO ??= t; }
  adesso() { const t = performance.now(); if (this.off === null) return null; const d = Math.min(200, t - (this.tO ?? t)); this.tO = t; const e = this.mira - this.off; this.off += Math.sign(e) * Math.min(Math.abs(e), d * .01); return t + this.off; } // si corregge al massimo di 10 ms al secondo: il tempo non salta mai
  passo() { const a = this.adesso(); return a === null || !this.S?.via ? null : Math.floor((a - this.S.via) * .12); }
}
