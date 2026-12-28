// La polare: quanto puo' andare la barca a ogni andatura e con ogni vento. Serve all'assistente e al giudizio sulle regolazioni. Nessun codice grafico
import { clamp, lerp } from './wind.js';
// quanto si puo' andare, in nodi: la velocita' tenuta dal computer a ogni andatura e vento (test/polare.mjs). Righe: vento 4 6 8 10 12 15 18 22
const VENTI = [4, 6, 8, 10, 12, 15, 18, 22], ANG = [34, 38, 42, 46, 50, 60, 75, 90, 110, 130, 150, 170], ANGG = [100, 110, 120, 128, 136, 145, 155];
const SENZA = [[3.1, 3.2, 3.3, 3.4, 3.5, 3.7, 3.7, 3.7, 3.3, 3.3, 2.4, 1.9], [3.5, 3.8, 4, 4.1, 4.3, 4.5, 4.7, 4.7, 4.3, 3.5, 3.2, 2.3], [4, 4.3, 4.6, 4.8, 5.1, 5.6, 5.9, 6, 5.2, 4.1, 3.8, 3.5], [4.6, 5, 5.5, 5.9, 6.4, 7.3, 9.9, 9.7, 6.7, 5.1, 4.6, 4.6], [5.3, 5.8, 6.3, 6.8, 7.3, 8.2, 11, 12.3, 10.4, 7, 6.5, 5.3], [5.6, 6.1, 6.7, 7.9, 8.8, 10.5, 12.1, 13.7, 15.1, 10.7, 8.4, 6.3], [5.7, 6.4, 7, 8.5, 9.4, 11.3, 13.1, 14.7, 16.6, 13.6, 9.9, 7.6], [5.9, 6.6, 7.8, 9, 9.7, 11.9, 13.7, 15.7, 18.1, 16.2, 12.5, 9.4]];
const COLG = [[4.5, 4.4, 4.2, 4, 3.6, 3.2, 3], [6.6, 6.6, 6.2, 5.7, 4.7, 4.2, 3.7], [9, 8.8, 8.2, 7.6, 6.7, 5.3, 4.7], [11.3, 13, 13.3, 12.4, 8.8, 7, 6.2], [11.3, 13.8, 14.5, 14.9, 14.4, 8.3, 7.2], [10.3, 14.8, 16, 15, 17.2, 14.3, 9.5], [15.8, 16.1, 17.4, 18.4, 19.4, 17.5, 13.6], [16.1, 15.3, 16.8, 18, 21.3, 20.6, 16]];
const posto = (L, x) => { let i = 0; while (i < L.length - 2 && L[i + 1] < x) i++; return [i, clamp((x - L[i]) / (L[i + 1] - L[i]), 0, 1)]; };
// la polare di una barca dalle sue due tabelle, senza gennaker e col gennaker: righe e colonne sono quelle di sopra
export const tabella = (senza, col) => (kn, a, gen) => { const T = gen ? col : senza, [i, p] = posto(VENTI, kn), [j, q] = posto(gen ? ANGG : ANG, a); return lerp(lerp(T[i][j], T[i][j + 1], q), lerp(T[i + 1][j], T[i + 1][j + 1], q), p) * clamp(kn / 4, 0, 1); };
export const possibile = tabella(SENZA, COLG); // il 29er
