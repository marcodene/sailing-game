// Le vele, striscia per striscia: quanto spinge un pezzo di vela con quell'angolo e quella pancia, e che forma prende la randa con le sue regolazioni. Formule uguali per tutte le barche; i numeri di ognuna stanno nella sua scheda (js/barche/).
// Nessun codice grafico. Chi somma le strisce, coi loro bracci, e' js/physics.js; l'aria che una vela manda all'altra e' js/influssi.js
import { clamp, smooth } from './wind.js';
const D = Math.PI / 180;

// --- profilo di una striscia di vela ------------------------------------
// I tipi di vela. Ogni numero ha accanto, con la c in fondo, quanto ci aggiunge la pancia (0..1). aM: gradi d'attacco a cui tira di piu'; lo: quando l'inferitura smette di sbattere; cl: portanza massima; a0: gradi di portanza che la pancia fa anche a vela in filo; da, a: fra che gradi la vela passa da floscia a piena
// st: gradi oltre aM per stallare del tutto; dst: freno di piatto; piena: 1 se una vela grassa che spinge poco frena di piu' (dietro all'albero l'aria si stacca)
export const TIPI = {
  steccata: { aM: 16.5, aMc: 4, lo: 2, loc: 2.5, cl: 1.10, clc: .42, a0: 2, a0c: 3, da: -2, dac: 2, a: 5, ac: 2, st: 16, dst: 1.28, piena: 1 }, // randa e fiocco con le stecche, dietro un albero o uno strallo
  // infilata sull'albero con la tasca, stecche corte: il tubo davanti si prende un po' di spinta. Tutta la forza che fa e' misurata sul Laser in galleria: CL 1,30-1,36 a 28,5 gradi (Flay 1992, corretto da Day 2017)
  tasca: { aM: 17, aMc: 4, lo: 2, loc: 2.5, cl: 1.00, clc: .37, a0: 2, a0c: 3, da: -2, dac: 2, a: 5, ac: 2, st: 14, dst: 1.30, piena: 1 },
  gennaker: { aM: 14.5, aMc: 0, lo: 6, loc: 0, cl: 1.55, clc: 0, a0: 0, a0c: 0, da: 4, dac: 0, a: 10, ac: 0, st: 24, dst: 1.35, piena: 0 },
};
// a in gradi (>=0), camber 0 piatta .. 1 grassa. Scrive S.cl, S.cd, S.fill
export const S = { cl: 0, cd: 0, fill: 0, st: 0 };
export const DIN = { a: 8, cl: .30, giu: 4.0, su: .9 }; // portanza dinamica: gradi e forza in piu', secondi prima che il flusso si stacchi, secondi per riattaccarsi
export function sail(a, camber, AR, kInd, T, mem = a) { // mem: angolo a cui il flusso si e' gia' adattato; se la vela viene aperta in fretta il flusso resta attaccato qualche secondo di piu'
  // oltre 90 gradi il flusso arriva dalla balumina: la spinta cala e si inverte
  if (a > 90) a = 90 + (a - 90) * 1.8;
  const dy = clamp((a - mem) / DIN.a, 0, 1);
  const aMax = T.aM + T.aMc * camber + DIN.a * dy, lo = T.lo + T.loc * camber;
  const clM = (T.cl + T.clc * camber) * (1 + DIN.cl * dy);
  const fill = smooth(lo - 2, lo + 4, a);
  // la pancia fa portanza anche con la corda quasi in filo al vento. Quando l'inferitura comincia a sbattere (fill) il resto della vela, tenuto dalle stecche, tira ancora: la forza se ne va piano, non di colpo
  const a0 = T.a0 + T.a0c * camber, tiene = smooth(T.dac * camber + T.da, T.ac * camber + T.a, a);
  const att = clM * Math.sin(Math.PI / 2 * Math.min((a + a0) / (aMax + a0), 1)) * tiene;
  let s = 0, st = 0, dst = 0; if (a > aMax + 2) { const r = Math.min(a, 180) * D; s = smooth(aMax + 2, aMax + T.st, a); st = 1.12 * Math.sin(2 * r); dst = T.dst * Math.sin(r) ** 2; } // fino a li' il flusso e' attaccato
  S.cl = att * (1 - s) + st * s;
  // ogni pancia ha la sua portanza giusta: quella con cui l'aria entra in filo all'inferitura. Una vela grassa che deve spingere poco, perche' c'e' troppo vento, lavora con un angolo troppo piccolo: dietro all'albero l'aria si stacca e frena (Marchaj, lamine curve; Milgram 1971). E' per questo che col vento forte si smagrisce
  const piena = T.piena ? Math.max(0, .55 + .95 * camber - att) : 0;
  S.cd = .014 + .018 * camber + .07 * (1 - tiene) + att * att * (1 - s) / (Math.PI * AR) * kInd + dst * s + .055 * piena * piena * (1 - s) * tiene;
  S.fill = fill; S.st = smooth(aMax + .8, aMax + 6.5, a); return S;
}

// --- la forma della randa, dalle regolazioni ----------------------------
// Chi tira giu' il boma e' il vang, oppure la scotta quando il boma e' quasi al centro.
// Il cunningham piega la cima dell'albero: la balumina in alto si apre e scarica, la meta' alta si smagrisce, il grasso va avanti. Il vang piega l'albero in basso e smagrisce la meta' bassa. Le stesse formule servono a regola.js, per dire dove sarebbe la forma migliore
export const giuBoma = (scotta, vang) => Math.max(vang, smooth(.72, .98, scotta) * .85);
// Quelle che dipendono dalla barca, fatte dalla sua scheda (R: scheda.randa). qA: pressione del vento, in pascal. Col vento il tessuto cede e la vela si gonfia da sola: quello che non si tira diventa pancia
export function formaRanda(R) {
  const [t0, t1, t2, t3, t4, t5] = R.sverg, [c0, c1, c2] = R.piegaC, [B, A] = R.pancia, [m, k, e] = R.scotta;
  // giu(d, vang): quanto e' tirato giu' il boma a d gradi, con la scotta che lo tiene li'. Oltre largo la scotta non lo tira giu' per niente
  const limScotta = d => clamp(1 - Math.pow(clamp((d - m) / k, 0, 1), 1 / e), 0, 1), largo = m + k * Math.pow(.28, e) + 1;
  return {
    svergV: (giu, qA) => (t0 + t1 * (1 - giu) * (t2 + t3 * smooth(t4, t5, qA))) * D, svergC: (cun, qA) => c0 * D * cun * smooth(c1, c2, qA),
    // i: quale striscia, dal basso; 0 piatta .. 1 grassa
    grasso: (i, out, vang, cun, qA = 0) => { const p = smooth(18, 95, qA); return clamp(i < R.basse ? B[0] - B[1] * out - B[2] * vang - B[3] * cun + B[4] * p * (1 - out) * (1 - B[5] * vang) : A[0] - A[1] * out - A[2] * vang - A[3] * cun + A[4] * p * (1 - cun) * (1 - A[5] * vang), 0, 1.25); },
    limBoma: scotta => (m + k * Math.pow(1 - scotta, e)) * D, limScotta, giu: (d, vang) => (d > largo ? Math.max(vang, 0) : giuBoma(limScotta(d), vang)),
  };
}
