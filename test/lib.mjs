import { Boat, DT, advice, DEG as D } from '../js/physics.js';
import { ScriptWind, WindField, Waves, KN, clamp, wrap } from '../js/wind.js';
export { Boat, DT, advice, D, ScriptWind, WindField, Waves, KN, clamp, wrap };
// sbandamento verso sottovento in gradi
export const lee = b => b.heelLee / D;
export function run(b, field, secs, ctl, waves) { const n = Math.round(secs / DT); for (let i = 0; i < n; i++) { if (ctl) ctl(b, i * DT); b.step(DT, field, waves); if (b.stop) break; } return b; }
