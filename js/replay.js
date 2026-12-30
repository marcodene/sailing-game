// Rivedere la partita. Al posto di quella vera c'e' una partita finta con barche-marionetta riempite dal nastro (registro.js): acqua, vele, persone, schizzi e suoni li fa il codice di sempre. La fisica non gira e la partita vera non si tocca: uscendo si e' esattamente dov'era.
// Quale telecamera, che ritmo e quali momenti contano lo decide la regia (regia.js); il video lo fa clip.js. Qui lo stato, i comandi e la striscia in basso. Tutto il DOM nasce qui.
import { Registro } from './registro.js';
import { Regia, CAMERE } from './regia.js';
import { Clip } from './clip.js';
import { T } from './lingua.js';
import { clamp, lerp } from './wind.js';
import { afferra } from './tocco.js';
const $ = i => document.getElementById(i), DOPO = 1 / 30, VELOCITA = [1, .5, .25, 2], SCRITTE = { 1: '1×', .5: '½', .25: '¼', 2: '2×' };
const ICONE = { via: 'M8 5.2v13.6L19 12z', ferma: 'M7 5h3.7v14H7zM13.3 5H17v14h-3.7z', prima: 'M5.5 5.5H8v13H5.5zM19 5.5v13L9.4 12z', dopo: 'M16 5.5h2.5v13H16zM5 5.5v13l9.6-6.5z', meno: 'M12 6.2v11.6L3.6 12zM20.6 6.2v11.6L12.2 12z', piu: 'M12 6.2v11.6l8.4-5.8zM3.4 6.2v11.6l8.4-5.8z', suono: 'M4 9.2v5.6h3.6L12.600 19V5L7.600 9.200zM15 8.300a5 5 0 0 1 0 7.400l1.300 1.500a7 7 0 0 0 0-10.400z', muto: 'M4 9.200v5.600h3.600l5 4.200V5l-5 4.200zM15 9.400l1.200-1.200 2 2 2-2 1.200 1.200-2 2.200 2 2.200-1.200 1.200-2-2-2 2L15 13.800l2-2.200z', esci: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z' };
export const icona = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONE[n]}"/></svg>`;
// i nomi dei momenti e delle camere, nella lingua di chi guarda
export const titolo = t => ({ scuffia: T('Scuffia'), albero: T('Albero rotto'), salto: T('Salto'), ingavonata: T('Prua sotto'), onda: T('Onda presa'), velocita: T('Velocità massima'), boa: T('Boa'), contatto: T('Contatto'), mare: T('In acqua'), via: T('Partenza'), arrivo: T('Arrivo'), vela: T('Vela strappata') })[t];
const camera = m => ({ regia: T('Regia'), drone: T('Drone'), acqua: T('Pelo d’acqua'), prua: T('Prua'), timoniere: T('Timoniere'), prodiere: T('Prodiere'), costa: T('Costa'), giro: T('Giro') })[m] || T('Libera');
const FORTI = new Set(['scuffia', 'albero', 'mare']); // in corallo sulla linea del tempo

export class Replay {
  constructor(G) { this.G = G; this.R = G.registro; this.vera = null; this.prima = null; this.corre = false; this.t = 0; this.vel = 1; this.regia = null; this.suona = false; this.ev = []; this.clip = new Clip(this); this.clip.puo(); }
  titolo(t) { return titolo(t); }
  // c'e' qualcosa da rivedere? Bastano pochi secondi di partita vera
  get pronto() { const R = this.R; return !!R.S && !R.S.demo && R.dura > 3; }
  get bagna() { return this.attivo && !!this.regia?.bagna; } // schizzi sulla lente
  get attivo() { return this.G.state === 'replay'; }

  // ---------- entrare e uscire ----------
  // fine: si apre da una partita finita, non dalla pausa
  apri(fine) {
    const G = this.G, R = this.R; if (this.attivo || !this.pronto) return false; R.chiudi(); R.fermo = true; this.vera = G.S; this.prima = G.state; this.camera0 = { C: { ...G.C, look: G.C.look.clone() }, orb: { ...G.orb }, fp: G.fp, k: this.vista() }; this.ultimo = [this.vera.b.x, this.vera.b.y];
    G.S = this.finta = this.fingi(this.vera); G.state = 'replay'; G.input().enabled = false; G.input().k.clear(); this.rig = G.model.rig.mostra; G.model.rig.mostra = false; if (G.course) { this.gara = G.course.race; G.course.race = this.finta.race; } G.fp = false; this.vel = 1; this.dal = R.da; this.al = R.a; this.monta(); document.body.classList.add('replay');
    // al rallentatore il tonfo si sente quando la vela batte sull'acqua, non quando la barca parte
    this.riempi(this.al); this.regia = new Regia(G, R, this); this.E = R.ev.map(e => (e[2] === 'capsize' ? [this.regia.tocca(e[0]), ...e.slice(1)] : e)).sort((p, q) => p[0] - q[0]); this.disegnaSegni(); { const q = this.el.querySelector('[data-r=video]'); q.hidden = true; this.clip.puo().then(si => { q.hidden = !si; }); } this.corre = true; this.salta(this.regia.inizio(fine)); this.mostra(); return true;
  }
  vista() { const o = this.G.occhi; return [o.mx, o.my]; }
  // la partita finta: tutto quello che non si rimette qui viene da quella vera, in sola lettura
  fingi(S) {
    const f = Object.create(S), R = this.R; f.b = Registro.nuova(R.classe); f.io = { id: S.io.id, nome: S.io.nome, b: f.b, e: { leg: '' }, fantasma: null }; f.duo = null; f.demo = false; f.ev = []; f.me = null; f.lez = null; f.over = null; f.comp = null; f.auto = null; f.msg = null; f.race = Object.create(S.race); f.race.ost = {}; f.flotta = Object.create(S.flotta); f.flotta.altri = []; f.flotta.trucca = null; f.flotta.rete = false;
    this.barche = R.tagli.map((q, k) => (!q ? null : k ? { k: k - 1, id: q[0].id, nome: q[0].nome, livrea: q[0].livrea ?? k - 1, aspetto: q[0].aspetto || '', b: Registro.nuova(R.classe), e: { leg: '' }, fantasma: null } : null)); return f;
  }
  // chiude senza rimettere niente a posto: sta cominciando un'altra partita
  via() { this.poi = null; if (!this.attivo) return; this.clip.chiudi(true); this.pulisci(); this.G.state = this.prima; this.vera = this.finta = null; }
  chiudi() {
    if (!this.attivo) return; const G = this.G, V = this.vera, c = this.camera0; this.clip.chiudi(true); this.corre = false; this.regia.fissa(this.al); this.prepara(this.al, true); this.pulisci(); G.S = V; G.state = this.prima; this.vera = this.finta = null; for (const q of V.altri) { const f = G.flotta[q.k]; if (f?.viva) { f.fatta = false; f.m.update(q.b, DOPO, G.SUN); } } for (let i = 0; i < 2; i++) G.model.update(V.b, 1e-4, G.SUN);
    Object.assign(G.C, c.C, { fp: false }); G.C.init = !c.fp && c.C.init; Object.assign(G.orb, c.orb); G.fp = c.fp; G.occhi.mx = c.k[0]; G.occhi.my = c.k[1]; this.R.fermo = false; if (this.prima === 'pause') $('presume').focus(); else document.querySelector('#ebtn button, #due-pagella .pri')?.focus(); const poi = this.poi; this.poi = null; poi?.(); // poi: chi l'ha aperto riprende da dov'era (l'analisi)
  }
  pulisci() { const G = this.G; document.body.classList.remove('replay', 'fermo'); clearTimeout(this.tN); if (this.el) this.el.hidden = true; G.model.rig.mostra = this.rig; if (G.course && this.gara) G.course.race = this.gara; this.gara = null; G.fp = false; G.prua = false; this.suona = false; this.regia?.sagome(true); G.world.wu.uTele.value = 1; this.regia = null; G.snd.lento = 1; }

  // ---------- il tempo ----------
  riempi(t) {
    const R = this.R, f = this.finta, A = f.flotta.altri; this.t = t; R.metti(0, t, f.b, f.io.e); A.length = 0; for (const q of this.barche) if (q && R.metti(q.k + 1, t, q.b, q.e)) { const n = R.nome(q.k + 1, t); q.nome = n.nome; A.push(q); } const O = R.boa(t), S = f.race.ost; for (const k in S) if (!O?.[k]) delete S[k]; if (O) for (const k in O) { const [x, y, vx, vy] = O[k]; S[k] = { x, y, vx, vy }; }
  }
  // un fotogramma: quanto tempo di partita passa. In rete la stanza va avanti lo stesso
  avanza(dt) {
    if (this.vera.flotta.rete) { this.vera.flotta.corri({}, performance.now()); this.vera.ev.length = 0; } this.dtv = dt; if (this.video || this.clip.tira !== undefined) return 0; if (this.presa) { const p = this.presa; if (!p.m && Math.abs(p.t - this.t) > .02) this.salta(p.t, true); } this.segna(); this.suona = this.corre && this.vel <= 1; if (!this.corre || this.presa) return 0;
    const r = this.ritmo(this.t); this.G.snd.lento = r; let d = Math.min(dt * r, this.al - this.t); if (this.giro && this.t + d >= this.giro[1]) { this.salta(this.giro[0]); return 0; } if (d <= 1e-6) { this.corre = false; this.stato(); return 0; } this.passa(this.t + d); return d;
  }
  ritmo(t) { return this.vel === 1 ? this.regia.ritmo(t) : this.vel; }
  // da adesso a t, con quello che e' successo in mezzo
  passa(t, muto) { const a = this.t, E = this.E, S = this.finta; if (this.iE === undefined || a !== this.tE) { let i = 0; while (i < E.length && E[i][0] <= a) i++; this.iE = i; } while (this.iE < E.length && E[this.iE][0] <= t) { const e = E[this.iE++]; if (!e[1]) S.ev.push(e.slice(2)); } this.riempi(t); this.tE = t; if (S.ev.length) this.G.esiti(muto); }
  // un salto: scie, schiuma, schizzi e corpi hanno una storia, e si rifa' quella degli ultimi secondi. svelto: mentre si trascina la linea del tempo basta poco
  salta(t, svelto) { this.t = clamp(t, this.dal, this.al); this.regia.taglio(); this.prepara(this.t, false, svelto); this.stato(); }
  prepara(t, uscita, svelto) {
    const G = this.G, { model: m, spray: s, world: w, flotta } = G; this.pronto_ = false; m.reset(); s.l.fill(0); for (let i = 0; i < s.n; i++) { s.p[i * 3 + 1] = -99; s.q[i * 4 + 1] = 0; } s.hits.length = s.viso.length = 0; s.botta = 0; s.aria = null; G.gocce.svuota(); w.field.reset(); G.asciuga(); this.riempi(t); this.camera(0); for (const q of this.finta.altri) if (flotta[q.k]?.viva) flotta[q.k].reset(true); G.altre(0); // prima si cancellano le scie: hanno punti che per la barca di adesso devono ancora venire
    const b = this.finta.b, lungo = svelto ? .2 : b.dn.albero || b.tela > .01 && b.mode !== 'sail' ? 4 : 1.5, n = Math.max(1, Math.round(Math.min(lungo, t - this.dal) / DOPO)), t0 = t - n * DOPO;
    if (!svelto) { const passato = (k, b, e) => { for (let x = Math.max(this.dal, t - 14); x < t0 - .05; x += .11) if (this.R.metti(k, x, b, e)) G.ricorda(b, k); }; passato(0, b, this.finta.io.e); for (const q of this.finta.altri) if (flotta[q.k]?.viva) passato(q.k + 1, q.b, q.e); } // la scia di quando c'era passata
    this.riempi(t0); for (let i = 1; i <= n; i++) { this.passa(i === n ? t : t0 + i * DOPO, true); m.update(b, DOPO, G.SUN); G.altre(DOPO); G.effects(DOPO); if (i % 2 === 0 || i === n) w.update(b.t, b.x, b.y, G.cam, [m.root], this.scafi(), DOPO * 2, true, G.tocca); } this.regia.taglio();
  }
  scafi() { return this.G.scafi(); }

  // ---------- la telecamera ----------
  camera(dt) { this.regia.camera(this.t, this.dtv || 0, this.finta.b); }

  // ---------- i comandi ----------
  act(a) { ({ pause: () => this.esci(), confirm: () => this.batti(), cam: () => this.giraCamera(), full: () => $('pfull').click() })[a]?.(); }
  // un passo indietro alla volta: dal video al replay, dal replay alla partita
  esci() { if (this.clip.fase) { this.clip.chiudi(); return; } this.chiudi(); }
  batti() { if (!this.corre && this.t > this.al - .05) this.salta(this.dal); this.corre = !this.corre; this.stato(); }
  indietro(s) { this.salta(this.t + s); this.mostra(); }
  // al momento prima o dopo di adesso: qualche secondo prima che succeda
  momento(v) { const M = this.regia.momenti; let m = null; if (v > 0) m = M.find(q => q.t - q.prima > this.t + .4); else for (const q of M) if (q.t - q.prima < this.t - 1.6) m = q; if (m) { this.corre = true; this.salta(m.t - m.prima); } else if (v < 0) this.salta(this.dal); }
  velocita() { this.vel = VELOCITA[(VELOCITA.indexOf(this.vel) + 1) % VELOCITA.length]; this.stato(); }
  giraCamera(v = 1) { const i = CAMERE.indexOf(this.regia.modo); this.regia.scegli(CAMERE[(i + v + CAMERE.length) % CAMERE.length]); this.stato(); }
  // ---------- la striscia in basso ----------
  monta() {
    this.el?.remove(); const b = (n, t, x = '') => `<button type="button" data-r="${n}" aria-label="${t}" title="${t}">${x || icona(n)}</button>`, e = this.el = document.createElement('div'); e.id = 'rep';
    e.innerHTML = `<div class="r">${b('prima', T('Momento prima'))}${b('meno', T('Cinque secondi indietro'))}${b('batti', T('Pausa'), icona('ferma'))}${b('piu', T('Cinque secondi avanti'))}${b('dopo', T('Momento dopo'))}<div class="l" role="slider" tabindex="0" aria-label="${T('Tempo')}" aria-valuemin="0"><u></u><s></s><i></i></div><span class="a">${b('vel', T('Velocità'), '1×')}${b('cam', T('Telecamera'), ' ')}${b('video', T('Salva il video'), T('Salva il video'))}</span>${document.body.classList.contains('touch') ? b('muto', T('Suono'), ' ') : ''}${b('esci', T('Esci'))}</div>`; // col dito: la lettera M
    document.body.append(e); this.linea = e.querySelector('.l'); this.tV = [this.dal, this.al]; this.xL = -1;
    e.addEventListener('click', q => { const n = q.target.closest('[data-r]')?.dataset.r; if (!n) return; ({ prima: () => this.momento(-1), dopo: () => this.momento(1), meno: () => this.indietro(-5), piu: () => this.indietro(5), batti: () => this.batti(), vel: () => this.velocita(), cam: () => this.giraCamera(), video: () => this.clip.apri(), muto: () => this.G.act('mute'), esci: () => this.esci() })[n]?.(); if (q.detail) document.activeElement?.blur(); this.mostra(); });
    const L = this.linea, dove = q => { const r = L.getBoundingClientRect(); return lerp(...this.tV, clamp((q.clientX - r.left) / r.width, 0, 1)); }; afferra(L); L.addEventListener('pointerdown', q => { if (q.button) return; q.preventDefault(); L.setPointerCapture(q.pointerId); const m = q.target.closest('b'); this.presa = { id: q.pointerId, corre: this.corre, m: m && this.regia.momenti[+m.dataset.m], x: q.clientX, t: dove(q) }; this.mostra(); });
    L.addEventListener('pointermove', q => { const p = this.presa; if (!p || p.id !== q.pointerId) return; if (Math.abs(q.clientX - p.x) > 4) p.m = null; p.t = dove(q); }); const via = q => { const p = this.presa; if (!p || p.id !== q.pointerId) return; this.presa = null; this.corre = p.corre || !!p.m; this.salta(p.m ? p.m.t - p.m.prima : p.t); this.mostra(); }; L.addEventListener('pointerup', via); L.addEventListener('pointercancel', via);
    if (this.ascolta) return; this.ascolta = true; const c = $('c'), vivo = f => q => { if (this.attivo) f(q); }, dita = new Map(); let tocco = null;
    addEventListener('keydown', q => this.tasto(q), true); addEventListener('pointermove', vivo(q => { if (q.pointerType === 'mouse') this.mostra(); })); addEventListener('focusin', vivo(() => this.mostra()));
    c.addEventListener('wheel', vivo(q => { q.preventDefault(); this.G.input().zoom += clamp(q.deltaY || q.deltaX, -90, 90) * .004; }), { passive: false });
    // due dita allargano e stringono; un tocco solo fa comparire e sparire la striscia
    c.addEventListener('pointerdown', vivo(q => { dita.set(q.pointerId, q); tocco = dita.size === 1 && q.pointerType !== 'mouse' ? { x: q.clientX, y: q.clientY, si: document.body.classList.contains('fermo') } : null; }));
    c.addEventListener('pointermove', vivo(q => { if (tocco && Math.hypot(q.clientX - tocco.x, q.clientY - tocco.y) > 9) tocco = null; if (dita.size !== 2 || !dita.has(q.pointerId)) return; const l = () => { const [a, b] = [...dita.values()]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1; }, p = l(); dita.set(q.pointerId, q); const I = this.G.input(); I.zoom += p / l() - 1; I.look.x = I.look.y = 0; }));
    const su = q => { dita.delete(q.pointerId); if (tocco && this.attivo) { if (tocco.si) this.mostra(); else this.nascondi(); } tocco = null; }; c.addEventListener('pointerup', su); c.addEventListener('pointercancel', q => { dita.delete(q.pointerId); tocco = null; });
  }
  // la tastiera e' tutta del replay: il gioco sotto non sente niente
  tasto(q) {
    if (this.attivo && this.clip.fase === 'fa' && q.key !== 'Escape' && !q.target.closest?.('#rep')) { q.stopImmediatePropagation(); return; } if (!this.attivo || q.ctrlKey || q.metaKey || q.altKey) return; const k = q.key, su = q.target.matches?.('#rep button:focus-visible'), f = k === ' ' && !su ? () => this.batti() : k === 'ArrowLeft' ? () => (q.shiftKey ? this.momento(-1) : this.indietro(-5)) : k === 'ArrowRight' ? () => (q.shiftKey ? this.momento(1) : this.indietro(5)) : /^v$/i.test(k) ? () => this.giraCamera(q.shiftKey ? -1 : 1) : k === 'Escape' ? () => this.esci() : /^i$/i.test(k) ? () => this.G.act('full') : /^m$/i.test(k) ? () => this.G.act('mute') : null; q.stopImmediatePropagation(); if (!f) return; q.preventDefault(); if (q.repeat && k === ' ') return; f(); this.mostra();
  }
  // i momenti sulla linea del tempo
  disegnaSegni() { const [a, b] = this.tV, L = this.linea; L.querySelectorAll('b').forEach(q => q.remove()); this.regia.momenti.forEach((m, i) => { if (m.t < a || m.t > b) return; const e = document.createElement('b'); e.dataset.m = i; e.title = titolo(m.tipo); if (FORTI.has(m.tipo)) e.className = 'f'; e.style.left = ((m.t - a) / (b - a) * 100).toFixed(2) + '%'; L.append(e); }); L.setAttribute('aria-valuemax', Math.round(b - a)); this.xL = -1; }
  segna() { const [a, b] = this.tV, x = clamp(((this.presa ? this.presa.t : this.t) - a) / (b - a || 1), 0, 1); if (Math.abs(x - this.xL) < .0004) return; this.xL = x; this.linea.style.setProperty('--x', x.toFixed(4)); const s = Math.round(x * (b - a)); if (s !== this.sL) { this.sL = s; this.linea.setAttribute('aria-valuenow', s); this.linea.setAttribute('aria-valuetext', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); } }
  stato() { if (!this.el) return; const b = n => this.el.querySelector(`[data-r="${n}"]`), t = this.corre ? T('Pausa') : T('Riprendi'); { const q = b('batti'); if (q.title !== t) { q.innerHTML = icona(this.corre ? 'ferma' : 'via'); q.title = t; q.setAttribute('aria-label', t); } } b('vel').textContent = SCRITTE[this.vel]; { const q = b('muto'), on = this.G.cfg.sound; if (q && q._v !== on) { q._v = on; q.innerHTML = icona(on ? 'suono' : 'muto'); q.setAttribute('aria-pressed', String(!!on)); } } { const q = camera(this.regia?.modo); b('cam').textContent = q; b('cam').setAttribute('aria-label', T('Telecamera') + ': ' + q); } this.segna(); }
  mostra() { if (!this.attivo) return; document.body.classList.remove('fermo'); clearTimeout(this.tN); this.tN = setTimeout(() => { if (this.presa || this.clip.fase === 'fa' || this.el.matches(':hover') || this.el.querySelector(':focus-visible')) this.mostra(); else this.nascondi(); }, 2400); }
  nascondi() { if (this.attivo && this.clip.fase !== 'fa') document.body.classList.add('fermo'); }
}
