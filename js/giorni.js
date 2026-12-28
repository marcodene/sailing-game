// Che giorno e', e che regata c'e' quel giorno: vento, onde e percorso escono dalla data, uguali per tutto il mondo senza chiedere niente a nessuno. Nessuna dipendenza: lo legge anche la porta del servizio, che deve restare leggera.
export const FUSO = 'Europe/Rome';
let orologio = null; export const giornoDi = ms => (orologio ||= new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' })).format(ms); // 2026-12-28: il giorno di qui, uguale per tutto il mondo
export const giornoBuono = g => { if (typeof g !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(g)) return false; const t = Date.parse(g + 'T12:00:00Z'); return t === t && new Date(t).toISOString().slice(0, 10) === g; };
const numero = g => Math.round((Date.parse(g + 'T12:00:00Z') - Date.UTC(2026, 0, 5, 12)) / 864e5); // 0 e' lunedi' 5 gennaio 2026
// un dado che da' gli stessi numeri a tutti: il testo e' il seme
function dado(testo) { let h = 2166136261; for (let i = 0; i < testo.length; i++) h = Math.imul(h ^ testo.charCodeAt(i), 16777619); return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// Ogni settimana ha un giorno di ciascun tipo, in ordine sempre diverso: non capitano tre giorni di fila di poco vento
const TIPI = [
  r => ({ mean: r(6, 9), gust: r(20, 35) / 100, gustFreq: .45, lull: r(20, 35) / 100, lullFreq: .45, shift: r(5, 9), waves: .25 }),
  r => ({ mean: r(10, 12), gust: r(20, 35) / 100, gustFreq: .5, lull: r(20, 30) / 100, lullFreq: .35, shift: r(4, 8), waves: .45 }),
  r => ({ mean: r(12, 14), gust: r(20, 30) / 100, gustFreq: .45, lull: r(15, 30) / 100, lullFreq: .35, shift: r(5, 10), waves: .45 }),
  r => ({ mean: r(11, 14), gust: r(40, 55) / 100, gustFreq: .75, lull: r(35, 50) / 100, lullFreq: .6, shift: r(7, 11), waves: .5 }),
  r => ({ mean: r(15, 18), gust: r(20, 30) / 100, gustFreq: .5, lull: r(15, 25) / 100, lullFreq: .3, shift: r(4, 7), waves: .65 }),
  r => ({ mean: r(19, 22), gust: r(15, 25) / 100, gustFreq: .5, lull: r(10, 20) / 100, lullFreq: .3, shift: r(3, 6), waves: .65 }),
  r => ({ mean: r(10, 14), gust: r(10, 25) / 100, gustFreq: .4, lull: r(10, 20) / 100, lullFreq: .3, shift: r(3, 6), waves: .6, onda: r(4, 8) / 2, ogni: r(8, 11) }),
];
// il percorso si sceglie perche' la regata duri circa cinque minuti: lato in metri, giri. PASSO: nodi di vento, poi metri al secondo verso il vento e via dal vento, tenuti da una persona finta alla tastiera (test/rete/persone.mjs); il computer ci mette un quinto di meno
const LATI = [120, 180, 260, 360], PASSO = [[6, 1.04, 1.35], [9, 1.35, 2.1], [12, 1.65, 3.15], [15, 1.9, 4.15], [19, 2.1, 5.1], [23, 2.15, 5.5]];
export const durata = (kn, len, laps) => { let i = 0; while (i < PASSO.length - 2 && PASSO[i + 1][0] < kn) i++; const [a, b] = [PASSO[i], PASSO[i + 1]], k = Math.max(0, Math.min(1, (kn - a[0]) / (b[0] - a[0]))), su = a[1] + (b[1] - a[1]) * k, giu = a[2] + (b[2] - a[2]) * k; return (laps * (len + 80)) / su + (laps * (len + 80)) / giu + laps * 28; };
const memo = new Map(); export function condizioni(giorno) {
  let c = memo.get(giorno); if (c) return c; const n = numero(giorno), w = Math.floor(n / 7), S = dado('settimana ' + w), L = TIPI.map((_, i) => i); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(S() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
  const d = dado('regata ' + giorno), r = (a, b) => a + Math.floor(d() * (b - a + 1)), wind = TIPI[L[n - w * 7]](r), P = LATI.flatMap(len => [1, 2].map(laps => ({ len, laps, s: Math.abs(durata(wind.mean, len, laps) - 300) }))).sort((a, b) => a.s - b.s), q = P[d() < .7 || P[1].s > 60 ? 0 : 1];
  memo.set(giorno, c = { giorno, seed: 1 + Math.floor(d() * 99999), wind, len: q.len, laps: q.laps }); return c;
}
