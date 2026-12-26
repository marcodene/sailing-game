// Chi tocca l'acqua (js/contatto.js) e la velocita' delle onde che muove (js/scia.js): con i numeri. node test/contatto.test.mjs
import { DT, D, ScriptWind, Waves, Boat } from './lib.mjs';
import { rig } from './aiprobe.mjs';
import { Contatto, Pelo, SCAFI } from '../js/contatto.js';
import { FILTRO } from '../js/scia.js';
let ok = 0, bad = 0; const T = (nome, si, info) => { si ? ok++ : bad++; console.log((si ? '  ok   ' : '  FAIL ') + nome + '  →  ' + info); }, f0 = x => x.toFixed(0), f1 = x => x.toFixed(1), f2 = x => x.toFixed(2), PESO = 220 * 9.81;
const sale = (kn, gen) => new ScriptWind(t => kn * (gen ? Math.min(1, .6 + t / 14 * .4) : 1));
// una barca portata dal computer, letta sessanta volte al secondo come fa il disegno
function corsa({ kn, twa = 45, gen = false, onda, T0 = 40, dopo = 16, seme = 2, ogni }) {
  const w = new Waves(onda ? { mean: kn, onda, ogni, waves: .65 } : { mean: kn, waves: .4 }, seme, 180), r = rig({ wind: sale(kn, gen), waves: w, twa, gen, u: gen ? 5 : 2.6, seed: seme }), c = new Contatto(), L = []; r.b.dn.on = false; if (gen) r.ai.ctl.aft = false; let k = 0;
  r.go(T0, (b, t) => { if (gen) b.cmd.aft = .9; if (++k % 2) return; c.leggi(b, w); if (t > dopo && b.mode === 'sail') L.push({ t, peso: c.peso, bagnato: c.bagnato, stacco: c.stacco, din: c.din, aria: b.aria, vCad: b.vCad, k: Math.max(...c.scafo.map(q => q.k)), pala: c.pale[1].k, botta: Math.max(...c.scafo.map(q => q.botta)), somma: c.scafo.reduce((a, q) => a + q.N, 0) }); }); return L;
}
const media = (L, k) => L.reduce((a, q) => a + q[k], 0) / L.length;

console.log('Peso');
for (const kn of [8, 12]) { const L = corsa({ kn }), p = media(L, 'peso'); T(`${kn} nodi, bolina: l'acqua regge il peso della barca`, Math.abs(p / PESO - 1) < .05, `${f0(p)} N, la barca pesa ${f0(PESO)}`); T('  dritta e sinistra insieme fanno il totale', L.every(q => Math.abs(q.somma - q.peso) < 1), 'scarto sotto 1 N'); }
{ const a = corsa({ kn: 8 }), b = corsa({ kn: 18, twa: 135, gen: true }); T('in planata lo scafo tocca meno, e più indietro', media(b, 'bagnato') < media(a, 'bagnato') - .15 && media(b, 'stacco') < media(a, 'stacco') - .4, `bagnato ${f2(media(a, 'bagnato'))} → ${f2(media(b, 'bagnato'))}, incontra l'acqua a ${f2(media(a, 'stacco'))} → ${f2(media(b, 'stacco'))} m`); }

console.log('Forma');
const ferma = (phi, u = 3) => { const b = new Boat({ psi: .7, u }); b.phi = phi; b.heave = .02; b.pitch = .02; return new Contatto().leggi(b, null); }, largo = (c, lato) => Math.max(...c.scafo.filter(q => q.lato === lato).map(q => q.lar));
{ const c = ferma(0); T('barca dritta: uguale dalle due parti', Math.abs(largo(c, 1) - largo(c, -1)) < 1e-6, `${f2(largo(c, -1))} e ${f2(largo(c, 1))} m`); }
{ const c = ferma(15 * D), a = largo(c, 1), b = largo(c, -1), N = s => c.scafo.filter(q => q.lato === s).reduce((x, q) => x + q.N, 0); T('sbandata 15° a dritta: l\'acqua arriva più larga e preme di più a dritta', a > b + .15 && N(1) > N(-1) * 1.5, `${f2(a)} contro ${f2(b)} m, ${f0(N(1))} contro ${f0(N(-1))} N`); }
{ const c = ferma(0), q = c.scafo[5], p = [q.bx - q.x, q.by - q.y]; T('il bordo bagnato sta fuori dal centro, dalla sua parte', p[0] * q.nx + p[1] * q.ny > .05, `${f2(p[0] * q.nx + p[1] * q.ny)} m`); }

console.log('Salto e atterraggio (onde di 1 m ogni 3 s, 20 nodi)');
{ let L = []; for (const seme of [1, 2, 3, 4]) L = L.concat([null], corsa({ kn: 20, twa: 135, gen: true, onda: 1, ogni: 3, seme, dopo: 12 })); const aria = L.filter(q => q && q.aria > .03 && q.bagnato < .001);
  T('in aria nessuna sezione tocca e niente preme', aria.length > 20 && aria.every(q => q.k === 0 && q.peso === 0), `${aria.length} fotogrammi in aria`); T('  ma il timone resta in acqua', aria.every(q => q.pala > .5), 'sempre');
  const S = []; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i]; if (!a || !b || !(a.aria > .07) || b.aria > 0) continue; const dopo = L.slice(i - 3, i + 9).filter(Boolean); S.push({ v: a.vCad, p: Math.max(...dopo.map(q => q.peso)), b: Math.max(...dopo.map(q => q.botta)) }); }
  T('ogni atterraggio dà un colpo', S.length >= 8 && S.every(q => q.p > 1.2 * PESO && q.b > .8), `${S.length} salti, da ${f1(Math.min(...S.map(q => q.p)) / PESO)} a ${f1(Math.max(...S.map(q => q.p)) / PESO)} volte il peso`);
  S.sort((a, b) => a.v - b.v); const m = S.length >> 1, lento = S.slice(0, m), forte = S.slice(-m), q = (l, k) => l.reduce((a, x) => a + x[k], 0) / l.length; T('chi cade più in fretta picchia più forte', q(forte, 'b') > q(lento, 'b') * 1.1, `caduta ${f1(q(lento, 'v'))} m/s: colpo ${f1(q(lento, 'b'))}; ${f1(q(forte, 'v'))} m/s: colpo ${f1(q(forte, 'b'))}`); }

console.log('La fisica comanda');
{ const giro = legge => { const w = new Waves({ mean: 20, onda: 1, ogni: 3, waves: .65 }, 5, 180), r = rig({ wind: sale(20, true), waves: w, twa: 135, gen: true, u: 5, seed: 5 }), c = new Contatto(); r.ai.ctl.aft = false; r.go(30, b => { b.cmd.aft = .9; if (legge) { c.leggi(b, w, { y: .03, p: .02, r: -.01 }, () => .02); for (const s of [0, .3, 1]) c.bordo(1, s, {}); } }); const b = r.b; return JSON.stringify([b.x, b.y, b.psi, b.phi, b.u, b.v, b.heave, b.heaveV, b.pitch, b.pitchV, b.mode, Array.from(b.A)]); }; T('leggere il contatto non sposta la barca di un capello', giro(false) === giro(true), 'dopo 30 secondi di onde e salti lo stato è identico, cifra per cifra'); }
{ const b = new Boat({ psi: .3, u: 6 }), prima = JSON.stringify(b, (k, v) => (typeof v === 'function' ? undefined : v)); new Contatto().leggi(b, new Waves({ mean: 14, waves: .5 }, 1, 180)); T('e non scrive niente sulla barca', JSON.stringify(b, (k, v) => (typeof v === 'function' ? undefined : v)) === prima, 'tutti i campi uguali'); }
{ const r = rig({ wind: sale(18), waves: new Waves({ mean: 18, waves: .6 }, 3, 180), twa: 135, gen: true, u: 5, seed: 3 }); r.go(8); const c = new Contatto(), N = 2e4; let t = performance.now(); for (let i = 0; i < N; i++) c.leggi(r.b, r.waves); t = (performance.now() - t) / N; T('sei barche non pesano', t * 6 < .1, `${(t * 6000).toFixed(0)} microsecondi a fotogramma`); }

console.log('Un altro scafo');
{ SCAFI.prova = { n: 5, passo: 1.1, x0: -2.4, poppa: -2.9, prua: 2.6, chiglia: [-.10, -.16, -.18, -.15, -.05], spigolo: [.7, .8, .8, .6, .2], largo: [.9, 1, 1, .8, .3], alto: [.5, .5, .5, .55, .6], fondo: [0, 0, 0, .02, .1], massa: .5, pale: [{ tipo: 'timone', x: -3, corda: .3, giu: () => .7 }], carico: (i, d, V, ur, u, o) => { o.B = 1e4 * d; o.L = 0; o.q = 1; return o; } };
  const b = new Boat({ psi: 0, u: 4 }); b.heave = 0; b.pitch = 0; const c = new Contatto('prova').leggi(b, null); T('basta una riga nella tabella: sezioni, pale e carichi suoi', c.scafo.length === 10 && Math.abs(c.peso - 1e4 * .64) < 1 && c.pale.length === 1, `${c.scafo.length / 2} sezioni, ${f0(c.peso)} N`); delete SCAFI.prova; }

console.log('Onde');
{ const S = (kx, ky) => FILTRO.a.reduce((s, a, r) => { const g = k => a.reduce((x, v, m) => x + v * Math.cos(k * m), 0); return s + FILTRO.s[r] * g(kx) * g(ky); }, 0), dx = .375; let peggio = 0, tra = '', min = 9, max = 0; for (let l = 1.2; l <= 8; l *= 1.08) for (let g = 0; g <= 45; g += 5) { const k = 2 * Math.PI * dx / l, e = Math.sqrt(Math.max(0, S(k * Math.cos(g * D), k * Math.sin(g * D))) / k) - 1; if (Math.abs(e) > Math.abs(peggio)) { peggio = e; tra = `${f1(l)} m a ${g}°`; } }
  for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) { const s = S(i / 60 * Math.PI, j / 60 * Math.PI); min = Math.min(min, s); max = Math.max(max, s); } T('da 1,2 a 8 metri ogni onda corre alla sua velocità, in ogni direzione', Math.abs(peggio) < .06, `errore massimo ${f1(peggio * 100)}% (onda di ${tra})`);
  T('nessuna onda cresce da sola', min > -.004 && 9.81 / dx * max * (1 / 60) ** 2 < 1, `filtro da ${min.toFixed(4)} a ${f2(max)}, passo ${f2(9.81 / dx * max * (1 / 60) ** 2)} su un limite di 4`); }
{ const w = new Waves({ mean: 20, onda: 1, ogni: 3, waves: .65 }, 1, 180), P = new Pelo().rifai(w, 12, 40, -7), o = { h: 0, sx: 0, sy: 0 }; let m = 0; for (let i = 0; i < 400; i++) { const x = 40 + Math.sin(i * 12.9) * 7, y = -7 + Math.sin(i * 7.3) * 7; m = Math.max(m, Math.abs(P.at(x, y) - w.at(x, y, 12, o).h)); } T('la quota dell\'acqua per le gocce è quella giusta', m < .06 && P.at(80, 0) === null, `scarto massimo ${f1(m * 100)} cm`); }
console.log(`\n${ok} superati, ${bad} falliti`); process.exitCode = bad ? 1 : 0;
