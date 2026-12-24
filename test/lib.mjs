import { Boat, DT, advice, DEG as D } from '../js/physics.js';
import { ScriptWind, WindField, Waves, KN, clamp, wrap } from '../js/wind.js';
export { Boat, DT, advice, D, ScriptWind, WindField, Waves, KN, clamp, wrap };
// sbandamento verso sottovento in gradi
export const lee = b => b.heelLee / D;
export function run(b, field, secs, ctl, waves) { const n = Math.round(secs / DT); for (let i = 0; i < n; i++) { if (ctl) ctl(b, i * DT); b.step(DT, field, waves); if (b.stop) break; } return b; }
// tiene la rotta con le sole vele e i pesi: randa per orzare, fiocco al contrario, barca sbandata un filo dalla parte giusta
export function pilotaVele(b, twa, o = {}) {
  const q = [], a = {}; let I = 0, m0 = null; return () => { const w = b.windSide; q.push([Math.abs(b.TWA), b.r * w]); const [t, rv] = q.length > 24 ? q.shift() : q[0], e = (t - twa * D) / D; advice(b, a); m0 = m0 === null ? a.main * .8 : m0 + (a.main * .8 - m0) * DT / 4; I = clamp(I + e * DT * .02, -.6, .6); const v = clamp(e * (o.kp ?? .035) - rv / D * (o.kd ?? .030) + I, -1, 1); // v > 0: serve orzare
    b.cmd.main = clamp(m0 + v * .45 - Math.max(0, b.heelLee / D - 14) * .02, 0, 1); b.cmd.jib = clamp(.8 - v * .5, .1, 1); b.cmd.rud = 0; return clamp(3 + v * 7, -4, 10); }; } // restituisce lo sbandamento che vorrebbe, gradi sottovento
// una partita con la pala rotta, come dopo un urto, e la barca gia' in equilibrio al traverso: da qui si guida con vele e pesi
export function senzaPala(s) {
  const b = s.b, x = b.x, y = b.y, w = { ...b.w }, fermo = { sample: (X, Y, t, o) => Object.assign(o, w) }; b.noRud = true; b.mode = 'sail'; b.phi = b.p = b.r = 0; b.psi = wrap(b.w.twd - 70 * D); b.TWA = 70 * D; b.u = 2.6; b.boom = -.6 * b.windSide; b.helmY = b.crewY = .3 * b.windSide; b.trap = 0; b.trapPhase = 'in'; const c = pilotaVele(b, 70); s.sync();
  for (let i = 0; i < 16 / DT; i++) { s.ai.sbT = c(); s.ai.step(DT); b.step(DT, fermo); if (b.mode !== 'sail') break; } Object.assign(b, { x, y, t: s.t, dist: 0 }); b.hist.length = b.ev.length = 0; s.ai.calls.length = 0; s.ai.callT = {}; s.sbT = clamp(s.ai.sbT, -2, 6); return s;
}
