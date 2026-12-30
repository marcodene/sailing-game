// Una partita: barca, computer, vento, altre barche, regole. Nessun codice grafico: si prova anche senza browser.
import { Boat, DT, advice, DEG as D, versoPrua, lasciato } from './physics.js';
import { WindField, Waves, PRESETS, KN, clamp, lerp, smooth, wrap } from './wind.js';
import { Computer, upTWA, dnTWA, tecnicaMigliore, costoGiro, mezza } from './ai.js';
import { tracciato, ventoDi, percorsoBuono } from './percorsi.js';
import { Squadre, SQUADRE, aspetta } from './staffetta.js';
import { Meglio } from './regola.js';
import { Automatici } from './automatici.js';
import { Aiuto } from './aiuto.js';
import { scelte } from './aria.js';
import { T, num } from './lingua.js';
import { Flotta } from './flotta.js';
import { Duo } from './duo.js';
import { Sfida, sfida, trasloco } from './sfide.js';
import { scheda } from './barche/tutte.js';
import { luogo, marea, colPosto, bordo } from './luoghi.js';
import { aMonte } from './stratega.js';

export const SHORE = luogo('garda').limiti; // limiti navigabili del Garda, m; gli altri posti hanno anche una riva (js/luoghi.js)
export const andatura = t => { t = Math.abs(t) / D; return t < 33 ? 'Prua al vento' : t < 62 ? 'Bolina' : t < 82 ? 'Bolina larga' : t < 105 ? 'Traverso' : t < 158 ? 'Lasco' : 'Poppa'; };

// Promemoria per la randa: una volta per lato, dopo 3 s di rotta stabile, mai in manovra
export class Reminder {
  constructor(on = true) { this.on = on; this.leg = null; this.st = 0; this.cand = null; this.done = false; this.show = 0; this.text = ''; this.count = 0; }
  static text(leg, role) { return T(leg === 'bolina' ? (role === 'timoniere' ? 'Passa la randa (G)' : 'Prendi la randa (G)') : (role === 'timoniere' ? 'Prima di issare riprendi la randa (G)' : 'Prima di issare ridai la randa (G)')); }
  hide() { this.show = 0; }
  // passa: qui la barra spazio passa gia' la randa da sola prima di issare, quindi alle portanti non c'e' niente da ricordare
  update(dt, b, role, busy, msg, passa) { // busy: virata, strambata, scuffia, passaggio
    const a = Math.abs(b.TWA) / D, kind = a > 33 && a < 62 ? 'bolina' : a > 86 ? 'portanti' : null; if (this.show > 0) { this.show -= dt; if (busy || (msg && this.show < 4.2)) this.show = 0; }
    if (busy || !kind || Math.abs(b.r) > .16) { this.st = 0; this.cand = kind; return; }
    if (kind !== this.cand) { this.cand = kind; this.st = 0; } this.st += dt; if (this.st < 3) return;
    if (this.leg !== kind) { this.leg = kind; this.done = false; }
    const wrong = kind === 'bolina' ? b.holder === 'helm' && b.w.tws / KN > 6.5 && b.hoist < .02 : b.holder === 'crew'; // con pochissimo vento in bolina la tiene il timoniere
    if (this.on && !this.done && !msg && wrong && b.passT <= 0 && !(passa && kind === 'portanti')) { this.done = true; this.show = 6; this.count++; this.text = Reminder.text(kind, role); }
  }
}

export const HELP = {
  principiante: { nome: 'Principiante', rete: null, pazienza: .5, auto: true, hold: 'vento', hints: true, gauges: true, remind: true, autoTrap: true },
  normale: { nome: 'Normale', rete: 31, pazienza: 2.0, auto: true, hold: 'rotta', hints: true, gauges: true, remind: true, autoTrap: false },
  esperto: { nome: 'Esperto', rete: null, pazienza: 2.0, auto: false, hold: null, hints: false, gauges: false, remind: false, autoTrap: false },
};
const OWN = { timoniere: ['rud', 'helmY', 'out', 'vang'], prodiere: ['crewY', 'jib', 'gen', 'hoist'] }, COMUNI = ['cun', 'der']; // cunningham e deriva li muove il prodiere, ma li chiede chi gioca, in tutti e due i ruoli

export class Session {
  static tocco = false; // si gioca col dito: niente frecce
  constructor(o) {
    this.o = o = { mode: 'libera', role: 'timoniere', holder: 'crew', wind: PRESETS.medio, seed: 1, help: 'normale', mate: 'buono', rival: 'buono', laps: 1, len: 260, remind: null, barca: '29er', ...o }; o.barca = o.sfida ? '29er' : scheda(o.barca).id; o.percorso = o.mode === 'regata' && !o.sfida ? percorsoBuono(o.percorso, o.luogo) : 'bastone'; // di che classe sono tutte le barche di questa partita (js/barche/tutte.js). Le sfide sono tarate sul 29er
    const L = this.luogo = luogo(o.sfida ? sfida(o.sfida)?.o.luogo : o.luogo); o.luogo = L.id; o.marea = marea(o.marea); if (!o.sfida) o.wind = colPosto(o.wind, L.id, o.marea); // dove si naviga, e con che marea dove c'e'. Le sfide hanno il mare loro, dovunque si facciano
    this.help = HELP[o.help]; this.det = !!o.det; this.consigli = !!o.consigli; this.aiuti = []; this.lez = null; this.field = o.field || ventoDi(o.percorso, o.wind, o.seed, o.da); this.waves = new Waves(o.wind, o.seed, o.da); if (o.nata) { const [dx, dy] = trasloco(sfida(o.sfida)); this.waves.sposta(dx, dy); if (!o.field) { this.field.dx = dx; this.field.dy = dy; } } this.role = o.role; this.t = 0; this.msgs = []; this.ev = []; this.msg = null; this.stats = { caps: 0, top: 0 };
    const squadre = o.percorso === 'staffetta' && o.rival && !o.flotta, quanti = squadre ? SQUADRE : o.mode === 'regata' && o.rival && !o.flotta ? 1 + (o.avversari?.length ?? o.rivali ?? 1) : 1; // barche in regata: la linea e i posti dipendono da quante sono
    const C = this.corrente = this.field.corrente || null; this.ventoVia = o.wind?.mean ?? 12; if (C) { const q = C.in(...L.campo, 0, {}); const W = this.ventoVia * KN - q.cy; this.ventoVia = Math.hypot(q.cx, W) / KN; this.giraVia = -Math.atan2(q.cx, W); } // ventoVia: nodi sull'acqua, per sapere quanta strada si fa in mezzo minuto; giraVia: di quanto quel vento e' girato rispetto al campo
    this.race = tracciato({ percorso: o.percorso, len: o.len, laps: o.laps, halfWidth: mezza(quanti, scheda(o.barca)), scheda: scheda(o.barca), cx: L.campo[0], cy: L.campo[1], corrente: C, luogo: L.riva ? L : null }); if (C) this.race.storto = this.giraVia; const qui = o.mode === 'regata' ? (o.attende === undefined ? this.race.posto(o.posto || 0, this.ventoVia, quanti, scheda(o.barca)) : aspetta(this.race, o.attende, this.ventoVia, scheda(o.barca))) : null, suo = !!qui && !o.griglia, da = suo ? qui.p : this.race.pt(...(o.griglia || [60, -20])), [x, y] = o.dove || (C && suo ? aMonte(this.race, qui, o.count ?? 30) : da); // il posto sotto la linea; dove l'acqua corre si comincia piu' a monte
    if (this.waves.lungo > .3) this.waves.parti(...this.race.pt(60, -20), -.7); // onde giganti: si comincia con una cresta appena passata, cosi' c'e' il tempo di sistemarsi prima della prossima. Il punto e' lo stesso per tutti, anche in rete
    const down = o.start === 'lasco', donde = o.da ?? 180, b = this.b = new Boat({ scheda: scheda(o.barca), x, y, psi: (donde - (down ? 128 : qui ? qui.gradi : 50)) * D, u: o.mode === 'regata' ? .8 : down ? 4.5 : 2.6 }); b.TWA = (donde - b.psi / D) * D; b.holder = o.holder;
    const a = advice(b); this.field.sample(x, y, 0, b.w); advice(b, a); this.meglio = new Meglio(b.scheda); { const m = this.meglio.subito(b); a.out = m.out; a.vang = m.vang; a.cun = m.cun; } b.cmd.out = b.out = a.out; b.cmd.vang = b.vang = a.vang; b.cmd.cun = b.cun = a.cun; if (o.mode === 'regata') { b.cmd.main = b.sMain = 0; b.cmd.jib = b.sJib = .1; } else { b.cmd.main = b.sMain = .45; } b.helmY = b.cmd.helmY = .55; b.crewY = b.cmd.crewY = .3; if (o.mode === 'regata') b.inAttesa(b.w.tws); else b.boom = -b.windSide * (down ? 50 : 14) * D;
    if (o.gen) { b.hoist = 1; b.cmd.gen_up = true; b.holder = 'helm'; b.curl = [0, 0, 0]; b.sGen = b.cmd.gen = .45; }
    this.ai = new Computer(b, this.field, { skill: o.mate, seed: o.seed * 13 + 3, mate: true, meglio: this.meglio }); this.ai.goal = { mode: down ? 'lasco' : 'bolina', side: 1, twa: null, hold: false }; if (o.gen) this.ai.hoistWant = true; this.ai.pazienza = this.help.pazienza; this.ai.consigli = this.consigli; this.ai.tec = o.tec || 'auto';
    this.manual = {}; if (!this.help.auto) for (const k of ['main', 'jib', 'gen', 'out', 'vang', 'cun', 'der', 'helmY', 'crewY']) this.manual[k] = true; if (o.help !== 'principiante' && !Session.tocco) this.manual.aft = true; // avanti e indietro i pesi sono di chi gioca, da subito. Al livello principiante, e dove non ci sono tasti, li muove il computer finche' non li tocca
    this.dati = new Automatici(this, o.auto); this.rem = new Reminder(o.remind ?? this.help.remind); this.ear30 = 0; this.steerHold = null; this.rk = 0; this.ask = null; this.tactic = 0; this.over = null; this.clock = o.mode === 'regata' ? -(o.count ?? 30) : 0; this.me = this.race.entrant(b); this.noCrash = -9; this.io = { id: 0, nome: '', b, e: this.me }; b.dn.on = o.danni !== false; b.dn.forza = .94 + .12 * ((o.seed * 7919 % 97) / 97);
    this.flotta = o.flotta ? o.flotta(this, a) : squadre ? new Squadre(this) : new Flotta(this); if (quanti > 1) this.flotta.schiera(quanti - 1, a);
    if (o.mode !== 'regata') this.assesta(down && !o.gen); for (const q of this.flotta.tutti) q.b.posa(this.waves);
    this.sync();
    this.umani = o.umani || { [o.role]: true }; this.aiuti = (this.due ? ['timoniere', 'prodiere'] : [o.role]).map(r => new Aiuto(r)); if (this.due) { this.duo = new Duo(this, o.duo); this.sync(); }
    if (o.sfida) this.sfida = new Sfida(this, o.sfida); // js/sfide.js: boe, cronometro e punteggio accanto alla partita
  }
  // si comincia con la barca gia' in assetto: pesi, vele e velocita' giusti per il vento che c'e'
  assesta(senzaGen) {
    const b = this.b, ai = this.ai, x = b.x, y = b.y, w = { ...b.w }, v = b.hoist, holder = b.holder, fermo = { sample: (X, Y, t, o) => Object.assign(o, w) }; ai.ctl.aft = !this.manual.aft && !this.o.sfida; ai.noGen = senzaGen; ai.noTrap = holder === 'helm'; if (b.K.dueFili) { const q = smooth(5, 9, b.w.tws / KN); b.sporgono(q, q > .9 && !senzaGen); ai.trapWant = b.trap > 0; if (ai.trapWant) { ai.seat = 3; ai.pot = ai.cwF = b.scheda.yTrap; ai.pot *= 2; } } const sv = ai.autoHoist; ai.autoHoist = false; ai.hoistReq = v > .5;
    for (let i = 0; i < 14 / DT; i++) { ai.step(DT); b.step(DT, fermo); if (b.mode !== 'sail') break; }
    if (b.mode !== 'sail') { b.mode = 'sail'; b.phi = b.p = 0; b.capsizes = 0; b.cause = null; } Object.assign(b, { x, y, t: 0, dist: 0, holder, passT: 0 }); b.hist.length = b.ev.length = 0; ai.calls.length = 0; ai.callT = {}; ai.noGen = false; ai.noTrap = false; ai.autoHoist = sv; ai.hoistReq = undefined; ai.man = null; ai.upT = 2; ai.manT = 9;
  }
  get human() { return this.role; }
  // la finestra delle regolazioni resta aperta cinque secondi dall'ultimo tocco
  get regolando() { return !!this.regola && this.t - this.regola.t < 5 && this.regola.k !== 'der' && this.b.mode === 'sail' && !this.b.dn.albero; }
  // in rete, in due su una barca: comp e' il compagno sull'altro computer (js/rete/insieme.js); insieme: c'e' davvero, non il computer al suo posto; specchio: la barca la porta la sua pagina, qui si vede e si comanda solo la propria parte
  get insieme() { return !!this.comp?.due; }
  get specchio() { return this.io.fantasma || null; }
  get due() { const u = this.umani; return !!u && !!u.timoniere && !!u.prodiere; } // due persone vere sulla stessa barca: al computer resta solo cio' che nessuno comanda (js/duo.js)
  // in rete la barca non si ferma se chi la porta apre il menu o cambia pagina: la prende un computer, come quelli dei rivali, e la ridona dov'e'
  pilota(on) {
    if (!!this.auto === !!on) return; const b = this.b, c = b.cmd, ai = this.ai;
    if (on) { const a = this.auto = new Computer(b, this.field, { skill: 'buono', seed: this.o.seed * 31 + 5, solo: true, meglio: this.meglio }); a.goal = { ...ai.goal, side: b.windSide, hold: false }; a.hoistWant = b.hoist > .3 || c.gen_up; a.trapWant = b.trapPhase === 'out' || b.trapPhase === 'hook'; a.manT = 2; a.upT = 2; a.lateStart = 0; this.me.fase = 0; return; }
    this.auto = null; this.riparti();
  }
  // chi gioca riprende i comandi dalle posizioni di adesso
  riparti() {
    const b = this.b, c = b.cmd, ai = this.ai; Object.assign(c, { main: b.sMain, jib: b.sJib, gen: b.sGen, out: b.out, vang: b.vang, cun: b.cun, der: b.der, helmY: b.helmY, crewY: b.crewY, trap: b.trapPhase === 'out' || b.trapPhase === 'hook', trapExt: b.trap || 1, trapH: this.fuoriH, trapExtH: b.trapH || 1, aftH: b.aftH, aftC: b.aftC, boomPull: 0, vH: 9 }); this.steerHold = null; this.rk = b.rud; this.ask = null; this.tactic = 0;
    ai.man = null; ai.I = 0; ai.goal = { mode: this.role === 'prodiere' ? 'libero' : 'bolina', side: b.windSide, twa: Math.abs(b.TWA), hold: false }; ai.hoistReq = this.role === 'timoniere' ? b.hoist > .3 || c.gen_up : undefined; ai.trapCall = this.role === 'timoniere' ? c.trap : null; this.duo?.siedi(); this.sync();
  }
  get altri() { return this.flotta.altri; }
  // il primo degli altri, per le prove e le scene
  get rb() { return this.altri[0]?.b; } get rai() { return this.altri[0]?.ai; } get rv() { return this.altri[0]?.e; }
  get gen() { return this.b.hoist > .5; }
  get meHolds() { return (this.b.holder === 'helm') === (this.role === 'timoniere'); }
  say(txt, prio = 2, dur = 2.6, who = null, id = null) { if (this.lez && prio < 6) return; this.msgs.push({ txt, prio, dur: Math.max(dur, prio >= 7 ? 1.3 : 1.7), who, id }); }
  // l'assistente (js/aiuto.js) si accende e si spegne quando si vuole
  // partenza, boe e penalita': la frase nuova prende il posto di quella di prima anche se era piu' importante, perche' quello che diceva non e' piu' vero
  dice(txt, prio, dur) { const m = this.msg; if (m?.id === 'gara') { if (m.txt === txt) { m.dur = Math.max(m.dur, dur); return; } this.msg = null; this.zitto = 0; } this.msgs = this.msgs.filter(x => x.id !== 'gara'); this.say(txt, prio, dur, null, 'gara'); }
  consigliKey(on = !this.consigli) { this.consigli = this.ai.consigli = on; for (const a of this.aiuti) a.reset(); if (this.msg?.id === 'cons') this.msg = null; this.zitto = 0; this.say(T(on ? 'Consigli accesi' : 'Consigli spenti'), 5, 1.8, null, 'cons'); return on; }
  aiuto(r = this.role) { return this.consigli ? this.aiuti.find(a => a.ruolo === r) || null : null; }
  // quali comandi spettano al computer in questo istante
  sync() {
    this.dati.togli(); if (this.duo) { this.duo.sync(); return; } if (this.comp?.sync()) return;
    const c = this.ai.ctl, mine = OWN[this.role]; for (const r of ['timoniere', 'prodiere']) for (const k of OWN[r]) c[k] = r !== this.role || !(k === 'rud' || k === 'hoist' || this.manual[k]); for (const k of COMUNI) c[k] = !this.manual[k]; if (this.b.noRud) { c.rud = c.main = c.jib = c.hoist = false; c.out = c.vang = c.helmY = c.crewY = c.aft = true; this.ai.noTrap = true; this.ai.rete = null; this.ai.umanoPro = false; return; } c.rud = this.role !== 'timoniere'; this.ai.umanoPro = this.role === 'prodiere'; c.hoist = this.role !== 'prodiere'; c.aft = !this.manual.aft; c.main = !this.meHolds || !this.manual.main; this.ai.rete = this.meHolds && c.main ? this.help.rete : null; if (this.b.manca) this.daSolo(c);
  }
  // Uno e' in acqua: chi e' rimasto a bordo fa tutto. Se a nuotare e' chi gioca, la barca la porta il computer; se a bordo e' rimasto lui, la barra la prende lui anche da prodiere
  daSolo(c) { const b = this.b; this.ai.umanoPro = false; this.ai.rete = null; if (b.uomo[this.role === 'timoniere' ? 'helm' : 'crew']) for (const k in c) c[k] = true; else c.rud = false; }
  get pesoLato() { return (this.b.noRud && !this.insieme) || !!this.manual[this.role === 'timoniere' ? 'helmY' : 'crewY']; }
  get pesoTu() { return this.pesoLato || !!this.manual.aft; } // di lato (A D) e avanti o indietro (frecce su e giu') sono due cose separate: e' tuo quello che tocchi, B ridona tutto
  pesoKey() { if (this.b.noRud && !this.insieme) return; if (this.dati.fisso('peso')) return this.dati.avvisa('peso'); // B: il peso passa da me al computer e viceversa. Non cambia mai da solo
    const k = this.role === 'timoniere' ? 'helmY' : 'crewY'; if (this.pesoTu) { delete this.manual.helmY; delete this.manual.crewY; delete this.manual.aft; this.sync(); this.say(T('Peso automatico'), 3, 2.4); } else { this.touch(k); this.manual.aft = true; this.b.cmd.aftH = this.b.aftH; this.b.cmd.aftC = this.b.aftC; this.sync(); }
  }
  isAuto(k) { if (this.b.noRud && !this.insieme) return k === 'main' || k === 'jib' ? false : k === 'gen' ? null : true; if (k === 'main') return this.meHolds ? !this.manual.main : null; return OWN[this.role].includes(k) || COMUNI.includes(k) ? !this.manual[k] : null; } // null = e' dell'altro
  touch(k, zitto) { if (this.manual[k]) return; const c = this.b.cmd, b = this.b; this.manual[k] = true; ({ main: () => c.main = b.sMain, jib: () => c.jib = b.sJib, gen: () => c.gen = b.sGen, out: () => c.out = b.out, vang: () => c.vang = b.vang, cun: () => c.cun = b.cun, der: () => c.der = b.der, helmY: () => { c.helmY = b.helmY; c.trapH = this.fuoriH; }, crewY: () => { c.crewY = b.crewY; c.trap = b.trapPhase === 'out' || b.trapPhase === 'hook'; }, aft: () => { c.aftH = b.aftH; c.aftC = b.aftC; } })[k]?.(); if (k === 'aft' && !this.pesoLato && this.t > .5 && !zitto) this.say(T('Peso a te (B: automatico)'), 3, 3); if (k === 'helmY' || k === 'crewY') { this.manual.helmY = this.manual.crewY = true; if (this.t > .5 && !zitto) this.say(T('Peso a te (B: automatico)'), 3, 3); } this.sync(); }
  // un tasto di chi gioca: se quel gesto l'ha dato al computer si dice, e basta
  tasto(k, f) { return this.dati.fisso(k) ? this.dati.avvisa(k) : f(); }
  allAuto() { if (this.b.noRud && !this.insieme) return; this.manual = {}; this.sync(); this.say(T('Tutto in automatico'), 3, 2); }
  // le regolazioni tornano automatiche, il peso resta a chi ce l'aveva
  soloPeso() { if (!this.help.auto) return; const lato = this.pesoLato, lungo = this.manual.aft; this.manual = {}; if (lato) this.manual.helmY = this.manual.crewY = true; if (lungo) this.manual.aft = true; }
  // --- azioni del giocatore ---
  switchRole() { // si continua esattamente dalle posizioni e regolazioni attuali
    if (this.comp || this.sfida) return; // in due ognuno ha il suo posto, deciso nella stanza; in una sfida si tiene quello con cui si e' partiti
    this.role = this.role === 'timoniere' ? 'prodiere' : 'timoniere'; const b = this.b, c = b.cmd, ai = this.ai; this.soloPeso(); Object.assign(c, { main: b.sMain, jib: b.sJib, gen: b.sGen, out: b.out, vang: b.vang, cun: b.cun, der: b.der, helmY: b.helmY, crewY: b.crewY, trap: b.trapPhase === 'out' || b.trapPhase === 'hook', trapExt: b.trap || 1, trapH: this.fuoriH, trapExtH: b.trapH || 1 }); this.steerHold = null; this.rk = b.rud;
    if (this.role === 'prodiere') { const t = Math.abs(b.TWA); ai.goal = { mode: 'libero', side: b.windSide, twa: t, hold: false }; this.setAsk(t); ai.I = 0; ai.man = null; ai.hoistReq = undefined; ai.trapCall = null; } else { ai.hoistReq = b.hoist > .3 || c.gen_up; ai.trapCall = c.trap; ai.man = null; }
    this.msgs.length = 0; if (this.msg && this.msg.prio < 4) this.msg = null; this.rem.hide(); this.sync(); this.ev.push(['role', this.role]);
  }
  pass() { const b = this.b; if (this.insieme && b.mode === 'sail' && b.passT <= 0 && !this.meHolds && !(b.hoist > .02 && b.holder === 'helm')) { this.comp.voce('chiede'); this.say(T('Randa a me!'), 4, 1.6, this.role); return false; } // la scotta la passa chi ce l'ha, subito; chi non ce l'ha la chiede
    if (b.holder === 'helm' && b.aftC < -1.05) { if (this.insieme) { this.say(T('Il prodiere è a prua'), 3, 1.8); return false; } b.cmd.aftC = -1; this.poi = true; return true; } // il prodiere e' a prua: prima torna indietro, poi la prende
    const r = b.passMain(); if (r) this.comp?.azione('dai'); if (r) { this.rem.hide(); this.manual.main = this.help.auto ? false : true; this.say(T(b.passTo === 'crew' ? 'Randa al prodiere' : 'Randa al timoniere'), 2, 1.1); } else if (b.mode === 'sail' && b.passT <= 0 && b.hoist > .02) this.say(T('Prima ammaina: il prodiere ha il gennaker in mano'), 3, 2.6); this.sync(); return r; }
  // il prodiere al computer e' fuori, o ci va appena serve? Di bolina lo decide chi timona, chiamandolo; col gennaker in mano decide lui, finche' non gli si dice «Entra!»
  get fuori() { const a = this.ai.trapCall; return a === true || a !== false && this.b.hoist > .5 && this.b.trapPhase !== 'in'; }
  // il timoniere e' al suo trapezio, o ci sta andando (solo sulle barche che ne hanno due)
  get fuoriH() { const f = this.b.trapPhaseH; return f === 'out' || f === 'hook'; }
  trapKey() {
    const b = this.b, c = b.cmd, P = b.scheda; if (b.mode !== 'sail' || b.manca) return;
    if (this.role === 'timoniere' && this.insieme) { const fuori = b.trapPhase !== 'in'; this.comp.voce(fuori ? 'entra' : 'trapezio'); this.say(T(fuori ? 'Entra!' : 'Trapezio!'), 4, 1.4, 'timoniere'); this.ev.push(['call', !fuori]); return; }
    if (this.role === 'timoniere') { if (b.holder !== 'helm') { this.say(T('Ha lui la randa: al trapezio decide lui'), 1, 2.2); return; } const on = !this.fuori; this.ai.trapCall = on; this.say(T(on ? 'Trapezio!' : 'Entra!'), 4, 1.4, 'timoniere'); this.ev.push(['call', on]); return; }
    this.touch('crewY'); if (b.trapPhase === 'out' || b.trapPhase === 'hook' || c.trap) { c.trap = false; } else { if (b.genBusy) { this.say(T('Prima la drizza'), 2, 1.8); return; } const s = b.windSide; c.crewY = s * P.dentro; if (b.crewY * s > .2) c.trap = true; else this.poiT = 1; c.trapExt = 1; if (c.aftC < -1) c.aftC = -1; } // al trapezio si va sempre sopravvento: chi e' dall'altra parte prima attraversa
  }
  hoistKey(role = this.role) {
    const b = this.b, c = b.cmd; if (b.mode !== 'sail') return; const up = c.gen_up || b.hoist > .02; if (b.manca) { if (c.gen_up) { c.gen_up = false; this.ai.hoistReq = false; } return; } // da soli si ammaina e basta
    if (role === 'timoniere' && this.insieme) { this.comp.voce(up ? 'ammaina' : 'issa'); this.say(T(up ? 'Ammaina!' : 'Issa!'), 4, 1.4, 'timoniere'); return; } // la drizza e' in mano a una persona: si chiama
    if (!up && b.passT > 0) { this.say(T('Randa in passaggio'), 2, 1.6); return; }
    if (!up && b.holder === 'crew' && !this.duo && Math.abs(b.TWA) >= 75 * D && (role === 'prodiere' || !this.insieme) && b.aftC > -1.05) { if (this.pass()) this.poiG = role; return; } // con una mano sola non si fa tutto: prima la randa va al timoniere, poi si issa da se'
    if (!up && Math.abs(b.TWA) < 75 * D) { this.say(T('Troppo stretti: poggia, poi issa'), 3, 3); this.ev.push(['blocked']); return; }
    if (!up && b.holder === 'crew') { this.say(Reminder.text('portanti', role), 3, 3, null, 'block'); this.ev.push(['blocked']); return; }
    if (role === 'timoniere' && c.gen_up && b.hoist < .6 && this.ai.hoistReq !== true) { this.ai.hoistReq = true; this.say(T('Issa!'), 4, 1.4, 'timoniere'); return; } // il prodiere aveva gia' cominciato
    if (role === 'timoniere') { this.ai.hoistReq = !up; if (!up && this.ai.trapCall === false) this.ai.trapCall = null; this.say(T(!up ? 'Issa!' : 'Ammaina!'), 4, 1.4, 'timoniere'); return; }
    if (b.trapPhase !== 'in') c.trap = false; // rientra da solo, poi la drizza
    c.gen_up = !up; if (!up && Math.abs(b.crewY) > .8) c.crewY = Math.sign(b.crewY) * .6; this.sync();
  }
  turnKey() { if (this.role !== 'prodiere' || this.ai.man) return; if (this.insieme) { const su = Math.abs(this.b.TWA) < 95 * D; this.comp.voce(su ? 'vira' : 'stramba'); this.say(T(su ? 'Vira!' : 'Stramba!'), 4, 1.4, 'prodiere'); return; } this.ai.request('auto'); this.tactic = 14; this.ask = null; }
  setAsk(t) { const g = this.ai.goal, up = upTWA((this.ai.twsF || this.b.w.tws) / KN, this.b.scheda); this.ask = t; g.hold = false; if (t <= up + 4 * D) { g.mode = 'bolina'; g.twa = null; } else if (t >= 116 * D && this.b.hoist > .4) { g.mode = 'lasco'; g.twa = t; } else { g.mode = 'libero'; g.twa = t; } }
  righting() { if (this.b.startRighting()) { if (this.msg?.id === 'right') this.msg = null; this.comp?.azione('raddrizza'); return true; } return false; }
  // Passo del gatto: si puo' chiedere in tutti e due i ruoli, solo finche' la finestra e' aperta
  // farfalla: quando il fiocco pende dietro la randa da un secondo e mezzo si puo' portarlo dall'altra parte
  get farfOra() { return (this.farT || 0) > 1.5 && !this.b.cmd.farf && !this.demo; }
  farfKey() { const b = this.b, c = b.cmd; if (this.insieme && this.role === 'timoniere') { if (c.farf || b.farfPuo) { this.comp.voce('farfalla'); this.say(T('Farfalla!'), 4, 1.4, 'timoniere'); } return true; } if (c.farf) { c.farf = false; if (c.aftC < -1) c.aftC = -1; return true; } if (this.specchio) { this.comp.azione('gatto'); this.b.gatOpen = 0; } else if (!b.farfPuo) return false; if (b.trapPhase !== 'in') { this.say(T('Prima rientra dal trapezio'), 3, 2.4); c.trap = false; } b.farS = 0; c.farf = true; this.farT = 0; this.say(T('Farfalla!'), 4, 1.6, this.role === 'timoniere' ? 'prodiere' : 'timoniere'); return true; }
  get gattoOra() { return this.b.gatOpen > 0 && !this.b.gat && !this.demo; }
  gattoKey() { if (!this.gattoOra) return false; const fuori = this.b.trap > .05; if (!this.b.startGatto()) return false; this.stats.gatti = (this.stats.gatti || 0) + 1; this.say(T(this.role === 'timoniere' ? 'Sulla deriva!' : fuori ? 'Sgancia e scavalca!' : 'Scavalca!'), 7, 1.3, this.role === 'timoniere' ? 'timoniere' : null); return true; }
  // Lasco: rotta dritta oppure carica e scarica
  tecKey() { const a = this.ai, q = ['auto', 'dritta', 'onda']; a.tec = q[(q.indexOf(a.tec) + 1) % 3]; a.onda = null; this.say(this.tecNome(), 3, 2.6); this.ev.push(['tec']); }
  tecNome() { const a = this.ai, kn = (a.twsS || this.b.w.tws) / KN; return a.tec === 'dritta' ? T('Rotta dritta: bassa e costante') : a.tec === 'onda' ? T('Carica e scarica: orza per caricare, poi poggia') : T(tecnicaMigliore(kn, a.tecNow, a.mosso, a.P) === 'onda' ? 'Rotta automatica: con questo vento carica e scarica' : 'Rotta automatica: con questo vento dritti'); }
  get inLasco() { return this.b.mode === 'sail' && this.b.hoist > .95 && Math.abs(this.b.TWA) > 95 * D; }

  // la barra: freccia, cursore o niente. La tiene il timoniere, o il prodiere quando a bordo e' rimasto solo lui
  barra(dt, i, f) {
    const b = this.b, c = b.cmd;
    const u = Math.abs(b.u), due = b.K.dueFili, mx = due ? lerp(.62, .26, smooth(3, 8, u)) : lerp(.66, .36, smooth(3.2, 8, u)), q = due ? (Math.abs(b.TWA) > 100 * D ? .58 : .8) : 1; // con tutta quella vela e due appesi a poppa la stessa freccia fa girare piu' piano: a piena barra la pala frena di colpo e la prua va sotto
    if (i.rudAbs != null && Math.abs(i.rudAbs) > .03) { c.rud = i.rudAbs * mx; this.rk = c.rud; this.steerHold = null; }
    else if (i.rud) { const k = Math.sign(i.rud); this.rkT = k === this.rkS ? this.rkT + dt : 0; this.rkS = k; this.steerHold = null;
      if (this.help.hold) { // con gli aiuti la freccia chiede un'accostata, non un angolo di timone: un tocco sposta la prua di un paio di gradi, tenendo premuto gira sempre piu' in fretta
        const via = k * b.windSide < 0 ? lerp(36, 66, smooth(145, 162, Math.abs(b.TWA) / D)) : 66, rT = k * lerp(17, via * q, smooth(.14, .95, this.rkT)) * D * f, // poggiando si gira piu' larghi: di colpo la vela si scarica coi pesi ancora fuori
           w = clamp(rT * 2.5 / Math.max(1.2, u) + .55 * (rT - b.r), -mx, mx) * (b.u < -.1 ? -1 : 1); this.rk += clamp(w - this.rk, -3.4 * dt, 3.4 * dt); }
      else { const v = Math.sign(this.rk) !== k && Math.abs(this.rk) > .01 ? 3.4 : 1.25; this.rk = clamp(this.rk + i.rud * v * f * dt, -mx, mx); } c.rud = this.rk; }
    else { this.rkS = 0; const back = 2.8 * dt; this.rk -= clamp(this.rk, -back, back); if (this.help.hold && Math.sign(this.rk) === Math.sign(b.r)) this.rk *= 1 - Math.min(1, dt * 9); const h = this.help.hold;
      if (h && Math.abs(this.rk) < .05) { // un timoniere vero tiene la barca dritta
        const a = Math.abs(b.TWA), ok = a > 36 * D && a < 168 * D; if (!this.steerHold) { if (Math.abs(b.r) < .10) this.steerHold = { psi: b.psi, twa: b.TWA, I: 0 }; c.rud = clamp(-.75 * b.r, -.16, .16) * (b.u < 0 ? -1 : 1); }
        else { const s = this.steerHold; if (h === 'vento' && ok) { const tgt = wrap(b.w.twd - s.twa); s.psi += wrap(tgt - s.psi) * dt * .9; if (a < 62 * D) s.twa = Math.sign(s.twa) * lerp(Math.abs(s.twa), clamp(Math.abs(s.twa), upTWA(b.w.tws / KN, b.scheda), 60 * D), dt * .4); } const e = wrap(s.psi - b.psi); if (Math.abs(e) > .5) this.steerHold = null; else { s.I = clamp(s.I + e * dt * .6, -.25, .25); c.rud = clamp((1.0 * e - .65 * b.r + s.I) * clamp(3.6 / Math.max(1, u), .5, 1.6), -.22, .22) * (b.u < -.1 ? -1 : 1); } } }
      else c.rud = this.rk; }
  }
  // Il peso del timoniere sulle barche dove ha un trapezio anche lui: come per il prodiere, un movimento solo da un bordo all'altro, e arrivati in fondo dalla parte del vento, tenendo premuto, si esce al filo; al contrario si rientra. Col cursore: fino a sei decimi seduto, oltre appeso
  alFilo(dt, i, f) {
    const b = this.b, c = b.cmd, T = b.scheda.dentroH, s = Math.sign(b.helmY) || 1, fuori = i.body * s > 0, out = b.trapPhaseH !== 'in';
    if (i.body) { this.touch('helmY'); c.vH = 9; if (out) { if (!fuori && b.trapH < .16) c.trapH = false; else { if (fuori) c.trapH = true; c.trapExtH = clamp(b.trapH + i.body * s * .30, .12, 1); } } else { c.trapH = false; c.helmY = clamp(b.helmY + i.body * (f < 1 ? .1 : .34), -T, T); this.esceH = fuori && s === b.windSide && Math.abs(b.helmY) > T - .10 ? (this.esceH || 0) + dt : 0; if (this.esceH > .22) { c.trapH = true; c.trapExtH = .3; } } }
    else if (i.bodyAbs != null) { this.touch('helmY'); const y = Math.abs(i.bodyAbs), l = Math.sign(i.bodyAbs) || s; c.helmY = l * Math.min(1, y / .6) * T; c.trapH = y > .64 && l === b.windSide && b.helmY * l > b.K.agganciaH; c.trapExtH = clamp((y - .6) / .4, .12, 1); }
    else if (this.manual.helmY && this._hb) { if (out) c.trapExtH = Math.max(.12, b.trapH); else c.helmY = b.helmY; this.esceH = 0; }
  }
  // in: { rud:-1..1, sheet:-1..1, body:-1..1, jib, out, vang, course, fine, sheetAbs, bodyAbs, rudAbs }
  controls(dt, i, role = this.role) {
    const b = this.b, c = b.cmd, P = b.scheda, f = i.fine ? .3 : 1, helm = role === 'timoniere', io = b.uomo[helm ? 'helm' : 'crew']; if (io) { io.gira = clamp((i.rud || 0) + (i.rudAbs || 0) + (i.course || 0) + (i.body || 0), -1, 1); io.forza = Math.sign(i.sheet || 0); return; } if (helm ? b.cavoH : b.cavo) return; if (b.mode !== 'sail') { this.steerHold = null; this.rk = 0; return; } if (this.specchio && helm) return; const insieme = this.insieme; i = this.dati.filtra(i, role); if (insieme && helm && b.noRud) i = { ...i, rud: 0, rudAbs: null };
    if (b.noRud && !this.duo && !insieme) { // timone rotto: la pala non c'e'. Freccia o cursore del timone muovono il fiocco, i due corpi si spostano insieme
      const j = i.jib || (i.rudAbs != null && Math.abs(i.rudAbs) > .06 ? i.rudAbs * 1.4 : 0); c.rud = 0; if (i.rud && this.msgIdle('notim', 6)) this.say(T('Niente timone: vele e peso'), 3, 2.4);
      if (j) c.jib = clamp(c.jib + j * .25 * f * dt, 0, 1); if (i.sheet || i.sheetD) c.main = clamp(c.main + (i.sheet || 0) * .17 * f * dt + (i.sheetD || 0) * .5, 0, 1); // piano: ogni regolazione ha la sua rotta, la barca ci mette qualche secondo a trovarla
      if (i.body) this.sbT = clamp((this.sbT ?? 3) - i.body * b.windSide * 14 * f * dt, -9, 14); else if (i.bodyAbs != null) this.sbT = 3 - i.bodyAbs * b.windSide * 11; this.ai.sbT = this.sbT ?? 3; return; } // A e D scelgono quanto tenerla sbandata: i due corpi si muovono insieme per tenerla li'
    { const H = !insieme || helm, C = !insieme || !helm; if (i.fore) { this.touch('aft'); if (H) c.aftH = clamp(b.aftH - i.fore * .3, ...b.scheda.lungo.H); if (C) c.aftC = versoPrua(b, c, i.fore, !this._ha, dt, this._pr ||= {}); } else if (this.manual.aft && this._ha) { if (H) c.aftH = b.aftH; if (C) c.aftC = lasciato(b, c); } this._ha = !!i.fore; } // in due ognuno sposta il suo
    if (this.poiG && b.passT <= 0) { const r = this.poiG; this.poiG = null; if (b.mode === 'sail' && b.holder === 'helm' && b.hoist < .02) this.hoistKey(r); }
    if (this.poiT) { if (b.trapPhase !== 'in' || !this.manual.crewY || i.body || c.crewY * b.windSide < 0) this.poiT = 0; else if (b.crewY * b.windSide > b.K.aggancia - .02) { this.poiT = 0; c.trap = true; c.trapExt = 1; } }
    if (this.poi && (b.aftC > -1.03 || b.holder === 'crew' || b.mode !== 'sail')) { this.poi = false; if (b.mode === 'sail' && b.holder === 'helm') this.pass(); }
    if (!(insieme && helm)) for (const k of COMUNI) if (i[k]) { this.regola = { k, t: this.t }; this.touch(k); c[k] = clamp(c[k] + i[k] * (k === 'der' ? .7 : .45) * dt, 0, 1); }
    if (i.sheet > 0 && !(this._sh > 0) && !this.duo && (b.hoist > .5 ? !helm : this.meHolds) && b.aft > .5 && !b.onPlane && b.u > 3.2 && b.pump()) this.comp?.azione('pompa'); this._sh = i.sheet || 0; // una tirata secca coi pesi gia' indietro
    if (helm) {
      this.barra(dt, i, f);
      if (b.K.dueFili) this.alFilo(dt, i, f); else if (i.body) { this.touch('helmY'); c.helmY = clamp(b.helmY + i.body * .34, -b.scheda.yCinghie, b.scheda.yCinghie); if (Math.abs(c.helmY) < 1.0 && f < 1) c.helmY = b.helmY + i.body * .1; } else if (i.bodyAbs != null) { this.touch('helmY'); c.helmY = i.bodyAbs * b.scheda.yCinghie; } else if (this.manual.helmY && this._hb) c.helmY = b.helmY; this._hb = !!i.body;
      if (i.out || i.vang) this.regola = { k: i.out ? 'out' : 'vang', t: this.t }; if (i.out) { this.touch('out'); c.out = clamp(c.out + i.out * .45 * dt, 0, 1); } if (i.vang) { this.touch('vang'); c.vang = clamp(c.vang + i.vang * .45 * dt, 0, 1); }
      c.boomPull = 0; if (b.holder === 'helm' || b.holder === 'crew') { const w = b.windSide, late = !c.farf && Math.abs(b.TWA) > 158 * D && Math.sign(b.boom) === w; if (late && Math.abs(b.r) > .03) c.boomPull = -w; } // strambando si porta il boma di la' a mano
      if (i.sheet && b.holder === 'helm') { this.touch('main'); c.main = clamp(c.main + i.sheet * .50 * f * dt, 0, 1); } if (i.sheetD && b.holder === 'helm') { this.touch('main'); c.main = clamp(c.main + i.sheetD, 0, 1); }
    } else {
      if (b.abH < .5) { this.barra(dt, { ...i, rud: i.course }, f); i = { ...i, course: 0 }; } // in acqua c'e' il timoniere: le frecce diventano la barra
      if (i.body || i.bodyAbs != null) { this.touch('crewY'); const out = b.trapPhase !== 'in', s = Math.sign(b.crewY) || 1, fuori = i.body * s > 0; // A e D sono un movimento solo: da un bordo all'altro, e arrivati in fondo dalla parte del vento, tenendo premuto, si esce al trapezio; al contrario si rientra
        if (out) { if (!i.body) c.trapExt = clamp(Math.abs(i.bodyAbs), .12, 1); else if (!fuori && b.trap < .16) c.trap = false; else { if (fuori) c.trap = true; c.trapExt = clamp(b.trap + i.body * s * .30, .12, 1); } } else c.crewY = i.body ? clamp(b.crewY + i.body * .34, -P.dentro, P.dentro) : i.bodyAbs * P.dentro;
        if (!out && fuori && s === b.windSide && Math.abs(b.crewY) > P.dentro - .10 && b.passT <= 0) { this.esceT = (this.esceT || 0) + dt; if (b.genBusy) { if (this.esceT > .8 && this.msgIdle('drizza', 4)) this.say(T('Prima la drizza'), 2, 1.8); } else if (this.esceT > .22) { if (c.aftC < -1) c.aftC = -1; if (b.aftC > -1.04) { c.trap = true; c.trapExt = .3; } } } else this.esceT = 0; } else if (this.manual.crewY && this._cb) { if (b.trapPhase === 'in') c.crewY = b.crewY; else c.trapExt = Math.max(.12, b.trap); this.esceT = 0; } this._cb = !!i.body;
      if (i.jib) { this.touch('jib'); c.jib = clamp(c.jib + i.jib * .45 * f * dt, 0, 1); }
      const g = b.hoist > .5, k = g ? 'gen' : b.holder === 'crew' ? 'main' : null; if (k && (i.sheet || i.sheetD)) { this.touch(k); c[k] = clamp(c[k] + (i.sheet || 0) * .50 * f * dt + (i.sheetD || 0), 0, 1); }
      const giu = i.course ? -i.course * (b.windSide || 1) : 0; // le frecce sono da che parte gira la prua, come per chi timona: sopra zero vuol dire poggiare
      if (insieme) { if (i.course && !this._ca) { const v = giu > 0; this.comp.voce(v ? 'poggia' : 'orza'); this.say(T(v ? 'Poggia' : 'Orza'), 3, 1, 'prodiere'); } this._ca = !!i.course; } // al timone c'e' una persona: gli si dice
      else if (i.course && !this.ai.man && this.inLasco && this.ai.tecNow === 'onda' && this.ai.tec !== 'dritta') { if (!this._ca) { const v = giu > 0 ? 'poggia' : 'orza'; this.ai.onda = this.ai.onda === v ? null : this.ai.onda; this.ai.chiama(v, false); this.say(T(v === 'poggia' ? 'Carica!' : 'Scarica!'), 4, 1.3, 'prodiere'); this.vmTip = 1; this.ev.push(['call', v === 'poggia']); } this._ca = true; }
      else if (i.course && !this.ai.man) { const a = this.ask ?? Math.abs(b.TWA), n = clamp(a + giu * (14 * dt + (this._ca ? 0 : 5)) * D, 30 * D, 170 * D); if (!this._ca) this.say(T(giu > 0 ? 'Poggia' : 'Orza'), 1, 1, 'prodiere'); this._ca = true; this.tactic = 8; this.setAsk(n); } else this._ca = false;
    }
  }

  step(dt, input) {
    const b = this.b, ai = this.ai; this.t += dt; this.flotta.aria(dt); this.inp = input || {}; if (!this.auto) { this.sync(); if (this.duo) this.duo.comandi(dt, this.inp); else this.controls(dt, this.inp); this.comp?.comandi(); } if (this.lez) for (const l of this.lez) l.step(dt, this.due ? this.inp[l.ruolo] : this.inp); ai.autoTrapHuman = this.help.autoTrap || this.dati.fisso('trap');
    if (ai.autoTrapHuman && this.role === 'timoniere' && b.holder === 'helm' && ai.trapCall !== false) ai.trapCall = true;
    const R = this.o.mode === 'regata'; if (R) this.raceTick(dt); else if (this.role === 'prodiere' && this.ask === null && !ai.man && ai.goal.mode === 'bolina') { /* prosegue di bolina */ }
    if (this.role === 'prodiere' && !R && !ai.man && ai.goal.mode !== 'bolina' && this.ask !== null && this.b.hoist > .4 && ai.goal.mode === 'libero' && this.ask >= 116 * D) this.setAsk(this.ask);
    if (this.auto) { this.auto.step(dt); this.auto.calls.length = 0; if (b.mode === 'capsized' && !b.righting && b.capT > 2.5) b.startRighting(); } else ai.step(dt); if (this.specchio) this.specchio.avanti(this.flotta.passo); else b.step(dt, this.field, this.waves); if (this.consigli) for (const a of this.aiuti) { if (!this.due && a.ruolo !== this.role) { a.ruolo = this.role; a.reset(); } a.step(this, dt); }
    this.flotta.muovi(dt); this.flotta.contatti(dt); this.flotta.eventi();
    if (this.duo) this.duo.step(dt, b.ev);
    for (const e of b.ev) this.onBoat(e); b.ev.length = 0;
    for (const k of ai.calls) { const safety = /Raffica|Buco|Lasca|Cazza|Poggia|Orza|Rientra|Fuori|Dentro|Ammaina|arica!/.test(k.id); if (!this.help.hints && this.role === k.who || this.help.gauges && /^(Raffica|Buco)!/.test(k.id)) continue; // con gli strumenti la raffica la conta gia' l'etichetta in alto: gridarla mentre dice «fra 4 s» si contraddice
      this.say(k.txt, safety ? 4 : 3, 1.7, k.who); if (k.id === 'Trapezio!') this.ev.push(['aicall', true]); } ai.calls.length = 0;
    this.farT = b.farfPuo && b.copJ > .5 && !b.cmd.farf ? (this.farT || 0) + dt : b.farfPuo && !b.cmd.farf ? Math.max(0, (this.farT || 0) - dt * .7) : 0; this.farT = Math.min(3, this.farT); this.shore(); this.ariaTick(); this.gustTick(dt); this.lascoTick(dt); const busy = b.mode !== 'sail' || b.manca || b.passT > 0 || !!ai.man || (Math.abs(b.r) > .25) || Math.abs(b.TWA) < 33 * D || Math.abs(b.TWA) > 165 * D; if (this.dati.fisso('pass')) this.rem.hide(); else this.rem.update(dt, b, this.role, busy, this.msg, !this.due); this.dati.passo(dt);
    this.stats.top = Math.max(this.stats.top, b.speedKn); this.hint(dt); this.pump(dt);
    this.sfida?.passo(dt);
  }
  // il lago ha delle rive: prima si avvisa, poi si riparte dal largo
  shore() {
    if (this.race.riva || this.luogo.riva) { this.riva(); return; } const b = this.b, sp = Math.sin(b.psi), cp = Math.cos(b.psi), d = [[b.x - SHORE.w, -sp], [SHORE.e - b.x, sp], [SHORE.n - b.y, cp], [b.y - SHORE.s, -cp]]; for (const [m, out] of d) {
      if (m < 0 && this.specchio) { } else if (m < 0 && this.flotta.rete) { b.x = clamp(b.x, SHORE.w, SHORE.e); b.y = clamp(b.y, SHORE.s, SHORE.n); if (out > 0) { b.u *= .97; b.v *= .97; } } // in rete gli altri ci vedono: niente salti, il fondale basso ferma la barca
      else
      if (m < 0) { b.x = clamp(b.x * .2, -150, 150); b.y = clamp(b.y * .2, -150, 150); b.posa(this.waves); this.steerHold = null; this.say(T('A riva non si passa: si riparte dal largo'), 4, 3.5); return; }
      if (m < 150 && out > .15) { if (this.auto && this.o.mode === 'libera') { if (!this.auto.man && this.msgIdle('rivaA', 25)) this.auto.request('auto'); return; } if (this.role === 'prodiere' && this.o.mode === 'libera' && !this.insieme && !this.specchio && !this.ai.man && this.msgIdle('rivaAI', 25)) this.ai.request('auto'); if (this.msgIdle('riva', 7)) this.say(T(Math.abs(b.TWA) < 95 * D ? 'Riva: vira!' : 'Riva: stramba!'), 4, 2.2); return; } }
  }
  // Dove c'e' una riva vera ci si passa vicino apposta: si avvisa per quanto manca, non per quanto e' lontana, e in fondo c'e' il fondale basso che ferma la barca
  riva() {
    const b = this.b, L = this.luogo, o = this.race.riva ? this.race.sponda(b.x, b.y, this._bo ||= {}) : bordo(L, b.x, b.y, this._bo ||= {}), v = b.sulFondo(this._vf ||= [0, 0]), fuori = v[0] * o.nx + v[1] * o.ny; if (this.specchio) return;
    if (o.d < 0) { b.x += o.nx * o.d; b.y += o.ny * o.d; const s = Math.sin(b.psi), c = Math.cos(b.psi), n = o.nx * s + o.ny * c, l = o.nx * c - o.ny * s, k = b.u * n + b.v * l; if (k > 0) { b.u -= k * n; b.v -= k * l; } b.u *= .985; b.v *= .985; this.steerHold = null; if (this.msgIdle('secca', 9)) this.say(T(o.riva ? 'Fondale basso' : 'Qui finisce il campo'), 5, 2.4); return; }
    if (b.mode !== 'sail' || !(fuori > .3) || o.d > fuori * 9) return; if (this.auto && this.o.mode === 'libera') { if (!this.auto.man && this.msgIdle('rivaA', 12)) this.auto.request('auto'); return; }
    if (this.role === 'prodiere' && this.o.mode === 'libera' && !this.insieme && !this.ai.man && o.d < fuori * 6 && this.msgIdle('rivaAI', 12)) this.ai.request('auto'); if (this.msgIdle('riva', 8)) this.say(o.riva ? T(Math.abs(b.TWA) < 95 * D ? 'Riva: vira!' : 'Riva: stramba!') : T(Math.abs(b.TWA) < 95 * D ? 'Fine del campo: vira!' : 'Fine del campo: stramba!'), 4, 2.2);
  }
  onBoat(e) {
    this.ev.push(e); const [k, v, w] = e, b = this.b, c = b.cmd;
    if (k === 'capsize') { this.stats.caps++; this.capAt = this.t; this.ai.trapCall = null; this.say(v.txt, 6, 6, null, 'cause'); this.lastCause = v; this.rem.hide(); this.ask = null; this.G = null; }
    else if (k === 'gatto') { this.msgs.length = 0; this.msg = null; if (v) this.say(T('Sulla deriva: si appende'), 6, 3); else this.say(T('Troppo tardi: è in acqua'), 6, 3); }
    else if (k === 'gattono') { this.msg = null;  }
    else if (k === 'righted') {
      const s = Math.round(this.t - (this.capAt || this.t)); this.say(T('Di nuovo su: {0} secondi', s), 4, 2.4);
      this.soloPeso(); c.main = b.sMain; c.jib = b.sJib; c.helmY = b.helmY; c.crewY = b.crewY; this.ai.goal = { mode: 'bolina', side: b.windSide, twa: null, hold: false }; this.ai.hoistReq = this.role === 'timoniere' ? false : undefined; this.sync(); }
    // danni: che cosa e' successo e che cosa si fa adesso
    else if (k === 'strappo') { this.say(T({ carico: { main: 'Randa strappata: troppo cazzata per questo vento', jib: 'Fiocco strappato', gen: 'Gennaker strappato: ammaina' }, albero: { main: 'Il suo albero ha strappato la randa', jib: 'Il suo albero ha strappato il fiocco', gen: 'Il suo albero ha strappato il gennaker' }, prua: { main: 'Ci è passato sopra: randa strappata', jib: 'Ci è passato sopra: fiocco strappato', gen: 'Ci è passato sopra: gennaker strappato' } }[e[3]][v]), 7, 4.2); }
    else if (k === 'strappata') this.say(T({ main: b.dn.intera('jib') > .5 ? 'Randa andata: si va col fiocco' : 'Randa andata', jib: 'Fiocco andato', gen: 'Gennaker a pezzi: ammaina' }[v]), 7, 4.2);
    else if (k === 'tende') { if (this.msgIdle('tende' + v, 5)) this.say(T({ main: 'Randa al limite: lasca!', jib: 'Fiocco al limite: lasca!', gen: 'Gennaker al limite: lasca!' }[v]), 6, 2.4); }
    else if (k === 'scafo') this.say(T({ ammaccatura: w === 'dritta' ? 'Scafo ammaccato a dritta' : 'Scafo ammaccato a sinistra', crepa: w === 'dritta' ? 'Crepa a dritta: tienila fuori dall’acqua' : 'Crepa a sinistra: tienila fuori dall’acqua', falla: w === 'dritta' ? 'Falla a dritta: tienila fuori dall’acqua' : 'Falla a sinistra: tienila fuori dall’acqua' }[v]), v === 'ammaccatura' ? 4 : 7, 4);
    else if (k === 'acqua') this.say(T(['', 'Entra acqua', 'Scafo mezzo pieno', 'Scafo pieno: si torna a riva'][v]), 6, 3.6);
    else if (k === 'albero') { this.msgs.length = 0; this.msg = null; this.rem.hide(); this.ask = null; this.G = null; this.sync(); this.say(T('Albero rotto'), 9, 4); }
    else if (k === 'palo') this.say(T('Palo spezzato: niente gennaker'), 6, 3.6); else if (k === 'timone') { this.sync(); this.say(T('Timone rotto: si guida con vele e peso'), 7, 4.5); }
    else if (k === 'plane') { this.stats.planes = (this.stats.planes || 0) + 1; }
    else if (k === 'mare') { this.msgs.length = 0; this.msg = null; this.rem.hide(); this.ask = null; this.tactic = 0; this.G = null; this.steerHold = null; this.rk = b.rud; this.ai.trapCall = null; this.sync(); this.say(T(v === 'crew' ? 'Prodiere in acqua!' : 'Timoniere in acqua!'), 7, 3, v === 'crew' ? 'timoniere' : 'prodiere'); }
    else if (k === 'ripreso') { this.steerHold = null; this.rk = b.rud; this.ask = null; Object.assign(c, { helmY: b.helmY, crewY: b.crewY, main: b.sMain, jib: b.sJib }); this.ai.trapCall = null; this.duo?.siedi(); this.sync(); }
    else if (k === 'passed') this.sync(); else if (k === 'hoisted') this.vm = null; 
  }
  // Aria sporca di un'altra barca. Chi timona la sente: la barca rallenta e i filetti ballano. Se c'e' un modo di uscirne che rende davvero gli si dice quale, presto e in tre parole; poi per un pezzo silenzio
  ariaTick() {
    const b = this.b, A = this.sporca || (this.sporca = { n: 0, t: 0, che: '', R: {} }); if (++A.n % 60) return; const x = Math.abs(b.TWA) / D, su = x > 33 && x < 64 && b.hoist < .05, giu = x > 112 && x < 162 && (b.hoist > .9 || b.hoist < .02), reg = this.o.mode === 'regata', e = this.me;
    const zitto = !(su || giu) || !this.help.hints || this.demo || this.auto || this.specchio || b.manca || (this.role !== 'timoniere' && !this.duo) || b.mode !== 'sail' || b.noRud || this.ai.turning || Math.abs(b.r) > .2 || (reg && (this.race.ora(e, this.clock) < 3 || e.pen > 0 || e.leg === 'fine' || this.race.manca(e, su) < 55)); if (zitto || .7 * b.ar.perso + Math.abs(b.ar.giro) < .035) { A.t = 0; return; }
    const kn = b.ar.tws / KN, gen = b.hoist > .5, R = scelte(b, b.scie, { twa: su ? upTWA(kn, b.scheda) : gen ? dnTWA(kn, b.scheda) : 140 * D, gira: costoGiro(kn, su, gen, b.scheda) * 1.15 }, A.R); let che = R.poggia < R.orza ? 'poggia' : 'orza', m = R[che]; if (R.gira < m) { che = 'gira'; m = R.gira; } A.t = che === A.che && R.tieni - m > 1.5 ? A.t + .5 : 0; A.che = che;
    if (A.t >= 1 && !(this.zitto > 0) && !(this.msg?.prio >= 4) && this.msgIdle('aria', 35)) this.say(T(che === 'poggia' ? 'Aria sporca: poggia' : che === 'orza' ? 'Aria sporca: orza' : su ? 'Aria sporca: vira' : 'Aria sporca: stramba'), 4, 2.4, this.duo ? null : 'prodiere');
  }
  // Raffica: si misura che cosa costa non fare niente e che cosa si guadagna a orzare o lascare
  gustTick(dt) {
    const b = this.b, ai = this.ai, kn = b.w.tws / KN, heel = b.heelLee / D, a = Math.abs(b.TWA) / D, up = a > 33 && a < 75 && b.hoist < .05 && b.mode === 'sail' && !ai.man && !ai.turning; this.knS = this.knS === undefined ? kn : this.knS + (kn - this.knS) * dt / (this.G ? 30 : 6); this.vS = this.vS === undefined ? b.speedKn : this.vS + (b.speedKn - this.vS) * dt / 3;
    const G = this.G; if (!G) { if (up && b.w.g > .10 && kn > this.knS * 1.10 && kn > 9 && this.t > 5) this.G = { t: 0, v0: this.vS, vm0: this.vS * Math.cos(b.TWA), kn0: this.knS, twa0: a, main0: b.sMain, h: 0, m: 0, orza: 0, lasca: 0, v1: 99, knM: kn }; return; }
    G.t += dt; G.h = Math.max(G.h, heel); G.knM = Math.max(G.knM, kn); G.m += (b.speedKn * Math.cos(b.TWA) - G.vm0) * KN * dt; { const i = this.inp, w = b.windSide, o = (i.rud || i.rudAbs || i.course || 0) * w; if (o > 0) G.orza += dt; if ((i.sheet || 0) < 0 || (i.sheetD || 0) < 0) G.lasca += dt; } G.v1 = Math.min(G.v1, b.speedKn);
    if (!up) { this.G = null; return; } if (!(G.t > 8 || (G.t > 2.5 && b.w.g < .05))) return; this.G = null; this.gusts = (this.gusts || 0) + 1; const giu = G.v0 - G.v1; this.lastGust = { ...G, giu };
  }
  // Al lasco conta la VMG: si tiene la media per ogni tecnica, cosi' si vede quale rende
  lascoTick(dt) {
    const b = this.b, ai = this.ai; if (!this.inLasco || ai.man || ai.turning) { this.lt = 0; return; } this.lt = (this.lt || 0) + dt; if (this.lt < 4) return; const V = this.vm || (this.vm = { ora: null, t: 0, dritta: [0, 0], onda: [0, 0] }), k = ai.tecNow === 'onda' ? 'onda' : 'dritta', v = b.speedKn * -Math.cos(b.TWA);
    V.ora = V.ora === null ? v : V.ora + (v - V.ora) * dt / 9; if (V.k !== k) { V.k = k; V.t = 0; } V.t += dt; if (V.t > 5) { V[k][0] += v * dt; V[k][1] += dt; }
  }
  // --- urti, danni e penalita' ---
  // I contatti sono in flotta.js: le barche si spingono, si ammaccano, si bucano. Qui che cosa costa in regata.
  toccaBoa(e, id, mia) { if (e.leg === 'fine' || (e.leg === 'via' && this.race.ora(e, this.clock) < 0 && id !== 'comitato')) return; this.penalita(e, id); if (mia) { this.dice(T(id === 'comitato' ? 'Comitato toccato: fai un 360' : 'Boa toccata: fai un 360'), 5, 3); this.ev.push(['tocco', id]); } }
  penalita(e, id) { if (e.pen > 0) { e.pen = Math.min(2, e.pen + 1); return; } e.pen = 1; e.penId = id; e.gira = { S: 0, lo: 0, hi: 0, psi: e.b.psi, t: 0 }; if (e === this.me) this.stats.pen = (this.stats.pen || 0) + 1; }
  // il 360 vale quando la prua ha fatto un giro intero dalla stessa parte: ci stanno dentro una virata e una strambata
  girata(e, dt, guarda) { const g = e.gira; if (!g || !(e.pen > 0)) return; const d = wrap(e.b.psi - g.psi); g.psi = e.b.psi; const B = this.race.percorso === 'bastone'; if (e.b.mode !== 'sail') { g.S = g.lo = g.hi = 0; if (!B) g.f = g.t = g.fa = g.fz = 0; return; } g.S += d; g.lo = Math.min(g.lo, g.S); g.hi = Math.max(g.hi, g.S); const a = g.S - g.lo, z = g.hi - g.S, f = Math.max(a, z); if (!B) { if (!a) g.fa = 0; if (!z) g.fz = 0; if (a > (g.fa || 0) + .15) { g.fa = a; g.t = 0; } else if (z > (g.fz || 0) + .15) { g.fz = z; g.t = 0; } else if ((g.t += dt) > 14) { g.lo = g.hi = g.S; g.fa = g.fz = g.t = 0; } } else if (f > (g.f || 0) + .15) { g.f = f; g.t = 0; } else if ((g.t += dt) > 14) { g.lo = g.hi = g.S; g.f = 0; g.t = 0; }
    if (f > 355 * D && !guarda) { e.pen--; g.lo = g.hi = g.S; g.f = 0; if (e.pen > 0) return; if (e.ocs) { e.ocs = false; this.race.partito(e); } if (e === this.me) { this.dice(T('Penalità fatta'), 5, 2.4); this.ev.push(['mark']); } } }
  get giroFatto() { const g = this.me.gira; return this.me.pen > 0 && g ? Math.round(Math.max(g.S - g.lo, g.hi - g.S) / D) : 0; }
  // la barca si ripara solo fuori dalla regata: arriva il gommone con i pezzi nuovi
  get riparabile() { return this.o.mode !== 'regata' && !this.sfida && this.b.dn.rotto && this.b.mode === 'sail'; }
  ripara() { if (!this.riparabile) { if (this.o.mode === 'regata' && this.b.dn.rotto) this.say(T('In regata non si ripara'), 4, 3.2); return false; } if (this.specchio) { this.comp.azione('ripara'); return true; } this.b.dn.ripara(); this.b.noRud = false; this.flotta.filo?.manda({ t: 'riparata' }); this.sync(); this.say(T('Barca riparata'), 5, 2.6); this.ev.push(['mark']); return true; }
  // senza albero la regata e' finita: si guarda che cosa e' successo, poi il foglio
  ritirata(dt) { if (!this.b.dn.albero || this.me.done || this.over || this.ended) { this.alT = 0; return; } if ((this.alT = (this.alT || 0) + dt) < 6.5 || this.specchio) return; this.flotta.ritira(this.io); this.over = { albero: true, time: null, caps: this.stats.caps }; }
  raceTick(dt) {
    this.ritirata(dt);
    const mia = !this.specchio; this.girata(this.me, dt, !mia); for (const q of this.flotta.mie) this.girata(q.e, dt); const c0 = this.clock; this.clock += dt; const c = this.clock; for (const s of [20, 10, 5, 4, 3, 2, 1]) if (c0 < -s && c >= -s) this.ev.push(['tick', s]); if (c0 < 0 && c >= 0) { this.ev.push(['horn']); if (this.me.via0 === undefined) this.say(T('Via!'), 8, 1.5); }
    this.rn = (this.rn || 0) + 1; if (this.rn % 12) return; const R = this.race; this.flotta.cambi?.(c); const e = mia ? R.update(this.me, c) : null, mio = R.ora(this.me, c); if (mia && this.me.ocs && mio >= 0 && !this.me.pen && this.me.leg === 'via') this.penalita(this.me, 'partenza'); for (const { e } of this.flotta.mie) if (e.ocs && R.ora(e, c) >= 0 && !e.pen && e.leg === 'via') this.penalita(e, 'partenza'); if (e) this.raceEv(e); for (const q of this.flotta.mie) { if (q.ritirata) continue; if (R.update(q.e, c) === 'arrivo') this.flotta.arriva(q); if (q.ai) R.steer(q.e, q.ai, c, this.flotta.vicini(q)); }
    if (this.auto) { R.steer(this.me, this.auto, c, this.flotta.vicini(this.io)); return; }
    const solo = !this.insieme && mia; // al timone, o al posto del prodiere, c'e' il computer di questa pagina
    this.tactic -= dt * 12; if (!solo) { } else if (this.role === 'prodiere' && this.tactic <= 0) { this.ask = null; this.ai.hoistReq = undefined; R.steer(this.me, this.ai, c, this.flotta.vicini(this.io)); this.ai.noGen = false; } else if (this.role === 'prodiere') this.ai.goal.hold = false;
    if (this.role === 'timoniere' && !this.duo && solo) R.consiglia?.(this.me, this.ai);
    if (this.role === 'timoniere' && !this.duo && solo && this.b.cmd.gen_up && R.ammaina(this.me, this.b)) { this.ai.hoistReq = false; this.say(T('Ammaino!'), 3, 1.6, 'prodiere'); }
    if (this.role === 'timoniere' && e === 'boa' && /giu|largo/.test(R.andatura(this.me))) this.ai.hoistReq = undefined;
    if (this.role === 'prodiere' && solo) { // il timoniere al computer chiama il gennaker e non gira la boa con la vela su
      const b = this.b, late = b.cmd.gen_up && R.tardi(this.me, b); if (!late) this.dropT = 0; else if (!this.ai.man) { this.dropT = (this.dropT || 0) + .1; this.ai.say('timoniere', 'Ammaina!', 3.5); if (this.help.auto && this.dropT > 9) { b.cmd.gen_up = false; b.cmd.trap = false; } if (this.dropT < 16) { const g = this.ai.goal; g.mode = 'lasco'; g.twa = 142 * D; g.side = b.windSide; R.evita(this.me, this.ai, this.flotta.vicini(this.io)); } }
      if (this.help.hints && !b.cmd.gen_up && b.hoist < .02 && b.holder === 'helm' && b.passT <= 0 && !this.ai.noGen && !this.ai.man && R.chiama(this.me, b)) this.ai.say('timoniere', 'Issa!', 14);
    }
    if (this.me.leg === 'via' && !this.me.ocs && mio > (R.oltre(this.me) ? 1.6 : 8) && this.msgIdle('via', 20)) this.dice(T(R.oltre(this.me) ? 'Fuori dalla linea: passa fra boa e comitato' : 'Non sei partito: attraversa la linea'), 5, 3.4); // chi allo sparo e' gia' passato di lato lo sa subito
    { const F = this.flotta.arrivati, primo = Math.min(...F.map(q => q.e.time)); if (F.length && !this.me.done && !this.flotta.rete && c > (this.me.via0 === undefined ? primo : Math.max(primo, this.me.via0 + 240)) + 240 * this.race.lunghezza) { this.ev.push(['horn']); this.over = { late: true, time: null, rival: primo, caps: this.stats.caps }; } }
    if (this.me.ocs && mio >= 0 && !this.ocsMsg) { this.ocsMsg = 1; this.dice(T('Partenza anticipata: 360, o torna sotto la linea'), 5, 4.5); }
    if (this.me.pen > 0 && !this.me.ocs && this.me.leg !== 'fine' && this.msgIdle('pen', 18) && this.t - this.noCrash > 6) this.dice(T('Penalità da fare: 360'), 4, 2.4);
  }
  raceEv(e) { const dire = () => this.race.voce(this.me, e); if (e === 'partito') { this.dice(dire(), 2, 3); this.ev.push(['mark']); } else if (e === 'boa') { this.dice(dire(), 2, 1.8); this.ev.push(['mark']); } else if (e === 'arrivopen') this.dice(T('Arrivo non valido: prima il 360, poi ritaglia la linea'), 5, 4.5); else if (e === 'ripulita') { this.ocsMsg = 0; if (this.me.penId === 'partenza') this.me.pen = 0; this.dice(T('A posto: ora parti'), 3, 2); } else if (e === 'fuori') this.dice(T('Fuori dalla linea: passa fra boa e comitato'), 3, 4); else if (e === 'nongirata') this.dice(dire(), 3, 4); else if (e === 'mancato') this.dice(T('Arrivo mancato: passa fra boa e comitato'), 3, 4); else if (e === 'arrivo') { this.ev.push(['horn']); this.flotta.arriva(this.io); const F = this.flotta.arrivati; this.over = { time: this.race.ora(this.me, this.me.time), posto: F.length + 1, win: !F.length, rival: F.length ? Math.min(...F.map(q => q.e.time)) : null, caps: this.stats.caps }; if (this.flotta.incompleta) Object.assign(this.over, { posto: this.flotta.squadre, win: false }); } }
  hint(dt) { // suggerimenti contestuali, solo con gli aiuti attivi
    if (this.duo || this.b.dn.albero) return; this.ht = (this.ht || 0) + dt; if (this.ht < .5) return; this.ht = 0; const b = this.b, w = b.windSide, heel = -b.sb * w / D, t = this.t, a = Math.abs(b.TWA) / D, aw = Math.abs(b.AWA) / D, kn = b.w.tws / KN, helm = this.role === 'timoniere'; if (b.mode === 'capsized') { if (!b.wantR && b.capT > 5 && this.msgIdle('right', 12)) this.say(T('R per raddrizzare'), 3, 3, null, 'right'); return; } if (b.mode !== 'sail' || t < 6 || b.manca) return;
    if (this.consigli) return; this.irT = Math.abs(b.u) < .7 && a < 30 && !(this.o.mode === 'regata' && this.race.ora(this.me, this.clock) < 0) ? (this.irT || 0) + .5 : 0; if (this.irT > 3.5 && this.msgIdle('iron', 15)) this.say(T('Fermi in prua: lasca e lascia cadere la prua'), 3, 3, null, 'iron');
    // col gennaker e tanto vento la prua va sotto se i pesi non sono a poppa: chi e' a bordo con te lo dice una volta, prima che succeda
    this.avT = this.manual.aft && b.hoist > .9 && b.aft < .35 && (kn > 14 || b.prua > -.12) && a > 95 ? (this.avT || 0) + .5 : 0; if (this.avT > 1.2 && this.msgIdle('dietro', 40)) this.say(T('Pesi a poppa!'), 4, 2, this.insieme ? null : helm ? 'prodiere' : 'timoniere', 'dietro');
  }
  msgIdle(id, gap) { this.seen = this.seen || {}; if (this.t - (this.seen[id] ?? -99) < gap) return false; this.seen[id] = this.t; return true; }
  pump(dt) { // un messaggio alla volta, il piu' importante, e un po' di silenzio fra uno e l'altro: chi porta la barca non deve leggere di continuo
    this.zitto = Math.max(0, (this.zitto || 0) - dt); if (this.msg) { this.msg.dur -= dt; if (this.msg.dur <= 0) { this.msg = null; this.zitto = 1.4; } } if (!this.msgs.length) return; this.msgs.sort((a, b) => b.prio - a.prio); const n = this.msgs[0], subito = n.prio >= 5 || n.who === this.role; this.msgs.length = 0;
    const posso = !(n.prio < 3 && this.rem.show > 0) && !(this.zitto > 0 && !subito) && (!this.msg || n.prio > this.msg.prio || (n.prio === this.msg.prio && n.prio >= 5 && this.msg.prio < 6) || (subito && this.msg.prio < 5)); if (posso) this.msg = n; else if (n.prio >= 4 && !n.who && (n.att = (n.att || 0) + dt) < 3.5) this.msgs.push(n); // quello che conta aspetta il suo turno, non si perde
  }
  get reminder() { return !this.lez && this.rem.show > 0 && !this.msg && !this.aiuto()?.cur ? this.rem.text : null; }
  // le fasce verdi: fra quanto e quanto va bene ogni comando, adesso. Le decide js/regola.js, lo stesso giudizio della finestra, dell'assistente e del compagno; il gennaker segue l'aria del momento
  good() { const m = this.meglio.o, a = advice(this.b, this._a || (this._a = {})), g = this._g || (this._g = { lo: {}, hi: {}, gen: a.gen }); for (const k in m.lo) { g[k] = m[k]; g.lo[k] = m.lo[k]; g.hi[k] = m.hi[k]; } g.gen += (a.gen - g.gen) * .06; g.lo.gen = clamp(g.gen - .025, 0, 1); g.hi.gen = clamp(g.gen + .08, 0, 1); return g; } // piu' lasco di cosi' il bordo si piega e si perde subito il dieci per cento, piu' cazzato si perde poco
}
