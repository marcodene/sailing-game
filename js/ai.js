// Il marinaio computer. Usa gli stessi comandi del giocatore (boat.cmd) e la stessa fisica:
// vede la barca con ritardo, si muove con i limiti di mani e corpi, e sbaglia un po'.
import { P, DT, advice, DEG as D } from './physics.js';
import { clamp, lerp, smooth, wrap, KN } from './wind.js';
const G = 9.81;
export const SKILL = {
  principiante: { delay: .40, noise: 1.8, gain: .85, trim: .55, hmax: 10, pred: .45 },
  buono:        { delay: .30, noise: 1.0, gain: 1.0, trim: 1.0, hmax: 8, pred: .7 },
  esperto:      { delay: .20, noise: .45, gain: 1.1, trim: 1.5, hmax: 7, pred: .9 },
};
export const MATE = { delay: 1.0, pred: 1, trim: .55, h: 4, slow: 7 };
export const upTWA = kn => (kn < 7 ? 45 : kn < 13 ? 44 : lerp(44, 49, clamp((kn - 13) / 7, 0, 1))) * D;
export const dnTWA = kn => lerp(126, 141, clamp((kn - 6) / 11, 0, 1)) * D;

export class Computer {
  constructor(boat, field, o = {}) {
    this.b = boat; this.field = field; this.k = SKILL[o.skill || 'buono']; if (o.mate) { const m = this.k; this.k = { ...m, delay: m.delay * MATE.delay, pred: m.pred * MATE.pred, trim: m.trim * MATE.trim, hmax: m.hmax + MATE.h, slow: MATE.slow }; } // accanto al giocatore reagisce da persona: la raffica si deve sentire
     this.solo = !!o.solo; // solo = tutto computer (rivale)
    this.ctl = { rud: true, helmY: true, main: true, out: true, vang: true, crewY: true, jib: true, gen: true, hoist: true, aft: true }; this.plan = false; this.planT = 0;
    this.goal = { mode: 'bolina', side: 1, twa: null, hold: false }; // bolina | lasco | libero(twa) | punto
    this.man = null; this.manReq = null; this.buf = []; this.bi = 0; this.n = 0; this.I = 0; this.ease = 0; this.trapWant = false; this.trapCall = null;
    this.calls = []; this.callT = {}; this.seed = o.seed || 7; this.nz = { h: 0, tr: 0, g: 0, st: 0 }; this.lvl = 0; this.adv = {}; this.lastSide = 0;
    this.genE = 0; this.hoistWant = false; this.hoistT = 0; this.need = 0; this.upT = 0; this.stuck = 0; this.trapT = 0; this.manT = 9;
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647 * 2 - 1; }
  say(who, txt, gap = 4) { const t = this.b.t; if (t - (this.callT[txt] ?? -99) < gap) return; this.callT[txt] = t; this.calls.push({ who, txt, t }); }
  // cio' che vede e sente, in ritardo
  sense() {
    const b = this.b, N = Math.max(1, Math.round(this.k.delay / (DT * 4)));
    this.buf.push({ phi: b.phi, p: b.p, TWA: b.TWA, AWA: b.AWA, AWS: b.AWS, tws: b.w.tws, twd: b.w.twd, psi: b.psi, r: b.r, u: b.u, K: b.q.heel, curl: b.curl[2], cur1: b.curl[1], gt: b.al.genTop, mode: b.mode });
    if (this.buf.length > N + 1) this.buf.shift();
    const o = this.buf[0]; if (o.done === undefined) { o.done = 1; o.phi += clamp(o.p, -1.2, 1.2) * this.k.delay * this.k.pred; } return o; // anticipa: sa dove sta andando la barca
  }
  step(dt) {
    if (this.n++ % 4) return; dt *= 4;                       // decide a 30 Hz
    const b = this.b, c = b.cmd, k = this.k, s = this.sense(), nz = this.nz;
    for (const q in nz) nz[q] += (-nz[q] * .5 * dt) + this.rnd() * Math.sqrt(dt) * k.noise;
    if (b.mode !== 'sail') { this.man = null; this.manReq = null; this.I = 0; this.ease = .4; this.trapWant = false; this.trapCall = null; this.hoistWant = false; this.upT = 0; this.manT = 0; return; }
    this.upT += dt; this.manT += dt;
    this.twsF = this.twsF === undefined ? s.tws : this.twsF + (s.tws - this.twsF) * dt / 1.2;
    this.kF = this.kF === undefined ? s.K : this.kF + (s.K - this.kF) * Math.min(1, dt / .12);
    advice(b, this.adv);
    this.steer(dt, s, c); this.bodies(dt, s, c); this.planata(dt, s, c); this.trims(dt, s, c); this.watch(dt, s);
  }

  // --- timone -----------------------------------------------------------
  request(type) { this.manReq = type; }
  steer(dt, s, c) {
    const b = this.b, g = this.goal, kn = this.twsF / KN, heel = -s.phi * (s.TWA >= 0 ? 1 : -1) / D + this.nz.h * .5;
    if (!this.ctl.rud) { // timone al giocatore: il prodiere legge la manovra dalla barca
      const w = Math.sign(s.TWA) || 1; const near = Math.abs(s.TWA) < 28 * D && s.r * w > .12, nearG = Math.abs(s.TWA) > 158 * D && -s.r * w > .1;
      this.turning = near ? 'virata' : nearG ? 'strambata' : null; this.man = null; return;
    }
    if (this.manReq && !this.man && this.manT > 1) {
      const up = Math.abs(b.TWA) < 95 * D; const type = this.manReq === 'auto' ? (up ? 'virata' : 'strambata') : this.manReq;
      this.man = { type, ph: 0, t: 0, from: b.windSide }; this.manReq = null; this.say('timoniere', type === 'virata' ? 'Viro!' : 'Strambo!', 1);
    }
    let twa; const side = g.side;
    if (this.man) { this.manoeuvre(dt, s, c, kn, heel); this.turning = this.man && this.man.ph > 0 ? this.man.type : null; return; }
    this.turning = null;
    if (g.mode === 'bolina') {
      twa = upTWA(kn); if (g.twa) twa = Math.max(twa, g.twa);
      if (Math.abs(twa - upTWA(kn)) < .2) twa -= clamp((heel - 7) * 1.0, 0, 11) * D * smooth(3, 7, kn);   // orza un po' in raffica
      twa += clamp((-heel - 1) * 1.2, 0, 10) * D + clamp((1.9 - s.u) * 7, 0, 12) * D;                       // buco: poggia un po'
      if (b.onPlane) twa += 6.5 * D; else if (this.plan) twa += 9 * D;                                      // per planare di bolina si poggia qualche grado
    } else if (g.mode === 'lasco') {
      const gen = b.hoist > .5; twa = g.twa || (gen ? dnTWA(kn) : 140 * D);
      if (gen) twa += clamp((heel - 5) * 1.7, -4, 26) * D - clamp((Math.abs(s.AWA) / D - 92) * .55, 0, 24) * D; // poggia in raffica, orza se rallenta
      if (gen && (b.onPlane || this.plan)) twa -= clamp((4.5 - s.u) * 9, 0, 11) * D;                       // vicino alla soglia orza per restare in planata
      twa = clamp(twa, 100 * D, 165 * D);
    } else { twa = g.twa; if (twa > 100 * D && b.hoist > .5) twa += clamp((heel - 6) * 1.7, 0, 25) * D; else twa -= clamp((heel - 12) * 1, 0, 14) * D; }
    if (g.hold) twa = 58 * D;
    let want = wrap(s.twd - side * twa);
    // cambio di lato richiesto dalla tattica: e' una manovra
    if (side !== (Math.sign(s.TWA) || 1) && this.manT > 1.5) {
      const up = Math.abs(s.TWA) < 95 * D && twa < 100 * D; this.man = { type: up ? 'virata' : 'strambata', ph: 0, t: 0, from: Math.sign(s.TWA) || 1 };
      this.say('timoniere', up ? 'Viro!' : 'Strambo!', 1); return;
    }
    const e = wrap(want - s.psi) + this.nz.st * .008, kv = clamp(3.6 / Math.max(1, Math.abs(s.u)), .45, 2.0);
    this.I = clamp(this.I + e * dt * .5, -.22, .22);
    const lim = (Math.abs(e) > .5 ? .38 : .26) * clamp(5 / Math.max(3, s.u), .4, 1);
    c.rud = clamp((1.25 * e - .62 * s.r + this.I) * kv, -lim, lim) * (s.u < -.15 ? -1 : 1);
  }
  manoeuvre(dt, s, c, kn, heel) {
    const b = this.b, m = this.man, dirW = m.from; m.t += dt; // dirW: +1 vento da dritta
    const now = Math.sign(s.TWA) || 1, crossed = now !== m.from;
    if (m.type === 'virata') {
      if (m.ph === 0) { // chiama, il prodiere rientra, un filo di velocita'
        const e = wrap(s.twd - dirW * upTWA(kn) * 1.0 - s.psi); c.rud = clamp((1.1 * e - .6 * s.r) * 1.1, -.2, .2);
        if (m.t > .5 && (b.trap < .25 || m.t > 1.7)) { m.ph = 1; m.t = 0; }
      } else if (m.ph === 1) {
        c.rud = clamp(dirW * lerp(.12, this.tk ?? .64, clamp(m.t / .8, 0, 1)), -.7, .7); // vento da dritta: accosta a dritta
        if (crossed && Math.abs(s.TWA) > 24 * D) { m.ph = 2; m.t = 0; this.I = 0; }
        if (m.t > 5.5) { m.ph = 3; m.t = 0; }                  // rimasto in prua al vento
      } else if (m.ph === 2) {
        const w = wrap(s.twd + dirW * (upTWA(kn) + 7 * D) - s.psi); c.rud = clamp((1.3 * w - .75 * s.r) * 1.3, -.6, .6);
        if (m.t > 1.0 && Math.abs(w) < .2) { this.goal.side = -m.from; this.man = null; this.manT = 0; } else if (m.t > 6) { this.goal.side = now; this.man = null; this.manT = 0; }
      } else { // indietro: timone alla rovescia finche' la prua non cade
        const to = crossed ? -dirW : dirW; c.rud = (b.u < -.05 ? 1 : -1) * to * .5;
        if (Math.abs(s.TWA) > 42 * D) { this.goal.side = now; this.man = null; this.manT = 0; }
      }
    } else {
      const v = clamp(4.2 / Math.max(2, s.u), .35, 1.2);
      if (m.ph === 0) { const w = wrap(s.twd - dirW * 163 * D - s.psi); c.rud = clamp((1.2 * w - .7 * s.r) * v, -.3 * v, .3 * v);
        if (m.t > .8 && b.trap < .1 && Math.abs(s.TWA) > 153 * D && Math.abs(heel) < 13) { m.ph = 1; m.t = 0; } if (m.t > 9) { m.ph = 1; m.t = 0; } }
      else if (m.ph === 1) { // attraversa la poppa, poi tieni la prua larga finche' il boma non e' passato
        const w = wrap(s.twd + dirW * 169 * D - s.psi); c.rud = clamp((1.5 * w - .9 * s.r) * v, -.34 * v, .34 * v);
        if (crossed && Math.sign(b.boom) === dirW && Math.abs(b.boom) > .25) { m.ph = 2; m.t = 0; } if (m.t > 5) { m.ph = 2; m.t = 0; } }
      else { const w = wrap(s.twd + dirW * lerp(166, 146, clamp((m.t - .6) / 2.2, 0, 1)) * D - s.psi); c.rud = clamp((1.3 * w - 1.0 * s.r) * v, -.34 * v, .34 * v);
        if (m.t > 2.2) { this.goal.side = -m.from; this.man = null; this.manT = 0; this.I = 0; } }
    }
    if (s.u < 0 && m.ph === 1) c.rud *= -1;
  }

  // --- pesi ---------------------------------------------------------------
  bodies(dt, s, c) {
    const b = this.b, k = this.k, kn = this.twsF / KN, m = P.mMan * G, w = Math.sign(s.TWA) || 1, gen = b.hoist > .3;
    let tgt = gen ? 3 : kn < 7 ? 6 : 4; const tacking = this.turning === 'virata', gybing = this.turning === 'strambata';
    if (tacking || gybing) tgt = 0;
    const pt = -w * tgt * D, hull = -Math.sign(pt) * 220 * G * .44 * Math.tanh(Math.abs(pt) / D / 15) + 371 * Math.sin(pt);
    let K = this.kF;
    if (tacking) { // in virata si passa quando la prua attraversa il vento, anticipando un poco
      const ahead = s.TWA - s.r * (.42 + k.delay); if (Math.sign(ahead) !== w || Math.abs(ahead) < 5 * D) K = w * lerp(150, 420, clamp((kn - 5) / 9, 0, 1)); else K *= .6; }
    if (gybing) { const ahead = wrap(s.TWA - s.r * (.35 + k.delay)); if (Math.sign(ahead) !== w) K = w * 260; }
    // Di bolina si decide dai nodi che si sentono in faccia: pesi fuori per la potenza disponibile, la randa rifinisce.
    // Alle portanti si segue lo sbandamento che c'e'.
    const upw = Math.abs(s.TWA) < 100 * D && !gen, q = .5 * 1.225 * s.AWS * s.AWS, ca = Math.cos(s.AWA) + .3 * Math.abs(Math.sin(s.AWA));
    let pot = upw ? q * 46 * Math.max(0, ca) / m - .5 : -(this.kF * w) / m - .3; const raw = pot; pot = clamp(pot, -.6, 2.9);
    this.over = (this.over || 0) + ((upw ? clamp(raw - 2.75, 0, 3) : 0) - (this.over || 0)) * Math.min(1, dt / .5);
    this.pot = this.pot === undefined ? pot : this.pot + (pot - this.pot) * Math.min(1, dt / (.35 * (k.slow || 1))); const heel = -s.phi * w / D;
    let Y;
    if (tacking || gybing) Y = clamp(-(K + hull) / m, -1.7, 1.7); else Y = upw && !this.goal.hold ? w * Math.min(this.pot, -(this.kF + hull) * w / m + lerp(1.85, .35, smooth(7, 20, Math.abs(heel - tgt) + .45 * Math.abs(s.p) / D))) : -(this.kF + hull) / m;
    const run = !gen && !tacking && !gybing && Math.abs(s.TWA) > 112 * D; // in poppa senza gennaker si smorza il rollio, non lo si insegue
    if (run) Y = clamp(Y, -.7, .9) - k.gain * (.9 * (s.phi - pt) + 1.15 * s.p) - this.nz.h * .02; else
    Y -= k.gain * ((heel < -2 ? 3.4 : 2.1) * (s.phi - pt) + (this.kd ?? 1.7) * s.p) - this.nz.h * .02;
    if (tacking || gybing) this.lvl *= 1 - dt; else this.lvl = clamp(this.lvl - (s.phi - pt) * dt * .7, -.6, .6); Y += this.lvl;
    this.need = Y * w;                                        // >0 = serve peso sopravvento
    const nd = this.need;
    // chi decide il trapezio
    const crewAI = this.ctl.crewY, helmAI = this.ctl.helmY, holderHelmHuman = b.holder === 'helm' && !this.ctl.rud && !this.solo; // autoTrapHuman: in modalita' principiante trapCall e' gia' vero
    const settled = !this.turning && !this.man && this.upT > 1.5 && Math.abs(s.TWA) > 30 * D && Math.abs(s.TWA) < 158 * D;
    if (this.man || tacking || gybing) { this.trapWant = false; this.trapT = 0; }
    else { this.trapT += dt;
      const askOut = nd > 1.32 && settled && b.passT <= 0 && !b.genBusy && this.trapT > .9, askIn = nd < (b.trap > .5 ? .72 : .85);
      if (holderHelmHuman) { // decide il giocatore chiamando; il prodiere rientra da solo solo per non cadere
        if (this.trapCall === true && settled && !b.genBusy && !(nd < .55 && b.trap > 0)) this.trapWant = nd > .75 || (b.trap > .3 && nd > .55); else this.trapWant = false;
      } else if (askOut) this.trapWant = true; else if (askIn) { if (b.trap > .1 && this.trapWant && nd < .4) this.say('prodiere', 'Entro!', 5); this.trapWant = false; }
    }
    if (b.genBusy) this.trapWant = false;
    // ripartizione: ognuno guarda dov'e' l'altro
    const outPos = b.trap > .02 || (this.trapWant && b.trapPhase !== 'in');
    // in assetto nessuno insegue ogni oscillazione: ci si sposta solo se serve davvero, il resto lo fa il busto
    const quiet = !(tacking || gybing || this.man) && Math.abs(b.p) < .13, hold = (o, v, band) => (quiet && Math.abs(v - o) < band && Math.sign(v) === Math.sign(o) ? o : v);
    let hw, cw; // posizioni sopravvento desiderate
    const cNow = b.crewPos * w, hNow = b.helmY * w;
    if (crewAI) {
      const hh = helmAI ? clamp(nd > 1.85 ? nd - 1.8 : .55, .25, P.yCinghie) : hNow;
      cw = clamp(nd - hh, -.8, P.yTrap); if (this.trapWant && Math.abs(cw) < .86) cw = Math.max(cw, .86);
    } else cw = cNow;
    if (helmAI) { hw = clamp(nd - (crewAI ? (outPos || this.trapWant ? cNow : lerp(cNow, clamp(cw, -.8, .88), .5)) : cNow), tacking || gybing ? -P.yCinghie : -.75, P.yCinghie); c.helmY = hold(c.helmY, hw * w, .20); }
    if (crewAI) {
      const canTrap = this.trapWant && Math.sign(b.crewY || w) === w; c.trap = canTrap && (cw > .8 || b.trap > 0);
      if (b.trapPhase === 'in') c.crewY = hold(c.crewY, clamp(cw, -.88, .88) * w, .20);
      c.trapExt = clamp((cw - .85) / (P.yTrap - .85), .15, 1);
    }
    // il timoniere con la randa chiama il prodiere umano
    if (!crewAI && b.holder === 'helm' && this.ctl.rud) {
      if (settled && b.trapPhase === 'in' && nd > 1.45 && !b.genBusy) { this.say('timoniere', 'Trapezio!', 6); this.trapCall = true; }
      if (b.trap > .3 && nd < .6) { this.say('timoniere', 'Entra!', 3); this.trapCall = false; }
    }
  }

  // --- planata: pesi indietro e una pompata, quando ci sono vento, velocita' e barca piatta ---
  planata(dt, s, c) {
    const b = this.b; this.planT += dt; if (!this.ctl.aft) return; if (this.planOff > 0) { this.planOff -= dt; this.plan = false; c.aft = b.hoist > .5 && s.u > 2.8 ? .25 : 0; return; }
    const kn = this.twsF / KN, x = Math.abs(s.TWA) / D, gen = b.hoist > .5, heel = Math.abs(s.phi) / D, tack = this.turning === 'virata' || (this.man && this.man.type === 'virata');
    const pot = gen ? kn > 7.3 && x > 95 : x > 70 ? kn > 9.5 : kn > 14.3 && x < 66;
    if (tack || b.genBusy) this.plan = false; else if (b.onPlane) { this.plan = true; this.planT = 0; } else if (this.plan) { if (this.planT > 5) { this.plan = false; this.planT = 0; } }
    else if (pot && heel < 14 && s.u > 3.0 && this.planT > 3.5 / this.k.trim) { this.plan = true; this.planT = 0; this.say(this.ctl.rud ? 'timoniere' : 'prodiere', 'Planata!', 9); }
    c.aft = this.plan ? 1 : gen && s.u > 2.8 ? .25 : 0; if (this.plan && !b.onPlane && b.aft > .55 && heel < 13 && (s.u > 3.5 || this.planT > 1.5)) b.pump();
  }
  // --- vele ---------------------------------------------------------------
  trims(dt, s, c) {
    const b = this.b, k = this.k, a = this.adv, w = Math.sign(s.TWA) || 1, heel = -s.phi * w / D + this.nz.h * .4, hr = -s.p * w / D, gen = b.hoist > .5;
    const slow = (cur, want, rate) => cur + clamp(want - cur, -rate * dt, rate * dt);
    // randa: potenza finche' i pesi tengono, poi lasca
    const lever = (b.helmY + b.crewPos) * w, maxLev = P.yCinghie + (this.trapWant || b.trap > .1 ? P.yTrap : .88), res = clamp((maxLev - lever) / .9, 0, 1);
    const pwr = !gen && (b.onPlane || this.plan), hm = pwr ? Math.min(k.hmax + 3, 11) + 2 * res : k.hmax + (gen ? 2 : 0) + 3 * res, over = heel - hm;   // finche' c'e' peso da portare fuori si tiene, poi si lasca
    const kq = clamp(42 / Math.max(10, .6125 * s.AWS * s.AWS), .42, 1.25) * k.gain; // piu' vento, meno scotta serve
    this.ease = clamp(this.ease + (over > 0 ? over * .05 * kq : -(heel < hm - 2 ? .14 : .04)) * dt, 0, .8);
    let main = a.main - this.ease - (pwr ? .045 : .085) * (this.over || 0) * smooth(1.6, 2.7, lever) - clamp((over + clamp(hr - 4, 0, 30) * .30 * (1 - .6 * res)) * .018, -.05, .5) * kq + this.nz.tr * .012;
    let jib = a.jib;                                          // in virata: stringi la randa, lasca il fiocco (tutorial UK 29er)
    if (this.turning === 'virata') { const out = Math.sign(b.boom) !== w || Math.abs(s.TWA) > 20 * D; const past = s.r * w < 0; main = past ? (out ? .62 : .8) : heel > 13 ? .55 : heel > 9 ? .75 : .90; jib = past ? .85 : .5; }
    else if (this.man && this.man.type === 'virata') jib = .55;
    if (this.turning === 'strambata') main = Math.abs(s.TWA) > 165 * D && Math.sign(b.boom) === -w ? .55 : .30;  // recupera, poi lasca
    if (this.ctl.main) { const lateG = Math.abs(s.TWA) > 160 * D && Math.sign(b.boom) === w; c.boomPull = lateG ? w * -1 : 0; if (lateG) main = Math.max(main, .45); }
    if (Math.abs(s.TWA) > 112 * D && !gen && !this.turning && !this.man) main = clamp(a.main, .12, .5) + (heel < -6 ? .05 : 0); // niente gioco di scotta in poppa: alimenta il rollio
    if (this.goal.hold && this.ctl.rud) { main = 0; }
    else if (heel < -4 && Math.abs(s.TWA) < 112 * D) main = Math.max(main, a.main + .04);       // cade sopravvento: cazza
    if (this.ctl.main && b.passT <= 0) c.main = slow(c.main, clamp(main, 0, .97), (main < c.main ? 2.2 : .75) * k.trim ** .5);
    if (this.ctl.jib) c.jib = slow(c.jib, clamp((this.goal.hold && this.ctl.rud ? .1 : jib) + this.nz.tr * .02 - (heel > hm + 6 ? .2 : 0), 0, 1), .8 * k.trim);
    if (this.ctl.out) c.out = slow(c.out, a.out, .12); if (this.ctl.vang) c.vang = slow(c.vang, a.vang, .12);
    // gennaker: lasca finche' compare l'orecchia, poi recupera quel tanto che basta
    if (this.ctl.gen) {
this.genE = clamp(this.genE + ((s.curl > .30 ? 1.1 * (s.curl - .25) : 0) - this.genE * 1.6) * dt * k.trim, 0, .14);
      this.gF = this.gF === undefined ? a.gen : this.gF + (a.gen - this.gF) * Math.min(1, dt / (.12 / k.trim)); let g = this.gF + this.genE + this.nz.g * .015 / Math.max(.6, k.trim); if (s.cur1 > .6) g += .10;
      if (heel > 16) g -= .22; if (this.turning === 'strambata') g = .35; if (b.hoist < 1 && b.hoist > 0) g = Math.max(.2, a.gen);
      c.gen = slow(c.gen, clamp(g, 0, 1), .9 * k.trim);
    }
    // issata e ammainata
    if (this.ctl.hoist) {
      const x = Math.abs(s.TWA) / D, calm = !this.man && !this.turning && Math.abs(heel) < 14;
      if (this.hoistReq !== undefined) { this.hoistWant = this.hoistReq; }
      else if (this.autoHoist !== false) { this.hoistT = (x > 112 && x < 158 && calm && s.u > 1.5) ? this.hoistT + dt : 0; if (this.hoistT > 1.6 && !this.noGen) this.hoistWant = true; if (x < 82 || this.noGen) this.hoistWant = false; }
      if (this.hoistWant && b.holder === 'helm' && b.passT <= 0 && b.trapPhase === 'in' && x > 88) c.gen_up = true; if (!this.hoistWant) c.gen_up = false;
    }
    // il computer passa la randa da solo soltanto sul rivale, mai sulla barca del giocatore
    if (this.solo && b.passT <= 0 && !this.man && !this.turning) {
      if (this.holdMain !== false) { const x = Math.abs(s.TWA) / D;
        if (b.holder === 'crew' && (this.hoistWant || x > 100)) b.passMain(); else if (b.holder === 'helm' && this.goal.mode === 'bolina' && x < 62 && b.hoist < .01 && this.upT > 3 && this.manT > 3 && this.preferCrew !== false) b.passMain(); }
    }
  }
  // --- avvisi -------------------------------------------------------------
  watch(dt, s) {
    const b = this.b; this.wt = (this.wt || 0) + dt; if (this.wt < .4) return; this.wt = 0;
    const sp = Math.sin(b.psi), cp = Math.cos(b.psi); this.nextEv = this.field.next ? this.field.next(b.x, b.y, b.u * sp + b.v * cp, b.u * cp - b.v * sp, b.t) : null;
    const e = this.nextEv, who = this.ctl.rud ? 'timoniere' : 'prodiere'; if (e && e.eta < 4) this.say(who, e.kind === 'raffica' ? 'Raffica!' : 'Buco!', 7);
    const w = b.windSide, heel = -b.phi * w / D;
    if (this.solo || this.turning || b.t < 3) return; const helmH = !this.ctl.rud, mainH = (b.holder === 'helm') === helmH, up = Math.abs(b.TWA) < 100 * D, gen = b.hoist > .5; // H: comanda il giocatore
    if (heel > 22) this.say(who, gen ? (helmH ? (mainH ? 'Poggia e lasca!' : 'Poggia!') : 'Lasca il gennaker!') : mainH ? 'Lasca!' : helmH ? (up ? 'Orza!' : 'Poggia!') : 'Fuori il peso!', 4);
    else if (heel < -9) this.say(who, mainH && up ? 'Cazza!' : helmH ? (up ? 'Poggia!' : 'Orza!') : 'Rientra!', 4);
  }
}

// --- tattica di regata: bordi, layline, giri di boa ----------------------
export class Race {
  constructor(o = {}) {
    this.dir = (o.dir ?? 180) * D; this.laps = o.laps || 1; this.len = o.len || 360; this.low = 80; this.w = o.halfWidth || 32; this.cx = o.cx || 0; this.cy = o.cy || 0;
    this.up = [Math.sin(this.dir), Math.cos(this.dir)]; this.rt = [this.up[1], -this.up[0]]; // destra guardando il vento
    this.windMark = this.pt(this.len, 0); this.leeMark = this.pt(-this.low, 12); this.pin = this.pt(0, -this.w); this.com = this.pt(0, this.w);
  }
  pt(a, r) { return [this.cx + this.up[0] * a + this.rt[0] * r, this.cy + this.up[1] * a + this.rt[1] * r]; }
  ar(x, y) { const dx = x - this.cx, dy = y - this.cy; return [dx * this.up[0] + dy * this.up[1], dx * this.rt[0] + dy * this.rt[1]]; }
  entrant(b) { return { b, leg: 'via', lap: 1, pa: null, time: 0, done: false, ocs: false, wp: 0 }; }
  legName(e) { return { via: 'Partenza', bolina: 'Boa di bolina', poppa: 'Boa di poppa', arrivo: 'Arrivo', fine: 'Arrivato' }[e.leg]; }
  target(e) { return e.leg === 'bolina' ? this.windMark : e.leg === 'poppa' ? this.leeMark : this.pt(0, 0); }
  // clock: secondi dalla partenza (negativi prima del via)
  update(e, clock) {
    const [a, r] = this.ar(e.b.x, e.b.y), q = e.pa; e.pa = [a, r]; if (!q || e.done) return null;
    const crossUp = q[0] < 0 && a >= 0 && Math.abs(r) < this.w;
    if (e.leg === 'via') {
      if (clock < 0) { if (crossUp) { e.ocs = true; } if (q[0] >= 0 && a < 0) e.ocs = false; }
      else if (e.ocs) { if (a < 0) { e.ocs = false; return 'ripulita'; } }
      else if (crossUp) { e.leg = 'bolina'; e.wp = 0; return 'partito'; } else if (q[0] < 0 && a >= 0) return 'fuori';
    } else if (e.leg === 'bolina') { // boa a sinistra: passa sopra la boa da destra a sinistra
      if (a > this.len && a < this.len + 90 && q[1] > 0 && r <= 0) { e.leg = 'poppa'; e.wp = 0; return 'boa'; }
      if (q[0] < this.len + 22 && a >= this.len + 22) return 'nongirata';
    } else if (e.leg === 'poppa') {   // passa sotto la boa da sinistra a destra
      if (a < -this.low && a > -this.low - 90 && q[1] < 12 && r >= 12) { e.wp = 0; if (e.lap < this.laps) { e.lap++; e.leg = 'bolina'; return 'boa'; } e.leg = 'arrivo'; return 'boa'; }
      if (q[0] > -this.low - 22 && a <= -this.low - 22) return 'nongirata';
    } else if (e.leg === 'arrivo') { if (crossUp) { e.leg = 'fine'; e.done = true; e.time = clock; return 'arrivo'; } if (q[0] < 0 && a >= 0) return 'mancato'; }
    return null;
  }
  // imposta la meta del computer
  steer(e, ai, clock, other) {
    const b = e.b, g = ai.goal, [a, r] = this.ar(b.x, b.y), kn = (ai.twsF || b.w.tws) / KN, up = upTWA(kn), side = Math.sign(b.TWA) || 1; g.hold = false; g.twa = null;
    if (b.mode !== 'sail' || ai.man) return;
    let A; // punto da raggiungere, in (a, r)
    if (e.leg === 'fine') { g.mode = 'bolina'; ai.noGen = true; return; }
    if (e.leg === 'via') {
      ai.noGen = true; g.mode = 'bolina'; const dist = Math.max(0, -a) / Math.cos(up), t = dist / 2.3 + 2.0 + (ai.lateStart || 0);
      if (clock < -t && a < -8) { g.hold = true; return; }
      if (e.ocs && clock > 0) { g.mode = 'lasco'; g.twa = 130 * D; return; }
      if (r < -this.w + 7 && side > 0) g.side = -1; else if (r > this.w - 7 && side < 0) g.side = 1; return;
    }
    if (e.leg === 'bolina') A = e.wp === 0 ? [this.len + 5, 7] : [this.len + 8, -14]; else if (e.leg === 'poppa') A = e.wp === 0 ? [-this.low + 4, 3] : [-this.low - 9, 22]; else A = [6, 0];
    if (e.leg === 'bolina' && e.wp === 0 && a > this.len + 1 && r < 16 && r > 0) e.wp = 1; if (e.leg === 'bolina' && e.wp === 1 && a < this.len - 8) e.wp = 0;
    if (e.leg === 'poppa' && e.wp === 0 && a < -this.low + 7 && r < 11) e.wp = 1;
    const da = A[0] - a, dr = A[1] - r, dist = Math.hypot(da, dr);
    // angolo della meta rispetto al vento medio; positivo = vento da dritta (la meta e' a sinistra)
    const shift = wrap(b.w.twd - this.dir), T = wrap(Math.atan2(-dr, da) + shift * .8), aT = Math.abs(T), sT = Math.sign(T) || 1;
    ai.noGen = !(e.leg === 'poppa' && e.wp === 0 && dist > 62 + b.u * 3) || (e.leg === 'poppa' && a < -this.low + 20);
    if (e.wp === 1) { g.side = sT; g.mode = 'libero'; g.twa = clamp(aT, up, 160 * D); if (g.twa <= up + .03) { g.mode = 'bolina'; g.twa = null; } if (sT !== side && aT > 150 * D) g.side = sT; return; }
    if (aT < 95 * D && (e.leg !== 'poppa')) {
      g.mode = 'bolina'; const lay = up + 4.5 * D;
      if (sT === side) { if (aT > lay + 1 * D) { g.twa = aT; if (aT > up + 12 * D) g.mode = 'libero'; } g.side = side; }  // si arriva: punta alla boa
      if (aT <= lay || sT !== side) {
        g.side = side; const other = sT !== side && aT > lay, wide = Math.abs(r) > 150 && Math.sign(r) === -side && Math.sign(dr) === side, shifty = shift * side < -7 * D && ai.manT > 18 && dist > 90;
        if (ai.manT > 4 && b.u > 1.6 && (other || wide || shifty)) g.side = -side;
      }
    } else {
      const dn = b.hoist > .5 ? dnTWA(kn) : 138 * D; g.mode = 'lasco';
      const lay = dn - 5 * D;
      if (sT === side && aT < lay) { g.mode = 'libero'; g.twa = Math.max(aT, 80 * D); g.side = side; }
      else { g.side = side; if (sT !== side && aT < lay + 2 * D && ai.manT > 5) g.side = -side; else if (Math.abs(r) > 140 && Math.sign(r) === -side && ai.manT > 8) g.side = -side; }
    }
    if (other && Math.hypot(other.x - b.x, other.y - b.y) < 9 && g.mode !== 'lasco') { const br = wrap(Math.atan2(other.x - b.x, other.y - b.y) - b.psi); if (Math.abs(br) < 1.2) { g.mode = 'libero'; g.twa = clamp(Math.abs(b.TWA) + .25, up, 2.4); } }
  }
}
