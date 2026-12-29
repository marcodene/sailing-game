// Come sono fatti i percorsi oltre al bastone, e il vento della lunga distanza: solo dati e geometria, niente fisica. Li legge il gioco (js/percorsi.js) e anche il servizio in rete, che deve sapere chi e' davanti (js/rete/stanza.js).
// Dove stanno le cose si dice in metri [a, r]: a verso il vento dalla linea di partenza, r a destra guardando il vento. Da dove vengono le misure: docs/FONTI.md, «I percorsi»
import { WindField, clamp, smooth } from './wind.js';
import { luogo } from './luoghi.js';
import { scheda } from './barche/tutte.js';
const D = Math.PI / 180;
export const per = (p, q) => p[0] * q[0] + p[1] * q[1], meno = (p, q) => [p[0] - q[0], p[1] - q[1]], piu = (p, q, k = 1) => [p[0] + q[0] * k, p[1] + q[1] * k], uno = p => { const l = Math.hypot(p[0], p[1]) || 1; return [p[0] / l, p[1] / l]; };
export const sinistra = p => [p[1], -p[0]], destra = p => [-p[1], p[0]], verso = (gradi, lato) => [Math.cos(gradi * D), lato * Math.sin(gradi * D)]; // un quarto di giro a sinistra e a destra; una rotta a tanti gradi dal vento, lato 1 verso destra

// quali ci sono, nell'ordine del menu
export const PERCORSI = { bastone: 'Bastone', trapezio: 'Trapezio', slalom: 'Slalom', lunga: 'Lunga distanza', staffetta: 'Staffetta' };
// la lunga distanza ha le boe nei posti veri del Garda: altrove non c'e'
export const percorsoBuono = (p, luogo) => (Object.hasOwn(PERCORSI, p || '') && !(p === 'lunga' && luogo && luogo !== 'garda') ? p : 'bastone');
const ARANCIO = 0xff6a13, GIALLA = 0xffd21f; // arancio si lascia a sinistra, gialla a dritta, come nella sfida dello slalom. Nel trapezio, dove stanno tutte a sinistra, e' giallo il cancello

// ---------- come sono fatti ----------
// L: metri del menu (180, 260, 360), giri, w: mezza linea di partenza, B: lunghezza della barca. Torna le boe, le gambe (tipo: su, largo, giu), la linea di partenza e quella d'arrivo (c centro, n verso dove la si taglia, w mezza larghezza)
export const TRACCIATI = {
  // Il trapezio dei campionati (nel manuale di World Sailing e' il giro esterno, «O2»): bolina alla 1, lasco alla 2, poppa al cancello, bolina alla 2, poppa alla 3 e lasco corto all'arrivo. Con piu' giri, altre poppe e boline fra il cancello e la 2
  trapezio({ L, giri, w, B }) {
    const m1 = [.64 * L, 0], m2 = piu(m1, verso(112, -1), .55 * L), h = 4 * B, g = [m2[0] - .55 * L, m2[1]], sx = [g[0], g[1] - h], dx = [g[0], g[1] + h], fine = verso(110, 1);
    return { boe: { 1: [m1, ARANCIO], 2: [m2, ARANCIO], '3s': [sx, GIALLA], '3p': [dx, GIALLA] }, via: { c: [0, 0], n: [1, 0], w }, arrivo: { c: piu(dx, fine, .40 * L), n: fine, w: 22 },
      gambe: [{ tipo: 'su', boa: '1', lato: -1, nome: ['Boa {0}', 1] }, { tipo: 'largo', boa: '2', lato: -1, nome: ['Boa {0}', 2] }, ...Array.from({ length: giri }, (_, i) => [{ tipo: 'giu', porta: ['3s', '3p'], lato: 0, lap: i + 1, nome: ['Cancello'] }, { tipo: 'su', boa: '2', lato: -1, lap: i + 1, nome: ['Boa {0}', 2] }]).flat(), { tipo: 'giu', boa: '3p', lato: -1, lap: giri, nome: ['Boa {0}', 3] }, { tipo: 'largo', arrivo: true }] };
  },
  // Lo slalom: tutto in discesa col gennaker, una strambata a ogni boa. Si parte al traverso, con la linea di traverso alla prima gamba e il comitato all'estremo sopravvento, come le tavole
  slalom({ L, w, due }) {
    const S = .6 * L, N = 5, prima = verso(due ? 124 : 118, -1), via = due ? 137 : 128, boe = {}, gambe = []; let p = [0, 0]; for (let i = 0; i < N; i++) { p = piu(p, i ? verso(via, i % 2 ? 1 : -1) : prima, i ? S : 1.25 * S); const lato = i % 2 ? 1 : -1; boe[i + 1] = [p, lato < 0 ? ARANCIO : GIALLA]; gambe.push({ tipo: 'largo', boa: String(i + 1), lato, nome: ['Boa {0} di {1}', i + 1, N] }); }
    const fine = verso(via - 4, N % 2 ? 1 : -1); return { giu: 230, boe, via: { c: [0, 0], n: prima, w }, arrivo: { c: piu(p, fine, .8 * S), n: fine, w: 22 }, gambe: [...gambe, { tipo: 'largo', arrivo: true }] };
  },
  // La staffetta: una bolina e una poppa a testa. La barca del comitato sta in mezzo: guardando il vento, alla sua sinistra si parte e alla sua destra si arriva, in poppa col gennaker su. Chi aspetta di partire vede arrivare il compagno a una ventina di metri
  staffetta({ L, w }) { return { boe: { 1: [[.7 * L, 0], ARANCIO] }, via: { c: [0, -w], n: [1, 0], w }, arrivo: { c: [0, 24], n: [-1, 0], w: 24 }, gambe: [{ tipo: 'su', boa: '1', lato: -1, nome: ['Boa di bolina'] }, { tipo: 'giu', arrivo: true }] }; },
  lunga({ L, w }) {
    const G = GIRI[L <= 200 ? 'corto' : L <= 300 ? 'medio' : 'lungo'], [sx, sy] = G.via, q = ([x, y]) => [sy - y, sx - x], punti = G.boe.map(b => q(b.p)), F = q(G.arrivo), n = G.tipi[0] === 'su' ? [1, 0] : uno(punti[0]), fine = uno(meno(F, punti[punti.length - 1]));
    return { centro: G.via, riva: ACQUA, boe: Object.fromEntries(G.boe.map((b, i) => [i + 1, [punti[i], b.lato < 0 ? ARANCIO : GIALLA, 2.1]])), via: { c: [0, 0], n, w }, arrivo: { c: F, n: fine, w: 30 }, gambe: [...G.boe.map((b, i) => ({ tipo: G.tipi[i], boa: String(i + 1), lato: b.lato, nome: [b.nome || 'Boa {0}', i + 1] })), { tipo: G.tipi[G.tipi.length - 1], arrivo: true }] };
  },
};
// La lunga distanza sull'Alto Garda, coi posti veri: metri est e nord del gioco (js/terra.js), boe tutte a dritta. Al massimo una decina di minuti col vento medio.
// Corto: davanti a Torbole una bolina sotto le Busatte, giu' alla foce del Sarca, e ritorno. Medio: una bolina, gennaker fino a San Nicolo' ai piedi del Brione, e indietro stretti. Lungo: si parte sotto il Corno di Bo', gennaker fin sotto la strada del Ponale, strambata, gennaker fino a Torbole
const GIRI = {
  corto: { via: [1180, 600], boe: [{ p: [1290, 270], lato: 1 }, { p: [760, 740], lato: 1, nome: 'Sarca' }], arrivo: [1150, 800], tipi: ['su', 'largo', 'largo'] },
  medio: { via: [1000, 700], boe: [{ p: [1190, 370], lato: 1 }, { p: [200, 1080], lato: 1, nome: 'San Nicolò' }], arrivo: [900, 890], tipi: ['su', 'largo', 'largo'] },
  lungo: { via: [960, -900], boe: [{ p: [-900, 150], lato: 1, nome: 'Ponale' }], arrivo: [820, 700], tipi: ['largo', 'largo'] },
};
// dove l'acqua finisce, un centinaio di metri prima della riva vera (data/terra.json): in giro antiorario, metri est e nord
const ACQUA = [[-1290, 1760], [-1110, 1270], [-1110, 560], [-1190, 230], [-1110, -60], [-1110, -760], [-1020, -1080], [-820, -1400], [-850, -2600], [1300, -2600], [1300, -1900], [1200, -1420], [1230, -1240], [1420, -830], [1540, -420], [1790, 40], [1690, 470], [1720, 820], [1450, 950], [1150, 1080], [840, 1160], [830, 1420], [690, 1500], [350, 1320], [90, 1330], [-150, 1540], [-880, 1560]];

// ---------- il vento della lunga distanza ----------
// L'Ora non e' uguale da riva a riva: sotto le rocce di Ponale e davanti al Corno di Bo' corre di piu', e in fondo al lago si apre, verso Riva da una parte e verso la valle del Sarca dall'altra. Quanto: stima, le fonti dicono dove e non quanto (docs/FONTI.md). Sempre uguale: dipende solo dal posto
export class Ora extends WindField {
  dove(x, y) { const ponale = smooth(-350, -1000, x) * smooth(-1500, -500, y) * smooth(1500, 700, y), corno = smooth(700, 1200, x) * Math.exp(-(((y + 1330) / 420) ** 2)), fondo = smooth(850, 1500, y); return { k: 1 + .14 * ponale + .08 * corno - .10 * fondo, g: 10 * smooth(-200, 1100, x) * smooth(-500, 900, y) - 8 * smooth(100, -1000, x) * smooth(100, 1400, y) }; }
  sample(x, y, t, out) { super.sample(x, y, t, out); const q = this.dove(x, y); out.tws *= q.k; out.twd += q.g * D; return out; }
}
// il vento di una partita: quello di sempre, o quello della lunga distanza
export const ventoDi = (percorso, vento, seme, dir) => (percorso === 'lunga' ? new Ora(vento, seme, dir) : new WindField(vento, seme, dir));

// ---------- le gambe misurate ----------
const NOMI_GAMBA = { su: 'bolina', largo: 'lasco', giu: 'poppa' };
// ogni gamba: da dove (da) a dove (P), con che rotta (d1, un verso lungo uno; T0, radianti), quanto e' lunga e a quanti metri di percorso comincia (S). La prima e' la partenza, l'ultima chi e' arrivato
export function misura(F) {
  const q = id => F.boe[id][0], G = [{ leg: 'via', tipo: F.gambe[0].tipo, P: F.via.c }, ...F.gambe.map(g => ({ lap: 1, ...g, leg: g.arrivo ? 'arrivo' : NOMI_GAMBA[g.tipo] })), { leg: 'fine' }]; let S = 0, da = F.via.c;
  G.forEach((g, k) => { g.k = k; if (!k || g.leg === 'fine') return; g.P = g.arrivo ? F.arrivo.c : g.porta ? piu([0, 0], piu(q(g.porta[0]), q(g.porta[1])), .5) : q(g.boa); g.da = da; g.d1 = g.tipo === 'su' ? [1, 0] : g.tipo === 'giu' ? [-1, 0] : uno(meno(g.P, da)); g.T0 = Math.atan2(-(g.P[1] - da[1]), g.P[0] - da[0]); g.S = S; g.x0 = per(da, g.d1); g.lungo = per(g.P, g.d1) - g.x0; S += g.lungo; da = g.P; });
  return { G, S };
}
// Metri di percorso gia' fatti, per chi conosce solo lo stato che viaggia in rete: s ha gamba (leg, e in lap il giro o, nei percorsi nuovi, il numero della gamba) e posto nel lago; c com'e' la stanza. Gli stessi conti di Race.strada (js/ai.js) e Giro.strada (js/percorsi.js)
const fatti = new Map();
export function strada(s, c) {
  const [cx, cy] = luogo(c.luogo).campo, che = percorsoBuono(c.percorso, c.luogo), len = c.len; if (che === 'bastone') { const a = cy - s.y, giu = 80; return (s.lap - 1) * 2 * (len + giu) + ({ poppa: 2 * len - a, arrivo: 2 * (len + giu) + a }[s.leg] ?? a); }
  const id = [che, len, c.laps, c.barca, c.luogo].join(); let M = fatti.get(id); if (!M) { const P = scheda(c.barca), F = TRACCIATI[che]({ L: len, giri: c.laps, w: 20, B: P.L, due: P.trapezi > 1 }); M = { F, c: F.centro || [cx, cy - (F.giu || 0)], ...misura(F) }; if (fatti.size > 40) fatti.clear(); fatti.set(id, M); }
  const p = [M.c[1] - s.y, M.c[0] - s.x], g = s.leg === 'via' ? M.G[0] : s.leg === 'fine' ? M.G[M.G.length - 1] : M.G[clamp(s.lap | 0, 1, M.G.length - 2)]; return g.leg === 'fine' ? 1e5 : g.leg === 'via' ? per(meno(p, M.F.via.c), M.F.via.n) : g.S + per(p, g.d1) - g.x0;
}
