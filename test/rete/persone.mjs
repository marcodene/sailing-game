// Persone finte per le prove in rete: guardano la loro pagina con gli occhi di un Computer, ma comandano solo con i tasti e i cursori del loro posto, come chi gioca davvero.
import { Computer } from '../../js/ai.js'; import { Boat, P, DEG as D } from '../../js/physics.js'; import { clamp, lerp, smooth } from '../../js/wind.js';
const niente = { value: () => false }, segno = (d, z) => (Math.abs(d) > z ? Math.sign(d) : 0);
export class Finta {
  // o: { fiocco: regola anche il fiocco a mano, pronta: secondi per rispondere }
  constructor(S, seme = 7, o = {}) {
    this.S = S; this.o = { pronta: .35, ...o }; const b = this.b = Object.create(S.b, { cmd: { value: new Boat().cmd, writable: true }, pump: niente, passMain: niente, startGatto: niente, startRighting: niente }); Object.assign(b.cmd, { main: S.b.sMain, jib: S.b.sJib });
    const a = this.a = new Computer(b, S.field, { skill: 'buono', seed: seme }); a.compagno = true; a.lateStart = -1; const h = S.role === 'timoniere'; for (const k in a.ctl) a.ctl[k] = false; Object.assign(a.ctl, h ? { rud: true, helmY: true, main: true } : { crewY: true, jib: true, gen: true, main: true, hoist: true }); this.e = h ? S.me : { ...S.me }; this.t = 0; this.k = {}; this.chiesta = 0; if (S.comp) { const f = S.comp.sente.bind(S.comp); S.comp.sente = c => { f(c); if (c === 'chiede') this.chiesta = this.t + this.o.pronta; (this.voci ||= []).push(c); }; }
  }
  // una volta ogni tanto, come un dito
  ogni(k, s) { if (this.t < (this.k[k] || 0)) return false; this.k[k] = this.t + s; return true; }
  comanda(dt) {
    const S = this.S, b = S.b, a = this.a, q = this.b.cmd, c = b.cmd, i = {}; this.t += dt; if (b.mode !== 'sail') { if (b.capT > 1.5 && !b.wantR && this.ogni('r', 1)) S.righting(); for (let n = 0; n < 2; n++) a.step(1 / 120); return i; }
    const h = S.role === 'timoniere'; if (!h) { if (this.e.leg !== S.me.leg || this.e.lap !== S.me.lap) this.e.wp = 0; Object.assign(this.e, { leg: S.me.leg, lap: S.me.lap, pen: S.me.pen }); } if (this.ogni('meta', .1)) this.o.regia ? this.o.regia(a, S, this) : S.race.steer(this.e, a, S.clock, S.flotta.vicini(S.io)); for (let n = Math.max(1, Math.round(dt * 120)); n > 0; n--) a.step(1 / 120); a.calls.length = 0;
    const va = a.pas || a.dopo > 0 && a.lato > 0, X = va ? a.corpi.X : q.helmY, Y = va ? a.corpi.Y : q.crewY; // in virata e in strambata il comando e' un passetto alla volta: il dito guarda dove si vuole arrivare
    if (h) {
      const mx = lerp(.66, .36, smooth(3.2, 8, Math.abs(b.u))); i.rudAbs = clamp(q.rud / mx, -1, 1); if (Math.abs(i.rudAbs) < .04) i.rudAbs = .04 * (Math.sign(i.rudAbs) || 1); i.body = segno(X - b.helmY, this.k.b ? .06 : .16); this.k.b = i.body; if (b.holder === 'helm') i.sheet = segno(q.main - c.main, .05);
      if (this.chiesta && this.t > this.chiesta) { this.chiesta = 0; if (S.meHolds) S.pass(); } return i;
    }
    if (q.trap !== c.trap && this.ogni('trap', .5)) S.trapKey(); if (b.trapPhase === 'in' && !c.trap) { i.body = segno(Y - b.crewY, this.k.b ? .05 : .16); this.k.b = i.body; } else if (b.trapPhase === 'in' && Math.abs(c.crewY) < .8) i.body = b.windSide; /* si e' fermato prima del bordo: insiste */ else if (b.trapPhase === 'out' && c.trap) i.body = segno(q.trapExt - b.trap, .12) * (Math.sign(b.crewY) || 1);
    if (this.o.fiocco && b.hoist < .5) i.jib = segno(q.jib - c.jib, .05); if (b.hoist > .5) i.sheet = segno(q.gen - c.gen, .04); else if (b.holder === 'crew') i.sheet = segno(q.main - c.main, .05);
    const vuole = a.hoistWant && S.me.leg === 'poppa' && Math.abs(b.TWA) > 95 * D; if (vuole !== c.gen_up && b.passT <= 0) { if (vuole && b.holder === 'crew') { if (this.ogni('pass', 1.6)) S.pass(); } else if (this.ogni('hoist', 1.2)) S.hoistKey(); } else if (!vuole && b.hoist < .01 && b.holder === 'helm' && Math.abs(b.TWA) < 65 * D && this.ogni('pass', 3)) S.pass();
    return i;
  }
}
