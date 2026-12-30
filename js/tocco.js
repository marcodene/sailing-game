// Il gioco col dito. Tre cose da tenere sotto i pollici: il timone, la scotta, e il ponte visto dall'alto (js/ponte.js) dove ci si trascina avanti, indietro e fuori. Il resto sono pulsanti.
// Le dita possono essere tante insieme e scivolare fuori dal comando che tengono: ognuno segue il suo dito finche' non si alza. Alla partita arrivano gli stessi comandi dei tasti: js/input.js li legge da qui a ogni fotogramma.
// Dove ci sono sia i tasti sia lo schermo che si tocca (portatile, tavoletta con la tastiera) funzionano tutti e due, e a schermo si vede l'interfaccia della mano che si sta usando. Stile in tocco.css.
import { clamp } from './wind.js';
import { T } from './lingua.js';
import { Ponte, Meta, area, disegna, mio } from './ponte.js';
const $ = i => document.getElementById(i), scrivi = (e, t) => { if (e._v !== t) { e._v = t; e.textContent = t; } };

// ---------- i segni: al posto dei tasti, i comandi disegnati ----------
const F = { sin: 'M9 12 3 17l6 5z', des: 'M35 12l6 5-6 5z', su: 'M17 7l5-5 5 5z', giu: 'M17 27l5 5 5-5z' }, svg = (d, c = '') => `<svg class="segno ${c}" viewBox="0 0 44 34" width="44" height="34" aria-hidden="true">${d}</svg>`, frecce = (...q) => q.map(k => `<path class="fr" d="${F[k]}"/>`).join(''), barca = '<path class="bar" d="M22 5c4 5 5.4 10 5.4 14.500V28H16.600V19.500C16.600 15 18 10 22 5z"/><circle class="io" cx="22" cy="21" r="3.600"/>';
const DIS = { timone: () => svg(`<rect class="cu" x="12" y="10" width="20" height="14" rx="7"/><circle class="po" cx="22" cy="17" r="5"/>${frecce('sin', 'des')}`), scotta: () => svg(`<rect class="cu" x="15" y="9" width="14" height="16" rx="7"/><circle class="po" cx="22" cy="17" r="5"/>${frecce('su', 'giu')}`), lato: () => svg(barca + frecce('sin', 'des')), lungo: () => svg(barca + '<path class="fr" d="M34 11l4.500-5 4.500 5zM34 23l4.500 5 4.500-5z"/>'), prua: () => svg(barca + '<path class="fr" d="M34 12l4.500-5 4.500 5zM34 20l4.500-5 4.500 5z"/>'), regola: () => svg('<rect class="cu" x="3" y="9" width="16" height="16" rx="5"/><rect class="cu" x="25" y="9" width="16" height="16" rx="5"/><path class="ln" d="M7.500 17h7M29.500 17h7M33 13.500v7"/>') };
// i tasti dell'elenco in pausa (js/automatici.js) e quello che si tocca al loro posto: un comando disegnato, o il pulsante col nome che ha a schermo
const TASTI = { '← →': 'timone', 'W S': 'scotta', 'A D': 'lato', '↑ ↓': 'lungo', '↑ ↑': 'prua', 'Q E': 'regola', '1 2': 'regola', '3 4': 'regola', '5 6': 'regola', '7 8': 'regola' }, NOMI = { G: 'Passa la randa', T: 'Trapezio!', X: 'Vira', R: 'Raddrizza', Y: 'Farfalla', Spazio: 'Issa', gatto: 'Passo del gatto!' };
export const segno = (k, a) => (TASTI[k] ? DIS[TASTI[k]]() : `<b class="bott">${T(NOMI[a === 'gatto' ? a : k] || k)}</b>`);
// dalla parola dell'assistente alla freccia: la stessa per ogni verso
const FRECCIA = { sin: 'M20 4 7 14l13 10v-6h8v-8h-8z', des: 'M8 4v6H0v8h8v6l13-10z', su: 'M4 14 14 1l10 13h-6v9h-8v-9z', giu: 'M4 12 14 25l10-13h-6V3h-8v9z' };

// Dove si trascina il dito e' tutto del gioco: fermato appena si appoggia, il browser non ne ricava altro. Senza, uno strappo svelto per Chrome e' anche un lancio, e il primo tocco dopo serve solo a fermarlo (il clic non nasce: contati, 0 su 12); e un tocco che fa comparire un bottone sotto di se' lo preme pure. Col mouse non cambia niente
export const afferra = (el, si) => el.addEventListener('touchstart', e => { if (e.cancelable && (!si || si(e))) e.preventDefault(); }, { passive: false });

export class Tocco {
  // a: { input, act, S(), stato(), cambia(on): si passa dal dito ai tasti o viceversa, guarda(): che cosa fa la vista }
  constructor(a) {
    this.a = a; this.I = a.input; this.on = document.body.classList.contains('touch'); this.ponte = new Ponte(); this.meta = new Meta(); this.o = { ponte: this.ponte, meta: null, guida: null, t: 0, era: false }; this.fili = []; this.n = 0; this.g_ = null; const L = $('tL'), R = $('tR'), P = this.P = $('tP'); this.c = P.querySelector('canvas'); this.g = this.c.getContext('2d'); this.lv = R.querySelector('u s');
    this.cursore(L, 'rud', (e, r) => { const v = clamp((e.clientX - r.left - r.width / 2) / (r.width / 2 - 30), -1, 1); return [v, v * (r.width / 2 - 32), 0]; }); this.cursore(R, 'sheet', (e, r, p) => { const v = clamp((e.clientY - p.y) / 60, -1, 1); return [-v, 0, v * Math.min(60, r.height / 2 - 34)]; });
    this.dito(P, { giu: e => { const S = a.S(); this.tocca = performance.now(); this.ponte.prende(S, ...this.dove(e, S)); }, muove: e => { const S = a.S(); this.ponte.muove(S, ...this.dove(e, S)); }, su: (e, via) => { if (via) this.ponte.via(); else this.ponte.lascia(a.S()); } }); $('tauto').addEventListener('pointerdown', e => e.stopPropagation()); $('tauto').addEventListener('click', () => { this.ponte.via(); a.act('peso'); });
    this.pulsanti($('hud')); $('bcapo').addEventListener('click', () => a.act('enter')); this.guarda($('c'));
    // il browser non deve metterci del suo: menu della pressione lunga, ingrandimento con due dita, trascinamenti
    addEventListener('contextmenu', e => { if (this.on && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault(); }); for (const n of ['gesturestart', 'gesturechange', 'dragstart']) document.addEventListener(n, e => { if (this.on) e.preventDefault(); }, { passive: false });
    for (const n of ['blur', 'pagehide', 'orientationchange']) addEventListener(n, () => this.molla()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.molla(); });
    // la mano che si usa comanda l'interfaccia: un dito sullo schermo porta i cursori, un tasto premuto in acqua riporta quella dei tasti
    addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; document.body.classList.add('dita'); const st = this.a.stato(), va = () => { if (!this.on && !(this.a.S()?.duo && this.a.stato() !== 'menu')) this.passa(true); }; if (st === 'play') va(); else if (!this.on) setTimeout(va, 400); }, true); /* in due sulla tastiera non ci sono cursori. Nel menu e in pausa si cambia dopo il clic: si ridisegnano, e il bottone toccato sparirebbe da sotto il dito */ addEventListener('keydown', e => { document.body.classList.remove('dita'); if (this.on && this.I.enabled && !e.ctrlKey && !e.metaKey && !e.altKey && /^(Key[WASDQETGXBLNYF]|Arrow|Digit[1-8]|Space)/.test(e.code)) this.passa(false); }, true); this.nomi();
  }
  passa(on) { this.on = on; this.molla(); this.a.cambia(on); this.nomi(); }
  // i nomi dei pulsanti che a schermo sono solo un segno
  nomi() { for (const [i, t] of [['bcam', 'Vista'], ['bfull', 'Schermo intero'], ['bpause', 'Pausa'], ['bcapo', 'Riprova']]) if (this.on) $(i).setAttribute('aria-label', T(t)); else $(i).removeAttribute('aria-label'); }

  // ---------- dita ----------
  // un comando e il suo dito: il primo che lo tocca lo tiene finche' si alza, anche se scivola fuori. Se il sistema glielo toglie (una notifica, una chiamata) il comando torna al suo posto
  dito(el, f) {
    afferra(el); let id = null; const fine = via => e => { if (id === null || e && e.pointerId !== id) return; id = null; el.classList.remove('giu'); f.su(e, via); };
    el.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); if (id !== null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch { } el.classList.add('giu'); f.giu(e); }); el.addEventListener('pointermove', e => { if (e.pointerId === id) f.muove(e); }); el.addEventListener('pointerup', fine(false)); el.addEventListener('pointercancel', fine(true)); el.addEventListener('lostpointercapture', fine(true)); this.fili.push(() => fine(true)(null));
  }
  // timone e scotta: lasciati tornano in mezzo
  cursore(el, nome, f) { const n = el.querySelector('i'), I = this.I; let p = null; const metti = e => { const [v, x, y] = f(e, el.getBoundingClientRect(), p); I.pad[nome] = v; n.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }; this.dito(el, { giu: e => { p = { x: e.clientX, y: e.clientY }; metti(e); }, muove: metti, su: () => { I.pad[nome] = null; n.style.transform = ''; } }); }
  // tutto lasciato: si apre la pausa, si cambia partita, si va in un'altra applicazione
  molla() { for (const f of this.fili) f(); this.ponte.via(); for (const k in this.I.pad) this.I.pad[k] = null; }
  // Con un dito gia' appoggiato (il pollice sul timone) il browser non fa nascere il clic degli altri: i pulsanti in acqua si premono quando il dito si alza, uno per uno
  pulsanti(H) { H.addEventListener('touchend', e => { if (!e.cancelable) return; for (const t of e.changedTouches) { const b = t.target.closest?.('button'); if (!b) continue; e.preventDefault(); const r = b.getBoundingClientRect(); if (!b.disabled && t.clientX > r.left - 14 && t.clientX < r.right + 14 && t.clientY > r.top - 14 && t.clientY < r.bottom + 14) b.click(); } }, { passive: false }); }
  // sul lago: un dito gira attorno (js/input.js), due stringono e allargano, due colpetti rimettono la vista dritta
  guarda(el) {
    afferra(el); const D = new Map(); let l0 = 0, giu = null, colpo = null; const lungo = () => { const [p, q] = [...D.values()]; return Math.hypot(p.x - q.x, p.y - q.y) || 1; };
    el.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; D.set(e.pointerId, { x: e.clientX, y: e.clientY }); l0 = D.size === 2 ? lungo() : 0; giu = D.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; }); el.addEventListener('pointermove', e => { const p = D.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY; if (giu && Math.hypot(p.x - giu.x, p.y - giu.y) > 12) giu = null; if (D.size !== 2 || !l0 || !this.I.enabled) return; const l = lungo(); this.I.zoom += l0 / l - 1; l0 = l; this.I.look.x = this.I.look.y = 0; });
    const su = e => { D.delete(e.pointerId); l0 = 0; if (e.type === 'pointerup' && giu && e.timeStamp - giu.t < 280 && this.I.enabled) { if (colpo && e.timeStamp - colpo.t < 420 && Math.hypot(e.clientX - colpo.x, e.clientY - colpo.y) < 40) { colpo = null; this.a.act('recenter'); } else colpo = { x: e.clientX, y: e.clientY, t: e.timeStamp }; } giu = null; }; el.addEventListener('pointerup', su); el.addEventListener('pointercancel', su);
  }
  // la barca sta in mezzo al lago che si vede, non in mezzo allo schermo: i comandi ne coprono un pezzo
  inquadra(cam, si) {
    const W = innerWidth, H = innerHeight, k = this.on && si ? W + 'x' + H : ''; if (k === this.k_) return; this.k_ = k; if (!k) { cam.clearViewOffset(); return; } const L = $('tL').getBoundingClientRect(), P = this.P.getBoundingClientRect(), stretto = P.bottom < L.top; if (!L.width) { this.k_ = undefined; return; }
    cam.setViewOffset(W, H, stretto ? 0 : Math.round((W - L.right - P.left) / 2), stretto ? Math.round(H * .062) : 0, W, H);
  }
  // i segni sul lago (la boa, chi e' in acqua) non finiscono sotto i comandi. Telefono coricato: si fermano dove finisce l'acqua libera, con la freccia che dice da che parte; in piedi scendono sotto la carta e la rosa. x, y: la punta; l: la freccia
  posa(x, y, l) {
    const t = performance.now(), R = i => { const e = i[0] === '.' ? document.querySelector(i) : $(i); return e && !e.hidden && e.offsetWidth ? e.getBoundingClientRect() : null; }; if (!this.Z || t - this.tZ > 400) { this.tZ = t; this.Z = ['nav', 'race', 'right', 'rosa', 'act', 'trim', 'top', 'tL', 'tP', 'tR', '.rordine'].map(R).filter(Boolean); } const sotto = (x, y) => this.Z.find(q => x + 30 > q.left && x - 30 < q.right && y > q.top - 2 && y - 46 < q.bottom), q = sotto(x, y); if (!q) return [x, y, l];
    if (innerWidth < 600) { const giu = Math.max(...['rosa', 'map', '.rordine'].map(i => R(i)?.bottom || 0)) + 50, act = R('act'); return [x, act ? Math.min(giu, act.top - 4) : giu, l]; }
    const sin = q.left + q.right < innerWidth, a = R('act'), p = R('tP'); if (!a || !p) return [x, y, l]; x = sin ? a.right + 38 : p.left - 38; const o = sotto(x, y); return [x, o ? o.bottom + 52 : y, sin ? 'sin' : 'des'];
  }
  dove(e, S) { const r = this.c.getBoundingClientRect(), Z = area(S, r.width, r.height); return [Z.x(e.clientY - r.top), Z.y(e.clientX - r.left)]; }

  // ---------- comandi ----------
  // che vela tira la scotta che si ha in mano. Il prodiere a mani libere regola il fiocco, come in due sulla tastiera; chi timona senza randa non ha niente da tirare
  mano(S) { const b = S.b, helm = S.role === 'timoniere'; if (b.uomo[mio(S)]) return 'nuota'; if (b.noRud && !S.insieme) return 'main'; if (!helm && b.hoist > .5) return 'gen'; if (b.passT > 0) return null; return S.meHolds ? 'main' : helm ? null : 'jib'; }
  comandi(o, S, dt) { if (!this.on || !S) return o; const p = this.I.pad; if (p.sheet && this.mano(S) === 'jib') { o.jib = p.sheet; o.sheet = 0; } if (o.body || o.fore) this.ponte.via(); else this.ponte.comandi(S, o, dt); return o; } // un tasto o la levetta contano piu' del dito

  // ---------- la pagina della pausa ----------
  // quello che coi tasti si fa con una lettera (M, N, L, F, Z, Tab) e in acqua, col dito, non ha un pulsante suo. Un tocco e cambia, senza uscire
  altro(M) {
    const S = this.a.S(), { cfg } = this.a, V = { 15: 'tutto', 8: 'aria sulle vele', 1: 'strumento', 2: 'aria', 4: 'nastri', 0: 'spento' }, L = [['mute', 'Suono', T(cfg.sound ? 'Acceso' : 'Spento')], ['vento', 'Vento visibile', T(V[cfg.vis] || 'tutto')], ['tec', 'Tecnica al lasco', T({ auto: 'Automatica', dritta: 'rotta dritta', onda: 'carica e scarica' }[S.ai.tec])], ['forces', 'Forze', T(this.a.forze() ? 'Accese' : 'Spente')], ...(S.comp || S.sfida || S.giorno ? [] : [['role', S.role === 'timoniere' ? 'Fai il prodiere' : 'Fai il timoniere', '', true]]), ['auto', 'Tutto in automatico', '', true]];
    M.replaceChildren(...L.map(([a, n, ora, torna]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.f = a; b.textContent = T(n); if (ora) { const q = document.createElement('small'); q.textContent = ora; b.append(q); } b.onclick = () => { this.a.daPausa(a, torna); if (!torna) this.altro(M); }; return b; }));
  }
  // i gesti sul lago, che non hanno niente a schermo
  gesti() { const r = (k, t) => `<div class="v">${svg(k)}<span>${t}</span></div>`, d = (x, y) => `<circle class="po" cx="${x}" cy="${y}" r="4.500"/>`; return `<h3>${T('Sul lago, dove non ci sono comandi')}</h3>` + r(d(22, 17) + frecce('sin', 'des'), T('un dito: ti guardi attorno')) + r(d(15, 24) + d(29, 10) + '<path class="fr" d="M7 25l1.500 7 5.500-5zM37 9l-1.500-7-5.500 5z"/>', T('due dita: avvicini e allontani')) + r('<circle class="cu" cx="22" cy="17" r="10"/>' + d(22, 17), T('due colpetti: la vista torna dritta')); }

  // ---------- a schermo ----------
  passo(S, dt) {
    if (!this.on) return; const b = S.b, helm = S.role === 'timoniere', m = this.mano(S), R = $('tR'), io = mio(S), acqua = !!b.uomo[io], L = $('tL'); this.o.t += dt; this.n++;
    scrivi(L.firstElementChild, T(acqua ? 'Nuota' : b.noRud && !S.insieme ? 'Fiocco' : helm || b.uomo.helm ? 'Timone' : 'Orza / Poggia')); scrivi(R.firstElementChild, m === 'nuota' ? T('Nuota') : m ? T({ main: 'Randa', jib: 'Fiocco', gen: 'Gennaker' }[m]) : T(b.passT > 0 ? 'Passo…' : 'Randa al prodiere')); { const [su, giu] = R.querySelectorAll('em'), q = m === 'nuota'; scrivi(su, q ? T('Forte') : T('cazza')); scrivi(giu, q ? T('Fermo') : T('lasca')); } this.cl(R, 'vuota', !m);
    if (m && m !== 'nuota') { const v = m === 'main' ? b.sMain : m === 'gen' ? b.sGen : b.sJib; this.lv.style.bottom = (v * 100).toFixed(1) + '%'; } this.lv.parentElement.hidden = m === 'nuota';
    const tu = S.pesoTu, A = $('tauto'); this.cl(A, 'su', !tu); if (A._s !== tu) { A._s = tu; A.setAttribute('aria-pressed', String(!tu)); } const fermo = b.mode !== 'sail' || acqua; this.cl(this.P, 'ferma', fermo); this.cl($('btune'), 'su', document.body.classList.contains('tune')); this.cl(document.body, 'rotta', !$('danni').hidden); { const q = $('bcapo'), si = !!S.sfida && !S.duo && !S.flotta.rete; if (q.hidden === si) { q.hidden = !si; document.body.classList.toggle('riprova', si); } }
    this.indica(S); if (this.n % 2) return; const c = this.c, k = Math.min(3, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight; if (!W) return; if (c.width !== Math.round(W * k) || c.height !== Math.round(H * k)) { c.width = Math.round(W * k); c.height = Math.round(H * k); } this.g.setTransform(k, 0, 0, k, 0, 0); this.o.meta = S.consigli && !S.lez ? this.meta.passo(S, dt * 2) : null; disegna(this.g, W, H, S, this.o);
  }
  cl(e, c, v) { const k = '_' + c; if (e[k] !== v) { e[k] = v; e.classList.toggle(c, v); } }
  // il gesto della lezione o dell'assistente: quale comando, e da che parte. Nella lezione il comando fa vedere il gesto da se'; coi consigli si accende e basta
  gesto(g, S) {
    const b = S.b, w = b.windSide, helm = S.role === 'timoniere', P = b.scheda, lato = v => (v > 0 ? 'des' : 'sin'), m = this.mano(S), scotta = v => (m === 'main' || m === 'gen' ? ['tR', v] : ['bpass']), fiocco = v => (m === 'jib' ? ['tR', v] : ['btune']), T1 = helm ? (b.K.dueFili ? P.yTrapH : P.yCinghie) : P.yTrap, X = helm ? P.xTim : P.xPro;
    switch (g) { case 'sin': case 'des': return ['tL', g]; case 'orza': return ['tL', lato(w)]; case 'poggia': return ['tL', lato(-w)]; case 'cazza': return scotta('su'); case 'lasca': return scotta('giu'); case 'cazzaF': return fiocco('su'); case 'lascaF': return fiocco('giu'); case 'fuori': return ['tP', lato(w), { y: w * T1 }]; case 'dentro': return ['tP', lato(-w), { y: 0 }]; case 'poppa': return ['tP', 'giu', { x: X(1.2) }]; case 'prua': return ['tP', 'su', { x: X(-1) }]; case 'trapezio': return ['btrap']; case 'issa': return ['bgen']; case 'randa': return ['bpass']; } return null;
  }
  indica(S) {
    const lez = S.lez?.[0].cur; if (this.kl !== lez?.k) { this.kl = lez?.k; this.ponte.via(); } /* passo fatto: il peso torna al computer anche col dito ancora appoggiato */ const c = lez || (S.lez || S.duo ? null : S.aiuto()?.cur), G = c && !c.ok ? (c.gesti || [c.gesto]).map(g => this.gesto(g, S)).filter(Boolean) : [], k = G.map(q => q.slice(0, 2).join(' ')).join('|') + (lez ? '!' : ''); this.o.guida = lez && G[0]?.[2] && !this.ponte.giu ? G[0][2] : null; this.o.dice = !lez && c ? c.gesto : null; if (k === this.g_) return; this.g_ = k;
    for (const e of document.querySelectorAll('#hud .guida,#hud .spunto')) { e.classList.remove('guida', 'spunto'); delete e.dataset.va; } for (const [i] of G) { const e = $(i); e.classList.add(lez ? 'guida' : 'spunto'); if (lez) { const v = G.filter(q => q[0] === i && q[1]).map(q => q[1]); if (v.length) e.dataset.va = v.join(' '); } }
  }
  // accanto alla frase dell'assistente, dove coi tasti c'e' il tasto: la freccia da che parte
  freccia(e, g, S) { const q = g && this.gesto(g, S), k = q?.[1] || ''; if (e._k === k) return; e._k = k; e._v = undefined; e.innerHTML = k ? `<svg viewBox="0 0 28 28" aria-hidden="true"><path d="${FRECCIA[k]}" fill="currentColor"/></svg>` : ''; }
}
