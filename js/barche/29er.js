// Il 29er in numeri: tutto quello che lo distingue da un'altra barca, e da dove viene. Le formule, che valgono per tutte, stanno in js/physics.js, vele.js, pale.js e carena.js. Come si scrive una barca nuova: docs/BARCA.md
// Metri, chili, secondi, newton; gli angoli in gradi dove c'e' scritto. x avanti dalla mezzeria della barca, y a dritta, z in su dal pelo dell'acqua con l'equipaggio a bordo.
// [m] misurato sul modello 3D della barca vera (tools/boat.py) o scritto in una regola; [t] tarato: scelto perche' la barca vada come quella vera (docs/FONTI.md, docs/ONDE.md); [s] stima
import { clamp, lerp, smooth } from '../wind.js';
import { possibile } from '../polare.js';

// Sette fette lunghe 64 cm misurate sul modello vero (tools/boat.py) [m]: k quota della chiglia, p sua pendenza (sopra zero = sale verso prua), l mezza larghezza al galleggiamento, w mezza falchetta, g quota della falchetta, r quanta parte della portanza (chi corre preme di piu' sulla parte davanti) [t].
// Ogni fetta galleggia per quanto e' immersa, frena i sussulti, spinge in su se corre con un po' di incidenza. Fuori dall'acqua non fa niente: e' cosi' che la barca vola.
const FETTE = { n: 7, d: .6357, x0: -1.832, k: [-.052, -.085, -.115, -.125, -.125, -.106, -.047], p: [-.056, -.044, -.040, -.008, .008, .062, .200], l: [.522, .534, .521, .467, .369, .234, .077], w: [.867, .883, .884, .800, .518, .331, .141], g: [.444, .465, .475, .468, .433, .421, .425], r: [.70, .80, .95, 1.15, 1.40, 1.50, 1.50] };
// ca massa d'acqua che si muove con lo scafo, cw smorzamento da fermi (m/s), cl portanza, cs risucchio, cd colpo, su spessore d'acqua che basta a reggere (m), ponte coperta sott'acqua, baffo quanto si alza l'onda di prua quando la prua affonda e non si plana, zg quota del baricentro, I inerzia di beccheggio, b0 b1 parte bagnata in dislocamento e in planata, sf sg quota della spinta di fiocco e gennaker che va in su [t]
const GAL = { ca: .50, cw: .5, cl: .45, cs: .4, cd: .5, su: .045, ponte: .85, baffo: .12, zg: .62, I: 300, b0: .96, b1: .84, sf: .25, sg: .35 };
// dove stanno i due corpi lungo la barca, metri: 0 al loro posto, 1 tutti a poppa, -1 avanti, il prodiere all'albero
// Sotto -1 il prodiere passa fra albero e sartia. Dalla parte libera va seduto davanti all'albero; dalla parte del fiocco (sv) si ferma accanto all'albero, dietro la bugna. Al trapezio cammina sul bordo, fuori dalla sartia
// Oltre 1 si va fino in fondo: il timoniere seduto sullo specchio, il prodiere subito davanti. Sotto -2 il prodiere e' in punta, dove la coperta si stringe; il timoniere puo' andare avanti fin dietro la sartia
const LUNGO = { H: [-1.6, 1.5], C: [-2.6, 1.5] }, inPunta = (f, trap, sv) => clamp(-f - 2, 0, .6) * (1 - sv) * lerp(.75, .45, trap);
const xTim = f => (f > 1 ? -1.62 - (f - 1) * .66 : f >= 0 ? lerp(-.98, -1.62, f) : f >= -1 ? lerp(-.98, -.62, -f) : -.62 + Math.min(.6, -f - 1) * .55);
const xPro = (f, trap = 0, sv = 0) => { const c = lerp(-.42, -.36, trap); return f > 1 ? -1.02 - (f - 1) : f >= 0 ? lerp(c, -1.02, f) : f >= -1 ? lerp(c, -.14, -f) : lerp(-.14, lerp(lerp(.80, .22, sv), .62, trap), Math.min(1, -f - 1)) + inPunta(f, trap, sv); };

export const S29 = {
  id: '29er', nome: '29er', persone: 2,
  comandi: ['main', 'jib', 'gen', 'vang', 'out', 'cun', 'der'], // le regolazioni che ci sono davvero a bordo, coi nomi di b.cmd: servira' a chi disegna i comandi e a chi insegna
  // --- masse e misure: barca armata [m], una persona [s], lunghezza, larghezza, albero sull'acqua, e dove stanno albero, prua, specchio e punta del bompresso [m]
  mBoat: 90, mMan: 65, L: 4.45, beam: 1.77, mast: 6.25,
  mastX: .55, bowX: 2.30, sternX: -2.15, poleX: 3.85,

  // --- vele --------------------------------------------------------------------------------------------------------------------------
  // strisce: z quota sul galleggiamento, a area m2, c corda m, f frazione di svergolamento [m]
  main: [ { z: 1.35, a: 2.75, c: 2.25, f: .05 }, { z: 2.40, a: 2.55, c: 1.95, f: .30 },
          { z: 3.70, a: 2.15, c: 1.55, f: .62 }, { z: 5.05, a: 1.45, c: 1.05, f: 1 } ],
  jib: [ { z: 1.45, a: 2.15, c: 1.45, f: .1 }, { z: 2.95, a: 1.45, c: .85, f: 1 } ],
  gen: [ { z: 1.35, a: 6.2, c: 3.7, f: 0 }, { z: 3.05, a: 6.1, c: 3.5, f: .5 }, { z: 4.90, a: 4.5, c: 2.3, f: 1 } ],
  // dove passano davvero albero, strallo e inferitura del gennaker alle varie altezze [m]: da qui viene l'equilibrio della barca (randa orziera, fiocco e gennaker poggieri)
  alb: z => .300 - .046 * (z - .28) - .0030 * (z - .28) ** 2, str: z => 2.105 - .488 * (z - .55), gx: z => { const v = clamp((z - .5) / 4.96, 0, 1); return 3.85 - 3.72 * v + .74 * Math.sin(Math.PI * Math.pow(v, .8)); },
  // area m2 [m]; AR allungamento efficace, contando lo specchio dell'acqua [t]; bordi: quote dove finiscono le strisce [m], servono all'aria che le vele si mandano (js/influssi.js); ce: fra che quote puo' stare il centro della spinta
  // scotta: gradi del boma tutto cazzato, quanti in piu' lascando, e con che curva; sverg, piegaC, pancia: quanto si apre in alto e quanto e' grassa secondo vang, cunningham, tesabase e vento (js/vele.js) [t]
  randa: { area: 8.9, AR: 6.0, bordi: [.74, 1.87, 3.05, 4.38, 5.95], ce: [1, 5.2], scotta: [3, 77, 1.35], sverg: [2.5, 27, .35, .65, 5, 55], piegaC: [6.5, 6, 50], pancia: [[.95, .85, .42, .10, .25, .5], [.72, .25, .24, .40, .20, .4]], basse: 2 },
  // chiuso: gradi del fiocco tutto cazzato [t], un filo troppo chiuso di bolina, dove la randa gli porta aria piu' larga: il punto buono e' tre gradi piu' fuori. corsa: quanti gradi si apre; sv: svergolamento, e quanto in piu' lascando
  fiocco: { area: 3.6, AR: 7.6, bordi: [.60, 2.15, 4.30], grasso: .5, chiuso: 11.5, corsa: 28, sv: [3, 8] },
  // a, b: gradi di svergolamento dalla base alla penna, tutto cazzato e in piu' lascando. In alto il vento arriva 10-15 gradi piu' da poppa che in basso, e la vela e' tagliata per seguirlo: cosi' tutta l'inferitura arriva insieme al punto giusto, e la spalla si piega un attimo prima del resto
  // buono: gradi d'attacco con cui sta aperto e tira al massimo; riapre: quanto in piu' bisogna cazzare perche' un pezzo che si e' piegato si gonfi di nuovo [t]
  // base: corda in basso, m; largo: corda della randa che gli fa ombra, m, e il suo quadrato; scotta: gradi tutto cazzato, e in piu' lascando; ce: a che quota spinge in media; su, giu: secondi per issare e ammainare [s]
  gennaker: { area: 16.8, AR: 5.2, bordi: [.50, 2.19, 3.92, 5.55], grasso: .9, a: 6.5, b: 10, buono: 13, riapre: 6, base: 3.7, largo: 2.2, largo2: 4.84, scotta: [14, 66], su: 3.0, giu: 3.2, ce: 2.95 },
  // Boma con bozzelli e scotta 4,2 kg (i boma da deriva fanno 1 kg al metro, armati piu' di 3), randa steccata 4,9 kg. L lunghezza, z quota sull'acqua, d diametro, x dove gira; pezzi: [chili, metri dall'albero, quota] di boma e tela; I inerzia del boma attorno all'albero; giro: resistenza dell'aria a boma e vela che girano [s]
  boma: { L: 2.35, z: 1.0, d: .07, x: .27, pezzi: [[4.2, 1.25, 1.0], [1.5, 1.01, 1.35], [1.4, .88, 2.40], [1.2, .70, 3.70], [.8, .47, 5.05]], I: 1.9, giro: 12 },
  // l'aria su scafo, albero e persone: superfici di freno m2, in avanti (piu' il prodiere steso al trapezio) e di lato; quanto in alto e quanto avanti spinge; sbanda: newton metro per ogni (m/s)2 di vento al traverso [s]
  aria: { x: .62, trap: .22, y: 1.5, z: .5, a: .05, sbanda: .46 },
  // quello che lascia nell'aria per le altre barche (js/aria.js): h quota del vortice di testa, tre quarti dell'attrezzatura (e' li' che si arrotola); hs quanto e' alta la scia lenta; cx scafo, albero e persone, m2; x dove tirano randa, fiocco e gennaker; q le due quote a cui sente l'aria degli altri, un terzo e tre quarti dell'albero [s]
  scia: { h: 4.7, hs: 5.9, cx: .9, x: [-.3, 1.3, 1.9], q: [1.6, 4.5] },
  // l'albero: attrezzatura e corpi appesi che lo tirano quando la barca si ferma di colpo, kg [s]; sartia: da dove parte il filo del trapezio [m]
  albero: { tira: [45, 70], sartia: { x: .034, z: 4.75 } },

  // --- pale: A area m2, x dove sta il quarto di corda, d quanto sotto l'acqua spinge [m]; AR allungamento efficace, m portanza per radiante [t] ---------------------------
  board: { A: .30, x: -.04, d: .55, AR: 5.2, su: .12, corsa: .43, resta: .13 }, rud: { A: .125, x: -2.42, d: .45, AR: 4.4, m: 4.1 }, // punto a un quarto della corda delle pale vere. su: quanto sotto spinge la deriva tutta alzata, corsa: quanto in piu' abbassandola; resta: quanta superficie resta in acqua

  // --- scafo ---------------------------------------------------------------------------------------------------------------------------
  // tipo 'curve': galleggia a fette, ma resistenza, planata e raddrizzamento sono curve messe a mano su questa barca. Le stesse cose fatte con le formule che valgono per tutte: test/classe.test.mjs
  scafo: {
    tipo: 'curve', fette: FETTE, gal: GAL,
    // resistenza d'onda in rapporto al peso: in dislocamento cresce ripida (la barca e' prigioniera della sua onda), in planata resta bassa [t]
    // aft sotto zero = pesi avanti: piano e con poca aria la poppa esce e si va un filo meglio, forte si spinge la prua nell'acqua. Col prodiere a prua lo specchio esce del tutto: conta solo finche' si va piano
    disl: (u, aft) => .030 * smooth(1.1, 3.6, u) + .010 * Math.exp(-(((u - 3.0) / .65) ** 2)) + .026 * smooth(3.1, 4.5, u) + .085 * Math.max(0, u - 4.2) + .014 * Math.max(-.45 - .95 * smooth(2.1, 1.3, u), aft) * (aft < 0 ? .5 : 1) * smooth(.6, 2, u) * smooth(4.4, 2.6, u) + .010 * Math.max(0, -aft) * smooth(3.4, 4.8, u) - .0080 * clamp(-aft - 1, 0, .5) * smooth(2.3, 1.5, u) * smooth(.8, 1.5, u),
    plan: (u, aft) => .0225 + .0045 * u + .012 * smooth(5.0, 3.3, u) + .016 * (1 - aft) * smooth(3.8, 6.2, u),
    cf: .0043, bagnata: [3.7, 2.15], // attrito, e superficie bagnata m2 in dislocamento e in planata [t]
    lato: [.42, .9, 30], coricata: .35, // freno di traverso: m2 dritta, in piu' coricata, e la parte che cresce con la velocita'; freno in avanti da coricata, m2 [s]
    munk: .34, sbanda: 60, // quanto la prua va al vento avanzando di traverso, e quanto orza a barca sbandata [t]
    // il frangente: spinta in avanti e di lato (N per ogni (m/s)2 di differenza fra acqua bianca e barca), a che altezza spinge (m), quanta aria c'e' dentro [s]
    frangente: { x: 34, y: 150, z: .55, aria: .35 },
  },
  yd0: 50, yd1: 260, yd2: 46, // smorzamento di imbardata dello scafo: acqua di traverso alle estremita' (r^2) e scafo lungo che avanza (u r) [t]
  // rollio [t]. yB braccio massimo dello scafo m, aB gradi a cui ci arriva quasi, da quanti a quanti gradi lo perde; zg quota del baricentro della barca; smorza: fermo, deriva, persone, velocita', velocita' e deriva; I inerzia della barca vuota, coricata: quella dell'acqua che si porta dietro; sente: chili in tutto e newton metro del peso della barca, come li conta a occhio chi la tiene dritta
  rollio: { yB: .44, aB: 15, perde: [40, 72], zg: .42, smorza: [35, 100, 80, 8, 47], I: 370, coricata: 260, sente: [220, 371] },
  imbarda: [300, 20], acquaCon: [1.05, 1.55], // inerzia di imbardata, e quanto ci mettono i corpi; massa con l'acqua che si muove insieme, avanti e di lato [s]
  // planata a soglie [t]: sopra planeOn m/s parte (7,1 nodi), sotto planeOff finisce (6,6), con meno di planeHeel gradi. riserva: quanto in fretta si consuma e si ricarica, secondi massimi; spinta minima (N) senza e con gennaker, che tiene giu' la prua
  planeOn: 3.65, planeOff: 3.42, planeHeel: 13,
  riserva: { giu: 1.6, su: 2.2, mg: .24, ms: .40, p0: 165, p1: 330, on: 360 },

  // --- quanto regge prima di rompersi --------------------------------------------------------------------------------------------------
  // vele: carico (V^2 per forza normale, m^2/s^2) oltre il quale la vela comincia a cedere. Misurato nelle regate del computer: una randa regolata bene lavora fra 30 e 80, con punte di 100-125 a 19 nodi; cazzata a fondo in una raffica da 24 nodi supera 200
  // albero: quanta forza regge (N), vele e strattoni insieme. Nelle regate del computer fino a 22 nodi non passa mai 1950; una prua piantata col gennaker su, o una raffica di burrasca, arriva a 3000-10000. schianto: quanto in fretta (rad/s) deve cadere perche' si spezzi battendo sull'acqua [s]
  resiste: { main: 118, jib: 330, gen: 130, albero: 2700, schianto: 2.3 },
  // acqua dentro lo scafo: siede, chili per ogni metro di immersione in piu'; sotto, metri fra il galleggiamento e l'origine delle quote; pieno, chili; avvisi, chili a cui si dice [s]
  allaga: { siede: 4300, sotto: .16, pieno: 260, avvisi: [25, 90, 190] },

  // urti (js/urti.js). contorno vero della falchetta (x avanti, mezza larghezza), dal modello dello scafo [m]; zb, zf quota del bordo e del fondo; I inerzia di imbardata, e quanto ci mette ogni chilo d'acqua a bordo; roll inerzia di rollio; prua, spigolo, specchio: dove cominciano; palo quando e' ritirato; alberi: quote a cui si guarda se due alberi si toccano, e la cima [s]
  urti: { contorno: [[2.30, .05], [2.0, .155], [1.5, .31], [1.0, .455], [.5, .62], [.15, .79], [-.15, .875], [-.7, .888], [-1.4, .883], [-1.9, .866], [-2.2, .75]], zb: .43, zf: -.12, I: [340, .9], roll: 430, prua: 1.85, spigolo: [-1.95, .45], specchio: [-2.0, .5], palo: 2.55, alberi: [6.2, 4.8, 3.4, 2], cima: 6.4, vele: 6.5 },

  // --- equipaggio: fin dove arrivano dalla mezzeria alle cinghie e al trapezio, quota del peso, velocita' di un corpo che si sposta m/s [t]; dentro: fin dove siede il prodiere sul bordo --------------
  // trapezi: quanti ci vanno, 1 solo il prodiere, 2 anche il timoniere (allora yTrapH dov'e' il suo peso appeso al filo, dentroH fin dove siede). aggancia: da qui in fuori, seduto sul bordo, il prodiere si aggancia al filo; agganciaH il timoniere. sporge: da qui in fuori il timoniere non si sposta piu', si stende. centro: chi sta piu' dentro di cosi' in strambata arriva a prendere il boma [m]
  trapezi: 1, yCinghie: 1.05, yTrap: 1.8, zMan: .5, vBody: 1.7, dentro: .88, aggancia: .72, sporge: .82, centro: .75,
  tasti: { timoniere: [0, .42, .76, 1.05], prodiere: [0, .45, .88, 1.34, 1.8], filo: [9, 2] }, // in due sulla tastiera, i posti dove ci si ferma (js/duo.js); filo: oltre quale posto si e' appesi, il timoniere e il prodiere
  daX: { crew: [-.42, .6], helm: [-.98, .64] }, // dal posto lungo la barca ai pesi avanti o indietro: xPro e xTim al contrario, verso poppa
  risale: { crew: [-.55, -.12], helm: [-1.55, -1.25], y: [.92, .62] }, // chi risale dall'acqua sul fianco: fra dove e dove lungo la barca, e quanto fuori comincia e finisce [m]
  seduto: [.86, 1.05, .92, 1.0], stringe: -.3, // chi e' seduto: da dove a dove passa dal bordo alle cinghie, e dove stanno le anche nei due casi; davanti a stringe la coperta e' piu' stretta [m]
  lungo: LUNGO, xTim, xPro, inPunta,
  possibile, // quanti nodi puo' fare, a ogni vento e andatura: misurato col marinaio al computer (js/polare.js)
  // --- come la porta chi la conosce (js/ai.js): gradi dal vento e nodi di vento, trovati provando il marinaio al computer. Le misure di chi ci sta sopra vengono da qui sopra; questi numeri no, dipendono da come va la barca ---
  marinaio: {
    bolina: kn => (kn < 7 ? 45 : kn < 13 ? 44 : lerp(44, 49, clamp((kn - 13) / 7, 0, 1))),
    lasco: kn => (kn < 10 ? lerp(143, 127, smooth(7.6, 9.2, kn)) : lerp(127, 141, clamp((kn - 10) / 8, 0, 1))), // miglior angolo a rotta dritta sotto gennaker: con poco vento basso e diretto, quando si puo' planare un po' piu' alto, con tanto vento di nuovo giu'
    // carica e scarica: quanto si orza per caricare e quanto si poggia per scaricare. Rende solo sulla soglia: a rotta dritta la planata si perde, orzando un poco si tiene. 9 nodi: 5,9 contro 5,5 di velocita' lungo il vento; da 9,5 in su si plana sempre e dritti si va meglio (10 nodi 7,8 contro 7,3)
    onda: { su: kn => lerp(120, 126, clamp(kn - 9.5, 0, 1)), giu: () => 140, da: 8.4, a: 9.3 },
    plana: { gen: 7.9, largo: 9.5, bolina: 14.3 }, // da che vento si provano a mandare i pesi indietro: col gennaker, dal traverso in giu', di bolina
    giro: (kn, su, gen) => (su ? lerp(3, 5, smooth(16, 21, kn)) : gen ? lerp(3, 26, smooth(7, 14, kn)) - 10 * smooth(15, 20, kn) : lerp(2.5, 7, smooth(12, 18, kn))), // metri che costa una virata o una strambata, misurati (docs/ARIA.md)
    sale: [[4, 25, 31], [6, 32, 41], [8, 40, 50], [10, 48, 60], [12, 56, 69], [15, 61, 73], [18, 60, 77], [22, 60, 81]], linea: 4.4, // partenza: nodi, metri verso il vento e metri di lato fatti in mezzo minuto; metri di linea per ogni barca
  },
  // lo scafo visto da chi ci sbatte contro o ci si attacca dall'acqua: poppa e prua, quota del bordo e del fondo, da dove comincia a stringersi e in quanti metri finisce; specchio, fianco: dove ci si tiene; dentro: fin dove e' pieno [m]
  ingombro: { poppa: -2.18, prua: 2.35, alto: .47, basso: -.45, stretto: 1.98, punta: .37, specchio: -2.16, fianco: 1.3, dentro: 1.9, sale: [-1.95, .15], bordo: .46, presa: 1.25, mani: 1.15 }, // presa, mani: fin dove arrivano le braccia di chi si tira su dal fianco, e dove si aggrappano
  // dove si sta in acqua: allo specchio di poppa, alla deriva, e il posto del timoniere fra coperta e boma (avanti, verso dritta; s = lato dell'albero). Pozzetto: in piedi sul fianco basso della barca coricata [m]
  posti: { poppa: s => [-2.62, s * .60], deriva: s => [.02, -s * 1.28], pozzetto: s => [-.95, s * .62], posto: s => [-.98, s * .72], cade: [-1.0, -.3] }, // cade: da dove cadono timoniere e prodiere, lungo la barca
};
