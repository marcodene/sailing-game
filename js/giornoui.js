// La regata del giorno a schermo: nel menu il vento di oggi e la classifica, in acqua il fantasma del migliore, alla fine il foglio. Il DOM nasce qui; in main.js e ui.js ci sono solo i ganci. I conti stanno in js/giorno.js.
// Dentro Claude, o quando il servizio non risponde, resta la stessa regata: ci si misura con il proprio tempo migliore, e il fantasma e' il proprio.
import * as THREE from '../vendor/three.module.min.js';
import { $ } from './ui.js';
import { T, num, lang } from './lingua.js';
import { Registro } from './registro.js';
import { Waves, smooth } from './wind.js';
import { condizioni, giornoDi, scelte, partita, pacco, strizza, Passo } from './giorno.js';
const E = (tag, cl, testo) => { const e = document.createElement(tag); if (cl) e.className = cl; if (testo != null) e.textContent = testo; return e; }, B = (t, f, cl) => { const b = E('button', cl, T(t)); b.type = 'button'; b.onclick = f; return b; };
export const tempo = t => { const c = Math.floor(t * 100 + 1e-6), s = c % 6000; return Math.floor(c / 6000) + ':' + (s < 1000 ? '0' : '') + num(s / 100, 2); }; // i centesimi si troncano, come nei cronometri
const data = g => new Intl.DateTimeFormat(lang(), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(g + 'T12:00:00Z')), pulito = t => [...String(t || '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('');
const rete = () => !!document.querySelector('meta[name=rete]'), VECCHIA = 25e3; // la classifica nel menu si rilegge ogni tanto, solo mentre la si guarda

// un cassetto del browser per il proprio fantasma (un quarto di mega): se non si apre, pazienza, vale finche' la pagina resta aperta
const cassetto = (come, f) => new Promise((si, no) => { try { const q = indexedDB.open('sailing-game', 1); q.onupgradeneeded = () => q.result.createObjectStore('giorno'); q.onerror = () => no(q.error); q.onsuccess = () => { const t = q.result.transaction('giorno', come), r = f(t.objectStore('giorno')); t.oncomplete = () => { q.result.close(); si(r?.result); }; t.onerror = () => { q.result.close(); no(t.error); }; }; } catch (e) { no(e); } });

// ---------- la barca trasparente ----------
// E' una delle barche leggere della flotta, che in questa regata non serve a nessuno, con addosso un velo solo. Non tocca l'acqua, non fa ombra, non si specchia, non manda aria sporca: c'e' solo da vedere.
const LONTANO = 11, VICINO = 4.5, OCCHIO = [5, 9]; // metri: piu' vicina di cosi' alla mia svanisce, altrimenti alla partenza sarebbero una dentro l'altra; e svanisce anche se passa addosso a chi guarda
class Spettro {
  constructor(f, R, nome, t) {
    this.f = f; this.R = R; this.nome = nome; this.t = t; /* in quanto ha finito */ this.b = Registro.nuova(R.classe); this.e = { leg: '', lap: 1 }; this.k = 0; const velo = new THREE.MeshStandardMaterial({ color: '#e6f6ff', roughness: .85, metalness: 0, envMapIntensity: .9, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }); velo.forceSinglePass = true;
    const V = f.m.rig, L = [f.l.corpo, V.rb?.m, ...[f.grandi, f.piccole].flatMap(S => Object.values(S).map(s => s.m))].filter(Boolean); this.vestiti = L.map(m => [m, m.material, m.renderOrder]); this.veli = L.map(m => { const v = velo.clone(); v.forceSinglePass = true; v.userData = m.material.userData; m.material = v; m.renderOrder = 30; if (m === V.rb?.m) v.visible = false; return v; }); /* niente filetti. Chi muove le vele scrive nelle manopole della loro stoffa: le manopole restano, anche se nessuno le guarda */
    f.reset(true); this.ombre = f.ombre; f.ombre = () => { }; f.om = null; for (const m of [f.sagoma, ...L]) m.castShadow = false;
  }
  via() { for (const [m, mat, o] of this.vestiti) { m.material = mat; m.renderOrder = o; } delete this.f.ombre; this.f.om = undefined; this.f.reset(false); for (const v of this.veli) v.dispose(); }
  // t: l'ora della regata; mia: la mia barca
  posa(t, mia, cam, dt, sole) {
    const { f, b, R } = this, u = Math.min(t, R.a); R.metti(0, u, b, this.e); const d = Math.hypot(b.x - mia.x, b.y - mia.y), dc = Math.hypot(b.x - cam.position.x, -b.y - cam.position.z, 1.5 + (b.heave || 0) - cam.position.y), k = smooth(VICINO, LONTANO, d) * smooth(...OCCHIO, dc) * (1 - smooth(0, 2.5, t - R.a)); this.k = k; for (const v of this.veli) v.opacity = .42 * k; if (k < .01) { f.m.root.visible = f.vista = false; f.cieca = 1; return; }
    f.vuole = false; f.dc = dc; f.disegna(b, mia, dt, sole, 1);
  }
}

export class GiornoUI {
  // a: { cfg, store, refresh, begin, toMenu, rivedi, puoRivedere, inDue, registro, tocco, libera(): una barca leggera che nessuno usa, punto(...): dove sta una barca sullo schermo, sole, stato(), veste(f) }
  constructor(a) { this.a = a; const c = a.cfg; c.regata ||= 'flotta'; c.giorno = { migliori: {}, ...c.giorno }; c.giorno.segno ||= [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); this.v = {}; this.quando = {}; this.nastri = new Map(); this.S = null; this.spettro = null; this.giu = new Set(); addEventListener('keydown', e => this.tasto(e)); addEventListener('keyup', e => this.giu.delete(e.code)); }
  get attivo() { return this.a.cfg.mode === 'regata' && this.a.cfg.regata === 'giorno'; }
  get classe() { return this.a.inDue() ? 'due' : this.a.cfg.role; }
  get oggi() { const L = Object.values(this.v), q = L.find(v => v && Date.now() - v.letta < 36e5); return q ? q.giorno : giornoDi(Date.now()); } // il giorno lo dice il servizio: l'orologio del computer puo' essere sbagliato
  get vento() { return condizioni(this.oggi).wind; }
  // il mio tempo migliore di oggi in questo ruolo
  mio(c = this.classe, g = this.oggi) { const m = this.a.cfg.giorno.migliori[c]; return m?.giorno === g ? m : null; }

  // ---------- il servizio ----------
  async chiedi(via, o = {}) { const r = await fetch(new URL('api/giorno/' + via, document.baseURI), { cache: 'no-store', ...o, headers: { 'x-segno': this.a.cfg.giorno.segno, ...o.headers }, signal: AbortSignal.timeout?.(o.method ? 90e3 : 9e3) }); if (!r.ok) throw new Error('servizio ' + r.status); return r; }
  async leggi(c = this.classe) { if (!rete() || this.chiede === c) return this.v[c]; this.chiede = c; try { const d = await (await this.chiedi('oggi/' + c)).json(); if (d.giorno) this.v[c] = { ...d, letta: Date.now() }; } catch { if (this.v[c]) this.v[c].giu = true; else this.v[c] = null; } finally { this.chiede = null; this.quando[c] = Date.now(); } return this.v[c]; }

  // ---------- menu ----------
  menu(M) {
    const c = this.a.cfg, s = E('div', 'seg'); s.dataset.r = 1; s.setAttribute('role', 'radiogroup'); s.setAttribute('aria-label', T('Regata')); for (const [v, t] of [['giorno', 'Regata del giorno'], ['flotta', 'Contro la flotta']]) { const b = B(t, () => { c.regata = v; this.a.store(); this.a.refresh(); $('modex').querySelector(`[data-v=${v}]`)?.focus(); }); b.dataset.v = v; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(c.regata === v)); s.append(b); } M.replaceChildren(s);
  }
  // la classifica di oggi, sotto il ruolo: e' di quel ruolo
  posto() {
    const L = this.L ||= (() => { const x = E('div'); x.id = 'gclas'; $('ruoli').after(x); return x; })(), on = this.attivo && rete(); L.hidden = !on; $('panel').classList.toggle('dg', this.attivo); clearTimeout(this.tL); if (!on) return; const c = this.classe; this.scrivi();
    if (Date.now() - (this.quando[c] || 0) > VECCHIA) this.leggi(c).then(() => { if (this.attivo && this.a.stato() === 'menu') { this.scrivi(); this.a.riga(); } }); this.tL = setTimeout(() => { if (this.attivo && this.a.stato() === 'menu' && !document.hidden) this.posto(); }, VECCHIA + 500);
  }
  scrivi() {
    const v = this.v[this.classe], L = this.L, g = this.a.cfg.giorno, letta = this.quando[this.classe], corpo = v ? v.di ? this.lista(v) : E('p', 'gvuota', T('Ancora nessun tempo: comincia tu')) : E('p', 'gvuota', letta ? T('Classifica non disponibile adesso') : '…'); if (L.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    L.replaceChildren(E('h2', null, T('Classifica di oggi')), corpo); if (g.nome) { const p = E('p', 'gnome', T('In classifica ti chiami {0}.', g.nome) + ' '); p.append(B('Cambia', () => { p.replaceWith(this.modulo('Va bene', () => { if (this.v[this.classe]?.righe.some(r => r.io)) this.chiedi(`${this.oggi}/${this.classe}/nome`, { method: 'POST', headers: { 'x-nome': encodeURIComponent(g.nome) } }).then(r => r.json()).then(d => { if (d.giorno) this.v[this.classe] = { ...d, letta: Date.now() }; }).catch(() => { }).finally(() => this.scrivi()); else this.scrivi(); })); L.querySelector('input')?.focus(); }, 'glink')); L.append(p); }
  }
  lista(v) { const o = E('ol', 'clas gclas'); let p = 0; o.append(...v.righe.map(r => { const l = E('li', r.io ? 'io' : ''); if (r.posto > p + 1) l.classList.add('salto'); p = r.posto; l.append(E('span', null, String(r.posto)), E('b', null, r.nome), E('em', null, tempo(r.t))); return l; })); return o; }
  // nome e tasto. Un nome gia' usato nelle stanze si propone soltanto: qui lo vedono tutti, e si deve volere
  modulo(t, fatto) {
    const c = this.a.cfg, d = E('div', 'gmod'), i = E('input'), l = E('label', null, T('Il tuo nome')), b = B(t, () => { const n = pulito(i.value); if (!n) { i.focus(); return; } c.giorno.nome = n; c.nome ||= n; this.a.store(); fatto(); }, 'pri'); Object.assign(i, { id: 'gnome', type: 'text', maxLength: 24, value: c.giorno.nome || c.nome || '', autocomplete: 'off', spellcheck: false }); l.htmlFor = 'gnome'; i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); b.click(); } }; d.append(l, i, b, E('small', null, T('Nome e tempo li vedono tutti, per otto giorni.'))); return d;
  }
  // sopra a «Salpa»: che vento c'e' e quanto e' lunga
  riga() { const c = condizioni(this.oggi), w = c.wind, h = Math.round((w.onda ?? Waves.altezza(w)) * 10) / 10, m = this.mio(); return [data(this.oggi), T('Vento {0} nodi', w.mean), T('raffiche +{0}%', Math.round(w.gust * 100)), ...(h < .1 ? [] : [T('onde {0} m', num(h).replace(/[.,]0$/, ''))]), c.laps > 1 ? T('{0} giri', c.laps) : T('un giro')].join(' · ') + (m && !rete() ? ' · ' + T('Il tuo migliore di oggi: {0}', tempo(m.t)) : ''); }

  // ---------- in acqua ----------
  nuova(base) { return partita(this.oggi, scelte({ ...base, tocco: this.a.tocco }), { det: base.det }); }
  parte(S) { this.S = S; this.togli(); this.fantasma(S).catch(e => console.warn(e)); }
  // per l'analisi (js/analisiui.js): con chi ci si e' misurati
  rivale() { const G = this.spettro; return G && this.finita && this.a.S() === this.finita ? { nome: G.nome, R: G.R, t: G.t } : null; }
  togli() { this.spettro?.via(); this.spettro = null; if (this.et) this.et.style.opacity = 0; }
  // il migliore del ruolo; se nessuno e' ancora arrivato, o se non c'e' rete, il proprio di prima
  async fantasma(S) {
    const { classe: c, giorno: g } = S.giorno; let u = null, nome = '', fatto = null; if (rete()) try { const v = !this.v[c] || Date.now() - this.v[c].letta > 6e4 ? await this.leggi(c) : this.v[c], f = v?.giorno === g && v.fantasma; if (f) { fatto = f.t; u = this.nastri.get(f.id); if (!u) { u = new Uint8Array(await (await this.chiedi(`${g}/${c}/${f.id}`)).arrayBuffer()); this.nastri.clear(); this.nastri.set(f.id, u); } nome = v.righe[0]?.io ? T('il tuo migliore') : f.nome; } } catch { u = null; }
    if (!u && this.mio(c, g)) { fatto = this.mio(c, g).t; u = this.nastri.get('mio ' + c) || await cassetto('readonly', s => s.get(c)).then(x => (x?.giorno === g ? x.u : null)).catch(() => null); nome = T('il tuo migliore'); } if (!u || this.S !== S) return;
    const R = await Registro.leggi(u), e = { leg: '', lap: 1 }, b = Registro.nuova(R.classe); if (this.S !== S || S.over || S.b.t > R.a) return; const f = this.a.libera(); if (!f) return; const strada = t => { R.metti(0, t, b, e); return S.flotta.strada({ b, leg: e.leg || 'via', lap: e.lap || 1, time: 0 }); }; S.giorno.passoF = new Passo(strada, R.da, R.a); this.a.veste(f); this.spettro = new Spettro(f, R, nome, fatto); S.spettro = this.spettro.b;
  }
  // ogni fotogramma. acc: quanto manca al prossimo passo di fisica
  disegna(S, dt, acc, cam) {
    const G = this.spettro; if (!G) return; if (S !== this.S) { if (this.a.stato() !== 'replay') { this.S = null; this.togli(); } else { G.f.m.root.visible = false; if (this.et) this.et.style.opacity = 0; } return; } if (dt) G.posa(S.b.t + acc, S.b, cam, dt, this.a.sole);
    const e = this.et ||= (() => { const n = E('div', 'fnomi'), s = E('span'); n.append(s); $('hud').append(n); s.style.setProperty('--c', 'rgba(230,246,255,.6)'); return s; })(); if (e.textContent !== G.nome) e.textContent = G.nome; const W = innerWidth, H = innerHeight, p = G.k > .05 && this.a.punto(G.b, .2, 7.5, W, H), mie = p ? [[0, 7], [-2.3, .8], [2, .6]].map(q => this.a.punto(S.b, ...q, W, H)).filter(Boolean) : [], X = mie.map(q => q[0]), Y = mie.map(q => q[1]), sopra = p && mie.length && p[0] > Math.min(...X) - 24 && p[0] < Math.max(...X) + 24 && p[1] > Math.min(...Y), /* mai sulle vele della mia: sembrerebbe il mio nome */ o = p && !sopra && p[0] > 20 && p[0] < W - 20 && p[1] > 70 && p[1] < H - 60 ? (.85 * G.k).toFixed(2) : '0'; if (e.style.opacity !== o) e.style.opacity = o; if (p) e.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-100%)`;
    const P = S.giorno.passoF; if (P && (this.n = (this.n || 0) + 1) % 30 === 0) { const q = S.me.leg === 'via' || S.me.done ? null : P.quando(S.flotta.strada(S.me)), d = q === null ? null : S.b.t - q; S.giorno.testo = d === null ? '' : T(Math.abs(d) < .15 ? '{0} alla pari' : d > 0 ? '{0} avanti di {1} s' : '{0} dietro di {1} s', G.nome[0].toUpperCase() + G.nome.slice(1), num(Math.abs(d))); }
  }

  // ---------- il foglio ----------
  fine(S) {
    const o = S.over, G = S.giorno, c = G.classe, t = G.t, cg = this.a.cfg.giorno, prima = this.mio(c, G.giorno); $('eclas').replaceChildren(); $('end').classList.add('giorno'); if ($('emed')) $('emed').hidden = true; $('etit').textContent = t !== null ? tempo(t) : T(o.albero ? 'Albero rotto' : 'Tempo scaduto'); this.sotto(T('Regata del giorno'));
    if (t !== null && (!prima || t < prima.t)) { cg.migliori[c] = { giorno: G.giorno, t }; if (!rete()) this.tieni(c, G.giorno); } const m = this.mio(c, G.giorno), st = []; if (m && m.t !== t) st.push(['Il tuo migliore', tempo(m.t)]); else if (prima && t !== null) st.push(['Nuovo record', T('prima {0}', tempo(prima.t))]); st.push(['Velocità massima', T('{0} nodi', num(S.stats.top))], ['Scuffie', o.caps]); $('estat').innerHTML = st.map(([a, b]) => `<dt>${T(a)}</dt><dd>${b}</dd>`).join(''); this.a.store();
    const t0 = performance.now(), via = f => () => { if (performance.now() - t0 > 350) f(); }; this.riprova = via(() => { if (S.duo) this.a.due.vai = true; this.a.begin(true); }); const bt = [B('Riprova', this.riprova, 'pri')]; if (this.a.puoRivedere) bt.push(B('Rivedi', () => this.a.rivedi())); bt.push(B('Menu', () => this.a.toMenu())); $('ebtn').replaceChildren(...bt); $('end').hidden = false; this.finita = S; this.a.analisi();
    if (t !== null && rete()) { const p = strizza(pacco(this.a.registro, S)); if (cg.nome) this.invia(S, p); else { const q = this.modulo('In classifica', () => { q.remove(); this.invia(S, p); bt[0].focus(); }); $('eclas').after(q); this.mod = q; q.querySelector('input').focus(); return; } } else if (rete()) this.leggi(c).then(v => { if (this.aperto(S) && v?.di) $('eclas').replaceChildren(...this.lista(v).children); }); bt[0].focus();
  }
  aperto(S) { return this.finita === S && !$('end').hidden; }
  sotto(...L) { $('etxt').textContent = L.filter(Boolean).join(' · '); }
  async invia(S, p) {
    const G = S.giorno, c = G.classe, dice = x => { if (this.aperto(S)) this.sotto(T('Regata del giorno'), x); }; dice(T('Controllo il tempo…')); let d = null; try { d = await (await this.chiedi(`${G.giorno}/${c}`, { method: 'POST', body: await p, headers: { 'x-nome': encodeURIComponent(this.a.cfg.giorno.nome) } })).json(); } catch { }
    if (!d || d.no) { dice(T({ ieri: 'Questa regata era di ieri', troppi: 'Troppi arrivi: aspetta qualche minuto', fermo: 'Ha fatto tutto il computer: fuori classifica', diverso: 'Il gioco è cambiato: ricarica la pagina' }[d?.no] || 'Classifica non disponibile adesso')); if (this.aperto(S) && !/^(ieri|fermo|diverso)$/.test(d?.no)) { const b = B('Manda di nuovo', () => { b.remove(); this.invia(S, p); }); $('ebtn').lastElementChild.before(b); } return; }
    if (d.giorno) this.v[c] = { ...d, letta: Date.now() }; this.quando[c] = Date.now(); if (!this.aperto(S)) return; dice(d.meglio || d.righe.find(r => r.io)?.t === d.t ? T('{0}º di {1}', d.posto, d.di) : T('Il tuo migliore: {0}º di {1}', d.posto, d.di)); $('eclas').replaceChildren(...this.lista(d).children);
  }
  // il proprio fantasma, per quando non c'e' il servizio
  async tieni(c, g) { try { const u = await this.a.registro.scrivi({ barche: [0], comandi: false }); this.nastri.set('mio ' + c, u); await cassetto('readwrite', s => s.put({ giorno: g, u }, c)); } catch { } }
  pulisci() { $('end').classList.remove('giorno'); this.mod?.remove(); this.mod = null; }
  // in due si riparte con le due maiuscole, come sempre
  tasto(e) { if (!/^Shift/.test(e.code) || $('end').hidden || !$('end').classList.contains('giorno') || !this.finita?.duo) return; this.giu.add(e.code); if (this.giu.size > 1) { this.giu.clear(); this.riprova?.(); } }
}
