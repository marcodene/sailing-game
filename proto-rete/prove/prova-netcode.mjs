// Quanto e' giusta la barca dell'altro sul mio schermo? Regate vere al computer, rete finta, senza browser.
// node prova-netcode.mjs [semi] [secondi]
import { Boat, DT, DEG as D } from '../../js/physics.js';
import { WindField, Waves, PRESETS, KN } from '../../js/wind.js';
import { Computer, Race } from '../../js/ai.js';
import { scrivi, leggi, BYTE } from '../messaggi.js';
import { Fantasma } from '../fantasma.js';
const SEMI = +(process.argv[2] || 3), SEC = +(process.argv[3] || 150), giro = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
const caso = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
// guida: 'computer' liscia; 'mani' = tastiera a colpi secchi: timone tutto da un lato, scotta e peso a caso, molto peggio di una persona vera; 'principiante' scuffia spesso
export function regata(kn, seme, sec = SEC, guida = 'computer') { // verita': posizione di ogni passo e stato completo ogni 2 passi
  const c = { ...PRESETS.medio, mean: kn }, w = new WindField(c, seme), wv = new Waves(c, seme), R = new Race({ len: 180 }), [x, y] = R.pt(-34, 12), b = new Boat({ x, y, psi: (180 - 55) * D, u: .6 }); b.TWA = 55 * D; b.holder = 'crew'; b.cmd.main = b.sMain = 0;
  const ai = new Computer(b, w, { skill: guida === 'principiante' ? 'principiante' : 'buono', seed: seme * 77 + 5, solo: true }), rr = caso(seme * 31 + 7), man = { t: 0, rud: 0, sc: null, pe: null }, e = R.entrant(b), n0 = -10 * 120, N = Math.round(sec / DT); b.t = n0 * DT; const P = new Float64Array(N * 5), M = new Map(), info = { caps: 0, virate: 0, strambate: 0, gen: 0, vmax: 0 };
  for (let i = 0; i < N; i++) { const passo = n0 + i; if (i % 12 === 0) { R.update(e, passo * DT); R.steer(e, ai, passo * DT); } P.set([b.x, b.y, b.psi, b.phi, b.mode === 'sail' ? 0 : 1], i * 5); if (i % 2 === 0) M.set(passo, scrivi(b, 0, passo));
    ai.step(DT); if (guida === 'mani' && b.mode === 'sail') { man.t -= DT; if (man.t < 0) { man.t = .15 + rr() * 1.6; const q = rr(); man.rud = q < .25 ? .5 : q < .5 ? -.5 : 0; man.sc = rr() < .3 ? rr() : null; man.pe = rr() < .3 ? rr() * 2 - 1 : null; if (man.rud) info.colpi = (info.colpi || 0) + 1; } if (man.rud) b.cmd.rud = man.rud; if (man.sc !== null) b.cmd.main = man.sc; if (man.pe !== null) { b.cmd.helmY = man.pe; b.cmd.crewY = man.pe * .8; } }
    b.step(DT, w, wv); if (b.mode === 'capsized' && !b.righting && b.capT > 2) b.startRighting(); for (const q of b.ev) if (q[0] === 'capsize') info.caps++; b.ev.length = 0; for (const k of ai.calls) { if (k.id === 'Viro!') info.virate++; if (k.id === 'Strambo!') info.strambate++; } ai.calls.length = 0; if (b.hoist > .9) info.gen++; info.vmax = Math.max(info.vmax, b.speedKn); }
  info.gen = Math.round(info.gen * DT); info.vmax = +info.vmax.toFixed(1); return { w, wv, P, M, n0, N, info };
}
// lat: millisecondi da chi guida a chi guarda. trasporto: 'udp' chi si perde e' perso; 'tcp' si ritrasmette e chi viene dopo aspetta in fila
export function rete(g, { hz, lat, perdita, trasporto, seme = 1 }) {
  const r = caso(seme * 7919 + hz * 13 + lat), ogni = Math.round(120 / hz / 2) * 2, L = lat * .12, out = []; let fila = -1e9;
  for (let i = 0; i < g.N; i += ogni) { const passo = g.n0 + i, j = Math.abs(r() + r() + r() - 1.5) * lat * .10; let t = passo + L + j * .12; if (r() < perdita) { if (trasporto === 'udp') continue; t += Math.max(200, lat * 1.5) * .12; } if (trasporto === 'tcp') { t = Math.max(t, fila); fila = t; } out.push({ a: t, s: leggi(g.M.get(passo)) }); }
  out.sort((p, q) => p.a - q.a); return out;
}
export function misura(g, msgs, modo, o = {}) {
  const F = new Fantasma(g.w, g.wv, modo, o), E = [], H = [], K = []; let q = 0, salto = 0, pos = null; const t0 = performance.now(); let n = 0;
  for (let i = 360; i < g.N; i += 2) { const ora = g.n0 + i; while (q < msgs.length && msgs[q].a <= ora) F.ricevi(msgs[q++].s, ora); if (F.passo === null) continue; const p = F.mostra(ora, 2 * DT), P = g.P, k = i * 5; if (i < 480) { pos = { ...p }; continue; }
    E.push(Math.hypot(p.x - P[k], p.y - P[k + 1])); H.push(Math.abs(giro(p.psi - P[k + 2])) / D); K.push(Math.abs(giro(p.phi - P[k + 3])) / D);
    const v = Math.hypot(P[k] - P[k - 10], P[k + 1] - P[k - 9]); salto = Math.max(salto, Math.abs(Math.hypot(p.x - pos.x, p.y - pos.y) - v)); pos = { ...p }; n++; }
  return { E, H, K, salto, us: (performance.now() - t0) * 1000 / n, passi: F.passi };
}
export const pct = (a, q) => { const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }, med = a => a.reduce((x, y) => x + y, 0) / a.length;
if (process.argv[1].endsWith('prova-netcode.mjs')) {
  for (const guida of (process.argv[4] || 'computer,mani,principiante').split(',')) { console.log('\n== guida: ' + guida); const G = []; for (const kn of [7, 11, 16]) for (let s = 1; s <= SEMI; s++) G.push(regata(kn, s, SEC, guida)); console.log(`${G.length} regate da ${SEC} s:`, G.map(g => `${g.info.virate}v ${g.info.strambate}s ${g.info.caps}scuffie gen${g.info.gen}s max${g.info.vmax}kn${g.info.colpi ? ' ' + g.info.colpi + 'colpi' : ''}`).join(' | '));
  const riga = (nome, cfg, modo, o) => { const E = [], H = [], K = []; let salto = 0, us = 0; for (const [i, g] of G.entries()) { const m = misura(g, rete(g, { ...cfg, seme: i + 1 }), modo, o); for (const v of m.E) E.push(v); for (const v of m.H) H.push(v); for (const v of m.K) K.push(v); salto = Math.max(salto, m.salto); us += m.us / G.length; } console.log(nome.padEnd(44), 'posizione m: media', med(E).toFixed(3), 'p95', pct(E, .95).toFixed(3), 'p99', pct(E, .99).toFixed(3), 'max', pct(E, 1).toFixed(2), '| prua gradi p95', pct(H, .95).toFixed(1), '| sbandamento p95', pct(K, .95).toFixed(1), '| salto max', salto.toFixed(3), '|', us.toFixed(0) + 'us'); };
  for (const lat of [40, 100, 200]) for (const [tr, p] of [['tcp', .02]]) { const cfg = { hz: 15, lat, perdita: p, trasporto: tr }, et = `${lat} ms ${tr} perdita ${p * 100}% 15 Hz `; for (const modo of ['fisica', 'rotta', 'attesa']) riga(et + modo, cfg, modo, { ritardo: Math.round((lat + 100) * .12) }); }
  for (const hz of [5, 10, 30]) riga(`100 ms tcp perdita 2% ${hz} Hz fisica`, { hz, lat: 100, perdita: .02, trasporto: 'tcp' }, 'fisica');
  }
  for (const hz of [5, 10, 15, 20, 30]) console.log(`${hz} Hz: ${hz * BYTE} byte/s di stato per barca`);
}
