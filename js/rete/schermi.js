// Le stanze viste da chi gioca: nome, codice, elenco, chi c'e', impostazioni, risultati; e in regata nomi, ordine e un segno quando il filo ha un problema.
// Le regole stanno nel servitore (stanza.js), la regata in gara.js. main.js passa quello che serve (G) e chiama: casa, menu, pausa, arrivato, lascia, disegna.
import { T, lang, num } from '../lingua.js';
import { NOMI } from '../nomi.js';
import { LIVREE } from '../flotta.js';
import { Filo } from './filo.js';
import { garaRete, miaBarca } from './gara.js';
import { codicePulito, nomePulito, MAX, GIRI } from './stanza.js';
import { TIPO_MANO } from './messaggi.js';
import { Waves } from '../wind.js';
const $ = i => document.getElementById(i), RICORDO = 'rete', mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
// quanto sono alte le onde scelte da chi comanda: lo sanno anche gli altri
const onde = v => { const h = Math.round((v.onda ?? Waves.altezza(v)) * 10) / 10; return h < .1 ? [] : [T('onde {0} m', num(h).replace(/[.,]0$/, ''))]; };
const E = (tag, cl, testo, ...figli) => { const e = document.createElement(tag); if (cl) e.className = cl; if (testo != null) e.textContent = testo; e.append(...figli); return e; }, B = (testo, f, cl) => { const b = E('button', cl, testo); b.type = 'button'; b.onclick = f; return b; };
const scrivi = (e, t) => { if (e.textContent !== t) e.textContent = t; }, mostra = (e, si) => { if (e.hidden === !!si) e.hidden = !si; };
const scelta = (voci, vale, f) => { const d = E('div', 'seg'); d.dataset.r = ''; d.setAttribute('role', 'radiogroup'); for (const [v, t] of voci) { const b = B(T(t), () => f(v)); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(v === vale)); d.append(b); } return d; };
const MOTIVI = { codice: 'Codice sbagliato o stanza chiusa', piena: 'Stanza piena', cacciato: 'Ti hanno tolto dalla stanza', versione: 'Il gioco è stato aggiornato: ricarica la pagina', troppi: 'Troppi tentativi: riprova fra un minuto', pieno: 'Troppe stanze aperte: riprova più tardi', doppio: 'Sei entrato da un’altra scheda', ferma: 'Stanza chiusa: era ferma da troppo tempo', rete: 'Online non disponibile adesso', perso: 'Collegamento perso' };

export const accendi = G => new Schermi(G);
class Schermi {
  constructor(G) {
    const st = E('link'); st.rel = 'stylesheet'; st.href = 'rete.css'; document.head.append(st); this.G = G; this.dentro = false; this.S0 = null; this.errore = ''; this.lista = null; this.primi = null; this.ris = null; const F = this.filo = new Filo(), c = G.cfg; c.nomeP = NOMI.includes(c.nomeP) ? c.nomeP : NOMI[Math.floor(Math.random() * NOMI.length)];
    F.on('dentro', m => this.entrato(m)).on('stanza', m => this.aggiorna(m)).on('stati', u => this.stati(u)).on('fuori', p => this.fuori(p)).on('no', m => { if (m.perche === 'pronti') this.parti(true); else if (m.perche === 'piena') { this.pieno = true; this.disponi(); clearTimeout(this.tN); this.tN = setTimeout(() => { this.pieno = false; if (this.G.state === 'menu') this.disponi(); }, 3500); } }).on('riparata', m => this.gara?.flotta.riparata(m.n)).on('dice', m => this.gara?.comp?.sente(m.c));
    F.on('urto', v => this.gara?.flotta.verdetto(v)).on('arrivo', m => { this.gara?.flotta.arrivo(m); this.foglio(); }).on('ritiro', m => { this.gara?.flotta.ritiro(m.n); this.foglio(); }).on('fine', m => this.finita(m));
    const h = $('hud'); h.append(this.nomi = E('div', 'rnomi'), this.ordine = E('ol', 'rordine'), this.segno = E('p', 'rfilo')); this.segno.setAttribute('role', 'status'); this.ordine.hidden = this.segno.hidden = true; $('menu').append(this.sala = E('section', 'rsala')); this.sala.hidden = true; this.et = new Map(); this.v = new G.THREE.Vector3(); this.n = 0;
    // pagina nascosta: il browser ferma i fotogrammi ma non un Worker. La barca la porta il computer finche' non si torna
    document.addEventListener('visibilitychange', () => this.nascosta()); addEventListener('hashchange', () => this.indirizzo()); this.indirizzo();
  }
  get stanza() { return this.dentro; }
  get ruolo() { return this.G.inDue() ? 'due' : this.G.cfg.role; }
  // la regata in corso su questa pagina, se c'e'
  get gara() { const S = this.G.S; return S?.flotta?.rete ? S : null; }

  // --- entrare ------------------------------------------------------------------
  // un indirizzo con il codice (#K7MPQ4) porta dritti nella stanza; chi ricarica la pagina ritrova il suo posto
  indirizzo() {
    const c = codicePulito(location.hash); if (!c || (this.dentro && c === this.filo.codice)) return; let r = null; try { r = JSON.parse(sessionStorage.getItem(RICORDO)); } catch { } this.G.cfg.mode = 'online'; this.codice = c; if (r?.codice === c) return this.entra(c, r.gettone); if (this.G.cfg.nome) return this.entra(c); this.G.refresh(); this.C?.nome.focus();
  }
  entra(codice, gettone, pubblica) { if (this.aspetta) return; this.G.suono(); this.aspetta = true; this.dici(''); this.stato(); const c = this.G.cfg; this.filo.entra(codice, { nome: pubblica ? c.nomeP : c.nome, gettone, ruolo: this.ruolo }); }
  async crea(pubblica) { if (this.aspetta) return; this.G.suono(); this.aspetta = true; this.dici(''); this.stato(); try { const c = await this.filo.crea({ pubblica, conf: this.conf() }); this.aspetta = false; this.entra(c, null, pubblica); } catch (e) { this.aspetta = false; this.dici(e.message); } }
  conf() { const c = this.G.cfg, r = c.rete || {}; return { vento: { ...c.wind }, len: c.len, laps: c.laps, danni: c.danni !== false, livello: c.rival, tipo: r.tipo || 'regata', barche: r.barche || MAX, computer: r.computer || 0 }; }
  dici(perche) { this.errore = perche ? T(MOTIVI[perche] || MOTIVI.rete) : ''; this.stato(); }
  stato() { const C = this.C; if (!C) return; scrivi(C.err, this.aspetta ? T('Mi collego…') : this.errore); C.err.classList.toggle('ko', !this.aspetta && !!this.errore); for (const b of C.tasti) b.disabled = !!this.aspetta; }
  entrato(m) {
    this.aspetta = false; this.dentro = true; this.S0 = m; try { sessionStorage.setItem(RICORDO, JSON.stringify({ codice: m.codice, gettone: m.gettone })); } catch { } if (location.hash !== '#' + m.codice) history.replaceState(null, '', '#' + m.codice);
    const io = m.gente.find(p => p.n === m.tu); if (m.stato === 'regata' && io?.corre) { if (!this.gara) { this.comincia(m); this.primi = m; } else { this.gara.flotta.riprendi(m); } } this.G.cfg.mode = 'online'; if (this.G.state !== 'menu' && !this.gara) this.G.toMenu(); this.nascosta();
  }
  fuori(perche) { const era = this.dentro; if (era && (perche === 'rete' || perche === 'codice')) perche = 'perso'; this.chiudi(); if (!['uscito', 'assente'].includes(perche)) this.dici(perche); if (era || this.gara) this.G.toMenu(); else this.G.refresh(); }
  chiudi() { this.dentro = this.aspetta = this.scelgo = this.pieno = false; this.S0 = this.primi = this.ris = null; mostra(this.sala, false); mostra($('panel'), true); this.rimetti(); try { sessionStorage.removeItem(RICORDO); } catch { } if (codicePulito(location.hash)) history.replaceState(null, '', location.pathname + location.search); }
  esci() { this.filo.esci(); this.chiudi(); this.dici(''); this.G.refresh(); }

  // --- la pagina "Online" del menu -----------------------------------------------
  casa(M) {
    const c = this.G.cfg; if (!this.C || this.C.lingua !== lang()) {
      const C = this.C = { lingua: lang(), radice: E('div', 'rcasa') }, campo = (id, t, o) => { const i = E('input'); Object.assign(i, { id, type: 'text', autocomplete: 'off', spellcheck: false, ...o }); const l = E('label', null, T(t)); l.htmlFor = id; return [l, i]; };
      const [ln, nome] = campo('rnome', 'Il tuo nome', { maxLength: 24, value: c.nome || '' }), [lc, cod] = campo('rcod', 'Entra con un codice', { maxLength: 9, value: this.codice || '' }); C.nome = nome; cod.autocapitalize = 'characters'; cod.setAttribute('enterkeyhint', 'go'); nome.oninput = () => { c.nome = nomePulito(nome.value); this.G.store(); }; const col = () => { this.codice = cod.value.toUpperCase(); cod.value = this.codice; }, vai = () => { const k = codicePulito(cod.value); if (k) this.entra(k); else this.dici('codice'); }; cod.oninput = col; for (const i of [nome, cod]) i.onkeydown = e => { if (e.key === 'Enter') { e.stopPropagation(); if (codicePulito(cod.value)) vai(); } };
      const priv = E('details', 'rpriv', null, E('summary', null, T('Privacy')), E('p', null, T('Il nome e la barca li vedono solo le persone della tua stanza, e spariscono quando la stanza chiude. Il servizio sta su Cloudflare, che come ogni sito vede il tuo indirizzo di rete.'))); C.err = E('p', 'rerr'); C.err.setAttribute('role', 'status'); C.lista = E('div', 'list'); C.pub = E('span'); const altro = B(T('Cambia'), () => { c.nomeP = NOMI[(NOMI.indexOf(c.nomeP) + 1 + Math.floor(Math.random() * (NOMI.length - 1))) % NOMI.length]; this.G.store(); this.casa(M); }, 'rlink');
      const a = B(T('Privata'), () => this.crea(false), 'pri'), b = B(T('Pubblica'), () => this.crea(true)), e = B(T('Entra'), vai); C.tasti = [a, b, e]; C.radice.append(E('div', 'rcampo', null, ln, nome, priv), C.err, E('div', 'rcampo', null, E('h2', null, T('Crea una stanza')), E('div', 'rdue', null, a, b)), E('div', 'rcampo', null, lc, E('div', 'rdue', null, cod, e)), E('div', 'rcampo', null, E('h2', null, T('Stanze aperte')), C.lista, E('p', 'rpub', null, C.pub, ' ', altro))); }
    const C = this.C; if (M.firstElementChild !== C.radice) M.replaceChildren(C.radice); scrivi(C.pub, T('Nelle stanze pubbliche ti chiami {0}.', c.nomeP)); this.stato(); this.elenco(true);
  }
  // l'elenco si rilegge ogni dieci secondi, solo mentre lo si guarda
  async elenco(subito) {
    const vede = () => this.G.cfg.mode === 'online' && this.G.state === 'menu' && !this.dentro && !document.hidden; if (subito && this.tL && performance.now() - this.tL < 10000) return this.righe(); if (!vede()) { this.tL = 0; return; } this.tL = performance.now(); clearTimeout(this.tE); this.tE = setTimeout(() => this.elenco(), 10000);
    try { this.lista = await this.filo.elenco(); if (this.errore === T(MOTIVI.rete)) this.dici(''); } catch { this.lista = null; this.dici('rete'); } this.righe();
  }
  righe() { const C = this.C, L = this.lista || []; if (!C) return; if (!L.length) { C.lista.replaceChildren(E('p', 'rvuoto', this.lista ? T('Nessuna stanza aperta') : '')); return; } C.lista.replaceChildren(...L.map(s => { const piena = s.gente >= s.posti, b = B(null, () => this.entra(s.codice, null, true)); b.append(E('b', null, s.capo), E('span', 'ok', T('{0} di {1}', s.gente, s.posti)), E('small', null, T('{0} nodi', Math.round(s.vento)) + (s.tipo === 'libera' ? ' · ' + T('vela libera') : s.stato === 'regata' ? ' · ' + T('in regata') : ''))); b.disabled = piena || !!this.aspetta; return b; })); }

  // --- la stanza --------------------------------------------------------------------
  menu() { if (this.dentro) this.disponi(); } // main.js e' tornato al menu
  aggiorna(m) {
    const prima = this.S0; this.S0 = m; this.G.mare?.(); const io = m.gente.find(p => p.n === this.filo.io); if (m.stato === 'regata' && prima?.stato !== 'regata' && io?.corre) { this.ris = null; this.comincia(m); return; } if (this.gara && m.stato === 'regata') this.gara.flotta.stanza(m);
    if (this.gara && prima && prima.capo !== m.capo && m.capo === this.filo.io) this.gara.say(T('Ora comandi tu'), 3, 2.4); if (this.G.state === 'menu') this.disponi(); else this.foglio();
  }
  // la stanza prende il posto del menu
  disponi() {
    const m = this.S0, F = this.filo, G = this.G, c = G.cfg; if (!m || !this.dentro) return; const capo = m.capo === F.io, io = m.gente.find(p => p.n === F.io), gara = m.stato === 'regata', cf = m.conf, libera = cf.tipo === 'libera', posti = cf.barche - (libera ? 0 : cf.computer), soli = m.gente.length < 2; if (!io) return; mostra($('panel'), false); mostra(this.sala, true); this.lingua = lang();
    const fuoco = this.sala.contains(document.activeElement) ? document.activeElement.dataset.f : null, f = (b, k) => { b.dataset.f = k; return b; }, h = t => E('h2', null, t); const cod = E('div', 'rcodice', null, E('b', null, m.codice)); cod.append(f(B(T(this.copiato ? 'Copiato' : 'Copia il link'), () => this.copia()), 'copia')); if (m.pubblica) cod.append(E('span', null, T('Stanza pubblica')));
    // chi sta con chi: una riga per barca, con dentro le sue persone
    const con = p => m.gente.find(q => q !== p && q.barca === p.barca), mio = con(io), liberi = m.gente.filter(p => p !== io && p.su && p.ruolo !== 'due' && !con(p)), barche = []; for (const p of m.gente) if (!barche.some(b => b.includes(p))) { const q = con(p); barche.push(!q ? [p] : p.ruolo === 'timoniere' ? [p, q] : [q, p]); } if (mio) { this.scelgo = false; c.eq = 'solo'; c.role = io.ruolo; }
    const riga = p => { const tu = p.n === F.io, s = !p.su ? T('scollegato') : gara && p.corre ? T(libera ? 'in acqua' : 'in regata') : p.n === m.capo ? T('comanda') : p.pronto ? T('pronto') : '', r = E('div', 'riga', null, E('b', null, p.nome + (tu ? ' (' + T('tu') + ')' : '')), E('span', null, T({ due: 'in due', prodiere: 'prodiere' }[p.ruolo] || 'timoniere')), E('em', p.pronto ? 'si' : '', s)); if (capo && !tu) { const x = B('×', () => F.manda({ t: 'caccia', n: p.n }), 'rx'); x.title = x.ariaLabel = T('Togli {0} dalla stanza', p.nome); r.append(x); } r.classList.toggle('giu', !p.su); return r; }, gente = E('ul', 'rgente', null, ...barche.map(b => E('li', b.length > 1 ? 'con' : '', null, ...b.map(riga))));
    const sale = p => { this.scelgo = false; G.suono(); F.manda({ t: 'barca', con: p.n }); }, stessa = scelta([['diverse', 'Barche diverse'], ['stessa', 'Stessa barca']], mio || this.scelgo ? 'stessa' : 'diverse', v => { if (v === 'diverse') { this.scelgo = false; if (mio) F.manda({ t: 'barca', con: null }); else this.disponi(); } else if (mio) return; else if (liberi.length === 1) sale(liberi[0]); else { this.scelgo = true; this.disponi(); } }); stessa.lastChild.disabled = !mio && !liberi.length;
    const manda = x => F.manda({ t: 'conf', conf: x }), corpo = [cod, ...(this.ris ? [this.classe(this.ris)] : []), E('div', null, null, h(T('Barche {0} di {1}', barche.length, posti)), gente), ...(m.gente.length > 1 ? [E('div', null, null, h(T('La tua barca')), stessa, ...(this.scelgo && liberi.length > 1 ? [E('div', 'rchi', null, E('span', null, T('Con chi?')), ...liberi.map(p => f(B(p.nome, () => sale(p)), 'con' + p.n)))] : []), ...(this.pieno ? [E('p', ['rerr', 'ko'].join(' '), T('Stanza piena'))] : []))] : []), E('div', null, null, h(T('Il tuo ruolo')), scelta([['timoniere', 'Timoniere'], ['prodiere', 'Prodiere'], ...(G.touch || mio ? [] : [['due', 'In due']])], mio ? io.ruolo : this.ruolo, v => { c.eq = v === 'due' ? 'due' : 'solo'; if (v !== 'due') c.role = v; G.store(); F.manda({ t: 'ruolo', ruolo: v }); }), ...(G.inDue() ? [E('p', 'rtasti', null, f(B(T('I vostri tasti'), () => G.due.carta(true, () => { $('menu').hidden = false; this.disponi(); })), 'tasti'))] : []))];
    if (capo && !gara) { const Q = (t, voci, k, dopo) => E('div', null, null, h(T(t)), scelta(voci, cf[k], v => { dopo?.(v); G.store(); manda({ [k]: v }); })), ric = k => v => { (c.rete ||= {})[k] = v; }; this.vento = E('div', 'rvento'); const tipo = scelta([['regata', 'Regata'], ['libera', 'Vela libera']], cf.tipo, v => { ric('tipo')(v); G.store(); manda({ tipo: v }); });
      const quante = Q('Barche', [2, 3, 4, 5, 6].filter(n => n >= barche.length).map(n => [n, String(n)]), 'barche', ric('barche')); corpo.push(tipo, this.vento, ...(libera ? [quante] : [E('div', 'row', null, Q('Percorso', [[180, 'Corto'], [260, 'Medio'], [360, 'Lungo']], 'len', v => { c.len = v; }), Q('Giri', Array.from({ length: GIRI }, (_, i) => [i + 1, String(i + 1)]), 'laps', v => { c.laps = v; })), E('div', 'row', null, quante, Q('Barche al computer', [0, 1, 2, 3].filter(n => n <= cf.barche - barche.length).map(n => [n, String(n)]), 'computer', ric('computer'))), ...(cf.computer ? [Q('Livello dei computer', [['principiante', 'Principiante'], ['buono', 'Buono'], ['esperto', 'Esperto']], 'livello', v => { c.rival = v; })] : [])])); }
    else if (libera) corpo.push(E('p', 'rriass', [T('Vela libera'), T('{0} nodi', Math.round(cf.vento.mean)), ...onde(cf.vento)].join(', ')));
    else if (!gara) corpo.push(E('p', 'rriass', [T('Vento {0} nodi', Math.round(cf.vento.mean)), ...onde(cf.vento), T({ 180: 'percorso corto', 260: 'percorso medio', 360: 'percorso lungo' }[cf.len] || 'percorso medio'), cf.laps > 1 ? T('{0} giri', cf.laps) : T('un giro'), ...(cf.computer ? [T('{0} al computer', cf.computer)] : [])].join(', ')));
    const via = E('div', 'rvia'), nome = m.gente.find(p => p.n === m.capo)?.nome || ''; if (gara && libera) { via.append(f(B(T('Salpa'), () => { G.suono(); F.manda({ t: 'entro' }); }, 'via'), 'via')); if (capo) via.append(f(B(T('Fine per tutti'), () => F.manda({ t: 'fine' })), 'ferma')); } else if (gara) { via.append(E('p', null, T('Regata in corso: entri alla prossima'))); if (capo) via.append(f(B(T('Ferma la regata'), () => F.manda({ t: 'fine' })), 'ferma')); } else if (capo) via.append(f(B(T(libera ? 'Salpa' : !soli && m.gente.some(p => p.su && !p.pronto && p.n !== F.io) ? 'Parti lo stesso' : 'Parti'), () => this.parti(true), 'via'), 'via')); else via.append(f(B(T(io.pronto ? 'Non sono pronto' : 'Pronto'), () => { G.suono(); F.manda({ t: 'pronto', si: !io.pronto }); }, io.pronto ? '' : 'via'), 'pronto'), E('p', null, io.pronto && !libera ? T('Il via lo dà {0}', nome) : '')); via.append(f(B(T('Esci dalla stanza'), () => this.esci()), 'esci'));
    this.rimetti(); this.sala.replaceChildren(E('div', 'rcorpo', null, ...corpo, via)); if (capo && !gara) { this.vento.append($('windbox')); $('windbox').hidden = false; } if (fuoco) this.sala.querySelector(`[data-f="${fuoco}"]`)?.focus();
  }
  // i comandi del vento sono quelli del menu: qui dentro li muove solo chi comanda, e poi tornano al loro posto
  rimetti() { const w = $('windbox'); if (w.parentElement?.className === 'rvento') $('more').before(w); }
  // il menu si e' ridisegnato: se il vento e' cambiato lo sanno tutti
  cambiato() { const m = this.S0; if (!this.dentro || !m || m.stato !== 'attesa' || m.capo !== this.filo.io) return; if (this.lingua !== lang()) this.disponi(); clearTimeout(this.tV); this.tV = setTimeout(() => { const v = this.G.cfg.wind, a = this.S0?.conf.vento; if (a && Object.keys(a).some(k => Math.abs((a[k] ?? -1) - (v[k] ?? -1)) > 1e-6)) this.filo.manda({ t: 'conf', conf: { vento: { ...v } } }); }, 250); }
  parti(forza) { this.G.suono(); this.filo.manda({ t: 'via', forza: !!forza }); }
  async copia() { const u = location.origin + location.pathname + '#' + this.filo.codice; try { await navigator.clipboard.writeText(u); } catch { const t = E('textarea', null, u); document.body.append(t); t.select(); try { document.execCommand('copy'); } catch { } t.remove(); } this.copiato = true; this.disponi(); clearTimeout(this.tC); this.tC = setTimeout(() => { this.copiato = false; if (this.G.state === 'menu') this.disponi(); }, 1800); }

  // --- la regata ---------------------------------------------------------------------
  comincia(m) { const c = this.G.cfg; mostra(this.sala, false); this.rimetti(); const o = { role: c.role, holder: c.holder, help: c.help, mate: c.mate, remind: c.remind, det: c.ui === 'det', consigli: c.aiuto !== false }, S = garaRete(this.filo, m, this.G.inDue() ? { ...o, ...this.G.due.umani() } : o); this.G.inizia(S); for (const e of this.et.values()) e.remove(); this.et.clear(); this.nascosta(); }
  stati(u) { const S = this.gara; if (!S) return; if (u[0] === TIPO_MANO) { S.flotta.mano(u); return; } if (this.primi) { const m = this.primi; this.primi = null; S.flotta.miaDa(u); S.flotta.riprendi(m); } S.flotta.stati(u); }
  nascosta() {
    const S = this.gara, via = document.hidden && !!S; if (S) S.flotta.assenza(document.hidden || this.G.state === 'pause'); if (via && !this.orologio) { const u = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' })); try { this.orologio = new Worker(u); this.orologio.onmessage = () => document.hidden && this.G.batti(); } catch { this.orologio = null; } URL.revokeObjectURL(u); }
    else if (!via && this.orologio) { this.orologio.terminate(); this.orologio = null; } if (!document.hidden) this.elenco(true); }
  // il menu di pausa: in rete la regata continua e la barca la tiene il computer
  pausa(rete, aperto) { scrivi($('pause').querySelector('h2'), T(rete ? (this.gara.comp ? 'Il computer è al tuo posto' : 'Il computer tiene la barca') : 'Pausa')); mostra($('pagain'), !rete); scrivi($('pmenu'), T(rete ? 'Torna alla stanza' : 'Menu')); if (rete) this.gara.flotta.assenza(aperto || document.hidden); }
  lascia() { if (this.dentro) this.filo.manda({ t: 'lascio' }); if (this.S0 && this.S0.stato === 'regata') { const io = this.S0.gente.find(p => p.n === this.filo.io); if (io) io.corre = false; } this.G.toMenu(); }
  // --- arrivi e risultati --------------------------------------------------------------
  arrivato(o) { const S = this.gara; this.mio = o; S.flotta.assenza(document.hidden); this.G.fine(); mostra($('pause'), false); mostra($('end'), true); this.foglio(); }
  foglio() {
    const S = this.gara; if (!S || $('end').hidden) return; const F = S.flotta, posto = F.arrivi.findIndex(a => a.n === S.io.id) + 1, finita = this.S0?.stato !== 'regata'; scrivi($('etit'), !S.me.done ? T(this.mio?.albero ? 'Albero rotto' : 'Regata finita') : posto > 2 ? T('Arrivato {0}º', posto) : T(posto === 2 ? 'Arrivato secondo' : 'Primo al traguardo')); scrivi($('etxt'), finita ? '' : T('Gli altri sono ancora in regata')); const L = this.ordinati(finita && this.ris ? this.ris : { barche: F.barche, arrivi: F.arrivi, ritiri: F.ritiri });
    $('estat').replaceChildren(...L.flatMap(([n, nome, t]) => [E('dt', n === S.io.id ? 'io' : '', nome), E('dd', null, t)])); if (!$('ebtn').querySelector('.rtorna')) { const b = B(T('Torna alla stanza'), () => this.lascia(), 'pri'); b.classList.add('rtorna'); $('ebtn').replaceChildren(b); b.focus(); }
  }
  ordinati({ barche, arrivi, ritiri }) { const nome = n => barche.find(b => b.n === n)?.nome || '?', A = arrivi.map((a, i) => [a.n, `${i + 1}. ${nome(a.n)}`, mmss(a.tempo)]), R = barche.filter(b => !arrivi.some(a => a.n === b.n)); return [...A, ...R.map(b => [b.n, nome(b.n), ritiri.includes(b.n) || b.via ? T('ritirato') : this.S0?.stato === 'regata' ? T('in regata') : T('non arrivato')])]; }
  classe(r) { return E('div', null, null, E('h2', null, T('Ultima regata')), E('dl', 'rclasse', null, ...this.ordinati(r).flatMap(([n, nome, t]) => [E('dt', n === miaBarca(r.barche, this.filo.io)?.n ? 'io' : '', nome), E('dd', null, t)]))); }
  finita(m) { const libera = this.S0?.conf.tipo === 'libera'; this.ris = libera ? null : m; this.S0 = { ...this.S0, stato: 'attesa' }; const S = this.gara; if (libera) { if (S) { S.flotta.finita = true; this.G.toMenu(); } else if (this.G.state === 'menu') this.disponi(); return; } if (S) { S.flotta.finita = true; S.flotta.arrivi = m.arrivi; S.flotta.ritiri = m.ritiri; if ($('end').hidden) { S.over = null; S.ended = true; this.arrivato(null); } else this.foglio(); } }

  // --- sopra la regata: poco e solo quando serve ----------------------------------------
  disegna() {
    const S = this.gara, G = this.G, on = !!S && G.state !== 'menu'; this.n++; if (!on) { if (!this.ordine.hidden || this.nomi.childElementCount) { mostra(this.ordine, false); mostra(this.segno, false); this.nomi.replaceChildren(); this.et.clear(); } return; }
    // il nome si vede da vicino, e prima del via per sapere chi c'e': in testa d'albero, o sotto lo scafo se lassu' non c'e' posto; mai sopra gli strumenti (zone)
    const F = S.flotta, b = S.b, largo = S.clock < 0 ? 95 : 42, W = innerWidth, H = innerHeight, v = this.v; if (this.n % 30 === 1) this.zone = ['nav', 'right', 'race', 'top', 'mid', 'trim'].map(i => $(i)).filter(e => e && !e.hidden && e.offsetWidth).map(e => e.getBoundingClientRect());
    for (const q of S.altri) {
      const d = Math.hypot(q.b.x - b.x, q.b.y - b.y), a = Math.min(1, (largo - d) / 8); let e = this.et.get(q.id), X = 0, Y = 0, su = 0; if (a > 0) for (const alto of [1, 0]) { v.set(q.b.x, alto ? 7.6 * Math.max(.25, Math.cos(q.b.phi)) : -.5, -q.b.y).project(G.cam); X = (v.x + 1) / 2 * W; Y = (1 - v.y) / 2 * H; if (v.z < 1 && X > 30 && X < W - 30 && (alto ? Y > 30 : Y < H - 30) && Y > 0 && !this.zone?.some(z => X > z.left - 34 && X < z.right + 34 && Y > z.top - (alto ? 4 : 28) && Y < z.bottom + (alto ? 28 : 4))) { su = alto ? 1 : 2; break; } }
      if (!su) { if (e) mostra(e, false); continue; } if (!e) { e = E('span', null, q.nome); e.style.setProperty('--c', LIVREE[q.livrea % LIVREE.length].segno); this.et.set(q.id, e); this.nomi.append(e); } scrivi(e, q.nome); mostra(e, true); e.style.opacity = a.toFixed(2); e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,${su === 1 ? '-100%' : '0'})`;
    }
    for (const [n, e] of this.et) if (!S.altri.some(q => q.id === n)) { e.remove(); this.et.delete(n); }
    if (this.n % 30 === 0) { const L = F.classifica(); mostra(this.ordine, S.o.mode === 'regata' && S.clock > 0 && L.length > 2 && G.state === 'play'); const k = L.map(q => q.id).join(); if (k !== this.kO) { this.kO = k; this.ordine.replaceChildren(...L.map(q => { const li = E('li', q === S.io ? 'io' : '', q === S.io ? T('tu') : q.nome); li.style.setProperty('--c', q === S.io ? '#fff' : LIVREE[q.livrea % LIVREE.length].segno); return li; })); } }
    if (this.n % 15 === 0) { const muti = S.altri.some(q => q.fantasma && !q.e.done), t = !this.filo.su ? 'Mi ricollego…' : muti && this.filo.silenzio > 1.5 ? 'Rete lenta' : ''; mostra(this.segno, !!t); if (t) scrivi(this.segno, T(t)); }
  }
}
