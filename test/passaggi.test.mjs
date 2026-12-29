// Virate e strambate: ogni corpo attraversa la barca una volta sola, e il corpo disegnato sta dove la fisica mette il peso.
// node test/passaggi.test.mjs        (circa un minuto)
import { DT, D, WindField, Waves, clamp } from './lib.mjs'; import { rig } from './aiprobe.mjs'; import { PRESETS } from '../js/wind.js'; import { Session } from '../js/session.js'; import { Scena, barca } from './finta.mjs';
let ok = 0, bad = 0; const T = (nome, si, info = '') => { si ? ok++ : bad++; console.log((si ? '  ok   ' : '  FAIL ') + nome + (info !== '' ? '  →  ' + info : '')); }, media = a => a.reduce((p, q) => p + q, 0) / a.length;

// Conta i passaggi nei quindici secondi dopo il comando. Quindici centimetri oltre il centro: meno di cosi' e' solo stare seduti in mezzo
function conta(b, passo, secs = 15) {
  const w = b.windSide, y = () => [b.crewY * w, b.helmY * w], lato = y().map(v => (v > 0 ? 1 : -1)), n = [0, 0], c0 = b.capsizes;
  for (let i = 0; i < secs / DT && b.capsizes === c0; i++) { passo(i * DT); y().forEach((v, k) => { if (Math.sign(v) !== lato[k] && Math.abs(v) > .15) { n[k]++; lato[k] = Math.sign(v); } }); }
  return { pro: n[0], tim: n[1], cap: b.capsizes > c0, fatta: b.windSide !== w };
}
const vento = (mean, seed) => new WindField({ ...PRESETS.medio, mean, gust: .15, gustFreq: .35, lull: .15, lullFreq: .3, shift: 5 }, seed);
const dillo = R => `prodiere ${R.map(r => r.pro).join('')}, timoniere ${R.map(r => r.tim).join('')}${R.some(r => r.cap) ? ', scuffie ' + R.filter(r => r.cap).length : ''}`, bene = R => R.every(r => r.fatta && !r.cap && r.pro <= 1 && r.tim <= 1);

console.log('Il computer porta la barca: passaggi di ciascuno, una cifra a prova');
for (const [tipo, gen, twa, kns] of [['virata', false, 45, [6, 10, 14, 18]], ['strambata', true, 135, [8, 12, 16]], ['strambata', false, 142, [11]]]) for (const kn of kns) {
  const R = [1, 2, 3, 4].map(seed => { const r = rig({ wind: vento(kn, seed), waves: new Waves({ mean: kn, waves: .5 }, seed, 180), twa: seed % 2 ? twa : -twa, gen, u: gen ? 4 : 3, seed, holder: tipo === 'virata' && seed % 2 ? 'crew' : 'helm' }); r.go(12); r.ai.request(tipo); return conta(r.b, () => { r.ai.step(DT); r.b.step(DT, r.wind, r.waves); }); });
  T(`${tipo}${tipo === 'strambata' ? (gen ? ' col gennaker' : ' senza gennaker') : ''}, ${kn} nodi`, bene(R), dillo(R));
}

console.log('Al timone c’è una persona, da tastiera');
// tiene la rotta a colpetti, vedendo la barca con tre decimi di ritardo
const tasti = twa => { const q = []; let su = 0, giu = 0, dir = 0; return b => { q.push(b.TWA - b.r * .45); const v = q.length > 36 ? q.shift() : q[0], e = Math.abs(v) - twa * D, w = Math.sign(v) || 1; if (su > 0) { su -= DT; if (su <= 0) giu = .55; } else if (giu > 0) giu -= DT; else if (Math.abs(e) > 5 * D) { dir = Math.sign(e) * w; su = clamp(Math.abs(e) / D * .026, .13, 1.2); } return { rud: su > 0 ? dir : 0 }; }; };
for (const [tipo, gen, kns] of [['virata', false, [9, 14]], ['strambata', true, [9, 13]], ['strambata', false, [13]]]) for (const kn of kns) {
  const R = [1, 2, 3, 4, 5, 6].map(seed => { const giu = tipo === 'strambata', s = new Session({ role: 'timoniere', holder: giu || seed % 2 ? 'helm' : 'crew', start: giu ? 'lasco' : undefined, gen, wind: { ...PRESETS.medio, mean: kn, gust: .12, lull: .12 }, seed }), b = s.b, prima = tasti(giu ? 134 : 46), poi = tasti(giu ? 142 : 48); if (!gen) s.ai.noGen = true; for (let i = 0; i < 16 / DT; i++) s.step(DT, prima(b)); const w = b.windSide; let gira = true;
    return conta(b, () => { if (gira && (giu ? b.TWA * w < 0 && Math.abs(b.TWA) < 178 * D && b.boom * w > .1 : b.TWA * w < -30 * D)) gira = false; s.step(DT, gira ? { rud: giu ? (Math.abs(b.r) < .35 ? -w : 0) : w } : poi(b)); }); });
  T(`${tipo}${tipo === 'strambata' ? (gen ? ' col gennaker' : ' senza gennaker') : ''}, ${kn} nodi: di solito uno a testa`, R.every(r => r.cap || r.fatta && r.tim <= 1) && R.filter(r => r.cap).length <= (gen && kn > 12 ? 1 : 0) && media(R.filter(r => !r.cap).map(r => r.pro)) <= 1.8, dillo(R)); // col gennaker a tredici nodi chi stramba a colpi di tastiera ogni tanto scuffia
}

for (const ID of ['29er', '49er']) { if (ID !== '29er') await barca(ID); console.log(`Corpo e peso assieme, ${ID}`);
for (const [n, o, che] of [['virata, 13 nodi', { holder: 'crew', wind: { mean: 13 } }, 'virata'], ['strambata col gennaker, 13 nodi', { holder: 'helm', wind: { mean: 13 }, start: 'lasco', gen: true }, 'strambata']]) {
  const Q = []; for (const seed of [1, 2]) { const s = new Scena({ barca: ID, help: 'normale', role: 'prodiere', ...o, wind: { ...o.wind, gust: .2, gustFreq: .3, lull: .2, lullFreq: .3, shift: 3, waves: .45 }, seed }), S = s.S, P = s.m.people; for (let i = 0; i < 12 * 60; i++) s.passo(1 / 60, {}); S.ai.request(che);
    let dentro = 0, dentroH = 1; for (let i = 0; i < 9 * 60; i++) { s.passo(1 / 60, {}); const b = S.b; dentro = b.trap > 0 || b.trapPhase !== 'in' ? 0 : dentro + 1 / 60; dentroH = b.trapH > 0 || (b.trapPhaseH || 'in') !== 'in' ? 0 : dentroH + 1 / 60; if (dentroH > .4) Q.push(Math.abs(P.helm.hip.z - b.helmY)); if (dentro > .4) Q.push(Math.abs(P.crew.hip.z - b.crewY)); } }
  Q.sort((x, y) => x - y); const q = p => Q[Math.floor((Q.length - 1) * p)] * 100; T(`${n}: il bacino resta sul suo peso`, q(.95) < (ID === '29er' ? 9 : 15) && q(1) < (ID === '29er' ? 16 : 25), `di solito ${q(.5).toFixed(0)} cm, quasi sempre sotto ${q(.95).toFixed(0)}, al massimo ${q(1).toFixed(0)}`); // da un'ala all'altra sono due metri e mezzo, nello stesso tempo: ci si alza col peso gia' partito
} }
console.log(`\n${ok} superati, ${bad} falliti`); process.exit(bad ? 1 : 0);
