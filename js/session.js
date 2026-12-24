// Una partita: barca, computer, vento, rivale, regole. Nessun codice grafico: si prova anche senza browser.
import { Boat, DT, P, advice, DEG as D } from './physics.js';
import { WindField, Waves, PRESETS, KN, clamp, lerp, smooth, wrap } from './wind.js';
import { Computer, Race, upTWA, dnTWA, tecnicaMigliore } from './ai.js';
import { T, num } from './lingua.js';
import { urto, coppia, ostacoli, precedenza, incrocio } from './urti.js';

export const SHORE = { w: -790, e: 900, n: 1180, s: -2600 }; // limiti navigabili, m
export const andatura = t => { t = Math.abs(t) / D; return t < 33 ? 'Prua al vento' : t < 62 ? 'Bolina' : t < 82 ? 'Bolina larga' : t < 105 ? 'Traverso' : t < 158 ? 'Lasco' : 'Poppa'; };

// Promemoria per la randa: una volta per lato, dopo 3 s di rotta stabile, mai in manovra
export class Reminder {
  constructor(on = true) { this.on = on; this.leg = null; this.st = 0; this.cand = null; this.done = false; this.show = 0; this.text = ''; this.count = 0; }
  static text(leg, role) { return T(leg === 'bolina' ? (role === 'timoniere' ? 'Bolina: passa la randa al prodiere (G)' : 'Bolina: prendi la randa (G)') : (role === 'timoniere' ? 'Prima di issare: riprendi la randa (G)' : 'Prima di issare: ridai la randa al timoniere (G)')); }
  hide() { this.show = 0; }
  update(dt, b, role, busy, msg) { // busy: virata, strambata, scuffia, passaggio
    const a = Math.abs(b.TWA) / D, kind = a > 33 && a < 62 ? 'bolina' : a > 86 ? 'portanti' : null; if (this.show > 0) { this.show -= dt; if (busy || (msg && this.show < 4.2)) this.show = 0; }
    if (busy || !kind || Math.abs(b.r) > .16) { this.st = 0; this.cand = kind; return; }
    if (kind !== this.cand) { this.cand = kind; this.st = 0; } this.st += dt; if (this.st < 3) return;
    if (this.leg !== kind) { this.leg = kind; this.done = false; }
    const wrong = kind === 'bolina' ? b.holder === 'helm' && b.w.tws / KN > 6.5 && b.hoist < .02 : b.holder === 'crew'; // con pochissimo vento in bolina la tiene il timoniere
    if (this.on && !this.done && !msg && wrong && b.passT <= 0) { this.done = true; this.show = 6; this.count++; this.text = Reminder.text(kind, role); }
  }
}

export const HELP = {
  principiante: { nome: 'Principiante', rete: null, pazienza: .5, auto: true, hold: 'vento', hints: true, gauges: true, remind: true, autoTrap: true },
  normale: { nome: 'Normale', rete: 31, pazienza: 2.0, auto: true, hold: 'rotta', hints: true, gauges: true, remind: true, autoTrap: false },
  esperto: { nome: 'Esperto', rete: null, pazienza: 2.0, auto: false, hold: null, hints: false, gauges: false, remind: false, autoTrap: false },
};
const OWN = { timoniere: ['rud', 'helmY', 'out', 'vang'], prodiere: ['crewY', 'jib', 'gen', 'hoist'] };

export class Session {
  constructor(o) {
    this.o = o = { mode: 'libera', role: 'timoniere', holder: 'crew', wind: PRESETS.medio, seed: 1, help: 'normale', mate: 'buono', rival: 'buono', laps: 1, len: 260, remind: null, ...o };
    this.help = HELP[o.help]; this.field = o.field || new WindField(o.wind, o.seed); this.waves = new Waves(o.wind, o.seed); this.role = o.role; this.t = 0; this.msgs = []; this.ev = []; this.msg = null; this.stats = { caps: 0, top: 0 };
    this.race = new Race({ len: o.len, laps: o.laps }); const [x, y] = this.race.pt(o.mode === 'regata' ? -42 : 60, o.mode === 'regata' ? 14 : -20);
    const down = o.start === 'lasco', b = this.b = new Boat({ x, y, psi: (180 - (down ? 128 : o.mode === 'regata' ? 58 : 50)) * D, u: o.mode === 'regata' ? .8 : down ? 4.5 : 2.6 }); b.TWA = (180 - b.psi / D) * D; b.holder = o.holder;
    const a = advice(b); this.field.sample(x, y, 0, b.w); advice(b, a); b.cmd.out = b.out = a.out; b.cmd.vang = b.vang = a.vang; if (o.mode === 'regata') { b.cmd.main = b.sMain = 0; b.cmd.jib = b.sJib = .1; } else { b.cmd.main = b.sMain = .45; } b.helmY = b.cmd.helmY = .55; b.crewY = b.cmd.crewY = .3;
    if (o.gen) { b.hoist = 1; b.cmd.gen_up = true; b.holder = 'helm'; b.curl = [0, 0, 0]; b.sGen = b.cmd.gen = .45; }
    this.ai = new Computer(b, this.field, { skill: o.mate, seed: o.seed * 13 + 3, mate: true }); this.ai.goal = { mode: down ? 'lasco' : 'bolina', side: 1, twa: null, hold: false }; if (o.gen) this.ai.hoistWant = true; this.ai.pazienza = this.help.pazienza; this.ai.tec = o.tec || 'auto';
    this.manual = {}; if (!this.help.auto) for (const k of ['main', 'jib', 'gen', 'out', 'vang', 'helmY', 'crewY']) this.manual[k] = true;
    this.rem = new Reminder(o.remind ?? this.help.remind); this.ear30 = 0; this.steerHold = null; this.rk = 0; this.ask = null; this.tactic = 0; this.over = null; this.clock = o.mode === 'regata' ? -(o.count ?? 30) : 0; this.me = this.race.entrant(b); this.noCrash = -9; this.cp = coppia(); this.ost = {}; this.prS = []; this.prT = 0; b.dn.on = o.danni !== false; b.dn.forza = .94 + .12 * ((o.seed * 7919 % 97) / 97);
    if (o.mode === 'regata' && o.rival) { const [rx, ry] = this.race.pt(-46, -10); const r = this.rb = new Boat({ x: rx, y: ry, psi: (180 - 58) * D, u: .8 }); r.TWA = 58 * D; r.cmd.main = r.sMain = 0; r.cmd.jib = r.sJib = .1; r.holder = 'crew'; r.cmd.out = r.out = a.out; r.cmd.vang = r.vang = a.vang; this.rai = new Computer(r, this.field, { skill: o.rival, seed: o.seed * 29 + 11, solo: true }); this.rai.lateStart = { principiante: -3, buono: -1, esperto: .5 }[o.rival]; this.rv = this.race.entrant(r); r.dn.on = o.danni !== false; r.dn.forza = .94 + .12 * ((o.seed * 104729 % 89) / 89); }
    if (o.mode !== 'regata') this.assesta(down && !o.gen);
    if (o.mode === 'esercizio') this.ex = new Exercise(this, o.ex); if (o.mode === 'tutorial') this.tut = new Tutorial(this, o.step || 0); this.sync();
  }
  // si comincia con la barca gia' in assetto: pesi, vele e velocita' giusti per il vento che c'e'
  assesta(senzaGen) {
    const b = this.b, ai = this.ai, x = b.x, y = b.y, w = { ...b.w }, v = b.hoist, holder = b.holder, fermo = { sample: (X, Y, t, o) => Object.assign(o, w) }; ai.noGen = senzaGen; ai.noTrap = holder === 'helm' || this.o.mode === 'tutorial'; const sv = ai.autoHoist; ai.autoHoist = false; ai.hoistReq = v > .5;
    for (let i = 0; i < 14 / DT; i++) { ai.step(DT); b.step(DT, fermo); if (b.mode !== 'sail') break; }
    if (b.mode !== 'sail') { b.mode = 'sail'; b.phi = b.p = 0; b.capsizes = 0; b.cause = null; } Object.assign(b, { x, y, t: 0, dist: 0, holder, passT: 0 }); b.hist.length = b.ev.length = 0; ai.calls.length = 0; ai.callT = {}; ai.noGen = false; ai.noTrap = false; ai.autoHoist = sv; ai.hoistReq = undefined; ai.man = null; ai.upT = 2; ai.manT = 9;
  }
  get human() { return this.role; }
  get gen() { return this.b.hoist > .5; }
  get meHolds() { return (this.b.holder === 'helm') === (this.role === 'timoniere'); }
  say(txt, prio = 2, dur = 2.6, who = null, id = null) { this.msgs.push({ txt, prio, dur, who, id }); }
  // quali comandi spettano al computer in questo istante
  sync() {
    const c = this.ai.ctl, mine = OWN[this.role]; for (const r of ['timoniere', 'prodiere']) for (const k of OWN[r]) c[k] = r !== this.role || !(k === 'rud' || k === 'hoist' || this.manual[k]); if (this.b.noRud) { c.rud = c.main = c.jib = c.hoist = c.aft = false; c.out = c.vang = c.helmY = c.crewY = true; this.ai.noTrap = true; this.ai.rete = null; this.ai.umanoPro = false; return; } c.rud = this.role !== 'timoniere'; this.ai.umanoPro = this.role === 'prodiere'; c.hoist = this.role !== 'prodiere'; c.aft = this.help.autoTrap; c.main = !this.meHolds || !this.manual.main; this.ai.rete = this.meHolds && c.main ? this.help.rete : null;
  }
  get pesoTu() { return this.b.noRud || !!this.manual[this.role === 'timoniere' ? 'helmY' : 'crewY']; }
  pesoKey() { if (this.b.noRud) return; // B: il peso passa da me al computer e viceversa. Non cambia mai da solo
    const k = this.role === 'timoniere' ? 'helmY' : 'crewY'; if (this.pesoTu) { delete this.manual.helmY; delete this.manual.crewY; this.sync(); this.say(T('Peso in automatico: lo muove il computer'), 3, 2.4); } else this.touch(k);
  }
  isAuto(k) { if (this.b.noRud) return k === 'main' || k === 'jib' ? false : k === 'gen' ? null : true; if (k === 'main') return this.meHolds ? !this.manual.main : null; return OWN[this.role].includes(k) ? !this.manual[k] : null; } // null = e' dell'altro
  touch(k) { if (this.manual[k]) return; const c = this.b.cmd, b = this.b; this.manual[k] = true; ({ main: () => c.main = b.sMain, jib: () => c.jib = b.sJib, gen: () => c.gen = b.sGen, out: () => c.out = b.out, vang: () => c.vang = b.vang, helmY: () => c.helmY = b.helmY, crewY: () => { c.crewY = b.crewY; c.trap = b.trapPhase === 'out' || b.trapPhase === 'hook'; } })[k]?.(); if (k === 'helmY' || k === 'crewY') { this.manual.helmY = this.manual.crewY = true; if (this.t > .5) this.say(T('Ora il peso lo muovi tu. Con B torna automatico'), 3, 3); } this.sync(); }
  allAuto() { if (this.b.noRud) return; this.manual = {}; this.sync(); this.say(T('Peso e regolazioni in automatico'), 3, 2); }
  // --- azioni del giocatore ---
  switchRole() { // si continua esattamente dalle posizioni e regolazioni attuali
    this.role = this.role === 'timoniere' ? 'prodiere' : 'timoniere'; const b = this.b, c = b.cmd, ai = this.ai, mio = this.pesoTu; if (this.help.auto) { this.manual = {}; if (mio) this.manual.helmY = this.manual.crewY = true; } Object.assign(c, { main: b.sMain, jib: b.sJib, gen: b.sGen, out: b.out, vang: b.vang, helmY: b.helmY, crewY: b.crewY, trap: b.trapPhase === 'out' || b.trapPhase === 'hook', trapExt: b.trap || 1 }); this.steerHold = null; this.rk = b.rud;
    if (this.role === 'prodiere') { const t = Math.abs(b.TWA); ai.goal = { mode: 'libero', side: b.windSide, twa: t, hold: false }; this.setAsk(t); ai.I = 0; ai.man = null; ai.hoistReq = undefined; ai.trapCall = null; } else { ai.hoistReq = b.hoist > .3 || c.gen_up; ai.trapCall = c.trap; ai.man = null; }
    this.msgs.length = 0; if (this.msg && this.msg.prio < 4) this.msg = null; this.rem.hide(); this.sync(); this.ev.push(['role', this.role]);
  }
  pass() { const b = this.b, r = b.passMain(); if (r) { this.rem.hide(); this.manual.main = this.help.auto ? false : true; this.say(T(b.passTo === 'crew' ? 'Randa al prodiere…' : 'Randa al timoniere…'), 2, 1.1); } else if (b.mode === 'sail' && b.passT <= 0 && b.hoist > .02) this.say(T('Il prodiere ha in mano la scotta del gennaker: prima ammaina'), 3, 2.6); this.sync(); return r; }
  trapKey() {
    const b = this.b, c = b.cmd; if (b.mode !== 'sail') return;
    if (this.role === 'timoniere') { if (b.holder !== 'helm') { this.say(T('La randa ce l’ha il prodiere: al trapezio decide lui'), 1, 2.2); return; } const on = !(this.ai.trapCall === true); this.ai.trapCall = on; this.say(T(on ? 'Trapezio!' : 'Entra!'), 4, 1.4, 'timoniere'); this.ev.push(['call', on]); return; }
    this.touch('crewY'); if (b.trapPhase === 'out' || b.trapPhase === 'hook' || c.trap) { c.trap = false; } else { if (b.genBusy) { this.say(T('Prima finisci con la drizza'), 2, 1.8); return; } const s = Math.abs(b.crewY) > .45 ? Math.sign(b.crewY) : b.windSide; c.crewY = s * .88; c.trap = true; c.trapExt = 1; }
  }
  hoistKey() {
    const b = this.b, c = b.cmd; if (b.mode !== 'sail') return; const up = c.gen_up || b.hoist > .02;
    if (!up && b.passT > 0) { this.say(T('Aspetta: la scotta della randa sta passando di mano'), 2, 1.6); return; }
    if (!up && b.holder === 'crew') { this.say(Reminder.text('portanti', this.role), 3, 3, null, 'block'); this.ev.push(['blocked']); return; }
    if (!up && Math.abs(b.TWA) < 75 * D) { this.say(T('Poggia prima di issare: così vicino al vento il gennaker rovescia la barca'), 3, 3); this.ev.push(['blocked']); return; }
    if (this.role === 'timoniere' && c.gen_up && b.hoist < .6 && this.ai.hoistReq !== true) { this.ai.hoistReq = true; this.say(T('Issa!'), 4, 1.4, 'timoniere'); return; } // il prodiere aveva gia' cominciato
    if (this.role === 'timoniere') { this.ai.hoistReq = !up; this.say(T(!up ? 'Issa!' : 'Ammaina!'), 4, 1.4, 'timoniere'); return; }
    if (b.trapPhase !== 'in') { this.say(T('Rientra dal trapezio: ti servono le mani per la drizza'), 3, 2.4); c.trap = false; } c.gen_up = !up; if (!up && Math.abs(b.crewY) > .8) c.crewY = Math.sign(b.crewY) * .6; this.sync();
  }
  // Planata: la decide il giocatore. Pesi indietro, una pompata, e la barca parte solo se il resto e' a posto
  planeKey() {
    const b = this.b, ai = this.ai; if (b.mode !== 'sail') return;
    if (ai.ctl.aft && (ai.plan || b.onPlane)) { ai.planOff = 25; ai.plan = false; this.planeReq = false; this.say(T('Pesi avanti'), 2, 1.2, this.role); return; } ai.planOff = 0; if (this.planeReq) { this.planeReq = false; this.say(T('Pesi avanti'), 2, 1.2, this.role); return; }
    if (this.ai.man || this.ai.turning || Math.abs(b.TWA) < 33 * D) { this.say(T('Prima finisci la manovra, poi si plana'), 2, 2); return; }
    this.planeReq = true; this.plW = 0; this.plTold = false; this.plPump = false; this.say(T('Planata!'), 4, 1.2, this.role); this.ev.push(['call', true]);
  }
  planeTick(dt) {
    const b = this.b, ai = this.ai, gen = b.hoist > .5; if (ai.ctl.aft && !this.planeReq) return; if (b.mode !== 'sail') { this.planeReq = false; ai.plan = false; return; }
    if (this.planeReq && (ai.turning === 'virata' || (ai.man && ai.man.type === 'virata'))) this.planeReq = false;
    ai.plan = !!this.planeReq; if (!ai.ctl.aft || this.planeReq) b.cmd.aft = this.planeReq ? 1 : gen && b.u > 2.8 ? .25 : 0; if (!this.planeReq) return;
    if (b.onPlane) { this.plW = 0; this.plTold = true; return; } this.plW += dt * (this.plW > 2 && b.u > 3.35 && b.pl.piatta ? .4 : 1); // ci siamo quasi: si insiste ancora un po'
    if (!this.plPump && b.aft > .55 && (b.u > 3.55 || this.plW > 1.3)) this.plPump = b.pump() || this.plW > 1.6;
    if (this.plW > 3.4 && !this.plTold) { this.plTold = true; this.say(this.whyNoPlane(), 3, 3.6); } if (this.plW > 5 && this.help.auto) this.planeReq = false;
  }
  whyNoPlane() {
    const b = this.b, p = b.pl, a = Math.abs(b.TWA) / D, h = Math.round(Math.abs(b.phi) / D), kn = b.w.tws / KN, g = this.good(), off = !b.fill || b.fill.main < .6 || Math.abs(b.sMain - g.main) > .17 || (b.hoist > .5 && b.curl[1] > .4);
    if (!p.piatta) return T('Non plana: barca sbandata di {0}°, prima appiattiscila', h); if (off) return b.sMain > g.main + .15 ? T('Non plana: randa troppo cazzata per questo angolo') : T('Non plana: le vele non portano, cazza finché tirano');
    if (a < 66) return kn < 11 ? T('Non plana: di bolina ci vuole più vento') : a < 50 ? T('Non plana: poggia di qualche grado e prendi velocità') : kn < 13.5 ? T('Non plana: manca spinta, aspetta una raffica') : T('Non plana: manca poco, aspetta la raffica e riprova');
    if (a > 95 && b.hoist < .5) return T('Non plana: senza gennaker manca spinta'); if (a > 140) return T('Non plana: sei troppo poggiato, orza un poco'); return kn < 8 ? T('Non plana: serve più vento') : T('Non plana: orza un poco e aspetta la raffica');
  }
  turnKey() { if (this.role !== 'prodiere' || this.ai.man) return; this.ai.request('auto'); this.tactic = 14; this.ask = null; }
  setAsk(t) { const g = this.ai.goal, up = upTWA((this.ai.twsF || this.b.w.tws) / KN); this.ask = t; g.hold = false; if (t <= up + 4 * D) { g.mode = 'bolina'; g.twa = null; } else if (t >= 116 * D && this.b.hoist > .4) { g.mode = 'lasco'; g.twa = t; } else { g.mode = 'libero'; g.twa = t; } }
  righting() { if (this.b.startRighting()) { this.say(T('Raddrizziamo: il prodiere nuota alla deriva e ci sale sopra'), 3, 3); return true; } return false; }
  // Passo del gatto: si puo' chiedere in tutti e due i ruoli, solo finche' la finestra e' aperta
  get gattoOra() { return this.b.gatOpen > 0 && !this.b.gat && !this.demo; }
  gattoKey() { if (!this.gattoOra) return false; const fuori = this.b.trap > .05; if (!this.b.startGatto()) return false; this.stats.gatti = (this.stats.gatti || 0) + 1; this.say(T(this.role === 'timoniere' ? 'Sulla deriva!' : fuori ? 'Sgancia e scavalca!' : 'Scavalca!'), 7, 1.3, this.role === 'timoniere' ? 'timoniere' : null); return true; }
  // Lasco: rotta dritta oppure carica e scarica
  tecKey() { const a = this.ai, q = ['auto', 'dritta', 'onda']; a.tec = q[(q.indexOf(a.tec) + 1) % 3]; a.onda = null; this.say(this.tecNome(), 3, 2.6); this.ev.push(['tec']); }
  tecNome() { const a = this.ai, kn = (a.twsS || this.b.w.tws) / KN; return a.tec === 'dritta' ? T('Rotta dritta: bassa e costante') : a.tec === 'onda' ? T('Carica e scarica: orza per caricare, poi poggia') : T(tecnicaMigliore(kn, a.tecNow) === 'onda' ? 'Rotta automatica: con questo vento carica e scarica' : 'Rotta automatica: con questo vento dritti'); }
  get inLasco() { return this.b.mode === 'sail' && this.b.hoist > .95 && Math.abs(this.b.TWA) > 95 * D; }

  // in: { rud:-1..1, sheet:-1..1, body:-1..1, jib, out, vang, course, fine, sheetAbs, bodyAbs, rudAbs }
  controls(dt, i) {
    const b = this.b, c = b.cmd, f = i.fine ? .3 : 1, helm = this.role === 'timoniere'; if (b.mode !== 'sail') { this.steerHold = null; this.rk = 0; return; }
    if (b.noRud) { // esercizio: la pala non c'e'. Freccia o cursore del timone muovono il fiocco, i due corpi si spostano insieme
      const j = i.jib || (i.rudAbs != null && Math.abs(i.rudAbs) > .06 ? i.rudAbs * 1.4 : 0); c.rud = 0; if (i.rud && this.msgIdle('notim', 6)) this.say(T('Il timone non c’è: usa randa, fiocco e peso'), 3, 2.4);
      if (j) c.jib = clamp(c.jib + j * .25 * f * dt, 0, 1); if (i.sheet || i.sheetD) c.main = clamp(c.main + (i.sheet || 0) * .17 * f * dt + (i.sheetD || 0) * .5, 0, 1); // piano: ogni regolazione ha la sua rotta, la barca ci mette qualche secondo a trovarla
      if (i.body) this.sbT = clamp((this.sbT ?? 3) - i.body * b.windSide * 14 * f * dt, -9, 14); else if (i.bodyAbs != null) this.sbT = 3 - i.bodyAbs * b.windSide * 11; this.ai.sbT = this.sbT ?? 3; return; } // A e D scelgono quanto tenerla sbandata: i due corpi si muovono insieme per tenerla li'
    if (helm) {
      const u = Math.abs(b.u), mx = lerp(.66, .36, smooth(3.2, 8, u));
      if (i.rudAbs != null && Math.abs(i.rudAbs) > .03) { c.rud = i.rudAbs * mx; this.rk = c.rud; this.steerHold = null; }
      else if (i.rud) { const k = Math.sign(i.rud); this.rkT = k === this.rkS ? this.rkT + dt : 0; this.rkS = k; this.steerHold = null;
        if (this.help.hold) { // con gli aiuti la freccia chiede un'accostata, non un angolo di timone: un tocco sposta la prua di un paio di gradi, tenendo premuto gira sempre piu' in fretta
          const rT = k * lerp(17, 66, smooth(.14, .95, this.rkT)) * D * f, w = clamp(rT * 2.5 / Math.max(1.2, u) + .55 * (rT - b.r), -mx, mx) * (b.u < -.1 ? -1 : 1); this.rk += clamp(w - this.rk, -3.4 * dt, 3.4 * dt); }
        else { const v = Math.sign(this.rk) !== k && Math.abs(this.rk) > .01 ? 3.4 : 1.25; this.rk = clamp(this.rk + i.rud * v * f * dt, -mx, mx); } c.rud = this.rk; }
      else { this.rkS = 0; const back = 2.8 * dt; this.rk -= clamp(this.rk, -back, back); if (this.help.hold && Math.sign(this.rk) === Math.sign(b.r)) this.rk *= 1 - Math.min(1, dt * 9); const h = this.help.hold;
        if (h && Math.abs(this.rk) < .05) { // un timoniere vero tiene la barca dritta
          const a = Math.abs(b.TWA), ok = a > 36 * D && a < 168 * D; if (!this.steerHold) { if (Math.abs(b.r) < .10) this.steerHold = { psi: b.psi, twa: b.TWA, I: 0 }; c.rud = clamp(-.75 * b.r, -.16, .16) * (b.u < 0 ? -1 : 1); }
          else { const s = this.steerHold; if (h === 'vento' && ok) { const tgt = wrap(b.w.twd - s.twa); s.psi += wrap(tgt - s.psi) * dt * .9; if (a < 62 * D) s.twa = Math.sign(s.twa) * lerp(Math.abs(s.twa), clamp(Math.abs(s.twa), upTWA(b.w.tws / KN), 60 * D), dt * .4); } const e = wrap(s.psi - b.psi); if (Math.abs(e) > .5) this.steerHold = null; else { s.I = clamp(s.I + e * dt * .6, -.25, .25); c.rud = clamp((1.0 * e - .65 * b.r + s.I) * clamp(3.6 / Math.max(1, u), .5, 1.6), -.22, .22) * (b.u < -.1 ? -1 : 1); } } }
        else c.rud = this.rk; }
      if (i.body) { this.touch('helmY'); c.helmY = clamp(b.helmY + i.body * .34, -P.yCinghie, P.yCinghie); if (Math.abs(c.helmY) < 1.0 && f < 1) c.helmY = b.helmY + i.body * .1; } else if (i.bodyAbs != null) { this.touch('helmY'); c.helmY = i.bodyAbs * P.yCinghie; } else if (this.manual.helmY && this._hb) c.helmY = b.helmY; this._hb = !!i.body;
      if (i.out || i.vang) this.regola = { k: i.out ? 'out' : 'vang', t: this.t }; if (i.out) { this.touch('out'); c.out = clamp(c.out + i.out * .45 * dt, 0, 1); } if (i.vang) { this.touch('vang'); c.vang = clamp(c.vang + i.vang * .45 * dt, 0, 1); }
      c.boomPull = 0; if (b.holder === 'helm' || b.holder === 'crew') { const w = b.windSide, late = Math.abs(b.TWA) > 158 * D && Math.sign(b.boom) === w; if (late && Math.abs(b.r) > .03) c.boomPull = -w; } // strambando si porta il boma di la' a mano
      if (i.sheet && b.holder === 'helm') { this.touch('main'); c.main = clamp(c.main + i.sheet * .50 * f * dt, 0, 1); } if (i.sheetD && b.holder === 'helm') { this.touch('main'); c.main = clamp(c.main + i.sheetD, 0, 1); }
    } else {
      if (i.body || i.bodyAbs != null) { this.touch('crewY'); const out = b.trapPhase !== 'in'; const s = Math.sign(b.crewY) || 1; if (out) { if (i.body) c.trapExt = clamp(b.trap + i.body * s * .30, .12, 1); else c.trapExt = clamp(Math.abs(i.bodyAbs), .12, 1); } else c.crewY = i.body ? clamp(b.crewY + i.body * .34, -.88, .88) : i.bodyAbs * .88; } else if (this.manual.crewY && this._cb) { if (b.trapPhase === 'in') c.crewY = b.crewY; else c.trapExt = Math.max(.12, b.trap); } this._cb = !!i.body;
      if (i.jib) { this.touch('jib'); c.jib = clamp(c.jib + i.jib * .45 * f * dt, 0, 1); }
      const g = b.hoist > .5, k = g ? 'gen' : b.holder === 'crew' ? 'main' : null; if (k && (i.sheet || i.sheetD)) { this.touch(k); c[k] = clamp(c[k] + (i.sheet || 0) * .50 * f * dt + (i.sheetD || 0), 0, 1); }
      if (i.course && !this.ai.man && this.inLasco && this.ai.tecNow === 'onda' && this.ai.tec !== 'dritta') { if (!this._ca) { const v = i.course > 0 ? 'poggia' : 'orza'; this.ai.onda = this.ai.onda === v ? null : this.ai.onda; this.ai.chiama(v, false); this.say(T(v === 'poggia' ? 'Carica!' : 'Scarica!'), 4, 1.3, 'prodiere'); this.vmTip = 1; this.ev.push(['call', v === 'poggia']); } this._ca = true; }
      else if (i.course && !this.ai.man) { const a = this.ask ?? Math.abs(b.TWA), n = clamp(a + i.course * 14 * D * dt, 30 * D, 168 * D); if (!this._ca) this.say(T(i.course > 0 ? 'Poggia' : 'Orza'), 1, 1, 'prodiere'); this._ca = true; this.tactic = 8; this.setAsk(n); } else this._ca = false;
    }
  }

  step(dt, input) {
    const b = this.b, ai = this.ai; this.t += dt; this.inp = input || {}; this.sync(); this.controls(dt, this.inp); ai.autoTrapHuman = this.help.autoTrap;
    if (this.help.autoTrap && this.role === 'timoniere' && b.holder === 'helm' && ai.trapCall !== false) ai.trapCall = true;
    const R = this.o.mode === 'regata'; if (R) this.raceTick(dt); else if (this.role === 'prodiere' && this.ask === null && !ai.man && ai.goal.mode === 'bolina' && !this.tut) { /* prosegue di bolina */ }
    if (this.role === 'prodiere' && !R && !ai.man && ai.goal.mode !== 'bolina' && this.ask !== null && this.b.hoist > .4 && ai.goal.mode === 'libero' && this.ask >= 116 * D) this.setAsk(this.ask);
    ai.step(dt); b.step(dt, this.field, this.waves);
    if (this.rb) { this.rai.step(dt); this.rb.step(dt, this.field, this.waves); if (this.rb.mode === 'capsized' && !this.rb.righting && this.rb.capT > 2.5) this.rb.startRighting(); this.rai.calls.length = 0; } this.contatti(dt); if (this.rb) { for (const e of this.rb.ev) this.suRivale(e); this.rb.ev.length = 0; }
    for (const e of b.ev) this.onBoat(e); b.ev.length = 0;
    for (const k of ai.calls) { const safety = /Raffica|Buco|Lasca|Cazza|Poggia|Orza|Rientra|Fuori|Dentro|Ammaina|arica!/.test(k.id); if (!this.help.hints && this.role === k.who) continue; this.say(k.txt, safety ? 4 : 3, 1.7, k.who); if (k.id === 'Trapezio!') this.ev.push(['aicall', true]); } ai.calls.length = 0;
    this.shore(); this.planeTick(dt); this.gustTick(dt); this.lascoTick(dt); const busy = b.mode !== 'sail' || b.passT > 0 || !!ai.man || (Math.abs(b.r) > .25) || Math.abs(b.TWA) < 33 * D || Math.abs(b.TWA) > 165 * D; if (!this.tut || this.tut.remind) this.rem.update(dt, b, this.role, busy, this.msg);
    this.stats.top = Math.max(this.stats.top, b.speedKn); if (this.ex) this.ex.step(dt); if (this.tut) this.tut.step(dt); this.hint(dt); this.pump(dt);
  }
  // il lago ha delle rive: prima si avvisa, poi si riparte dal largo
  shore() {
    const b = this.b, sp = Math.sin(b.psi), cp = Math.cos(b.psi), d = [[b.x - SHORE.w, -sp], [SHORE.e - b.x, sp], [SHORE.n - b.y, cp], [b.y - SHORE.s, -cp]]; for (const [m, out] of d) {
      if (m < 0) { b.x = clamp(b.x * .2, -150, 150); b.y = clamp(b.y * .2, -150, 150); this.steerHold = null; this.say(T('A riva non si passa: ripartite dal centro del lago'), 4, 3.5); return; }
      if (m < 150 && out > .15) { if (this.role === 'prodiere' && this.o.mode === 'libera' && !this.ai.man && this.msgIdle('rivaAI', 25)) this.ai.request('auto'); if (this.msgIdle('riva', 7)) this.say(T(Math.abs(b.TWA) < 95 * D ? 'Riva vicina: vira!' : 'Riva vicina: stramba!'), 4, 2.2); return; } }
  }
  suRivale(e) { const [k, v] = e, b = this.rb; if (k === 'strappata' && v === 'main') this.say(T('Il rivale ha la randa strappata'), 3, 2.8); else if (k === 'scafo' && e[1] === 'falla') this.say(T('Il rivale ha una falla nello scafo'), 3, 2.8); else if (k === 'acqua' && v === 3) this.say(T('Il rivale è pieno d’acqua e si ritira'), 3, 3); if (/^(strappo|strappata|palo|scafo)$/.test(k)) this.ev.push(['lontano', k, v]); }
  onBoat(e) {
    this.ev.push(e); const [k, v, w] = e, b = this.b, c = b.cmd;
    if (k === 'capsize') { this.stats.caps++; this.capAt = this.t; this.ai.trapCall = null; this.say(v.txt, 6, 6, null, 'cause'); this.lastCause = v; this.rem.hide(); this.ask = null; this.G = null; }
    else if (k === 'gatto') { this.msgs.length = 0; this.msg = null; if (v) this.say(T('In piedi sulla deriva: ora si appende e la barca torna su'), 6, 3); else this.say(T('Troppo tardi: è scivolato in acqua'), 6, 3); }
    else if (k === 'gattono') { this.msg = null; this.say(T('La barca è tornata su: rientra e riparti'), 4, 2.2); }
    else if (k === 'righted') {
      if (this.tut) this.restart = true; const s = Math.round(this.t - (this.capAt || this.t)); this.say(v ? T('Raddrizzata senza nuotare: {0} secondi. Ora riparti con calma', s) : T('Di nuovo in assetto dopo {0} secondi: vele lasche, riparti con calma', s), 4, 4);
      if (this.help.auto) { const mio = this.pesoTu; this.manual = {}; if (mio) this.manual.helmY = this.manual.crewY = true; } c.main = b.sMain; c.jib = b.sJib; c.helmY = b.helmY; c.crewY = b.crewY; this.ai.goal = { mode: 'bolina', side: b.windSide, twa: null, hold: false }; this.ai.hoistReq = this.role === 'timoniere' ? false : undefined; this.sync(); }
    // danni: che cosa e' successo e che cosa si fa adesso
    else if (k === 'strappo') { this.say(T({ carico: { main: 'Troppo vento per una randa così cazzata: si è strappata. Lascala subito', jib: 'Il fiocco si è strappato', gen: 'Il gennaker si è strappato: ammainalo' }, albero: { main: 'L’albero dell’altra barca ti ha strappato la randa', jib: 'L’albero dell’altra barca ti ha strappato il fiocco', gen: 'L’albero dell’altra barca ti ha strappato il gennaker' }, prua: { main: 'Ti sono passati sopra la randa: è strappata', jib: 'Ti sono passati sopra il fiocco: è strappato', gen: 'Ti sono passati sopra il gennaker: è strappato' } }[e[3]][v]), 7, 4.2); }
    else if (k === 'strappata') this.say(T({ main: b.dn.intera('jib') > .5 ? 'Randa strappata da parte a parte: si va avanti col solo fiocco' : 'Randa strappata da parte a parte', jib: 'Fiocco strappato da parte a parte', gen: 'Gennaker a pezzi: ammaina' }[v]), 7, 4.2);
    else if (k === 'tende') { if (this.msgIdle('tende' + v, 5)) this.say(T({ main: 'La randa è al limite: lasca o si strappa', jib: 'Il fiocco è al limite: poggia o lasca', gen: 'Il gennaker è al limite: lasca o si strappa' }[v]), 6, 2.4); }
    else if (k === 'scafo') this.say(T({ ammaccatura: w === 'dritta' ? 'Scafo ammaccato a dritta' : 'Scafo ammaccato a sinistra', crepa: w === 'dritta' ? 'Scafo crepato a dritta: tieni quel fianco fuori dall’acqua' : 'Scafo crepato a sinistra: tieni quel fianco fuori dall’acqua', falla: w === 'dritta' ? 'Falla a dritta: entra acqua, tieni quel fianco alto' : 'Falla a sinistra: entra acqua, tieni quel fianco alto' }[v]), v === 'ammaccatura' ? 4 : 7, 4);
    else if (k === 'acqua') this.say(T(['', 'Lo scafo fa acqua: la barca si appesantisce', 'Scafo mezzo pieno: niente planata e barca instabile', 'Scafo pieno d’acqua: qui si torna a riva'][v]), 6, 3.6);
    else if (k === 'palo') this.say(T('Il palo del gennaker si è spezzato: niente più gennaker'), 6, 3.6); else if (k === 'timone') { this.sync(); this.say(T('Timone rotto: la rotta ora la fanno le vele e i pesi'), 7, 4.5); }
    else if (k === 'plane') { this.stats.planes = (this.stats.planes || 0) + 1; this.say(T('In planata!'), 4, 1.6); }
    else if (k === 'planeoff') { if (!this.ai.man && !this.ai.turning) this.say(T({ vel: b.w.g < -.12 ? 'Fuori dalla planata: è arrivato un buco' : 'Fuori dalla planata: velocità troppo bassa', piatta: 'Fuori dalla planata: barca troppo sbandata', pesi: 'Fuori dalla planata: pesi troppo avanti', vele: 'Fuori dalla planata: le vele non tiravano più, orza prima' }[v]), 2, 2.4); }
    else if (k === 'passed') this.sync(); else if (k === 'hoisted') { const kn = (this.ai.twsS || b.w.tws) / KN; this.vm = null; this.say(this.help.hints && !this.tut && !this.ex ? T(tecnicaMigliore(kn) === 'onda' ? 'Gennaker a riva. Con questo vento: orza finché carica, poi poggia' : kn < 9 ? 'Gennaker a riva. Vento leggero: basso e dritto' : 'Gennaker a riva. Si plana sempre: dritto e basso') : T('Gennaker a riva'), 2, 3); } else if (k === 'dropped') this.say(T('Gennaker giù'), 1, 1.4);
  }
  // Raffica: si misura che cosa costa non fare niente e che cosa si guadagna a orzare o lascare
  gustTick(dt) {
    const b = this.b, ai = this.ai, kn = b.w.tws / KN, heel = b.heelLee / D, a = Math.abs(b.TWA) / D, up = a > 33 && a < 75 && b.hoist < .05 && b.mode === 'sail' && !ai.man && !ai.turning; this.knS = this.knS === undefined ? kn : this.knS + (kn - this.knS) * dt / (this.G ? 30 : 6); this.vS = this.vS === undefined ? b.speedKn : this.vS + (b.speedKn - this.vS) * dt / 3;
    const G = this.G; if (!G) { if (up && b.w.g > .10 && kn > this.knS * 1.10 && kn > 9 && this.t > 5) this.G = { t: 0, v0: this.vS, vm0: this.vS * Math.cos(b.TWA), kn0: this.knS, twa0: a, main0: b.sMain, h: 0, m: 0, orza: 0, lasca: 0, v1: 99, knM: kn }; return; }
    G.t += dt; G.h = Math.max(G.h, heel); G.knM = Math.max(G.knM, kn); G.m += (b.speedKn * Math.cos(b.TWA) - G.vm0) * KN * dt; { const i = this.inp, w = b.windSide, o = (i.rud || i.rudAbs || i.course || 0) * (i.course ? 1 : w); if (o > 0) G.orza += dt; if ((i.sheet || 0) < 0 || (i.sheetD || 0) < 0) G.lasca += dt; } G.v1 = Math.min(G.v1, b.speedKn);
    if (!up) { this.G = null; return; } if (!(G.t > 8 || (G.t > 2.5 && b.w.g < .05))) return; this.G = null; this.gusts = (this.gusts || 0) + 1; const giu = G.v0 - G.v1; this.lastGust = { ...G, giu };
    if (!this.help.hints || this.tut || this.ex) return;
    if (G.h > 23) this.say(T(G.orza < .06 && G.lasca < .06 ? 'Raffica subita: {0}° di sbandamento, {1} nodi persi. Appena sbanda orza, oppure lasca' : 'Raffica presa tardi: {0}° di sbandamento, {1} nodi persi. Muoviti appena arriva', Math.round(G.h), num(Math.max(0, giu))), 5, 4.2, null, 'raf');
    else if (G.m > 1.2 && G.h < 19 && this.msgIdle('rafok', 14)) this.say(T('Raffica presa bene: {0} metri guadagnati al vento', num(G.m)), 3, 2.6, null, 'rafok');
  }
  // Al lasco conta la VMG: si tiene la media per ogni tecnica, cosi' si vede quale rende
  lascoTick(dt) {
    const b = this.b, ai = this.ai; if (!this.inLasco || ai.man || ai.turning) { this.lt = 0; return; } this.lt = (this.lt || 0) + dt; if (this.lt < 4) return; const V = this.vm || (this.vm = { ora: null, t: 0, dritta: [0, 0], onda: [0, 0] }), k = ai.tecNow === 'onda' ? 'onda' : 'dritta', v = b.speedKn * -Math.cos(b.TWA);
    V.ora = V.ora === null ? v : V.ora + (v - V.ora) * dt / 9; if (V.k !== k) { V.k = k; V.t = 0; } V.t += dt; if (V.t > 5) { V[k][0] += v * dt; V[k][1] += dt; }
  }
  // --- urti, danni e penalita' ---
  // Le barche sono oggetti veri: si spingono, si ammaccano, si bucano. In regata chi non doveva essere li' paga con un 360.
  contatti(dt) {
    const a = this.b, r = this.rb, R = this.o.mode === 'regata'; if (R) for (const [b, e, mia] of [[a, this.me, true], [r, this.rv, false]]) if (b && b.mode === 'sail') for (const id of ostacoli(b, this.race, dt, this.ost)) this.toccaBoa(e, id, mia);
    if (!r) return; const C = this.cp; if ((this.prT -= dt) <= 0) { this.prT = .25; const d2 = (a.x - r.x) ** 2 + (a.y - r.y) ** 2; if (d2 < 60 * 60) { this.prS.push(precedenza(a, r, { penA: this.me.pen > 0, penB: this.rv.pen > 0 })); if (this.prS.length > 8) this.prS.shift(); this.avvisoRotta(); } else this.prS.length = 0; }
    urto(a, r, dt, C); if (C.t === 0) { if (this.t - this.noCrash > 5) { this.noCrash = this.t; this.colpa(this.prS[Math.max(0, this.prS.length - 7)] || precedenza(a, r)); } C.E = 0; } C.t += dt;
  }
  colpa(p) {
    const mia = p.chi > 0, R = this.o.mode === 'regata' && this.me.leg !== 'fine'; this.stats.urti = (this.stats.urti || 0) + 1; if (!R) { this.say(T('Contatto!'), 5, 2); return; }
    const perche = { mure: ['Contatto. Eri mure a sinistra e dovevi dare acqua', 'Contatto. Il rivale era mure a sinistra e doveva dare acqua'], sopravvento: ['Contatto. Eri sopravvento e dovevi stare alla larga', 'Contatto. Il rivale era sopravvento e doveva stare alla larga'], dietro: ['Contatto. Arrivavi da dietro e dovevi stare alla larga', 'Contatto. Il rivale arrivava da dietro e doveva stare alla larga'], virata: ['Contatto. Stavi virando e dovevi stare alla larga', 'Contatto. Il rivale stava virando e doveva stare alla larga'], penalita: ['Contatto. Chi fa la penalità sta alla larga da tutti', 'Contatto. Il rivale faceva la penalità e doveva stare alla larga'] }[p.id];
    this.penalita(mia ? this.me : this.rv, 'urto'); this.say(T(perche[mia ? 0 : 1]) + '. ' + T(mia ? 'Penalità: fai un 360' : 'Il 360 lo fa lui'), 5, 4.5);
  }
  toccaBoa(e, id, mia) { if (e.leg === 'fine' || (e.leg === 'via' && this.clock < 0 && id !== 'comitato')) return; this.penalita(e, id); if (mia) { this.say(T(id === 'comitato' ? 'Hai toccato la barca comitato. Penalità: un 360' : 'Hai toccato la boa. Penalità: un 360'), 5, 4); this.ev.push(['tocco', id]); } }
  penalita(e, id) { if (e.pen > 0) { e.pen = Math.min(2, e.pen + 1); return; } e.pen = 1; e.penId = id; e.gira = { S: 0, lo: 0, hi: 0, psi: e.b.psi, t: 0 }; if (e === this.me) this.stats.pen = (this.stats.pen || 0) + 1; }
  // il 360 vale quando la prua ha fatto un giro intero dalla stessa parte: ci stanno dentro una virata e una strambata
  girata(e, dt) { const g = e.gira; if (!g || !(e.pen > 0)) return; const d = wrap(e.b.psi - g.psi); g.psi = e.b.psi; if (e.b.mode !== 'sail') { g.S = g.lo = g.hi = 0; return; } g.S += d; g.lo = Math.min(g.lo, g.S); g.hi = Math.max(g.hi, g.S); const f = Math.max(g.S - g.lo, g.hi - g.S); if (f > (g.f || 0) + .15) { g.f = f; g.t = 0; } else if ((g.t += dt) > 14) { g.lo = g.hi = g.S; g.f = 0; g.t = 0; }
    if (f > 355 * D) { e.pen--; g.lo = g.hi = g.S; g.f = 0; if (e.pen > 0) return; if (e.ocs) { e.ocs = false; e.leg = 'bolina'; e.wp = 0; } if (e === this.me) { this.say(T('Penalità fatta: riparti'), 5, 2.4); this.ev.push(['mark']); } } }
  get giroFatto() { const g = this.me.gira; return this.me.pen > 0 && g ? Math.round(Math.max(g.S - g.lo, g.hi - g.S) / D) : 0; }
  // quando due rotte si incrociano, chi deve dare acqua
  avvisoRotta() { if (!this.help.hints || this.o.mode !== 'regata' || this.b.mode !== 'sail' || this.rb.mode !== 'sail' || this.b.noRud) return; const I = incrocio(this.b, this.rb), p = this.prS[this.prS.length - 1]; if (I.t > .3 && I.t < 7 && I.d < 5.5 && I.dist > 5 && this.msgIdle('prec', 9)) this.say(T(p.chi > 0 ? { mure: 'Rotta di collisione: sei mure a sinistra, passa dietro o vira', sopravvento: 'Rotta di collisione: sei sopravvento, stagli lontano', dietro: 'Rotta di collisione: arrivi da dietro, scansalo', virata: 'Rotta di collisione: stai virando, scansalo', penalita: 'Rotta di collisione: stai facendo la penalità, scansalo' }[p.id] : 'Rotta di collisione: la precedenza è tua, tieni la rotta'), 4, 2.8); }
  // la barca si ripara solo fuori dalla regata: arriva il gommone con i pezzi nuovi
  get riparabile() { return this.o.mode !== 'regata' && this.b.dn.rotto && this.b.mode === 'sail'; }
  ripara() { if (!this.riparabile) { if (this.o.mode === 'regata' && this.b.dn.rotto) this.say(T('In regata niente aiuti da fuori: si finisce così o ci si ritira'), 4, 3.2); return false; } this.b.dn.ripara(); this.b.noRud = this.ex?.id === 'senza'; if (this.b.ctlSenza) this.b.ctlSenza = null; this.sync(); this.say(T('Barca riparata: vele e scafo come nuovi'), 5, 2.6); this.ev.push(['mark']); return true; }
  raceTick(dt) {
    this.girata(this.me, dt); if (this.rv) this.girata(this.rv, dt); const c0 = this.clock; this.clock += dt; const c = this.clock; for (const s of [20, 10, 5, 4, 3, 2, 1]) if (c0 < -s && c >= -s) this.ev.push(['tick', s]); if (c0 < 0 && c >= 0) { this.ev.push(['horn']); this.say(T('Via!'), 4, 1.5); }
    this.rn = (this.rn || 0) + 1; if (this.rn % 12) return; const R = this.race, e = R.update(this.me, c); if (this.me.ocs && c >= 0 && !this.me.pen && this.me.leg === 'via') this.penalita(this.me, 'partenza'); if (this.rv?.ocs && c >= 0 && !this.rv.pen && this.rv.leg === 'via') this.penalita(this.rv, 'partenza'); if (e) this.raceEv(e); const re = R.update(this.rv || this.me, c); if (this.rv && re === 'arrivo' && !this.me.done) this.say(T('Il rivale è arrivato'), 2, 2.5); if (this.rv) R.steer(this.rv, this.rai, c, this.b);
    this.tactic -= dt * 12; if (this.role === 'prodiere' && this.tactic <= 0) { this.ask = null; this.ai.hoistReq = undefined; R.steer(this.me, this.ai, c, this.rb); this.ai.noGen = false; } else if (this.role === 'prodiere') this.ai.goal.hold = false;
    if (this.role === 'timoniere' && this.me.leg === 'poppa') { const [mx, my] = R.leeMark, b = this.b; if (b.cmd.gen_up && Math.hypot(b.x - mx, b.y - my) < 24 + b.u * 3.6) { this.ai.hoistReq = false; this.say(T('Ammaino!'), 3, 1.6, 'prodiere'); } }
    if (this.role === 'timoniere' && e === 'boa' && this.me.leg === 'poppa') this.ai.hoistReq = undefined;
    if (this.role === 'prodiere') { // il timoniere al computer chiama il gennaker e non gira la boa con la vela su
      const b = this.b, a = R.ar(b.x, b.y)[0] + R.low, late = b.cmd.gen_up && (this.me.leg !== 'poppa' || a < 40 + b.u * 6); if (!late) this.dropT = 0; else if (!this.ai.man) { this.dropT = (this.dropT || 0) + .1; this.ai.say('timoniere', 'Ammaina!', 3.5); if (this.help.auto && this.dropT > 9) { b.cmd.gen_up = false; b.cmd.trap = false; } if (this.dropT < 16) { const g = this.ai.goal; g.mode = 'lasco'; g.twa = 142 * D; g.side = b.windSide; if (this.rb) R.evita(this.me, this.ai, this.rb); } }
      if (this.help.hints && !b.cmd.gen_up && b.hoist < .02 && b.holder === 'helm' && b.passT <= 0 && this.me.leg === 'poppa' && !this.ai.noGen && !this.ai.man && Math.abs(b.TWA) > 112 * D) this.ai.say('timoniere', 'Issa!', 14);
    }
    if (this.me.leg === 'via' && c > 12 && !this.me.ocs && this.msgIdle('via', 20)) this.say(T('Non sei ancora partito: attraversa la linea fra la boa con la bandierina e la barca comitato'), 3, 4);
    if (this.rv && this.rv.done && !this.me.done && c > this.rv.time + 240) { this.ev.push(['horn']); this.over = { late: true, time: null, rival: this.rv.time, caps: this.stats.caps }; }
    if (this.me.ocs && c >= 0 && !this.ocsMsg) { this.ocsMsg = 1; this.say(T('Partenza anticipata. Fai un 360, oppure torna dietro la linea e riparti'), 5, 4.5); }
    if (this.me.pen > 0 && !this.me.ocs && this.me.leg !== 'fine' && this.msgIdle('pen', 18) && this.t - this.noCrash > 6) this.say(T(this.role === 'prodiere' ? 'Il timoniere fa il 360: preparati a virare e strambare' : 'Penalità da fare: gira la barca di 360 gradi, sempre dalla stessa parte'), 4, 3.4);
  }
  raceEv(e) { if (e === 'partito') { this.say(T('Partiti! Boa di bolina, da lasciare a sinistra'), 2, 3); this.ev.push(['mark']); } else if (e === 'boa') { this.say(T(this.me.leg === 'poppa' ? 'Boa di bolina girata: ora si poggia verso la boa di poppa' : this.me.leg === 'arrivo' ? 'Ultima bolina: verso l’arrivo' : 'Boa di poppa girata: di nuovo di bolina'), 2, 3); this.ev.push(['mark']); } else if (e === 'arrivopen') this.say(T('L’arrivo non vale: prima fai il 360, poi torna sotto la linea e taglia di nuovo'), 5, 4.5); else if (e === 'ripulita') { this.ocsMsg = 0; if (this.me.penId === 'partenza') this.me.pen = 0; this.say(T('Sei rientrato: ora puoi partire'), 3, 2); } else if (e === 'fuori') this.say(T('Sei passato fuori dalla linea: torna indietro e attraversala fra i due segni'), 3, 4); else if (e === 'nongirata') this.say(T('Boa non girata: va lasciata a sinistra'), 3, 4); else if (e === 'mancato') this.say(T('Traguardo mancato: passa fra la boa con la bandierina e la barca comitato'), 3, 4); else if (e === 'arrivo') { this.ev.push(['horn']); this.over = { time: this.me.time, win: !this.rv || !this.rv.done, rival: this.rv && this.rv.done ? this.rv.time : null, caps: this.stats.caps }; } }
  hint(dt) { // suggerimenti contestuali, solo con gli aiuti attivi
    if (!this.help.hints || this.tut) return; this.ht = (this.ht || 0) + dt; if (this.ht < .5) return; this.ht = 0; const b = this.b, w = b.windSide, heel = -b.phi * w / D, t = this.t, a = Math.abs(b.TWA) / D, aw = Math.abs(b.AWA) / D, helm = this.role === 'timoniere'; if (b.mode === 'capsized') { if (!b.wantR && b.capT > 3 && this.msgIdle('right', 6)) this.say(T('Premi R per raddrizzare'), 3, 4, null, 'right'); return; } if (b.mode !== 'sail' || t < 6) return;
    if (helm && b.holder === 'helm' && this.ai.trapCall !== true && this.ai.need > 1.4 && a > 36 && heel > 7 && this.msgIdle('ct', 14)) this.say(T('Troppo sbandati: chiama «Trapezio!» (T) e cazza mentre esce'), 2, 3.4, null, 'ct');
    if (!helm && b.holder === 'crew' && this.manual.crewY && b.trapPhase === 'in' && this.ai.need > 1.5 && heel > 7 && this.msgIdle('ct', 14)) this.say(T('Esci al trapezio (T) e cazza la randa insieme'), 2, 3.4, null, 'ct');
    if (Math.abs(b.u) < .7 && a < 30 && this.msgIdle('iron', 9)) this.say(T('Fermi in prua al vento: lasca, timone tutto da un lato e aspetta che la prua cada'), 3, 4, null, 'iron');
    const rdy = !this.ai.ctl.aft && !this.planeReq && !b.onPlane && b.pl.piatta && b.pl.vele && b.u > 3.5 && !this.ai.man && (a > 70 || (a > 49 && b.w.tws / KN > 13.5 && b.u > P.planeOn)); this.rdy = rdy ? (this.rdy || 0) + .5 : 0;
    if (this.rdy >= 1.5 && this.msgIdle('pl', 45)) this.say(T('Ora si può planare (P)'), 2, 2.2, helm ? 'prodiere' : 'timoniere');
    if (this.gen && !helm && this.manual.gen && b.ear < .03 && b.al.genTop > 20 && this.msgIdle('ged', 10)) this.say(T('Gennaker troppo cazzato: lasca (S) finché fa l’orecchia'), 2, 3, null, 'ged'); if (this.gen && !helm && this.manual.gen && b.curl[1] > .6 && this.msgIdle('ged2', 7)) this.say(T('Il gennaker si chiude: cazza (W)'), 3, 2.2, null, 'ged2');
    // al lasco la randa tutta lasca toglie aria al gennaker
    if (this.gen && b.copre > .09 && a > 100 && b.fill.gen > .5 && !this.ai.man && !this.ai.turning) { this.cop = (this.cop || 0) + .5; if (this.cop > 1.5 && this.msgIdle('copre', 16)) this.say(T(this.meHolds && this.manual.main ? 'La randa tutta lasca copre il gennaker: cazzala un po’ (W) e gli dai aria' : 'La randa tutta lasca copre il gennaker'), 3, 3.4, null, 'copre'); } else this.cop = 0;
    // accelerando il vento apparente viene avanti: le vele vanno cazzate un po'
    const H = this.awH || (this.awH = []); H.push([aw, a, b.speedKn]); if (H.length > 9) H.shift(); const o = H[0], man = this.manual[this.gen && !helm ? 'gen' : 'main'] && (this.gen && !helm ? true : this.meHolds);
    if (H.length > 8 && o[0] - aw > 11 && Math.abs(o[1] - a) < 7 && b.speedKn > o[2] + 1.2 && !this.ai.man && this.msgIdle('appa', man ? 14 : 45)) this.say(T(man ? 'Accelera: il vento apparente viene avanti, cazza un po’ (W)' : 'Accelera: il vento apparente viene avanti e le vele vanno cazzate un po’'), 3, 3, man ? null : null, 'appa');
  }
  msgIdle(id, gap) { this.seen = this.seen || {}; if (this.t - (this.seen[id] ?? -99) < gap) return false; this.seen[id] = this.t; return true; }
  pump(dt) { // un messaggio alla volta, il piu' importante
    if (this.msg) { this.msg.dur -= dt; if (this.msg.dur <= 0) this.msg = null; } if (!this.msgs.length) return; this.msgs.sort((a, b) => b.prio - a.prio); const n = this.msgs[0]; if (n.prio < 3 && this.rem.show > 0) { this.msgs.length = 0; return; } if (!this.msg || n.prio > this.msg.prio || (n.prio === this.msg.prio && n.prio >= 3 && this.msg.prio < 6)) this.msg = n; this.msgs.length = 0; }
  get reminder() { return this.rem.show > 0 && !this.msg ? this.rem.text : null; }
  good() { // fasce consigliate, attenuate
    const b = this.b, a = advice(b, this._a || (this._a = {})), g = this._g || (this._g = { ...a }), heel = b.heelLee / D; const m = clamp(a.main - clamp((heel - 9) * .018, 0, .35), 0, .97); for (const k of ['jib', 'gen', 'out', 'vang']) g[k] += (a[k] - g[k]) * .06; g.main += (m - g.main) * .06; return g; }
}

// --- esercizi -----------------------------------------------------------------
export const EXERCISES = {
  piatta: { nome: 'Barca piatta', txt: 'Bolina con raffiche: supera 5 raffiche di fila senza sbandare oltre 20°.', wind: { ...PRESETS.rafficato, mean: 11, lull: .15, lullFreq: .2, gust: .45, gustFreq: .9 }, role: 'timoniere', holder: 'helm', goal: 5, unit: 'raffiche' },
  orecchia: { nome: 'Gennaker sull’orecchia', txt: 'Da prodiere: tieni una piccola orecchia sul gennaker per 30 secondi in tutto.', wind: { ...PRESETS.medio, mean: 11 }, role: 'prodiere', holder: 'helm', start: 'lasco', gen: true, goal: 30, unit: 's' },
  filetti: { nome: 'Bolina sui filetti', txt: 'Il fiocco resta cazzato al massimo: cerca la bolina col timone finché i due filetti del fiocco corrono paralleli. 40 secondi in tutto.', wind: { ...PRESETS.medio, mean: 11, shift: 8, gust: .18, lull: .15 }, role: 'timoniere', holder: 'crew', goal: 40, unit: 's' },
  onda: { nome: 'Carica e scarica', txt: 'Al lasco col gennaker: orza finché il prodiere dice «Carica!», poggia finché dice «Scarica!». Quattro giri restando in planata.', wind: { ...PRESETS.medio, mean: 10.5, gust: .15, gustFreq: .4, lull: .12, lullFreq: .3 }, role: 'timoniere', holder: 'helm', start: 'lasco', gen: true, tec: 'onda', goal: 4, unit: 'giri' },
  senza: { nome: 'Senza timone', txt: 'La pala del timone non c’è: la rotta la fanno le vele e i pesi. Cazza la randa e la barca orza; lascala, tieni dentro il fiocco e poggia. Sbandata sottovento orza, sopravvento poggia. Porta e tieni la prua su quattro rotte.', wind: { ...PRESETS.leggero, mean: 8.5, gust: .10, gustFreq: .2, lull: .10, lullFreq: .15, shift: 2.5 }, role: 'timoniere', holder: 'helm', goal: 4, unit: 'rotte' },
  gatto: { nome: 'Passo del gatto', txt: 'La scotta si incastra e la barca si corica: appena compare il pulsante, premi Spazio. Il prodiere scavalca sulla deriva. Tre scuffie senza nuotare.', wind: { ...PRESETS.medio, mean: 12, gustFreq: .1, lullFreq: .1 }, role: 'prodiere', holder: 'crew', goal: 3, unit: 'scuffie asciutte' },
  virate: { nome: 'Virate pulite', txt: 'Quattro virate senza scendere sotto 1,5 nodi e senza scuffiare.', wind: { ...PRESETS.medio, mean: 12, gustFreq: .2, lullFreq: .1 }, role: 'timoniere', holder: 'crew', goal: 4, unit: 'virate' },
  potenza: { nome: 'Trapezio e randa', txt: 'Prodiere fuori, randa cazzata, barca fra −3° e 13°: tieni la potenza per 20 secondi.', wind: { ...PRESETS.medio, mean: 13, lull: .2, gust: .2 }, role: 'timoniere', holder: 'helm', goal: 20, unit: 's' },
  planata: { nome: 'Planata di bolina', txt: 'Tanto vento: poggia di qualche grado, tieni la barca piatta e premi P. Resta in planata 25 secondi in tutto.', wind: { ...PRESETS.fresco, mean: 17, gust: .2, gustFreq: .5, lull: .15, lullFreq: .25 }, role: 'timoniere', holder: 'crew', goal: 25, unit: 's' },
};
// tiene la rotta con le sole vele e i pesi: randa per orzare, fiocco al contrario, barca sbandata un filo dalla parte giusta
export function pilotaVele(b, twa, o = {}) {
  const q = [], a = {}; let I = 0, m0 = null; return () => { const w = b.windSide; q.push([Math.abs(b.TWA), b.r * w]); const [t, rv] = q.length > 24 ? q.shift() : q[0], e = (t - twa * D) / D; advice(b, a); m0 = m0 === null ? a.main * .8 : m0 + (a.main * .8 - m0) * DT / 4; I = clamp(I + e * DT * .02, -.6, .6); const v = clamp(e * (o.kp ?? .035) - rv / D * (o.kd ?? .030) + I, -1, 1); // v > 0: serve orzare
    b.cmd.main = clamp(m0 + v * .45 - Math.max(0, b.heelLee / D - 14) * .02, 0, 1); b.cmd.jib = clamp(.8 - v * .5, .1, 1); b.cmd.rud = 0; return clamp(3 + v * 7, -4, 10); }; } // restituisce lo sbandamento che vorrebbe, gradi sottovento
const ROTTE = [70, 50, 95, 60]; // gradi dal vento, una dopo l'altra
class Exercise {
  get text() { return this.id === 'senza' ? T('Porta il vento a {0}° e tienilo lì 6 secondi: ora è a {1}°. W S randa, Q E fiocco, A D sbandamento.', ROTTE[Math.min(this.n, 3)], Math.round(Math.abs(this.s.b.TWA) / D)) : T(this.d.txt); }
  get quota() { return (this.n + (this.id === 'senza' ? (this.tieni || 0) / 6 : 0)) / this.d.goal; }
  constructor(s, id) { this.s = s; this.id = id; this.d = EXERCISES[id]; this.n = 0; this.in = false; this.bad = false; this.lastSide = s.b.windSide; this.ok = false; this.minV = 9; if (id === 'piatta' || id === 'potenza') { s.manual.main = true; s.b.cmd.main = s.b.sMain; } if (id === 'orecchia') { s.manual.gen = true; } if (id === 'onda') s.ai.tec = 'onda'; this.wt = 6; if (id === 'senza') this.via(); }
  via() { // si parte gia' in equilibrio, poi tocca al giocatore
    const { s } = this, b = s.b, x = b.x, y = b.y, w = { ...b.w }, fermo = { sample: (X, Y, t, o) => Object.assign(o, w) }; b.noRud = true; b.mode = 'sail'; b.phi = b.p = b.r = 0; b.psi = wrap(b.w.twd - 70 * D); b.TWA = 70 * D; b.u = 2.6; b.boom = -.6 * b.windSide; b.helmY = b.crewY = .3 * b.windSide; b.trap = 0; b.trapPhase = 'in'; const c = pilotaVele(b, 70); s.sync();
    for (let i = 0; i < 16 / DT; i++) { s.ai.sbT = c(); s.ai.step(DT); b.step(DT, fermo); if (b.mode !== 'sail') break; } Object.assign(b, { x, y, t: s.t, dist: 0 }); b.hist.length = b.ev.length = 0; s.ai.calls.length = 0; s.ai.callT = {}; s.sbT = clamp(s.ai.sbT, -2, 6); }
  step(dt) {
    const { s } = this, b = s.b, h = b.heelLee / D; if (s.over) return; const cap = b.mode !== 'sail';
    if (this.id === 'piatta') { const g = b.w.g; if (g > .10 && !this.in && Math.abs(b.TWA) < 1.3) { this.in = true; this.bad = false; } if (this.in && (h > 20 || h < -15 || cap)) { if (!this.bad) { this.bad = true; this.n = 0; s.say(T('Oltre il limite: si ricomincia da zero'), 3, 2.4); } } if (this.in && g < .05) { this.in = false; if (!this.bad) { this.n++; s.say(T('Raffica superata: {0} su {1}', this.n, 5), 3, 1.8); s.ev.push(['mark']); } } }
    if (this.id === 'orecchia') { this.on = !cap && b.hoist > .95 && b.ear > .06 && b.ear < .62 && b.curl[1] < .4; if (this.on) this.n += dt; }
    if (this.id === 'virate') { if (cap) this.n = 0; if (b.windSide !== this.lastSide && Math.abs(b.TWA) < 1.2) { this.lastSide = b.windSide; this.t = 7; this.minV = b.speedKn; } if (this.t > 0) { this.t -= dt; this.minV = Math.min(this.minV, b.speedKn); if (this.t <= 0) { if (this.minV > 1.5 && !cap) { this.n++; s.say(T('Virata pulita: {0} su {1} (minimo {2} nodi)', this.n, 4, num(this.minV)), 3, 2.2); s.ev.push(['mark']); } else s.say(T('Troppo lenta: scesi a {0} nodi', num(this.minV)), 3, 2.4); } } }
    if (this.id === 'potenza') { this.on = !cap && b.trap > .85 && h > -3 && h < 13 && Math.abs(b.TWA) < 1.05 && b.speedKn > 5.2; if (this.on) this.n += dt; else this.n = Math.max(0, this.n - dt * .3); }
    if (this.id === 'filetti') { const j = b.tt.jib, ok = j.every(q => q.lu < .35 && q.st < .35); this.on = !cap && Math.abs(b.TWA) < 58 * D && ok && b.speedKn > 3.5; if (this.on) this.n += dt; }
    if (this.id === 'onda') { const a = s.ai; if (cap || !b.onPlane) { this.fuori = (this.fuori || 0) + dt; if (this.fuori > .5) this.ph = 0; } else { this.fuori = 0; if (a.onda === 'poggia' && this.ph !== 1) this.ph = 1; else if (a.onda === 'orza' && this.ph === 1) { this.ph = 0; this.n++; s.say(T('Giro completo: {0} su {1}', this.n, 4), 3, 1.6); s.ev.push(['mark']); } } }
    if (this.id === 'gatto') { b.extK = 0; if (b.mode === 'sail') { if (this.cadute && this.eraCap) { this.eraCap = false; if (b.dry) { this.n++; s.say(T('Scuffia asciutta: {0} su {1}', this.n, 3), 5, 2.4); s.ev.push(['mark']); } } this.wt -= dt; if (this.wt < 0 && (Math.abs(b.TWA) < 1.3 || b.gat)) { { const giu = -b.windSide, v = b.p * giu; b.extK = giu * clamp(1700 + (.55 - v) * 2600, 0, 2600) * smooth(0, -.5, this.wt); } b.cmd.main = Math.max(b.cmd.main, .8); if (this.wt < -7) this.wt = 5; } } else { if (!this.eraCap) { this.eraCap = true; this.cadute = (this.cadute || 0) + 1; } this.wt = 7; if (b.mode === 'capsized' && b.capT > 3.5) b.startRighting(); } }
    if (this.id === 'senza') { const a = Math.abs(b.TWA) / D, t = ROTTE[this.n]; this.on = !cap && Math.abs(a - t) < 8 && Math.abs(h) < 16 && b.speedKn > 1.5; this.tieni = this.on ? (this.tieni || 0) + dt : Math.max(0, (this.tieni || 0) - dt * .5);
      if (this.tieni > 6) { this.tieni = 0; this.n++; if (this.n < 4) s.say(T('Bene. Ora porta il vento a {0}°', ROTTE[this.n]), 4, 3); s.ev.push(['mark']); }
      this.fermo = !cap && a < 27 ? (this.fermo || 0) + dt : 0; if (this.fermo > 6) { this.fermo = 0; this.via(); s.say(T('Prua al vento e fermi: si riparte. Prima di orzare troppo lasca la randa'), 5, 4); } if (cap && b.mode === 'capsized' && b.capT > 2) b.startRighting(); if (!cap && this.eraCap) this.via(); this.eraCap = cap; }
    if (this.id === 'planata') { this.on = !cap && b.onPlane && Math.abs(b.TWA) < 70 * D; if (this.on) this.n += dt; }
    if (this.n >= this.d.goal) { s.over = { ex: this.id, time: s.t, caps: s.stats.caps }; s.ev.push(['horn']); }
  }
}

// --- tutorial: una cosa alla volta ----------------------------------------------
const hold = (t, k, ok, dt, T) => { t[k] = ok ? (t[k] || 0) + dt : Math.max(0, (t[k] || 0) - dt * .5); return clamp(t[k] / T, 0, 1); };
export const STEPS = [
  { id: 'timone', nome: 'Il timone', role: 'timoniere', holder: 'crew', kn: 9, txt: ['Freccia a destra: orza, la prua va verso il vento. Porta il vento a meno di 48°.', 'Ora freccia a sinistra: poggia, fino a 75°.', 'Torna di bolina: vento fra 40° e 52°. Quando lasci i tasti la barca va dritta.'], run(t, s, dt) { const a = Math.abs(s.b.TWA) / D; if (t.k === 0) return a < 48 ? t.next() : clamp((62 - a) / 14, 0, 1) / 3; if (t.k === 1) return a > 75 ? t.next() : 1 / 3 + clamp((a - 45) / 30, 0, 1) / 3; return 2 / 3 + hold(t, 'h', a > 38 && a < 53, dt, 3) / 3; }, setup(s) { s.b.psi = 120 * D; s.b.TWA = 60 * D; } },
  { id: 'peso', nome: 'Il peso', role: 'timoniere', holder: 'crew', kn: 11, txt: ['A e D spostano il corpo a sinistra e a destra: da quel momento il peso è tuo. Il vento viene da destra: vai fuori con D fino alle cinghie.', 'Tieni la barca quasi piatta, fra −4° e 10°, usando solo il peso.'], run(t, s, dt) { const b = s.b, h = b.heelLee / D; if (t.k === 0) return b.helmY * b.windSide > .95 && s.manual.helmY ? t.next() : clamp(b.helmY * b.windSide, 0, 1) * .4; return .4 + .6 * hold(t, 'h', h > -4 && h < 10, dt, 6); } },
  { id: 'randa', nome: 'La randa', role: 'timoniere', holder: 'helm', kn: 9, txt: ['S lasca la randa. Lascala finché sbatte: ballano i filetti sopravvento, la barca si raddrizza e rallenta.', 'W cazza. Guarda i filetti sulla vela: se balla quello sopravvento cazza ancora, se balla quello sottovento lasca un filo. Dritti tutti e due, sei a posto.'], run(t, s, dt) { const b = s.b; if (t.k === 0) return b.fill.main < .35 && s.manual.main ? t.next() : (1 - b.fill.main) * .4; return .4 + .6 * hold(t, 'h', Math.abs(b.sMain - s.good().main) < .09, dt, 4); } },
  { id: 'filetti', nome: 'La bolina e i filetti del fiocco', role: 'timoniere', holder: 'crew', kn: 10, txt: ['Di bolina il fiocco è cazzato al massimo e non si tocca più: la rotta la dicono i suoi due filetti. Orza piano finché balla quello sopravvento: sei troppo stretto.', 'Ora poggia poco alla volta finché i due filetti corrono paralleli. Tienili così per 8 secondi.'], run(t, s, dt) { const b = s.b, j = b.tt.jib, lu = (j[0].lu + j[1].lu) / 2; if (t.k === 0) { const q = hold(t, 'h', lu > .4 && Math.abs(b.TWA) < 46 * D, dt, .7); return q >= 1 ? t.next() : .35 * q; } return .4 + .6 * hold(t, 'h', j.every(q => q.lu < .35 && q.st < .35) && Math.abs(b.TWA) < 58 * D, dt, 8); }, setup(s) { s.b.psi = 128 * D; s.b.TWA = 52 * D; } },
  { id: 'passa', nome: 'Passare la randa', role: 'timoniere', holder: 'helm', kn: 10, txt: ['Di bolina la randa la tiene di solito il prodiere. Passagliela con G o col pulsante grande: per un secondo nessuno può regolarla.', 'Alle portanti serve al timoniere, perché il prodiere ha il gennaker. Riprendila con G.'], run(t, s) { const b = s.b; if (t.k === 0) return b.holder === 'crew' && b.passT <= 0 ? t.next() : b.passT > 0 ? .3 : 0; return b.holder === 'helm' && b.passT <= 0 ? 1 : .5; } },
  { id: 'trapezio', nome: 'Trapezio e randa insieme', role: 'timoniere', holder: 'helm', kn: 13, txt: ['Chiama «Trapezio!» con T. Il prodiere ci mette un paio di secondi a uscire.', 'Mentre esce cazza la randa con W: più potenza, stessa barca piatta. Tieni lo sbandamento fra −4° e 14° col prodiere fuori.', 'Per rientrare fai il contrario: prima lasca con S, poi chiama «Entra!» con T.'], run(t, s, dt) { const b = s.b, h = b.heelLee / D; if (t.k === 0) return b.trapPhase !== 'in' ? t.next() : 0; if (t.k === 1) { const p = hold(t, 'h', b.trap > .85 && h > -4 && h < 14 && b.sMain > s.good().main - .16, dt, 4); return p >= 1 ? t.next() : .3 + p * .4; } return b.trap < .05 && b.trapPhase === 'in' ? 1 : .7; } },
  { id: 'raffiche', nome: 'Raffiche e buchi', role: 'timoniere', holder: 'helm', kn: 11, wind: { gust: .45, gustFreq: .95, lull: .4, lullFreq: .9, shift: 5 }, txt: ['Le chiazze scure sono raffiche: quando arrivano lasca con S, orza un poco e sporgiti col peso (D). Superane una senza passare i 22°.', 'Le chiazze lisce e chiare sono buchi di vento: rientra in fretta, cazza con W e poggia un poco. Superane uno senza cadere sopravvento.'], run(t, s) { const b = s.b, h = b.heelLee / D, g = b.w.g; if (t.k === 0) { if (g > .12 && !t.in) { t.in = true; t.bad = false; } if (t.in && h > 22) t.bad = true; if (t.in && g < .05) { t.in = false; if (!t.bad) { t.in = false; return t.next(); } } return t.in ? .3 : .1; } if (g < -.12 && !t.in) { t.in = true; t.bad = false; } if (t.in && h < -14) t.bad = true; if (t.in && g > -.05) { t.in = false; if (!t.bad) return 1; } return t.in ? .8 : .55; } },
  { id: 'virata', nome: 'La virata', role: 'timoniere', holder: 'crew', kn: 11, txt: ['Tieni premuta la freccia a destra finché la prua attraversa il vento. Il prodiere passa dall’altra parte da solo.', 'Raddrizza il timone a circa 45° sulle nuove mure, passa anche tu di là e riprendi velocità: più di 4,5 nodi.'], run(t, s, dt) { const b = s.b; if (t.k === 0) return b.TWA < -4 * D ? t.next() : clamp(1 - Math.abs(b.TWA) / (50 * D), 0, 1) * .5; return .5 + .5 * hold(t, 'h', b.TWA < -36 * D && b.TWA > -70 * D && b.speedKn > 4.5, dt, 1.5); } },
  { id: 'gennaker', nome: 'Gennaker e orecchia', role: 'prodiere', holder: 'helm', kn: 10, start: 'lasco', txt: ['Ora sei il prodiere. Premi Spazio: issi il gennaker.', 'Lasca la scotta con S finché l’inferitura, in alto, comincia a piegarsi: è l’orecchia.', 'Ora W a piccoli colpi: recupera quel tanto che basta a farla respirare. Tienila piccola per 10 secondi.'], run(t, s, dt) { const b = s.b; if (t.k === 0) return b.hoist > .97 ? t.next() : b.hoist * .3; s.touch('gen'); if (t.k === 1) return b.ear > .35 && b.hoist > .97 ? t.next() : .35; return .45 + .55 * hold(t, 'h', b.ear > .05 && b.ear < .62 && b.curl[1] < .4, dt, 10); } },
  { id: 'strambata', nome: 'La strambata', role: 'timoniere', holder: 'helm', kn: 9, start: 'lasco', gen: true, txt: ['Tieni la freccia a sinistra e poggia con calma finché la poppa attraversa il vento e il boma passa. Peso al centro.', 'Boma passato: raddrizza, peso dal nuovo lato e risali piano fino a 125–150°.'], run(t, s, dt) { const b = s.b; if (t.k === 0) return b.TWA < 0 && b.boom > .2 ? t.next() : clamp((Math.abs(b.TWA) / D - 125) / 55, 0, 1) * .5; return .5 + .5 * hold(t, 'h', b.TWA < -110 * D && b.TWA > -158 * D && b.mode === 'sail', dt, 3); } },
  { id: 'planata', nome: 'La planata', role: 'timoniere', holder: 'helm', kn: 11, start: 'lasco', gen: true, txt: ['Barca piatta e vento reale fra 120° e 135°. Nel riquadro «Planata» le spie si accendono una alla volta: aspetta velocità, assetto e vele.', 'Premi P: i pesi vanno indietro e parte una sola pompata di scotta. La barca sale sulla sua onda e l’attrito crolla.', 'Resta in planata 12 secondi. Se sbandi troppo o rallenti la barca esce dalla planata: poggia un poco in raffica, orza un poco se perde velocità.'], run(t, s, dt) { const b = s.b, p = b.pl; if (t.k === 0) { const n = (p.vel || b.u > 3.5) + p.piatta + p.vele, q = hold(t, 'h', n === 3, dt, 1.5); return q >= 1 ? t.next() : n * .08 + q * .06; } if (t.k === 1) return b.onPlane ? t.next() : .3 + .1 * b.aft; return .45 + .55 * hold(t, 'h', b.onPlane, dt, 12); } },
];
class Tutorial {
  constructor(s, i) { this.s = s; this.i = i; this.d = STEPS[i]; this.k = 0; this.p = 0; this.done = false; this.d.setup?.(s); const q = this.d.id; if (q === 'trapezio' || q === 'randa' || q === 'raffiche') { s.manual.main = true; s.b.cmd.main = s.b.sMain = .62; } if (this.d.start === 'lasco' && !this.d.gen) s.ai.goal = { mode: 'lasco', side: 1, twa: 128 * D, hold: false }; s.sync(); }
  next() { this.k++; this.h = 0; this.s.ev.push(['mark']); return this.p; }
  step(dt) { if (this.done) return; if (this.s.b.mode !== 'sail') { this.h = 0; return; } const p = this.d.run(this, this.s, dt); this.p = p; if (p >= 1) { this.done = true; this.s.over = { tut: this.i }; this.s.ev.push(['horn']); } }
  get text() { return T(this.d.txt[Math.min(this.k, this.d.txt.length - 1)]); }
}
export function tutorialOptions(i) { const d = STEPS[i]; return { mode: 'tutorial', step: i, role: d.role, holder: d.holder, start: d.start, gen: d.gen, help: 'normale', wind: { ...PRESETS.medio, mean: d.kn, gust: .05, gustFreq: 0, lull: .05, lullFreq: 0, shift: 1.5, waves: .3, ...(d.wind || {}) } }; }
export function exerciseOptions(id) { const d = EXERCISES[id]; return { mode: 'esercizio', ex: id, role: d.role, holder: d.holder, start: d.start, gen: d.gen, tec: d.tec, wind: d.wind }; }
