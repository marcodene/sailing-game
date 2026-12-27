// L'Optimist in numeri. Un ragazzo, una vela tarchia, scafo a scatola con due specchi. Scafo e pale con le formule che valgono per tutte (js/moto.js). Che cosa vuol dire ogni voce: js/barche/29er.js
// Misure e pesi dalla scheda del modello 3D (ramo della grafica, data/barche/optimist: regole di classe e piani). [r] regola, [m] misura pubblica o dal modello, [s] stima
import { clamp, lerp, smooth } from '../wind.js';
import { FORME } from './forme.js';
const F = FORME.optimist;

export const OPTI = {
  id: 'optimist', nome: 'Optimist', persone: 1, comandi: ['main', 'vang', 'out', 'der'], // niente cunningham; la tensione del picco qui non c'e'
  mBoat: 48, mMan: 45, L: 2.30, beam: 1.13, mast: 2.41, mastX: .86, bowX: 1.15, sternX: -1.15, xg: .01, // scafo 35 kg [r], armata 48 [s]; un ragazzo di 45 kg vestito [s]

  main: F.randa.strisce, alb: z => (z < 2.4 ? .84 - .042 * z : .74 - .926 * (z - 2.4)), // davanti c'e' l'albero fino a 2,4 m, poi il picco che regge la penna [m]
  // 3,3 m2 [r]. AR dalla linea portante. Tutta cazzata la varea arriva sopra lo spigolo di poppa: non c'e' carrello, la scotta tira al centro solo tirando giu' il boma [s]
  randa: { tipo: 'tasca', area: 3.3, AR: 2.35, bordi: F.randa.bordi, ce: [1, 2.4], scotta: [10, 90, 1.35], sverg: [4, 26, .35, .65, 5, 55], piegaC: [0, 6, 50], pancia: [[.95, .85, .30, 0, .25, .5], [.80, .25, .20, 0, .20, .4]], basse: 1 },
  boma: { L: 2.06, z: .63, d: .04, x: .84, pezzi: [[1.3, 1.0, .63], [.6, .9, 1.1], [.9, .7, 1.95], [.4, .4, 2.7]], I: .6, giro: 6 },
  aria: { x: .36, trap: 0, y: .62, z: .40, a: 0, sbanda: .16 }, scia: { h: 2.3, hs: 3, cx: .5, x: [0, 0, 0], q: [1.0, 2.4] }, // [s]
  albero: { tira: [8, 0], sartia: { x: 0, z: 2.2 }, sezione: .0024, riempie: 200 }, // albero, picco e boma galleggiano

  pale: [ // tavole di compensato o vetroresina di 14,5 mm coi bordi arrotondati [r]; quanto scendono dal modello [s]
    { che: 'deriva', x: .14, alto: -.07, basso: -.78, c: .285, cd0: .014, sp: .0145, attaccata: true, resta: .10 },
    { che: 'timone', x: -1.25, alto: -.01, basso: -.45, c: .27, cd0: .014, sp: .0145, scia: .85 },
  ],
  scafo: { tipo: 'formule', forma: F, gal: { sf: 0, sg: 0 } },
  rollio: { zg: .27, I: 52 }, imbarda: 24, beccheggio: 38, // dai pesi [s]

  resiste: { main: 160, jib: 0, gen: 0, albero: 700, schianto: 6 }, allaga: { siede: 1860, sotto: .07, pieno: 200, avvisi: [15, 50, 110] },
  urti: { contorno: [[1.15, .30], [.9, .42], [.4, .54], [0, .565], [-.5, .55], [-1.15, .49]], zb: .37, zf: -.07, I: [60, .7], roll: 80, prua: .9, spigolo: [-1.0, .45], specchio: [-1.05, .45], palo: 1.15, alberi: [3.2, 2.4, 1.6], cima: 3.3, vele: 3.4 },

  yCinghie: .82, yTrap: 0, zMan: .42, vBody: 1.6, dentro: .5, // seduto sul bordo a .565 col busto fuori [s]
  seduto: [.45, .75, .50, .66], stringe: -.5,
  lungo: { H: [-1, 1.2], C: [0, 0] }, xTim: f => (f >= 0 ? lerp(-.36, -.72, f) : lerp(-.36, -.19, Math.min(1, -f))), xPro: () => 0, inPunta: () => 0,
  possibile: (kn, twa) => { const t = clamp(twa, 0, 180), v = 4.1 * (1 - Math.exp(-kn / 6.5)); return v * (t < 60 ? lerp(.62, .95, smooth(38, 60, t)) : lerp(1, .88, smooth(120, 180, t))) * smooth(24, 46, t); }, // [s]
  ingombro: { poppa: -1.17, prua: 1.17, alto: .37, basso: -.75, stretto: .9, punta: .3, specchio: -1.16, fianco: .8, dentro: 1.0, sale: [-1, .2], bordo: .34 },
  posti: { poppa: s => [-1.6, s * .4], deriva: s => [.1, -s * 1.0], pozzetto: s => [-.4, s * .35], posto: s => [-.35, s * .45] },
};
