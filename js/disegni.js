// Come e' fatta ogni barca per chi la disegna: attacchi, quote, contorni delle vele, posti dei corpi. La fisica ha la sua scheda (js/barche/); qui c'e' solo quello che si vede.
// Coordinate del modello: x prua, y alto dal pelo dell'acqua, z dritta, metri. s = lato (+1 dritta, -1 sinistra). Nessuna grafica: si legge anche da node.
// Chi disegna chiama arma(id) (js/hull3d.js) e poi legge BD, la barca che ha in mano. Una barca nuova e' una voce nuova qui, piu' il suo modello (tools/barche, GIOCO=1).
// 29er: misurato sul modello vero (tools/boat.py) e provato a occhio nel gioco. 49er: data/barche/49er/49er.json, che dice per ogni misura se viene da una regola, da un costruttore o da una stima
import { clamp, lerp, smooth } from './wind.js';
import { S29 } from './barche/29er.js';
import { S49 } from './barche/49er.js';
import { ricava } from './scheda.js';
const K29 = ricava(S29), D = Math.PI / 180;
// passa per punti dati, a tratti: [[dove, quanto], ...]
const tratti = T => v => { let i = 0; while (i < T.length - 2 && T[i + 1][0] < v) i++; const [a, p] = T[i], [b, q] = T[i + 1]; return lerp(p, q, clamp((v - a) / (b - a), 0, 1)); };
// lo stesso, ma liscio (Hermite monotona): per i bordi che si vedono
const liscia = T => { const n = T.length, h = [], d = [], m = []; for (let i = 0; i < n - 1; i++) { h[i] = T[i + 1][0] - T[i][0]; d[i] = (T[i + 1][1] - T[i][1]) / h[i]; } m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]); return v => { v = clamp(v, T[0][0], T[n - 1][0]); let i = 0; while (i < n - 2 && T[i + 1][0] < v) i++; const t = (v - T[i][0]) / h[i], t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * T[i][1] + (t3 - 2 * t2 + t) * h[i] * m[i] + (3 * t2 - 2 * t3) * T[i + 1][1] + (t3 - t2) * h[i] * m[i + 1]; }; };

const D29 = {
  id: '29er', file: 'boat.json', coperta: ['deck.webp', 'deck_m.webp'],
  // --- antenne: asse dell'albero alle varie quote, trozza, attacco dello strallo, asse del timone, penna della randa, testa del gennaker
  mastX: y => .300 - .046 * (y - .28) - .0030 * (y - .28) ** 2, BOOM: 1.28, HOUNDS: 4.75, RUDX: -2.40, SAILTOP: 6.50, HEADGEN: 5.46,
  // piede: da dove l'albero comincia a piegarsi; cade: fra che quote la testa cede di lato; trozza: quanto il boma gira dietro l'asse dell'albero; vela: quanto l'inferitura della randa sta dietro l'asse
  piede: .28, cade: [2.5, 6.5], trozza: 0, vela: .030,
  strallo: { x: 2.118, y: .462, r: .0085, cala: .462, L: 4.7 }, sartie: [[-.15, .64, .83, 4.2]], // sartie: lande e quanto sono lunghe, per quando l'albero cade
  palo: { dentro: 2.50, fuori: 3.85, y: .474, spezza: 2.42 }, // spezza: dove si rompe, appena fuori dalla prua
  alzata: .80, pernoDeriva: 0, // corsa della deriva, metri: tutta su ne restano 12 cm in acqua; e quota del suo perno nel modello
  bracciaBoma: 2.2, drizza: [5.50, .040], drizzaGiu: [.175, .262, 0], // metri di boma per ogni metro di bugna che si alza; dove la drizza del gennaker esce dall'albero (quota, quanto davanti all'asse) e dove torna in coperta
  timone: { barra: .885, y: .428 }, // dall'asse allo snodo dello stick
  // scotta della randa: dove la prende chi la tiene, e dove si afferra il boma (metri dalla trozza, e sotto)
  // fuori: da che distanza dalla mezzeria chi la tiene e' oltre il bordo, e dove la coda ci passa sopra; dentro: fin dove arriva sul fondo; coda: di quanto sono piu' a poppa le code delle cime
  scotta: { mano: [-1.02, -.095], presa: [-1.16, -.02], fuori: { z: .9, via: [[-.55, .53, .84], [-.56, .50, .80]] }, dentro: .6 }, coda: 0, tesabase: [-2.30, .030],
  vang: {}, briglia: null, cime: 32, // cime: quante se ne disegnano al massimo
  stick: { L: 1.06, presa: 1.12, posa: [-.62, .30, .36], scuffia: [-1.36, .60, .10] }, // lunghezza; fin dove lo si impugna; dove guarda quando nessuno lo tiene, navigando e a barca coricata
  // --- dove si sta. siede: a che distanza dalla mezzeria si legge la quota di chi siede; cinghie: da dove a dove ci si sporge, bacino e poi busto, e dove finisce il bacino; piede: dove sono i piedi di chi e' seduto; largo: fin dove si va coi piedi; piano: quanto e' largo il fondo per chi sta in piedi, e davanti all'albero
  // inciampi: [da x, a x, a che distanza dalla mezzeria, mezza larghezza, altezza]; pronto: chi sta per attraversare si prepara se e' piu' dentro di cosi' (sfumato), e da dove a dove e' sporto sulle cinghie; boma: quanto e' lungo per chi ci passa sotto; gonna: la tela sotto il boma (lunghezza, da che quota, quanto alta, fra che quote conta); albero: dove si passa dietro la vela; indietro: il timoniere seduto dentro non va oltre
  // passaH: di quanto il timoniere va a poppa attraversando; centro: x a cui si attraversa, timoniere e prodiere, se a poppa c'e' qualcosa in mezzo; issa: dove si mette chi issa; terra: dove si raccoglie la scotta nuova; mano: dove ci si aggrappa al bordo (dove si legge la quota, dove va la mano); sartia: x della sartia all'altezza della mano
  posti: { ala: false, siede: () => .885 - .013, cinghie: [.85, 1.01, .90, 1.06, .92, 1.035], piede: (a, kH) => lerp(.395, .372, kH), largo: 1, piano: [.62, .70], inciampi: [[-1.9, -.28, .31, .06, .25], [-1.8, -.45, 0, .05, .185], [-.30, .08, 0, .05, .27]],
    pronto: [1.0, .9, .88, 1.0], boma: 2.3, gonna: { l: .80, y: .66, h: .58, sotto: [.45, .62], sopra: [1.52, 1.38] }, albero: -.12, indietro: -1.32, passaH: .20, issa: -.52, terra: -.24, mano: [.872, .875], sartia: [-.12, -.10, lerp(-.16, .02, .22)] },
  calza: { bocca: [1.60, .545, -.02], dentro: [1.46, .36, -.02] },
  fili: [{ s: -1, chi: 'crew' }, { s: 1, chi: 'crew' }], // i fili del trapezio: da che parte, e di chi
  // man: distanza fra anello e maniglia lungo il cavo; bordo: dove preme la suola di chi e' fuori; passi: secondi della clip in cui stacca e appoggia il piede di prua e quello di poppa, e quanto si alza in piu'
  // per ognuno: corsa, dove sta il peso seduto sul bordo e tutto fuori (come nella fisica); avanti: di quanto in piu' il piede di prua va avanti, quando esce e poi; riposo: dove l'elastico tiene l'anello libero, appena dietro la sartia; porta: da quando e in quanti secondi la mano porta l'anello al gancio. ala: null se dal pozzetto si passa subito al bordo
  trap: { man: .58, porta: [.13, .19], bordo: x => Math.min(.885, K29.bordoY(x) + .033), passi: { prua: [.44, .66, .06], poppa: [.74, .95, .07] }, ala: null, crew: { corsa: () => [.88, 1.8], avanti: [0, 0], riposo: { x: -.15, y: .65, z: .80 } } },
  // dove la barca disegnata si appoggia sulle increspature: [avanti, a dritta, quanto conta (0: meno planando)]; lungo e largo: per farne un assetto; prua: dove si guarda se l'acqua sale
  fianco: { stampo: '', fondo: 0, numero: [1.22, .13, .74, .235], riga: [.345, .012, -1.7, 2.12] }, // numero sulla prua: dove comincia, quota, lunghezza, altezza; riga colorata: quota, onda, da dove a dove
  posa: { punti: [[1.7, 0, 0], [.7, -.42, 1], [.7, .42, 1], [-.6, -.62, 1.3], [-.6, .62, 1.3], [-1.8, -.5, 1.2], [-1.8, .5, 1.2]], lungo: 1.75, largo: .29, prua: 1.9 },
  punta: .703, // quanto la testa cade indietro quando l'albero si flette, per metro sopra l'attacco delle sartie
  // --- vele. tela: film trasparente. corda a ogni altezza (0 base, 1 penna), dalle foto: penna stretta, balumina con allunamento. filetti: a che altezze ce n'e' uno in balumina
  // sale: fra che quote si passa dal grasso della parte bassa a quello della parte alta; fine: da dove la penna si stringe, giu: quanto la balumina cala rispetto all'inferitura; base: bugna dal boma, m; lato: quanto la testa d'albero cede sottovento a vela piena; gonna: la tela sotto il boma (da che quota, quanto lunga, quanto segue il boma che si alza)
  tela: 'film',
  randa: { corda: tratti([[0, 2.26], [.12, 2.14], [.287, 1.93], [.42, 1.72], [.554, 1.48], [.66, 1.30], [.752, 1.12], [.83, .93], [.888, .73], [.95, .40], [1, .10]]), stecche: [.287, .554, .752, .888], filetti: [.287, .554, .752, .888], fine: .888, sale: [1.9, 3.4], giu: .10, base: 2.26, lato: .06, gonna: { y: .70, l: .80, su: .36 } },
  fiocco: { corda: v => lerp(1.66, .06, Math.pow(v, .97)), y0: .55, y1: 4.75 - .16, x0: 2.105, dx: .045 }, // y0, y1 mura e penna; x0 mura; dx: quanto la penna sta davanti all'albero
  // y0: quota della mura; testa: quanto la penna sta davanti all'albero; bugna: quota tutta cazzata, e quanto sale lascando; avanti: di quanto l'inferitura si gonfia verso prua, in su e di lato; base: larghezza del tessuto in basso; bocca, alto: il sacco che esce dalla calza
  gen: { y0: .55, testa: .08, bugna: [.95, .55], avanti: [.74, .20, .55], base: 4.30, bocca: 1.9, alto: 5.5,
    riposo: [[.75, .52, .50], [1.35, .52, .22]], pigra: [[2.75, .95, .55], [2.28, .72, 0], [1.2, .58, -.42]], scotta: 3.1 }, // da dove passano le scotte a vela giu', quella di sopravvento a vela su, e quanta scotta resta fuori a barca coricata
  // albero rotto: dove si spezza, quanto il pezzo caduto sta fuori dallo scafo (metri, fino a quota 2; poi si puo' avvicinare in tanti metri), fra che x lo tengono le sartie, quanto il boma cala in fondo
  // la telecamera del gioco (main.js): quanto lontana e a che altezza guarda, senza e col gennaker; dietro al menu; dove sta l'albero per l'occhio di chi gioca in prima persona. forze: da dove partono le frecce [avanti, su, sottovento]
  vista: { r: [11.2, 12.8], ly: [1.75, 1.95], nasce: 10.4, menu: [11.5, 2.7], albero: .28, forze: { randa: .8, fiocco: [1.4, 2.0], gen: [2.3, 2.7, 1.3], deriva: [.1, -.45], timone: [-2.25, -.3], corpi: [-.9, -.2], coda: -2.3, peso: 638 } },
  // telecamere del replay (js/regia.js): k: quanto piu' lontane che per il 29er; i punti che devono stare nell'immagine, [avanti, su] e per il gennaker anche quanto sottovento; fuori: quanto il trapezio porta fuori il prodiere, e un margine; boma: [mura, lunghezza, quota]; bordo: mezza larghezza coricata; cima: testa d'albero; fiocco: dove passa chi ci sta dietro
  // camere: quelle attaccate alla barca: [dove stanno, dove guardano] (avanti, su, verso sopravvento). pruaG e paloG: col gennaker su
  regia: { k: 1, prua: [2.3, .45], poppa: [-2.35, .3], fuori: [1.5, .3], testa: [-.05, 6.5], gen: [[3.85, .5, 0], [2.6, 3.4, 2.4], [.3, 1.5, 2.5]], boma: [.25, 2.2, 1.4], bordo: [-.4, .45, .88], cima: 6.2, mezza: 2.2,
    vele: { corpi: [-.7, 1.2], gen: [[.3, 5.4, 0], [3.8, .5, 0], [.2, 1.3, 2.6]], randa: [.2, 6.3, .9, 2.2, 1.2] },
    camere: { pruaG: [[2.8, 1.12, 1.25], [-1, .98, .55]], prua: [[2.1, 1.12, 1.95], [-.6, 1, 1.05]], palo: [[4.6, .72, .3], [-.4, 1.55, .25]], paloG: [[4.6, .72, 1.5], [-.4, 1.55, .25]], albero: [[-.9, 6.8, .5], [0, .3, .3]], sartia: [[.95, 1.5, 2.95], [-.5, .95, 1.2]], barra: [[-3.3, 1.35, .9], [.2, 1.2, .5]], spalla: [[-2.6, 1.6, 1.45], [1.2, 1.2, -.2]], giro: [[-3.35, 1.45, 0], [.4, 1.05, 0]] } },
  sfera: [2.6, 6.2], // la sfera che contiene la barca intera, per sapere se si vede: quota del centro e raggio
  galla: a => .16 * Math.abs(Math.sin(a)) - .12 * smooth(110, 170, a / D), // coricata galleggia piu' alta di dove la mette la fisica, capovolta piu' bassa: metri, a tanti radianti di sbandamento
  caduto: { rotta: 2.36, largo: 1.55, per: 3.2, x: [-2.4, 2.9], cala: -.62 },
  // --- barca coricata e gente in acqua (js/mare.js). [y, z] quote e distanze dalla mezzeria sulla barca
  // salta: cadendo i piedi scavalcano il bordo (hip: fra che distanze del bacino, x: fin dove lungo la barca, orlo e alto: il bordo, via: dove devono finire, a: fra che distanze si alzano, ax, xd, zd: lungo la barca e sulla coperta, cima: quota per passarci sopra, su: da dove)
  // tiene: la mano che cerca il bordo; cavallo: tornato con le anche sul bordo (bacino, piede dentro, piede fuori, mano sul filo, mano sul bordo); deriva: dove la si prende (x, x, y); fianco: quota del bordo a cui ci si attacca; specchio: x, quota della presa, quota di chi e' rimasto in acqua, e dove galleggia lui
  // posto: dove si fa raccogliere il timoniere (x, dove siede, dove galleggia [y, z], fin dove, piedi); appeso: x di chi timona e del prodiere, e il bordo; dentro: in piedi sul fianco basso (x, [y, z], [y, z])
  // ritto: sulla deriva: x, il bordo a cui arriva la cima, e capovolta: dove si sta in piedi, da dove si sale (z), a che quota della deriva si tira; accoscia: quanto e' largo il fondo (piedi: parte della distanza e massimo; bacino), mano al bordo, piedi piu' larghi di cosi' non vanno, x massima e minima; bordo: x di chi e' rientrato; risale: allo specchio (x, quota) e di fianco (z, quota)
  // sopra: vero se quel punto del corpo sta dalla parte della coperta
  mare: { salta: { hip: [1.08, 1.45], x: [2.5, 2.0], orlo: .88, alto: .50, via: [.80, 1.10], a: [1.12, .94], ax: [2.4, 1.9], xd: 1.9, zd: .86, cima: .60, su: [.36, .60] },
    tiene: { x: [-1.9, .1], y: .50, z: () => .88 }, cavallo: { hip: [.60, .93], dentro: [.36, .52], fuori: [.16, 1.13], filo: [1.32, .84], mano: [.50, .84] }, deriva: [-.20, .10, -.80], fianco: .49, specchio: [-2.10, .30, .32, -2.47],
    posto: { x: -.98, siede: .66, galla: [.66, .50], fin: .84, piede: .385 }, appeso: { x: [-1.10, -.24], y: .505, z: () => .875 }, dentro: { x: -.95, z: .30, fino: [.30, .70] },
    ritto: { x: -.05, passo: .15, cima: [.47, .90], capovolta: [.34, .80], sale: [.32, .95, .5], leva: -.95 }, accoscia: { x: [-1.9, .5], lato: .62, piedi: [.62, .50], hip: [.80, .66], mano: [.50, .86] }, bordo: [-1.02, -.38], risale: { poppa: [-2.10, .30], lato: [.88, .48], su: [.33, .62, .50], mano: -.12, y: .62, x: -1.55 },
    sopra: a => a.y > .30 && Math.abs(a.z) < .84 && Math.abs(a.x) < 2.1 },
  // lo scafo pieno, a fette (js/ingombri.js): fra che x conta, e la sezione a quella x: dalla chiglia al bordo [z, y]; w e g: dov'e' il bordo
  pieno: { x: [-2.13, 2.2], fetta: [-2.12, 2.1], sezione: null },
  // la barca vista da una tela che ci cade sopra: mezza larghezza a ogni x, da dove a dove, a che quota ci si posa
  sagoma: { lar: x => .92 * smooth(2.45, .1, x), x: [-2.35, 2.4], y: .50 },
  // lo scafo sul pelo dell'acqua per lo shader (world.js): [da dove si stringe, in quanto, mezza larghezza, curva]. Le prime due righe con un po' di margine e i bordi sfumati di poppa e prua, le altre il bordo vero, prua e poppa
  acqua: [[.2, 2.5, .60, 2.2], [-2.45, -2.1, 2.35, 2.1], [.2, 2.45, .52, 2.3], [2.2, 2.12, 0, 0]], luce: 7.5,
  // il vento che si vede: nastri alle sartie (landa, e a che parte della sartia), a che quote corrono i fili sulle vele, fin dove il primo che incontrano e' il fiocco
  aria: { nastri: [-.16, .58, .838, .315], quote: [1.6, 3.1, 4.7], fiocco: 4.0 },
  // --- carrello del fiocco, bozzelli della scotta del gennaker
  rotaia: { corsa: .40, pende: .30, giu: [.46, .285, 0] },
  trackX: z => .396 + .040 * (Math.min(Math.abs(z), .5) / .5) ** 2, trackY: z => .275 + .205 * (Math.abs(z) / .815) ** 1.45, SPALLA: [-.045, .512, .765],
};

// il bordo dell'ala, dove preme la suola: da poppa a prua si stringe verso la sartia. Davanti all'ala c'e' lo scafo
const ORLO = liscia([[-2.465, 1.411], [-2.395, 1.436], [-1.695, 1.444], [-.995, 1.421], [-.545, 1.341], [-.245, 1.221], [-.045, 1.081], [.085, .956], [.16, .78], [.6, .64], [1.4, .37], [2.4, .05]]);
const PIEDE49 = tratti([[.88, .40], [1.10, .50], [1.25, .60], [1.38, .69], [1.48, .78], [1.6, .90]]);
// mezza sezione dello scafo pieno con la sua ala, [z, y] dalla chiglia al bordo; sopra ci va la coperta (js/ingombri.js). Viene dalle sezioni della fisica
const pieno49 = x => { const C = ricava(S49).H.C, q = clamp((x - C.x0) / C.d, 0, C.n - 1.001), i = Math.floor(q), A = C.P[i], B = C.P[i + 1], n = C.m[i] / 2, ala = smooth(.085, .02, x) * smooth(-2.50, -2.46, x) > .5, L = []; for (let j = 0; j < n; j++) L.push([lerp(A[j * 2], B[j * 2], q - i), lerp(A[j * 2 + 1], B[j * 2 + 1], q - i)]); let [w, g] = L[n - 1]; if (ala) { const o = ORLO(x), y = z => .350 + .287 * (z - .872); L.length = n - 1; while (L.length > 2 && L[L.length - 1][1] > .345) L.pop(); L.push([.872, .350], [o - .015, y(o - .015)], [o + .005, y(o) + .028], [o - .008, y(o) + .055]); w = o; g = y(o) + .055; } L.w = w; L.g = g; return L; };
const D49 = {
  id: '49er', file: '49er.json', coperta: ['49er_deck.webp', '49er_deck_m.webp'],
  mastX: y => .143 - .113 * (y - .273) - .0013 * (y - .273) ** 2, BOOM: 1.506, HOUNDS: 6.41, RUDX: -2.965, SAILTOP: 8.536, HEADGEN: 7.478,
  piede: .273, cade: [3.2, 8.6], trozza: .081, vela: .036,
  strallo: { x: 2.305, y: .456, r: .0045, cala: .470, L: 6.65 }, sartie: [[-.365, .46, .80, 5.97]],
  palo: { dentro: 2.62, fuori: 4.345, y: .4416, spezza: 2.56 },
  alzata: .80, pernoDeriva: 0,
  bracciaBoma: 2.92, drizza: [7.52, .051], drizzaGiu: [.018, .262, 0],
  timone: { barra: 1.285, y: .452 },
  scotta: { boma: [1.62, 1.30], mano: [-1.30, -.10], presa: [-1.46, -.02], fuori: { z: 1.5, via: [[-.86, .60, 1.46], [-.88, .575, 1.34], [-.92, .47, .88]] }, dentro: .5 }, coda: -.15, tesabase: [-2.93, .030],
  // vang: puntone sopra il boma. boma, sopra: dove poggia sul boma (metri dalla trozza, e sopra il suo asse); dietro: quanto la sua testa sta dietro l'asse dell'albero; testa e piede: com'e' nel modello
  vang: { pezzo: true, boma: .92, sopra: .010, dietro: .064, testa: [-.152, 2.272], piede: [-.9991, 1.5267] },
  briglia: { apice: [-1.435, .719, 0], piedi: [[-1.075, .107, .47, .852], [-1.875, .098, .47, .897], [-1.075, .107, -.47, .852], [-1.875, .098, -.47, .897]] }, cime: 48, // piedi: dove sono legati i quattro rami, e quanto sono lunghi
  posti: { ala: true, siede: a => clamp(a, .872, 1.42), cinghie: [1.3, 1.6, 1.35, 1.65, 1.38, 1.5], piede: a => PIEDE49(a), largo: 1.5, piano: [.48, .50], inciampi: [[-.50, -.08, 0, .05, .28], [-1.95, -1.0, .47, .05, .16]],
    pronto: [1.7, 1.6, 1.40, 1.55], boma: 2.98, gonna: { l: 1.02, y: .41, h: 1.10, sotto: [.20, .37], sopra: [1.75, 1.61] }, albero: -.28, indietro: -1.50, passaH: 0, centro: [-1.12, -.88], issa: -.68, terra: -.40, mano: [1.40, 1.42], sartia: [-.386, -.386, -.386] },
  stick: { due: true, L: 2.4, presa: 2.32, ala: [.13, .100, .9865] }, // ala: da che parte guarda quello lasciato, appoggiato sull'ala di dritta
  calza: { bocca: [1.865, .481, 0], dentro: [1.70, .40, 0] },
  fili: [{ s: -1, chi: 'crew' }, { s: 1, chi: 'crew' }, { s: -1, chi: 'helm' }, { s: 1, chi: 'helm' }],
  // riposo.segue: l'anello libero sta tanto piu' a prua di chi e' seduto accanto, se no il filo dell'uno finirebbe addosso all'altro. ala.piede: dove stanno i piedi di chi siede con le anche a z metri dalla mezzeria: sul fondo finche' ci arriva, poi contro il fianco del pozzetto, poi sull'ala; ala.prua: oltre non ci si mette il piede, c'e' la sartia
  trap: { man: .60, porta: [.165, .25], bordo: ORLO, passi: { prua: [.24, .48, .08], poppa: [.50, .80, .09] }, ala: { piede: PIEDE49, prua: -.42 }, crew: { corsa: x => [ORLO(x) - .005, 2.40], avanti: [.12, .05], riposo: { x: -.14, y: .96, z: 1.04, segue: .46 } }, helm: { corsa: x => [ORLO(x) - .005, 2.36], avanti: [.17, .08], riposo: { x: -.80, y: .96, z: 1.20, segue: .42 } } },
  fianco: { stampo: '49', fondo: .60, numero: [1.16, .115, .80, .235], riga: [.318, .010, -2.3, 2.22] },
  posa: { punti: [[1.95, 0, 0], [.85, -.42, 1], [.85, .42, 1], [-.65, -.62, 1.3], [-.65, .62, 1.3], [-2.05, -.58, 1.2], [-2.05, .58, 1.2]], lungo: 2.2, largo: .31, prua: 2.1 },
  punta: .51,
  // --- vele: fibra scura (js/vele49.js). La randa ha la testa quadra, sei stecche intere, e la bugna in fondo a tre metri di boma
  tela: 'nera',
  randa: { corda: liscia([[0, 2.92], [.083, 2.84], [.167, 2.752], [.25, 2.638], [.333, 2.51], [.417, 2.378], [.5, 2.236], [.583, 2.081], [.667, 1.912], [.75, 1.727], [.833, 1.521], [.917, 1.285], [1, .93]]), stecche: [.155, .325, .495, .665, .835, .955], filetti: [.155, .325, .495, .665, .835], fine: .90, sale: [2.37, 4.38], giu: .057, base: 2.92, lato: .10, gonna: { y: .41, l: 1.02, su: .35 } },
  fiocco: { corda: liscia([[0, 1.64], [.125, 1.456], [.25, 1.27], [.375, 1.077], [.5, .88], [.625, .682], [.75, .48], [.875, .267], [1, .05]]), stecche: [.2, .42, .64, .84], y0: .526, y1: 6.175, x0: 2.283, dx: .041 },
  gen: { y0: .54, testa: .074, bugna: [1.15, .60], avanti: [.88, .30, .66], base: 6.5, bocca: 2.16, alto: 7.5, rinvio: [-.20, .433, .715],
    riposo: [[.30, .43, .76], [1.35, .47, .42]], pigra: [[2.95, .95, .55], [2.47, .72, 0], [1.2, .56, -.46]], scotta: 4.4 },
  vista: { r: [13.6, 15.6], ly: [2.25, 2.55], nasce: 12.6, menu: [14.2, 3.5], albero: .06, forze: { randa: 1.0, fiocco: [1.2, 2.5], gen: [2.4, 3.6, 1.8], deriva: [-.1, -.6], timone: [-2.93, -.4], corpi: [-1.25, -.65], coda: -2.6, peso: 809 } },
  regia: { k: 1.22, prua: [2.5, .45], poppa: [-3.05, .3], fuori: [1.05, .5], testa: [-.95, 8.6], gen: [[4.345, .5, 0], [2.9, 4.6, 3.2], [-.3, 1.7, 3.5]], boma: [.06, 2.95, 1.6], bordo: [-.8, .55, 1.44], cima: 8.3, mezza: 2.5,
    vele: { corpi: [-1.0, 1.2], gen: [[-.6, 7.4, 0], [4.3, .5, 0], [-.4, 1.6, 3.5]], randa: [-.7, 8.3, .9, 2.95, 1.45] },
    camere: { pruaG: [[3.1, 1.25, 1.9], [-1.4, 1.0, 1.1]], prua: [[2.3, 1.2, 3.0], [-1.0, 1.0, 1.75]], palo: [[5.2, .80, .4], [-.7, 1.75, .5]], paloG: [[5.2, .80, 1.9], [-.7, 1.75, .6]], albero: [[-1.9, 8.9, .8], [-.5, .3, .7]], sartia: [[.7, 1.6, 4.3], [-1.0, .95, 1.8]], barra: [[-4.1, 1.55, 1.5], [-.2, 1.2, 1.1]], spalla: [[-3.2, 1.9, 2.5], [1.0, 1.2, .3]], giro: [[-4.1, 1.7, 0], [.2, 1.1, 0]] } },
  sfera: [3.7, 7.6], galla: () => 0, acquaVera: true, // acquaVera: dov'e' il pelo dell'acqua lo dicono le onde sotto lo scafo, non la quota della barca: coricata galleggia mezzo metro piu' su
  caduto: { rotta: 2.60, largo: 2.2, per: 4.2, x: [-3.0, 3.4], cala: -.95 },
  mare: { salta: { hip: [1.64, 2.01], x: [2.6, 2.1], orlo: 1.44, alto: .57, via: [1.36, 1.68], a: [1.70, 1.50], ax: [2.6, 2.2], xd: 2.2, zd: 1.42, cima: .69, su: [.72, 1.10] },
    tiene: { x: [-2.3, -.1], y: .585, z: x => ORLO(x) - .02 }, cavallo: { hip: [.69, 1.45], dentro: [.55, 1.04], fuori: [.20, 1.66], filo: [1.46, 1.36], mano: [.585, 1.38] }, deriva: [-.38, -.06, -1.02], fianco: .56, specchio: [-2.46, .13, .14, -2.86],
    posto: { x: -1.30, siede: 1.08, galla: [.70, .85], fin: 1.36, piede: .46 }, appeso: { x: [-1.45, -.66], y: .575, z: x => ORLO(x) - .018 }, dentro: { x: -1.10, z: .30, fino: [.35, .79] },
    ritto: { x: -.22, passo: .085, cima: [.58, 1.40], capovolta: [-.085, .50], sale: [0, 0, 0], leva: -.98 }, accoscia: { x: [-2.2, .1], lato: 1.30, piedi: [.52, .36], hip: [.78, .72], mano: [.45, .96] }, bordo: [-1.15, -.62], risale: { poppa: [-2.46, .13], lato: [1.44, .56], su: [.16, .66, .55], mano: -.15, y: 1.0, x: -1.75 },
    sopra: a => a.y > (Math.abs(a.z) > .87 ? .50 : .28) && Math.abs(a.z) < 1.38 && Math.abs(a.x) < 2.35 },
  pieno: { x: [-2.50, 2.42], fetta: [-2.44, 2.36], sezione: pieno49 },
  sagoma: { lar: x => (x < .12 ? 1.46 : .90 * smooth(2.5, .1, x)), x: [-2.52, 2.46], y: .54 },
  acqua: [[.6, 3.05, .70, 1.05], [-2.85, -2.45, 2.5, 2.25], [.6, 3.0, .61, 1.05], [2.36, 2.48, 0, 0]], luce: 8.8,
  aria: { nastri: [-.365, .46, .80, .245], quote: [2.1, 4.1, 6.3], fiocco: 5.4 },
  rotaia: { corsa: .42, pende: -.067, giu: [.24, .30, 0] },
  trackX: z => .565 - .105 * (z / .5) ** 2, trackY: z => .4435 - .020 * (z / .5) ** 2, SPALLA: [-.685, .46, .907],
};

export const DISEGNI = { '29er': D29, '49er': D49 }, disegno = id => DISEGNI[id] || D29;
