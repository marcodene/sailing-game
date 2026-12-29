// Due persone sulla stessa barca, ognuna al suo computer. Nessun codice grafico e nessun collegamento: si prova anche senza browser.
// Una delle due pagine porta la barca: la fisica vera gira li', ed e' quella che vedono tutti. Di solito e' la pagina di chi timona, perche' il timone non puo' aspettare.
// L'altra la specchia: a ogni stato riparte da li' e rifa' la strada fino ad adesso coi comandi che il prodiere ha dato nel frattempo. Cosi' peso, trapezio e scotte rispondono subito anche con un filo lento.
// Se manca il prodiere, al suo posto c'e' il computer. Se manca il timoniere la barca passa alla pagina del prodiere, col computer al timone: chi la porta lo decide il servitore (stanza.js, chiPorta).
import { DT, diagnose } from '../physics.js';
import { clamp, wrap } from '../wind.js';
import { T } from '../lingua.js';
import { Fantasma } from './fantasma.js';
import { scriviMano, leggiMano } from './messaggi.js';

const GRAZIA = 48, VIVA = 30, SVELTA = 5, SECONDO = 120, ANELLO = 1024; // passi: quanto valgono ancora i miei comandi dopo l'ultimo cambio, che lo stato dell'altro puo' non conoscere; ogni quanto si spedisce se niente cambia, e quando cambia; dopo quanto silenzio non c'e' piu' nessuno
const GRUPPI = ['corpo', 'fiocco', 'gennaker', 'randa', 'lungo', 'cun', 'deriva', 'issa', 'apre', 'passa', 'pompa'];
// di ogni gruppo: i campi della barca e quelli dei comandi. Finche' il gruppo e' mio contano questi, non quelli che arrivano
const CAMPI = { corpo: [['crewY', 'trap', 'trapPhase', 'trapT'], ['crewY', 'trap', 'trapExt']], fiocco: [['sJib'], ['jib']], gennaker: [['sGen'], ['gen']], randa: [['sMain'], ['main']], lungo: [['aftC', 'sv'], ['aftC']], cun: [['cun'], ['cun']], deriva: [['der'], ['der']], apre: [['farf', 'farS', 'farY'], ['farf']], issa: [['hoist'], ['gen_up']], passa: [['holder', 'passT', 'passTo'], []], pompa: [['pumpT', 'pumpRest'], []] };
const BARCA = [...new Set(GRUPPI.flatMap(g => CAMPI[g][0]))], MANI = [...new Set(GRUPPI.flatMap(g => CAMPI[g][1]))];
const VOCI = { chiede: 'Passa la randa (G)', trapezio: 'Trapezio!', entra: 'Entra!', issa: 'Issa!', ammaina: 'Ammaina!', orza: 'Orza', poggia: 'Poggia', vira: 'Vira!', stramba: 'Stramba!', farfalla: 'Farfalla!' };

export class Compagno {
  constructor(F, S) {
    this.F = F; this.S = S; this.b = S.b; this.vita = 1 + Math.floor(Math.random() * 255); this.num = 0; this.az = []; this.H = new Array(ANELLO); this.fin = Object.fromEntries(GRUPPI.map(g => [g, -1e9])); this.vale = {}; this.L = { ...S.b.cmd }; this.inviato = -1e9; this.chiave = '';
    this.M = null; this.tM = -1e9; this.vitaM = 0; this.uq = null; this.gt = 0; this.su = false; this.nome = ''; this.visto = false; this.via = 0; this.detto = false;
  }
  // chi c'e' a bordo secondo la stanza
  aggiorna(d, gente) { const io = this.F.filo.io, n = d.eq.find(k => k !== null && k !== io), p = n === undefined ? null : gente.find(g => g.n === n); if (p) this.nome = p.nome; this.su = !!p && p.su && p.corre && !p.assente; }
  // l'altro posto ha una persona vera in questo momento?
  get due() { return this.F.porto ? this.S.role === 'timoniere' && this.su && !!this.M && this.F.passo - this.tM < SECONDO : this.S.role === 'prodiere' && this.su; }

  // --- chi comanda che cosa: del computer resta solo quello che nessuno dei due ha toccato ---
  sync() {
    const S = this.S, a = S.ai, c = a.ctl, m = S.manual, due = this.due; a.compagno = due; if (this.F.porto && (!due || S.b.manca)) { a.muto = false; a.suoi = null; return false; }
    a.muto = true; a.umanoPro = true; a.rete = null; a.suoi = null; a.noTrap = false; for (const k in c) c[k] = false; if (!this.F.porto) return true;
    const M = this.M.mie; c.helmY = !m.helmY; c.out = !m.out; c.vang = !m.vang; c.cun = !M.cun; c.der = !M.deriva; c.crewY = !M.corpo; c.jib = !M.fiocco; c.gen = !M.gennaker; c.main = S.b.holder === 'helm' ? !m.main : !M.randa; c.aft = !(m.aft && M.lungo); a.suoi = [!!m.aft, M.lungo]; if (c.main) a.rete = S.help.rete; return true;
  }
  // ad ogni passo, dopo i comandi di chi gioca su questa pagina
  comandi() {
    if (!this.F.porto) { if (this.S.role === 'prodiere') this.mia(); return; } if (this.S.role !== 'timoniere') return; const due = this.due; this.presenza(due); const b = this.b, c = b.cmd; if (this.gt > 0 && (this.gt--, b.startGatto())) this.gt = 0; if (!due || b.mode !== 'sail') return; { const u = b.uomo.crew, m = this.M; if (u) { u.gira = m.mie.corpo ? clamp(m.c.crewY / .88, -1, 1) : 0; u.forza = m.mie.corpo ? Math.round(m.c.trapExt * 2 - 1) : 0; } if (b.manca || b.cavo) return; } // chi nuota manda i suoi tasti al posto del corpo
    const { mie, c: q, issa } = this.M; if (mie.corpo) { c.crewY = q.crewY; c.trap = q.trap; c.trapExt = q.trapExt; } if (mie.fiocco) c.jib = q.jib; if (mie.gennaker) c.gen = q.gen; if (mie.randa && b.holder === 'crew') c.main = q.main; if (mie.lungo) c.aftC = q.aftC; if (mie.cun) c.cun = q.cun; if (mie.deriva) c.der = q.der; if (issa) c.gen_up = q.gen_up; if (this.M.apre) c.farf = q.farf; // farfalla
  }
  // il prodiere se n'e' andato, o e' tornato. Il computer continua da dov'era lui; si dice una volta sola
  presenza(due) {
    const S = this.S, a = S.ai, c = this.b.cmd; if (due !== this.era) { if (this.era !== undefined) { a.hoistReq = due ? undefined : this.b.hoist > .3 || c.gen_up; a.trapCall = due ? null : c.trap; a.man = null; } this.era = due; } if (due) { this.visto = true; this.via = 0; if (this.detto) { this.detto = false; this.torna(); } } else if (this.visto && ++this.via === SECONDO) { this.detto = true; this.manca(); }
  }
  manca() { if (!this.S.me.done) this.S.say(T('{0} è via: c’è il computer', this.nome), 5, 3); }
  torna() { if (!this.S.me.done) this.S.say(T('{0} è tornato a bordo', this.nome), 4, 2.4); }

  // --- la mano del prodiere, spedita ---
  // il gesto cade fra un passo e l'altro: si scrive anche nell'ultimo passo ricordato, altrimenti uno stato che arriva subito dopo lo cancella
  azione(q) { if (this.F.porto) return; { const P = this.F.passo - 1, h = this.H[P & (ANELLO - 1)], g = q === 'dai' ? 'passa' : q; if (h && h.q === P && CAMPI[g]) for (const k of CAMPI[g][0]) h.b[k] = this.b[k]; } this.az.push({ n: this.num = (this.num + 1) & 255, q, p: this.F.passo }); if (this.az.length > 6) this.az.shift(); if (q === 'dai') this.fin.passa = this.F.passo + SECONDO + GRAZIA; if (q === 'pompa') this.fin.pompa = this.F.passo + 90 + GRAZIA; this.chiave = ''; }
  voce(c) { this.F.filo.manda({ t: 'dice', c }); }
  sente(c) { if (VOCI[c]) this.S.say(T(VOCI[c]), 5, 2.2, this.S.role === 'timoniere' ? 'prodiere' : 'timoniere'); if (c === 'orza' || c === 'poggia' || c === 'trapezio' || c === 'entra') this.S.ev.push(['call', c === 'poggia' || c === 'trapezio']); }
  mia() {
    const S = this.S, b = this.b, c = b.cmd, m = S.manual, F = this.F, P = F.passo - 1, L = this.L, f = this.fin, G = P + GRAZIA, v = b.mode === 'sail' && !b.manca && !b.cavo, d = k => Math.abs(c[k] - L[k]) > 1e-5, lungi = (x, y) => Math.abs(x - y) > .012;
    const mie = { corpo: v && !!m.crewY, fiocco: v && !!m.jib, gennaker: v && !!m.gen, randa: v && !!m.main && b.holder === 'crew', lungo: v && !!m.aft, cun: v && !!m.cun, deriva: v && !!m.der };
    if (mie.corpo && (d('crewY') || d('trapExt') || c.trap !== L.trap || b.trapPhase === 'hook' || b.trapPhase === 'unhook' || (b.trapPhase === 'in' ? lungi(b.crewY, clamp(c.crewY, b.aftC < -1 ? -.6 : -b.scheda.dentro, b.aftC < -1 ? .6 : b.scheda.dentro)) : lungi(b.trap, c.trap ? Math.max(.12, c.trapExt) : 0)))) f.corpo = G;
    if (mie.fiocco && (d('jib') || lungi(b.sJib, c.jib))) f.fiocco = G; if (mie.gennaker && (d('gen') || (b.handsFree && lungi(b.sGen, c.gen)))) f.gennaker = G; if (mie.randa && (d('main') || (b.passT <= 0 && lungi(b.sMain, c.main)))) f.randa = G; if (mie.lungo && (d('aftC') || lungi(b.aftC, c.aftC))) f.lungo = G; if (mie.cun && (d('cun') || lungi(b.cun, c.cun))) f.cun = G; if (mie.deriva && (d('der') || lungi(b.der, c.der))) f.deriva = G;
    if (!v) for (const g of GRUPPI) f[g] = -1e9; else { if (!!c.farf !== !!L.farf) f.apre = G + 60; if (c.gen_up !== L.gen_up || (f.issa > P && b.genBusy)) f.issa = G; if (b.passT > 0 && f.passa > P) f.passa = Math.max(f.passa, G); }
    const h = this.H[P & (ANELLO - 1)] ||= { b: {}, c: {} }; h.q = P; for (const k of BARCA) h.b[k] = b[k]; for (const k of MANI) h.c[k] = c[k]; for (const k of MANI) L[k] = c[k];
    if (F.assente || !F.filo.su) return; const u = b.uomo.crew, io = u && (u.gira || u.forza) ? { ...c, crewY: u.gira * .88, trapExt: (u.forza + 1) / 2 } : c; if (io !== c) mie.corpo = true; while (this.az.length && P - this.az[0].p > SECONDO) this.az.shift(); const q = v => Math.round(v * 120), k = [mie.corpo, mie.fiocco, mie.gennaker, mie.randa, mie.lungo, mie.cun, mie.deriva, f.issa > P, f.apre > P, c.farf, q(c.cun), q(c.der), c.trap, c.gen_up, q(io.crewY), q(io.trapExt), q(c.aftC), q(c.jib), q(c.gen), q(c.main), this.num].join(), t = P - this.inviato;
    if (t >= VIVA || (t >= SVELTA && k !== this.chiave)) if (F.filo.manda(scriviMano({ n: S.io.id, passo: P, vita: this.vita, mie, issa: f.issa > P, apre: f.apre > P, c: io, az: this.az.map(a => [a.n, a.q]) }))) { this.inviato = P; this.chiave = k; }
  }
  // --- la mano del prodiere, ricevuta. I colpi viaggiano per un secondo in ogni spedizione: contano una volta sola ---
  mano(u) {
    const m = leggiMano(u), b = this.b; if (!m || !this.F.porto || m.n !== this.S.io.id) return; if (m.vita !== this.vitaM) { this.vitaM = m.vita; this.uq = null; this.M = null; } if (this.M && m.passo < this.M.passo) return; this.M = m; this.tM = this.F.passo;
    for (const [n, q] of m.az) { if (this.uq !== null && ((n - this.uq) & 255) - 1 >= 127) continue; if (n === this.uq) continue; this.uq = n; if (q === 'dai') { if (b.holder === 'crew') b.passMain(); } else if (q === 'pompa') b.pump(); else if (q === 'gatto') this.gt = 36; else if (q === 'raddrizza') this.S.righting(); else if (q === 'ripara') this.S.ripara(); }
  }

  // --- lo specchio: la mia linea del tempo ---
  // quali comandi sono ancora miei allo stato del passo p
  decidi(p) { for (const g of GRUPPI) this.vale[g] = p < this.fin[g]; }
  // prima di rifare il passo q: corpo, scotte e drizza com'erano per me, e i comandi che davo
  rimetti(q) { const h = this.H[q & (ANELLO - 1)]; if (!h || h.q !== q) return; const b = this.b; for (const g of GRUPPI) if (this.vale[g]) { for (const k of CAMPI[g][0]) b[k] = h.b[k]; for (const k of CAMPI[g][1]) b.cmd[k] = h.c[k]; } }
  copia() { const o = {}; for (const g of GRUPPI) if (this.vale[g]) o[g] = [CAMPI[g][0].map(k => this.b[k]), CAMPI[g][1].map(k => this.b.cmd[k])]; return o; }
  ridai(o) { for (const g in o) { CAMPI[g][0].forEach((k, i) => { this.b[k] = o[g][0][i]; }); CAMPI[g][1].forEach((k, i) => { this.b.cmd[k] = o[g][1][i]; }); } }
  // la randa me la sta passando l'altro: comincia adesso e dura un secondo, qualunque cosa dicano gli stati di mezzo
  riceve(p, a, da) { const b = this.b; b.holder = da; b.passTo = da === 'helm' ? 'crew' : 'helm'; b.passT = 1; for (let q = p; q < a; q++) { const h = this.H[q & (ANELLO - 1)]; if (h && h.q === q) { h.b.holder = da; h.b.passTo = b.passTo; h.b.passT = Math.max(.004, 1 - (q - p) * DT); } } this.fin.passa = p + SECONDO + GRAZIA; this.vale.passa = true; }
  dimentica() { for (const g of GRUPPI) { this.fin[g] = -1e9; this.vale[g] = false; } }
  // dopo ogni stato: da qui in poi un comando diverso e' una mossa mia
  segna() { const c = this.b.cmd; for (const k of MANI) this.L[k] = c[k]; }
}

// La mia barca quando la porta l'altra pagina. Come un fantasma, ma coi miei comandi rifatti sopra, piu' cose che scorrono invece di saltare, e scuffie solo quando lo dice chi la porta
const LISCI = ['cun', 'der', 'helmY', 'crewY', 'trap', 'trapH', 'aftH', 'aftC', 'boom', 'jibA', 'genA', 'hoist', 'tela', 'sMain', 'sJib', 'sGen', 'heave', 'pitch', 'rud'], DAZERO = new Set(['cun', 'der', 'trap', 'trapH', 'hoist', 'tela', 'sMain', 'sJib', 'sGen']);
const ECO = new Set(['hook', 'trapout', 'trapin', 'hoisted', 'dropped', 'pump', 'pass', 'passed', 'plane', 'planeoff', 'atterra', 'ingavonata', 'boom', 'genswap', 'salto', 'onda']);
export class Specchio extends Fantasma {
  constructor(b, campo, onde, passo, C) { super(b, campo, onde, passo); this.C = C; this.max = 360; this.libero = true; this.salda = true; this.lisci = Object.fromEntries(LISCI.map(k => [k, 0])); this.nati = {}; this.rifa = false; this.fermo = false; }
  applica(s, a) {
    const b = this.b, C = this.C, P = LISCI.map(k => b[k]), th = b.histT, era = this.dopoStati; this.sail0 = b.mode === 'sail'; this.passa0 = b.passT > 0; this.fermo = false; this.a = a; C.decidi(s.passo); const io = s.passo >= a && C.copia(); this.rifa = true; b.histT = 1e9; super.applica(s, a); this.rifa = false; b.histT = th; if (io) C.ridai(io); C.segna();
    const e = this.scarto, L = this.lisci, salto = !(e.x || e.y || e.psi || e.phi) && !era; LISCI.forEach((k, i) => { const d = k === 'boom' || k === 'jibA' ? wrap(P[i] - b[k]) : P[i] - b[k]; L[k] = salto || this.sail0 !== (b.mode === 'sail') ? 0 : L[k] + d; }); this.dopoStati = true;
  }
  // lo stato e' gia' nella barca: prima di rifare i passi si guarda che cosa e' cambiato davvero
  messo(s, a) {
    const b = this.b, C = this.C, v = b.mode === 'sail'; if (this.sail0 && !v) { C.dimentica(); b.cause = diagnose(b); this.ev.push(['capsize', b.cause]); } else if (!this.sail0 && v) { C.dimentica(); this.ev.push(['righted', false]); }
    if (v && s.passa && !C.vale.passa) { C.riceve(s.passo, a, s.holder); if (!this.passa0) this.ev.push(['pass', b.passTo]); }
  }
  prima(q) { const b = this.b; if (this.rifa) this.C.rimetti(q); if (this.ult && q - this.ult.passo > 60) b.cmd.rud *= .97; this.m0 = b.mode; this.mob0 = b.mob; this.gen0 = b.cmd.gen_up; this.trap0 = b.cmd.trap; }
  dopo(q) {
    const b = this.b, vera = this.ult ? (this.ult.scuffia ? 'capsized' : 'sail') : 'sail';
    if (b.mode !== this.m0 && b.mode !== vera) { // la previsione la rovescia o la raddrizza: ci si ferma un attimo e si aspetta la notizia vera
      b.mode = this.m0; b.mob = this.mob0; b.p = 0; if (b.mode === 'sail') { b.abH = b.abC = 1; b.gat = null; b.righting = null; b.wantR = false; b.capsizes--; b.phi = Math.sign(b.phi) * 1.08; b.cmd.gen_up = this.gen0; b.cmd.trap = this.trap0; } else b.wantR = true; b.ev.length = 0; this.fermo = true; return; }
    if (this.rifa) { b.ev.length = 0; return; } let n = 0; for (const e of b.ev) if (ECO.has(e[0]) && q - (this.nati[e[0]] ?? -1e9) > 60) { this.nati[e[0]] = q; b.ev[n++] = e; } b.ev.length = n;
  }
  sciogli(dt) { super.sciogli(dt); const k = Math.exp(-dt / this.tau); for (const n of LISCI) this.lisci[n] *= k; }
  // per il disegno: sposta la barca di quello che resta da sciogliere. Torna come rimetterla a posto
  trucca(dt) {
    this.sciogli(dt); const b = this.b, e = this.scarto, L = this.lisci, v = LISCI.map(k => b[k]), { x, y, psi, phi } = b; b.x += e.x; b.y += e.y; b.psi += e.psi; b.phi += e.phi; for (const k of LISCI) b[k] = DAZERO.has(k) ? clamp(b[k] + L[k], 0, 1) : b[k] + L[k]; return () => { b.x = x; b.y = y; b.psi = psi; b.phi = phi; LISCI.forEach((k, i) => { b[k] = v[i]; }); };
  }
}
