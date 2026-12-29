// Una pagina del gioco senza browser: gli schermi veri (js/rete/schermi.js), il filo vero (filo.js), il foglio delle sfide e la classifica veri, sopra un DOM finto, un orologio finto e una rete finta. Di main.js c'e' solo quello che gli schermi vedono: stato, menu, pausa, fine.
// Tante pagine nello stesso processo: prima di far girare il codice di una si mettono al loro posto i suoi document, location, WebSocket, setTimeout. Cosi' una stanza intera, con tutto quello che puo' andare storto, si prova in pochi secondi ed e' sempre uguale.
import fs from 'node:fs';
import { Stanza, Porto } from '../../js/rete/stanza.js'; import { accendi } from '../../js/rete/schermi.js'; import { SfideUI } from '../../js/sfideui.js'; import { opzioniDuo } from '../../js/duo.js'; import { PRESETS } from '../../js/wind.js';

// ---------- il DOM: quel tanto che basta agli schermi ----------
const VUOTI = new Set(['br', 'img', 'input', 'meta', 'link', 'path', 'circle', 'stop', 'source']);
export class Nodo {
  constructor(tag) { Object.assign(this, { tag, figli: [], padre: null, hidden: false, className: '', id: '', dataset: {}, attr: {}, disabled: false, value: '', scrollTop: 0, offsetWidth: 0, sente: {}, style: { setProperty() { } } }); }
  get tagName() { return this.tag.toUpperCase(); } get children() { return this.figli.filter(f => f instanceof Nodo); } get childElementCount() { return this.children.length; } get firstElementChild() { return this.children[0] || null; } get lastElementChild() { return this.children.at(-1) || null; } get firstChild() { return this.figli[0] ?? null; } get lastChild() { return this.figli.at(-1) ?? null; } get parentElement() { return this.padre; } get nextElementSibling() { const L = this.padre?.children || []; return L[L.indexOf(this) + 1] || null; } get isConnected() { let e = this; while (e.padre) e = e.padre; return e.tag === 'html'; }
  get classi() { return this.className.split(/\s+/).filter(Boolean); }
  get classList() { const e = this, metti = L => { e.className = [...new Set(L)].join(' '); }; return { contains: c => e.classi.includes(c), add: (...c) => metti([...e.classi, ...c]), remove: (...c) => metti(e.classi.filter(k => !c.includes(k))), toggle: (c, si = !e.classi.includes(c)) => { metti(si ? [...e.classi, c] : e.classi.filter(k => k !== c)); return si; } }; }
  get textContent() { return this.figli.map(f => (f instanceof Nodo ? f.textContent : f)).join(''); } set textContent(t) { this.replaceChildren(...(t === '' || t == null ? [] : [String(t)])); }
  set innerHTML(t) { this.replaceChildren(...leggiHtml(t)); }
  insertAdjacentHTML(dove, t) { const L = leggiHtml(t); if (dove === 'afterbegin') this.prepend(...L); else if (dove === 'beforeend') this.append(...L); else if (dove === 'beforebegin') this.before(...L); else this.after(...L); }
  inserisci(prima, L) { for (const x of L) { const n = x instanceof Nodo; if (n) x.remove(); this.figli.splice(prima ? this.figli.indexOf(prima) : this.figli.length, 0, n ? x : String(x)); if (n) x.padre = this; } }
  append(...L) { this.inserisci(null, L); } prepend(...L) { this.inserisci(this.figli[0], L); } before(...L) { this.padre.inserisci(this, L); } after(...L) { const F = this.padre.figli; this.padre.inserisci(F[F.indexOf(this) + 1], L); }
  replaceChildren(...L) { for (const f of this.children) f.padre = null; this.figli = []; this.append(...L); } remove() { const F = this.padre?.figli; if (F) F.splice(F.indexOf(this), 1); this.padre = null; }
  contains(e) { for (; e; e = e.padre) if (e === this) return true; return false; } closest(s) { let e = this; while (e && !e.matches(s)) e = e.padre; return e; }
  setAttribute(k, v) { if (k === 'class') this.className = v; else if (k === 'id') this.id = v; else if (k === 'hidden') this.hidden = true; else if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v); else this.attr[k] = String(v); } getAttribute(k) { return k === 'class' ? this.className : k.startsWith('data-') ? this.dataset[k.slice(5)] ?? null : this.attr[k] ?? null; }
  // selettori semplici: tag, #id, .classe, [data-x=y], uno dentro l'altro, a elenco
  matches(s) { return s.split(',').some(q => { const P = q.trim().split(/\s+/), va = (e, p) => (p.match(/^[a-z0-9]+|#[\w-]+|\.[\w-]+|\[[^\]]+\]/gi) || []).every(c => (c[0] === '#' ? e.id === c.slice(1) : c[0] === '.' ? e.classi.includes(c.slice(1)) : c[0] === '[' ? (([k, v]) => { const a = e.getAttribute(k); return v === undefined ? a !== null : a === v.replace(/^"|"$/g, ''); })(c.slice(1, -1).split('=')) : e.tag === c.toLowerCase())); let i = P.length - 1, e = this; if (!va(e, P[i])) return false; for (i--, e = e.padre; i >= 0; i--) { while (e && !va(e, P[i])) e = e.padre; if (!e) return false; e = e.padre; } return true; }); }
  querySelectorAll(s) { const O = [], giro = e => { for (const f of e.children) { if (f.matches(s)) O.push(f); giro(f); } }; giro(this); return O; } querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  addEventListener(t, f) { (this.sente[t] ||= []).push(f); } removeEventListener() { } dispara(t, e = {}) { e = { type: t, target: this, currentTarget: this, detail: 1, preventDefault() { }, stopPropagation() { }, ...e }; this['on' + t]?.(e); for (const f of this.sente[t] || []) f(e); }
  click() { if (!this.disabled) this.dispara('click'); } focus() { let r = this; while (r.padre) r = r.padre; r.fuoco = this; } blur() { } select() { } getBoundingClientRect() { return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }; }
  get visibile() { let e = this; for (; e; e = e.padre) { if (e.hidden) return false; if (e.tag === 'html') return true; } return false; }
}
function leggiHtml(t) {
  const R = [], pila = [], metti = x => { const p = pila.at(-1); if (p) p.append(x); else R.push(x); }; for (const [, chiude, tag, attr, testo] of t.replace(/<!--[^]*?-->|<script[^]*?<\/script>|<!doctype[^>]*>/gi, '').matchAll(/<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|[^>"])*)>|([^<]+)/g)) {
    if (testo !== undefined) { if (testo.trim()) metti(testo); continue; } const k = tag.toLowerCase(); if (chiude) { while (pila.length && pila.pop().tag !== k); continue; } const e = new Nodo(k); for (const [, a, v] of attr.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) e.setAttribute(a, v ?? ''); metti(e); if (!VUOTI.has(k) && !/\/\s*$/.test(attr)) pila.push(e); } return R;
}
const CORPO = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8').match(/<body[^>]*>([^]*)<\/body>/)[1];

// ---------- chi sta girando adesso: i nomi globali puntano alla sua pagina ----------
let Q = null; const vere = { setTimeout, clearTimeout };
for (const k of ['document', 'location', 'history', 'sessionStorage', 'localStorage', 'innerWidth', 'innerHeight', 'navigator', 'WebSocket', 'fetch', 'Worker', 'ResizeObserver', 'performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'addEventListener']) { const prima = globalThis[k]; Object.defineProperty(globalThis, k, { configurable: true, get: () => (Q ? Q.W[k] : prima) }); }
const magazzino = (M = new Map()) => ({ M, getItem: k => M.get(k) ?? null, setItem: (k, v) => { M.set(k, String(v)); }, removeItem: k => { M.delete(k); } });

// ---------- il mondo: un orologio, i fili, il servitore ----------
export class Mondo {
  constructor(o = {}) { this.o = { ritardo: 60, tremolio: 8, ...o }; this.T = 0; this.k = 0; this.H = []; this.s = o.seme || 1; this.pagine = []; this.guai = []; this.via = 1e7; this.spento = 0; this.serbi = new Map(); this.stanze = new Map(); this.porto = new Porto({ ora: () => this.ora(), caso: () => this.caso() }); this.ogni(1000, () => this.tic()); }
  ora() { return this.via + this.T; }
  caso() { let t = this.s = (this.s + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  // cose da fare a un certo momento: un mucchio in ordine di tempo. p: la pagina di chi e', se e' sua; calmo: dopo si lasciano finire le promesse
  dopo(ms, f, p = null, calmo = false) { const e = { t: this.T + Math.max(0, ms || 0), k: this.k++, f, p, vita: p?.vita, calmo }, H = this.H; let i = H.push(e) - 1; while (i) { const j = (i - 1) >> 1; if (H[j].t < e.t || (H[j].t === e.t && H[j].k < e.k)) break; H[i] = H[j]; i = j; } H[i] = e; return e; }
  prossimo() { const H = this.H, e = H[0], u = H.pop(), n = H.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; const m = (a, b) => a.t < b.t || (a.t === b.t && a.k < b.k); if (c + 1 < n && m(H[c + 1], H[c])) c++; if (!m(H[c], u)) break; H[i] = H[c]; i = c; } H[i] = u; } return e; }
  ogni(ms, f, p = null, calmo) { const x = { f, vivo: true }, g = () => { if (!x.vivo) return; f(); x.e = this.dopo(ms, g, p, calmo); }; x.e = this.dopo(ms, g, p, calmo); return x; }
  ferma(x) { if (!x) return; if ('vivo' in x) { x.vivo = false; x = x.e; } if (x) x.f = null; }
  async avanti(ms) { const fine = this.T + ms; while (this.H.length && this.H[0].t <= fine) { const e = this.prossimo(); this.T = Math.max(this.T, e.t); if (!e.f || (e.p && (!e.p.viva || e.p.vita !== e.vita))) continue; await this.fai(e.p, e.f, e.calmo); } this.T = fine; }
  async fai(p, f, calmo = true) { Q = p; try { f(); if (calmo) for (let i = 0; i < 14; i++) await null; } catch (e) { this.guai.push((p ? p.nome + ': ' : 'servitore: ') + (e.stack || e).split('\n').slice(0, 4).join(' ')); } Q = null; }
  // --- il servitore, come server/node.mjs. Quello che le stanze mettono da parte resta anche se si spegne
  apri(codice, pubblica, conf, serbo) {
    const fili = new Map(), S = new Stanza({ codice, pubblica, conf, ora: () => this.ora(), caso: () => this.caso(), avvisa: r => this.porto.aggiorna(r), salva: () => { this.serbi.set(codice, JSON.stringify(S.serbo())); }, manda: (n, d) => { const w = fili.get(n); if (w?.aperto) this.scende(w, d instanceof Uint8Array ? d.slice().buffer : JSON.stringify(d)); }, chiudi: (n, m) => { const w = fili.get(n); fili.delete(n); if (w) { w.n = -1; this.chiude(w, 4000, m); } } }); S.fili = fili; if (serbo) { S.riprendi(serbo); this.porto.vive.set(codice, { ...S.riassunto(), visto: this.ora() }); } this.stanze.set(codice, S); this.suStanza?.(S); return S; }
  tic() { if (this.spento > this.T) return; for (const [c, S] of this.stanze) { const t = S.prossimo(); if (t && this.ora() >= t - 1000 && S.tic()) { this.stanze.delete(c); this.serbi.delete(c); this.porto.togli(c); this.buttate = (this.buttate || 0) + 1; } } }
  // si spegne di colpo e si riaccende: i fili cadono tutti
  riavvia(ms = 1500) { this.spento = this.T + ms; for (const p of this.pagine) for (const w of p.fili) this.rompi(w, true); this.porto = new Porto({ ora: () => this.ora(), caso: () => this.caso() }); this.stanze = new Map(); for (const [c, s] of [...this.serbi]) { const o = JSON.parse(s); this.apri(c, o.pubblica, o.conf, o); } }
  chiede(p, via, o) { if (this.spento > this.T || p.giu > this.T) throw new TypeError('rete'); let d; if (via === '/api/elenco') d = this.porto.elenco(); else if (via === '/api/crea') { const m = JSON.parse(o.body); d = this.porto.crea(p.ip); if (!d.no) this.apri(d.codice, !!m.pubblica, m.conf); } return { ok: !d.no, status: d.no ? 429 : 200, json: async () => JSON.parse(JSON.stringify(d)) }; }
  // --- i fili: in ordine, col ritardo di quella pagina. p.giu: fino a quando non c'e' linea; p.fermo: fino a quando la linea c'e' ma non passa niente
  tempo(p, w, verso) { const t = Math.max(this.T + p.ritardo / 2 + this.caso() * this.o.tremolio, p.fermo, w[verso] || 0); w[verso] = t; return t - this.T; }
  collega(w) { const p = w.p; p.fili.add(w); if (this.spento > this.T || p.giu > this.T) return void this.dopo(40, () => this.rompi(w, true), null); this.dopo(this.tempo(p, w, 'sale'), () => { if (w.rotto) return; const c = this.porto.cerca(w.codice, p.ip), S = c.codice && this.stanze.get(c.codice); w.S = S; w.aperto = true; this.dopo(this.tempo(p, w, 'scende'), () => { if (w.readyState === 0) { w.readyState = 1; w.onopen?.({}); } }, p); if (!S) this.rifiuta(w, c.no || 'codice'); }); }
  rifiuta(w, perche) { this.scende(w, JSON.stringify({ t: 'no', perche })); this.chiude(w, 4001, perche); }
  scende(w, d) { if (w.morto) return; this.dopo(this.tempo(w.p, w, 'scende'), () => { if (w.readyState === 1 && !w.morto) w.onmessage?.({ data: d }); }, w.p); }
  sale(w, d) { if (w.morto) return; if (d instanceof Uint8Array) d = d.slice(); this.dopo(this.tempo(w.p, w, 'sale'), () => { const S = w.S; if (w.rotto || w.morto || !w.aperto || !S || this.stanze.get(S.codice) !== S) return; if (d === 'ping') return this.scende(w, 'pong'); if (w.n >= 0 && !S.frena(w.n)) { S.fili.delete(w.n); S.caduta(w.n); w.n = -1; this.frenati = (this.frenati || 0) + 1; return this.chiude(w, 4003, 'troppi'); } if (d instanceof Uint8Array) { if (w.n >= 0) S.binario(w.n, d); return; } const m = JSON.parse(d); if (w.n >= 0) return S.testo(w.n, m); if (m?.t !== 'entra') return; const n = S.entra(m, n => { w.n = n; S.fili.set(n, w); }); if (typeof n !== 'number') this.rifiuta(w, n.no); }); }
  // il servitore chiude: alla pagina lo dice il filo, dopo l'ultimo messaggio
  chiude(w, code, reason) { w.aperto = false; this.dopo(this.tempo(w.p, w, 'scende'), () => this.finito(w, code, reason), w.p); }
  finito(w, code, reason = '') { if (w.readyState === 3) return; w.readyState = 3; w.p.fili.delete(w); w.onclose?.({ code, reason }); }
  // la pagina chiude
  lascia(w) { if (w.readyState > 1) return; w.readyState = 2; this.dopo(this.tempo(w.p, w, 'sale'), () => this.perso(w)); this.dopo(p0(w), () => this.finito(w, 1000), w.p); }
  perso(w) { if (w.rotto) return; w.rotto = true; w.aperto = false; const S = w.S; if (S && w.n >= 0 && S.fili.get(w.n) === w && this.stanze.get(S.codice) === S) { S.fili.delete(w.n); S.caduta(w.n); } }
  // il filo si rompe: lo sanno tutti e due subito, o il servitore un po' dopo
  rompi(w, subito) { const giu = () => this.perso(w); if (subito) giu(); else { w.morto = true; this.dopo(this.caso() * 3000, giu); } this.dopo(0, () => this.finito(w, 1006), w.p); }
  // la linea della pagina cade per ms
  taglia(p, ms) { p.giu = Math.max(p.giu, this.T + ms); for (const w of [...p.fili]) this.rompi(w, this.caso() < .5); }
  // la linea c'e' ma per ms non passa niente, poi arriva tutto insieme
  blocca(p, ms) { p.fermo = Math.max(p.fermo, this.T + ms); }
  // il filo muore senza che nessuno se ne accorga
  muore(p) { for (const w of p.fili) w.morto = true; }
}
const p0 = w => w.p.ritardo;
class Presa { constructor(u) { const p = Q; this.p = p; this.n = -1; this.readyState = 0; this.codice = decodeURIComponent(u.split('/').pop()); p.M.collega(this); } send(d) { if (this.readyState === 1) this.p.M.sale(this, d); } close() { this.p.M.lascia(this); } }

// ---------- la pagina ----------
let quale = 0;
export class Pagina {
  // o: { nome, tocco, ritardo, codice }
  constructor(M, o = {}) { this.M = M; this.o = o; this.nome = o.nome; this.ip = 'ip' + quale++; this.ritardo = o.ritardo ?? M.o.ritardo; this.giu = this.fermo = 0; this.fili = new Set(); this.vita = 0; this.viva = false; this.disco = magazzino(); this.scheda = magazzino(); this.disco.setItem('ventinove-1', JSON.stringify({ nome: o.nome, ...o.cfg })); M.pagine.push(this); this.hash = o.codice ? '#' + o.codice : ''; }
  // apre la pagina, o la ricarica. nuova: una scheda nuova, che della vecchia ha solo quello che e' rimasto sul computer
  async apri(nuova) { if (this.viva) this.chiudi(); if (nuova) this.scheda = magazzino(); this.vita++; this.viva = true; await this.M.fai(this, () => this.accende()); return this; }
  chiudi() { this.viva = false; for (const w of [...this.fili]) { this.fili.delete(w); this.M.dopo(this.M.tempo(this, w, 'sale'), () => this.M.perso(w)); w.readyState = 3; } }
  accende() {
    const P = this, M = this.M, html = new Nodo('html'), head = new Nodo('head'), body = new Nodo('body'), nata = M.T - 50 - M.caso() * 5000; html.append(head, body); body.append(...leggiHtml(CORPO)); const id = new Map(), doc = { head, body, hidden: false, sente: {}, createElement: t => new Nodo(t), getElementById: i => { const e = id.get(i); if (e?.isConnected && e.id === i) return e; const f = html.querySelector('#' + i); id.set(i, f); return f; }, querySelector: s => html.querySelector(s), querySelectorAll: s => html.querySelectorAll(s), get activeElement() { return html.fuoco && html.contains(html.fuoco) ? html.fuoco : body; }, addEventListener: Nodo.prototype.addEventListener, execCommand() { } }; this.doc = doc; const win = { sente: {}, addEventListener: Nodo.prototype.addEventListener }; this.win = win;
    this.W = { document: doc, innerWidth: P.o.tocco ? 390 : 1280, innerHeight: P.o.tocco ? 844 : 720, sessionStorage: this.scheda, localStorage: this.disco, location: { origin: 'http://finta', pathname: '/', search: '', get hash() { return P.hash; } }, history: { replaceState: (a, b, u) => { P.hash = u.includes('#') ? u.slice(u.indexOf('#')) : ''; } }, navigator: { clipboard: { writeText: async t => { P.appunti = t; } } }, WebSocket: Presa, fetch: (u, o) => new Promise((si, no) => M.dopo(P.ritardo, () => { try { si(M.chiede(P, u.replace('http://finta', ''), o)); } catch (e) { no(e); } }, P, true)), Worker: class { constructor() { this.x = M.ogni(50, () => this.onmessage?.({}), P); } terminate() { M.ferma(this.x); } }, ResizeObserver: class { observe() { } disconnect() { } },
      performance: { now: () => M.T - nata }, setTimeout: (f, ms) => M.dopo(ms, f, P, true), clearTimeout: e => M.ferma(e), setInterval: (f, ms) => M.ogni(ms, f, P, true), clearInterval: e => M.ferma(e), addEventListener: win.addEventListener.bind(win) }; this.principale(); M.ogni(1000 / 30, () => this.quadro(), P); }
  // main.js, per quel che ne vede la rete
  principale() {
    const P = this, $ = i => this.doc.getElementById(i), cfg = this.cfg = { eq: 'solo', mode: 'online', role: 'timoniere', holder: 'crew', preset: 'medio', wind: { ...PRESETS.medio }, help: 'normale', mate: 'buono', rival: 'buono', len: 260, laps: 1, sound: false, remind: null, ui: 'ess', aiuto: true, danni: true, best: {}, seed: 1, ...JSON.parse(this.disco.getItem('ventinove-1') || '{}') }, store = () => this.disco.setItem('ventinove-1', JSON.stringify(cfg)), touch = !!this.o.tocco, inDue = () => cfg.eq === 'due' && !touch; this.$ = $; this.state = 'load'; this.S = null;
    const due = { umani: () => opzioniDuo('regata', {}, { timoniere: 'dx', prodiere: 'sx' }), carta() { return false; }, vai: false }, refresh = this.refresh = () => { const rete = cfg.mode === 'online'; if (!this.online?.stanza) $('windbox').hidden = rete; if (rete && this.online) this.online.casa($('modex')); this.online?.cambiato(); };
    const sfide = this.sfide = new SfideUI({ cfg, store, begin() { }, toMenu: () => this.toMenu(), rivedi() { }, puoRivedere: false, inDue, due, refresh });
    this.online = accendi({ cfg, store, refresh, mare() { }, inizia: s => this.inizia(s), toMenu: () => this.toMenu(), pause: on => this.pause(on), sveglia() { }, THREE: { Vector3: class { set() { return this; } project() { this.x = this.y = 0; this.z = .5; return this; } } }, inDue, touch, due, rivedi() { }, puoRivedere: false, get S() { return P.S; }, get state() { return P.state; }, cam: {}, suono() { }, fine: () => { P.state = 'end'; }, finisci: () => this.finish(), batti: () => { if (P.inRete) { P.S.flotta.corri({}, performance.now()); P.S.ev.length = 0; } }, get sfide() { return sfide; }, get aspetto() { return cfg.aspetto || ''; }, mia: { apri() { } }, luogo: v => { cfg.luogo = v; return {}; } });
    $('presume').onclick = () => this.pause(false); $('pmenu').onclick = () => (this.inRete ? this.online.lascia() : this.toMenu()); $('bpause').onclick = () => this.pause(true); this.toMenu();
  }
  get inRete() { return !!this.S?.flotta?.rete; }
  toMenu() { const $ = this.$; this.state = 'menu'; this.S = { demo: true, flotta: {}, altri: [], ev: [] }; $('hud').hidden = true; $('menu').hidden = false; $('end').hidden = $('pause').hidden = true; this.refresh(); this.online?.menu(); }
  inizia(s) { const $ = this.$; this.S = s; this.state = 'play'; for (const i of ['menu', 'end', 'pause']) $(i).hidden = true; $('hud').hidden = false; if (s.sfida && this.inRete) this.sfide.parte(s, {}); this.suInizio?.(s); }
  pause(on) { const $ = this.$; if (on === undefined) on = this.state === 'play'; if (on && this.state === 'play') { this.state = 'pause'; $('pause').hidden = false; $('pvedi').hidden = this.inRete; } else if (!on && this.state === 'pause') { this.state = 'play'; $('pause').hidden = true; } this.online?.pausa(this.inRete, this.state === 'pause'); }
  // un fotogramma. A pagina nascosta il browser non ne fa
  quadro() {
    if (this.doc.hidden) return; const S = this.S, t = performance.now(), dt = Math.min(.1, (t - (this.tq ?? t)) / 1000); this.tq = t; if (this.inRete) { S.flotta.corri(this.state === 'play' ? this.comandi?.(S, dt) || {} : {}, t); S.ev.length = 0; const v = S.flotta.trucca(dt); for (const q of S.altri) q.fantasma?.sciogli(dt); v?.(); if (S.over && (this.state === 'play' || this.state === 'pause')) { S.endT = (S.endT || 0) + dt; if (S.endT > 1.2) this.finish(); } } this.online.disegna(); }
  finish() { const S = this.S; if (!S.sfida) this.sfide.pulisci(); const o = S.over; (this.finiti ||= []).push(o); S.over = null; S.ended = true; this.online.arrivato(o); }
  // --- chi gioca ---
  nascondi(si) { if (this.doc.hidden === si) return; this.doc.hidden = si; this.tq = undefined; for (const f of this.doc.sente.visibilitychange || []) f({}); }
  // i tasti che si vedono e si possono premere
  get tasti() { return this.doc.querySelectorAll('button').filter(b => b.visibile && !b.disabled && b.onclick); }
  tasto(k) { return this.tasti.find(b => b.dataset.f === k || b.id === k || b.textContent === k || b.classi.includes(k)) || null; }
  async premi(k) { const b = typeof k === 'string' ? this.tasto(k) : k; if (!b) throw new Error(`${this.nome}: non c’e’ il tasto ${k}. Ci sono: ${this.tasti.map(b => b.textContent).join(' | ')}`); await this.M.fai(this, () => b.click()); }
  async fa(f) { let r; await this.M.fai(this, () => { r = f(this); }); return r; }
  // quello che si legge
  get testo() { const giro = e => (e.hidden ? '' : e.figli.map(f => (f instanceof Nodo ? giro(f) + (['b', 'span', 'i', 'em', 'svg'].includes(f.tag) ? ' ' : '\n') : f)).join('')); return giro(this.doc.body).replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim(); }
}
export { vere };
