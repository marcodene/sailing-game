// «La mia barca»: dove si sceglie come e' vestita (js/aspetto.js). Un pannello al posto del menu, con la barca vera che naviga dietro e cambia mentre si sceglie, vista da dove quella parte si vede meglio; col dito o col mouse la si gira.
// Il DOM nasce qui; in main.js ci sono solo i ganci. Una scelta ancora chiusa mostra il livello che la apre, e basta
import * as THREE from '../vendor/three.module.min.js';
import { $ } from './ui.js';
import { T } from './lingua.js';
import { clamp, lerp } from './wind.js';
import { COLORI, DISEGNI, CAPI, BANDIERA, SEGNI, NAZIONI, leggi, scrivi, stile, numeroBuono, permesso } from './aspetto.js';
import { bandiera, conBandiera } from './bandiere.js';
import { gennaker, pannelli, segno } from './tele.js';
import { genTex } from './sails.js';
import { afferra } from './tocco.js';
const E = (tag, cl, testo, ...figli) => { const e = document.createElement(tag); if (cl) e.className = cl; if (testo != null) e.textContent = testo; e.append(...figli); return e; }, V = (x, y, z) => new THREE.Vector3(x, y, z);
// Un elenco che si ridisegna a ogni scelta: il bottone che si era premuto non c'e' piu', e il fuoco torna sul suo gemello, cosi' Tab riparte da li'. Chi ha usato il mouse pero' non deve vedersi spuntare attorno il bordo del fuoco: quello torna col primo tasto (.topo, barca.css)
export function ridisegna(M, chiave, f) { const e = document.activeElement, io = e && M.contains(e) ? e.dataset[chiave] : null, visto = io != null && !!tastiera(M); f(); const q = io != null && M.querySelector(`[data-${chiave}="${io}"]`); if (!q) return; M.classList.toggle('topo', !visto); q.focus({ preventScroll: true }); }
addEventListener('keydown', () => { for (const e of document.querySelectorAll('.topo')) e.classList.remove('topo'); }, true);
// chi ha il fuoco qui dentro, se ci e' arrivato coi tasti
export const tastiera = M => { const e = document.activeElement; return e && M.contains(e) && e.matches(':focus-visible') ? e : null; };
const PARTI = [['gen', 'Gennaker'], ['vele', 'Randa e fiocco'], ['scafo', 'Scafo'], ['t', 'Timoniere'], ['p', 'Prodiere'], ['num', 'Numero']];
// Da dove si guarda ogni parte: [occhio, che cosa], metri sulla barca (avanti, su, sopravvento), e quanti metri in alto e in largo devono starci. I due si guardano dal viso
const VISTE = {
  '29er': { gen: [[9.5, 2.4, -8.2], [1.3, 2.75, -1.4], 6.6, 5.2], vele: [[-2.6, 2.6, 10], [-.1, 3.15, 0], 6.4, 5], scafo: [[6.0, 1.45, 6.6], [.10, .36, .2], 1.4, 4.0], num: [[-2.6, 3.2, 10], [-.35, 3.7, 0], 3.6, 3.2] },
  '49er': { gen: [[12.5, 3.2, -11], [1.5, 3.9, -1.9], 9.2, 7.2], vele: [[-3.4, 3.4, 13], [-.2, 4.2, 0], 8.6, 6.6], scafo: [[6.8, 1.75, 7.4], [-.05, .42, .3], 1.6, 4.5], num: [[-3.4, 4.2, 13], [-.5, 5.0, 0], 4.8, 4.2] },
};
export const GENTE = { t: ['helm', [-1.0, .42, 2.5]], p: ['crew', [2.6, .35, 1.1]] };

export class BarcaUI {
  // a: { cfg, store, vesti(), model(), S(), livello(), vinti(), sotto(x, y): quota dell'acqua }
  constructor(a) {
    this.a = a; this.aperta = false; this.parte = 'gen'; this.az = this.el = 0; this.zoom = 1; this.o = V(0, 0, 0); this.q = V(0, 0, 0); this.pr = V(0, 0, 0); if (!document.getElementById('barcss')) { const l = E('link'); l.id = 'barcss'; l.rel = 'stylesheet'; l.href = new URL('../barca.css', import.meta.url); document.head.append(l); }
    const b = this.bottone = E('button'); b.type = 'button'; b.id = 'bmia'; b.onclick = () => this.apri(); $('panel').querySelector('header').append(b); const m = this.el_ = E('section'); m.id = 'mia'; m.hidden = true; $('panel').after(m); this.testi();
    m.addEventListener('keydown', e => { if (e.code === 'Escape') { e.preventDefault(); this.chiudi(); } if (e.code !== 'Tab') e.stopPropagation(); }); // qui dentro si scrivono numeri e si scorrono colori: i tasti del gioco non c'entrano
    addEventListener('keydown', e => { if (e.code === 'Escape' && this.aperta) this.chiudi(); }); const M = $('menu'), dita = new Map(), lungo = () => { const [p, q] = [...dita.values()]; return Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; }; let giu = null; afferra(M, e => { if (!this.aperta || e.target.closest('#mia')) return false; document.activeElement?.blur(); return true; }); M.addEventListener('pointerdown', e => { if (!this.aperta || e.target.closest('#mia')) return; if (e.pointerType === 'touch') dita.set(e.pointerId, [e.clientX, e.clientY]); giu = dita.size > 1 ? null : [e.clientX, e.clientY, this.az, this.el]; }); addEventListener('pointermove', e => { if (dita.size === 2 && dita.has(e.pointerId)) { const l = lungo(); dita.set(e.pointerId, [e.clientX, e.clientY]); this.zoom = clamp(this.zoom * l / lungo(), .45, 1.8); return; } if (!giu) return; this.az = giu[2] - (e.clientX - giu[0]) * .007; this.el = clamp(giu[3] + (e.clientY - giu[1]) * .005, -.35, .9); }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { giu = null; dita.delete(e.pointerId); }); // un dito o il mouse la fa girare, due dita o la rotella la avvicinano
    M.addEventListener('wheel', e => { if (this.aperta && !e.target.closest('#mia')) this.zoom = clamp(this.zoom * Math.exp(e.deltaY * .0012), .45, 1.8); }, { passive: true });
  }
  testi() { this.bottone.textContent = T('La mia barca'); }
  get riga() { return permesso(this.a.cfg.aspetto, this.a.livello(), this.a.vinti()); }
  apri(parte) { const t = tastiera($('panel')); if (parte) this.parte = parte; this.aperta = true; this.az = this.el = 0; this.zoom = 1; this.fatta = false; $('panel').hidden = true; this.el_.hidden = false; $('menu').classList.add('mia'); $('menu').scrollTop = 0; this.disegna(); if (t) this.el_.querySelector('.mparti [aria-checked=true]')?.focus({ preventScroll: true }); }
  chiudi() { if (!this.aperta) return; const t = tastiera(this.el_); this.aperta = false; this.el_.hidden = true; $('panel').hidden = false; $('menu').classList.remove('mia'); this.a.chiusa(); if (t) this.bottone.focus({ preventScroll: true }); }

  // ---------- il pannello ----------
  // una scelta: si scrive nella riga, si salva, e la barca dietro si cambia subito
  metti(k, v) { const o = leggi(this.riga); o[k] = v; if (k === 'gen') o.g1 = o.g2 = o.g3 = 0; if (k === 'vele') o.v2 = 0; if (k === 'scafo') o.s1 = o.s2 = 0; const s = scrivi(o); if (s) this.a.cfg.aspetto = s; else delete this.a.cfg.aspetto; this.a.store(); this.a.vesti(); this.disegna(); }
  disegna() {
    const o = leggi(this.riga), S = stile(o), p = this.parte, l = this.a.livello(), M = this.el_, top = M.querySelector('.mscelte')?.scrollTop || 0;
    const via = E('button', 'pri', T('Fatto')); via.type = 'button'; via.dataset.k = 'via'; via.onclick = () => this.chiudi(); const parti = E('div', `seg mparti`); parti.setAttribute('role', 'radiogroup'); parti.setAttribute('aria-label', T('La mia barca')); for (const [k, n] of PARTI) { const b = E('button', null, T(n)); b.type = 'button'; b.dataset.k = 'parte' + k; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(k === p)); b.onclick = () => { this.parte = k; this.az = this.el = 0; this.zoom = 1; this.disegna(); }; parti.append(b); }
    const C = E('div', 'mscelte'), colori = (k, da, che, chiuso) => this.colori(o, k, da, l, che, chiuso), L = [];
    if (p === 'gen' || p === 'vele' || p === 'scafo') { const D = DISEGNI[p], q = { gen: 'g', vele: 'v', scafo: 's' }[p], g = E('div', `mdis ${p}`); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', T('Disegno')); D.forEach((d, i) => g.append(this.scelta(p + i, T(d.nome), i === o[p], d.da > l ? d.da : 0, this.figura(p, i, o, S), () => this.metti(p, i)))); L.push(g); D[o[p]].c.forEach((d, i) => L.push(colori(q + (i + 1), d, D[o[p]].c.length > 1 ? T('Colore {0}', i + 1) : T('Colore')))); if (p === 'vele') L.push(this.insegne(o, l)); }
    else if (p === 'num') { L.push(this.numero(o)); if (BANDIERA.da <= l && conBandiera(o.naz)) L.push(this.spunta(o)); }
    else for (const c of CAPI) L.push(colori(p + c.id, this.serie(p, c.id), T(c.nome), c.da > l ? c.da : 0));
    C.append(...L); ridisegna(M, 'k', () => { M.replaceChildren(E('header', null, null, E('h1', null, T('La mia barca')), via), parti, C); C.scrollTop = top; });
  }
  // un bottone con dentro una figura. chiuso: il livello che lo apre, zero se e' aperto
  scelta(k, nome, si, chiuso, figura, f, sotto) { const b = E('button', chiuso ? 'no' : ''); b.type = 'button'; b.dataset.k = k; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(si)); b.setAttribute('aria-label', chiuso ? nome + ', ' + T('livello {0}', chiuso) : nome); b.title = nome; b.append(figura); if (chiuso) b.append(E('em', null, sotto || String(chiuso))); b.disabled = !!chiuso; b.onclick = f; return b; }
  // una fila di colori. Il primo e' quello di sempre; chiuso: tutta la fila e' ancora chiusa
  colori(o, k, serie, l, nome, chiuso = 0) {
    const g = E('div', 'mcol'), h = E('h2', null, nome); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', nome); const pezza = (c, i) => { const s = E('i'); s.style.setProperty('--c', c); if (!i) s.className = 'serie'; return s; };
    if (chiuso) { const f = E('p', 'mchiuso', T('Livello {0}', chiuso)); return E('div', 'mfila', null, h, f); } g.append(this.scelta(k + 0, T('Come sempre'), !o[k], 0, pezza(serie, 0), () => this.metti(k, 0)), ...COLORI.map((c, i) => this.scelta(k + (i + 1), T(c.nome), o[k] === i + 1, c.da > l ? c.da : 0, pezza(c.hex, 1), () => this.metti(k, i + 1)))); return E('div', 'mfila', null, h, g);
  }
  // com'e' vestita la gente se non si sceglie niente
  serie(p, k) { return { t: { giub: '#129c8c', capp: '#e9eae8', maglia: '#33363a', muta: '#33363a' }, p: { giub: '#f0a916', capp: '#26304a', maglia: '#33363a', muta: '#33363a' } }[p][k]; }
  // la bandiera della nazione sulla randa, e il segno dei campionati vinti: uno per campionato, si aprono vincendoli
  insegne(o, l) {
    const vinti = this.a.vinti(), g = E('div', `mdis segni`); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', T('Segno')); const f = i => { const c = E('canvas'); c.width = c.height = 72; if (i) { const q = c.getContext('2d'); q.translate(36, 36); q.scale(29, 29); segno(q, i); } return c; };
    SEGNI.forEach((s, i) => g.append(this.scelta('segno' + i, s ? T(s.nome) : T('Senza'), o.segno === i, s && !vinti.includes(s.di) ? 1 : 0, f(i), () => this.metti('segno', i), s && T(this.a.breve(s.di))))); for (const b of g.querySelectorAll('.no')) b.setAttribute('aria-label', b.title + ', ' + b.querySelector('em').textContent);
    const L = [E('div', 'mfila', null, E('h2', null, T('Campionati vinti')), g)]; if (conBandiera(o.naz)) L.unshift(BANDIERA.da <= l ? this.spunta(o) : E('div', 'mfila', null, E('h2', null, T('Bandiera sulla randa')), E('p', 'mchiuso', T('Livello {0}', BANDIERA.da)))); return E('div', 'mgruppo', null, ...L);
  }
  spunta(o) { const b = E('button', 'mspunta'); b.type = 'button'; b.dataset.k = 'band'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(!!o.band)); const c = E('canvas'); c.width = 60; c.height = 40; bandiera(c.getContext('2d'), o.naz, 0, 0, 60, 40); b.append(c, E('span', null, T('Bandiera sulla randa')), E('i')); b.onclick = () => this.metti('band', o.band ? 0 : 1); return b; }
  numero(o) {
    const s = E('select'), n = E('input'), fila = (t, e) => { const l = E('label', 'mfila', null, E('h2', null, T(t)), e); return l; }; s.dataset.k = 'naz'; for (const q of NAZIONI) { const v = E('option', null, q); v.value = q; v.selected = q === o.naz; s.append(v); } s.onchange = () => this.metti('naz', s.value);
    n.type = 'text'; n.inputMode = 'numeric'; n.maxLength = 4; n.autocomplete = 'off'; n.value = o.num; n.dataset.k = 'num'; n.oninput = () => { n.value = n.value.replace(/\D/g, ''); clearTimeout(this.tN); this.tN = setTimeout(() => { if (numeroBuono(n.value) && numeroBuono(n.value) !== leggi(this.riga).num) { const v = n.value; this.metti('num', v); const q = this.el_.querySelector('[data-k=num]'); q?.setSelectionRange(v.length, v.length); } }, 350); }; n.onblur = () => { if (!numeroBuono(n.value)) n.value = leggi(this.riga).num; }; return E('div', 'mnum', null, fila('Nazione', s), fila('Numero velico', n));
  }

  // ---------- le figurine ----------
  // Un disegno in piccolo, coi colori scelti se e' quello che si ha addosso, coi suoi altrimenti
  figura(p, i, o, S) {
    const c = E('canvas'), g = c.getContext('2d'), io = i === o[p], C = io ? S[p].c : DISEGNI[p][i].c, barca = this.a.model().Z.id; if (p === 'gen') {
      c.width = 76; c.height = 84; g.beginPath(); g.moveTo(11, 3); g.bezierCurveTo(34, 12, 78, 46, 70, 72); g.quadraticCurveTo(40, 86, 5, 80); g.quadraticCurveTo(4, 36, 11, 3); g.closePath(); g.clip(); const f = E('canvas'); f.width = f.height = 256; if (i) gennaker(f.getContext('2d'), 256, 256, { d: i, c: C, barca, naz: o.naz, num: o.num }); else { const t = genTex(C[0], C[1], false); f.getContext('2d').drawImage(t.image, 0, 0, 256, 256); t.dispose(); }
      for (let y = 0; y < 84; y++) { const v = y / 84, a = lerp(11, 5, v), b = lerp(13, 72, Math.min(1, v * 1.16) ** .72); g.drawImage(f, 0, v * 256, 256, 3.2, a, y, b - a, 1.2); }
    } else if (p === 'vele') { // randa e fiocco affiancati, sul fondo della loro tela
      c.width = 84; c.height = 84; const nera = barca === '49er', vela = (x0, y0, larga, alta, dir, chi) => { const f = E('canvas'); f.width = 128; f.height = 256; const q = f.getContext('2d'), k = v => 1 - v * (chi === 'randa' ? .80 : .93), H = 5.2, B = chi === 'randa' ? 2.26 : 1.66; q.fillStyle = nera ? i === 3 ? '#8d959b' : '#33363a' : i === 3 ? '#4a5560' : '#c9d5dc'; q.fillRect(0, 0, 128, 256); pannelli(q, 128, 256, { d: i, c: C }, { corda: v => B * k(v), H, chi, nera }); q.fillStyle = nera ? '#55595e' : C[0]; for (const v of chi === 'randa' ? [.287, .554, .752] : [.34, .66]) q.fillRect(0, 256 * (1 - v) - 3, 128, 7); q.fillRect(0, 246, 128, 10); if (nera && chi === 'randa') { q.fillStyle = S.vele.scelto && io ? C[0] : '#d5d9db'; q.fillRect(38, 74, 52, 20); } for (let y = 0; y < alta; y++) { const v = 1 - y / alta, l = larga * k(v); g.drawImage(f, 0, (1 - v) * 256, 128, 3.4, dir > 0 ? x0 : x0 - l, y0 + y, l, 1.2); } }; vela(47, 2, 34, 78, -1, 'randa'); vela(50, 22, 28, 60, 1, 'fiocco');
    } else { c.width = 124; c.height = 44; scafetto(g, i, C); } return c;
  }

  // ---------- la camera ----------
  // Si guarda con l'orizzonte dritto: la barca sbanda, chi la guarda no. La parte scelta sta in mezzo allo spazio che il pannello lascia libero, di fianco o sopra
  camera(cam, dt) {
    if (!this.aperta) { if (this.spostata) { cam.clearViewOffset(); this.spostata = false; } return false; } const S = this.a.S(), b = S.b, m = this.a.model(), Q = VISTE[m.Z.id] || VISTE['29er'], w = this.lato = this.lato === undefined || Math.abs(b.TWA) < 2.6 ? b.windSide : this.lato, G = GENTE[this.parte], W = innerWidth, H = innerHeight, r = this.el_.getBoundingClientRect(), sotto = r.width > W * .9, lx = sotto ? W : W - r.right, ly = sotto ? r.top : H; let [oc, che, alto, largo] = Q[this.parte] || [];
    const psi = this.psi = this.fatta ? this.psi + (((b.psi - this.psi + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * Math.min(1, dt * 3) : b.psi, s = Math.sin(psi), c = Math.cos(psi), mondo = ([f, u, z], o) => o.set(b.x + s * f + c * z * w, u + this.h, -(b.y + c * f - s * z * w)); this.h = this.fatta ? this.h + (b.heave - this.h) * Math.min(1, dt * 2.5) : b.heave;
    if (G) { const u = m[G[0]].eye, M = m.root.matrixWorld; this.pr.copy(u).applyMatrix4(M); this.pr.y -= .42; const d = G[1]; this.o.set(this.pr.x + s * d[0] + c * d[2] * w, this.pr.y + d[1], this.pr.z - (c * d[0] - s * d[2] * w)); alto = 1.75; largo = 1.5; } else { mondo(che, this.pr); mondo(oc, this.o); }
    this.q.lerp(this.pr, this.fatta ? Math.min(1, dt * 7) : 1); const D = this.o.clone().sub(this.pr); let d = D.length(), az = Math.atan2(D.x, D.z) + this.az + .16 * Math.sin((this.t = (this.t || 0) + dt) * .32), el = clamp(Math.asin(D.y / d) + this.el, -.12, 1.3); if (this.az0 === undefined || !this.fatta) { this.az0 = az; this.el0 = el; this.d0 = 0; } const giro = ((az - this.az0 + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, k = this.fatta ? Math.min(1, dt * 5) : 1; this.az0 += giro * k; this.el0 += (el - this.el0) * k; az = this.az0; el = this.el0;
    // quanto lontano: l'oggetto sta tutto nello spazio libero, con un po' d'aria attorno
    const fov = G ? 26 : 34, t = Math.tan(fov * Math.PI / 360), serve = Math.max(alto * 1.16 / (2 * t * ly / H), largo * 1.16 / (2 * t * lx / H)) * this.zoom; this.d0 = this.d0 ? this.d0 + (serve - this.d0) * k : serve; d = this.d0;
    cam.position.set(this.q.x + Math.sin(az) * Math.cos(el) * d, this.q.y + Math.sin(el) * d, this.q.z + Math.cos(az) * Math.cos(el) * d); cam.position.y = Math.max(cam.position.y, this.a.sotto(cam.position.x, -cam.position.z) + .35); cam.up.set(0, 1, 0); cam.lookAt(this.q); cam.fov = fov; cam.setViewOffset(W, H, sotto ? 0 : -r.right / 2, sotto ? (H - r.top) / 2 : 0, W, H); this.spostata = true; this.fatta = true; return true;
  }
}
// lo scafo di profilo, con quello che ci si dipinge: le stesse forme dello shader (js/hull3d.js, LIVREA), in piccolo
function scafetto(g, d, [a, b]) {
  const X = x => 6 + (x + 2.2) / 4.5 * 112, Y = y => 24 - y * 62, fianco = () => { g.beginPath(); g.moveTo(X(-2.2), Y(.10)); g.lineTo(X(2.24), Y(.09)); g.quadraticCurveTo(X(2.34), Y(0), X(2.02), Y(-.16)); g.quadraticCurveTo(X(1.0), Y(-.30), X(-.2), Y(-.31)); g.lineTo(X(-2.2), Y(-.27)); g.closePath(); }, linea = (f, l, c) => { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); for (let i = 0; i <= 60; i++) { const x = -2.3 + 4.6 * i / 60; if (i) g.lineTo(X(x), Y(f(x))); else g.moveTo(X(x), Y(f(x))); } g.stroke(); }, sotto = (f, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(X(-2.3), Y(-.4)); for (let i = 0; i <= 60; i++) { const x = -2.3 + 4.6 * i / 60; g.lineTo(X(x), Y(f(x))); } g.lineTo(X(2.3), Y(-.4)); g.closePath(); g.fill(); };
  fianco(); g.fillStyle = '#eceeed'; g.fill(); g.save(); g.clip(); if (d === 0) linea(() => 0, 1.6, a); else if (d === 2) { linea(() => .005, 2.4, a); linea(() => -.045, 1.1, b); } else if (d === 3) linea(() => -.05, 6.4, a); else if (d === 4) { g.fillStyle = a; g.beginPath(); g.moveTo(X(.62), Y(-.4)); g.lineTo(X(1.02), Y(.2)); g.lineTo(X(2.4), Y(.2)); g.lineTo(X(2.4), Y(-.4)); g.fill(); g.strokeStyle = b; g.lineWidth = 2; g.beginPath(); g.moveTo(X(.52), Y(-.4)); g.lineTo(X(.92), Y(.2)); g.stroke(); } else if (d === 5) { const w = x => -.12 + .055 * Math.sin(x * 3.1 + .7) + .02 * Math.sin(x * 6.9) - .2 * clamp((x - .5) / .8, 0, 1); sotto(w, a); linea(x => w(x) + .03, 1.3, b); } else if (d === 6) { const z = x => { const t = x * 1.05 + .3, s = t - Math.floor(t); return -.15 + .135 * (s < .74 ? s / .74 : (1 - s) / .26); }; g.save(); g.beginPath(); g.rect(0, 0, X(1.16), 60); g.clip(); linea(z, 5, b); linea(z, 3.2, a); g.restore(); } else if (d === 7) { sotto(() => -.012, a); linea(() => .02, 1.1, b); }
  g.restore(); fianco(); g.strokeStyle = 'rgba(12,40,48,.45)'; g.lineWidth = 1; g.stroke();
}
