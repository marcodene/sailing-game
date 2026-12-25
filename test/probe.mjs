import { Boat, DT, advice, D, ScriptWind, KN, clamp, run, lee } from './lib.mjs'; import { Meglio } from '../js/regola.js';
// timoniere semplice: tiene un TWA; pesi ideali; ricerca stazionaria
export function steady({ kn, twa, trap = true, main = null, gen = false, plan = false, hike = 1, flat = null, T = 40, out, vang, jib, sg = null }) {
  const b = new Boat({ psi: (180 - twa) * D, u: 3 }); const w = new ScriptWind(() => kn); b.TWA = twa * D;
  b.helmY = 0; b.crewY = .8; b.holder = gen ? 'helm' : 'crew'; if (gen) { b.hoist = 1; b.cmd.gen_up = true; b.genSide = -1; b.curl = [0, 0, 0]; }
  let I = 0, a = {}; const M = new Meglio(); const acc = { n: 0, u: 0, h: 0, r: 0, l: 0, aw: 0, hy: 0, m: 0, tr: 0, s: 0 , rm:0}; let maxH = 0;
  run(b, w, T, (b, t) => {
    const e = (twa * D - b.TWA); // vento da dritta: per poggiare accosto a sinistra
    b.cmd.rud = clamp(-(e) * 1.8 - b.r * 1.0 - I * .6, -.5, .5); I = clamp(I + e * DT, -.4, .4);
    advice(b, a); const m = M.step(b, DT); b.cmd.out = out ?? m.out; b.cmd.vang = vang ?? m.vang; b.cmd.cun = m.cun; b.cmd.jib = jib ?? a.jib; b.cmd.gen = sg ?? a.gen;
    if (plan) { b.cmd.aft = 1; if (b.aft > .5) b.pump(); } const h = lee(b), hd = -b.p / D;
    // pesi: controllo dell'assetto
    let want = (h - (gen ? 3 : 4)) * .09 + hd * .03; b.W = clamp((b.W ?? .5) + want * DT * 1.2, -1, 2); 
    const tot = clamp(b.W + want, -.8, 2);
    if (trap) { b.cmd.trap = tot > (b.trap > .5 ? .3 : .75); b.cmd.trapExt = clamp((tot - .75) / .6, .1, 1); b.cmd.crewY = clamp(tot, -.6, 1) > .5 ? .85 : tot; b.cmd.helmY = tot > 1.2 ? clamp((tot - 1.2) * 1.4, 0, 1.05) : clamp(tot * .6 - .1, -.8, .6); }
    else { b.cmd.crewY = clamp(tot, -.8, .85); b.cmd.helmY = clamp(tot, -.8, 1.05); }
    if (main != null) b.cmd.main = main; else { // regola la randa per lo sbandamento
      const sat = !trap || tot > 1.6; b.E = clamp((b.E ?? 0) + (sat ? (h - (flat ?? 9)) : -2) * DT * .02, 0, 1); b.cmd.main = clamp((gen ? a.main : m.fermo) - b.E - (sat ? clamp((h - (flat ?? 9)) * .015, -.05, .3) : 0) - 0, 0, 1); }
    maxH = Math.max(maxH, h); if (b.mode !== 'sail') b.stop = 1;
    if (t > T * .6) { acc.n++; acc.u += b.speedKn; acc.h += h; acc.r += b.rud / D; acc.l += b.lee / D; acc.aw += Math.abs(b.AWA) / D; acc.hy += b.helmY + b.crewPos; acc.m += b.sMain; acc.tr += b.trap; acc.s += b.sGen; acc.pl = (acc.pl || 0) + b.plane; acc.psh = (acc.psh || 0) + b.push; acc.nd = (acc.nd || 0) + b.pl.need; }
  });
  for (const k in acc) if (k !== 'n') acc[k] = +(acc[k] / acc.n).toFixed(2); return { ...acc, cap: b.mode !== 'sail' ? b.t.toFixed(1) + 's ' + b.cause.id : '', maxH: +maxH.toFixed(0), curl: b.curl.map(x => +x.toFixed(2)).join(), vmg: +(acc.u * Math.cos(twa * D)).toFixed(2), sh: +b.shade.toFixed(2) };
}
if (process.argv[1].endsWith('probe.mjs')) {
  console.log('UPWIND'); for (const kn of [6, 8, 10, 12, 15, 18]) for (const twa of [40, 44, 48]) { const r = steady({ kn, twa }); console.log(kn, twa, JSON.stringify(r)); }
  console.log('REACH/DOWN no gen'); for (const twa of [90, 120, 150]) console.log(twa, JSON.stringify(steady({ kn: 12, twa })));
  console.log('GEN'); for (const kn of [8, 12, 15, 18]) for (const twa of [120, 130, 140, 150]) console.log(kn, twa, JSON.stringify(steady({ kn, twa, gen: true })));
}
