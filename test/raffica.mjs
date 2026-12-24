// Una raffica secca di bolina: che cosa succede se nessuno fa niente, se si orza, se si lasca. node test/raffica.mjs [kn] [+%]
import { Boat, DT, D, ScriptWind, KN, lee, clamp, wrap } from './lib.mjs'; import { Computer } from '../js/ai.js'; import { advice } from '../js/physics.js';
export function raffica({ kn = 13, su = .35, che = 'niente', T = 34, log = false, holder = 'helm', dur = 9, react = .8, crewAI = true }) {
  const t0 = 18, f = t => kn * (1 + su * clamp((t - t0) / 1.6, 0, 1) * clamp((t0 + dur - t) / 2.5, 0, 1)), w = new ScriptWind(f), twa = 47, b = new Boat({ psi: (180 - twa) * D, u: 3 }); b.TWA = twa * D; b.holder = holder; b.helmY = b.cmd.helmY = .7; b.crewY = b.cmd.crewY = .8;
  const ai = new Computer(b, w, { skill: 'buono', seed: 5, mate: true }); ai.goal = { mode: 'bolina', side: 1, twa: null, hold: false }; const r = { hmax: -99, umin: 99, cap: null, y0: 0, dy: 0 }; let psi0 = 0, main0 = 0, I = 0, q = null; const a = {};
  for (let i = 0; i < T / DT; i++) { const t = i * DT; ai.step(DT); if (t < t0) { psi0 += (b.psi - psi0) * .01; main0 += (b.sMain - main0) * .01; if (i < 9) { psi0 = b.psi; main0 = b.sMain; } }
    if (t >= t0 && b.mode === 'sail') { if (!q) q = { y: b.y, x: b.x, u: b.speedKn, h: lee(b) }; const on = t > t0 + react && t < t0 + dur;
      // timone: tiene la prua; se 'orza' sale di 7 gradi in raffica
      const tgt = psi0 + (che === 'orza' && on ? 8 * D * Math.sign(b.TWA) : 0), e = wrap(tgt - b.psi); I = clamp(I + e * DT * .5, -.2, .2); b.cmd.rud = clamp(1.2 * e - .65 * b.r + I, -.35, .35);
      if (che !== 'computer') { b.cmd.main = che === 'lasca' && on ? main0 - .30 : main0; b.cmd.helmY = .7 * b.windSide; if (!crewAI) { b.cmd.crewY = .8 * b.windSide; } } }
    b.step(DT, w, null); for (const v of b.ev) if (v[0] === 'capsize') r.cap = (t - t0).toFixed(1); b.ev.length = 0; ai.calls.length = 0;
    if (t >= t0 && t < t0 + dur + 3 && b.mode === 'sail') { r.hmax = Math.max(r.hmax, lee(b)); r.umin = Math.min(r.umin, b.speedKn); r.dy = b.y - q.y; r.lee = Math.max(r.lee || 0, Math.abs(Math.atan2(b.v, b.u)) / D); r.twaMin = Math.min(r.twaMin ?? 99, Math.abs(b.TWA) / D); }
    if (log && i % 60 === 0 && t > t0 - 1) console.log((t - t0).toFixed(1).padStart(5), 'tws', (b.w.tws / KN).toFixed(1), 'twa', (b.TWA / D).toFixed(0), 'awa', (b.AWA / D).toFixed(0), 'kn', b.speedKn.toFixed(1), 'heel', lee(b).toFixed(0), 'helm', b.helmY.toFixed(2), 'crew', b.crewPos.toFixed(2), 'main', b.sMain.toFixed(2), 'rud', (b.rud / D).toFixed(0), 'scarroccio', (Math.atan2(b.v, b.u) / D).toFixed(1), b.mode); }
  return { ...r, prima: q };
}
if (process.argv[1].endsWith('raffica.mjs')) { const L = process.argv[4]; if (L) raffica({ kn: +process.argv[2], su: +process.argv[3] / 100, che: L, log: true }); else
  for (const [kn, su] of [[10, .35], [13, .25], [13, .4], [16, .3], [16, .45]]) for (const che of ['niente', 'orza', 'lasca', 'computer']) { const r = raffica({ kn, su, che }); console.log(`${kn} nodi +${Math.round(su * 100)}%`, che.padEnd(9), 'sband.max', r.hmax.toFixed(0).padStart(3), ' nodi', r.prima.u.toFixed(1), '->', r.umin.toFixed(1), ' scarroccio max', r.lee.toFixed(0), ' metri al vento', r.dy.toFixed(0).padStart(3), ' TWA min', r.twaMin.toFixed(0), r.cap ? `SCUFFIA dopo ${r.cap}s` : ''); } }
