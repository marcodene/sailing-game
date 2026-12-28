// Il gioco su Cloudflare: le pagine sono file statici (dist/), le stanze sono Durable Objects. Uno per stanza e uno solo per il porto (codici ed elenco). Le regole stanno in js/rete/stanza.js.
// Piano gratuito: 100.000 richieste al giorno, 20 messaggi in arrivo contano come una, quelli in uscita niente. Una stanza ferma dorme e non costa: niente timer, solo una sveglia quando serve.
import { DurableObject } from 'cloudflare:workers';
import { Stanza, Porto, nomePulito } from '../js/rete/stanza.js';
import { Giornata, TIENI } from './giornata.js';
import { giornoDi } from '../js/giorni.js';
const caso = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296, ora = () => Date.now(), J = (d, s = 200) => Response.json(d, { status: s, headers: { 'cache-control': 'no-store' } });
const vicino = g => Math.abs(Date.parse(g + 'T12:00:00Z') - ora()) < 40 * 3600e3, scritto = t => { try { return decodeURIComponent(t || ''); } catch { return ''; } }; // un giorno lontano da oggi non sveglia nessuno
const rifiuto = perche => { const [a, b] = Object.values(new WebSocketPair()); b.accept(); b.send(JSON.stringify({ t: 'no', perche })); b.close(4001, perche); return new Response(null, { status: 101, webSocket: a }); };

export class PortoDO extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.p = new Porto({ ora, caso }); ctx.blockConcurrencyWhile(async () => { const v = await ctx.storage.get('vive'); if (v) this.p.vive = new Map(v); }); }
  async salva() { await this.ctx.storage.put('vive', [...this.p.vive]); }
  async crea(chi) { const c = this.p.crea(chi); if (c.codice) await this.salva(); return c; }
  cerca(t, chi) { return this.p.cerca(t, chi); }
  async aggiorna(r) { this.p.aggiorna(r); await this.salva(); }
  async togli(c) { this.p.togli(c); await this.salva(); }
  elenco() { return this.p.elenco(); }
}

export class StanzaDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.fili = new Map(); this.S = null; ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // chi aspetta nella stanza fa sapere che c'e' senza svegliarla
    ctx.blockConcurrencyWhile(async () => { const s = await ctx.storage.get('stanza'); if (!s) return; this.S = this.nuova(s).riprendi(s); for (const w of ctx.getWebSockets()) { const a = w.deserializeAttachment(), p = a && this.S.g.get(a.n); if (p) { p.su = true; p.giu = 0; this.fili.set(a.n, w); } } }); // dopo un sonno si ritrovano i collegamenti ancora aperti
  }
  nuova({ codice, pubblica, conf }) {
    return new Stanza({ codice, pubblica, conf, ora, caso, avvisa: r => this.ctx.waitUntil(this.env.PORTO.getByName('porto').aggiorna(r)), salva: () => this.ctx.waitUntil(this.salva()),
      manda: (n, d) => { try { this.fili.get(n)?.send(d instanceof Uint8Array ? d : JSON.stringify(d)); } catch { } },
      chiudi: (n, m) => { const w = this.fili.get(n); this.fili.delete(n); try { w?.serializeAttachment(null); w?.close(4000, m); } catch { } } });
  }
  async salva() { if (!this.S) return; const t = this.S.prossimo(), P = [this.ctx.storage.put('stanza', this.S.serbo())]; if (t !== this.sveglia) { this.sveglia = t; P.push(t ? this.ctx.storage.setAlarm(t) : this.ctx.storage.deleteAlarm()); } await Promise.all(P); }
  async apri(o) { this.S = this.nuova(o); await this.salva(); }
  async fetch() { if (!this.S) return rifiuto('codice'); const [c, s] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(s); s.serializeAttachment({ n: -1 }); return new Response(null, { status: 101, webSocket: c }); }
  webSocketMessage(w, d) {
    const a = w.deserializeAttachment(), S = this.S; if (!a || !S) return; const chiudi = (k, m) => { w.serializeAttachment(null); w.close(k, m); };
    if (a.n >= 0) { if (!S.frena(a.n)) { this.fili.delete(a.n); S.caduta(a.n); return chiudi(4003, 'troppi'); } if (typeof d !== 'string') return S.binario(a.n, new Uint8Array(d)); }
    if (typeof d !== 'string' || d.length > 8000) return; let m; try { m = JSON.parse(d); } catch { return; } if (a.n >= 0) return S.testo(a.n, m); if (m?.t !== 'entra') return;
    const n = S.entra(m, n => { w.serializeAttachment({ n }); this.fili.set(n, w); }); if (typeof n !== 'number') { w.send(JSON.stringify({ t: 'no', perche: n.no })); chiudi(4001, n.no); }
  }
  // chi chiude aspetta la risposta: senza, la sua pagina resterebbe appesa
  webSocketClose(w, codice) { try { w.close(codice >= 1000 && codice < 5000 && ![1004, 1005, 1006].includes(codice) ? codice : 1000, 'ciao'); } catch { } const a = w.deserializeAttachment(); if (a && a.n >= 0 && this.fili.get(a.n) === w) { this.fili.delete(a.n); this.S?.caduta(a.n); } }
  webSocketError(w) { this.webSocketClose(w); }
  async alarm() { this.sveglia = null; if (!this.S) return; if (this.S.tic()) { const c = this.S.codice; this.S = null; await this.env.PORTO.getByName('porto').togli(c); await this.ctx.storage.deleteAll(); return; } await this.salva(); }
}

// La regata del giorno. Un oggetto per giorno tiene classifica e fantasmi; altri sei rifanno le regate, che costano qualche secondo di calcolo: chi guarda la classifica intanto non aspetta. La fisica si carica solo qui, la prima volta che serve
export class GiornoDO extends DurableObject {
  async pronta(giorno) { return this.g ||= (async () => { const G = await import('../js/giorno.js'), S = this.ctx.storage; if (!await S.getAlarm()) await S.setAlarm(ora() + TIENI); return new Giornata({ G, giorno, ora, nome: nomePulito, leggi: k => S.get(k), metti: (k, v) => S.put(k, v), rifai: p => this.env.GIORNI.getByName('prova' + Math.floor(caso() * 6), { locationHint: 'weur' }).rifai(p) }).sveglia(); })(); }
  async vedi(giorno, c, segno) { return (await this.pronta(giorno)).vedi(c, segno); }
  async chiama(giorno, c, segno, nome) { return (await this.pronta(giorno)).chiama(c, segno, nome); }
  async nastro(giorno, c, id) { return (await this.pronta(giorno)).nastro(c, id); }
  async arriva(giorno, a) { return (await this.pronta(giorno)).arriva(a); }
  async rifai(p) { const { t, fermo, nastro } = await (await import('../js/giorno.js')).rifai(p); return { t, fermo, nastro }; }
  async alarm() { this.g = null; await this.ctx.storage.deleteAll(); }
}

let ultimo = { t: 0, d: [] }; // l'elenco vale tre secondi: chi lo guarda non sveglia il porto ogni volta
export default {
  async fetch(req, env) {
    const U = new URL(req.url), chi = req.headers.get('cf-connecting-ip') || 'locale', da = req.headers.get('origin'); let mio = !da; try { mio ||= new URL(da).host === U.host; } catch { } if (!mio) return new Response('origine', { status: 403 }); // solo dalla nostra pagina
    const porto = env.PORTO.getByName('porto'), k = U.pathname.match(/^\/api\/stanza\/([^/]{1,24})$/);
    if (U.pathname === '/api/elenco') { if (ora() - ultimo.t > 3000) ultimo = { d: await porto.elenco(), t: ora() }; return J(ultimo.d); }
    if (U.pathname === '/api/crea' && req.method === 'POST') { let m = {}; try { m = JSON.parse((await req.text()).slice(0, 4000)) || {}; } catch { } const c = await porto.crea(chi); if (c.no) return J(c, 429); await env.STANZE.getByName(c.codice, { locationHint: 'weur' }).apri({ codice: c.codice, pubblica: !!m.pubblica, conf: m.conf }); return J(c); }
    if (k && req.headers.get('upgrade') === 'websocket') { const c = await porto.cerca(decodeURIComponent(k[1]), chi); return c.no ? rifiuto(c.no) : env.STANZE.getByName(c.codice, { locationHint: 'weur' }).fetch(req); }
    const g = U.pathname.match(/^\/api\/giorno\/(oggi|\d{4}-\d\d-\d\d)\/(timoniere|prodiere|due)(?:\/([\w-]{1,40}))?$/); if (g) { // /api/giorno/oggi/timoniere: classifica (GET) o arrivo (POST, con la data); con in fondo il nome di un fantasma, il suo nastro. Che giorno e' lo dice il servizio: l'orologio di chi gioca puo' essere sbagliato
      const [, q, c, id] = g, giorno = q === 'oggi' ? giornoDi(ora()) : q, segno = req.headers.get('x-segno'), D = env.GIORNI.getByName(giorno, { locationHint: 'weur' }); if (!vicino(giorno)) return J({ no: 'ieri' }, 404);
      if (id === 'nome') return req.method === 'POST' ? J(await D.chiama(giorno, c, segno, scritto(req.headers.get('x-nome')))) : J({ no: 'niente' }, 404);
      if (id) { const n = await D.nastro(giorno, c, id); return n ? new Response(n, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'private, max-age=86400' } }) : J({ no: 'niente' }, 404); }
      if (req.method !== 'POST') return J(await D.vedi(giorno, c, segno)); if (+(req.headers.get('content-length') || 0) > 2e6) return J({ no: 'rotto' }, 413);
      return J(await D.arriva(giorno, { ip: chi, segno, nome: scritto(req.headers.get('x-nome')), u: new Uint8Array(await req.arrayBuffer()) }));
    }
    return new Response('non c’è', { status: 404 });
  },
};
