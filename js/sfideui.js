// Le sfide a schermo: l'elenco nel menu, le boe nel lago, il foglio con la medaglia, i record. Il DOM nasce qui; in main.js e ui.js ci sono solo i ganci. Le regole stanno in js/sfide.js.
import * as THREE from '../vendor/three.module.min.js';
import { $ } from './ui.js';
import { T, num } from './lingua.js';
import { Course } from './fx.js';
import { SFIDE, sfida, possibili, insieme, opzioni, scrivi, letto, meglio, medaglia, PESI } from './sfide.js';
const E = (tag, cl, testo) => { const e = document.createElement(tag); if (cl) e.className = cl; if (testo != null) e.textContent = testo; return e; };

// ---------- la medaglia: un disco di metallo con uno skiff in rilievo. Vuota, resta il segno di quella che manca ----------
const METALLI = [null, ['#f6c39a', '#c9764a', '#7d3f22', '#5b2a14'], ['#ffffff', '#bccbcd', '#758a8e', '#465a5e'], ['#fff0b8', '#f7b92e', '#ad6c08', '#7a4803']], NOMI = ['', 'Bronzo', 'Argento', 'Oro']; let nid = 0;
const VELE = `M33.5 11C41 22 45 33 45.5 43.5H33.5zM30.5 17C26 26 22 35 20.5 43.5H30.5zM16.5 46.5H48C45.5 51.5 40 53.5 32 53.5S19 51.5 16.5 46.5z`;
export const disco = (n, px = 34) => { const m = METALLI[n], s = `<svg class="disco" viewBox="0 0 64 64" width="${px}" height="${px}" role="img" aria-label="${m ? T(NOMI[n]) : ''}">`; if (!m) return s.replace('role="img" aria-label=""', 'aria-hidden="true"') + `<circle cx="32" cy="32" r="28.5" fill="none" stroke="currentColor" stroke-width="2.5" opacity=".28"/><path d="${VELE}" fill="currentColor" opacity=".16"/></svg>`; const a = 'dm' + ++nid, b = a + 'b';
  return s + `<defs><linearGradient id="${a}" x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="${m[0]}"/><stop offset=".45" stop-color="${m[1]}"/><stop offset="1" stop-color="${m[2]}"/></linearGradient><linearGradient id="${b}" x1=".85" y1="1" x2=".15" y2="0"><stop offset="0" stop-color="${m[0]}"/><stop offset=".55" stop-color="${m[1]}"/><stop offset="1" stop-color="${m[2]}"/></linearGradient></defs><circle cx="32" cy="32" r="31" fill="url(#${b})"/><circle cx="32" cy="32" r="26.5" fill="url(#${a})"/><svg x="-.9" y="-.9"><path d="${VELE}" fill="${m[0]}" opacity=".75"/></svg><path d="${VELE}" fill="${m[3]}"/></svg>`; };

// una soglia e' un numero tondo: 1:20 e non 1:20,0
const tondo = (id, v) => scrivi(id, v).replace(/[.,]0(?!\d)/, '');

// ---------- le boe nel lago: quelle della regata, una per volta ----------
export class Campo {
  constructor(scene, S) {
    const L = [1e5, 1e5], c = new Course(new THREE.Scene(), { windMark: L, leeMark: L, pin: L, com: L, dir: Math.PI, up: [0, -1], rt: [-1, 0] }); this.g = new THREE.Group(); scene.add(this.g); this.race = S.race; this.com = null; this.flags = [];
    this.items = [[0, 0], ...(S.flotta.corsie || [])].flatMap(([x, y], k) => S.sfida.boe.map(b => (k ? { x: b.x + x, y: b.y + y, lato: b.lato, id: '' } : b))).map(b => { // in rete si vedono anche quelle degli altri, ognuna nella sua corsia
      const o = (b.lato < 0 ? c.wm : c.lm).clone(); o.traverse(m => (m.castShadow = true)); this.g.add(o); return { o, x: b.x, y: b.y, h: 0, id: b.id }; }); // arancio si lascia a sinistra, gialla a destra
  }
  update(t, onde) { Course.prototype.update.call(this, t, onde); }
  linea() { }
}

// ---------- menu, foglio, record ----------
export class SfideUI {
  // a: { cfg, store, begin, toMenu, rivedi, puoRivedere, inDue, due, refresh, folla }
  constructor(a) { this.a = a; const c = a.cfg; c.sfide = { sel: 'partenza', fatte: {}, ...c.sfide }; this.volte = {}; this.giu = new Set(); addEventListener('keydown', e => this.tasto(e)); addEventListener('keyup', e => this.giu.delete(e.code)); }
  get attive() { return this.a.cfg.mode === 'sfide'; }
  get sel() { const L = possibili(this.a.inDue()); return L.find(q => q.id === this.a.cfg.sfide.sel) || L[0]; }
  get modo() { return this.a.inDue() ? 'due' : this.a.cfg.role; }
  get vento() { return this.sel.o.wind; }
  fatta(id, modo = this.modo) { return this.a.cfg.sfide.fatte[id + ':' + modo] || null; } // [valore, medaglia]
  opzioni(base) { return opzioni(this.sel.id, base); }
  // la medaglia che viene dopo quella presa, e che cosa ci vuole
  prossima(q, n, modo) { const s = q.soglie[modo]; return n >= 3 ? null : [n + 1, s[n]]; }

  elenco(M) { M.replaceChildren(this.carte(possibili(this.a.inDue()), this.sel, this.modo, q => { this.a.cfg.sfide.sel = q.id; this.a.store(); this.a.refresh(); })); }
  // una carta per sfida, con la medaglia che si ha gia'
  carte(L, io, modo, scelta) {
    L = [...L]; if (modo === 'due') L.sort((p, q) => !!q.due - !!p.due); const l = E('div', 'sfide'); l.setAttribute('role', 'radiogroup'); l.setAttribute('aria-label', T('Sfide'));
    for (const q of L) { const f = this.fatta(q.id, modo), b = E('button'); b.type = 'button'; b.dataset.v = q.id; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(q === io)); b.innerHTML = disco(f?.[1] || 0); const t = E('span'); t.append(E('b', null, T(q.nome))); if (f) t.append(E('em', null, scrivi(q.id, f[0]))); b.append(t); b.onclick = () => scelta(q); l.append(b); }
    return l;
  }
  // sopra a «Salpa»: che cosa si fa, e che cosa ci vuole per la prossima medaglia
  mira(q = this.sel, modo = this.modo) { const f = this.fatta(q.id, modo), p = this.prossima(q, f?.[1] || 0, modo); return T(q.riga) + (p ? ' · ' + T(NOMI[p[0]]) + ': ' + tondo(q.id, p[1]) : ''); }
  // chi si e' lo si sceglie prima dell'elenco: medaglie e record sono di quel ruolo. Negli altri giochi il ruolo torna al suo posto
  posto() { const r = $('ruoli'), m = $('modex'), s = this.attive; if (s !== (r.nextElementSibling === m)) s ? m.before(r) : $('avv').after(r); $('panel').classList.toggle('sf', s); }
  // si parte. La riga che spiega si dice finche' non la si e' fatta una volta; i tasti in basso solo al primo tentativo
  parte(S, ui) { const id = S.sfida.id, rete = !!S.flotta.gioco; if (rete) S.msg = { txt: T(S.sfida.d.riga), prio: 5, dur: 1.5 }; const n = this.volte[id] = (this.volte[id] || 0) + 1; this.ultima = id; if (!rete && n < 3 && !this.fatta(id, S.sfida.modo)) S.say(T(S.sfida.d.riga), 5, 3.6); if (n > 1) ui.keysT = 0; return n; }

  // il foglio: medaglia, risultato, record, quanto manca alla prossima
  // e.prima: il record di prima di questa volta. In una stanza il foglio si rifa' quando finiscono gli altri, e il nuovo record deve restare scritto
  // rete: { torna, ancora }, quando la si e' fatta in una stanza: i tasti sono altri, e sotto c'e' com'e' andata agli altri (js/rete/schermi.js)
  fine(S, e = S.over.sfida, rete = null) {
    const q = sfida(e.id), c = this.a.cfg.sfide, k = e.id + ':' + e.modo, f = e.prima !== undefined ? e.prima : (e.prima = c.fatte[k] || null), ok = e.valore !== null, rec = ok && meglio(e.id, e.valore, f?.[0]), n = Math.max(e.medaglia, f?.[1] || 0); if (rec) c.fatte[k] = [Math.round(e.valore * 1000) / 1000, n]; this.a.store();
    const m = $('emed') || (() => { const x = E('div'); x.id = 'emed'; $('etit').before(x); return x; })(); m.innerHTML = disco(e.medaglia, 132); m.className = e.medaglia ? 'm' + e.medaglia : ''; m.hidden = false; $('end').classList.add('sfida'); $('eclas').replaceChildren(); $('estat').replaceChildren();
    const grande = t => t[0].toUpperCase() + t.slice(1), causa = /[:：]/.test(e.causa || '') && grande(e.causa.replace(/^[^:：]+[:：]\s*/, '')); // di una scuffia si dice il perche': e' quello che serve per rifarla
    $('etit').textContent = !ok ? T(e.perche || 'Tempo scaduto') : e.id === 'partenza' ? grande(T('persi {0} m', num(e.valore))) : scrivi(e.id, e.valore); const r = [ok || !causa ? T(q.nome) : causa]; if (ok && e.perche) r.push(causa || T(e.perche)); if (!ok && e.fatte) r.push(T('{0} di {1}', e.fatte, q.quante)); if (e.oltre !== null && !ok) r.push(T('{0} m oltre la linea', num(e.oltre))); if (e.pena) r.push('+' + T('{0} s', e.pena)); $('etxt').textContent = r.join(' · ');
    const p = this.prossima(q, n, e.modo), st = []; if (rec && f && scrivi(e.id, f[0]) !== scrivi(e.id, e.valore)) st.push([T('Nuovo record'), T('prima {0}', scrivi(e.id, f[0]))]); else if (f) st.push([T('Record'), scrivi(e.id, f[0])]);
    if (p) st.push([T(NOMI[p[0]]), tondo(e.id, p[1]) + (ok && e.medaglia < p[0] ? '  (' + this.manca(q, e.valore, p[1]) + ')' : '')]);
    const V = e.voti; if (V && e.mosse.length) for (const [k, t] of [['insieme', 'Insieme'], ['momento', 'Al momento giusto'], ['piatta', 'Barca piatta'], ['veloce', 'Velocità tenuta']]) if (V[k] !== undefined) st.push([T(t), Math.round(100 * V[k]) + (k === 'insieme' && Math.abs(V.dopo) > .25 ? `  (${T(V.dopo > 0 ? 'Prodiere' : 'Timoniere')} +${T('{0} s', num(Math.abs(V.dopo)))})` : '')]); // chi dei due arriva dopo, e di quanto: e' la cosa che serve sapere per rifarla
    $('estat').innerHTML = st.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); const t0 = performance.now(), B = (t, g, pri) => { const b = E('button', pri ? 'pri' : '', T(t)); b.type = 'button'; b.onclick = () => { if (performance.now() - t0 > 350) g(); }; return b; }; // un tasto ancora premuto dalla sfida non deve farla ripartire
    if (rete) { this.riprova = null; const bt = [...(rete.ancora ? [B('Riprova', rete.ancora, 1)] : []), B('Torna alla stanza', rete.torna, !rete.ancora)]; if (this.a.puoRivedere) bt.push(B('Rivedi', () => this.a.rivedi())); $('ebtn').replaceChildren(...bt); $('end').hidden = false; bt[0].focus(); this.S = S; return; }
    this.riprova = () => { if (S.duo) this.a.due.vai = true; this.a.begin(true); }; const bt = [B('Riprova', this.riprova, 1), B('Prossima', () => { const L = possibili(e.modo === 'due'); c.sel = L[(L.indexOf(q) + 1) % L.length].id; this.a.store(); this.riprova(); })]; if (this.a.puoRivedere) bt.push(B('Rivedi', () => this.a.rivedi())); bt.push(B('Menu', () => this.a.toMenu())); $('ebtn').replaceChildren(...bt); $('end').hidden = false; bt[0].focus(); this.S = S;
  }
  manca(q, v, s) { const d = Math.abs(letto(q.id, v) - s); return q.misura === 'tempo' ? T('mancano {0} s', num(d)) : q.misura === 'nodi' ? T('mancano {0} nodi', num(d)) : q.misura === 'metri' ? T('mancano {0} m', d < 10 ? num(d) : Math.round(d)) : T('mancano {0} punti', Math.ceil(d)); }
  // --- in una stanza ---
  // quali si possono fare: quelle in due solo se in due ci sono tutte le barche
  inStanza(tuttiInDue) { return insieme(tuttiInDue); }
  di(id) { return sfida(id); }
  // com'e' andata a uno: medaglia e numero, da mettere in fila
  voce(id, modo, v) { const d = E('dd', null); d.innerHTML = disco(medaglia(id, modo, v), 22); d.append(v === null || v === undefined ? T('non riuscita') : scrivi(id, v)); return d; }
  // il foglio di fine regata torna com'era
  pulisci() { $('end').classList.remove('sfida'); if ($('emed')) $('emed').hidden = true; }
  // in due si riparte con le due maiuscole, come sempre
  tasto(e) { if (!/^Shift/.test(e.code) || $('end').hidden || !$('end').classList.contains('sfida') || !this.S?.duo) return; this.giu.add(e.code); if (this.giu.size > 1) { this.giu.clear(); this.riprova?.(); } }
}
export { SFIDE, sfida, PESI };
