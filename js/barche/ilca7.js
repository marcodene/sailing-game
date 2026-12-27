// L'ILCA 7 (Laser) in numeri. Una persona, una vela, nessuna curva messa a mano: resistenza, raddrizzamento e planata escono dalla forma della carena (js/carena.js). Confronto con le misure vere: docs/BARCA.md
// Metri, chili, secondi, newton. x avanti dalla mezzeria, y a dritta, z in su dal pelo dell'acqua con l'equipaggio a bordo. Che cosa vuol dire ogni voce: js/barche/29er.js
// [r] regola di classe; [m] misurato, o ricavato dal modello 3D fatto su regole e piani (ramo della grafica, data/barche/ilca7); [s] stima
// Day 2017: "Performance prediction for sailing dinghies", Ocean Engineering 136. Day e Nixon 2014: carena in vasca
import { clamp, lerp, smooth } from '../wind.js';
import { FORME } from './forme.js';
const F = FORME.ilca7;

export const ILCA7 = {
  id: 'ilca7', nome: 'ILCA 7', persone: 1, comandi: ['main', 'vang', 'out', 'cun', 'der'],
  mBoat: 80, mMan: 82, // barca pronta 79,5 kg senza vela e senza uomo (Day 2017) [m]; un uomo da regata, vestito [s]
  L: 4.23, beam: 1.39, mast: 6.14, mastX: 1.26, bowX: 2.10, sternX: -2.115,
  xg: -.085, // baricentro della barca vuota lungo la barca: scafo 59 kg, albero 6,2, vela 2,8, boma 2,3, deriva 4,3, timone 3,2, attrezzatura 2,4 [s]

  // --- vela: 7,06 m2 per la classe, che conta solo il triangolo; la tela vera, con allunamento e tasca, e' 7,94 (Day 2017) [m]. Strisce e bordi dal contorno disegnato, con le larghezze massime delle regole
  main: F.randa.strisce,
  alb: z => 1.28 - .0594 * z - .0075 * z * z, // senza sartie: in alto l'albero si piega indietro [s]
  // AR: (1,1 per la cima dell'albero sull'acqua)^2 diviso l'area, la regola di Hazen usata dai programmi di previsione. scotta: tutta cazzata la varea sta sopra lo spigolo dello specchio, 8 gradi; senza sartie si lasca oltre i novanta
  randa: { tipo: 'tasca', area: 7.94, AR: 3.25, bordi: F.randa.bordi, ce: [1.6, 4.4], scotta: [8, 97, 1.35], sverg: [3, 27, .35, .65, 5, 55], piegaC: [6.5, 6, 50], pancia: [[.95, .85, .42, .10, .25, .5], [.72, .25, .24, .40, .20, .4]], basse: 2 },
  boma: { L: 2.74, z: .95, d: .05, x: 1.16, pezzi: [[2.3, 1.3, .95], [1.1, 1.15, 1.6], [.8, .9, 2.86], [.6, .6, 4.11], [.3, .25, 5.25]], I: 1.6, giro: 9 }, // [r] lunghezza; [s] pesi
  // aria su scafo, albero e uomo (Day 2017: uomo di profilo .442 m2 per .954, di fronte .659 per 1,075, coperto per un quinto dal pozzetto; bordo libero per lunghezza e per larghezza; albero nudo .8, nella tasca .15), ridotta per il vento che in basso e' meno
  aria: { x: .46, trap: 0, y: .90, z: .45, a: 0, sbanda: .25 },
  scia: { h: 4.3, hs: 5.2, cx: .65, x: [0, 0, 0], q: [1.6, 4.3] },
  albero: { tira: [22, 0], sartia: { x: 0, z: 4.5 }, sezione: .0026, riempie: 45 }, // sezione: m2, tubi da 63 e 51 mm [r]: galleggia finche' non si riempie, secondi [s]

  // --- pale ---- corda, spessore e quanto scendono [r]; cd0 lamiera spessa e bordi tondi [s]; scia: il timone lavora nell'acqua che scafo e deriva hanno gia' rallentato (Day 2017)
  pale: [
    { che: 'deriva', x: .11, alto: -.09, basso: -.78, c: .34, cd0: .0115, sp: .033, attaccata: true, resta: .13 },
    { che: 'timone', x: -2.20, alto: -.01, basso: -.55, c: .20, cd0: .012, sp: .020, scia: .9 },
  ],

  // --- scafo: sezioni, tabella dell'onda e livella vengono da tools/schede.mjs
  scafo: { tipo: 'formule', forma: F, gal: { sf: 0, sg: 0 } },
  rollio: { zg: .44, I: 242 }, imbarda: 105, beccheggio: 210, // quota del baricentro della barca vuota e inerzie attorno all'origine, con l'aria che la vela si porta dietro: dai pesi qui sopra [s]

  // --- limiti ----
  resiste: { main: 150, jib: 0, gen: 0, albero: 1500, schianto: 4 }, allaga: { siede: 2900, sotto: .10, pieno: 160, avvisi: [20, 70, 130] }, // [s]
  urti: { contorno: [[2.10, .03], [1.90, .154], [1.52, .311], [1.14, .428], [.755, .524], [.37, .600], [-.01, .651], [-.39, .674], [-.78, .667], [-1.16, .633], [-1.54, .578], [-1.92, .514], [-2.115, .484]], zb: .23, zf: -.10, I: [240, .9], roll: 300, prua: 1.7, spigolo: [-1.9, .40], specchio: [-1.95, .4], palo: 2.10, alberi: [6, 4.6, 3.3, 2], cima: 6.2, vele: 6.3 },

  // --- chi la porta ---- yCinghie: il peso piu' in fuori che si puo', .95 per .55 per la statura (Day 2017); zMan: a che altezza sta, seduto dentro o steso fuori [s]
  yCinghie: .956, yTrap: 0, zMan: y => lerp(.52, .36, smooth(.45, .95, y)), vBody: 1.7, dentro: .6,
  seduto: [.50, .92, .56, .74], stringe: 0,
  lungo: { H: [-1, 1.2], C: [0, 0] }, xTim: f => (f >= 0 ? lerp(-.62, -1.15, f) : lerp(-.62, -.25, Math.min(1, -f))), xPro: () => 0, inPunta: () => 0,
  possibile: (kn, twa) => { const t = clamp(twa, 0, 180), b = 5.0 * (1 - Math.exp(-kn / 5.2)), l = kn < 9 ? .62 * kn : 5.6 + .62 * (kn - 9); return (t < 90 ? lerp(b, Math.max(b, l), smooth(45, 90, t)) : lerp(l, Math.min(l, .60 * kn), smooth(120, 180, t))) * smooth(20, 42, t); }, // nodi, a occhio sulle prove qui sopra
  ingombro: { poppa: -2.13, prua: 2.12, alto: .30, basso: -.80, stretto: 1.6, punta: .3, specchio: -2.12, fianco: .9, dentro: 1.5, sale: [-1.7, .2], bordo: .28 },
  posti: { poppa: s => [-2.6, s * .5], deriva: s => [.1, -s * 1.15], pozzetto: s => [-.8, s * .45], posto: s => [-.7, s * .55] },
};
