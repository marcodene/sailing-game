// Una partita: barca, computer, vento, rivale, regole. Nessun codice grafico: si prova anche senza browser.
import { Boat, DT, P, advice, DEG as D } from './physics.js';
import { WindField, Waves, PRESETS, KN, clamp, lerp, smooth, wrap } from './wind.js';
import { Computer, Race, upTWA, dnTWA } from './ai.js';

export const SHORE = { w: -790, e: 900, n: 1180, s: -2600 }; // limiti navigabili, m
export const andatura = t => { t = Math.abs(t) / D; return t < 33 ? 'Prua al vento' : t < 62 ? 'Bolina' : t < 82 ? 'Bolina larga' : t < 105 ? 'Traverso' : t < 158 ? 'Lasco' : 'Poppa'; };

// Promemoria per la randa: una volta per lato, dopo 3 s di rotta stabile, mai in manovra
export class Reminder {
  constructor(on = true) { this.on = on; this.leg = null; this.st = 0; this.cand = null; this.done = false; this.show = 0; this.text = ''; this.count = 0; }
  static text(leg, role) { return leg === 'bolina' ? (role === 'timoniere' ? 'Bolina: passa la randa al prodiere (G)' : 'Bolina: prendi la randa (G)') : (role === 'timoniere' ? 'Prima di issare: riprendi la randa (G)' : 'Prima di issare: ridai la randa al timoniere (G)'); }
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
  principiante: { nome: 'Principiante', auto: true, hold: 'vento', hints: true, gauges: true, remind: true, autoTrap: true },
  normale: { nome: 'Normale', auto: true, hold: 'rotta', hints: true, gauges: true, remind: true, autoTrap: false },
  esperto: { nome: 'Esperto', auto: false, hold: null, hints: false, gauges: false, remind: false, autoTrap: false },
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
    this.ai = new Computer(b, this.field, { skill: o.mate, seed: o.seed * 13 + 3, mate: true }); this.ai.goal = { mode: down ? 'lasco' : 'bolina', side: 1, twa: null, hold: false }; if (o.gen) this.ai.hoistWant = true;
    this.manual = {}; if (!this.help.auto) for (const k of ['main', 'jib', 'gen', 'out', 'vang', 'helmY', 'crewY']) this.manual[k] = true;
    this.rem = new Reminder(o.remind ?? this.help.remind); this.ear30 = 0; this.steerHold = null; this.rk = 0; this.ask = null; this.tactic = 0; this.over = null; this.clock = o.mode === 'regata' ? -(o.count ?? 30) : 0; this.me = this.race.entrant(b); this.noCrash = 0;
    if (o.mode === 'regata' && o.rival) { const [rx, ry] = this.race.pt(-46, -10); const r = this.rb = new Boat({ x: rx, y: ry, psi: (180 - 58) * D, u: .8 }); r.TWA = 58 * D; r.cmd.main = r.sMain = 0; r.cmd.jib = r.sJib = .1; r.holder = 'crew'; r.cmd.out = r.out = a.out; r.cmd.vang = r.vang = a.vang; this.rai = new Computer(r, this.field, { skill: o.rival, seed: o.seed * 29 + 11, solo: true }); this.rai.lateStart = { principiante: -3, buono: -1, esperto: .5 }[o.rival]; this.rv = this.race.entrant(r); }
    if (o.mode === 'esercizio') this.ex = new Exercise(this, o.ex); if (o.mode === 'tutorial') this.tut = new Tutorial(this, o.step || 0); this.sync();
  }
  get human() { return this.role; }
  get gen() { return this.b.hoist > .5; }
  get meHolds() { return (this.b.holder === 'helm') === (this.role === 'timoniere'); }
  say(txt, prio = 2, dur = 2.6, who = null, id = null) { this.msgs.push({ txt, prio, dur, who, id }); }
  // quali comandi spettano al computer in questo istante
  sync() {
    const c = this.ai.ctl, mine = OWN[this.role]; for (const r of ['timoniere', 'prodiere']) for (const k of OWN[r]) c[k] = r !== this.role || !(k === 'rud' || k === 'hoist' || this.manual[k]); c.rud = this.role !== 'timoniere'; c.hoist = this.role !== 'prodiere'; c.aft = this.help.autoTrap; c.main = !this.meHolds || !this.manual.main;
  }
  isAuto(k) { if (k === 'main') return this.meHolds ? !this.manual.main : null; return OWN[this.role].includes(k) ? !this.manual[k] : null; } // null = e' dell'altro
  touch(k) { if (this.manual[k]) return; const c = this.b.cmd, b = this.b; this.manual[k] = true; ({ main: () => c.main = b.sMain, jib: () => c.jib = b.sJib, gen: () => c.gen = b.sGen, out: () => c.out = b.out, vang: () => c.vang = b.vang, helmY: () => c.helmY = b.helmY, crewY: () => { c.crewY = b.crewY; c.trap = b.trapPhase === 'out' || b.trapPhase === 'hook'; } })[k]?.(); this.sync(); }
  allAuto() { this.manual = {}; this.sync(); this.say('Regolazioni in automatico', 1, 1.6); }
  // --- azioni del giocatore ---
  switchRole() { // si continua esattamente dalle posizioni e regolazioni attuali
    this.role = this.role === 'timoniere' ? 'prodiere' : 'timoniere'; const b = this.b, c = b.cmd, ai = this.ai; if (this.help.auto) this.manual = {}; Object.assign(c, { main: b.sMain, jib: b.sJib, gen: b.sGen, out: b.out, vang: b.vang, helmY: b.helmY, crewY: b.crewY, trap: b.trapPhase === 'out' || b.trapPhase === 'hook', trapExt: b.trap || 1 }); this.steerHold = null; this.rk = b.rud;
    if (this.role === 'prodiere') { const t = Math.abs(b.TWA); ai.goal = { mode: 'libero', side: b.windSide, twa: t, hold: false }; this.setAsk(t); ai.I = 0; ai.man = null; ai.hoistReq = undefined; ai.trapCall = null; } else { ai.hoistReq = b.hoist > .3 || c.gen_up; ai.trapCall = c.trap; ai.man = null; }
    this.msgs.length = 0; if (this.msg && this.msg.prio < 4) this.msg = null; this.rem.hide(); this.sync(); this.ev.push(['role', this.role]);
  }
  pass() { const b = this.b, r = b.passMain(); if (r) { this.rem.hide(); this.manual.main = this.help.auto ? false : true; this.say(b.passTo === 'crew' ? 'Randa al prodiere…' : 'Randa al timoniere…', 2, 1.1); } else if (b.mode === 'sail' && b.passT <= 0 && b.hoist > .02) this.say('Il prodiere ha in mano la scotta del gennaker: prima ammaina', 3, 2.6); this.sync(); return r; }
  trapKey() {
    const b = this.b, c = b.cmd; if (b.mode !== 'sail') return;
    if (this.role === 'timoniere') { if (b.holder !== 'helm') { this.say('La randa ce l’ha il prodiere: al trapezio decide lui', 1, 2.2); return; } const on = !(this.ai.trapCall === true); this.ai.trapCall = on; this.say(on ? 'Trapezio!' : 'Entra!', 4, 1.4, 'timoniere'); this.ev.push(['call', on]); return; }
    this.touch('crewY'); if (b.trapPhase === 'out' || b.trapPhase === 'hook' || c.trap) { c.trap = false; } else { if (b.genBusy) { this.say('Prima finisci con la drizza', 2, 1.8); return; } const s = Math.abs(b.crewY) > .45 ? Math.sign(b.crewY) : b.windSide; c.crewY = s * .88; c.trap = true; c.trapExt = 1; }
  }
  hoistKey() {
    const b = this.b, c = b.cmd; if (b.mode !== 'sail') return; const up = c.gen_up || b.hoist > .02;
    if (!up && b.passT > 0) { this.say('Aspetta: la scotta della randa sta passando di mano', 2, 1.6); return; }
    if (!up && b.holder === 'crew') { this.say(Reminder.text('portanti', this.role), 3, 3, null, 'block'); this.ev.push(['blocked']); return; }
    if (!up && Math.abs(b.TWA) < 75 * D) { this.say('Poggia prima di issare: così vicino al vento il gennaker rovescia la barca', 3, 3); this.ev.push(['blocked']); return; }
    if (this.role === 'timoniere' && c.gen_up && b.hoist < .6 && this.ai.hoistReq !== true) { this.ai.hoistReq = true; this.say('Issa!', 4, 1.4, 'timoniere'); return; } // il prodiere aveva gia' cominciato
    if (this.role === 'timoniere') { this.ai.hoistReq = !up; this.say(!up ? 'Issa!' : 'Ammaina!', 4, 1.4, 'timoniere'); return; }
    if (b.trapPhase !== 'in') this.say('Rientra dal trapezio: ti servono le mani per la drizza', 3, 2.4); c.gen_up = !up; if (!up) this.touch('crewY'); if (!up && Math.abs(b.crewY) > .8) c.crewY = Math.sign(b.crewY) * .6; this.manual.crewY = this.manual.crewY && !this.help.auto; this.sync();
  }
  // Planata: la decide il giocatore. Pesi indietro, una pompata, e la barca parte solo se il resto e' a posto
  planeKey() {
    const b = this.b, ai = this.ai; if (b.mode !== 'sail') return;
    if (ai.ctl.aft && (ai.plan || b.onPlane)) { ai.planOff = 25; ai.plan = false; this.planeReq = false; this.say('Pesi avanti', 2, 1.2, this.role); return; } ai.planOff = 0; if (this.planeReq) { this.planeReq = false; this.say('Pesi avanti', 2, 1.2, this.role); return; }
    if (this.ai.man || this.ai.turning || Math.abs(b.TWA) < 33 * D) { this.say('Prima finisci la manovra, poi si plana', 2, 2); return; }
    this.planeReq = true; this.plW = 0; this.plTold = false; this.plPump = false; this.say('Planata!', 4, 1.2, this.role); this.ev.push(['call', true]);
  }
  planeTick(dt) {
    const b = this.b, ai = this.ai, gen = b.hoist > .5; if (ai.ctl.aft && !this.planeReq) return; if (b.mode !== 'sail') { this.planeReq = false; ai.plan = false; return; }
    if (this.planeReq && (ai.turning === 'virata' || (ai.man && ai.man.type === 'virata'))) this.planeReq = false;
    ai.plan = !!this.planeReq; if (!ai.ctl.aft || this.planeReq) b.cmd.aft = this.planeReq ? 1 : gen && b.u > 2.8 ? .25 : 0; if (!this.planeReq) return;
    if (b.onPlane) { this.plW = 0; this.plTold = true; return; } this.plW += dt;
    if (!this.plPump && b.aft > .55 && (b.u > 3.55 || this.plW > 1.3)) this.plPump = b.pump() || this.plW > 1.6;
    if (this.plW > 3.4 && !this.plTold) { this.plTold = true; this.say(this.whyNoPlane(), 3, 3.6); } if (this.plW > 5 && this.help.auto) this.planeReq = false;
  }
  whyNoPlane() {
    const b = this.b, p = b.pl, a = Math.abs(b.TWA) / D, h = Math.round(Math.abs(b.phi) / D), kn = b.w.tws / KN, g = this.good(), off = !b.fill || b.fill.main < .6 || Math.abs(b.sMain - g.main) > .17 || (b.hoist > .5 && b.curl[1] > .4);
    if (!p.piatta) return `Non plana: barca sbandata di ${h}°, prima appiattiscila`; if (off) return b.sMain > g.main + .15 ? 'Non plana: randa troppo cazzata per questo angolo' : 'Non plana: le vele non portano, cazza finché tirano';
    if (a < 66) return kn < 11 ? 'Non plana: di bolina ci vuole più vento' : a < 50 ? 'Non plana: poggia di qualche grado e prendi velocità' : kn < 13.5 ? 'Non plana: manca spinta, aspetta una raffica' : 'Non plana: manca poco, aspetta la raffica e riprova';
    if (a > 95 && b.hoist < .5) return 'Non plana: senza gennaker manca spinta'; if (a > 140) return 'Non plana: sei troppo poggiato, orza un poco'; return kn < 8 ? 'Non plana: serve più vento' : 'Non plana: orza un poco e aspetta la raffica';
  }
  turnKey() { if (this.role !== 'prodiere' || this.ai.man) return; this.ai.request('auto'); this.tactic = 14; this.ask = null; }
  setAsk(t) { const g = this.ai.goal, up = upTWA((this.ai.twsF || this.b.w.tws) / KN); this.ask = t; g.hold = false; if (t <= up + 4 * D) { g.mode = 'bolina'; g.twa = null; } else if (t >= 116 * D && this.b.hoist > .4) { g.mode = 'lasco'; g.twa = t; } else { g.mode = 'libero'; g.twa = t; } }
  righting() { if (this.b.startRighting()) { this.say('Raddrizziamo: si sale sulla deriva…', 3, 3); return true; } return false; }

  // in: { rud:-1..1, sheet:-1..1, body:-1..1, jib, out, vang, course, fine, sheetAbs, bodyAbs, rudAbs }
  controls(dt, i) {
    const b = this.b, c = b.cmd, f = i.fine ? .3 : 1, helm = this.role === 'timoniere'; if (b.mode !== 'sail') { this.steerHold = null; this.rk = 0; return; }
    if (helm) {
      const u = Math.abs(b.u), mx = lerp(.66, .36, smooth(3.2, 8, u));
      if (i.rudAbs != null && Math.abs(i.rudAbs) > .03) { c.rud = i.rudAbs * mx; this.rk = c.rud; this.steerHold = null; }
      else if (i.rud) { const v = Math.sign(this.rk) !== Math.sign(i.rud) ? 3.4 : 1.25; this.rk = clamp(this.rk + i.rud * v * f * dt, -mx, mx); c.rud = this.rk; this.steerHold = null; }
      else { const back = 2.8 * dt; this.rk -= clamp(this.rk, -back, back); const h = this.help.hold;
        if (h && Math.abs(this.rk) < .05) { // un timoniere vero tiene la barca dritta
          const a = Math.abs(b.TWA), ok = a > 36 * D && a < 168 * D; if (!this.steerHold) { if (Math.abs(b.r) < .10) this.steerHold = { psi: b.psi, twa: b.TWA, I: 0 }; c.rud = clamp(-.75 * b.r, -.16, .16) * (b.u < 0 ? -1 : 1); }
          else { const s = this.steerHold; if (h === 'vento' && ok) { const tgt = wrap(b.w.twd - s.twa); s.psi += wrap(tgt - s.psi) * dt * .9; if (a < 62 * D) s.twa = Math.sign(s.twa) * lerp(Math.abs(s.twa), clamp(Math.abs(s.twa), upTWA(b.w.tws / KN), 60 * D), dt * .4); } const e = wrap(s.psi - b.psi); if (Math.abs(e) > .5) this.steerHold = null; else { s.I = clamp(s.I + e * dt * .6, -.25, .25); c.rud = clamp((1.0 * e - .65 * b.r + s.I) * clamp(3.6 / Math.max(1, u), .5, 1.6), -.22, .22) * (b.u < -.1 ? -1 : 1); } } }
        else c.rud = this.rk; }
      if (i.body) { this.touch('helmY'); c.helmY = clamp(b.helmY + i.body * .34, -P.yCinghie, P.yCinghie); if (Math.abs(c.helmY) < 1.0 && f < 1) c.helmY = b.helmY + i.body * .1; } else if (i.bodyAbs != null) { this.touch('helmY'); c.helmY = i.bodyAbs * P.yCinghie; } else if (this.manual.helmY && this._hb) c.helmY = b.helmY; this._hb = !!i.body;
      if (i.out) { this.touch('out'); c.out = clamp(c.out + i.out * .45 * dt, 0, 1); } if (i.vang) { this.touch('vang'); c.vang = clamp(c.vang + i.vang * .45 * dt, 0, 1); }
      c.boomPull = 0; if (b.holder === 'helm' || b.holder === 'crew') { const w = b.windSide, late = Math.abs(b.TWA) > 158 * D && Math.sign(b.boom) === w; if (late && Math.abs(b.r) > .03) c.boomPull = -w; } // strambando si porta il boma di la' a mano
      if (i.sheet && b.holder === 'helm') { this.touch('main'); c.main = clamp(c.main + i.sheet * .50 * f * dt, 0, 1); } if (i.sheetD && b.holder === 'helm') { this.touch('main'); c.main = clamp(c.main + i.sheetD, 0, 1); }
    } else {
      if (i.body || i.bodyAbs != null) { this.touch('crewY'); const out = b.trapPhase !== 'in'; const s = Math.sign(b.crewY) || 1; if (out) { if (i.body) c.trapExt = clamp(b.trap + i.body * s * .30, .12, 1); else c.trapExt = clamp(Math.abs(i.bodyAbs), .12, 1); } else c.crewY = i.body ? clamp(b.crewY + i.body * .34, -.88, .88) : i.bodyAbs * .88; } else if (this.manual.crewY && this._cb) { if (b.trapPhase === 'in') c.crewY = b.crewY; else c.trapExt = Math.max(.12, b.trap); } this._cb = !!i.body;
      if (i.jib) { this.touch('jib'); c.jib = clamp(c.jib + i.jib * .45 * f * dt, 0, 1); }
      const g = b.hoist > .5, k = g ? 'gen' : b.holder === 'crew' ? 'main' : null; if (k && (i.sheet || i.sheetD)) { this.touch(k); c[k] = clamp(c[k] + (i.sheet || 0) * .50 * f * dt + (i.sheetD || 0), 0, 1); }
      if (i.course && !this.ai.man) { const a = this.ask ?? Math.abs(b.TWA), n = clamp(a + i.course * 14 * D * dt, 30 * D, 168 * D); if (!this._ca) this.say(i.course > 0 ? 'Poggia' : 'Orza', 1, 1, 'prodiere'); this._ca = true; this.tactic = 8; this.setAsk(n); } else this._ca = false;
    }
  }

  step(dt, input) {
    const b = this.b, ai = this.ai; this.t += dt; this.sync(); this.controls(dt, input || {}); ai.autoTrapHuman = this.help.autoTrap;
    if (this.help.autoTrap && this.role === 'timoniere' && b.holder === 'helm' && ai.trapCall !== false) ai.trapCall = true;
    const R = this.o.mode === 'regata'; if (R) this.raceTick(dt); else if (this.role === 'prodiere' && this.ask === null && !ai.man && ai.goal.mode === 'bolina' && !this.tut) { /* prosegue di bolina */ }
    if (this.role === 'prodiere' && !R && !ai.man && ai.goal.mode !== 'bolina' && this.ask !== null && this.b.hoist > .4 && ai.goal.mode === 'libero' && this.ask >= 116 * D) this.setAsk(this.ask);
    ai.step(dt); b.step(dt, this.field, this.waves);
    if (this.rb) { this.rai.step(dt); this.rb.step(dt, this.field, this.waves); if (this.rb.mode === 'capsized' && !this.rb.righting && this.rb.capT > 2.5) this.rb.startRighting(); this.rb.ev.length = 0; this.rai.calls.length = 0; this.contact(); }
    for (const e of b.ev) this.onBoat(e); b.ev.length = 0;
    for (const k of ai.calls) { const safety = /Raffica|Buco|Lasca|Cazza|Poggia|Orza|Rientra|Fuori|Ammaina/.test(k.txt); if (!this.help.hints && this.role === k.who) continue; this.say(k.txt, safety ? 4 : 3, 1.7, k.who); if (k.txt === 'Trapezio!') this.ev.push(['aicall', true]); } ai.calls.length = 0;
    this.shore(); this.planeTick(dt); const busy = b.mode !== 'sail' || b.passT > 0 || !!ai.man || (Math.abs(b.r) > .25) || Math.abs(b.TWA) < 33 * D || Math.abs(b.TWA) > 165 * D; if (!this.tut || this.tut.remind) this.rem.update(dt, b, this.role, busy, this.msg);
    this.stats.top = Math.max(this.stats.top, b.speedKn); if (this.ex) this.ex.step(dt); if (this.tut) this.tut.step(dt); this.hint(dt); this.pump(dt);
  }
  // il lago ha delle rive: prima si avvisa, poi si riparte dal largo
  shore() {
    const b = this.b, sp = Math.sin(b.psi), cp = Math.cos(b.psi), d = [[b.x - SHORE.w, -sp], [SHORE.e - b.x, sp], [SHORE.n - b.y, cp], [b.y - SHORE.s, -cp]]; for (const [m, out] of d) {
      if (m < 0) { b.x = clamp(b.x * .2, -150, 150); b.y = clamp(b.y * .2, -150, 150); this.steerHold = null; this.say('A riva non si passa: ripartite dal centro del lago', 4, 3.5); return; }
      if (m < 150 && out > .15) { if (this.role === 'prodiere' && this.o.mode === 'libera' && !this.ai.man && this.msgIdle('rivaAI', 25)) this.ai.request('auto'); if (this.msgIdle('riva', 7)) this.say(Math.abs(b.TWA) < 95 * D ? 'Riva vicina: vira!' : 'Riva vicina: stramba!', 4, 2.2); return; } }
  }
  onBoat(e) { this.ev.push(e); const [k, v] = e, b = this.b; if (k === 'capsize') { this.stats.caps++; this.ai.trapCall = null; this.say(v.txt, 6, 7, null, 'cause'); this.lastCause = v; this.rem.hide(); this.ask = null; } else if (k === 'righted') { if (this.tut) this.restart = true; this.say('Di nuovo in assetto: vele lasche, riparti con calma', 3, 3); if (this.help.auto) this.manual = {}; const c = b.cmd; c.main = b.sMain; c.jib = b.sJib; c.helmY = b.helmY; c.crewY = b.crewY; this.ai.goal = { mode: 'bolina', side: b.windSide, twa: null, hold: false }; this.ai.hoistReq = this.role === 'timoniere' ? false : undefined; this.sync(); } else if (k === 'plane') { this.say('In planata!', 3, 1.6); this.stats.planes = (this.stats.planes || 0) + 1; } else if (k === 'planeoff') { if (!this.ai.man && !this.ai.turning) this.say({ vel: b.w.g < -.12 ? 'Fuori dalla planata: è arrivato un buco' : 'Fuori dalla planata: velocità troppo bassa', piatta: 'Fuori dalla planata: barca troppo sbandata', pesi: 'Fuori dalla planata: pesi troppo avanti' }[v], 2, 2.2); } else if (k === 'passed') this.sync(); else if (k === 'hoisted') this.say('Gennaker a riva', 1, 1.4); else if (k === 'dropped') this.say('Gennaker giù', 1, 1.4); }
  contact() { const a = this.b, r = this.rb, dx = a.x - r.x, dy = a.y - r.y, d = Math.hypot(dx, dy); if (d < 3.1 && d > .01) { const k = (3.1 - d) * .9, nx = dx / d, ny = dy / d; a.x += nx * k * .06; a.y += ny * k * .06; r.x -= nx * k * .06; r.y -= ny * k * .06; if (this.t - this.noCrash > 4) { this.noCrash = this.t; this.say('Contatto!', 4, 1.6); this.ev.push(['hit']); a.u *= .8; r.u *= .8; } } }
  raceTick(dt) {
    const c0 = this.clock; this.clock += dt; const c = this.clock; for (const s of [20, 10, 5, 4, 3, 2, 1]) if (c0 < -s && c >= -s) this.ev.push(['tick', s]); if (c0 < 0 && c >= 0) { this.ev.push(['horn']); this.say('Via!', 4, 1.5); }
    this.rn = (this.rn || 0) + 1; if (this.rn % 12) return; const R = this.race, e = R.update(this.me, c); if (e) this.raceEv(e); const re = R.update(this.rv || this.me, c); if (this.rv && re === 'arrivo' && !this.me.done) this.say('Il rivale è arrivato', 2, 2.5); if (this.rv) R.steer(this.rv, this.rai, c, this.b);
    this.tactic -= dt * 12; if (this.role === 'prodiere' && this.tactic <= 0) { this.ask = null; this.ai.hoistReq = undefined; R.steer(this.me, this.ai, c, this.rb); this.ai.noGen = false; } else if (this.role === 'prodiere') this.ai.goal.hold = false;
    if (this.role === 'timoniere' && this.me.leg === 'poppa') { const [mx, my] = R.leeMark, b = this.b; if (b.cmd.gen_up && Math.hypot(b.x - mx, b.y - my) < 24 + b.u * 3.6) { this.ai.hoistReq = false; this.say('Ammaino!', 3, 1.6, 'prodiere'); } }
    if (this.role === 'timoniere' && e === 'boa' && this.me.leg === 'poppa') this.ai.hoistReq = undefined;
    if (this.role === 'prodiere') { // il timoniere al computer chiama il gennaker e non gira la boa con la vela su
      const b = this.b, a = R.ar(b.x, b.y)[0] + R.low, late = b.cmd.gen_up && (this.me.leg !== 'poppa' || a < 40 + b.u * 6); if (!late) this.dropT = 0; else if (!this.ai.man) { this.dropT = (this.dropT || 0) + .1; this.ai.say('timoniere', 'Ammaina!', 3.5); if (this.help.auto && this.dropT > 9) { b.cmd.gen_up = false; delete this.manual.crewY; this.sync(); } if (this.dropT < 16) { const g = this.ai.goal; g.mode = 'lasco'; g.twa = 142 * D; g.side = b.windSide; } }
      if (this.help.hints && !b.cmd.gen_up && b.hoist < .02 && b.holder === 'helm' && b.passT <= 0 && this.me.leg === 'poppa' && !this.ai.noGen && !this.ai.man && Math.abs(b.TWA) > 112 * D) this.ai.say('timoniere', 'Issa!', 14);
    }
    if (this.me.leg === 'via' && c > 12 && !this.me.ocs && this.msgIdle('via', 20)) this.say('Non sei ancora partito: attraversa la linea fra la boa con la bandierina e la barca comitato', 3, 4);
    if (this.rv && this.rv.done && !this.me.done && c > this.rv.time + 240) { this.ev.push(['horn']); this.over = { late: true, time: null, rival: this.rv.time, caps: this.stats.caps }; }
    if (this.me.ocs && c >= 0 && !this.ocsMsg) { this.ocsMsg = 1; this.say('Partenza anticipata: torna dietro la linea', 4, 4); }
  }
  raceEv(e) { if (e === 'partito') { this.say('Partiti! Boa di bolina, da lasciare a sinistra', 2, 3); this.ev.push(['mark']); } else if (e === 'boa') { this.say(this.me.leg === 'poppa' ? 'Boa di bolina girata: ora si poggia verso la boa di poppa' : this.me.leg === 'arrivo' ? 'Ultima bolina: verso l’arrivo' : 'Boa di poppa girata: di nuovo di bolina', 2, 3); this.ev.push(['mark']); } else if (e === 'ripulita') { this.ocsMsg = 0; this.say('Sei rientrato: ora puoi partire', 3, 2); } else if (e === 'fuori') this.say('Sei passato fuori dalla linea: torna indietro e attraversala fra i due segni', 3, 4); else if (e === 'nongirata') this.say('Boa non girata: va lasciata a sinistra', 3, 4); else if (e === 'mancato') this.say('Traguardo mancato: passa fra la boa con la bandierina e la barca comitato', 3, 4); else if (e === 'arrivo') { this.ev.push(['horn']); this.over = { time: this.me.time, win: !this.rv || !this.rv.done, rival: this.rv && this.rv.done ? this.rv.time : null, caps: this.stats.caps }; } }
  hint(dt) { // suggerimenti contestuali, solo con gli aiuti attivi
    if (!this.help.hints || this.tut) return; this.ht = (this.ht || 0) + dt; if (this.ht < .5) return; this.ht = 0; const b = this.b, w = b.windSide, heel = -b.phi * w / D, t = this.t; if (b.mode === 'capsized') { if (!b.righting && b.capT > 3 && this.msgIdle('right', 6)) this.say('Premi R per raddrizzare', 3, 4, null, 'right'); return; } if (b.mode !== 'sail' || t < 6) return;
    if (this.role === 'timoniere' && b.holder === 'helm' && this.ai.trapCall !== true && this.ai.need > 1.4 && Math.abs(b.TWA) > 36 * D && heel > 7 && this.msgIdle('ct', 14)) this.say('Troppo sbandati: chiama «Trapezio!» (T) e cazza mentre esce', 2, 3.4, null, 'ct');
    if (this.role === 'prodiere' && b.holder === 'crew' && this.manual.crewY && b.trapPhase === 'in' && this.ai.need > 1.5 && heel > 7 && this.msgIdle('ct', 14)) this.say('Esci al trapezio (T) e cazza la randa insieme', 2, 3.4, null, 'ct');
    if (Math.abs(b.u) < .7 && Math.abs(b.TWA) < 30 * D && this.msgIdle('iron', 9)) this.say('Fermi in prua al vento: lasca, timone tutto da un lato e aspetta che la prua cada', 3, 4, null, 'iron');
    const a = Math.abs(b.TWA) / D, rdy = !this.ai.ctl.aft && !this.planeReq && !b.onPlane && b.pl.piatta && b.pl.vele && b.u > 3.5 && !this.ai.man && (a > 70 || (a > 49 && b.w.tws / KN > 13.5 && b.u > P.planeOn)); this.rdy = rdy ? (this.rdy || 0) + .5 : 0;
    if (this.rdy >= 1.5 && this.msgIdle('pl', 45)) this.say('Ora si può planare (P)', 2, 2.2, this.role === 'timoniere' ? 'prodiere' : 'timoniere');
    if (this.gen && this.role === 'prodiere' && this.manual.gen && b.ear < .03 && b.al.genTop > 20 && this.msgIdle('ged', 10)) this.say('Gennaker troppo cazzato: lasca (S) finché fa l’orecchia', 2, 3, null, 'ged'); if (this.gen && this.role === 'prodiere' && this.manual.gen && b.curl[1] > .6 && this.msgIdle('ged2', 7)) this.say('Il gennaker si chiude: cazza (W)', 3, 2.2, null, 'ged2');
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
  virate: { nome: 'Virate pulite', txt: 'Quattro virate senza scendere sotto 1,5 nodi e senza scuffiare.', wind: { ...PRESETS.medio, mean: 12, gustFreq: .2, lullFreq: .1 }, role: 'timoniere', holder: 'crew', goal: 4, unit: 'virate' },
  potenza: { nome: 'Trapezio e randa', txt: 'Prodiere fuori, randa cazzata, barca fra −3° e 13°: tieni la potenza per 20 secondi.', wind: { ...PRESETS.medio, mean: 13, lull: .2, gust: .2 }, role: 'timoniere', holder: 'helm', goal: 20, unit: 's' },
  planata: { nome: 'Planata di bolina', txt: 'Tanto vento: poggia di qualche grado, tieni la barca piatta e premi P. Resta in planata 25 secondi in tutto.', wind: { ...PRESETS.fresco, mean: 17, gust: .2, gustFreq: .5, lull: .15, lullFreq: .25 }, role: 'timoniere', holder: 'crew', goal: 25, unit: 's' },
};
class Exercise {
  constructor(s, id) { this.s = s; this.id = id; this.d = EXERCISES[id]; this.n = 0; this.in = false; this.bad = false; this.lastSide = s.b.windSide; this.ok = false; this.minV = 9; if (id === 'piatta' || id === 'potenza') { s.manual.main = true; s.b.cmd.main = s.b.sMain; } if (id === 'orecchia') { s.manual.gen = true; } }
  step(dt) {
    const { s } = this, b = s.b, h = b.heelLee / D; if (s.over) return; const cap = b.mode !== 'sail';
    if (this.id === 'piatta') { const g = b.w.g; if (g > .10 && !this.in && Math.abs(b.TWA) < 1.3) { this.in = true; this.bad = false; } if (this.in && (h > 20 || h < -15 || cap)) { if (!this.bad) { this.bad = true; this.n = 0; s.say('Oltre il limite: si ricomincia da zero', 3, 2.4); } } if (this.in && g < .05) { this.in = false; if (!this.bad) { this.n++; s.say(`Raffica superata: ${this.n} su 5`, 3, 1.8); s.ev.push(['mark']); } } }
    if (this.id === 'orecchia') { this.on = !cap && b.hoist > .95 && b.ear > .06 && b.ear < .62 && b.curl[1] < .4; if (this.on) this.n += dt; }
    if (this.id === 'virate') { if (cap) this.n = 0; if (b.windSide !== this.lastSide && Math.abs(b.TWA) < 1.2) { this.lastSide = b.windSide; this.t = 7; this.minV = b.speedKn; } if (this.t > 0) { this.t -= dt; this.minV = Math.min(this.minV, b.speedKn); if (this.t <= 0) { if (this.minV > 1.5 && !cap) { this.n++; s.say(`Virata pulita: ${this.n} su 4 (minimo ${this.minV.toFixed(1).replace('.', ',')} nodi)`, 3, 2.2); s.ev.push(['mark']); } else s.say(`Troppo lenta: scesi a ${this.minV.toFixed(1).replace('.', ',')} nodi`, 3, 2.4); } } }
    if (this.id === 'potenza') { this.on = !cap && b.trap > .85 && h > -3 && h < 13 && Math.abs(b.TWA) < 1.05 && b.speedKn > 5.2; if (this.on) this.n += dt; else this.n = Math.max(0, this.n - dt * .3); }
    if (this.id === 'planata') { this.on = !cap && b.onPlane && Math.abs(b.TWA) < 70 * D; if (this.on) this.n += dt; }
    if (this.n >= this.d.goal) { s.over = { ex: this.id, time: s.t, caps: s.stats.caps }; s.ev.push(['horn']); }
  }
}

// --- tutorial: una cosa alla volta ----------------------------------------------
const hold = (t, k, ok, dt, T) => { t[k] = ok ? (t[k] || 0) + dt : Math.max(0, (t[k] || 0) - dt * .5); return clamp(t[k] / T, 0, 1); };
export const STEPS = [
  { nome: 'Il timone', role: 'timoniere', holder: 'crew', kn: 9, txt: ['Freccia a destra: orza, la prua va verso il vento. Porta il vento a meno di 48°.', 'Ora freccia a sinistra: poggia, fino a 75°.', 'Torna di bolina: vento fra 40° e 52°. Quando lasci i tasti la barca va dritta.'], run(t, s, dt) { const a = Math.abs(s.b.TWA) / D; if (t.k === 0) return a < 48 ? t.next() : clamp((62 - a) / 14, 0, 1) / 3; if (t.k === 1) return a > 75 ? t.next() : 1 / 3 + clamp((a - 45) / 30, 0, 1) / 3; return 2 / 3 + hold(t, 'h', a > 38 && a < 53, dt, 3) / 3; }, setup(s) { s.b.psi = 120 * D; s.b.TWA = 60 * D; } },
  { nome: 'Il peso', role: 'timoniere', holder: 'crew', kn: 11, txt: ['A e D spostano il corpo a sinistra e a destra. Il vento viene da destra: vai fuori con D fino alle cinghie.', 'Tieni la barca quasi piatta, fra −4° e 10°, usando solo il peso.'], run(t, s, dt) { const b = s.b, h = b.heelLee / D; if (t.k === 0) return b.helmY * b.windSide > .95 && s.manual.helmY ? t.next() : clamp(b.helmY * b.windSide, 0, 1) * .4; return .4 + .6 * hold(t, 'h', h > -4 && h < 10, dt, 6); } },
  { nome: 'La randa', role: 'timoniere', holder: 'helm', kn: 9, txt: ['S lasca la randa. Lascala finché sbatte: ballano i filetti sopravvento, la barca si raddrizza e rallenta.', 'W cazza. Guarda i filetti sulla vela: se balla quello sopravvento cazza ancora, se balla quello sottovento lasca un filo. Dritti tutti e due, sei a posto.'], run(t, s, dt) { const b = s.b; if (t.k === 0) return b.fill.main < .35 && s.manual.main ? t.next() : (1 - b.fill.main) * .4; return .4 + .6 * hold(t, 'h', Math.abs(b.sMain - s.good().main) < .09, dt, 4); } },
  { nome: 'Passare la randa', role: 'timoniere', holder: 'helm', kn: 10, txt: ['Di bolina la randa la tiene di solito il prodiere. Passagliela con G o col pulsante grande: per un secondo nessuno può regolarla.', 'Alle portanti serve al timoniere, perché il prodiere ha il gennaker. Riprendila con G.'], run(t, s) { const b = s.b; if (t.k === 0) return b.holder === 'crew' && b.passT <= 0 ? t.next() : b.passT > 0 ? .3 : 0; return b.holder === 'helm' && b.passT <= 0 ? 1 : .5; } },
  { nome: 'Trapezio e randa insieme', role: 'timoniere', holder: 'helm', kn: 13, txt: ['Chiama «Trapezio!» con T. Il prodiere ci mette un paio di secondi a uscire.', 'Mentre esce cazza la randa con W: più potenza, stessa barca piatta. Tieni lo sbandamento fra −4° e 14° col prodiere fuori.', 'Per rientrare fai il contrario: prima lasca con S, poi chiama «Entra!» con T.'], run(t, s, dt) { const b = s.b, h = b.heelLee / D; if (t.k === 0) return b.trapPhase !== 'in' ? t.next() : 0; if (t.k === 1) { const p = hold(t, 'h', b.trap > .85 && h > -4 && h < 14 && b.sMain > s.good().main - .16, dt, 4); return p >= 1 ? t.next() : .3 + p * .4; } return b.trap < .05 && b.trapPhase === 'in' ? 1 : .7; } },
  { nome: 'Raffiche e buchi', role: 'timoniere', holder: 'helm', kn: 11, wind: { gust: .45, gustFreq: .95, lull: .4, lullFreq: .9, shift: 5 }, txt: ['Le chiazze scure sono raffiche: quando arrivano lasca con S, orza un poco e sporgiti col peso (D). Superane una senza passare i 22°.', 'Le chiazze lisce e chiare sono buchi di vento: rientra in fretta, cazza con W e poggia un poco. Superane uno senza cadere sopravvento.'], run(t, s) { const b = s.b, h = b.heelLee / D, g = b.w.g; if (t.k === 0) { if (g > .12 && !t.in) { t.in = true; t.bad = false; } if (t.in && h > 22) t.bad = true; if (t.in && g < .05) { t.in = false; if (!t.bad) { t.in = false; return t.next(); } } return t.in ? .3 : .1; } if (g < -.12 && !t.in) { t.in = true; t.bad = false; } if (t.in && h < -14) t.bad = true; if (t.in && g > -.05) { t.in = false; if (!t.bad) return 1; } return t.in ? .8 : .55; } },
  { nome: 'La virata', role: 'timoniere', holder: 'crew', kn: 11, txt: ['Tieni premuta la freccia a destra finché la prua attraversa il vento. Il prodiere passa dall’altra parte da solo.', 'Raddrizza il timone a circa 45° sulle nuove mure, passa anche tu di là e riprendi velocità: più di 4,5 nodi.'], run(t, s, dt) { const b = s.b; if (t.k === 0) return b.TWA < -4 * D ? t.next() : clamp(1 - Math.abs(b.TWA) / (50 * D), 0, 1) * .5; return .5 + .5 * hold(t, 'h', b.TWA < -36 * D && b.TWA > -70 * D && b.speedKn > 4.5, dt, 1.5); } },
  { nome: 'Gennaker e orecchia', role: 'prodiere', holder: 'helm', kn: 10, start: 'lasco', txt: ['Ora sei il prodiere. Premi Spazio: issi il gennaker.', 'Lasca la scotta con S finché l’inferitura, in alto, comincia a piegarsi: è l’orecchia.', 'Ora W a piccoli colpi: recupera quel tanto che basta a farla respirare. Tienila piccola per 10 secondi.'], run(t, s, dt) { const b = s.b; if (t.k === 0) return b.hoist > .97 ? t.next() : b.hoist * .3; s.touch('gen'); if (t.k === 1) return b.ear > .35 && b.hoist > .97 ? t.next() : .35; return .45 + .55 * hold(t, 'h', b.ear > .05 && b.ear < .62 && b.curl[1] < .4, dt, 10); } },
  { nome: 'La strambata', role: 'timoniere', holder: 'helm', kn: 9, start: 'lasco', gen: true, txt: ['Tieni la freccia a sinistra e poggia con calma finché la poppa attraversa il vento e il boma passa. Peso al centro.', 'Boma passato: raddrizza, peso dal nuovo lato e risali piano fino a 125–150°.'], run(t, s, dt) { const b = s.b; if (t.k === 0) return b.TWA < 0 && b.boom > .2 ? t.next() : clamp((Math.abs(b.TWA) / D - 125) / 55, 0, 1) * .5; return .5 + .5 * hold(t, 'h', b.TWA < -110 * D && b.TWA > -158 * D && b.mode === 'sail', dt, 3); } },
  { nome: 'La planata', role: 'timoniere', holder: 'helm', kn: 11, start: 'lasco', gen: true, txt: ['Barca piatta e vento reale fra 120° e 135°. Nel riquadro «Planata» le spie si accendono una alla volta: aspetta velocità, assetto e vele.', 'Premi P: i pesi vanno indietro e parte una sola pompata di scotta. La barca sale sulla sua onda e l’attrito crolla.', 'Resta in planata 12 secondi. Se sbandi troppo o rallenti la barca esce dalla planata: poggia un poco in raffica, orza un poco se perde velocità.'], run(t, s, dt) { const b = s.b, p = b.pl; if (t.k === 0) { const n = (p.vel || b.u > 3.5) + p.piatta + p.vele, q = hold(t, 'h', n === 3, dt, 1.5); return q >= 1 ? t.next() : n * .08 + q * .06; } if (t.k === 1) return b.onPlane ? t.next() : .3 + .1 * b.aft; return .45 + .55 * hold(t, 'h', b.onPlane, dt, 12); } },
];
class Tutorial {
  constructor(s, i) { this.s = s; this.i = i; this.d = STEPS[i]; this.k = 0; this.p = 0; this.done = false; this.d.setup?.(s); if (i === 1) { s.manual.main = false; } if (i === 4 || i === 2 || i === 5) { s.manual.main = true; s.b.cmd.main = s.b.sMain = .62; } if (this.d.start === 'lasco' && !this.d.gen) s.ai.goal = { mode: 'lasco', side: 1, twa: 128 * D, hold: false }; s.sync(); }
  next() { this.k++; this.h = 0; this.s.ev.push(['mark']); return this.p; }
  step(dt) { if (this.done) return; if (this.s.b.mode !== 'sail') { this.h = 0; return; } const p = this.d.run(this, this.s, dt); this.p = p; if (p >= 1) { this.done = true; this.s.over = { tut: this.i }; this.s.ev.push(['horn']); } }
  get text() { return this.d.txt[Math.min(this.k, this.d.txt.length - 1)]; }
}
export function tutorialOptions(i) { const d = STEPS[i]; return { mode: 'tutorial', step: i, role: d.role, holder: d.holder, start: d.start, gen: d.gen, help: 'normale', wind: { ...PRESETS.medio, mean: d.kn, gust: .05, gustFreq: 0, lull: .05, lullFreq: 0, shift: 1.5, waves: .3, ...(d.wind || {}) } }; }
export function exerciseOptions(id) { const d = EXERCISES[id]; return { mode: 'esercizio', ex: id, role: d.role, holder: d.holder, start: d.start, gen: d.gen, wind: d.wind }; }
