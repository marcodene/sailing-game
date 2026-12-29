import { Boat, DT, D, ScriptWind, WindField, Waves, KN, run, lee } from './lib.mjs';
import { Computer } from '../js/ai.js';
import { PRESETS } from '../js/wind.js';
export function rig({ wind, twa = 45, holder = 'crew', skill = 'buono', gen = false, waves, u = 3, seed = 7, solo = false, scheda }) {
  const b = new Boat({ psi: (180 - twa) * D, u, ...(scheda && { scheda }) }); b.holder = holder; b.TWA = twa * D; if (gen) { b.hoist = 1; b.cmd.gen_up = true; b.holder = 'helm'; b.curl = [0, 0, 0]; } const wS = Math.sign(twa) || 1; b.helmY = b.cmd.helmY = .7 * wS; b.crewY = b.cmd.crewY = (gen ? .85 : .5) * wS; b.boom = -wS * (Math.abs(twa) > 100 ? 50 : 8) * D; // il boma parte gia' sottovento: pesa, e lasciato andare dal centro darebbe un colpo
  const ai = new Computer(b, wind, { skill, seed, solo }); ai.goal = { mode: Math.abs(twa) > 100 ? 'lasco' : 'bolina', side: Math.sign(twa), twa: null, hold: false }; if (gen) ai.hoistWant = true;
  return { b, ai, wind, waves, go(T, f) { const n = Math.round(T / DT); for (let i = 0; i < n; i++) { ai.step(DT); if (f) f(b, i * DT, ai); b.step(DT, wind, waves); } return this; } };
}
if (process.argv[1]?.endsWith('aiprobe.mjs')) {
  const log = (T, r) => { let nx = 0; r.go(T, (b, t) => { if (t >= nx) { nx += 1; console.log(t.toFixed(0).padStart(3), 'tws', (b.w.tws / KN).toFixed(1), 'twa', (b.TWA / D).toFixed(0), 'awa', (b.AWA / D).toFixed(0), 'kn', b.speedKn.toFixed(1), 'heel', lee(b).toFixed(1), 'hy', b.helmY.toFixed(2), 'cy', b.crewPos.toFixed(2), 'trap', b.trap.toFixed(1), 'main', b.sMain.toFixed(2), 'jib', b.sJib.toFixed(2), 'gen', b.hoist.toFixed(1), b.sGen.toFixed(2), 'curl', b.curl[2].toFixed(2), 'boom', (b.boom / D).toFixed(0), 'rud', (b.rud / D).toFixed(0), 'need', r.ai.need.toFixed(2), r.ai.man ? r.ai.man.type + r.ai.man.ph : '', b.mode === 'sail' ? '' : b.mode + ' ' + b.cause.txt); } }); };
  const what = process.argv[2], kn = +process.argv[3] || 12;
  if (what === 'up') log(25, rig({ wind: new ScriptWind(() => kn) }));
  if (what === 'gen') log(25, rig({ wind: new ScriptWind(() => kn), twa: 135, gen: true, u: 4 }));
  if (what === 'tack') { const r = rig({ wind: new ScriptWind(() => kn) }); r.go(12); r.ai.request('virata'); log(16, r); }
  if (what === 'gybe') { const r = rig({ wind: new ScriptWind(() => kn), twa: 135, gen: true, u: 4 }); r.go(15); r.ai.request('strambata'); log(16, r); }
}
