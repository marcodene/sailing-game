// Il 49er nel gioco: due al trapezio, la barca scelta, da soli, in due, in rete, nel nastro. Senza browser. Come va la barca in se' (velocita', scafo): test/classe.test.mjs e test/velocita.mjs
//   node test/due_trapezi.test.mjs [parola]     con una parola: solo i gruppi che la contengono
import { Boat, DT, DEG as D } from '../js/physics.js'; import { ScriptWind, WindField, Waves, PRESETS, KN } from '../js/wind.js'; import { scheda, BARCHE, SCHEDE } from '../js/barche/tutte.js'; import { Session } from '../js/session.js'; import { Registro } from '../js/registro.js';
let ok = 0, ko = 0; const t = (n, c, x = '') => { console.log(`${c ? '  ok  ' : '  FAIL'} ${n}${x !== '' ? '  →  ' + x : ''}`); c ? ok++ : ko++; }, f = (x, n = 1) => x.toFixed(n), solo = process.argv[2]; const gruppo = async (nome, fai) => { if (solo && !nome.includes(solo)) return; console.log('— ' + nome + ' —'); await fai(); };
const S49 = scheda('49er'), barca = (id, twa, u = 3) => { const b = new Boat({ scheda: scheda(id), psi: (180 - twa) * D, u }); b.TWA = twa * D; b.dn.on = false; b.boom = -.2 * Math.sign(twa); return b; };

await gruppo('quale barca', () => {
  t('la tabella: 29er e 49er; un nome che non c\'e\' e\' un 29er', BARCHE.join() === '29er,49er' && BARCHE.every(k => scheda(k).id === k && SCHEDE[k] === scheda(k)) && ['boh', undefined, null, 'constructor', ''].every(k => scheda(k).id === '29er'));
  const di = o => { const S = new Session({ mode: 'regata', rivali: 3, seed: 4, wind: PRESETS.medio, ...o }); return [S.o.barca, ...S.flotta.tutti.map(q => q.b.scheda.id)].join(); };
  t('tutte le barche di una partita sono della classe scelta', di({ barca: '49er' }) === '49er,49er,49er,49er,49er' && di({}) === '29er,29er,29er,29er,29er' && di({ barca: 'boh' }) === di({}));
  t('le sfide restano col 29er', new Session({ barca: '49er', sfida: 'slalom', role: 'timoniere', wind: PRESETS.medio }).b.scheda.id === '29er');
});

await gruppo('il timoniere al trapezio', () => {
  for (const lato of [1, -1]) {
    const b = barca('49er', 45 * lato), w = new ScriptWind(() => 10), ev = [], L = []; let salto = 0, y0 = b.helmPos; for (let i = 0; i < 12 / DT; i++) { const s = i * DT, c = b.cmd; c.helmY = lato * (s < 1 ? .5 : 1.42); c.trapH = s > 2 && s < 7; c.trapExtH = s > 5 ? .5 : 1; c.rud = .3 * b.r; c.main = .3; b.phi = b.p = 0; b.step(DT, w); for (const e of b.ev) if (/H$/.test(e[0])) ev.push(e[0]); b.ev.length = 0; salto = Math.max(salto, Math.abs(b.helmPos - y0) / DT); y0 = b.helmPos; if (Math.abs(s - 4) < DT / 2) L.push(b.trapH, b.helmPos * lato, b.trapPhaseH); if (Math.abs(s - 6.9) < DT / 2) L.push(b.trapH); }
    t(`mure ${lato > 0 ? 'a dritta' : 'a sinistra'}: si aggancia, esce, si raccoglie, rientra, si sgancia`, ev.join() === 'hookH,trapoutH,trapinH' && L[0] === 1 && Math.abs(L[1] - S49.yTrapH) < 1e-9 && L[2] === 'out' && Math.abs(L[3] - .5) < .01 && b.trapH === 0 && b.trapPhaseH === 'in' && b.helmPos === b.helmY, `${ev.join(' ')}; fuori a ${f(L[1], 2)} m, al massimo ${f(salto)} m al secondo`); t('senza salti', salto < 2); }
  { const b = barca('49er', 45); b.cmd.helmY = .5; b.cmd.trapH = true; for (let i = 0; i < 3 / DT; i++) b.step(DT, new ScriptWind(() => 8)); t('da dentro la barca non si aggancia: prima ci si siede sull\'ala', b.trapPhaseH === 'in' && b.trapH === 0); }
  { const b = barca('29er', 45), w = new ScriptWind(() => 12); let mai = true; for (let i = 0; i < 6 / DT; i++) { b.cmd.helmY = 1.05; b.cmd.trapH = true; b.step(DT, w); if (b.trapH || b.trapPhaseH !== 'in' || b.helmPos !== b.helmY || b.ev.some(e => /H$/.test(e[0]))) mai = false; b.ev.length = 0; } t('sul 29er il timoniere resta alle cinghie, anche se glielo si comanda', mai); }
  { const q = (hy, th) => { const b = barca('49er', 90, 0); b.helmY = b.cmd.helmY = hy; b.trapH = th; b.trapPhaseH = th ? 'out' : 'in'; b.cmd.trapH = !!th; b.step(DT, new ScriptWind(() => .01)); return b.q.crew; }, a = q(1.38, 0), c = q(1.38, 1), v = S49.mMan * 9.81 * (S49.yTrapH - 1.38); t('appeso raddrizza per quanto e\' piu\' fuori', Math.abs(c - a - v) < v * .02, `${f(a, 0)} -> ${f(c, 0)} N m, dal conto ${f(v, 0)} in piu'`); }
});

await gruppo('nel nastro', async () => {
  const gira = async id => { const S = new Session({ mode: 'libera', barca: id, seed: 3, wind: PRESETS.medio }), R = new Registro(), V = []; R.nuovo(S); const b = S.b; for (let i = 0; i < 14 / DT; i++) { S.step(DT, {}); S.ev.length = 0; if (id === '49er') { b.cmd.trapH = i > 2 / DT && i < 9 / DT; if (b.cmd.trapH && b.trapPhaseH === 'in') { b.helmY = b.windSide * 1.38; b.trapPhaseH = 'hook'; b.trapTH = .3; } } if (i % 48 === 0) V.push([b.t, b.trapH, b.trapPhaseH, b.x]); } R.chiudi(); return [R, V]; };
  for (const id of BARCHE) { const [R, V] = await gira(id), u = await R.scrivi(), L = await Registro.leggi(u); let male = 0, fuori = 0; for (const N of [R, L]) { const B = Registro.nuova(N.classe); if (B.scheda.id !== id) male += 100; for (const [x, h, p, X] of V) { if (x < N.da || x > N.a) continue; N.metti(0, x, B, { leg: '' }); fuori = Math.max(fuori, B.trapH); if (Math.abs(B.trapH - h) > .02 || Math.abs(B.x - X) > .05 || B.trapH > .1 && p === 'out' && B.trapPhaseH !== 'out') male++; } } t(`${id}: la barca giusta, il trapezio del timoniere, anche riletto da un file`, !male && (id === '29er') === (fuori === 0), `fuori al massimo ${f(fuori, 2)}`); }
  { const S = new Session({ mode: 'libera', seed: 3, wind: PRESETS.medio }), R = new Registro(); R.nuovo(S); for (let i = 0; i < 3 / DT; i++) { S.step(DT, {}); S.ev.length = 0; } delete R.testo.barca; t('un nastro di prima, che non dice la barca, e\' un 29er', R.classe === '29er'); }
});

console.log(`\n${ok} giuste, ${ko} sbagliate`); process.exit(ko ? 1 : 0);
