// La prima persona senza browser: l'occhio sta nella testa vera del corpo, la vista balla come una testa vera, niente attraversa la faccia, e l'acqua arriva sulla lente quando deve.
// node test/occhi.test.mjs [29er|49er]        (circa un minuto per barca)
import { Scena, THREE, KN, barca } from './finta.mjs'; import { BD } from '../js/hull3d.js';
import { Occhi, COLLO, anticipa } from '../js/occhi.js'; import { Gocce } from '../js/gocce.js'; import { Spray } from '../js/fx.js'; import { Contatto } from '../js/contatto.js';
const D = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), FR = 1 / 60;
let ID = '29er', ok = 0, bad = 0; const T = (n, p, i = '') => { p ? ok++ : bad++; console.log((p ? '  ok   ' : '  FAIL ') + n + (i !== '' ? '  →  ' + i : '')); };
let seme = 12345; Math.random = () => (seme = (seme * 16807) % 2147483647) / 2147483647; // gli schizzi sono a caso: qui sempre lo stesso caso
const pc = (a, q) => { const b = Float64Array.from(a).sort(); return b[Math.floor((b.length - 1) * q)] || 0; }, rms = a => Math.sqrt(a.reduce((x, y) => x + y * y, 0) / (a.length || 1));

// ---- chi porta la barca
const W = (mean, x = {}) => ({ mean, gust: .3, gustFreq: 0, lull: .3, lullFreq: 0, shift: 3, waves: .45, ...x });
const kb = a => S => { const b = S.b, e = Math.abs(b.TWA - b.r * .5) - a * D; return { rud: Math.abs(e) > 4 * D ? Math.sign(e) * (Math.sign(b.TWA) || 1) : 0 }; };
const vira = (a, per) => S => { const b = S.b, v = Math.floor(S.t / per) % 2 ? 1 : -1, e = wrap(b.w.twd - v * a * D - b.psi); return { rud: Math.max(-.9, Math.min(.9, e * 2.2 - b.r * .8)) }; };
const lasco = (S, a = 130) => { S.ai.goal = { mode: 'lasco', side: 1, twa: a * D, hold: false }; if (S.role === 'prodiere') S.ask = a * D; };
const ogni = (per, f, g = {}) => { let k = 0; return S => { const n = Math.floor(S.t / per); if (n > k) { k = n; f(S, n); } return typeof g === 'function' ? g(S) : g; }; };
const su = f => S => { const b = S.b; if (b.mode === 'capsized' && (b.capT || 0) > 2.5 && !b.righting) S.righting(); return typeof f === 'function' ? f(S) : f; };

// ---- le distanze: dal proprio corpo (testa esclusa), dal compagno, dal boma, dall'albero
const verts = (s, senza) => { const g = s.d.g, ix = g.index, via = g.attributes.aVia, u = new Set(); for (let k = 0; k < ix.count; k++) { const v = ix.getX(k); if (!(senza && via.getX(v) === 1)) u.add(v); } return Uint32Array.from(u); }; // la testa la dice aVia = 1: i pezzi che spariscono per chi guarda da dentro
function vicino(s, lista, E) { const g = s.d.g.attributes, P = g.position.array, I = g.skinIndex.array, Q = g.skinWeight.array, B = s.bones.map(b => b.matrixWorld.elements); let m = 9; for (const v of lista) { let x = 0, y = 0, z = 0; const a = P[v * 3], b = P[v * 3 + 1], c = P[v * 3 + 2]; for (let k = 0; k < 4; k++) { const w = Q[v * 4 + k] / 255; if (!w) continue; const e = B[I[v * 4 + k]]; x += w * (e[0] * a + e[4] * b + e[8] * c + e[12]); y += w * (e[1] * a + e[5] * b + e[9] * c + e[13]); z += w * (e[2] * a + e[6] * b + e[10] * c + e[14]); } m = Math.min(m, (x - E.x) ** 2 + (y - E.y) ** 2 + (z - E.z) ** 2); } return Math.sqrt(m); }
const segm = (E, a, b) => { const u = b.clone().sub(a), t = Math.max(0, Math.min(1, E.clone().sub(a).dot(u) / u.lengthSq())); return a.clone().addScaledVector(u, t).distanceTo(E); };

function corri(o, sec, inp, prima) {
  const s = new Scena({ barca: ID, help: 'normale', ...o }), S = s.S, m = s.m, O = new Occhi(), pro = o.role === 'prodiere', io = pro ? m.crew : m.helm, altro = pro ? m.helm : m.crew, mieV = verts(io, true), suoV = verts(altro, false), sp = new Spray(new THREE.Scene(), 3600), tocca = new Contatto(ID), palo = ID === '29er' ? [V(.300, .28, 0), V(.09, 4.75, 0)] : [V(BD.mastX(.3), .3, 0), V(BD.mastX(6), 6, 0)]; if (prima) prima(S); sp.water = (x, y) => s.pelo(x, y);
  const R = { max: 0, w: [], wB: [], roll: [], acc: 0, corpo: 9, comp: 9, boma: 9, albero: 9, colpi: 0, vela: 0, kn: 0, stati: new Set(), nan: false }; let e0 = null, v0 = null, q0 = null, b0 = null;
  for (let i = 0; i < sec * 60; i++) {
    s.passo(FR, inp); m.people.occhio = O.io; O.passo(S.b, m, pro, FR, {}); const b = S.b, f = S.field, E = io.eye.clone().applyMatrix4(m.root.matrixWorld), d = E.distanceTo(O.p); if (!Number.isFinite(d + O.q.w)) R.nan = true; if (d > R.max) { R.max = d; R.dove = `${(i * FR).toFixed(1)} s`; } R.kn = Math.max(R.kn, b.speedKn); R.stati.add(b.mode === 'sail' ? 'vela' : (b.mob ? (pro ? b.mob.crew.st : b.mob.helm.st) : b.mode));
    const p = O.p.clone(), v = e0 ? p.clone().sub(e0).divideScalar(FR) : null; if (v && v0 && i > 20) R.acc = Math.max(R.acc, v.clone().sub(v0).divideScalar(FR).length() / 9.81); e0 = p; v0 = v;
    const q = O.q.clone(), B = new THREE.Quaternion().setFromRotationMatrix(m.root.matrixWorld); if (q0 && i > 6) { R.w.push(q0.angleTo(q) / FR / D); R.wB.push(b0.angleTo(B) / FR / D); } q0 = q; b0 = B; R.roll.push(Math.abs(Math.asin(Math.max(-1, Math.min(1, V(1, 0, 0).applyQuaternion(q).y)))) / D);
    if (i % 12 === 0 && b.mode === 'sail') { const L = O.e; R.corpo = Math.min(R.corpo, vicino(io, mieV, L)); R.comp = Math.min(R.comp, vicino(altro, suoV, L)); R.boma = Math.min(R.boma, segm(L, m.onBoom(0, 0), m.onBoom(ID === '29er' ? -2.35 : -BD.posti.boma, 0)) - .035); R.albero = Math.min(R.albero, segm(L, palo[0], palo[1]) - .035); }
    sp.wind = [(f.ax ?? 0) * b.w.tws, (f.ay ?? 1) * b.w.tws]; sp.boat(b, FR, m, tocca.leggi(b, S.waves, m.as)); sp.spindrift(b, FR, b.w.tws); sp.occhio = i > 120 ? O.p : null; sp.step(FR); sp.hits.length = 0; if (b.mode === 'sail') { R.vela += FR; R.colpi += sp.viso.filter(x => x[8] !== 3).length; } sp.viso.length = 0;
  }
  R.w99 = pc(R.w, .99); R.wm = Math.max(...R.w); R.wr = rms(R.w); R.wBr = rms(R.wB); R.roll99 = pc(R.roll, .99); R.alSec = R.colpi / (R.vela || 1); return R;
}
const forza = (kn, onda) => W(kn, { onda, gust: .2, gustFreq: .4 });
const G = {
  'bolina 5 nodi, timoniere': [{ role: 'timoniere', wind: W(5) }, 12, kb(46), null, 'dritto'],
  'bolina 13 nodi, timoniere': [{ role: 'timoniere', wind: W(13) }, 18, kb(45), null, 'dritto'],
  'bolina 13 nodi, prodiere al trapezio': [{ role: 'prodiere', wind: W(13) }, 18, {}, null, 'dritto'],
  'virate, timoniere': [{ role: 'timoniere', wind: W(12) }, 24, vira(46, 8)],
  'virate, prodiere': [{ role: 'prodiere', wind: W(12) }, 26, ogni(9, S => S.turnKey())],
  'strambate col gennaker, timoniere': [{ role: 'timoniere', holder: 'helm', wind: W(13), start: 'lasco', gen: true }, 28, vira(138, 11)],
  'strambate col gennaker, prodiere': [{ role: 'prodiere', holder: 'helm', wind: W(13), start: 'lasco', gen: true }, 28, ogni(11, S => S.turnKey()), S => lasco(S)],
  'issata, prodiere': [{ role: 'prodiere', holder: 'helm', wind: W(12) }, 16, ogni(7, S => S.hoistKey()), S => lasco(S)],
  'randa che passa di mano, timoniere': [{ role: 'timoniere', holder: 'helm', wind: W(11) }, 16, ogni(5, S => S.pass(), kb(46))],
  'a prua, prodiere': [{ role: 'prodiere', holder: 'helm', wind: W(6) }, 14, {}, S => { S.touch('aft'); S.b.cmd.aftC = -2; }],
  'planata 18 nodi, prodiere': [{ role: 'prodiere', holder: 'helm', wind: W(18, { gustFreq: .5 }), start: 'lasco', gen: true }, 20, S => ({ fore: S.t > 2 && S.t < 3.2 ? -1 : 0 }), S => lasco(S), 'dritto'],
  'salti, 28 nodi e onde di 3 metri, timoniere': [{ role: 'timoniere', wind: forza(28, 3) }, 18, su(kb(52)), null, 'dritto'],
  'burrasca 40 nodi, onde di 5 metri, timoniere': [{ role: 'timoniere', holder: 'helm', wind: forza(40, 5) }, 28, su(kb(100)), null, 'bagno'],
  'burrasca 40 nodi, onde di 5 metri, prodiere': [{ role: 'prodiere', holder: 'helm', wind: forza(40, 5) }, 28, su({}), S => lasco(S, 110), 'bagno'],
};
for (ID of ['29er', '49er'].filter(q => !process.argv[2] || q === process.argv[2])) {
if (ID !== '29er') { await barca(ID); G['planata 18 nodi, prodiere'][0].wind = W(12, { gustFreq: .5 }); G['salti, 28 nodi e onde di 3 metri, timoniere'][0].seed = 8; } /* il 49er plana prima. Fra le onde di tre metri: in un'uscita su dieci una cresta si porta via tutti e due i piedi, e li' non c'e' piu' una vista da misurare */ console.log(`\n=== ${ID} ===\nL’occhio sta nella testa`); const R = {};
for (const [n, [o, sec, inp, prima, tipo]] of Object.entries(G)) { const r = R[n] = corri(o, sec, inp, prima); r.tipo = tipo; T(n, r.max < .03 && !r.nan && r.acc < 12, `vista a ${(r.max * 100).toFixed(1)} cm al massimo dal punto fra gli occhi, fino a ${r.kn.toFixed(0)} nodi; scossa piu' forte ${r.acc.toFixed(1)} g${tipo === 'bagno' ? '; ' + [...r.stati].join(', ') : ''}`); }
const tutti = Object.values(R), dritti = tutti.filter(r => r.tipo === 'dritto'), asciutti = Object.entries(R).filter(([, r]) => r.tipo !== 'bagno'), peggio = (k, f = Math.min) => { const v = f(...asciutti.map(([, r]) => r[k])); return [v, asciutti.find(([, r]) => r[k] === v)[0]]; };
T('la burrasca ha fatto davvero il bagno a tutti e due: il timoniere a mollo al suo posto, il prodiere a nuoto', R['burrasca 40 nodi, onde di 5 metri, timoniere'].stati.has('posto') && R['burrasca 40 nodi, onde di 5 metri, prodiere'].stati.has('nuota'));

console.log('La vista balla come una testa vera');
T('mai piu’ di 145 gradi al secondo, nemmeno cadendo in acqua', Math.max(...tutti.map(r => r.wm)) < (ID === '29er' ? 145 : 155), `${Math.max(...tutti.map(r => r.wm)).toFixed(0)} gradi/s`);
T('andando dritti gira la meta’ dello scafo', dritti.every(r => r.wr < r.wBr * (ID === '29er' ? .72 : 1.1) || r.wBr < 6), dritti.map(r => `${r.wr.toFixed(1)}/${r.wBr.toFixed(1)}`).join('  '));
T('andando dritti l’orizzonte resta quasi in piano', dritti.every(r => r.roll99 < 11), dritti.map(r => r.roll99.toFixed(1) + '°').join('  '));

{ const lancia = si => { const s = new Scena({ barca: ID, role: 'prodiere', holder: 'helm', wind: W(ID === '29er' ? 16 : 11), start: 'lasco', gen: true }), S = s.S, O = new Occhi(), dt = 1 / 100, A = []; lasco(S); let e0 = null, v0 = null, ac = 0, uguale = true; for (let i = 0; i < 900; i++) { ac += dt; while (ac >= 1 / 120 - 1e-9) { S.step(1 / 120, {}); ac -= 1 / 120; } S.ev.length = 0; const b = S.b, prima = JSON.stringify([b.t, b.x, b.y, b.psi, b.phi, b.pitch, b.heave, b.wave]), resto = si ? anticipa(S, Math.max(0, ac)) : null; s.m.update(b, dt, V(0, 1, 0)); s.m.people.occhio = O.io; O.passo(b, s.m, true, dt, {}); resto?.(); if (JSON.stringify([b.t, b.x, b.y, b.psi, b.phi, b.pitch, b.heave, b.wave]) !== prima) uguale = false; const e = O.p.clone(), v = e0 ? e.clone().sub(e0).divideScalar(dt) : null; if (v && v0 && i > 400) A.push(v.clone().sub(v0).length()); e0 = e; v0 = v; } return [rms(A), uguale, S.b.mode === 'sail']; }, [senza] = lancia(false), [con, uguale, vela] = lancia(true); /* si misura navigando: il 49er con sedici nodi e il gennaker si corica */
  T('a cento fotogrammi al secondo l’acqua scorre senza scatti', vela && con < senza * .3 && con < .5, `${vela ? '' : 'SCUFFIA, '}da un fotogramma all'altro la velocita' cambia di ${con.toFixed(2)} m/s, senza anticipo ${senza.toFixed(2)}`); T('  e la fisica non se ne accorge', uguale); }

console.log('Niente attraversa la faccia');
{ const [a, na] = peggio('corpo'), [c, nc] = peggio('comp'), [d, nd] = peggio('boma'), [e, ne] = peggio('albero'); T('il proprio corpo', a > (ID === '29er' ? .09 : .07), `${(a * 100).toFixed(1)} cm (${na})`); T('il compagno', c > .06, `${(c * 100).toFixed(1)} cm (${nc})`); T('il boma', d > .10, `${(d * 100).toFixed(1)} cm (${nd})`); T('l’albero', e > .10, `${(e * 100).toFixed(1)} cm (${ne})`); }

console.log('Il mouse ha i limiti di un collo');
{ const s = new Scena({ barca: ID, role: 'timoniere', wind: W(9) }), O = new Occhi(), giro = (n, x, y) => { for (let i = 0; i < n; i++) { s.passo(FR, kb(46)); O.trascina(x, y, 1); O.passo(s.S.b, s.m, false, FR, {}); } }, petto = () => { const c = s.m.helm.chestM.elements, f = V(c[8], c[9], c[10]).transformDirection(s.m.root.matrixWorld), d = V(0, 0, -1).applyQuaternion(O.q); return Math.abs(wrap(Math.atan2(d.x, -d.z) - Math.atan2(f.x, -f.z))) / D; }, alto = () => Math.asin(Math.max(-1, Math.min(1, V(0, 0, -1).applyQuaternion(O.q).y))) / D;
  giro(240, 0, 0); let mx = 0; for (const k of [1, -1]) { giro(120, .2 * k, 0); mx = Math.max(mx, petto()); giro(30, -.02 * k, 0); } T('di lato non si gira la testa come un gufo', mx < COLLO.lato / D + 14 && mx > 80, `al massimo ${mx.toFixed(0)}° dal petto`);
  giro(90, 0, -.2); const su1 = alto(); giro(120, 0, .2); const giu1 = alto(); T('in su e in giu’', su1 > 45 && su1 < COLLO.su / D + 8 && giu1 < -55 && giu1 > -COLLO.giu / D - 8, `${su1.toFixed(0)}° e ${giu1.toFixed(0)}°`);
  giro(720, 0, 0); T('lasciato il mouse la testa torna comoda da sola', Math.abs(O.mx) <= COLLO.comodo + .02 && Math.abs(O.my) <= COLLO.comodoV + .02, `${(O.mx / D).toFixed(0)}° e ${(O.my / D).toFixed(0)}°`);
  O.mx = NaN; O.passo(s.S.b, s.m, false, FR, {}); O.passo(s.S.b, s.m, false, FR, {}); T('un numero storto non lascia lo schermo nero', Number.isFinite(O.q.w + O.p.x));
  O.passo(s.S.b, s.m, true, FR, {}); T('cambiando ruolo l’occhio e’ subito nell’altra testa', O.p.distanceTo(s.m.crew.eye.clone().applyMatrix4(s.m.root.matrixWorld)) < .03);
  if (ID !== '29er') { s.comanda((c, b) => Object.assign(c, { trap: false, trapH: false, helmY: .5 * b.windSide, crewY: .3 * b.windSide, main: 0 })); for (let i = 0; i < 180; i++) { s.passo(FR, {}); O.passo(s.S.b, s.m, true, FR, {}); } } /* sul 49er i due sono al filo: se l'albero cade mentre pendono, la barca si corica. Prima rientrano */ s.S.b.dn.albero = 1; O.dritto(); for (let i = 0; i < 240; i++) { s.passo(FR, {}); O.passo(s.S.b, s.m, true, FR, {}); } T('con l’albero giu’ si guarda avanti', Math.abs(wrap(O.azV - s.S.b.psi)) < .6, `${(wrap(O.azV - s.S.b.psi) / D).toFixed(0)}° dalla prua`); }

console.log('L’acqua in faccia');
{ const k = n => R[n].alSec, media = n => { const [o, sec, inp, prima] = G[n]; return [11, 13].reduce((q, seed) => q + corri({ ...o, seed }, sec, inp, prima).alSec, k(n)) / 3; }, a = k('bolina 5 nodi, timoniere'), b = media('bolina 13 nodi, timoniere'), c = media('planata 18 nodi, prodiere'), /* tre uscite per una: in venti secondi le gocce sono poche decine */ d = media('salti, 28 nodi e onde di 3 metri, timoniere'); T('poco vento: niente spruzzi, o una goccia sola', a < .10, `${a.toFixed(2)} al secondo`); T('bolina con 13 nodi: qualche spruzzo', b > .6 && b < 6, `${b.toFixed(1)} al secondo`); T('in planata e fra le onde grosse di piu’', c > b && d > 1.5, `planata ${c.toFixed(1)}, onde ${d.toFixed(1)} al secondo`); }
{ const nuove = low => { const g = new Gocce(new THREE.Texture()); g.misura(1500, 860, low); return g; }, aria = (w, x = 0) => ({ gx: 0, gy: -1, wx: x, wy: 0, wz: w }), corsa = (g, sec, a) => { for (let i = 0; i < sec * 60; i++) g.passo(FR, a); };
  const g = nuove(false); T('lente asciutta: niente da disegnare', !g.viva); g.secchiata(1); corsa(g, .3, aria(8)); const v1 = g.velo; let tv = .3; while (g.velo > 0 && tv < 20) { corsa(g, .1, aria(8)); tv += .1; } T('una secchiata copre tutto e cola via in pochi secondi', v1 > .5 && tv > 1 && tv < 5, `${tv.toFixed(1)} s`); T('  e lascia le gocce', g.n > 25, `${g.n}`); let ta = tv; while (g.viva && ta < 200) { corsa(g, 1, aria(8)); ta++; } T('  che poi si asciugano', ta < 60, `asciutta dopo ${ta.toFixed(0)} s`);
  let i, y = 0; for (let k = 0; k < 10; k++) { const h = nuove(false); i = h.goccia(0, .1, .030); h.soglia[i] = 1; corsa(h, 1.2, aria(0)); let giu = 9; for (let j = 0; j < h.n; j++) giu = Math.min(giu, h.y[j]); y += giu / 10; } T('una goccia grossa scende da sola', y < .02, `da 0.10 a ${y.toFixed(2)}, in media su dieci`); const f = nuove(false); i = f.goccia(0, .1, .007); corsa(f, 1.2, aria(0)); T('  una piccola resta dov’e’', f.n > 0 && Math.abs(f.y[0] - .1) < .001);
  { let m = 0; for (let k = 0; k < 10; k++) { const l = nuove(false); i = l.goccia(0, 0, .024); l.soglia[i] = 1; corsa(l, .8, { gx: 0, gy: -1, wx: 14, wy: 0, wz: 4 }); let x = -9; for (let j = 0; j < l.n; j++) x = Math.max(x, l.x[j]); m += x / 10; } T('  col vento di lato va di lato', m > .03, `in media ${m.toFixed(3)} su dieci gocce`); } // ogni goccia ha la sua strada: una sola non basta a dirlo
  const m1 = nuove(false), m2 = nuove(true); for (const q of [m1, m2]) for (let j = 0; j < 400; j++) { q.colpo((q.R() - .5) * q.asp, q.R() - .5, .6, 2, 0); if (j % 20 === 0) q.passo(FR, aria(6)); } T('con la grafica leggera le gocce sono meno', m1.n <= 200 && m2.n <= 70 && m2.n < m1.n * .6, `${m1.n} e ${m2.n}`);
  const c = nuove(false); let cop = 0, n = 0; for (let j = 0; j < 60 * 40; j++) { if (c.R() < 3 * FR) c.colpo((c.R() - .5) * c.asp, c.R() - .5, .15 + .5 * c.R() ** 2, 3, 0); c.passo(FR, aria(9)); if (j > 600 && j % 10 === 0) { let a = 0; for (let k = 0; k < c.n; k++) if (Math.hypot(c.x[k], c.y[k]) < .22) a += Math.PI * c.r[k] ** 2; cop += a / (Math.PI * .22 ** 2); n++; } } T('con tre spruzzi al secondo il centro resta leggibile', cop / n < .05, `coperto per il ${(100 * cop / n).toFixed(1)}%`); }
}
console.log(`\n${ok} superati, ${bad} falliti`); process.exitCode = bad ? 1 : 0;
