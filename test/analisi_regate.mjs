// Regate rifatte con lo stesso vento togliendo o mettendo un errore solo: il giudice dell'analisi (js/analisi.js). Un marinaio al computer bravo e senza sviste (esperto, noise 0, mani svelte, gennaker su presto e giu' tardi) porta la barca di chi gioca; ogni difetto gli cambia una cosa sola.
// Lo usano test/analisi.test.mjs (poche regate) e test/analisi_giudice.mjs (la tabella intera)
import { Session } from '../js/session.js'; import { SKILL, upTWA } from '../js/ai.js'; import { KN, clamp, lerp, WindField } from '../js/wind.js'; import { DT, DEG as D } from '../js/physics.js'; import { Diario, raccogli, analizza, CAUSE, COLONNE } from '../js/analisi.js'; import { S29 } from '../js/barche/29er.js'; import { Race } from '../js/ai.js'; import fs from 'node:fs';
import { persona } from './persona.mjs';
export { DT, D, KN, S29, WindField, persona };
export const vento = (kn, x = {}) => ({ mean: kn, gust: .25, gustFreq: .45, lull: .25, lullFreq: .35, shift: 5, waves: .45, ...x });
const fisso = (o, k, v) => Object.defineProperty(o, k, { configurable: true, get: v, set() { } }), dopo = (o, k, f) => { const g = o[k].bind(o); o[k] = (...a) => { const r = g(...a); f(...a); return r; }; };
const GIRO = (t0 = 40) => S => S.clock > t0;
// qualcuno sopravvento per un pezzo: un quinto di vento in meno e tre gradi piu' da prua, dove la fisica mette l'aria sporca. da, a: secondi dal via, o dall'inizio della gamba
const ombra = (S, da, a, gamba) => { const Q = S.b.scie, su = Q.su.bind(Q); let t0 = null; Q.su = (b, w) => { const r = su(b, w); if (b !== S.b) return r; if (gamba && t0 === null && S.me.leg === gamba) t0 = S.clock; const t = S.clock - (gamba ? t0 ?? 1e9 : 0); if (t > da && t < a) { r.tws = w.tws; r.twd = w.twd; w.tws *= .8; w.twd -= 3 * D * b.windSide; } return r; }; };
// ogni difetto: [che cosa deve dire l'analisi, prepara(S, a), passo(S, a, b, c)]  passo: dopo che il marinaio ha deciso e prima della fisica
export const DIFETTI = {
  pulita: ['', null, null],
  randa20: ['randa', (S, a) => { a.cazza = -.2; }],
  randa_dura: ['randa', null, (S, a, b, c) => { if (S.me.leg !== 'poppa') c.main = clamp(c.main + .18, 0, 1); }],
  fiocco_duro: ['fiocco', null, (S, a, b, c) => { if (Math.abs(b.TWA) > 60 * D) c.jib = clamp(c.jib + .35, 0, 1); }],
  gen_duro: ['gennaker', null, (S, a, b, c) => { if (b.hoist > .9) c.gen = clamp(c.gen + .25, 0, 1); }],
  randa8: ['randa', (S, a) => { a.cazza = -.08; }],
  largo8: ['largo', (S, a) => { a.up0 = 8; }],
  largo15: ['largo', (S, a) => { a.up0 = 15; }],
  stretto5: ['stretto', (S, a) => { a.up0 = -5; }],
  basso10: ['basso', (S, a) => { a.dn0 = 10; }],
  alto12: ['alto', (S, a) => { a.dn0 = -12; }],
  parte10: ['partenza', (S, a) => { a.lateStart = -11; }],
  parte5: ['partenza', (S, a) => { a.lateStart = -6; }],
  vira_larga: ['virata', (S, a) => { fisso(a.come.virata, 'ang', () => 40); }],
  vira_lenta: ['virata+boa', (S, a) => { a.voce = 1.8; a.tk = .32; }],
  stramba_bassa: ['strambata', (S, a) => { fisso(a.come.strambata, 'esce', () => 18); }],
  issa_tardi: ['issata', (S, a) => { a.issaT = 16; }],
  ammaina_presto: ['ammainata', (S, a) => { a.modo = { giu: 1.6 }; }],
  senza_gen: ['senzagen', (S, a) => { a.autoHoist = false; }],
  gen_molle: ['gennaker', null, (S, a, b, c) => { if (b.hoist > .9) c.gen = clamp(c.gen - .16, 0, 1); }],
  scuffia: ['scuffia', null, (S, a, b) => { const G = S._g ||= {}; if (S.clock > 45 && !G.fatto) { b.extK = -b.windSide * 2600; if (b.mode !== 'sail') G.fatto = true; } else b.extK = 0; }],
  scuffia_poppa: ['scuffia', null, (S, a, b) => { const G = S._g ||= {}; if (S.me.leg === 'poppa' && b.hoist > .98) G.t = (G.t || 0) + DT; if (G.t > 9 && !G.fatto) { b.extK = -b.windSide * 2600; if (b.mode !== 'sail') G.fatto = true; } else b.extK = 0; }],
  deriva_su: ['deriva', null, (S, a, b, c) => { c.der = .3; }],
  seduto: ['peso', (S, a) => { a.noTrap = true; }],
  seduto_tim: ['peso', (S, a) => { a.noTrapH = true; }], // solo con due trapezi
  pesi_avanti: ['pesi', null, (S, a, b, c) => { c.aftH = Math.min(c.aftH, -.1); c.aftC = Math.min(c.aftC, -.1); }],
  sbandata: ['sbandata', (S, a) => { a.sbT = 13; }],
  fiocco_molle: ['fiocco', null, (S, a, b, c) => { c.jib = clamp(c.jib - .4, 0, 1); }],
  destra: ['lato', (S, a) => { a.modo = { giu: .4, corsia: [.35, .75], poppa: [.35, .8], salto: 40 }; }],
  sinistra: ['lato', (S, a) => { a.modo = { giu: .4, corsia: [-.75, -.35], poppa: [-.8, -.35], salto: 40 }; }],
  layline: ['layline', (S, a) => { const R = S.race, g = {}; dopo(R, 'meta', (e, ai) => { if (ai !== a || e.leg !== 'bolina' || ai.man) return; const s = S.b.windSide, [A, r] = R.ar(S.b.x, S.b.y); if (ai.goal.side !== s && A > 40 && Math.abs(r) > 12 && r * s < 0 === false) { } if (ai.goal.side !== s && g.lap !== e.lap && A > R.len * .35) { g.t = (g.t || 0) + .1; if (g.t < 14) { ai.goal.side = s; ai.goal.mode = 'bolina'; ai.goal.twa = null; } else { g.lap = e.lap; g.t = 0; } } }); }],
  coperta: ['aria', S => ombra(S, 20, 80)],
  coperta_poppa: ['aria', S => ombra(S, 0, 40, 'poppa')],
  strappata: ['danni', S => { S.b.dn.on = true; S.b.dn.vela = () => { }; }, S => { if (S.clock > 15 && !S._s) { S._s = 1; S.b.dn.str.main.forEach((_, i) => S.b.dn._strappa('main', i, .4, 'carico', S.b.ev)); } }],
  penale: ['penalita', null, S => { if (S.clock > 50 && !S._p) { S._p = 1; S.penalita(S.me, 'urto'); } }],
  ferma: ['virata', null, (S, a, b, c) => { const G = S._f ||= { t: 0 }; if (S.clock > 40 && G.t < 9 && b.mode === 'sail' && !a.man) { G.t += DT; c.rud = clamp(b.TWA * 1.6 - b.r * .8, -.6, .6) * (b.u < -.1 ? -1 : 1); } }],
  tante_virate: ['virata', null, (S, a) => { if (S.me.leg === 'bolina' && a.manT > 7 && !a.man && S.clock > 5) { const [A] = S.race.ar(S.b.x, S.b.y); if (A < S.race.len - 60) a.goal.side = -S.b.windSide; } }],
};
export function corri({ kn = 12, seed = 1, laps = 1, len = 260, rivali = 0, avversari, difetto = 'pulita', max = 1500, wind, skill = 'esperto', noise = 0, prepara, ingressi, opzioni = {}, segna = true }) {
  const S = new Session({ mode: 'regata', role: 'timoniere', holder: 'crew', wind: wind || vento(kn), seed, laps, len, help: 'normale', mate: 'buono', rival: rivali || avversari ? 'buono' : null, rivali, avversari, consigli: false, danni: false, ...opzioni }), G = new Diario(); if (segna) G.nuovo(S);
  const [, prima, poi] = DIFETTI[difetto]; if (!ingressi) { S.pilota(true); const a = S.auto, b = S.b; a.k = { ...SKILL[skill], delay: SKILL[skill].delay * (a.uso.pronti || 1), noise: SKILL[skill].noise * noise }; a.lateStart = -1; a.modo = { giu: .4 }; a.issaT = .4; a.voce = .25; a.tk = .74; prima?.(S, a, b); if (poi) dopo(a, 'step', () => poi(S, a, b, b.cmd)); }
  prepara?.(S); while (!S.me.done && S.clock < max && !S.over) { S.step(DT, ingressi ? ingressi(S) : {}); S.ev.length = S.msgs.length = 0; S.msg = null; if (ingressi && S.b.mode === 'capsized' && S.b.capT > 2.5) S.righting(); }
  return { S, G, T: S.me.done ? S.me.time : null, caps: S.stats.caps };
}
// una regata su disco: quello che serve all'analisi, senza rifarla ogni volta
export function salva(f, X, extra) { const H = { ...X, C: undefined, A: undefined, race: undefined, field: undefined, scheda: undefined, extra, nomi: Object.keys(X.C), nA: X.A.length }, h = Buffer.from(JSON.stringify(H)), L = [Buffer.from(new Uint32Array([h.length]).buffer), h, ...H.nomi.map(q => Buffer.from(X.C[q].slice(0, X.n).buffer)), ...X.A.map(a => Buffer.from(a.slice(0, X.na * 4).buffer))]; fs.writeFileSync(f, Buffer.concat(L)); }
export function leggi(f) { const B = fs.readFileSync(f), n = B.readUInt32LE(0), H = JSON.parse(B.subarray(4, 4 + n)); let o = 4 + n; const prendi = k => { const a = new Float32Array(new Uint8Array(B.subarray(o, o + k * 4)).buffer); o += k * 4; return a; }; H.C = Object.fromEntries(H.nomi.map(q => [q, prendi(H.n)])); for (const q in COLONNE) H.C[q] ||= new Float32Array(H.n).fill(/^s[mjg]$/.test(q) ? 1 : 0); /* un diario di prima che ci fosse quella colonna */ H.A = Array.from({ length: H.nA }, () => prendi(H.na * 4)); H.race = new Race({ len: H.gara.len, laps: H.gara.laps, halfWidth: H.gara.w }); H.field = new WindField(H.vento, H.seme); H.scheda = scheda(H.extra?.barca); return H; }
const SCHEDE = { '29er': S29 }, scheda = (id = '29er') => (SCHEDE[id] ||= new Session({ mode: 'regata', wind: vento(10), barca: id }).b.scheda); // la barca con cui e' stata corsa: le regate vecchie sono tutte del 29er
// i secondi di ogni causa, tutta la regata: quelli dei tratti dritti piu' il di piu' dei fatti. giusti: quello che i fatti costano anche a farli bene. torna: di quanto la somma sbaglia il tempo vero
export function somme(A) { const L = {}; CAUSE.forEach((c, k) => { let s = 0; for (const v of A.S[k]) s += v; L[c] = s; }); L.partenza = 0; let giusti = 0, tot = 0, vento = 0; for (const w of A.W) { const t = w.tipo === 'ammaina' || w.tipo === 'boa2' ? 'boa' : w.tipo; L[t] = (L[t] || 0) + w.piu; giusti += w.giusto; } for (const c in L) tot += L[c]; for (const g of A.G) vento += g.strada / g.pm - g.salti; return { L, giusti, vento, torna: A.T - (vento + tot + giusti) }; }
// alla regata di uno si mette accanto la rotta di un altro che navigava nello stesso vento, come se ci fosse stato
export function accanto(X, Y, nome = 'Freya') { const na = Math.min(X.na, Math.floor(Y.n / 2)), Z = new Float32Array(X.na * 4); for (let k = 0; k < na; k++) { const i = k * 2; Z[k * 4] = Y.C.x[i]; Z[k * 4 + 1] = Y.C.y[i]; Z[k * 4 + 2] = Y.C.leg[i] + 8 * Y.C.lap[i]; Z[k * 4 + 3] = 1; } return { ...X, A: [Z], chi: ['x'], paragone: 0, altri: [{ id: 'x', nome, t: Y.tempo }] }; }
// Il giudice: la regata con l'errore X e la gemella senza Y, stesso vento e stesso marinaio. vera: secondi persi davvero all'arrivo; pari: la stessa differenza tolto il vento diverso che le due hanno incontrato perche' una era in ritardo; detta: i secondi che l'analisi da' alla causa giusta (con piu' cause, «virata+boa», la somma: la virata in boa sta nella boa); posto: a che posto la mette; cambia: se fra le due regate e' quella la causa cresciuta di piu' (una boa girata male in tutte e due non conta)
export function giudica(X, Y, causa) { const sue = causa.split('+'), A = analizza(X), B = analizza(Y), a = somme(A), b = somme(B), top = Object.entries(a.L).filter(([k]) => k !== 'altro').sort((x, y) => y[1] - x[1]); return { vera: X.tempo - Y.tempo, pari: X.tempo - Y.tempo - (a.vento - b.vento), detta: sue.reduce((s, c) => s + (a.L[c] || 0), 0), posto: top.findIndex(q => sue.includes(q[0])) + 1, cambia: sue.includes(top.map(([c, v]) => [c, v - (b.L[c] || 0)]).sort((x, y) => y[1] - x[1])[0][0]), top, A, B, a, b }; }
