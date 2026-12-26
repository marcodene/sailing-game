// Gioco in due: tastiera del browser, gamepad, carta dei tasti prima di partire, le poche scritte in gioco, la pagella. Tutto il DOM nasce qui:
// in main.js ci sono solo i ganci. La logica sta in js/duo.js.
import { $, mmss } from './ui.js';
import { T, num, lang } from './lingua.js';
import { clamp } from './wind.js';
import { Tastiera, META, LATI, ALTRO, GIOCHI, opzioniDuo, leggiPad, unisci, OFFERTA } from './duo.js';

const NOME = { timoniere: 'Timoniere', prodiere: 'Prodiere' }, el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h !== undefined) e.innerHTML = h; return e; };
// lettere stampate quando il browser non sa dirle (Safari, Firefox): si parte dalla lingua e si impara dai tasti premuti
const LETTERE = { it: { Semicolon: 'Ò', Quote: 'À', BracketLeft: 'È', Slash: '-', Minus: "'", Equal: 'Ì' }, de: { Semicolon: 'Ö', Quote: 'Ä', BracketLeft: 'Ü', Slash: '-', KeyZ: 'Y', Minus: 'ß', Equal: '´' }, fr: { KeyQ: 'A', KeyA: 'Q', KeyW: 'Z', KeyZ: 'W', Semicolon: 'M', Quote: 'Ù', BracketLeft: '^', Comma: ';', Period: ':', Slash: '!', Minus: ')' }, es: { Semicolon: 'Ñ', Quote: '´', BracketLeft: '`', Slash: '-', Minus: "'", Equal: '¡' }, ja: { Quote: ':', BracketLeft: '@', Equal: '^' } };
const FISSI = { Semicolon: ';', Quote: "'", BracketLeft: '[', Comma: ',', Period: '.', Slash: '/', Digit0: '0', Minus: '-', Equal: '=' };
const FR = { sin: 'M-7 0 3-7v14z', des: 'M7 0-3-7v14z', su: 'M0-7 7 3H-7z', giu: 'M0 7 7-3H-7z', mai: 'M0-9 9 1H4.4v7h-8.8V1H-9z' }; // frecce e maiuscola disegnate: non dipendono dai caratteri installati
const ico = (k, s = 18) => `<svg class="ic" viewBox="-11 -11 22 22" width="${s}" height="${s}" aria-hidden="true"><path d="${FR[k]}"/></svg>`;
const SEGNO = /^[^\p{L}\d]$/u, ALTO = /[\u0027\u2019]/, BASSO = /[,.]/, mostra = l => l.replace('<', '&lt;').replace('\u0027', '\u2019');
const FRECCE = { ArrowLeft: 'sin', ArrowRight: 'des', ArrowUp: 'su', ArrowDown: 'giu', ShiftLeft: 'mai', ShiftRight: 'mai' };
const VOCI = { timoniere: [['sin des', 'timone'], ['su giu', 'cazza, lasca'], ['asin ades', 'peso'], ['pop pru', 'a poppa, a prua'], ['randa', 'randa']], prodiere: [['sin des', 'peso, trapezio'], ['su giu', 'cazza, lasca'], ['asin ades', 'gennaker'], ['pop pru', 'a poppa, a prua'], ['randa', 'randa']] };
const PAD = { timoniere: ['L', 'RT LT', 'LB RB', 'R', 'A'], prodiere: ['L', 'RT LT', 'X', 'R', 'A'] };
const CARTA = { sx: { 'sin des': ['KeyA', 'KeyD'], 'su giu': ['KeyW', 'KeyS'], 'asin ades': ['KeyQ', 'KeyE'], 'pop pru': ['KeyZ', 'KeyX'], randa: ['ShiftLeft'] }, dx: { 'sin des': ['KeyL', 'Quote'], 'su giu': ['KeyP', 'Semicolon'], 'asin ades': ['KeyO', 'BracketLeft'], 'pop pru': ['Comma', 'Period'], randa: ['ShiftRight'] } };
const FILE = [[1.5, 0, ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight']], [1.75, 1, ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Backslash']], [2.25, 2, ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash']]];

const GESTO = (g, C, tim, w) => { const s = w > 0 ? 1 : 0, lato = C[tim ? 'asin ades' : 'sin des']; return { orza: C['sin des'][s], poggia: C['sin des'][1 - s], cazza: C['su giu'][0], lasca: C['su giu'][1], cazzaF: C['su giu'][0], lascaF: C['su giu'][1], fuori: lato[s], dentro: lato[1 - s], trapezio: lato[s], poppa: C['pop pru'][0], prua: C['pop pru'][1], issa: C['asin ades'][0], sin: C['sin des'][0], des: C['sin des'][1], randa: C.randa[0] }[g]; };
export class DueUI {
  constructor(api) { // api: { cfg, store, begin, toMenu, act, snd, input, stato(), S(), rilascia }
    this.a = api; const c = api.cfg; c.duo = { ruolo: { sx: 'prodiere', dx: 'timoniere' }, best: {}, ...c.duo }; this.tast = new Tastiera(c.duo.ruolo); this.let = new Map(); this.padLato = {}; this.padSt = {}; this.duelli = {}; this.pronti = {}; this.u = 0;
    if (!document.getElementById('duocss')) { const l = el('link'); l.id = 'duocss'; l.rel = 'stylesheet'; l.href = new URL('../duo.css', import.meta.url); document.head.append(l); }
    this.monta(); this.disposizione(); addEventListener('keydown', e => this.giu(e), true); addEventListener('keyup', e => this.su(e), true); addEventListener('blur', () => this.tast.libera());
    // mouse al timone: di lato il timone, rotella la scotta, clic la randa
    addEventListener('pointermove', e => { this.mx = clamp((e.clientX / innerWidth - .5) * 2.3, -1, 1); }); addEventListener('pointerdown', e => { if (!this.topo || !this.inGioco || e.target.id !== 'c') return; e.stopImmediatePropagation(); if (!e.button) this.a.S().duo.azione('timoniere', 'randa'); }, true); addEventListener('contextmenu', e => { if (this.topo && this.inGioco) e.preventDefault(); });
    addEventListener('beforeunload', e => { if (this.inGioco) { e.preventDefault(); e.returnValue = ''; } }); // Cmd+W o Ctrl+W per sbaglio: il browser chiede prima di chiudere
  }
  get inGioco() { return this.a.stato() === 'play' && !!this.a.S()?.duo; }
  get topo() { return !!this.a.cfg.duo.mouse; }
  get attivo() { return this.a.stato() !== 'replay' && (this.inGioco || !this.carta_.hidden || !this.pag.hidden); }
  ruolo(l) { return this.tast.ruolo[l]; }
  // --- lettere vere della tastiera ---
  async disposizione() { try { const m = await navigator.keyboard.getLayoutMap(); for (const [k, v] of m) if (v && v.length === 1) this.let.set(k, v.toUpperCase()); this.sicure = true; } catch { } this.scriviTasti(); }
  impara(e) { if (this.sicure || e.shiftKey || e.altKey || e.ctrlKey || !e.key || e.key.length !== 1 || !/^(Key|Semicolon|Quote|Bracket|Comma|Period|Slash|Minus|Equal)/.test(e.code)) return; const v = e.key.toUpperCase(); if (this.let.get(e.code) !== v) { this.let.set(e.code, v); this.scriviTasti(); } }
  lettera(c) { if (this.let.has(c)) return this.let.get(c); const l = (navigator.language || 'it').slice(0, 2); return LETTERE[l]?.[c] ?? FISSI[c] ?? c.replace(/^Key|^Digit/, ''); }
  tasto(c) { if (/ /.test(c)) return `<span>${c.split(' ').map(x => `<em>${this.tasto(x)}</em>`).join('')}</span>`; if (!c) return ''; if (FRECCE[c]) return ico(FRECCE[c]) + (FRECCE[c] === 'mai' ? '<small>shift</small>' : ''); const l = this.lettera(c); return SEGNO.test(l) ? `<b class="pt ${ALTO.test(l) ? 'alto' : BASSO.test(l) ? 'basso' : ''}">${mostra(l)}</b>` : l; } // apostrofi, virgole e punti da soli si leggono male: piu' grandi e al centro del tasto
  scriviTasti() { for (const e of document.querySelectorAll('[data-tasto]')) e.innerHTML = this.tasto(e.dataset.tasto); for (const g of this.svg.querySelectorAll('g[data-c]')) { const t = g.querySelector('text'); if (t) { const l = this.lettera(g.dataset.c); t.textContent = l.replace('\u0027', '\u2019'); t.classList.toggle('pt', SEGNO.test(l)); } } }

  // --- tastiera ---
  giu(e) {
    if (!this.attivo) return; if (/^(Meta|OS)/.test(e.code) || e.metaKey) { this.tast.libera(); if (e.metaKey && this.inGioco && !/^Digit|^Minus|^Equal/.test(e.code) && this.tast.dove(e.code)) e.preventDefault(); return; } // con Cmd giu' macOS non annuncia piu' i rilasci: meglio mollare tutto che restare col timone di traverso; e un pollice su Cmd non deve aprire Salva o Stampa a meta' regata
    if (/^F\d/.test(e.code)) return; if (e.code === 'Escape') { if (!this.carta_.hidden) { e.stopImmediatePropagation(); this.indietro(); } return; } this.impara(e); if (!this.pag.hidden) { const q = this.tast.premi(e.code, e.repeat); if (q && !e.repeat && /^Shift/.test(e.code)) this.pronto(q); return; } e.preventDefault(); e.stopImmediatePropagation(); // tutto il resto e' nostro: anche i tasti morti in mezzo, che non devono aprire niente del browser
    if (e.code === 'Tab' && !e.repeat && !this.carta_.hidden) { this.scambia(); return; } if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) { if (!this.inGioco) this.via(); else this.a.act('enter'); return; }
    const l = this.tast.premi(e.code, e.repeat); if (!this.carta_.hidden) this.luce(e.code, true); if (l && !e.repeat && !this.inGioco && /^Shift/.test(e.code)) this.pronto(l);
  }
  su(e) { if (!this.attivo) return; if (/^(Meta|OS)/.test(e.code)) { this.tast.libera(); return; } this.tast.lascia(e.code); this.luce(e.code, false); if (e.code !== 'Escape' && this.pag.hidden) { e.preventDefault(); e.stopImmediatePropagation(); } }
  leggi() { // un fotogramma di gioco: comandi tenuti per ruolo, colpi consegnati uno alla volta
    const S = this.a.S(), I = this.tast.leggi(), colpo = (r, a) => (a === 'pausa' ? this.a.act('pause') : S.duo.azione(r, a)); if (this.topo) { const m = this.mx || 0; I.timoniere.rudAbs = Math.abs(m) < .06 ? 0 : Math.sign(m) * ((Math.abs(m) - .06) / .94) ** 1.4; I.timoniere.sheetD = this.a.input.wheel; } this.a.input.wheel = 0; for (const [r, a] of this.tast.colpi.splice(0)) colpo(r, a); this.perPad((g, l, st) => { const r = this.ruolo(l); I[r] = unisci(I[r], leggiPad(g, r, st, colpo)); }); return I;
  }
  // --- gamepad: il primo va a chi sta a destra, il secondo a chi sta a sinistra; sulla carta la croce li sposta ---
  perPad(f) { if (this.noPad) return; let G; try { G = [...(navigator.getGamepads?.() || [])].filter(g => g && g.connected); } catch { this.noPad = true; return; } const visti = {}; for (const g of G) { const l = this.padLato[g.index] || (this.padLato[g.index] = Object.values(visti).includes('dx') || Object.entries(this.padLato).some(([i, v]) => +i !== g.index && v === 'dx' && G.some(q => q.index === +i)) ? 'sx' : 'dx'); visti[g.index] = l; f(g, l, this.padSt[g.index] || (this.padSt[g.index] = {})); } const k = Object.values(visti).sort().join(); if (k !== this.padK) { this.padK = k; this.legenda(visti); } }
  padCarta() { this.perPad((g, l, st) => { const B = i => (g.buttons[i]?.value || 0) > .5; for (const [i, a] of [[14, 'sx'], [15, 'dx']]) { if (B(i) && !st[i]) this.padLato[g.index] = a; st[i] = B(i); } for (const i of [0, 9]) { if (B(i) && !st[i]) { if (i === 0) this.pronto(l); else this.via(); } st[i] = B(i); } if (B(3) && !st[3]) this.scambia(); st[3] = B(3); }); }

  // --- pezzi a schermo ---
  monta() {
    const h = this.hud = el('div'); h.id = 'due-hud'; h.hidden = true; this.L = {}; for (const l of LATI) { const s = el('section', 'lato ' + l, `<div class="fai" hidden><b></b><kbd></kbd><i></i></div><div class="mano"><span></span><div><i></i></div></div><p class="ruolo"></p>`); h.append(s); this.L[l] = { s, fai: s.querySelector('.fai'), ft: s.querySelector('.fai b'), fk: s.querySelector('kbd'), fb: s.querySelector('.fai i'), mano: s.querySelector('.mano'), mt: s.querySelector('.mano span'), mb: s.querySelector('.mano i'), r: s.querySelector('.ruolo') }; }
    this.lampo = el('div', '', '<b></b><p></p><div class="filo"><i></i><i></i></div>'); this.lampo.id = 'due-lampo'; this.lampo.hidden = true; h.append(this.lampo); $('hud').append(h);
    // carta dei tasti
    const k = this.carta_ = el('div'); k.id = 'due-carta'; k.hidden = true; k.innerHTML = `<div class="cx"><header><h2 class="sx"></h2><p id="due-gioco"></p><h2 class="dx"></h2></header><div id="due-tast"></div><div class="leg"><ul class="sx"></ul><ul class="dx"></ul></div><footer><button type="button" id="due-menu"></button><button type="button" id="due-via"><kbd class="sx">${ico('mai', 20)}<small>shift</small></kbd><span></span><kbd class="dx">${ico('mai', 20)}<small>shift</small></kbd></button><span class="dopo"><button type="button" id="due-mouse" aria-pressed="false"></button><button type="button" id="due-scambia"></button></span></footer></div>`; document.body.append(k);
    $('due-tast').innerHTML = this.disegno(); this.svg = $('due-tast').firstElementChild; $('due-menu').onclick = () => this.indietro(); $('due-via').onclick = () => this.via(); $('due-scambia').onclick = () => { this.scambia(); document.activeElement?.blur(); }; $('due-mouse').onclick = () => { this.a.cfg.duo.mouse = !this.topo; this.a.store(); this.legenda(); document.activeElement?.blur(); };
    this.pag = el('div', 'sheet'); this.pag.id = 'due-pagella'; this.pag.hidden = true; document.body.append(this.pag);
  }
  disegno() { // le due meta' della tastiera: il resto e' spento
    const U = 62, G = 6, k = (x, y, w, h, c) => { const l = LATI.find(q => META[q][c]), f = l ? META[l][c] : '', g = FRECCE[c] || (/^(sin|des|su|giu)$/.test(f) ? f : null), W = w * U - G, H = h * U - G; return `<g data-c="${c}" class="${l && !/^n\d/.test(f) ? l + ' ' + f : 'no'}" transform="translate(${x * U} ${y * U})"><rect width="${W}" height="${H}" rx="9"/>${l && !FRECCE[c] ? `<text x="${g ? W / 2 - 9 : W / 2}" y="${H / 2 + 8}"></text>` : ''}${g ? `<path transform="translate(${FRECCE[c] ? W / 2 : W / 2 + 14} ${H / 2 + (g === 'mai' ? 2 : 1)}) scale(${g === 'mai' ? 1.5 : FRECCE[c] ? .95 : .7})" d="${FR[g]}"/>` : ''}</g>`; };
    let s = ''; for (const [x0, y, K] of FILE) K.forEach((c, i) => { s += k(x0 + i, y, 1, 1, c); }); s += k(0, 2, 2.25, 1, 'ShiftLeft') + k(12.25, 2, 2.65, 1, 'ShiftRight') + k(11.9, 3.5, 1, .5, 'ArrowLeft') + k(12.9, 3, 1, .5, 'ArrowUp') + k(12.9, 3.5, 1, .5, 'ArrowDown') + k(13.9, 3.5, 1, .5, 'ArrowRight'); return `<svg viewBox="0 -2 ${15 * U} ${4 * U}" aria-hidden="true">${s}</svg>`;
  }
  luce(c, su) { const g = this.svg.querySelector(`g[data-c="${c}"]`); if (g) g.classList.toggle('on', su); for (const e of this.carta_.querySelectorAll(`.leg kbd[data-tasto="${c}"]`)) e.classList.toggle('on', su); }
  legenda(pad = this.pv || {}) {
    this.pv = pad; if (this.carta_.hidden) return; for (const l of LATI) { const r = this.ruolo(l), conPad = Object.values(pad).includes(l), mo = this.topo && r === 'timoniere' ? { 0: ico('sin', 14) + T('mouse') + ico('des', 14), 1: T('rotella'), 4: T('clic') } : {}; this.carta_.querySelector('h2.' + l).textContent = T(NOME[r]); this.carta_.querySelector('.leg .' + l).innerHTML = VOCI[r].map(([q, t], i) => `<li><span>${mo[i] ? `<kbd class="gp">${mo[i]}</kbd>` : conPad ? PAD[r][i].split(' ').map(x => `<kbd class="gp">${x === 'L' ? ico('sin', 14) + ico('des', 14) : x === 'R' ? 'R ' + ico('su', 14) + ico('giu', 14) : x}</kbd>`).join('') : CARTA[l][q].map(c => `<kbd data-tasto="${c}"></kbd>`).join('')}</span>${T(t)}</li>`).join(''); }
    this.carta_.classList.toggle('inverti', this.ruolo('sx') === 'timoniere'); $('due-mouse').textContent = T('Mouse al timone'); $('due-mouse').setAttribute('aria-pressed', String(this.topo)); this.svg.setAttribute('class', this.ruolo('sx') === 'timoniere' ? 'inv' : ''); this.scriviTasti();
  }

  // --- menu: la scelta «Da solo» o «In due» sta in main.js, qui solo quello che cambia quando si e' in due ---
  aggancia() { this.a.input.altro = () => (this.a.S()?.duo ? this.leggi() : null); }
  umani() { this.tast.ruolo = { ...this.a.cfg.duo.ruolo }; return opzioniDuo('regata', {}, this.chi()); } // in rete il resto lo decide la stanza
  chi() { return this.tast.ruolo.sx === 'timoniere' ? { timoniere: 'sx', prodiere: 'dx' } : { timoniere: 'dx', prodiere: 'sx' }; }
  opzioni(seed) { const c = this.a.cfg; return opzioniDuo(c.mode, { holder: c.holder, help: c.help, mate: c.mate, rival: c.rival, rivali: c.rivali || 1, laps: c.laps, len: c.len, wind: c.wind, danni: c.danni !== false, consigli: c.aiuto !== false, auto: c.auto, seed }, this.chi()); }

  // --- carta prima di partire: chi sta dove, quali tasti. Si parte quando tutti e due premono la maiuscola ---
  // dopo: che cosa fare quando sono pronti, se non e' una partenza (in rete la carta si guarda dalla stanza)
  carta(stesso, dopo) { if (this.vai) { this.vai = false; return false; } if (!this.carta_.hidden) return true; this.stesso = stesso; this.dopo = dopo || null; this.pronti = {}; this.tast.libera(); this.tast.ruolo = { ...this.a.cfg.duo.ruolo }; this.pag.hidden = true; this.carta_.hidden = false; $('menu').hidden = true; $('due-gioco').textContent = T(GIOCHI[this.a.cfg.mode] || 'Online'); $('due-menu').textContent = T(dopo ? 'Indietro' : 'Menu'); $('due-scambia').innerHTML = `${T('Scambiatevi')} <kbd>Tab</kbd>`; $('due-via').querySelector('span').textContent = T('Pronti?'); for (const l of LATI) this.carta_.querySelector('footer kbd.' + l).classList.remove('ok'); for (const x of this.svg.querySelectorAll('g.on')) x.classList.remove('on'); this.legenda(); document.activeElement?.blur(); this.a.snd.start(); return true; }
  chiudi() { this.carta_.hidden = true; this.tast.libera(); }
  scambia() { this.tast.scambia(); this.a.cfg.duo.ruolo = { ...this.tast.ruolo }; this.a.store(); this.pronti = {}; for (const l of LATI) this.carta_.querySelector('footer kbd.' + l).classList.remove('ok'); this.legenda(); this.suono('scambia'); }
  pronto(l) {
    if (!this.pag.hidden) { this.pronti[l] = true; this.pag.querySelector('.pri kbd.' + l)?.classList.add('ok'); this.suono('pronto', l); if (this.pronti.sx && this.pronti.dx) setTimeout(() => { if (!this.pag.hidden) this.rivincita(true); }, 260); return; }
    if (this.carta_.hidden || this.pronti[l]) return; this.pronti[l] = true; this.carta_.querySelector('footer kbd.' + l).classList.add('ok'); this.suono('pronto', l); $('due-via').querySelector('span').textContent = T(this.pronti.sx && this.pronti.dx ? 'Via!' : this.ruolo(l) === 'timoniere' ? 'Manca il prodiere' : 'Manca il timoniere'); if (this.pronti.sx && this.pronti.dx) setTimeout(() => { if (!this.carta_.hidden) this.via(); }, 420);
  }
  indietro() { this.chiudi(); if (this.dopo) this.dopo(); else this.a.toMenu(); }
  via() { this.chiudi(); if (this.dopo) { this.dopo(); return; } this.vai = true; this.a.begin(this.stesso); } // niente navigator.keyboard.lock: a schermo intero si uscirebbe solo tenendo Esc due secondi, e le scorciatoie per sbaglio le ferma gia' giu() e beforeunload

  // --- in gioco ---
  frame(stato, dt) {
    const S = this.a.S(), D = S?.duo, on = !!D && stato !== 'menu' && stato !== 'load'; if (on !== this.on) { this.on = on; document.body.classList.toggle('due', on); document.body.classList.toggle('topo', on && this.topo); this.hud.hidden = !on; if (!on) { this.tornaFiletti(); $('phelp').className = ''; } } if (stato !== 'end' && !this.pag.hidden && stato !== 'menu') this.pag.hidden = true;
    if (!this.carta_.hidden) { if (stato === 'play') this.chiudi(); else this.padCarta(); } else if (!this.pag.hidden) this.padFine(); if (!on) { this.S0 = null; return; } if (this.hud.hidden !== (stato === 'end')) this.hud.hidden = stato === 'end'; if (stato === 'end') return; if (S !== this.S0) { this.S0 = S; this.nuova(S); } if (stato === 'pause') { if (!this.inPausa) { this.inPausa = true; this.pausa(); } return; } this.inPausa = false;
    for (const e of D.ev.splice(0)) this.evento(e, D); if (this.u++ % 2) return; const b = S.b, t = D.t;
    for (const l of LATI) {
      const r = this.ruolo(l), q = this.L[l], h = r === 'timoniere', mia = (b.holder === 'helm') === h, gen = !h && b.hoist > .02, volo = b.passT > 0; this.cls(q.s, 'tim', h); this.txt(q.r, T(NOME[r])); // colore del ruolo, non del posto: cosi' lo scambio si vede
      const nulla = h && !mia && t - D.vuota < 1.4, n = b.mode !== 'sail' ? '' : gen ? 'Gennaker' : mia ? 'Randa' : nulla ? 'Randa al prodiere' : h ? '' : 'Fiocco', v = gen ? b.sGen : mia ? b.sMain : b.sJib, tira = gen ? clamp(S.ai.prN / 1.3, 0, 1) : mia ? clamp(b.load.main / 900, 0, 1) : .2; this.cls(q.mano, 'su', !!n && (nulla || t - (D.tocco[r] ?? -9) < 2.2)); this.cls(q.mano, 'niente', nulla); this.cls(q.mano, 'vola', volo && !gen); if (n) this.txt(q.mt, T(n)); this.cls(q.r, 'su', t < 9); q.mb.style.left = clamp(v, 0, 1) * 100 + '%'; q.mano.style.setProperty('--t', tira.toFixed(2));
      let f = null, k = CARTA[l].randa[0], p = 1; if (!h && S.gattoOra) { f = 'Passo del gatto!'; k = CARTA[l]['asin ades'][l === 'sx' ? 1 : 0]; p = 1 - b.gatOpen / (b.mode === 'capsized' ? .95 : 1.7); } else if (b.mode === 'capsized' && !b.wantR && !b.gat && b.capT > 1) f = D.pronti[r] !== undefined ? (h ? 'Manca il prodiere' : 'Manca il timoniere') : 'Raddrizza'; else if (D.off && b.mode === 'sail') { f = D.off.r === r ? (D.off.da ? 'Porgi la randa' : 'Chiedi la randa') : D.off.da ? 'Prendi la randa' : 'Passa la randa'; p = 1 - (t - D.off.t) / OFFERTA; }
      let dico = false; if (!f) { const Z = S.lez?.find(z => z.ruolo === r)?.cur, A = S.lez ? null : S.aiuto(r)?.cur; if (A) { dico = true; f = A.txt; k = GESTO(A.gesto, CARTA[l], h, b.windSide); p = 0; } else if (Z) { dico = true; f = Z.txt; k = Z.gesti.map(g => GESTO(g, CARTA[l], h, b.windSide)).join(' '); p = 0; this.cls(q.fai, 'ok', Z.ok); } } this.cls(q.fai, 'dico', dico); // l'assistente parla a ognuno dei due, dalla sua parte e coi suoi tasti
      const io = !!f && (/^Manca/.test(f) || (D.off && D.off.r === r && b.mode === 'sail')); if (q.fai.hidden === !!f) q.fai.hidden = !f; if (f) { this.txt(q.ft, T(f)); if (q.fk._k !== k) { q.fk._k = k; q.fk.innerHTML = this.tasto(k); } this.cls(q.fai, 'piano', io); q.fk.hidden = io; q.fb.style.width = clamp(p, 0, 1) * 100 + '%'; }
    }
    // al centro, solo quando e' successo qualcosa: insieme, al volo, testata; o di quanto e' arrivato dopo
    const L = D.lampo, M = D.mossa, R = D.tardi && t - D.tardi.t < 1.9 && (!L || D.tardi.t > L.t) ? D.tardi : null, si = !!L || !!R; if (this.lampo.hidden === si) this.lampo.hidden = !si; if (si) { const k = L || R; if (this.lampo._k !== k) { this.lampo._k = k; this.lampo.className = R ? 'tardi ' + (R.chi === 'timoniere' ? 'tim' : '') : L.tipo; this.lampo.firstElementChild.textContent = R ? `${T(NOME[R.chi])} +${num(R.d)} s` : L.txt; this.lampo.children[1].textContent = ''; this.lampo.style.animation = 'none'; void this.lampo.offsetWidth; this.lampo.style.animation = ''; } const f = this.lampo.lastElementChild; f.hidden = !(L && M && /^(virata|strambata|randa|trapezio|issa)$/.test(L.tipo)); if (!f.hidden) for (const i of f.children) i.style.width = D.intesa * 50 + '%'; }
    if (this.u % 24 === 1) this.filetti(S);
  }
  txt(e, v) { if (e._v !== v) { e._v = v; e.textContent = v; } } cls(e, c, v) { if (e['_' + c] !== v) { e['_' + c] = v; e.classList.toggle(c, v); } }
  nuova(S) { this.tast.libera(); this.inPausa = false; this.lampo.hidden = true; this.a.rilascia?.(); }
  // i filetti del fiocco stanno dalla parte di chi timona
  filetti(S) { const l = this.ruolo('sx') === 'timoniere' ? 'sx' : 'dx', t = $('tell'), f = $('forma'); if (t && t.parentElement !== this.L[l].s) { this.L[l].s.prepend(t); if (f) this.L[l].s.prepend(f); } }
  tornaFiletti() { const t = $('tell'), f = $('forma'), q = $('trim'); if (t && q && t.parentElement !== q) { if (f) q.prepend(f); q.prepend(t); } }
  evento(e, D) {
    this.suono(...e);
  }
  suono(k, a) {
    const s = this.a.snd, t = (f, d, g, w, z) => s.tone(f, d, g, w, z), poi = (ms, f) => setTimeout(f, ms); if (k === 'insieme') { t(523, .12, .16); poi(80, () => t(659, .12, .16)); poi(160, () => t(784, .28, .18)); } else if (k === 'offre') t(a === 'timoniere' ? 392 : 494, .09, .14, 'triangle'); else if (k === 'testata') { t(170, .12, .4, 'square', 80); s.burst(700, .5, .12); } else if (k === 'pronto') t(a === 'dx' || a === 'timoniere' ? 440 : 587, .12, .16, 'triangle'); else if (k === 'scambia') { t(660, .09, .14, 'triangle'); poi(110, () => t(440, .14, .14, 'triangle')); } else if (k === 'tuffo') s.burst(1400, .7, .5);
  }
  pausa() { // al posto dell'elenco dei tasti per uno, le due meta'
    const q = $('phelp'), dati = this.a.S().dati, AU = { 'cazza, lasca': 'scotta', peso: 'peso', 'peso, trapezio': 'peso', 'a poppa, a prua': 'aft', tesabase: 'out', vang: 'vang', cunningham: 'cun', 'deriva su e giù': 'der' };
    const riga = (r, K, t) => { const a = AU[t], d = `<span>${K.map(k => `<kbd data-tasto="${k}"></kbd>`).join('')}</span>${T(t)}`; return a ? `<button type="button" class="v" data-a="${a}" data-r="${r}" aria-pressed="${dati.fisso(a, r)}">${d}<em>${T('automatico')}</em></button>` : `<div class="v">${d}</div>`; };
    q.className = 'due-aiuto'; q.innerHTML = `<p class="nota">${T('Clicca un comando e lo fa il computer. Riclicca per riprenderlo.')}</p>` + LATI.map(l => { const r = this.ruolo(l); return `<div class="${r === 'timoniere' ? 'tim' : ''}"><h3>${T(NOME[r])}</h3>${VOCI[r].map(([c, t]) => riga(r, CARTA[l][c], t)).join('')}${(r === 'timoniere' ? ['tesabase', 'vang'] : ['cunningham', 'deriva su e giù']).map((t, n) => riga(r, (l === 'sx' ? [['Digit1', 'Digit2'], ['Digit3', 'Digit4']] : [['Digit9', 'Digit0'], ['Minus', 'Equal']])[n], t)).join('')}</div>`; }).join('');
    this.scriviTasti(); const B = $('pause').querySelector('.btns'); if (!$('due-fine')) { const p = el('button'); p.id = 'due-fine'; p.type = 'button'; B.append(p); p.onclick = () => { $('pause').hidden = true; this.a.fine({ caps: 0 }); }; } $('due-fine').textContent = T('Pagella');
  }

  // --- pagella ---
  pagella(o) {
    const S = this.a.S(), D = S.duo, P = D.pagella(), c = this.a.cfg, id = c.mode, tim = this.a.cfg.duo.ruolo.sx === 'timoniere' ? 'sx' : 'dx'; this.pronti = {}; $('ebtn').replaceChildren(); let esito = '', rec = false; const B = c.duo.best, meglio = (k, v) => { if (B[k] === undefined || v < B[k]) { rec = B[k] !== undefined; B[k] = v; } };
    if (o.late) esito = T('Fuori tempo massimo'); else if (o.albero) esito = T('Albero rotto'); else if (o.time) { esito = (o.win ? T('Primi, {0}', mmss(o.time)) : o.posto > 2 ? T('{0}º posto, {1}', o.posto, mmss(o.time)) : T('Secondi, {0}', mmss(o.time))); meglio(id, Math.round(o.time)); } if (rec) esito += ' · ' + T('record');
    const kd = id + ':' + c.last, q = this.duelli[kd] || (this.duelli[kd] = {}), val = o.time; if (val) q[tim] = Math.min(q[tim] || 1e9, val); const due = q.sx && q.dx, f = mmss, chi = due && Math.abs(q.sx - q.dx) > .5 ? (q.sx < q.dx ? 'sx' : 'dx') : null;
    const col = l => { const p = P.chi[l], x = p.ruolo === 'timoniere'; return `<div class="chi ${l} ${x ? 'tim' : ''}"><h3>${T(NOME[p.ruolo])}</h3><b>${p.premio.titolo}</b><p>${p.premio.motivo}</p>${p.colpe && !p.premio.scuffie ? `<p class="colpa">${p.colpe > 1 ? T('{0} scuffie per colpa sua', p.colpe) : T('Una scuffia per colpa sua')}</p>` : ''}</div>`; };
    this.pag.innerHTML = `<div><header><h2>${P.giudizio}</h2><p>${esito}</p></header><div class="tre">${col('sx')}<table>${P.materie.map(m => `<tr><th>${m.nome}</th><td>${m.voto === null ? '–' : num(m.voto, m.voto % 1 ? 1 : 0)}</td><td>${m.nota}</td></tr>`).join('')}</table>${col('dx')}</div><p class="piu">${[P.migliore && T('Virata migliore: la numero {0}, persi {1} m', P.migliore.n, P.migliore.persi), due && T('Stesso vento, timone a sinistra {0}, a destra {1}', f(q.sx), f(q.dx)), chi && T(chi === 'sx' ? 'Meglio chi sta a sinistra' : 'Meglio chi sta a destra')].filter(Boolean).join(' · ')}</p><div class="btns"><button type="button" class="pri"><kbd class="sx">${ico('mai', 18)}<small>shift</small></kbd>${T('Rivincita a ruoli scambiati')}<kbd class="dx">${ico('mai', 18)}<small>shift</small></kbd></button><button type="button">${T('Rifatela uguale')}</button><button type="button">${T('Vento nuovo')}</button><button type="button">${T('Menu')}</button></div></div>`;
    if (this.a.puoRivedere) { const r = el('button', '', T('Rivedi')); r.type = 'button'; r.onclick = () => this.a.rivedi(); this.pag.querySelector('.btns').lastElementChild.before(r); }
    const b = this.pag.querySelectorAll('.btns button'); b[0].onclick = () => this.rivincita(true); b[1].onclick = () => this.rivincita(false); b[2].onclick = () => { this.pag.hidden = true; this.a.begin(); }; b[b.length - 1].onclick = () => { this.pag.hidden = true; this.a.toMenu(); }; this.pag.hidden = false; $('end').hidden = true; this.tast.libera(); this.a.store();
  }
  rivincita(scambio) { this.pag.hidden = true; const c = this.a.cfg; this.tast.ruolo = { ...c.duo.ruolo }; if (scambio) { this.tast.scambia(); c.duo.ruolo = { ...this.tast.ruolo }; } this.a.store(); this.a.begin(true); }
  padFine() { this.perPad((g, l, st) => { const d = (g.buttons[0]?.value || 0) > .5; if (d && !st[0]) this.pronto(l); st[0] = d; }); }
}
