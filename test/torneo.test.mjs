// Tornei. Prima il punteggio (js/punti.js): classifiche vere, pubblicate dai circoli, rifatte dall'ordine d'arrivo e confrontate casella per casella. In fondo le stanze: test/rete/torneo.mjs. node test/torneo.test.mjs
import { classifica, SCARTI, SENZA } from '../js/punti.js';
let ok = 0, no = 0; const v = (n, c, x = '') => { if (c) ok++; else { no++; console.log('NO  ' + n, x); } };
// Ogni riga e' una barca, dalla prima all'ultima: posto | punti delle prove come stanno sul foglio, lo scarto fra parentesi e la sigla attaccata | totale e netto. Nessun nome: solo numeri
const FOGLI = [
  { nome: '29er Triple Crown 2018, Lough Ree: 8 barche, 7 prove, uno scarto', fonte: 'https://www.sailwave.com/results/Lough_Ree_29er_Triple_Crown_Event_2018.htm', righe: `
1 | 1 1 2 1 (4) 3 1 | 13 9
2 | 2 2 1 (5) 3 2 3 | 18 13
3 | 3 (5) 3 3 1 1 5 | 21 16
4 | 4 3 4 (6) 6 4 2 | 29 23
5 | (7) 4 5 4 2 5 4 | 31 24
6 | 5 (7) 6 2 5 6 6 | 37 30
7 | 6 6 (8) 7 8 8 8 | 51 43
8 | (8) 8 7 8 7 7 7 | 52 44` },
  // due barche insieme in due prove (A7); pari a 37 e decide il miglior piazzamento (A8.1)
  { nome: 'ILCA Lakeland and Border Grand Prix, Derwent Reservoir: 21 barche, 5 prove, uno scarto', fonte: 'https://www.sailwave.com/results/DRSC%20ILCA%20Lakeland%20and%20Border%20Grand%20Prix.htm', righe: `
1 | (1) 1 1 1 1 | 5 4
2 | (3) 2 2 2 2 | 11 8
3 | 2 (3) 3 3 3 | 14 11
4 | 4 5 (11) 4 6 | 30 19
5 | (12) 4 9 7 4 | 36 24
6 | (8) 6 6 8 5 | 33 25
7 | (11) 9 7 5 9 | 41 30
8 | (15) 7 5 9 10 | 46 31
9 | 6 13 4 11 (14) | 48 34
10 | 5 (14) 8 13 11 | 51 37
11 | 7 11 (16.5) 12 7 | 53.5 37
12 | 16 8 10 6 (22DNC) | 62 40
13 | 9 (12) 12 10 12 | 55 43
14 | 10 10 13 14 (16) | 63 47
15 | 13 15 (18) 16 8 | 70 52
16 | 14 (17.5) 15 15 13 | 74.5 57
17 | (18) 16 14 18 18 | 84 66
18 | (19) 17.5 16.5 17 17 | 87 68
19 | 17 19 (20) 19 15 | 90 70
20 | 20 20 21 20 (22DNC) | 103 81
21 | 21 (22NSC) 19 22RET 22RET | 106 84` },
  // tre volte due barche con gli stessi piazzamenti: decide l'ultima prova diversa, anche se e' lo scarto (A8.2). E dieci barche che non hanno mai finito restano pari
  { nome: 'Poole Week 2025, Slow Handicap: 28 barche, 5 prove, uno scarto', fonte: 'https://www.sailwave.com/results/Parkstone/pooleweek2025OrangeDivision.html', righe: `
1 | 1 1 (3) 1 1 | 7 4
2 | 4 2 1 (5) 4 | 16 11
3 | 5.5 5 4 3 (29DNC) | 46.5 17.5
4 | (29DNC) 9 2 4 6 | 50 21
5 | 5.5 6 5 (29DNC) 8 | 53.5 24.5
6 | 2 4 (29DNC) 29DNC 3 | 67 38
7 | (29DNC) 29DNC 29DNC 2 2 | 91 62
8 | 3 7 (29DNC) 29DNC 29DNC | 97 68
9 | 8 8 (29DNC) 29DNC 29DNC | 103 74
10 | (29RET) 3 29DNC 29DNC 29DNC | 119 90
11 | (29DNC) 29DNC 29DNC 29DNC 5 | 121 92
12 | (29DNC) 29DNC 29DNC 29DNC 7 | 123 94
13 | 7 (29DNS) 29DNC 29DNC 29DNC | 123 94
14 | 9 (29DNC) 29DNC 29DNC 29DNC | 125 96
15 | (29RET) 10 29DNC 29DNC 29DNC | 126 97
16 | 10 (29DNF) 29DNC 29DNC 29DNC | 126 97
17 | (29DNF) 11 29DNC 29DNC 29DNC | 127 98
18 | 11 (29DNF) 29DNC 29DNC 29DNC | 127 98
19 | (29RET) 29DNC 29DNC 29DNC 29DNC | 145 116
19 | (29DNC) 29DNC 29DNC 29NSC 29NSC | 145 116
19 | (29RET) 29RET 29DNC 29DNC 29DNC | 145 116
19 | (29DNC) 29RET 29DNC 29DNC 29DNC | 145 116
19 | (29RET) 29DNC 29DNC 29DNC 29DNC | 145 116
19 | (29DNC) 29DNC 29DNC 29DNC 29DNC | 145 116
19 | (29DNC) 29DNC 29DNC 29DNC 29DNC | 145 116
19 | (29DNC) 29DNC 29DNC 29DNC 29DNC | 145 116
19 | (29DNC) 29DNC 29DNC 29DNC 29DNC | 145 116
19 | (29DNC) 29DNF 29DNC 29DNC 29DNC | 145 116` },
  // partenze anticipate; due peggiori uguali, si scarta la prima corsa (A2.1); pari a 27 (A8.1)
  { nome: 'RS200, Hayling Island, 29 marzo 2025: 13 barche, 6 prove, uno scarto', fonte: 'https://hisc.co.uk/media/18433/rs200-29th-march.html', righe: `
1 | 1 3 2 1 1 (5) | 13 8
2 | 4 2 1 2 (8) 1 | 18 10
3 | 3 (4) 4 3 2 2 | 18 14
4 | 5 1 6 6 (14RET) 8 | 40 26
5 | (11) 8 3 4 3 9 | 38 27
6 | 7 7 5 (10) 4 4 | 37 27
7 | 8 6 (14OCS) 5 5 7 | 45 31
8 | 2 (14UFD) 14OCS 8 6 3 | 47 33
9 | (9) 5 7 9 7 6 | 43 34
10 | 6 (10) 8 7 9 10 | 50 40
11 | 10 9 9 (14OCS) 11 11 | 64 50
12 | (12) 11 10 11 12 12 | 68 56
13 | 13 (14UFD) 11 12 10 13 | 73 59` },
  // istruzioni con due scarti; pari a 36 (A8.1)
  { nome: 'Poole Week 2025, Dart 18: 10 barche, 8 prove, due scarti', fonte: 'https://www.sailwave.com/results/Parkstone/pooleweek2025OrangeDivision.html', scarti: () => 2, righe: `
1 | (3) 2 (5) 1 1 1 1 1 | 15 7
2 | (4) (4) 3 2 2 3 2 2 | 22 14
3 | 1 1 1 (11DNC) (11DNC) 11DNC 11DNC 11DNC | 58 36
4 | (11DNC) (11DNC) 4 4 3 11DNC 11DNC 3 | 58 36
5 | 2 3 2 (11DNC) (11DNC) 11DNC 11DNC 11DNC | 62 40
6 | 5 5 7 (11DNC) (11DNC) 11DNC 11DNC 6 | 67 45
7 | (11DNC) (11DNC) 6 3 11RET 4 11DNS 11DNC | 68 46
8 | 7 7 8 (11DNC) (11DNC) 11DNC 11DNC 5 | 71 49
9 | (11DNC) (11DNC) 11DNC 11DNC 11DNC 2 11DNC 4 | 72 50
10 | 6 6 (11RET) (11DNC) 11DNC 11DNC 11DNC 11DNC | 78 56` },
];
// dal foglio all'ordine d'arrivo: chi ha un posto si mette in fila per punti, chi ha gli stessi punti e' arrivato insieme
const leggi = f => f.righe.trim().split('\n').map((r, id) => { const [posto, prove, tot] = r.split('|').map(x => x.trim()); return { id, posto: +posto, celle: prove.split(/\s+/).map(c => { const m = c.match(/^(\()?([\d.]+)([A-Z]*)\)?$/); return { p: +m[2], ...(m[3] ? { sigla: m[3] } : null), ...(m[1] ? { via: true } : null) }; }), tot: +tot.split(' ')[0], netto: +tot.split(' ')[1] }; });
const arrivi = (F, k) => { const C = F.filter(r => !r.celle[k].sigla).sort((a, b) => a.celle[k].p - b.celle[k].p), A = []; for (const r of C) { const u = A.at(-1); if (u && F[u[0]].celle[k].p === r.celle[k].p) u.push(r.id); else A.push([r.id]); } return { arrivi: A, sigle: Object.fromEntries(F.filter(r => r.celle[k].sigla).map(r => [r.id, r.celle[k].sigla])) }; };
for (const f of FOGLI) {
  const F = leggi(f), P = F[0].celle.map((_, k) => arrivi(F, k)), mischia = F.map(r => r.id).sort((a, b) => (a * 7919) % 31 - (b * 7919) % 31 || a - b), C = classifica(mischia, P, f.scarti ? { scarti: f.scarti } : {}); // gli iscritti in un ordine qualsiasi: la classifica non deve dipendere da quello
  const righe = C.map(r => [F[r.id], r]), uguali = (a, b) => JSON.stringify(a.celle.map(c => [c.p, c.sigla || '', !!c.via])) === JSON.stringify(b.celle.map(c => [c.p, c.sigla || '', !!c.via]));
  v(f.nome + ': tutte le caselle, scarti e sigle compresi', righe.every(([a, b]) => uguali(a, b)), righe.filter(([a, b]) => !uguali(a, b)).map(([a, b]) => a.posto + ': ' + JSON.stringify(b.celle)).slice(0, 2).join('  ')); v(f.nome + ': totali e netti', righe.every(([a, b]) => a.tot === b.tot && a.netto === b.netto), righe.filter(([a, b]) => a.tot !== b.tot || a.netto !== b.netto).map(([a, b]) => `${a.posto}: ${a.tot} ${a.netto} foglio, ${b.tot} ${b.netto}`).join('; ')); v(f.nome + ': i posti', righe.every(([a, b]) => a.posto === b.posto), righe.filter(([a, b]) => a.posto !== b.posto).map(([a, b]) => a.posto + '->' + b.posto).join());
}
// --- le regole una per una ---
const riga = (C, id) => C.find(r => r.id === id), punti = r => r.celle.map(c => (c.via ? `(${c.p}${c.sigla || ''})` : c.p + (c.sigla || ''))).join(' '), ordine = C => C.map(r => r.id).join('');
v('A2.1: nessuno scarto fino a tre prove, uno da quattro', [0, 1, 2, 3, 4, 5, 8, 12].map(SCARTI).join('') === '00001111'); { const P = ['ABC', 'BAC', 'CAB', 'ABC'].map(x => ({ arrivi: [...x] })), T = classifica(['A', 'B', 'C'], P.slice(0, 3)), Q = classifica(['A', 'B', 'C'], P); v('tre prove: contano tutte', T.every(r => r.celle.every(c => !c.via) && r.tot === r.netto)); v('quattro: via la peggiore', punti(riga(Q, 'A')) === '1 (2) 2 1' && riga(Q, 'A').tot === 6 && riga(Q, 'A').netto === 4 && punti(riga(Q, 'C')) === '(3) 3 1 3'); }
v('nessuna prova: tutti primi a zero', classifica(['A', 'B'], []).every(r => r.posto === 1 && r.netto === 0)); v('una prova sola non si scarta mai', classifica(['A'], [{ arrivi: ['A'] }], { scarti: () => 3 })[0].netto === 1);
{ const C = classifica([1, 2, 3, 4, 5], [{ arrivi: [2, 1], sigle: { 3: 'DNF', 4: 'OCS' } }]); v('A5.2: senza posto valgono gli iscritti piu’ uno, chi manca e’ DNC', punti(riga(C, 3)) === '6DNF' && punti(riga(C, 4)) === '6OCS' && punti(riga(C, 5)) === '6DNC' && C[2].posto === 3 && C[4].posto === 3); }
{ const C = classifica(['A', 'B', 'C', 'D'], [{ arrivi: ['A', ['B', 'C'], 'D'] }]); v('A7: chi arriva insieme si divide i punti, e chi segue non sale', punti(riga(C, 'B')) === '2.5' && punti(riga(C, 'C')) === '2.5' && punti(riga(C, 'D')) === '4' && riga(C, 'B').posto === 2 && riga(C, 'C').posto === 2 && riga(C, 'D').posto === 4); }
{ const C = classifica(['A', 'B', 'C'], [{ arrivi: ['A', 'B', 'C'], sigle: { A: 'DSQ' } }]); v('A6.1: squalificato dopo l’arrivo, gli altri salgono', ordine(C) === 'BCA' && punti(C[0]) === '1' && punti(C[2]) === '4DSQ'); }
{ const C = classifica(['A', 'B', 'C'], [{ arrivi: ['A', 'B', 'C'], sigle: { C: 'RDG' }, punti: { C: 1.5 } }]); v('A6.2: una riparazione non sposta gli altri', punti(riga(C, 'A')) === '1' && punti(riga(C, 'B')) === '2' && punti(riga(C, 'C')) === '1.5RDG'); }
{ const P = ['AB', 'AB', 'AB', 'BA'].map(x => ({ arrivi: [...x] })); P[3].sigle = { A: 'DNE' }; v('90.3 b: la DNE non si scarta, si scarta la peggiore delle altre', punti(riga(classifica(['A', 'B'], P), 'A')) === '(1) 1 1 3DNE'); }
{ const C = classifica(['A', 'B'], ['AB', 'BA'].map(x => ({ arrivi: [...x] }))); v('A8.2: pari in tutto, decide l’ultima prova', ordine(C) === 'BA' && C[0].posto === 1 && C[1].posto === 2); }
{ const C = classifica([...'ABCDEF'], ['ABCDEF', 'BACDEF', 'CDAEFB', 'CDBEAF'].map(x => ({ arrivi: [...x] }))), a = riga(C, 'A'), b = riga(C, 'B'); v('A8.1 non guarda gli scarti, A8.2 si’', punti(a) === '1 2 3 (5)' && punti(b) === '2 1 (6) 3' && a.netto === 6 && b.netto === 6 && b.posto === a.posto - 1); } // con gli scarti in A8.1 vincerebbe A (5 meglio di 6); invece sono pari, e nell'ultima prova B ha 3 e A il suo scarto 5
v('chi non e’ iscritto non conta', ordine(classifica(['A', 'B'], [{ arrivi: ['X', 'B', 'A'] }])) === 'BA' && riga(classifica(['A', 'B'], [{ arrivi: ['X', 'B', 'A'] }]), 'B').netto === 1); v('le sigle senza posto', SENZA.length === 10 && !SENZA.includes('RDG'));
console.log(`${FOGLI.length} classifiche pubblicate, ${FOGLI.reduce((s, f) => s + leggi(f).length, 0)} barche. ${ok} giuste, ${no} sbagliate`); if (no) process.exitCode = 1;
await import('./rete/torneo.mjs');
