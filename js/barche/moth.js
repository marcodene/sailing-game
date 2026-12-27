// Un Moth coi foil, in numeri. Un uomo sulle ali, una vela, uno scafo largo 30 cm e due foil a T: quello davanti ha il flap comandato dalla bacchetta che tocca l'acqua a prua. Stesse formule di tutte le altre (js/moto.js, js/pale.js): i foil sono pale che spingono in su
// Findlay e Turnock 2008 (previsione di velocita' di un Moth: scafo, ali, vela, foil, montanti) e Day, Cocard e Troll 2019 (foil a T di un Bladerider in vasca: misure, portanza, pelo libero) [m]; [s] stima. Che cosa vuol dire ogni voce: js/barche/29er.js; link in docs/BARCA.md
import { clamp, lerp, smooth } from '../wind.js';
import { FORME } from './forme.js';
const F = FORME.moth, D = Math.PI / 180;

export const MOTH = {
  id: 'moth', nome: 'Moth', persone: 1, comandi: ['main', 'vang', 'out', 'cun', 'barra', 'alto'], // barra: gradi in piu' al foil del timone, girando la barra; alto: metri in piu' di quota
  mBoat: 35, mMan: 75, L: 3.355, beam: 2.25, mast: 5.9, mastX: .55, bowX: 1.68, sternX: -1.68, xg: -.10, // armata 35 kg (Day), ali larghe 2,25 (Findlay) [m]; uomo [s]

  main: [{ z: 1.38, a: 2.77, c: 2.17, f: 0 }, { z: 2.65, a: 2.38, c: 1.87, f: .33 }, { z: 3.92, a: 1.84, c: 1.44, f: .67 }, { z: 5.15, a: 1.01, c: .79, f: 1 }], // 8 m2, inferitura 5,1 m [m]; come si dividono [s]
  alb: z => .55 - .06 * z - .004 * z * z,
  randa: { area: 8.0, AR: 3.8, bordi: [.75, 2.02, 3.30, 4.57, 5.85], ce: [1.5, 4], scotta: [2, 90, 1.35], sverg: [3, 25, .35, .65, 5, 60], piegaC: [6.5, 6, 60], pancia: [[.85, .75, .35, .10, .25, .5], [.65, .25, .24, .40, .20, .4]], basse: 2 }, // stecche intere e profilatori: tipo 'steccata'. AR dalla linea portante [s]
  boma: { L: 2.1, z: .80, d: .04, x: .50, pezzi: [[1.4, 1.0, .8], [.9, 1.0, 1.38], [.7, .85, 2.65], [.6, .65, 3.92], [.4, .35, 5.15]], I: .5, giro: 7 },
  aria: { x: .58, trap: 0, y: .85, z: .50, a: 0, sbanda: .25 }, scia: { h: 4.2, hs: 5, cx: .6, x: [0, 0, 0], q: [1.6, 4.2] }, // uomo di profilo senza niente davanti .38, sartie .07, scafo, ali e telai .13 [s]
  albero: { tira: [6, 0], sartia: { x: 0, z: 4.4 }, sezione: .0012, riempie: 200 },

  pale: [ // montanti lunghi 1,0 e 0,9 m, corda 12 cm; foil davanti largo 0,99 e di 0,094 m2, dietro 0,80 [m]. a0: angolo di portanza nulla di un profilo curvo del 3,1%; flap: quanto vale un grado di flap (35% della corda); clM, st: portanza massima e stallo; cd0: profilo, piu' la fessura del flap [s]
    { che: 'deriva', x: .23, alto: -.16, basso: -1.12, c: .118, cd0: .0100, sp: .017, attaccata: true, resta: 1 },
    { che: 'deriva', ali: true, x: .23, basso: -1.12, b: .988, c: .095, i0: 2.0 * D, a0: -3.1 * D, clM: 1.30, st: .24, cd0: .0105, sp: .0122, flap: .45 },
    { che: 'timone', x: -2.12, alto: -.05, basso: -.98, c: .115, cd0: .0100, sp: .016 },
    { che: 'timone', ali: true, x: -2.12, basso: -.98, b: .80, c: .090, i0: -1.0 * D, a0: -2.0 * D, clM: 1.15, st: .24, cd0: .0105, sp: .011, regola: 1 },
  ],
  bacchetta: { x: 1.68, quota: .62, corsa: .35, giu: 15, su: 10, tau: .06 }, // quota: a che altezza (m sul pelo) vuole tenere la prua; corsa: in quanti metri va da tutto giu' a tutto su; gradi del flap [s]
  scafo: { tipo: 'formule', forma: F, gal: { sf: 0, sg: 0 } },
  rollio: { zg: .43, I: 170 }, imbarda: 40, beccheggio: 105, // dai pesi, con l'aria attorno alla vela [s]

  resiste: { main: 260, jib: 0, gen: 0, albero: 1800, schianto: 4 }, allaga: { siede: 900, sotto: .16, pieno: 90, avvisi: [10, 35, 70] },
  urti: { contorno: [[1.68, .02], [1.0, .10], [.3, .15], [.2, 1.0], [0, 1.125], [-1.4, 1.125], [-1.5, .15], [-1.68, .14]], zb: .30, zf: -.16, I: [90, .9], roll: 180, prua: 1.4, spigolo: [-1.5, .13], specchio: [-1.55, .13], palo: 1.68, alberi: [5.8, 4.4, 3, 1.6], cima: 5.9, vele: 6 },

  yCinghie: 1.42, yTrap: 0, zMan: .50, vBody: 1.7, dentro: 1.0, // seduto sul bordo dell'ala, a 1,125, col busto fuori [s]
  seduto: [.95, 1.25, 1.02, 1.12], stringe: -2,
  lungo: { H: [-1, 1.2], C: [0, 0] }, xTim: f => (f >= 0 ? lerp(-.55, -1.05, f) : lerp(-.55, -.10, Math.min(1, -f))), xPro: () => 0, inPunta: () => 0,
  possibile: (kn, twa) => { const t = clamp(twa, 0, 180), su = kn > 8, b = su ? Math.min(19, 9 + .55 * (kn - 8)) : .52 * kn, l = su ? Math.min(27, 14 + .8 * (kn - 8)) : .55 * kn; return lerp(b, l, smooth(45, 110, t)) * smooth(25, 45, t) * lerp(1, .8, smooth(140, 180, t)); }, // [s]
  ingombro: { poppa: -1.70, prua: 1.70, alto: .36, basso: -1.12, stretto: 1.2, punta: .4, specchio: -1.69, fianco: .3, dentro: 1.2, sale: [-1.4, .1], bordo: .34 },
  posti: { poppa: s => [-2.3, s * .5], deriva: s => [.2, -s * 1.3], pozzetto: s => [-.6, s * .6], posto: s => [-.6, s * .9] },
};
