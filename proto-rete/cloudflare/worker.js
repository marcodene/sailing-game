// Le stesse stanze di ../stanza.js dentro Cloudflare: un Durable Object per stanza e uno solo per il porto (codici ed elenco). Nessun altro servizio.
import { DurableObject } from 'cloudflare:workers';
import { Stanza, Porto } from '../stanza.js';
const caso = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296, ora = () => Date.now(), J = (d, s = 200) => Response.json(d, { status: s }), CHIUSI = m => ({ cacciato: 4000, uscito: 4000, doppio: 4000, assente: 4000 })[m] || 4001;

export class PortoDO extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.p = new Porto({ ora, caso }); ctx.blockConcurrencyWhile(async () => { const v = await ctx.storage.get('vive'); if (v) this.p.vive = new Map(v); }); }
  salva() { return this.ctx.storage.put('vive', [...this.p.vive]); }
  async crea(chi) { const c = this.p.crea(chi); if (c.codice) await this.salva(); return c; } cerca(t, chi) { return this.p.cerca(t, chi); } async aggiorna(r) { this.p.aggiorna(r); await this.salva(); } async togli(c) { this.p.togli(c); await this.salva(); } elenco() { return this.p.elenco(); }
}
export class StanzaDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.fili = new Map(); this.secchi = new Map(); this.S = null; ctx.blockConcurrencyWhile(async () => { const s = await ctx.storage.get('stanza'); if (!s) return; this.S = this.nuova(s).riprendi(s); for (const w of ctx.getWebSockets()) { const a = w.deserializeAttachment(), p = a && this.S.g.get(a.n); if (p) { p.su = true; this.fili.set(a.n, w); } } }); // dopo un sonno o un aggiornamento si ritrovano i collegamenti ancora aperti
  }
  nuova({ codice, pubblica, conf }) { return new Stanza({ codice, pubblica, conf, ora, caso, manda: (n, d) => { const w = this.fili.get(n); try { w?.send(d instanceof Uint8Array ? d : JSON.stringify(d)); } catch { } }, chiudi: (n, m) => { const w = this.fili.get(n); this.fili.delete(n); try { w?.serializeAttachment(null); w?.close(CHIUSI(m), m); } catch { } }, avvisa: r => this.ctx.waitUntil(this.env.PORTO.getByName('porto').aggiorna(r)), salva: () => this.ctx.waitUntil(this.ctx.storage.put('stanza', this.S.serbo())) }); }
  async apri(o) { this.S = this.nuova(o); await this.ctx.storage.put('stanza', this.S.serbo()); await this.ctx.storage.setAlarm(ora() + 60000); }
  async fetch() { if (!this.S) return new Response('codice', { status: 404 }); const [c, s] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(s); s.serializeAttachment({ n: -1 }); return new Response(null, { status: 101, webSocket: c }); }
  webSocketMessage(w, d) {
    const a = w.deserializeAttachment(); if (!a) return; const t = ora(), f = this.secchi.get(a.n) || { b: 120, t }; f.b = Math.min(120, f.b + (t - f.t) * .06) - 1; f.t = t; this.secchi.set(a.n, f); if (f.b < 0) { this.secchi.delete(a.n); this.webSocketClose(w); w.serializeAttachment(null); return w.close(4003, 'troppi'); } // al piu' 60 messaggi al secondo a testa. Il conto sta qui: l'oggetto WebSocket non e' sempre lo stesso da un messaggio all'altro
    if (typeof d !== 'string') { if (a.n >= 0) this.S.binario(a.n, new Uint8Array(d)); return; } if (d.length > 4000) return; let m; try { m = JSON.parse(d); } catch { return; }
    if (a.n >= 0) return this.S.testo(a.n, m); if (m.t !== 'entra') return; const v = this.S.manda, q = []; this.S.manda = (n, x) => q.push([n, x]); const n = this.S.entra(m); this.S.manda = v; if (typeof n !== 'number') { w.send(JSON.stringify({ t: 'no', perche: n.no })); w.close(4001, n.no); return; } w.serializeAttachment({ n }); this.fili.set(n, w); for (const [k, x] of q) v(k, x);
  }
  webSocketClose(w) { const a = w.deserializeAttachment(); if (a && a.n >= 0 && this.fili.get(a.n) === w) { this.fili.delete(a.n); this.S.caduta(a.n); } } webSocketError(w) { this.webSocketClose(w); }
  async alarm() { this.S.tic(); if (!this.S.g.size) { await this.env.PORTO.getByName('porto').togli(this.S.codice); await this.ctx.storage.deleteAll(); this.S = null; return; } await this.ctx.storage.setAlarm(ora() + 20000); }
}
export default {
  async fetch(req, env) {
    const U = new URL(req.url), chi = req.headers.get('cf-connecting-ip') || 'locale', porto = env.PORTO.getByName('porto'), da = req.headers.get('origin'); if (da && new URL(da).host !== U.host && !/^http:\/\/(127\.0\.0\.1|localhost)(:|$)/.test(da)) return new Response('origine', { status: 403 }); // solo dalla nostra pagina
    if (U.pathname === '/api/elenco') return J(await porto.elenco());
    if (U.pathname === '/api/crea' && req.method === 'POST') { let m = {}; try { m = JSON.parse((await req.text()).slice(0, 4000)); } catch { } const c = await porto.crea(chi); if (c.no) return J(c, 429); await env.STANZE.getByName(c.codice, { locationHint: 'weur' }).apri({ codice: c.codice, pubblica: !!m.pubblica, conf: m.conf }); return J(c); }
    const k = U.pathname.match(/^\/api\/stanza\/([^/]{1,12})$/); if (k && req.headers.get('upgrade') === 'websocket') { const c = await porto.cerca(decodeURIComponent(k[1]), chi); if (c.no) { const [a, b] = Object.values(new WebSocketPair()); b.accept(); b.send(JSON.stringify({ t: 'no', perche: c.no })); b.close(4001, c.no); return new Response(null, { status: 101, webSocket: a }); } return env.STANZE.getByName(c.codice, { locationHint: 'weur' }).fetch(req); }
    return new Response('non c’è', { status: 404 });
  },
};
