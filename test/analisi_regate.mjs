// Regate rifatte con lo stesso vento togliendo o mettendo un errore solo: il giudice dell'analisi (js/analisi.js). Un marinaio al computer bravo e senza sviste (esperto, noise 0, mani svelte, gennaker su presto e giu' tardi) porta la barca di chi gioca; ogni difetto gli cambia una cosa sola.
// Lo usano test/analisi.test.mjs (poche regate) e test/analisi_giudice.mjs (la tabella intera)
import { Session } from '../js/session.js'; import { SKILL, upTWA } from '../js/ai.js'; import { KN, clamp, lerp, WindField } from '../js/wind.js'; import { DT, DEG as D } from '../js/physics.js'; import { Diario, raccogli, analizza, CAUSE } from '../js/analisi.js'; import { S29 } from '../js/barche/29er.js'; import { Race } from '../js/ai.js'; import fs from 'node:fs';
export { DT, D, KN, S29, WindField };
export const vento = (kn, x = {}) => ({ mean: kn, gust: .25, gustFreq: .45, lull: .25, lullFreq: .35, shift: 5, waves: .45, ...x });
const fisso = (o, k, v) => Object.defineProperty(o, k, { configurable: true, get: v, set() { } }), dopo = (o, k, f) => { const g = o[k].bind(o); o[k] = (...a) => { const r = g(...a); f(...a); return r; }; };
const GIRO = (t0 = 40) => S => S.clock > t0;
// qualcuno sopravvento per un pezzo: un quinto di vento in meno e tre gradi piu' da prua, dove la fisica mette l'aria sporca. da, a: secondi dal via, o dall'inizio della gamba
const ombra = (S, da, a, gamba) => { const Q = S.b.scie, su = Q.su.bind(Q); let t0 = null; Q.su = (b, w) => { const r = su(b, w); if (b !== S.b) return r; if (gamba && t0 === null && S.me.leg === gamba) t0 = S.clock; const t = S.clock - (gamba ? t0 ?? 1e9 : 0); if (t > da && t < a) { r.tws = w.tws; r.twd = w.twd; w.tws *= .8; w.twd -= 3 * D * b.windSide; } return r; }; };
// ogni difetto: [che cosa deve dire l'analisi, prepara(S, a), passo(S, a, b, c)]  passo: dopo che il marinaio ha deciso e prima della fisica
export const DIFETTI = {
  pulita: ['', null, null],
  randa20: ['randa', (S, a) => { a.cazza = -.2; }],
  largo8: ['largo', (S, a) => { a.up0 = 8; }],
  largo15: ['largo', (S, a) => { a.up0 = 15; }],
  stretto5: ['stretto', (S, a) => { a.up0 = -5; }],
  basso10: ['basso', (S, a) => { a.dn0 = 10; }],
  alto12: ['alto', (S, a) => { a.dn0 = -12; }],
  parte10: ['partenza', (S, a) => { a.lateStart = -11; }],
  parte5: ['partenza', (S, a) => { a.lateStart = -6; }],
  vira_larga: ['virata', (S, a) => { fisso(a.come.virata, 'ang', () => 40); }],
  vira_lenta: ['virata', (S, a) => { a.voce = 1.8; a.tk = .32; }],
  stramba_bassa: ['strambata', (S, a) => { fisso(a.come.strambata, 'esce', () => 18); }],
  issa_tardi: ['issata', (S, a) => { a.issaT = 16; }],
  ammaina_presto: ['ammainata', (S, a) => { a.modo = { giu: 1.6 }; }],
  senza_gen: ['senzagen', (S, a) => { a.autoHoist = false; }],
  gen_molle: ['gennaker', null, (S, a, b, c) => { if (b.hoist > .9) c.gen = clamp(c.gen - .16, 0, 1); }],
  scuffia: ['scuffia', null, (S, a, b) => { const G = S._g ||= {}; if (S.clock > 45 && !G.fatto) { b.extK = -b.windSide * 2600; if (b.mode !== 'sail') G.fatto = true; } else b.extK = 0; }],
  scuffia_poppa: ['scuffia', null, (S, a, b) => { const G = S._g ||= {}; if (S.me.leg === 'poppa' && b.hoist > .98) G.t = (G.t || 0) + DT; if (G.t > 9 && !G.fatto) { b.extK = -b.windSide * 2600; if (b.mode !== 'sail') G.fatto = true; } else b.extK = 0; }],
  deriva_su: ['deriva', null, (S, a, b, c) => { c.der = .3; }],
  seduto: ['peso', (S, a) => { a.noTrap = true; }],
  pesi_avanti: ['pesi', null, (S, a, b, c) => { c.aftH = Math.min(c.aftH, -.1); c.aftC = Math.min(c.aftC, -.1); }],
  sbandata: ['sbandata', (S, a) => { a.sbT = 13; }],
  fiocco_molle: ['fiocco', null, (S, a, b, c) => { c.jib = clamp(c.jib - .4, 0, 1); }],
  destra: ['lato', (S, a) => { a.modo = { giu: .4, corsia: [.35, .75], poppa: [.35, .8], salto: 40 }; }],
  sinistra: ['lato', (S, a) => { a.modo = { giu: .4, corsia: [-.75, -.35], poppa: [-.8, -.35], salto: 40 }; }],
  layline: ['layline', (S, a) => { const R = S.race, g = {}; dopo(R, 'meta', (e, ai) => { if (ai !== a || e.leg !== 'bolina' || ai.man) return; const s = S.b.windSide, [A, r] = R.ar(S.b.x, S.b.y); if (ai.goal.side !== s && A > 40 && Math.abs(r) > 12 && r * s < 0 === false) { } if (ai.goal.side !== s && g.lap !== e.lap && A > R.len * .35) { g.t = (g.t || 0) + .1; if (g.t < 14) { ai.goal.side = s; ai.goal.mode = 'bolina'; ai.goal.twa = null; } else { g.lap = e.lap; g.t = 0; } } }); }],
  coperta: ['aria', S => ombra(S, 20, 80)],
  coperta_poppa: ['aria', S => ombra(S, 0, 40, 'poppa')],
  penale: ['penalita', null, S => { if (S.clock > 50 && !S._p) { S._p = 1; S.penalita(S.me, 'urto'); } }],
  ferma: ['virata', null, (S, a, b, c) => { const G = S._f ||= { t: 0 }; if (S.clock > 40 && G.t < 9 && b.mode === 'sail' && !a.man) { G.t += DT; c.rud = clamp(b.TWA * 1.6 - b.r * .8, -.6, .6) * (b.u < -.1 ? -1 : 1); } }],
  tante_virate: ['virata', null, (S, a) => { if (S.me.leg === 'bolina' && a.manT > 7 && !a.man && S.clock > 5) { const [A] = S.race.ar(S.b.x, S.b.y); if (A < S.race.len - 60) a.goal.side = -S.b.windSide; } }],
};
export function corri({ kn = 12, seed = 1, laps = 1, len = 260, rivali = 0, avversari, difetto = 'pulita', max = 1500, wind, skill = 'esperto', noise = 0, prepara, ingressi, opzioni = {} }) {
  const S = new Session({ mode: 'regata', role: 'timoniere', holder: 'crew', wind: wind || vento(kn), seed, laps, len, help: 'normale', mate: 'buono', rival: rivali || avversari ? 'buono' : null, rivali, avversari, consigli: false, danni: false, ...opzioni }), G = new Diario(); G.nuovo(S);
  const [, prima, poi] = DIFETTI[difetto]; if (!ingressi) { S.pilota(true); const a = S.auto, b = S.b; a.k = { ...SKILL[skill], noise: SKILL[skill].noise * noise }; a.lateStart = -1; a.modo = { giu: .4 }; a.issaT = .4; a.voce = .25; a.tk = .74; prima?.(S, a, b); if (poi) dopo(a, 'step', () => poi(S, a, b, b.cmd)); }
  prepara?.(S); while (!S.me.done && S.clock < max && !S.over) { S.step(DT, ingressi ? ingressi(S) : {}); S.ev.length = S.msgs.length = 0; S.msg = null; if (ingressi && S.b.mode === 'capsized' && S.b.capT > 2.5) S.righting(); }
  return { S, G, T: S.me.done ? S.me.time : null, caps: S.stats.caps };
}
// Una persona alla tastiera: niente comandi del computer, solo i tasti di chi porta il timone col prodiere al computer. Vede con 0,3 s di ritardo, corregge a colpetti, vira e stramba tenendo premuto, si accorge della layline con un errore, issa e ammaina quando se ne ricorda.
// su, giu: angoli che tiene (gradi); morto: quanto lascia andare prima di correggere; via: secondi dopo il via a cui comincia a poggiare; lay: gradi oltre la layline prima di accorgersene; issa: secondi dopo la boa; giuM: metri prima della boa di poppa; lato: 1 comincia mure a sinistra e va a destra
export function persona(o = {}) {
  const k = { su: 47, giu: 137, morto: 5, via: -4, lay: 3, issa: 4, giuM: 50, lato: 0, largo: 0, ...o }, q = []; let on = 0, off = 0, dir = 0, gira = null, tGira = 9, gen = 0, tGamba = 0, gamba = '', primo = 0, wp = 0, side0 = 0;
  return S => {
    const b = S.b, R = S.race, e = S.me, [a, r] = R.ar(b.x, b.y), twa = b.TWA, side = Math.sign(twa) || 1, t = S.clock; tGira += DT; if (e.leg !== gamba) { gamba = e.leg; tGamba = 0; gen = wp = 0; } if (e.leg === 'bolina') { if (a > R.len + 2.5 && r > 0 && r < 30) wp = 1; else if (a < R.len + .5) wp = 0; } else if (e.leg === 'poppa' && a < -R.low + 1 && r < 11) wp = 1; tGamba += DT; q.push(twa + b.r * -.45); const visto = q.length > 36 ? q.shift() : q[0]; if (b.mode !== 'sail') { gira = null; return {}; }
    // dove si va: il punto da prendere e l'angolo fra lui e il vento (positivo: vento da dritta)
    const A = e.leg === 'bolina' ? (wp ? [R.len + 9, -14] : [R.len + 5, 9 + k.largo]) : e.leg === 'poppa' ? (wp ? [-R.low - 11, 22] : r > 12 && a < -R.low + 45 ? [-R.low + 9, -3] : [-R.low - 2 - k.largo * .5, 3]) : a > 1 ? [-14, 0] : [6, 0], da = A[0] - a, dr = A[1] - r, dist = Math.hypot(da, dr), vento = ((b.w.twd - R.dir + Math.PI * 3) % (Math.PI * 2)) - Math.PI, T = ((Math.atan2(-dr, da) + vento + Math.PI * 3) % (Math.PI * 2)) - Math.PI, aT = Math.abs(T) / D, sT = Math.sign(T) || 1;
    if (gira) { gira.t += DT; const su = gira.tipo === 'vira', fatto = side !== gira.da && (su ? Math.abs(twa) > (k.su - 12) * D : Math.abs(twa) < 158 * D && gira.t > 1); if (fatto || gira.t > 14) { gira = null; tGira = 0; off = .3; q.length = 0; } else return { rud: su ? gira.da : side === gira.da ? -side : side }; } // stramba: poggia finche' il boma passa, poi orza alla nuova andatura
    if (e.pen > 0 && t > 0 && tGamba > 5 && Math.hypot(a - R.len, r) > 20 && Math.hypot(a + R.low, r - 12) > 20) return { rud: side0 ||= side }; side0 = 0;
    let m = k.su; const vira = () => { gira = { tipo: 'vira', da: side, t: 0 }; }, stramba = () => { gira = { tipo: 'stramba', da: side, t: 0 }; };
    if (e.leg === 'via' || e.leg === 'arrivo') { if (t < k.via && e.leg === 'via') { m = a > -14 ? 100 : 62; if (Math.abs(r) > R.w - 9 && Math.sign(r) === -side && tGira > 8 && t < -8) { m > 90 ? stramba() : vira(); return {}; } } else { m = aT > k.su + 2 && aT < 95 && sT === side ? aT : k.su; if (e.leg === 'arrivo' && tGira > 6 && (sT !== side && aT > k.su + k.lay) || Math.abs(r) > R.w - 6 && e.leg === 'via' && Math.sign(r) === -side && tGira > 6) { vira(); return {}; } } }
    else if (e.leg === 'bolina') { if (wp) m = 95; else { if (sT === side && aT > k.su + 1.5) m = Math.min(aT, 100); else if (tGira > 7 && b.u > 1.2 && (sT !== side && aT > k.su + k.lay || Math.abs(r) > 125 && Math.sign(r) === -side || k.lato && !primo && tGamba > 3 && side === k.lato)) { primo = 1; vira(); return {}; } } }
    else if (e.leg === 'poppa') { const g = b.hoist > .5; m = wp ? Math.max(k.su, Math.min(aT, 130)) : k.giu; if (!gen && tGamba > k.issa && !wp) { S.hoistKey(); gen = 1; } if (gen === 1 && dist < k.giuM) { S.hoistKey(); gen = 2; } if (!wp) { if (sT === side && aT < k.giu - 3) m = Math.max(aT, 85); else if (tGira > 8 && !b.genBusy && (sT !== side && aT < k.giu + 6 - k.lay || Math.abs(r) > 125 && Math.sign(r) === -side)) { a < -R.low + 20 && aT < 130 ? vira() : stramba(); return {}; } } else if (sT !== side && aT > k.su + 8 && tGira > 6) { vira(); return {}; } }
    const er = Math.abs(visto) - m * D, s = Math.sign(visto) || 1, morto = k.morto * D; if (on > 0) { on -= DT; if (on <= 0) off = .5; } else if (off > 0) off -= DT; else if (Math.abs(er) > morto) { dir = Math.sign(er) * s; on = clamp(Math.abs(er) / D * .026, .13, 1.2); } return { rud: on > 0 ? dir : 0 };
  };
}
// una regata su disco: quello che serve all'analisi, senza rifarla ogni volta
export function salva(f, X, extra) { const H = { ...X, C: undefined, A: undefined, race: undefined, field: undefined, scheda: undefined, extra, nomi: Object.keys(X.C), nA: X.A.length }, h = Buffer.from(JSON.stringify(H)), L = [Buffer.from(new Uint32Array([h.length]).buffer), h, ...H.nomi.map(q => Buffer.from(X.C[q].slice(0, X.n).buffer)), ...X.A.map(a => Buffer.from(a.slice(0, X.na * 4).buffer))]; fs.writeFileSync(f, Buffer.concat(L)); }
export function leggi(f) { const B = fs.readFileSync(f), n = B.readUInt32LE(0), H = JSON.parse(B.subarray(4, 4 + n)); let o = 4 + n; const prendi = k => { const a = new Float32Array(new Uint8Array(B.subarray(o, o + k * 4)).buffer); o += k * 4; return a; }; H.C = Object.fromEntries(H.nomi.map(q => [q, prendi(H.n)])); H.A = Array.from({ length: H.nA }, () => prendi(H.na * 4)); H.race = new Race({ len: H.gara.len, laps: H.gara.laps, halfWidth: H.gara.w }); H.field = new WindField(H.vento, H.seme); H.scheda = S29; return H; }
// i secondi di ogni causa, tutta la regata: quelli dei tratti dritti piu' il di piu' dei fatti. giusti: quello che i fatti costano anche a farli bene. torna: di quanto la somma sbaglia il tempo vero
export function somme(A) { const L = {}; CAUSE.forEach((c, k) => { let s = 0; for (const v of A.S[k]) s += v; L[c] = s; }); L.partenza = 0; let giusti = 0, tot = 0, vento = 0; for (const w of A.W) { const t = w.tipo === 'ammaina' || w.tipo === 'boa2' ? 'boa' : w.tipo; L[t] = (L[t] || 0) + w.piu; giusti += w.giusto; } for (const c in L) tot += L[c]; for (const g of A.G) vento += g.strada / g.pm - g.salti; return { L, giusti, vento, torna: A.T - (vento + tot + giusti) }; }
// alla regata di uno si mette accanto la rotta di un altro che navigava nello stesso vento, come se ci fosse stato
export function accanto(X, Y, nome = 'Freya') { const na = Math.min(X.na, Math.floor(Y.n / 2)), Z = new Float32Array(X.na * 4); for (let k = 0; k < na; k++) { const i = k * 2; Z[k * 4] = Y.C.x[i]; Z[k * 4 + 1] = Y.C.y[i]; Z[k * 4 + 2] = Y.C.leg[i] + 8 * Y.C.lap[i]; Z[k * 4 + 3] = 1; } return { ...X, A: [Z], chi: ['x'], paragone: 0, altri: [{ id: 'x', nome, t: Y.tempo }] }; }
// Il giudice: la regata con l'errore X e la gemella senza Y, stesso vento e stesso marinaio. vera: secondi persi davvero all'arrivo; pari: la stessa differenza tolto il vento diverso che le due hanno incontrato perche' una era in ritardo; detta: i secondi che l'analisi da' alla causa giusta; posto: a che posto la mette
export function giudica(X, Y, causa) { const A = analizza(X), B = analizza(Y), a = somme(A), b = somme(B), top = Object.entries(a.L).filter(([k]) => k !== 'altro').sort((x, y) => y[1] - x[1]); return { vera: X.tempo - Y.tempo, pari: X.tempo - Y.tempo - (a.vento - b.vento), detta: a.L[causa] || 0, posto: top.findIndex(q => q[0] === causa) + 1, top, A, B, a, b }; }
