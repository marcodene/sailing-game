import { Boat, DT, D, WindField, Waves, KN, lee } from './lib.mjs'; import { Computer, Race } from '../js/ai.js'; import { PRESETS } from '../js/wind.js';
export function race({ kn = 12, seed = 1, skill = 'buono', prefer = true, never = false, cfg = {}, laps = 1, log = false, max = 700 }) {
  const c = { mean: kn, gust: .28, gustFreq: .5, lull: .28, lullFreq: .4, shift: 6, waves: .5, ...cfg }, w = new WindField(c, seed), wv = new Waves(c, seed), R = new Race({ laps });
  const [x, y] = R.pt(-34, 12), b = new Boat({ x, y, psi: (180 - 55) * D, u: .6 }); b.TWA = 55 * D; b.holder = prefer && !never ? 'crew' : 'helm'; b.cmd.main = b.sMain = 0; b.inAttesa?.(kn * KN);
  const ai = new Computer(b, w, { skill, seed: seed * 77 + 5, solo: !never }); ai.preferCrew = prefer; const e = R.entrant(b); let clock = -20, n = 0, res = { legs: [], tacks: 0, gybes: 0, heel: 0, passes: 0, minH: 0, maxH: 0 };
  while (!e.done && clock < max) {
    if (n % 12 === 0) { const ev = R.update(e, clock); if (ev) { res.legs.push([ev, +clock.toFixed(0)]); if (log) console.log('  ', clock.toFixed(0), ev, e.leg); } R.steer(e, ai, clock); }
    ai.step(DT); b.step(DT, w, wv); clock += DT; n++;
    if (b.mode === 'capsized' && !b.righting && b.capT > 2) b.startRighting();
    for (const v of b.ev) { if (v[0] === 'capsize') { (res.caps ||= []).push(`${clock.toFixed(0)}s ${e.leg}: ${v[1].txt}`); if (log) console.log('  ', clock.toFixed(0), v[1].txt); } if (v[0] === 'passed') res.passes++; } b.ev.length = 0;
    for (const k of ai.calls) { if (k.id === 'Viro!') res.tacks++; if (k.id === 'Strambo!') res.gybes++; } ai.calls.length = 0;
    if (b.mode === 'sail') { res.minH = Math.min(res.minH, lee(b)); res.maxH = Math.max(res.maxH, lee(b)); }
    if (log && n % 1200 === 0) { const [a, r] = R.ar(b.x, b.y); console.log(clock.toFixed(0), e.leg, 'a', a.toFixed(0), 'r', r.toFixed(0), 'twa', (b.TWA / D).toFixed(0), 'kn', b.speedKn.toFixed(1), 'tws', (b.w.tws / KN).toFixed(0), 'heel', lee(b).toFixed(0), 'gen', b.hoist.toFixed(1), b.holder, ai.goal.mode, ai.goal.side, ai.man ? ai.man.type : '', b.mode); }
  }
  res.done = e.done; res.time = e.time; res.caps ||= []; return res;
}
if (process.argv[1].endsWith('race.mjs')) {
  if (process.argv[2] === 'log') { console.log(race({ kn: +process.argv[3], seed: +process.argv[4], log: true, skill: process.argv[5] || 'buono' })); }
  else { let tot = 0, fin = 0, caps = 0; for (const skill of ['buono', 'esperto', 'principiante']) for (const kn of [8, 12, 16]) for (const [prefer, never, nm] of [[true, false, 'prodiere'], [false, false, 'timoniere']]) { const rs = [1, 2, 3, 4, 5].map(seed => race({ kn, seed, prefer, never, skill })); const f = rs.filter(r => r.done), c = rs.reduce((a, r) => a + r.caps.length, 0); if (skill !== 'principiante') { tot += 5; fin += f.length; caps += c; }
      console.log(`${skill.padEnd(12)} ${kn} nodi, randa di bolina al ${nm.padEnd(9)}: arrivi ${f.length}/5, tempi ${rs.map(r => r.done ? r.time.toFixed(0) : 'NO').join(' ')}, scuffie ${c}, virate ${rs.map(r => r.tacks).join('/')}, strambate ${rs.map(r => r.gybes).join('/')}, passaggi ${rs[0].passes}`); if (process.argv[2] === 'v') rs.forEach(r => r.caps.forEach(x => console.log('      ', x))); }
    console.log(`TOTALE buono+esperto: ${fin}/${tot} arrivi, ${(caps / tot).toFixed(2)} scuffie a regata`); process.exitCode = fin === tot && caps / tot < .5 ? 0 : 1; }
}
