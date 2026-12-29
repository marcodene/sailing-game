// Il 49er in numeri. Due persone, tutte e due al trapezio, randa, fiocco e gennaker. Scafo e pale con le formule che valgono per tutte (js/moto.js). Che cosa vuol dire ogni voce: js/barche/29er.js
// Misure, pesi e posti dalla scheda del modello 3D (ramo della grafica, data/barche/49er: regole di classe 2005 e in vigore, manuale, costruttori). [r] regola, [m] misura pubblica o dal modello, [s] stima, [29] come sul 29er, che ha lo stesso tipo di armo
import { clamp, lerp, smooth } from '../wind.js';
import { tabella } from '../polare.js';
import { FORME } from './forme.js';
const F = FORME['49er'];
const LASCO = [[6, 130], [8, 134], [10, 137], [12, 139], [14, 138], [16, 140], [18, 140], [20, 143], [22, 144], [24, 146]], tra = (x, L) => { let i = 0; while (i < L.length - 2 && L[i + 1][0] < x) i++; const [a, b] = [L[i], L[i + 1]]; return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]), 0, 1)); }; // col gennaker: nodi di vento e gradi che rendono di piu', provati

export const S49 = {
  id: '49er', nome: '49er', persone: 2, comandi: ['main', 'jib', 'gen', 'vang', 'out', 'cun', 'der'],
  mBoat: 133, mMan: 82.5, L: 4.99, beam: 2.892, mast: 8.58, mastX: .06, bowX: 2.49, sternX: -2.495, poleX: 4.345, // 94 kg lo scafo con ali e telaio [r], armata 125-133; equipaggio 165 [m]
  xg: -.45, // baricentro della barca vuota [s]

  main: F.randa.strisce, jib: F.fiocco.strisce, gen: [{ z: 1.67, a: 13.7, c: 5.9, f: 0 }, { z: 4.02, a: 13.5, c: 5.6, f: .5 }, { z: 6.58, a: 10.0, c: 3.7, f: 1 }], // gennaker: 37,2 m2 [r], divisi come sul 29er
  alb: z => .143 - .113 * (z - .273) - .0013 * (z - .273) ** 2, str: z => 2.283 - .4976 * (z - .526), gx: z => { const v = clamp((z - .492) / 6.986, 0, 1); return 4.345 - 5.01 * v + 1.11 * Math.sin(Math.PI * Math.pow(v, .8)); }, // dal modello [m]
  randa: { area: 16.1, AR: 6.0, bordi: F.randa.bordi, ce: [2, 7], scotta: [3, 77, 1.35], sverg: [2.5, 27, .35, .65, 5, 55], piegaC: [6.5, 6, 50], pancia: [[.95, .85, .42, .10, .25, .5], [.72, .25, .24, .40, .20, .4]], basse: 2 }, // [29]
  fiocco: { area: 5.1, AR: 9.5, bordi: F.fiocco.bordi, grasso: .5, chiuso: 11.5, corsa: 28, sv: [3, 8] },
  gennaker: { area: 37.2, AR: 5.2, bordi: [.49, 2.83, 5.23, 7.48], grasso: .9, a: 6.5, b: 10, buono: 13, riapre: 6, base: 5.6, largo: 3.0, scotta: [14, 66], su: 3.5, giu: 3.6, ce: 3.9 },
  boma: { L: 2.98, z: 1.5, d: .08, x: -.08, pezzi: [[4.5, 1.5, 1.5], [1.7, 1.35, 2.43], [1.5, 1.2, 4.16], [1.3, .95, 5.89], [1.0, .65, 7.58]], I: 3.5, giro: 22 },
  aria: { x: .70, trap: .22, y: 2.1, z: .6, a: 0, sbanda: .75 }, scia: { h: 6.4, hs: 8, cx: 1.1, x: [-1, .9, 1.7], q: [2.2, 6.2] }, // [s]
  albero: { tira: [70, 95], sartia: { x: -.589, z: 6.379 }, sezione: .0032, riempie: 60 },

  pale: [ // 1,2 e 0,8 m sotto lo scafo [m]; corde dal modello [s]
    { che: 'deriva', x: -.22, alto: -.14, basso: -1.34, c: .29, cd0: .0090, sp: .032, attaccata: true, resta: .13 },
    { che: 'timone', x: -2.93, alto: -.03, basso: -.82, c: .208, cd0: .0090, sp: .022, scia: .95 },
  ],
  // tara: il numero tarato (e non calcolato) di questa barca, sulle regate vere col GPS e sui tempi al miglio della classe 49er (docs/BARCA.md, «49er: tempi della classe»). gobba: quanta resta dell'onda prima della planata, che la formula, corretta sul Laser, esagera per uno scafo cosi' lungo e leggero
  scafo: { tipo: 'formule', forma: F, tara: { gobba: .25 }, ponte: .3, gal: { sf: .25, sg: .5 } }, // quanto tirano in su fiocco [29] e gennaker: la forza sta di traverso al filo della vela, che a un terzo della corda pende all'indietro di 28 gradi, e la tangente fa mezzo [s]. ponte: coperta liscia e prua sottile, l'acqua che ci passa sopra scivola via [s]
  rollio: { zg: .80, I: 1340 }, imbarda: 241, beccheggio: 700, // dai pesi della scheda, con l'aria attorno alle vele [s]

  resiste: { main: 150, jib: 360, gen: 130, albero: 6500, schianto: 2.3 }, allaga: { siede: 4100, sotto: .14, pieno: 260, avvisi: [25, 90, 190] },
  acquaCon: [1.05, 1.73], urti: { contorno: [[2.49, .02], [2.2, .11], [1.7, .29], [1.2, .47], [.7, .63], [.3, .75], [.09, 1.40], [-.6, 1.446], [-1.6, 1.446], [-2.47, 1.44], [-2.495, .75]], zb: .43, zf: -.14, I: [620, .9], roll: 1500, prua: 2, spigolo: [-2.4, 1.3], specchio: [-2.3, .7], palo: 2.7, alberi: [8.4, 6.5, 4.5, 2.5], cima: 8.7, vele: 8.8 },

  // --- equipaggio --- vanno al trapezio tutti e due. Metri dalla mezzeria: seduti sull'ala le anche arrivano poco dentro il suo bordo, che sta a 1,446 [m]; appesi, coi piedi sul bordo, il peso sta un metro scarso piu' fuori [s]. Il timoniere ha lo stick in mano e sta un filo meno disteso. zMan: quota del peso di chi sta a y metri dalla mezzeria: accucciato dentro, seduto sull'ala, appeso
  trapezi: 2, yCinghie: 1.42, yTrap: 2.40, yTrapH: 2.36, zMan: y => (y < 1.42 ? lerp(.55, .80, smooth(.3, 1.2, y)) : lerp(.80, .75, smooth(1.42, 1.9, y))), vBody: 1.9, dentro: 1.38, dentroH: 1.38, aggancia: 1.10, agganciaH: 1.10, sporge: 1.30, centro: 1.10,
  tasti: { timoniere: [0, .60, 1.25, 1.87, 2.36], prodiere: [0, .65, 1.38, 1.89, 2.40], filo: [2, 2] },
  daX: { crew: [-.65, .85], helm: [-1.25, .70] }, seduto: [1.3, 1.6, 1.38, 1.5], stringe: .09,
  risale: { crew: [-.95, -.35], helm: [-1.80, -1.35], y: [1.40, 1.0] },
  ali: { da: -2.48, a: .09, y: 1.446, y0: .80, sotto: .36, apre: 3.5 }, // [m]: salgono di 16 gradi dalla falchetta al bordo
  lungo: { H: [-1, 1.5], C: [-1, 1.5] }, xTim: f => (f > 1 ? -1.95 - (f - 1) * .86 : f >= 0 ? lerp(-1.25, -1.95, f) : lerp(-1.25, -.95, -f)), xPro: f => (f > 1 ? -1.50 - (f - 1) * 1.0 : f >= 0 ? lerp(-.65, -1.50, f) : lerp(-.65, -.25, Math.min(1, -f))), inPunta: () => 0,
  // quanti nodi puo' fare, misurati col marinaio al computer (node test/polare.mjs <cartella> 49er). Righe: vento 4 6 8 10 12 15 18 22; colonne in js/polare.js. Dove il marinaio non ci sta (di poppa piena a 4 nodi, al traverso a 22, e col gennaker troppo su sopra gli 8) i numeri seguono quelli vicini [s]
  possibile: tabella([[3.2, 3.5, 3.8, 4.1, 4.3, 4.6, 4.8, 4.7, 4.1, 2.9, 2.5, 2.3], [4.4, 4.7, 5, 5.5, 5.9, 7.5, 8.6, 8.6, 6.4, 4.5, 3.5, 3.1], [5.2, 5.9, 7.4, 8.1, 8.6, 9.7, 10.9, 11.9, 10.2, 6.2, 4.8, 4], [6.4, 7.6, 8.3, 8.9, 9.3, 10.7, 12.2, 12.9, 12.3, 9.1, 6.2, 5], [7.3, 8.2, 8.8, 9.4, 9.9, 11.5, 13.1, 13.8, 14.1, 10.6, 7, 5.6], [7.7, 8.6, 9.2, 10.2, 10.7, 12.3, 13.9, 15, 16, 13.7, 9.3, 6.6], [8.1, 9.1, 10, 10.8, 11.2, 12.9, 14.8, 16.2, 17.6, 15.6, 12.1, 8], [8.1, 9.1, 10, 10.8, 11.3, 13.3, 15.6, 16.8, 18, 17.9, 14.6, 12]],
    [[6.4, 6.3, 5.9, 5.6, 4.8, 4.3, 3.3], [11, 10.8, 10.8, 9.7, 8.6, 5.5, 4.7], [12.7, 13, 13, 13, 12.2, 8.3, 5.5], [13.5, 13.9, 14.1, 14.4, 14.2, 11.8, 7.3], [14.2, 14.9, 15.4, 15.8, 16, 14.7, 8.5], [15.2, 16.2, 17.2, 17.9, 18.2, 17.9, 13.5], [16, 17, 18, 19.3, 19.4, 20, 17], [16.5, 18, 19.5, 20.7, 21.9, 22.2, 20.5]]),
  marinaio: { // provato col marinaio al computer (js/ai.js)
    bolina: kn => 47.5 + 1.5 * smooth(9, 13, kn) + 2 * smooth(17, 23, kn), lasco: kn => tra(kn, LASCO), basta: 25, giuPrima: 25, giu: [60, 3], tuffo: [6, 3, 0, 0], guarda: [.6, -.1, .1, .25, 20], scalda: [20, 10], senza: kn => lerp(125, 135, smooth(14, 19, kn)), corre: 2.5, // senza gennaker non si va in poppa: piu' in giu' l'apparente passa dietro, la barca rolla e si corica. A 9 e a 14 nodi: a 140 gradi 3,2 e 2,9 nodi verso la boa e una scuffia ogni minuto, a 125 quattro e sei e nessuna. basta: nodi oltre i quali di testa sua non issa piu' il gennaker: e' il limite di vento della classe 29er. giuPrima: nodi da cui lo ammaina prima di strambare e lo riissa di la'. guarda: col vento forte la vela si lascia prima che la prua vada sotto: quanti secondi avanti si guarda, quanto sta sotto la coperta quando si comincia e quando si e' mollato tutto (metri, sotto zero e' ancora fuori), in quanti secondi si riprende, da quanti nodi. corre: quanto in fretta si muovono i corpi, in volte il 29er
   
    onda: { su: () => 124, giu: () => 140, da: 99, a: 0 }, // carica e scarica: qui non rende, si va dritti
    kd: 5, pesi: [[122, 2.8], [134, 2.2], [144, 1.3], [152, .7], [160, .3]], lasca: [9, .05, .015], poggia: [.32, .035, .015], torna: [10, .05, .018], fuori: [-3, .25, 14, .06, 2.4, 4.5, 40, .8, .01, .012, .008, .6, .12, .15], uomo: { vicino: 17, frena: 7, piano: 2, aspetta: 26, prova: 10, prua: 24, orza: [28, .035, .7] }, tardi: .3, pronti: .6, ruota: [4, 3, 30, 0, 3, 24, .2], passo: { strambata: { esce: 40, r2: 20 }, strambataF: { esce: 32, r2: 17, r1: 20, mdopo: .30 } }, plana: { gen: 6.5, largo: 8, bolina: 99 }, poppa: kn => lerp(1, 1.5, smooth(9, 13, kn)), // poppa: quanto indietro si va col gennaker in planata
    giro: (kn, su, gen) => (su ? lerp(4, 7, smooth(16, 21, kn)) : gen ? lerp(4, 30, smooth(7, 14, kn)) - 10 * smooth(15, 20, kn) : lerp(3, 8, smooth(12, 18, kn))),
    sale: [[4, 37, 42], [6, 52, 56], [8, 70, 80], [10, 74, 85], [12, 77, 93], [15, 74, 97], [18, 70, 97], [22, 67, 98]], linea: 5.0,
  },
  ingombro: { poppa: -2.52, prua: 2.52, alto: .58, basso: -.45, stretto: 2.1, punta: .37, specchio: -2.5, fianco: 1.3, dentro: 1.9, sale: [-2.2, .1], bordo: .565, presa: 1.81, mani: 1.71 },
  posti: { poppa: s => [-3.1, s * .60], deriva: s => [-.2, -s * 1.6], pozzetto: s => [-1.2, s * .9], posto: s => [-1.3, s * 1.1], cade: [-1.3, -.6] },
};
