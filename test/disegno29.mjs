// Il 29er disegnato e' lo stesso di prima, cifra per cifra: ossa dei due velisti, vele, cime, pezzi della barca e acqua toccata, in sedici scene. Come test/identica.mjs per la fisica.
// node test/disegno29.mjs            confronta con test/impronte_disegno.json e dice dove comincia a essere diverso
// node test/disegno29.mjs scrivi     rifa' le impronte (solo quando il disegno del 29er si cambia apposta)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createHash } from 'node:crypto';
import { Scena } from './finta.mjs'; import { Contatto } from '../js/contatto.js'; import { cadeInMare } from '../js/inacqua.js'; import { PRESETS } from '../js/wind.js';
const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'impronte_disegno.json'), D = Math.PI / 180, FR = 1 / 60, solo = process.argv.slice(2).filter(a => a !== 'scrivi');
const semina = () => { let s = 4711; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; }, aria = (kn, r = .2) => ({ mean: kn, gust: r, gustFreq: .3, lull: r, lullFreq: .3, shift: 3, waves: .45 });
const rotta = a => S => { const b = S.b, e = Math.abs(b.TWA - b.r * .5) - a * D; return { rud: Math.abs(e) > 4 * D ? Math.sign(e) * (Math.sign(b.TWA) || 1) : 0 }; };
// quello che si disegna in un fotogramma, in un numero solo
const LISTE = new Map(); function impronta(s, C) {
  const h = createHash('md5'), m = s.m, R = m.rig, b = s.S.b, met = a => h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)), num = (...v) => met(Float64Array.from(v.map(x => (Number.isFinite(x) ? x : -999))));
  m.root.updateMatrixWorld(true); met(Float64Array.from(m.root.matrixWorld.elements)); for (const k of ['helm', 'crew']) for (const o of m[k].bones) met(Float64Array.from(o.matrixWorld.elements));
  for (const S of [R.main, R.skirt, R.jib, R.gen]) { if (S.m.visible) met(S.p); h.update(S.m.visible ? '1' : '0'); } met(R.rb.p); met(m.ropes.p.subarray(0, m.ropes.i * (m.ropes.S + 1) * (m.ropes.K + 1) * 3)); num(m.ropes.i, R.slack.value, ...R.ten.value.toArray(), R.ear.value);
  m.root.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.visible) met(Float32Array.from(o.matrixWorld.elements)); }); num(...(m.mast.children[0].morphTargetInfluences || []));
  C.leggi(b, s.S.waves, m.as, (x, y) => s.corte(x, y, b.t)); const P = s.gente ||= [new Float64Array(45), new Float64Array(45)]; m.helm.punti(m.root.matrixWorld, P[0]); m.crew.punti(m.root.matrixWorld, P[1]); C.persone(P, FR, (x, y) => s.pelo(x, y)); for (const z of C.scafo) num(z.k, z.N, z.din, z.colpo, z.bx, z.by, z.bq); for (const z of C.vivi) num(z.k, z.N, z.colpo, z.x, z.y); num(C.peso, C.tonfo, C.tira);
  return h.digest('hex').slice(0, 12);
}
const SCENE = {
  'bolina, prodiere al trapezio': [{ role: 'timoniere', holder: 'crew', wind: aria(14), seed: 5 }, 14],
  'aria leggera': [{ role: 'timoniere', holder: 'helm', wind: aria(5), seed: 7 }, 10],
  'virata': [{ role: 'prodiere', holder: 'helm', start: 'bolina', gen: false, wind: aria(13), seed: 21 }, 12, S => S.ai.request('virata'), 8],
  'virata a 7 nodi': [{ role: 'prodiere', holder: 'crew', start: 'bolina', gen: false, wind: aria(7), seed: 3 }, 10, S => S.ai.request('virata'), 8],
  'strambata col gennaker': [{ role: 'prodiere', holder: 'helm', start: 'lasco', gen: true, wind: aria(13), seed: 21 }, 12, S => S.ai.request('strambata'), 9],
  'issata': [{ role: 'prodiere', holder: 'helm', start: 'lasco', gen: false, wind: aria(12), seed: 21 }, 8, S => S.hoistKey(), 8],
  'ammainata': [{ role: 'prodiere', holder: 'helm', start: 'lasco', gen: true, wind: aria(12), seed: 21 }, 8, S => S.hoistKey(), 6],
  'uscita e rientro': [{ role: 'prodiere', holder: 'helm', start: 'bolina', gen: false, wind: aria(13), seed: 5 }, 8, S => S.trapKey(), 8, S => S.trapKey()],
  'passaggio della randa': [{ role: 'timoniere', holder: 'helm', start: 'bolina', gen: false, wind: aria(10), seed: 5 }, 8, S => S.pass(), 4],
  'prodiere a prua e farfalla': [{ role: 'prodiere', holder: 'helm', start: 'lasco', gen: false, wind: aria(8), seed: 5 }, 6, S => { S.touch('aft', true); S.b.cmd.aftC = -2; }, 6],
  'scuffia sottovento e raddrizzata': [{ role: 'timoniere', holder: 'crew', start: 'bolina', gen: false, wind: { ...aria(13, .1), shift: 2, waves: .4 }, seed: 3, a: 60, K: -1700 }, 8, null, 50],
  'scuffia col gennaker': [{ role: 'timoniere', holder: 'helm', start: 'lasco', gen: true, wind: { ...aria(13, .1), shift: 2, waves: .4 }, seed: 3, a: 138, K: -1700 }, 8, null, 60],
  'passo del gatto': [{ role: 'prodiere', holder: 'crew', start: 'bolina', gen: false, wind: { ...aria(13, .1), shift: 2, waves: .4 }, seed: 3, a: 60, K: -1500, gatto: 1 }, 8, null, 30],
  'fuori bordo': [{ role: 'timoniere', holder: 'helm', start: 'bolina', gen: false, wind: aria(9), seed: 5, mare: 'helm' }, 8, null, 30],
  'albero e bompresso rotti': [{ role: 'timoniere', holder: 'crew', start: 'lasco', gen: true, wind: aria(12), seed: 5 }, 8, S => { const Q = S.b.dn; Q.palo = 1; Q.ver++; Q.albero = 1; Q.latoA = 1; }, 8],
  'onde giganti': [{ role: 'prodiere', holder: 'helm', wind: PRESETS.nazare, seed: 5 }, 14],
};
const prima = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {}, ora = {}; let bad = 0;
for (const [nome, [o, sec, via, dopo, poi]] of Object.entries(SCENE)) {
  if (solo.length && !solo.some(q => nome.includes(q))) continue; semina(); const s = new Scena({ help: 'normale', ...o }), S = s.S, C = new Contatto(), va = o.a ? rotta(o.a) : () => ({}), L = []; let n = 0, giu = false, fatto = !o.gatto; const segna = () => { if (n++ % 6 === 0) L.push(impronta(s, C)); };
  for (let i = 0; i < sec * 60; i++) { s.passo(FR, va); segna(); } if (via) via(S); if (o.mare) { const b = S.b, x = Math.sin(b.psi), y = Math.cos(b.psi), l = 1.5 * b.windSide; cadeInMare(b, o.mare, b.x - 1.2 * x + l * y, b.y - 1.2 * y - l * x, b.u * x * .8, b.u * y * .8); }
  for (let i = 0; i < (dopo || 0) * 60; i++) { const b = S.b; if (o.K) b.extK = !giu && b.mode === 'sail' ? o.K * b.windSide : 0; if (b.mode === 'capsized') { giu = true; if ((b.capT || 0) > 2.2 && !b.righting) S.righting(); } if (!fatto && b.gatOpen > .08) fatto = S.gattoKey() || true; if (poi && i === dopo * 30) poi(S); s.passo(FR, b.mode === 'sail' ? va : {}); segna(); }
  ora[nome] = L.join(' '); const P = prima[nome]?.split(' '); if (process.argv.includes('scrivi')) { console.log('  scritta ', nome, L.length); continue; } const k = P ? L.findIndex((x, i) => x !== P[i]) : 0; if (k >= 0 || P.length !== L.length) bad++; console.log(k < 0 && P.length === L.length ? '  uguale  ' : '  DIVERSA ', nome, k < 0 ? L.length : P ? `da ${(k / 10).toFixed(1)} s` : 'mai scritta');
}
if (process.argv.includes('scrivi')) { fs.writeFileSync(FILE, JSON.stringify({ ...prima, ...ora }, null, 1)); } else { console.log(bad ? `\n${bad} scene diverse` : '\ntutte uguali'); process.exitCode = bad ? 1 : 0; }
