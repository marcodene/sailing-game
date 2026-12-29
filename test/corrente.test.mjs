// La corrente: la prova che la fisica e' giusta, poi quello che ci fanno i marinai. node test/corrente.test.mjs   Una parola fa correre un gruppo solo: fisica
import { Boat, DT, DEG as D } from '../js/physics.js'; import { WindField, Waves, PRESETS, KN, wrap } from '../js/wind.js'; import { Computer } from '../js/ai.js'; import { Uniforme, corrente, sullAcqua } from '../js/corrente.js'; import { S49 } from '../js/barche/49er.js'; import { cadeInMare } from '../js/inacqua.js'; import { alMondo } from '../js/cavo.js';
let ok = 0, bad = 0; const T = (nome, si, info = '') => { si ? ok++ : bad++; console.log((si ? '  ok   ' : '  FAIL ') + nome + '  →  ' + info); }, f1 = x => x.toFixed(1), solo = process.argv[2], gruppo = (n, titolo, f) => { if (solo && solo !== n) return; console.log(titolo); f(); };
const getta = (b, chi, x = 1.6) => { const p = alMondo(b, chi === 'crew' ? -.8 : -1.4, x * b.windSide, .2), sp = Math.sin(b.psi), cp = Math.cos(b.psi); cadeInMare(b, chi, p[0], p[1], b.u * sp * .8, b.u * cp * .8); };

// Una barca col suo marinaio. kn: vento vero; C: corrente o null; vista: chi guarda va alla deriva con l'acqua e non sa che corre
function barca({ S, twa, gen, w, W, seme = 3 }) {
  const b = new Boat({ psi: (180 - twa) * D, u: gen ? 5 : 3, ...(S && { scheda: S }) }); b.TWA = twa * D; b.holder = gen ? 'helm' : 'crew'; if (gen) { b.hoist = 1; b.cmd.gen_up = true; b.curl = b.curl.map(() => 0); } b.helmY = b.cmd.helmY = .7; b.crewY = b.cmd.crewY = .5; b.boom = -(twa > 100 ? 50 : 8) * D;
  const ai = new Computer(b, w, { skill: 'buono', seed: seme * 77 + 5, solo: true }); ai.goal = { mode: twa > 110 ? 'lasco' : 'bolina', side: 1, twa: null, hold: false }; if (gen) ai.hoistWant = true;
  return { b, ai, passo(i, f) { ai.step(DT); f?.(b, i, ai); b.step(DT, w, W); if (b.mode === 'capsized' && !b.righting && b.capT > 2) b.startRighting(); } };
}
// La stessa barca due volte: in un'acqua che corre, vista da riva, e nell'acqua ferma vista da chi va alla deriva con la prima. Devono essere la stessa, cifra per cifra. dove: prima e' da riva
function gemelle({ S, twa, gen, kn, onde, cfg = {}, U, secondi, fatti }) {
  const c = { ...PRESETS.medio, mean: kn, waves: onde, ...cfg }, C = new Uniforme(...U), w1 = new WindField(c, 3); w1.corrente = C; const o = {}, w2 = { cfg: c, sample(x, y, t, q) { w1.sample(x + U[0] * t, y + U[1] * t, t, o); q.tws = o.tws; q.twd = o.twd; q.g = o.g; q.turn = o.turn; return q; }, next: (x, y, vx, vy, t, h) => w1.next(x + U[0] * t, y + U[1] * t, vx, vy, t, h) };
  const A = barca({ S, twa, gen, w: w1, W: new Waves(c, 3).porta(C, ...U) }), B = barca({ S, twa, gen, w: w2, W: new Waves(c, 3) }), R = { dx: 0, dpsi: 0, dphi: 0, du: 0, caps: 0, dist: 0, uomo: 0, filo: 0 };
  for (let i = 0; i < secondi * 120; i++) { A.passo(i, fatti); B.passo(i, fatti); const a = A.b, b = B.b, t = a.t; R.dx = Math.max(R.dx, Math.hypot(a.x - U[0] * t - b.x, a.y - U[1] * t - b.y)); R.dpsi = Math.max(R.dpsi, Math.abs(wrap(a.psi - b.psi))); R.dphi = Math.max(R.dphi, Math.abs(wrap(a.phi - b.phi))); R.du = Math.max(R.du, Math.abs(a.u - b.u)); for (const k of ['helm', 'crew']) { const p = a.uomo[k], q = b.uomo[k]; if (!p !== !q) R.uomo = 99; else if (p) R.uomo = Math.max(R.uomo, Math.hypot(p.x - U[0] * t - q.x, p.y - U[1] * t - q.y)); } if (a.cavo && b.cavo) R.filo++; a.ev.length = b.ev.length = 0; }
  R.caps = A.b.capsizes; R.fondo = Math.hypot(A.b.x, A.b.y); R.acqua = Math.hypot(B.b.x, B.b.y); return R;
}
gruppo('fisica', 'La stessa barca, vista da riva e da chi va alla deriva con l\'acqua', () => {
  const nodi = (a, b) => [a * KN, b * KN], prova = (nome, o, lim = 1e-6) => { const R = gemelle(o); T(nome, R.dx < lim && R.dpsi < lim && R.dphi < lim && R.du < lim, `dopo ${o.secondi} s: ${R.dx.toExponential(1)} m, ${(R.dpsi / D).toExponential(1)} gradi di rotta, ${(R.dphi / D).toExponential(1)} di sbandamento; ${Math.round(R.fondo)} m sul fondo, ${Math.round(R.acqua)} nell'acqua${R.caps ? ', scuffie ' + R.caps : ''}${R.uomo ? ', chi nuota ' + R.uomo.toExponential(1) + ' m' : ''}${R.filo ? ', sul filo ' + f1(R.filo * DT) + ' s' : ''}`); return R; };
  prova('29er di bolina, acqua piatta, corrente di 2,5 nodi contro', { twa: 45, kn: 12, onde: 0, U: nodi(.4, 2.5), secondi: 120 });
  prova('29er di bolina con le onde, corrente a favore', { twa: 45, kn: 14, onde: .5, U: nodi(-.6, -2.8), secondi: 120 });
  prova('29er col gennaker sulle onde, corrente di traverso', { twa: 135, gen: true, kn: 14, onde: .5, U: nodi(2.2, -.7), secondi: 120 });
  prova('49er di bolina con le onde', { S: S49, twa: 45, kn: 14, onde: .5, U: nodi(-.6, -2.8), secondi: 120 });
  prova('49er col gennaker', { S: S49, twa: 135, gen: true, kn: 15, onde: .5, U: nodi(.3, 3), secondi: 90 });
  prova('onda lunga dell\'oceano', { twa: 135, kn: 14, onde: .5, cfg: { onda: 3, ogni: 12 }, U: nodi(1, -2.5), secondi: 90 });
  prova('uno cade in acqua, si torna a prenderlo', { twa: 45, kn: 12, onde: .5, U: nodi(.8, -2.4), secondi: 150, fatti: (b, i) => { if (i === 20 * 120 && b.mode === 'sail') getta(b, 'crew'); } });
  prova('scuffia e raddrizzamento', { twa: 45, kn: 13, onde: .4, U: nodi(-1, 2), secondi: 60, fatti: (b, i) => { b.extK = i > 15 * 120 && i < 18 * 120 ? -2600 * b.windSide : 0; } });
});
gruppo('fisica', 'Alla deriva', () => {
  // vento vero uguale alla corrente: sull'acqua non c'e' un filo d'aria, la barca e' un tappo
  { const U = [1.1, -.7], C = new Uniforme(...U), b = new Boat({ u: 0 }), w = { corrente: C, sample(x, y, t, o) { C.in(x, y, t, o); o.tws = Math.hypot(...U); o.twd = Math.atan2(-U[0], -U[1]); o.g = 0; return sullAcqua(o); } }; b.cmd.main = b.sMain = 0; const z = new Boat({ u: 0 }), nulla = { sample(x, y, t, o) { o.tws = o.twd = o.g = 0; return o; } }; z.cmd.main = z.sMain = 0; for (let i = 0; i < 120 * 60; i++) { b.step(DT, w, null); z.step(DT, nulla, null); } T('barca ferma, vento che va con l\'acqua: va dove va l\'acqua', Math.hypot(b.x - U[0] * 60 - z.x, b.y - U[1] * 60 - z.y) < 1e-3 && Math.hypot(z.x, z.y) < .1 && b.w.tws < 1e-9, `${b.x.toFixed(3)} ${b.y.toFixed(3)} m in un minuto, l'acqua ${(U[0] * 60).toFixed(1)} ${(U[1] * 60).toFixed(1)}; vento sull'acqua ${b.w.tws.toExponential(0)} m/s`); }
  // in un'acqua che gira e cambia da un posto all'altro la barca ferma segue la strada dell'acqua
  { const C = corrente('sanfrancisco', 'calante'), b = new Boat({ x: 900, y: 300, u: 0 }), o = {}, w = { corrente: C, sample(x, y, t, q) { C.in(x, y, t, q); q.tws = Math.hypot(q.cx, q.cy); q.twd = Math.atan2(-q.cx, -q.cy); q.g = 0; return sullAcqua(q); } }; let x = 900, y = 300; b.cmd.main = b.sMain = 0; for (let i = 0; i < 120 * 300; i++) { b.step(DT, w, null); C.in(x, y, i * DT, o); const X = x + o.cx * DT / 2, Y = y + o.cy * DT / 2; C.in(X, Y, (i + .5) * DT, o); x += o.cx * DT; y += o.cy * DT; } T('nella corrente di San Francisco: cinque minuti dietro alla stessa goccia', Math.hypot(b.x - x, b.y - y) < 1, `la barca ha fatto ${Math.round(Math.hypot(b.x - 900, b.y - 300))} m, la goccia ${Math.round(Math.hypot(x - 900, y - 300))}, scarto ${Math.hypot(b.x - x, b.y - y).toFixed(2)} m`); }
});
console.log(`${ok} ok, ${bad} no`); process.exit(bad ? 1 : 0);
