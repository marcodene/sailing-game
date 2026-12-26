// Rivedere la partita. Al posto di quella vera c'e' una partita finta con barche-marionetta riempite dal nastro (registro.js): acqua, vele, persone, schizzi e suoni li fa il codice di sempre. La fisica non gira e la partita vera non si tocca: uscendo si e' esattamente dov'era.
// Quale telecamera, che ritmo e quali momenti contano lo decide la regia (regia.js); il video lo fa clip.js. Qui lo stato, i comandi e la striscia in basso. Tutto il DOM nasce qui.
import { Registro } from './registro.js';
import { Regia, CAMERE } from './regia.js';
import { T } from './lingua.js';
import { clamp } from './wind.js';
const $ = i => document.getElementById(i), DOPO = 1 / 30, VELOCITA = [1, .5, .25, 2];

export class Replay {
  constructor(G) { this.G = G; this.R = G.registro; this.vera = null; this.prima = null; this.corre = false; this.t = 0; this.vel = 1; this.regia = null; this.suona = false; this.ev = []; }
  // c'e' qualcosa da rivedere? Bastano pochi secondi di partita vera
  get pronto() { const R = this.R; return !!R.S && !R.S.demo && R.dura > 3; }
  get bagna() { return this.attivo && !!this.regia?.bagna; } // schizzi sulla lente
  get attivo() { return this.G.state === 'replay'; }

  // ---------- entrare e uscire ----------
  // fine: si apre da una partita finita, non dalla pausa
  apri(fine) {
    const G = this.G, R = this.R; if (this.attivo || !this.pronto) return false; R.chiudi(); R.fermo = true; this.vera = G.S; this.prima = G.state; this.camera0 = { C: { ...G.C, look: G.C.look.clone() }, orb: { ...G.orb }, fp: G.fp, k: this.vista() }; this.ultimo = [this.vera.b.x, this.vera.b.y];
    G.S = this.finta = this.fingi(this.vera); G.state = 'replay'; G.input().enabled = false; G.input().k.clear(); this.rig = G.model.rig.mostra; G.model.rig.mostra = false; if (G.course) { this.gara = G.course.race; G.course.race = this.finta.race; } G.fp = false; this.monta(); document.body.classList.add('replay'); this.vel = 1; this.dal = R.da; this.al = R.a;
    this.riempi(this.al); this.regia = new Regia(G, R, this); this.disegnaSegni(); this.corre = true; this.salta(this.regia.inizio(fine)); this.mostra(); return true;
  }
  vista() { const o = this.G.occhi; return [o.mx, o.my]; }
  // la partita finta: tutto quello che non si rimette qui viene da quella vera, in sola lettura
  fingi(S) {
    const f = Object.create(S), R = this.R; f.b = Registro.nuova(); f.io = { id: S.io.id, nome: S.io.nome, b: f.b, e: { leg: '' }, fantasma: null }; f.duo = null; f.demo = false; f.ev = []; f.me = null; f.lez = null; f.over = null; f.comp = null; f.auto = null; f.msg = null; f.race = Object.create(S.race); f.race.ost = {}; f.flotta = Object.create(S.flotta); f.flotta.altri = []; f.flotta.trucca = null; f.flotta.rete = false;
    this.barche = R.tagli.map((q, k) => (!q ? null : k ? { k: k - 1, id: q[0].id, nome: q[0].nome, livrea: q[0].livrea ?? k - 1, b: Registro.nuova(), e: { leg: '' }, fantasma: null } : null)); return f;
  }
  // chiude senza rimettere niente a posto: sta cominciando un'altra partita
  via() { if (!this.attivo) return; this.pulisci(); this.G.state = this.prima; this.vera = this.finta = null; }
  chiudi() {
    if (!this.attivo) return; const G = this.G, V = this.vera, c = this.camera0; this.annulla?.(); this.corre = false; this.regia.fissa(this.al); this.prepara(this.al, true); this.pulisci(); G.S = V; G.state = this.prima; this.vera = this.finta = null; for (const q of V.altri) { const f = G.flotta[q.k]; if (f?.viva) { f.fatta = false; f.m.update(q.b, DOPO, G.SUN); } } for (let i = 0; i < 2; i++) G.model.update(V.b, 1e-4, G.SUN);
    Object.assign(G.C, c.C, { fp: false }); G.C.init = !c.fp && c.C.init; Object.assign(G.orb, c.orb); G.fp = c.fp; G.occhi.mx = c.k[0]; G.occhi.my = c.k[1]; this.R.fermo = false; if (this.prima === 'pause') $('presume').focus(); else document.querySelector('#ebtn button, #due-pagella .pri')?.focus();
  }
  pulisci() { const G = this.G; document.body.classList.remove('replay', 'fermo'); clearTimeout(this.tN); if (this.el) this.el.hidden = true; G.model.rig.mostra = this.rig; if (G.course && this.gara) G.course.race = this.gara; this.gara = null; G.fp = false; G.prua = false; this.suona = false; this.regia?.sagome(true); G.world.wu.uTele.value = 1; this.regia = null; G.snd.lento = 1; }

  // ---------- il tempo ----------
  riempi(t) {
    const R = this.R, f = this.finta, A = f.flotta.altri; this.t = t; R.metti(0, t, f.b, f.io.e); A.length = 0; for (const q of this.barche) if (q && R.metti(q.k + 1, t, q.b, q.e)) { const n = R.nome(q.k + 1, t); q.nome = n.nome; A.push(q); } const O = R.boa(t), S = f.race.ost; for (const k in S) if (!O?.[k]) delete S[k]; if (O) for (const k in O) { const [x, y, vx, vy] = O[k]; S[k] = { x, y, vx, vy }; }
  }
  // un fotogramma: quanto tempo di partita passa. In rete la stanza va avanti lo stesso
  avanza(dt) {
    if (this.vera.flotta.rete) { this.vera.flotta.corri({}, performance.now()); this.vera.ev.length = 0; } this.dtv = dt; if (this.video) return 0; this.suona = this.corre && this.vel <= 1; if (!this.corre || this.presa) return 0;
    const r = this.ritmo(this.t); this.G.snd.lento = r; let d = Math.min(dt * r, this.al - this.t); if (this.giro && this.t + d >= this.giro[1]) { this.salta(this.giro[0]); return 0; } if (d <= 1e-6) { this.corre = false; this.stato(); return 0; } this.passa(this.t + d); return d;
  }
  ritmo(t) { return this.vel === 1 ? this.regia.ritmo(t) : this.vel; }
  // da adesso a t, con quello che e' successo in mezzo
  passa(t, muto) { const a = this.t, E = this.R.ev, S = this.finta; if (this.iE === undefined || a !== this.tE) { let i = 0; while (i < E.length && E[i][0] <= a) i++; this.iE = i; } while (this.iE < E.length && E[this.iE][0] <= t) { const e = E[this.iE++]; if (!e[1]) S.ev.push(e.slice(2)); } this.riempi(t); this.tE = t; if (S.ev.length) this.G.esiti(muto); }
  // un salto: scie, schiuma, schizzi e corpi hanno una storia, e si rifa' quella degli ultimi secondi. svelto: mentre si trascina la linea del tempo basta poco
  salta(t, svelto) { this.t = clamp(t, this.dal, this.al); this.regia.taglio(); this.prepara(this.t, false, svelto); this.stato(); }
  prepara(t, uscita, svelto) {
    const G = this.G, { model: m, spray: s, world: w, flotta } = G; this.pronto_ = false; m.reset(); s.l.fill(0); for (let i = 0; i < s.n; i++) { s.p[i * 3 + 1] = -99; s.q[i * 4 + 1] = 0; } s.hits.length = s.viso.length = 0; s.botta = 0; s.aria = null; G.gocce.svuota(); w.field.reset(); this.riempi(t); this.camera(0); for (const q of this.finta.altri) if (flotta[q.k]?.viva) flotta[q.k].reset(true); G.altre(0); // prima si cancellano le scie: hanno punti che per la barca di adesso devono ancora venire
    if (!svelto) for (const q of this.finta.altri) { const f = flotta[q.k]; if (!f?.viva) continue; for (let x = Math.max(this.dal, t - 14); x < t - .05; x += .11) if (this.R.metti(q.k + 1, x, q.b, q.e)) f.w.update(q.b); }
    const b = this.finta.b, lungo = svelto ? .2 : b.dn.albero ? 4 : 1.5, n = Math.max(1, Math.round(Math.min(lungo, t - this.dal) / DOPO)), t0 = t - n * DOPO; this.riempi(t0); for (let i = 1; i <= n; i++) { this.passa(i === n ? t : t0 + i * DOPO, true); m.update(b, DOPO, G.SUN); G.altre(DOPO); G.effects(DOPO); if (i % 2 === 0 || i === n) w.update(b.t, b.x, b.y, G.cam, [m.root], this.scafi(), DOPO * 2, true); } this.regia.taglio();
  }
  scafi() { return this.G.scafi(); }

  // ---------- la telecamera ----------
  camera(dt) { this.regia.camera(this.t, this.dtv || 0, this.finta.b); }

  // ---------- i comandi ----------
  act(a) { ({ pause: () => this.chiudi(), confirm: () => this.batti(), cam: () => this.giraCamera(), full: () => $('pfull').click() })[a]?.(); }
  batti() { if (!this.corre && this.t > this.al - .05) this.salta(this.dal); this.corre = !this.corre; this.stato(); }
  indietro(s) { this.salta(this.t + s); this.mostra(); }
  // al momento prima o dopo di adesso: qualche secondo prima che succeda
  momento(v) { const M = this.regia.momenti; let m = null; if (v > 0) m = M.find(q => q.t - q.prima > this.t + .4); else for (const q of M) if (q.t - q.prima < this.t - 1.6) m = q; if (m) { this.corre = true; this.salta(m.t - m.prima); } else if (v < 0) this.salta(this.dal); }
  velocita() { this.vel = VELOCITA[(VELOCITA.indexOf(this.vel) + 1) % VELOCITA.length]; this.stato(); }
  giraCamera(v = 1) { const i = CAMERE.findIndex(c => c[0] === this.regia.modo); this.regia.scegli(CAMERE[(i + v + CAMERE.length) % CAMERE.length][0]); this.stato(); }
  monta() { }
  disegnaSegni() { }
  stato() { }
  mostra() { }
}
