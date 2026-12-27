// Fisica del 29er. Nessun codice grafico. SI, passo fisso 1/120 s.
// Assi barca: x avanti, y a dritta, sbandamento phi > 0 = dritta giu'.
// Rotta psi: gradi bussola in radianti, r > 0 = accosta a dritta.
import { clamp, lerp, smooth, wrap, KN } from './wind.js';
import { T as tr } from './lingua.js';
import { Danni } from './danni.js';
import { Influssi, vela } from './influssi.js';
import { pulita } from './aria.js';
import { corpi, daSoli } from './corpi.js';
import { allaBarca } from './cavo.js';
export const DT = 1 / 120;
const D = Math.PI / 180, G = 9.81, RA = 1.225, RW = 1000;

export const P = {
  mBoat: 90, mMan: 65, L: 4.45, beam: 1.77, mast: 6.25,
  mastX: .55, bowX: 2.30, sternX: -2.15, poleX: 3.85,
  // strisce: z quota sul galleggiamento, a area m2, c corda m, f frazione di svergolamento
  main: [ { z: 1.35, a: 2.75, c: 2.25, f: .05 }, { z: 2.40, a: 2.55, c: 1.95, f: .30 },
          { z: 3.70, a: 2.15, c: 1.55, f: .62 }, { z: 5.05, a: 1.45, c: 1.05, f: 1 } ],
  jib: [ { z: 1.45, a: 2.15, c: 1.45, f: .1 }, { z: 2.95, a: 1.45, c: .85, f: 1 } ],
  gen: [ { z: 1.35, a: 6.2, c: 3.7, f: 0 }, { z: 3.05, a: 6.1, c: 3.5, f: .5 }, { z: 4.90, a: 4.5, c: 2.3, f: 1 } ],
  board: { A: .30, x: -.04, d: .55 }, rud: { A: .125, x: -2.42, d: .45 }, // punto a un quarto della corda delle pale vere
  // dove passano davvero albero, strallo e inferitura del gennaker alle varie altezze: da qui viene l'equilibrio della barca (randa orziera, fiocco e gennaker poggieri)
  alb: z => .300 - .046 * (z - .28) - .0030 * (z - .28) ** 2, str: z => 2.105 - .488 * (z - .55), gx: z => { const v = clamp((z - .5) / 4.96, 0, 1); return 3.85 - 3.72 * v + .74 * Math.sin(Math.PI * Math.pow(v, .8)); },
  yd0: 50, yd1: 260, yd2: 46, // smorzamento di imbardata dello scafo: acqua di traverso alle estremita' (r^2) e scafo lungo che avanza (u r)
  planeOn: 3.65, planeOff: 3.42, planeHeel: 13, // m/s: 7,1 e 6,6 nodi
  yCinghie: 1.05, yTrap: 1.8, zMan: .5, vBody: 1.7,
};

// --- quanto pesa quello che gira --------------------------------------------------------------------------------------------------
// Boma con bozzelli e scotta 4,2 kg (i boma da deriva fanno 1 kg al metro, armati piu' di 3), randa steccata 4,9 kg. In piu' l'aria che la vela sposta quando gira: ce n'e' piu' che vela, e quando la vela si ferma di colpo le arriva addosso.
// g: kg per metro dall'albero, z: gli stessi per la quota, I: inerzia attorno all'albero; ag, az, aI: l'aria
export const GIRA = (() => { const o = { kg: 0, g: 0, z: 0, I: 1.9, ag: 0, az: 0, aI: 0 }; for (const [m, r, z] of [[4.2, 1.25, 1.0], [1.5, 1.01, 1.35], [1.4, .88, 2.40], [1.2, .70, 3.70], [.8, .47, 5.05]]) { o.kg += m; o.g += m * r; o.z += m * r * z; o.I += m * r * r; }
  for (const s of P.main) { const m = RA * Math.PI / 4 * s.c * s.a; o.ag += m * s.c / 2; o.az += m * s.c / 2 * s.z; o.aI += m * s.c * s.c * .28; } return o; })();
export const GIRO = { d: 12 }; // resistenza dell'aria a boma e vela che girano
const BOMA = { L: 2.35, z: 1.0, d: .07 }; // lunghezza, quota sull'acqua, diametro
// La randa a barca coricata: nove metri quadri che l'acqua non lascia passare. Quattro pezzi di vela per ogni quota: [quota, distanza dall'albero, metri quadri]
const TELA = P.main.flatMap(s => [.125, .375, .625, .875].map(r => [s.z, s.c * r, s.a / 4])), ATELA = TELA.reduce((a, q) => a + q[2], 0), SOTTO = new Float64Array(TELA.length);
// quanta randa sta sott'acqua (0..1), da sbandamento e angolo del boma. Coricata la barca galleggia 16 cm piu' alta
export function immersa(sb, boom) {
  const s = Math.sign(sb) || 1, c = Math.cos(sb), f = Math.abs(Math.sin(sb)), l = Math.sin(boom * s) * f; let a = 0;
  for (let i = 0; i < TELA.length; i++) a += TELA[i][2] * (SOTTO[i] = smooth(0, .12, TELA[i][1] * l - .16 * f - TELA[i][0] * c));
  return a / ATELA;
}

// --- profilo di una striscia di vela ------------------------------------
// a in gradi (>=0), camber 0 piatta .. 1 grassa. Scrive S.cl, S.cd, S.fill
export const S = { cl: 0, cd: 0, fill: 0, st: 0 };
export const DIN = { a: 8, cl: .30, giu: 4.0, su: .9 }; // portanza dinamica: gradi e forza in piu', secondi prima che il flusso si stacchi, secondi per riattaccarsi
export function sail(a, camber, AR, kInd, ged, mem = a) { // mem: angolo a cui il flusso si e' gia' adattato; se la vela viene aperta in fretta il flusso resta attaccato qualche secondo di piu'
  // oltre 90 gradi il flusso arriva dalla balumina: la spinta cala e si inverte
  if (a > 90) a = 90 + (a - 90) * 1.8;
  const dy = clamp((a - mem) / DIN.a, 0, 1);
  const aMax = (ged ? 14.5 : 16.5 + 4 * camber) + DIN.a * dy, lo = ged ? 6 : 2 + 2.5 * camber;
  const clM = (ged ? 1.55 : 1.10 + .42 * camber) * (1 + DIN.cl * dy);
  const fill = smooth(lo - 2, lo + 4, a);
  // la pancia fa portanza anche con la corda quasi in filo al vento. Quando l'inferitura comincia a sbattere (fill) il resto della vela, tenuto dalle stecche, tira ancora: la forza se ne va piano, non di colpo
  const a0 = ged ? 0 : 2 + 3 * camber, tiene = ged ? fill : smooth(2 * camber - 2, 2 * camber + 5, a);
  const att = clM * Math.sin(Math.PI / 2 * Math.min((a + a0) / (aMax + a0), 1)) * tiene;
  const s = smooth(aMax + 2, aMax + (ged ? 24 : 16), a), r = Math.min(a, 180) * D;
  const st = 1.12 * Math.sin(2 * r), dst = (ged ? 1.35 : 1.28) * Math.sin(r) ** 2;
  S.cl = att * (1 - s) + st * s;
  // ogni pancia ha la sua portanza giusta: quella con cui l'aria entra in filo all'inferitura. Una vela grassa che deve spingere poco, perche' c'e' troppo vento, lavora con un angolo troppo piccolo: dietro all'albero l'aria si stacca e frena (Marchaj, lamine curve; Milgram 1971). E' per questo che col vento forte si smagrisce
  const piena = ged ? 0 : Math.max(0, .55 + .95 * camber - att);
  S.cd = .014 + .018 * camber + .07 * (1 - tiene) + att * att * (1 - s) / (Math.PI * AR) * kInd + dst * s + .055 * piena * piena * (1 - s) * tiene;
  S.fill = fill; S.st = smooth(aMax + .8, aMax + 6.5, a); return S;
}
// La forma della randa, dalle regolazioni. Chi tira giu' il boma e' il vang, oppure la scotta quando il boma e' quasi al centro.
// Il cunningham piega la cima dell'albero: la balumina in alto si apre e scarica, la meta' alta si smagrisce, il grasso va avanti. Il vang piega l'albero in basso e smagrisce la meta' bassa. Le stesse formule servono a regola.js, per dire dove sarebbe la forma migliore
export const giuBoma = (scotta, vang) => Math.max(vang, smooth(.72, .98, scotta) * .85), svergV = (giu, qA) => (2.5 + 27 * (1 - giu) * (.35 + .65 * smooth(5, 55, qA))) * D, svergC = (cun, qA) => 6.5 * D * cun * smooth(6, 50, qA);
// qA: pressione del vento, in pascal. Col vento il tessuto cede e la vela si gonfia da sola: quello che non si tira diventa pancia
export const grasso = (i, out, vang, cun, qA = 0) => { const p = smooth(18, 95, qA); return clamp(i < 2 ? .95 - .85 * out - .42 * vang - .10 * cun + .25 * p * (1 - out) * (1 - .5 * vang) : .72 - .25 * out - .24 * vang - .40 * cun + .20 * p * (1 - cun) * (1 - .4 * vang), 0, 1.25); };
export const limBoma = scotta => (3 + 77 * Math.pow(1 - scotta, 1.35)) * D, limScotta = d => clamp(1 - Math.pow(clamp((d - 3) / 77, 0, 1), 1 / 1.35), 0, 1);
// --- pinne ---------------------------------------------------------------
const F = { cl: 0, cd: 0 };
function foil(a, slope, AR, tardi = 0) { // a in rad con segno. tardi: pinna corta, stalla piu' tardi
  const s = Math.sign(a) || 1, b = Math.min(Math.abs(a), Math.PI - Math.abs(a));
  const lin = Math.min(slope * b, 1.12), st = smooth(.27 + tardi, .46 + tardi, b);
  const plate = 1.15 * Math.sin(2 * b);
  F.cl = s * (lin * (1 - st) + plate * .85 * st);
  F.cd = .0095 + lin * lin * (1 - st) / (Math.PI * AR * .9) + 1.6 * Math.sin(b) ** 2 * st;
  return F;
}
// aft sotto zero = pesi avanti: piano e con poca aria la poppa esce e si va un filo meglio, forte si spinge la prua nell'acqua
// resistenza d'onda in rapporto al peso: in dislocamento cresce ripida (la barca e' prigioniera della sua onda), in planata resta bassa
const crDisl = (u, aft) => .030 * smooth(1.1, 3.6, u) + .010 * Math.exp(-(((u - 3.0) / .65) ** 2)) + .026 * smooth(3.1, 4.5, u) + .085 * Math.max(0, u - 4.2) + .014 * Math.max(-.45 - .95 * smooth(2.1, 1.3, u), aft) * (aft < 0 ? .5 : 1) * smooth(.6, 2, u) * smooth(4.4, 2.6, u) + .010 * Math.max(0, -aft) * smooth(3.4, 4.8, u) - .0080 * clamp(-aft - 1, 0, .5) * smooth(2.3, 1.5, u) * smooth(.8, 1.5, u); // col prodiere a prua lo specchio esce del tutto: conta solo finche' si va piano
const crPlan = (u, aft) => .0225 + .0045 * u + .012 * smooth(5.0, 3.3, u) + .016 * (1 - aft) * smooth(3.8, 6.2, u);
// --- lo scafo a fette ------------------------------------------------------
// Sette fette lunghe 64 cm misurate sul modello vero (tools/boat.py): k quota della chiglia, p sua pendenza (sopra zero = sale verso prua), l mezza larghezza al galleggiamento, w mezza falchetta, g quota della falchetta, r quanta parte della portanza (chi corre preme di piu' sulla parte davanti).
// Ogni fetta galleggia per quanto e' immersa, frena i sussulti, spinge in su se corre con un po' di incidenza. Fuori dall'acqua non fa niente: e' cosi' che la barca vola.
export const FETTE = { n: 7, d: .6357, x0: -1.832, k: [-.052, -.085, -.115, -.125, -.125, -.106, -.047], p: [-.056, -.044, -.040, -.008, .008, .062, .200], l: [.522, .534, .521, .467, .369, .234, .077], w: [.867, .883, .884, .800, .518, .331, .141], g: [.444, .465, .475, .468, .433, .421, .425], r: [.70, .80, .95, 1.15, 1.40, 1.50, 1.50] };
// il frangente: spinta in avanti e di lato (N per ogni (m/s)2 di differenza fra acqua bianca e barca), a che altezza spinge (m), quanta aria c'e' dentro
export const FRA = { x: 34, y: 150, z: .55, aria: .35 };
export const GAL = { ca: .50, cw: .5, cl: .45, cs: .4, cd: .5, su: .045, ponte: .85, baffo: .12, zg: .62, I: 300, b0: .96, b1: .84, sf: .25, sg: .35 }; // massa d'acqua che si muove con lo scafo, smorzamento da fermi (m/s), portanza, risucchio, colpo, spessore d'acqua che basta a reggere (m), coperta sott'acqua, quota del baricentro, inerzia di beccheggio, quanto si alza l'onda di prua quando la prua affonda e non si plana, parte bagnata in dislocamento e in planata, quota della spinta di fiocco e gennaker che va in su
const NF = FETTE.n, XF = FETTE.k.map((_, i) => FETTE.x0 + i * FETTE.d), AF = FETTE.l.map(l => 2 * l * FETTE.d), BF = FETTE.l.map((l, i) => 2.6 * (FETTE.w[i] - l) * FETTE.d), DP = FETTE.g.map((g, i) => g - FETTE.k[i]), MF = FETTE.l.map(l => RW * Math.PI / 2 * l * l * FETTE.d), L3 = FETTE.l.map(l => l ** 3), SL = FETTE.l.reduce((a, l) => a + l, 0), SL3 = L3.reduce((a, l) => a + l, 0);
// dove stanno i due corpi lungo la barca, metri: 0 al loro posto, 1 tutti a poppa, -1 avanti, il prodiere all'albero
// Sotto -1 il prodiere passa fra albero e sartia. Dalla parte libera va seduto davanti all'albero; dalla parte del fiocco (sv) si ferma accanto all'albero, dietro la bugna. Al trapezio cammina sul bordo, fuori dalla sartia
// Oltre 1 si va fino in fondo: il timoniere seduto sullo specchio, il prodiere subito davanti. Sotto -2 il prodiere e' in punta, dove la coperta si stringe; il timoniere puo' andare avanti fin dietro la sartia
export const LUNGO = { H: [-1.6, 1.5], C: [-2.6, 1.5] }, xTim = f => (f > 1 ? -1.62 - (f - 1) * .66 : f >= 0 ? lerp(-.98, -1.62, f) : f >= -1 ? lerp(-.98, -.62, -f) : -.62 + Math.min(.6, -f - 1) * .55), xPro = (f, trap = 0, sv = 0) => { const c = lerp(-.42, -.36, trap); return f > 1 ? -1.02 - (f - 1) : f >= 0 ? lerp(c, -1.02, f) : f >= -1 ? lerp(c, -.14, -f) : lerp(-.14, lerp(lerp(.80, .22, sv), .62, trap), Math.min(1, -f - 1)) + inPunta(f, trap, sv); }, inPunta = (f, trap, sv) => clamp(-f - 2, 0, .6) * (1 - sv) * lerp(.75, .45, trap);
// Avanti e indietro coi tasti. Tenendo premuto il prodiere si ferma un attimo alla sartia, poi passa davanti all'albero, e ancora avanti fino in punta; indietro lo stesso. Fra la sartia e l'albero non ci si ferma. o: memoria di chi preme
export const versoPrua = (b, c, f, nuovo, dt = 0, o = {}) => { const a = b.aftC, q = c.aftC; if (nuovo) o.t = 0; const passa = () => nuovo || (o.t = (o.t || 0) + dt) > .40;
  if (a < -1.01 || q < -1.01) return f > 0 ? (a > -1.97 ? Math.min(q, -2) : clamp(a - .3, LUNGO.C[0], -2)) : a < -2.03 ? Math.min(-2, a + .3) : a <= -1.97 && q !== -1 && !passa() ? -2 : -1;
  return f > 0 && a < -.97 ? (passa() ? -2 : -1) : clamp(a - f * .3, -1, LUNGO.C[1]); };
// tasto lasciato: ci si ferma dove si e', tranne che a meta' fra sartia e albero
export const lasciato = (b, c) => (Math.min(b.aftC, c.aftC) >= -1 || b.aftC <= -2 ? b.aftC : c.aftC);
// mezza larghezza della coperta: a prua si stringe
export const bordoY = x => { const q = clamp((x - FETTE.x0) / FETTE.d, 0, NF - 1.001), i = Math.floor(q); return lerp(FETTE.w[i], FETTE.w[i + 1], q - i); };
// i comandi. aft muove tutti e due insieme avanti (-1) e indietro (1); aftH e aftC uno alla volta
const comandi = () => ({ rud: 0, main: .6, jib: .75, gen: .35, out: .5, vang: .4, helmY: 0, crewY: 0, trap: false, trapExt: 1, gen_up: false, boomPull: 0, get aft() { return (this.aftH + this.aftC) / 2; }, set aft(v) { this.aftH = this.aftC = v; }, aftH: 0, aftC: 0, cun: 0, der: 1, farf: false }); // cun: cunningham, der: deriva (1 tutta giu', 0 tutta su)
const giro = a => { a = wrap(a); return a < -Math.PI / 2 ? a + 2 * Math.PI : a; }; // angolo dal lato della vela, da -90 a 270: in poppa piena, con aria che passa di qua e di la' della poppa, non salta di un giro
const bodyMove = (y, want, v, dt) => y + clamp(want - y, -v * dt, v * dt);

// Gennaker. a, b: gradi di svergolamento dalla base alla penna, tutto cazzato e in piu' lascando. In alto il vento arriva 10-15 gradi piu' da poppa che in basso, e la vela e' tagliata per seguirlo: cosi' tutta l'inferitura arriva insieme al punto giusto, e la spalla si piega un attimo prima del resto
// buono: gradi d'attacco con cui sta aperto e tira al massimo; riapre: quanto in piu' bisogna cazzare perche' un pezzo che si e' piegato si gonfi di nuovo
export const TG = { a: 6.5, b: 10, buono: 13, riapre: 6 };
export const FIOCCO = 11.5; // gradi del fiocco tutto cazzato: un filo troppo chiuso di bolina, dove la randa gli porta aria piu' larga. Il punto buono e' tre gradi piu' fuori
// dove si sta in acqua: allo specchio di poppa, alla deriva, e il posto del timoniere fra coperta e boma (avanti, verso dritta; s = lato dell'albero)
export const POPPA = s => [-2.62, s * .60], DERIVA = s => [.02, -s * 1.28], POZZETTO = s => [-.95, s * .62], POSTO = s => [-.98, s * .72]; // pozzetto: in piedi sul fianco basso della barca coricata
export const RES = { giu: 1.6, su: 2.2, mg: .24, ms: .40, p0: 165, p1: 330, on: 360 }; // riserva di planata: quanto in fretta si consuma e si ricarica; spinta minima (N) senza e con gennaker, che tiene giu' la prua
export class Boat {
  constructor(o = {}) {
    Object.assign(this, { x: 0, y: 0, psi: 0, u: 2.5, v: 0, r: 0, phi: 0, p: 0, t: 0 }, o); this.t0 = this.t; // t0: quando e' nata; in rete il tempo e' quello della regata, negativo prima del via
    this.boom = 0; this.boomV = 0; this.botta = { k: 0, y: 0, x: 0, n: 0 }; this.varea = 0; this.jibA = 0; this.genA = 60 * D; this.genSide = -1; this.genSwap = 1; this.farf = 0; this.farY = null; this.copJ = 0; // farf: fiocco tenuto a mano sopravvento (0..1); copJ: quanto la randa copre il fiocco in poppa
    this.pitch = .021; this.pitchV = 0; this.heave = .025; this.heaveV = 0; this.A = new Float64Array(NF * 8); this.mo = new Float64Array(NF * 4); this.pende = this.vpende = this.monte = this.fr = this.frV = this.ayf = this.wl = 0; this.qb = new Float64Array(NF).fill(1); this.app = this.peso = 1; this.bag = 1; this.stab = 1; this.prua = -.4; this.surf = 0; this.volo = 0; this.acc = 0; this.w0 = { alta: 0, fase: 0 }; this.suOnda = false; this.aria = 0; this.vCad = 0; this.sottoT = 0; this.ingT = 99; this.fuori = 0; // beccheggio (prua in su), quota, acqua sotto le fette, quanto l'acqua regge (1 = tutto il peso), quanto scafo e' bagnato, metri d'acqua sopra la prua
    // comandi (obiettivi, scritti da giocatore o computer)
    this.cmd = comandi();
    // stato reale di mani e corpi
    this.rud = 0; this.sMain = .6; this.sJib = .75; this.sGen = .35; this.out = .5; this.vang = .4; this.cun = 0; this.der = 1; this.alzo = 0; // alzo: di quanto il boma sale in fondo (rad) quando ne' vang ne' scotta lo tirano giu'
    this.helmY = 0; this.crewY = 0; this.trap = 0; this.trapPhase = 'in'; this.trapT = 0; // trap 0..1 quanto e' fuori
    this.holder = 'crew'; this.passT = 0; this.passTo = null;
    this.tela = this.zuppa = this.colpoA = this.bagn = 0; // tela: quanto gennaker e' fuori dalla calza, anche quando l'albero non c'e' piu'; zuppa: quanta acqua ci sta sopra; colpoA: quanto forte l'albero sta per battere sull'acqua; bagn: quanta randa e' sott'acqua (0..1)
    this.hoist = 0; this.curl = [1, 1, 1]; this.gmem = [14, 14, 14]; this.fill = { main: 1, jib: 1, gen: 0 };
    this.mode = 'sail'; this.capT = 0; this.wet = 0; this.rightT = 0; this.righting = null; this.wantR = false; this.abH = 1; this.abC = 1; this.gat = null; this.gatOpen = 0; this.mob = null;
    this.scivola = { helm: 0, crew: 0 }; this.bagno = { crew: 0, helm: 0 }; this.cede = this.cedeV = this.tira = this.preme = this.nT = 0; this.cavo = null; this.uomo = { helm: null, crew: null }; this.timona = 'helm'; // corpi e acqua (js/corpi.js): quanto sono bagnati i due, di quanto l'acqua porta indietro chi e' al trapezio; cavo: ha perso i piedi ed e' appeso al filo (js/cavo.js); uomo: chi e' libero nel lago (js/inacqua.js); timona: chi ha la barra
    this.ev = []; this.hist = []; this.histT = 0; this.cause = null; this.capsizes = 0; this.dist = 0;
    this.w = { tws: 0, twd: 0, g: 0 }; this.wave = { h: 0, sx: 0, sy: 0 };
    this.scie = null; this.scia = null; this.ar = pulita(); this.aw = { x: 0, y: 0 }; this.AWA = 0; this.AWS = 0; this.TWA = 0; this.q = { heel: 0, right: 0, crew: 0, hull: 0 };
    this.dn = new Danni(); this._C = { main: [0, 0, 0, 0], jib: [0, 0], gen: [0, 0, 0] }; this.im = { randa: 0, fiocco: 0, gen: 0, sband: 0, timone: 0 }; this.noRud = false; this.f = { main: [0, 0], jib: [0, 0], gen: [0, 0], board: 0, rud: 0, drag: 0, mainZ: 2.7, genZ: 3 };
    this.inf = new Influssi(); this.nInf = 0; this.Gs = { main: [0, 0, 0, 0], jib: [0, 0], gen: [0, 0, 0] }; this.gir = 0; this.giusto = { main: 30, jib: 30, gen: [80, 86, 92] }; this.collo = this.fermoT = this.colV = 0; // le vele che piegano l'aria l'una per l'altra; gir: gradi che la randa vede piu' da prua per colpa di fiocco e gennaker
    this.ear = 0; this.al = { main: 0, jib: 0, gen: 0, genTop: 0 }; this.shade = 0; this.copre = 0; this.load = { main: 0, gen: 0 }; this.tt = { main: Array.from({ length: 4 }, () => ({ lu: 0, st: 0, V: 0 })), jib: Array.from({ length: 2 }, () => ({ lu: 0, st: 0, V: 0 })), gen: Array.from({ length: 3 }, () => ({ lu: 0, st: 0, V: 0 })) }; // per ogni striscia: quanto sbatte, quanto stalla, aria, angolo (ang) e circolazione (G, m2/s): da qui i filetti e l'aria che si vede (flusso.js)
    this.aftH = this.aftC = this.sv = 0; this.plane = 0; this.onPlane = false; this.pumpT = 0; this.pumpRest = 0; this.push = 0; this.pl = { vel: false, piatta: false, pesi: false, vele: false, need: 0 }; this.planeT = 0; this.res = 0; // planata; res: riserva, 1 = barca lanciata, 0 = sta per ricadere
    this.mainLim = 0; this.genLim = 0; this.twist = 0; this.rm = 1000; this.lastTackSide = 0;
  }
  // --- azioni ---
  passMain() { // cambia SOLO quando richiesto
    if (this.passT > 0 || this.mode !== 'sail' || this.abH < .5 || this.abC < .5) return false;
    if (this.hoist > .02 && this.holder === 'helm') return false; // il prodiere ha in mano la scotta del gennaker
    this.passTo = this.holder === 'helm' ? 'crew' : 'helm'; this.passT = 1; if (this.passTo === 'crew') this.cmd.gen_up = false; this.ev.push(['pass', this.passTo]); return true;
  }
  pump() { // una sola tirata di scotta per far partire la planata: una per onda o raffica (regola 42.3c)
    if (this.mode !== 'sail' || this.pumpT > 0 || this.pumpRest > 0 || this.onPlane || this.passT > 0) return false; this.pumpT = .75; this.pumpRest = 6; this.ev.push(['pump']); return true;
  }
  startRighting() { if (this.mode === 'capsized' && !this.wantR) { this.wantR = true; this.rightT = 0; this.righting = 'swim'; return true; } return false; }
  get aboard() { return (this.abH + this.abC) / 2; }
  // qualcuno e' in acqua: finche' non e' di nuovo a bordo la barca non e' in regata (regola 48.2, prima 47.2)
  get manca() { return !!(this.uomo.helm || this.uomo.crew); }
  // pesi avanti (-1) e indietro (1): la media dei due corpi, che pesano uguale
  get aft() { return (this.aftH + this.aftC) / 2; } set aft(v) { this.aftH = this.aftC = v; }
  // Passo del gatto: mentre la barca cade sottovento il prodiere scavalca la falchetta alta e si ritrova in piedi sulla deriva.
  // Facile da seduto sopravvento, molto meno dal trapezio (prima ci si sgancia), impossibile dal lato che affonda.
  gattoTime() { const s = Math.sign(this.sb) || 1, y = this.crewPos * -s; if (y < .12) return 9; return this.trap > .05 || this.trapPhase !== 'in' ? 1.45 : lerp(1.15, .85, smooth(.1, .8, y)); }
  startGatto() { if (!this.gatOpen || this.gat || this.mode === 'sail' && this.abC < .5) return false; this.gat = { t: 0, d: this.gattoTime(), y0: this.crewPos, tr0: this.trap }; this.gatOpen = 0; this.cmd.trap = false; this.ev.push(['gattovia']); return true; }
  get windSide() { return this.TWA >= 0 ? 1 : -1; } // +1 vento da dritta
  // Sulle onde grandi la barca pende con l'acqua, come un tappo: chi e' a bordo sente il peso perpendicolare all'acqua e non si accorge di niente. Lo sbandamento che conta e' quello rispetto all'acqua: sb, e la sua velocita' vsb. Su onde corte, e in acqua piatta, e' quello rispetto all'orizzonte
  get sb() { return this.phi + this.pende; } get vsb() { return this.p + this.vpende; }
  // vento rispetto all'acqua. Fra onde piu' grandi della barca l'acqua corre, avanti in cresta e indietro nel cavo, e la barca con lei: e' questo il vento che le vele sentono e che si regola con la scotta
  get vw() { const c = this.wl > 0 && this.mare ? (this.w0.corre || 0) * this.wl : 0; return c ? Math.max(.5, this.w.tws + c * (Math.sin(this.w.twd) * this.mare.dx + Math.cos(this.w.twd) * this.mare.dy)) : this.w.tws; }
  // e quanto corre la barca sull'acqua, non sul fondo
  get uw() { const c = this.wl > 0 && this.mare ? (this.w0.corre || 0) * this.wl : 0; return c ? this.u - c * (Math.sin(this.psi) * this.mare.dx + Math.cos(this.psi) * this.mare.dy) : this.u; }
  // di lato: quello che resta tolta l'acqua che corre e' lo scarroccio
  get vl() { return this.wl > 0 && this.O ? this.v - this.O.vo * this.wl : this.v; }
  get heelLee() { return -this.sb * this.windSide; }  // >0 sottovento
  // velocita' vera lungo il vento: nella rotta conta anche lo scarroccio
  get vmg() { return (this.u * Math.cos(this.TWA) + this.vl * Math.cos(this.sb) * Math.sin(this.TWA)) / KN; }
  get scarroccio() { return Math.abs(this.u) + Math.abs(this.v) < .25 ? 0 : Math.atan2(-this.vl * Math.cos(this.sb) * this.windSide, Math.abs(this.uw) + .02) / D; } // gradi sottovento fra la prua e la rotta vera
  // quella che si legge: in avanti come la vede chi sta a riva, surf compreso; di lato solo lo scarroccio, non l'acqua che si porta dietro la barca
  get speedKn() { return Math.hypot(this.u, this.vl) / KN; }
  // gradi dalla poppa piena, positivi col vento dal lato giusto, negativi quando arriva dal lato del boma
  get poppa() { const d = 180 - Math.abs(this.TWA) / D; return this.boom * this.TWA < 0 ? d : -d; }
  // si puo' aprire il fiocco dall'altra parte: vento quasi in poppa, randa fuori, niente gennaker, fiocco sano
  get farfPuo() { return this.mode === 'sail' && this.abC > .5 && this.hoist < .02 && !this.cmd.gen_up && Math.abs(this.boom) > 35 * D && this.poppa < 16 && this.poppa > -12 && this.dn.intera('jib') > .4 && !this.dn.palo; }
  // Farfalla: il prodiere va accanto all'albero dalla parte sopravvento e tiene fuori la bugna del fiocco col braccio. Finisce orzando, issando o strambando
  farfalla(c, dt) {
    const bs = Math.sign(this.boom) || 1, p = this.poppa; this.farS ||= bs; if (this.mode !== 'sail' || c.gen_up || this.hoist > .02 || bs !== this.farS || p > 23 || p < -19) { c.farf = false; this.farS = 0; this.farY = null; if (c.aftC < -1) c.aftC = -1; this.ev.push(['farfalla', 0]); return; }
    const so = this.sb * -bs / D; if (this.farY === null || Math.abs(this.farY - this.crewY) > .3) this.farY = this.crewY; if (so < 5) this.farY += clamp(-bs * .58 - this.farY, -.42 * dt, .42 * dt); c.aftC = -2; c.crewY = this.farY; c.trap = false; // si sposta piano, che la barca non gli cada addosso
  }
  get genBusy() { return this.cmd.gen_up !== (this.hoist > .5) || (this.hoist > .02 && this.hoist < .98); }

  // ogni quattro passi, dalle circolazioni di adesso, l'aria in piu' che ogni striscia riceve dalle altre vele. L'aria ci mette un paio di decimi a prendere la nuova strada
  parlano(dt) {
    if ((this.nInf++ & 3) !== 0) return; const T = this.tt, G = this.Gs, I = this.inf, A = this.geo || (this.geo = { main: vela(P.alb, P.main, T.main), jib: vela(P.str, P.jib, T.jib), gen: vela(P.gx, P.gen, T.gen) }), e = Math.min(1, dt * 4 / .18), su = this.mode === 'sail' && !this.dn.albero; for (const k in G) { const q = T[k], ok = su && (k !== 'gen' || this.hoist > .5); for (let i = 0; i < q.length; i++) G[k][i] += ((ok ? q[i].G || 0 : 0) - G[k][i]) * e; }
    if (!su) { I.zero(); this.gir = 0; return; } const V = Math.max(.5, this.AWS); I.calcola(this.hoist > .5 ? A : { main: A.main, jib: A.jib }, G, this.aw.x / V, this.aw.y / V);
  }
  // quanto e' piegato l'albero da vang e cunningham, 0..1
  get piega() { return clamp(.45 * this.vang + .55 * this.cun, 0, 1); }
  // albero in acqua: niente vele, niente trapezio. I due stanno bassi e tengono la barca in piedi col peso, il vento la porta dove vuole
  disalberata(dt, c) { if (this.giuA >= 1 && this.mode === 'sail' && this.aboard > .4) this.ammaina(dt); const L = this.dn.latoA, y = clamp(-(this.sb - L * .07) * 3.0 - this.vsb * 1.1, -.72, .72); this.giuA = Math.min(1, (this.giuA || 0) + dt / 1.2); c.gen_up = c.trap = c.farf = false; c.boomPull = 0; this.hoist = 0; if (this.passT > 0) { this.passT = 0; this.passTo = null; } c.helmY = y - L * .06; c.crewY = y - L * .12; c.aftH = .1; c.aftC = -.1; }

  // appoggia la barca sull'acqua che c'e' in questo punto: alla partenza, o quando la si sposta
  // la randa coricata resta dov'e' l'acqua: ogni pezzo si muove col boma, con l'albero che scende o sale e con la barca che avanza, e l'acqua lo frena col quadrato della velocita'
  frenaAcqua(dt, I) {
    this.bagn = immersa(this.sb, this.boom); if (this.bagn < 1e-4) return;
    const s = Math.sign(this.sb) || 1, b = this.boom * s, giu = this.vsb * s * Math.cos(b), av = this.u * Math.sin(b), w0 = this.boomV * s; let w = w0;
    for (let g = 0; g < 7; g++) { let F = I * (w - w0) / dt, d = I / dt; for (let i = 0; i < TELA.length; i++) { if (!SOTTO[i]) continue; const q = TELA[i], v = w * q[1] + giu * q[0] + av, e = .6 * RW * q[2] * SOTTO[i] * q[1] * Math.abs(v); F += e * v; d += 2 * e * q[1]; } const x = F / d; w -= x; if (Math.abs(x) < 1e-4) break; }
    this.boomV = w * s;
  }
  posa(waves) { if (!waves) return; const A = this.A, s = Math.sin(this.psi), c = Math.cos(this.psi); let h = 0, m = 0; const E = this.mo; let l = 0; waves.fila(this.x + s * FETTE.x0, this.y + c * FETTE.x0, this.t, s, c, FETTE.d, NF, A, E); for (let i = 0; i < NF; i++) { h += A[i * 8] / NF; m += A[i * 8 + 1] / NF; l += E[i * 4] / NF; } const p0 = this.pende; this.wl = waves.lungo || 0; this.pende = this.wl * Math.atan(l); this.phi += p0 - this.pende; this.vpende = 0; this.heave = .025 + h; this.pitch = .021 + Math.atan(m) * .9; this.heaveV = this.pitchV = 0; }

  // di quanto pende l'acqua sotto la barca in questo momento, e quanto in fretta: serve quando lo stato arriva da un altro computer
  pendi(waves) { const s = Math.sin(this.psi), c = Math.cos(this.psi), q = this._q || (this._q = {}), wl = this.wl = waves.lungo || 0, pe = d => { waves.lunga(this.x - (this.u * s + this.v * c) * d, this.y - (this.u * c - this.v * s) * d, this.t - d, q); return wl * Math.atan(q.pend * (waves.dx * c - waves.dy * s)); }; this.pende = pe(0); this.vpende = clamp((this.pende - pe(.05)) / .05, -3, 3); }

  // ferma ad aspettare il via: vele lasche che sbattono, boma gia' sottovento, i due seduti sopravvento quanto chiede il vento (m/s)
  inAttesa(tws) { const w = this.windSide, y = clamp((tws / KN - 6) / 16, 0, 1), c = this.cmd; this.boom = -w * 54 * D; this.jibA = -w * 34 * D; c.helmY = this.helmY = w * lerp(.35, 1.0, y); c.crewY = this.crewY = w * lerp(.05, .85, y); }

  step(dt, field, waves) {
    const c = this.cmd, w = field.sample(this.x, this.y, this.t, this.w), spo = this.scie ? this.scie.su(this, w) : null; // spo: che cosa fanno al vento le altre barche (js/aria.js)
    const sp = Math.sin(this.psi), cp = Math.cos(this.psi), A = this.A; this.mare = waves || null;
    const E = this.mo; if (waves) waves.fila(this.x + sp * FETTE.x0, this.y + cp * FETTE.x0, this.t, sp, cp, FETTE.d, NF, A, E); else { A.fill(0); E.fill(0); } { const w = this.wave; w.h = A[24]; w.sx = A[25] * sp + A[26] * cp; w.sy = A[25] * cp - A[26] * sp; }
    this.TWA = wrap(w.twd - this.psi);
    // onde grandi: di quanto pende l'acqua sotto la barca, di lato (pende) e in avanti (monte), e quanta acqua di frangente ha addosso (fr)
    const wl = this.wl = waves ? waves.lungo || 0 : 0; let sL = 0; { let fr = 0, m = 0; if (wl > 0) for (let i = 0; i < NF; i++) { sL += E[i * 4] / NF; m += A[i * 8 + 1] / NF; fr += E[i * 4 + 1] / NF; } const pe = wl * Math.atan(sL); this.vpende += ((wl > 0 ? clamp((pe - this.pende) / dt, -3, 3) : 0) - this.vpende) * Math.min(1, dt / .06); this.pende = pe; this.monte = wl * Math.atan(m); this.fr = fr; }
    const fi = this.sb, vfi = this.vsb;
    if (this.abH < 1 || this.abC < 1 || this.timona !== 'helm') daSoli(this, dt); if (c.farf) this.farfalla(c, dt); else this.farY = null; this.hands(dt, c); this.bodies(dt, c); this.farf += clamp((c.farf && this.aftC < -1.75 && this.crewY * this.boom < 0 && Math.abs(this.crewY) > .42 && this.handsFree ? 1 : 0) - this.farf, -dt / .5, dt / .8);
    if (this.dn.albero) this.disalberata(dt, c); else { this.giuA = 0; this.tela = this.hoist; }
    // vento nel riferimento barca (vettore verso cui soffia)
    let wx = -w.tws * Math.cos(this.TWA), wy = -w.tws * Math.sin(this.TWA), gx = 0, gy = 0; if (spo && spo.tb > 0) { wx += spo.fx * sp + spo.fy * cp; wy += spo.fx * cp - spo.fy * sp; gx = spo.gx * sp + spo.gy * cp; gy = spo.gx * cp - spo.gy * sp; } this.gx = gx; this.gy = gy; // nell'aria sporca il vento e' agitato e non e' uguale a tutte le altezze
    const cph = Math.cos(fi), sph = Math.sin(fi);
    // Mb: le vele spingono in alto e tengono giu' la prua. Zb: strallo e inferitura del gennaker pendono all'indietro, percio' una parte della spinta va in su, davanti
    let X = 0, Yh = 0, N = 0, K = 0, Kheel = 0, Ns = 0, Mb = 0, Zb = 0; const f = this.f, I0 = this.im, dn = this.dn, EF = dn.eff, CA = this._C;
    const up = dn.albero ? 0 : this.mode === 'sail' ? 1 : smooth(80, 45, Math.abs(fi) / D) * .35 * lerp(1, .3, smooth(11, 18, w.tws)); // vele in acqua o gocciolanti; in burrasca si raddrizza con le scotte in bando
    // vento apparente a 3 m per strumenti e computer
    { const s = 1, ax = wx * s - this.u, ay = (wy * s - this.v) * cph; this.aw.x = ax; this.aw.y = ay; this.AWS = Math.hypot(ax, ay); this.AWA = Math.atan2(-ay, -ax); }
    this.parlano(dt); const IM = this.inf.o.main, IJ = this.inf.o.jib;

    // la pompata: per tre quarti di secondo le vele incontrano piu' aria
    this.pumpRest = Math.max(0, this.pumpRest - dt); if (this.pumpT > 0) this.pumpT = Math.max(0, this.pumpT - dt); const pmp = 1 + .42 * Math.sin(Math.PI * clamp(this.pumpT / .75, 0, 1));
    // con un filo d'aria la tela pesa quanto la spinta: a barca piatta le vele pendono e sbattono, sbandata qualche grado sottovento cadono da sole in forma. Sopra gli 8 nodi in faccia non conta piu'
    const cade = this.cade = 1 - .12 * smooth(4.4, 2.2, this.AWS) * (1 - smooth(-3, 7, this.heelLee / D));
    // === RANDA ===
    const lim = limBoma(this.sMain); this.mainLim = lim;
    const qA = .5 * RA * this.AWS * this.AWS, down = giuBoma(this.sMain, this.vang);
    const cu = this.cun, twV = svergV(down, qA), apre = svergC(cu, qA), twT = twV + apre; this.twist = twT;
    this.alzo += (.27 * (1 - down) * (.25 + .75 * smooth(4, 45, qA)) * (.35 + .65 * this.fill.main) - this.alzo) * Math.min(1, dt * 6);
    const bs = Math.sign(this.boom) || 1;
    let tq = 0, fx = 0, fy = 0, mz = 0, ma = 0, al = 0, fl = 0, gi = 0, gu = 0;
    for (let i = 0; i < 4; i++) {
      const s = P.main[i], g = Math.pow(s.z / 3, .11), ang = this.boom + bs * (twV * s.f + apre * s.f * s.f);
      const cp0 = .40 - .035 * cu + .13 * this.tt.main[i].st, cx = P.alb(s.z) - cp0 * s.c * Math.cos(ang), cy = cp0 * s.c * Math.sin(ang); // centro di spinta al 40% della corda, che scivola indietro quando la vela stalla: troppo cazzata = piu' orziera
      // vento della striscia: quello della sua quota, piu' l'aria che fiocco e gennaker le mandano. L'angolo si decide a tre quarti di corda, la spinta nasce a un quarto
      const lx = wx * g + gx * (s.z - 3) - this.u + this.pitchV * s.z, ly = (wy * g + gy * (s.z - 3) - this.v - this.r * cx) * cph - this.p * s.z, ax = lx + IM[i * 4 + 2], ay = ly + IM[i * 4 + 3], qui = Math.atan2(ly + IM[i * 4 + 1], -(lx + IM[i * 4]));
      const V2 = ax * ax + ay * ay, V = Math.sqrt(V2) + 1e-6; gi += wrap(Math.atan2(ly, -lx) - qui) * bs / D * s.a / 8.9; gu += (giro(qui * bs) - bs * (ang - this.boom)) / D * s.a / 8.9;
      let a = wrap(qui - ang) / D; let sg = Math.sign(a) || 1; a = Math.abs(a);
      const cam = grasso(i, this.out, this.vang, cu, qA);
      if (a > 140) { sg = -sg; a = Math.min(60, (a - 140) * 1.8); } // preso dalla balumina: la vela spinge verso l'altro lato
      sail(a, cam, 6.0, 1 + 9 * (twT * .5) ** 2 * 2, false);
      const T = this.tt.main[i], kt = Math.min(1, dt * 6); T.lu += ((sg !== bs ? 1 : 1 - S.fill) - T.lu) * kt; T.st += ((sg !== bs ? 0 : S.st) - T.st) * kt; T.V = V;
      const back = sg !== bs && !(this.boomV * bs < -1) && Math.abs(this.boom) > .06 ? .2 : 1;  // striscia presa di rovescio: sbatte, non spinge
      const ef = EF.main[i], q = .5 * RA * V * s.a * up * pmp, L = Math.abs(S.cl) * q * sg * back * ef * cade, Dg = q * (S.cd * ef + .20 * (1 - ef)); T.ang = ang; T.vento = qui; T.G = L * s.c / (RA * s.a); CA.main[i] = V2 * Math.hypot(S.cl * back, S.cd) * (.35 + .65 * ef) * up; // brandelli che sventolano: solo resistenza
      const Fx = L * ay + Dg * ax, Fy = -L * ax + Dg * ay;
      tq += (Fx * Math.sin(ang) + Fy * Math.cos(ang)) * cp0 * s.c;
      fx += Fx; fy += Fy; if (Fy * bs > 0) { mz += Fy * s.z; ma += Fy; } Kheel += Fy * s.z; Mb += Fx * s.z; al += a * s.a / 8.9; fl += S.fill * s.a / 8.9;
      N += cx * Fy * cph - (cy * cph + s.z * sph) * Fx; Ns -= s.z * sph * Fx;
    }
    const nRanda = N - Ns; this.gir += (gi - this.gir) * Math.min(1, dt * 6); this.giusto.main += (gu - this.giusto.main) * Math.min(1, dt * 5); // giusto: da dove arriva il vento alla vela, in media su tutte le altezze e tolto lo svergolamento. Tolto l'angolo d'attacco che si vuole, e' l'angolo da dare al boma
    X += fx; Yh += fy * cph; f.main[0] = fx; f.main[1] = fy; f.mainZ = Math.abs(ma) > 5 ? clamp(mz / ma, 1, 5.2) : 2.7;
    this.al.main = al; this.fill.main += (fl - this.fill.main) * Math.min(1, dt * 10); if (this.mode === 'sail') dn.vela(dt, 'main', CA.main, this.AWS, smooth(.45, .95, this.sMain), this.fill.main, this.ev);
    // boma: gira libero finche' la scotta non lo ferma
    // in strambata chi tiene la randa afferra il boma e lo porta di la': forza di una persona, solo se sta al centro
    const who = this.holder === 'helm' ? this.helmY : this.crewPos; this.pulling = this.mode === 'sail' && c.boomPull && Math.abs(who) < .75 && Math.abs(this.boom) < 1.35;
    if (this.pulling) tq += Math.sign(c.boomPull) * 260;
    // boma, vela e aria hanno un peso: a barca sbandata cadono dalla parte bassa, mentre girano spingono lo scafo dall'altra parte, e quando la scotta li ferma lo scafo si prende il colpo
    const cb = Math.cos(this.boom), sb = Math.sin(this.boom), ve = (EF.main[0] + EF.main[1] + EF.main[2] + EF.main[3]) / 4, IB = GIRA.I + GIRA.aI * ve, b0 = this.boomV, Gg = GIRA.g + GIRA.ag * ve, Gz = GIRA.z + GIRA.az * ve; tq += GIRA.g * G * sph * cb * (1 - .85 * this.bagn);
    // a barca molto sbandata col boma fuori la varea tocca l'acqua: frena, tira la prua sottovento e spinge il boma verso il centro. La vela non si lasca piu'
    this.varea = 0; if (this.mode === 'sail' && this.boom * fi > 0) { const h = (BOMA.z + BOMA.L * Math.sin(this.alzo)) * cph, y = Math.abs(sb * sph) + 1e-6, giu = clamp(BOMA.L - h / y, 0, 1.2); if (giu > 0) { const F = .5 * RW * 1.1 * BOMA.d * giu * this.u * Math.abs(this.u), r = BOMA.L - giu / 2; this.varea = giu; X -= F; N += r * sb * cph * F; tq -= F * r * sb; } }
    this.boomV += (tq - GIRO.d * this.boomV * Math.abs(this.boomV) - 4 * this.boomV) / IB * dt; this.load.main = 0; { const a = (this.boomV - b0) / dt, Fy = -(Gg * a * cb - GIRA.g * b0 * b0 * sb); Yh += Fy; X -= Gg * a * sb + GIRA.g * b0 * b0 * cb; K -= Gz * a * cb - GIRA.z * b0 * b0 * sb; N += IB * a + .25 * Fy; K += GIRA.g * G * sb * cph * (1 - this.bagn); }
    if (this.mode === 'sail') this.bagn = 0; else this.frenaAcqua(dt, IB);
    this.boom += this.boomV * dt;
    if (Math.abs(this.boom) > lim) {
      const s = Math.sign(this.boom); this.boom = s * lim; this.load.main = Math.abs(tq) / 1.1;
      if (this.boomV * s > 0) {
        const w = this.boomV, q = this.botta; if (Math.abs(w) > 1.6) this.ev.push(['boom', Math.abs(w)]);
        q.k += Gz * cb * w; q.y += Gg * cb * w; q.x += Gg * sb * w; q.n -= IB * w; this.boomV = 0;
      }
    }
    { const q = this.botta, e = Math.min(1, dt / .07) / dt; if (q.k || q.n) { K += q.k * e; Yh += q.y * e; X += q.x * e; N += (q.n + .25 * q.y) * e; const m = 1 - e * dt; q.k *= m; q.y *= m; q.x *= m; q.n *= m; } } // la scotta cede un poco: il colpo dura un decimo di secondo
    // === FIOCCO (autovirante) ===
    // Fermi con la prua al vento il fiocco si tiene a collo a mano, dalla parte opposta a dove si vuole girare: il vento ci spinge contro e la prua cade. Vuole girare chi tiene il timone di lato; andando indietro il timone lavora al contrario
    { const f = this.mode === 'sail' && this.hoist < .02 && !dn.albero && this.u < 1.1 && Math.abs(this.TWA) < 42 * D && Math.abs(this.r) < (this.collo ? 1.2 : .35), v = f && Math.abs(this.rud) > .10 ? Math.sign(this.rud) * (this.u < -.1 ? -1 : 1) : 0; if (!f) this.fermoT = this.colV = 0; else if (v && v !== this.colV) { this.fermoT -= dt * (this.colV ? 1 : 0); if (!this.colV || this.fermoT <= 0) { this.colV = v; this.fermoT = 0; } } else if (v) this.fermoT = Math.min(1.2, this.fermoT + dt); const w = f && this.fermoT > .4 ? this.colV : 0; this.collo += clamp(w - this.collo, -2.5 * dt, 2.5 * dt); if (!w && Math.abs(this.collo) < .02) this.collo = 0; }
    const jl = (FIOCCO + 28 * (1 - this.sJib)) * D, free = Math.atan2(this.aw.y, -this.aw.x);
    // a barca coricata il fiocco cade dalla parte bassa e resta li', appoggiato all'acqua: il vento che passa sopra lo scafo non lo alza piu'
    // In poppa la randa gli toglie l'aria: il fiocco pende, sbatte piano e ogni tanto passa dall'altra parte; col vento dal lato del boma ci va da solo e si gonfia. In farfalla lo tiene fuori il prodiere col braccio
    const far = this.farf, lato = Math.sign(this.boom) || 1, beta = (180 - Math.abs(free) / D) * (free * lato > 0 ? 1 : -1), cop = this.copJ = smooth(-13, 3, beta) * smooth(42, 15, beta) * smooth(.35, .9, Math.abs(this.boom)) * (1 - smooth(.3, .9, this.hoist)) * (1 - far), aF = -lato * clamp(24 + (beta > 0 ? beta : 0) * .9, 34, 47) * D * smooth(0, 1, far);
    { const giu = smooth(48, 74, Math.abs(fi) / D), t = this.t, pende = lato * jl * (.40 + .32 * Math.sin(.93 * t + 1.3) + .20 * Math.sin(2.3 * t) - .5 * smooth(9, -3, beta)); let q = lerp(clamp(free, -jl, jl), pende, smooth(.45, .95, cop)); if (far > 0) q = lerp(q, aF, smooth(0, .5, far)); if (this.collo) q = lerp(q, -this.collo * 40 * D, Math.abs(this.collo)); this.jibA += (lerp(q, Math.sign(fi) * jl, giu) - this.jibA) * Math.min(1, dt * lerp(lerp(7, 2.2, cop), 3, giu)); }
    fx = fy = al = fl = 0; let jc = 0, nFi = 0, nGe = 0, gj = 0; const js = Math.sign(free) || 1; const jShade = 1 - lerp(.92 * cop, .08 + .80 * smooth(125, 160, Math.abs(this.AWA) / D), smooth(.7, 1, this.hoist));
    for (let i = 0; i < 2; i++) {
      const s = P.jib[i], g = Math.pow(s.z / 3, .11), ang = this.jibA + Math.sign(this.jibA) * (3 + 8 * (1 - this.sJib)) * D * s.f;
      const cp0 = .38 + .12 * this.tt.jib[i].st, cx = P.str(s.z) - cp0 * s.c * Math.cos(ang), lx = wx * g + gx * (s.z - 3) - this.u + this.pitchV * s.z, ly = (wy * g + gy * (s.z - 3) - this.v - this.r * cx) * cph - this.p * s.z, ax = lx + IJ[i * 4 + 2], ay = ly + IJ[i * 4 + 3], qui = Math.atan2(ly + IJ[i * 4 + 1], -(lx + IJ[i * 4]));
      const V = Math.hypot(ax, ay) + 1e-6; let a = wrap(qui - ang) / D; const sg = Math.sign(a) || 1; a = Math.abs(a);
      sail(a, .5, 7.6, 1, false);
      const ef = EF.jib[i], q = .5 * RA * V * s.a * up * jShade, L = Math.abs(S.cl) * q * sg * ef * cade, Dg = q * (S.cd * ef + .20 * (1 - ef)); this.tt.jib[i].ang = ang; this.tt.jib[i].vento = qui; gj += (giro(qui * js) - (3 + 8 * (1 - this.sJib)) * D * s.f) / D * s.a / 3.6; this.tt.jib[i].G = L * s.c / (RA * s.a); let Fx = L * ay + Dg * ax, Fy = -L * ax + Dg * ay;
      if (far > .02) { const n = (ax * Math.sin(ang) + ay * Math.cos(ang)) * Math.sign(ang), k = q * V * clamp(2.1 * n / V, 0, 1.2) * ef * far * Math.sign(ang); Fx = Fx * (1 - far) + k * Math.sin(ang); Fy = Fy * (1 - far) + k * Math.cos(ang); this.piena = clamp((n / V - .10) / .2, 0, 1); } // farfalla: il vento arriva da dietro e lo riempie come un sacco, spinge perpendicolare alla tela
      { const T = this.tt.jib[i], kt = Math.min(1, dt * 6), lf = sg !== (Math.sign(this.jibA) || 1); const a0 = a + 1.8 * s.f; T.lu += ((lf ? 1 : 1 - smooth(10.2, 14, a0)) - T.lu) * kt; T.st += ((lf ? 0 : smooth(17.4, 20.6, a0)) - T.st) * kt; T.V = V; T.a = lf ? -a : a; if (cop > .4) T.lu = Math.max(T.lu, cop); if (far > .5) { T.lu = 1 - this.piena; T.st = 0; } } // filetti: la finestra buona e' stretta, serve a cercare la bolina
      fx += Fx; fy += Fy; Kheel += Fy * s.z; { const z = GAL.sf * Math.max(0, Fx); Mb += Fx * s.z - z * cx; Zb += z; } jc += S.cl * .5 * S.fill * ef; al += a / 2; CA.jib[i] = V * V * Math.hypot(S.cl, S.cd) * (.35 + .65 * ef) * up; fl += S.fill / 2;
      N += cx * Fy * cph - (cp0 * s.c * Math.sin(ang) * cph + s.z * sph) * Fx; Ns -= s.z * sph * Fx; nFi += cx * Fy * cph - cp0 * s.c * Math.sin(ang) * cph * Fx;
    }
    this.giusto.jib += (gj - this.giusto.jib) * Math.min(1, dt * 5); X += fx; Yh += fy * cph; f.jib[0] = fx; f.jib[1] = fy; this._jcl = jc; this.al.jib = al; this.fill.jib += (fl - this.fill.jib) * Math.min(1, dt * 10); if (this.mode === 'sail') dn.vela(dt, 'jib', CA.jib, this.AWS, smooth(.4, .9, this.sJib), this.fill.jib, this.ev);
    // === GENNAKER ===
    f.gen[0] = f.gen[1] = 0; this.load.gen = 0;
    if (this.hoist > .01) this.gennaker(dt, wx, wy, cph, sph, up, free, (Fx, Fy, z, cx, cy) => {
      X += Fx; Yh += Fy * cph; Kheel += Fy * z; { const q = GAL.sg * Math.max(0, Fx); Mb += Fx * z - q * cx; Zb += q; } N += cx * Fy * cph - (cy * cph + z * sph) * Fx; Ns -= z * sph * Fx; nGe += cx * Fy * cph - cy * cph * Fx; f.gen[0] += Fx; f.gen[1] += Fy;
    }); else { this.fill.gen = this._gcl = 0; this.curl.fill(1); }
    // l'albero regge tutto: vele, boma che si ferma di colpo in strambata, e quando la prua si pianta anche il peso dell'attrezzatura e di chi e' appeso al trapezio, che vogliono andare avanti
    if (this.mode === 'sail') { if (!dn.albero) dn.latoV = -this.windSide; dn.regge(dt, Math.hypot(f.main[0] + f.jib[0] + f.gen[0], f.main[1] + f.jib[1] + f.gen[1]) + Math.abs(this.botta.y) / .07 + (45 + 70 * this.trap) * Math.max(0, -this.acc), this.piega, this.ev); }
    // === aria su scafo, albero ed equipaggio ===
    { const ax = this.aw.x, ay = this.aw.y / Math.max(.2, cph), V = this.AWS, k = .5 * RA * V, Ax = .62 + .22 * this.trap, Ay = 1.5;
      X += k * Ax * ax; Yh += k * Ay * ay; K += k * Ay * ay * .5 * cph; N += k * Ay * ay * .05; }

    // === PINNE ===
    const deg = Math.abs(fi) / D, V0 = Math.abs(this.u - wl * E[2]);
    const im = 1 - .9 * smooth(42, 78, deg), ir = (1 - .92 * smooth(30, 58, deg)) * (1 - .30 * smooth(17, 30, deg) * smooth(4.5, 7, V0)); // veloce e sbandata: la pala del timone ventila
    // nell'onda l'acqua si muove: avanti in cresta, indietro nel cavo. A mezzo metro di profondita' ne resta il 70%. E quando la barca salta le pale escono e non tengono piu'
    const st = Math.sin(this.pitch), fb = clamp((A[24] - this.heave + 1.10) / 1.0, 0, 1), fr = clamp((A[0] - A[1] * .59 - this.heave + 2.42 * st + .92) / .88, 0, 1), g7 = lerp(.7, 1, wl), ub = this.u - E[14] * g7, vb = this.v - E[15] * g7, us = this.u - E[2] * g7, vs = this.v * .8 - E[3] * g7; this.fuori = 1 - fr; // E: velocita' dell'acqua a mezzo metro sotto, dove lavorano le pale
    // deriva: alzandola restano meno superficie e meno lunghezza in acqua. Meno attrito, molto piu' scarroccio, barca che rolla di piu' e un po' meno sbandata
    { const df = .13 + .87 * this.der, B0 = P.board, b = this.bd || (this.bd = { x: B0.x, d: B0.d }); b.d = .12 + (B0.d - .12) * df; const AR = 5.2 * df, vy = (vb + this.r * b.x) * cph - this.p * b.d, q = .5 * RW * (ub * ub + vy * vy) * B0.A * df * im * fb;
      const a = Math.atan2(vy, Math.abs(ub) + .02); foil(a, 2 * Math.PI / (1 + 2.06 / AR), AR, .12 * (1 - df));
      const ca = Math.cos(a), sa = Math.sin(a), Y = -q * (F.cl * ca + F.cd * sa), Xf = q * (F.cl * sa - F.cd * ca) * Math.sign((wl > 0 ? ub : this.u) || 1);
      X += Xf; Yh += Y * cph; K -= Y * b.d; N += b.x * Y * cph; f.board = Y; this.lee = a; }
    { const b = P.rud, vy = (vs + this.r * b.x) * cph - this.p * b.d, ur = us * (.95 + .06 * this.plane), q = this.noRud ? 0 : .5 * RW * (ur * ur + vy * vy) * b.A * ir * fr * smooth(.10, .75, fr); // noRud: senza timone
      const inflow = Math.atan2(vy, Math.abs(ur) + .02); if (this.abH < .3 && this.mode === 'sail' && this.timona !== 'crew') this.rud += (clamp(-inflow, -.6, .6) - this.rud) * Math.min(1, dt * 6); // barra lasciata: la pala si mette nel filo dell'acqua e non tiene piu' la poppa, la barca va all'orza
      const a = inflow + this.rud * ((wl > 0 ? us : this.u) < -.1 ? -1 : 1); foil(a, 4.1, 4.4); // se l'onda va piu' forte della barca l'acqua passa sul timone da dietro: lavora al contrario
      const ca = Math.cos(inflow), sa = Math.sin(inflow), Y = -q * (F.cl * ca + F.cd * sa), Xf = q * (F.cl * sa - F.cd * ca) * Math.sign((wl > 0 ? us : this.u) || 1);
      X += Xf; Yh += Y * cph; K -= Y * b.d; N += b.x * Y * cph; f.rud = Y; this.rudStall = Math.abs(a) > .33; }

    // albero e vele in acqua, attaccati alle sartie: tengono la barca come un'ancora galleggiante, dalla parte dove sono caduti
    if (this.giuA > 0) { const L = dn.latoA, uu = this.u - wl * E[14], vv = this.v - wl * E[15], V = Math.hypot(uu, vv), k = .5 * RW * .18 * this.giuA * V, Fx = -k * uu, Fy = -k * 1.4 * vv; X += Fx; Yh += Fy; N -= L * 1.1 * Fx + .3 * Fy; K += L * 170 * this.giuA; }

    // === SCAFO ===
    dn.allaga(dt, fi, this.u, this.ev); const mt = P.mBoat + P.mMan * (this.abH + this.abC) + dn.acqua, Dg = mt * G, u = this.u, au = Math.abs(u);
    const BA = corpi(this, dt, waves), O = this.galleggia(dt, mt, Mb, Zb, BA), ss = O.ss, ua = u - O.uo, va = this.v - O.vo, av = wl > 0 ? lerp(au, Math.abs(ua), wl) : au, pl = this.planing(dt, deg, av, X + O.X, Dg), ph = deg / 20, aft = clamp(this.aft, -1.8, 1), cr = lerp(crDisl(av, aft), crPlan(av, aft), pl); // av: velocita' sull'acqua. Sulle onde grandi l'acqua stessa corre, avanti in cresta e indietro nel cavo
    const uq = wl > 0 ? lerp(u, ua, wl) : u, sinkH = this.mode === 'sail' ? 0 : .5 * RW * .35 * uq * uq * smooth(40, 85, deg); // uq: velocita' sull'acqua, col segno
    // attrito sulla parte bagnata, contro l'acqua che si muove nell'onda; resistenza d'onda in proporzione a quanto l'acqua regge. In aria nessuna delle due.
    // La resistenza dovuta all'assetto (O.D) galleggia() la ricava dalle fette; in acqua piatta era gia' dentro le curve misurate, circa 64 u2 / (u2 + 25) newton: si toglie per non contarla due volte
    const pes = wl > 0 ? lerp(this.peso, this.app, wl) : this.peso, drag = (.5 * RW * .0043 * lerp(3.7, 2.15, pl) * Math.min(1.15, this.bag / lerp(GAL.b0 - .09 * Math.max(0, aft), GAL.b1, pl)) * ua * Math.abs(ua) + (Dg * cr * pes - 64 * av * av / (av * av + 25) * (1 - .3 * Math.max(0, aft) * smooth(8, 3, av)) * Math.min(1, pes)) * Math.sign(wl > 0 ? ua : u)) * (1 + .55 * ph * ph * smooth(4, 14, deg)) + (sinkH + (this.mode === 'sail' ? 0 : 1 - this.aboard) * 90 * uq * uq) * Math.sign(uq) + O.D;
    X += O.X - drag; Yh += O.Y; N += O.N; f.drag = Math.abs(drag); f.onda = O.X;
    Yh -= (.5 * RW * (.42 + .9 * smooth(50, 85, deg)) * va * Math.abs(va) + 30 * va) * (1 - .6 * this.fr); // l'acqua bianca e' mezza aria
    N -= (P.yd0 + P.yd1 * Math.abs(this.r) + P.yd2 * av) * (1 - .34 * pl) * (this.r - O.ro);
    N -= mt * .34 * ua * va * cph * (1 - .5 * pl);                        // scafo che avanza di traverso: la prua va verso il vento (momento di Munk)
    { const q = 60 * (1 - .45 * pl) * clamp(fi, -.6, .6) * uq * Math.abs(uq); N -= q; Ns -= q; const w = this.windSide, e = Math.min(1, dt / .12); I0.randa += (nRanda * w - I0.randa) * e; I0.fiocco += (nFi * w - I0.fiocco) * e; I0.gen += (nGe * w - I0.gen) * e; I0.sband += (Ns * w - I0.sband) * e; I0.timone += (P.rud.x * f.rud * cph * w - I0.timone) * e; } // im > 0: orza            // scafo sbandato: sottovento orza, sopravvento poggia

    // === ROLLIO ===
    const rel = wrap(fi + Math.atan(ss - wl * sL) * .40), ar = Math.abs(rel) / D, s = Math.sign(rel);
    const yB = .44 * Math.tanh(ar / 15) * (1 - smooth(40, 72, ar));
    // il peso tira verso il basso vero; e quando la barca accelera di lato, perche' scivola giu' dalla faccia dell'onda, chi e' a bordo e la barca stessa restano indietro. Sommati, a barca libera, fanno un peso perpendicolare all'acqua
    const cg = Math.cos(this.phi), sg = Math.sin(this.phi), ay = wl * clamp(this.ayf, -14, 14);
    let Kh = -s * mt * G * yB * Math.min(1, this.stab / lerp(1, .96, pl)) * Math.min(1.3, this.app) + P.mBoat * G * .42 * sg; // con mezza barca fuori dall'acqua, o in bilico sulla prua, non c'e' piu' niente che la tiene dritta
    if (dn.acqua > 1) Kh += s * dn.acqua * G * .20 * Math.tanh(ar / 7); // l'acqua dentro lo scafo corre dalla parte bassa: la barca non sta piu' su da sola
    // coricata: albero e ala tengono a galla la barca finche' non si riempiono
    if (deg > 80) Kh -= Math.sign(fi) * 620 * smooth(82, 98, deg) * (1 - .97 * this.wet) * Math.sin(Math.min(Math.PI, Math.abs(fi)));
    const hy = this.helmY * this.abH, cy = this.crewPos * this.abC, m = P.mMan * G;
    let Kc = m * (hy * cg + P.zMan * sg * this.abH) + m * (cy * cg + P.zMan * sg * this.abC); if (ay) Kc -= ay * (P.mMan * (P.zMan * cg * (this.abH + this.abC) - (hy + cy) * sg) + P.mBoat * .42 * cg);
    if (BA) { X += BA.X; Yh += BA.Y; N += BA.N; Kc += BA.K; } this.dip = this.bagno.crew; // un corpo che tocca l'acqua: il freno sta dalla sua parte e porta la prua da quella parte, cioe' all'orza; e l'acqua lo regge, quindi raddrizza meno
    Kc += this.mobMoment(m, deg);
    // il gennaker in acqua e' un secchio di quindici metri quadrati: alzando l'albero si alza anche l'acqua che ci sta sopra, e la barca resta coricata finche' non e' dentro
    this.zuppa = clamp(this.zuppa + (this.mode !== 'sail' && this.hoist > .02 && deg > 80 ? dt / 1.1 : -dt / 1.5), 0, 1); if (this.zuppa > 0) Kc += this.capSide * this.zuppa * Math.min(1, this.hoist * 2.5) * 150 * clamp(87 - deg, 0, 12) * smooth(48, 68, deg);
    let Kd = -(35 + 100 * this.der + 80 * this.aboard + (8 + 47 * this.der) * av) * (1 + .40 * pl) * vfi; // in planata lo scafo largo appoggia sull'acqua: piu' ferma. Gambe e busto di chi e' a bordo assorbono una parte del rollio, come fa chi scia
    if (this.mode !== 'sail') Kd -= (900 + 2300 * smooth(60, 88, deg)) * vfi;
    const I = 370 + P.mMan * (hy * hy + cy * cy) + (this.mode !== 'sail' ? 260 : 0);
    this.q.heel = (Kheel - (f.board * this.bd.d + f.rud * P.rud.d)); this.q.crew = Kc; this.q.hull = Kh;
    // valori per lo strumento: positivi = sottovento sbanda / sopravvento raddrizza
    const lee = -this.windSide; this.q.sb = this.q.heel * lee; this.q.ra = -(Kc + Kh) * lee;
    this.rm = P.mMan * G * (P.yCinghie + P.yTrap) + 350;
    K += Kheel + Kc + Kh + Kd + O.K + (this.extK || 0); // extK: solo per l'esercizio della scuffia

    // === INTEGRAZIONE === masse aggiunte: 5% avanti, ~55% di lato
    const mx = mt * 1.05, my = mt * 1.55, Iz = 300 + 20 * (hy * hy + cy * cy);
    const du = (X + my * this.v * this.r * .85) / mx, dv = (Yh - mx * this.u * this.r) / my;
    this.u += du * dt; this.v += dv * dt; this.r += N / Iz * dt; this.p += K / I * dt; this.acc = du; if (wl > 0) this.ayf += (dv + this.u * this.r - this.ayf) * Math.min(1, dt / .10);
    this.phi = wrap(this.phi + this.p * dt); this.psi = wrap(this.psi + this.r * dt * Math.max(.15, cph));
    this.x += (this.u * sp + this.v * cp * cph) * dt; this.y += (this.u * cp - this.v * sp * cph) * dt;
    this.dist += Math.abs(this.u) * dt; this.t += dt;
    if (waves) { if (Math.round(this.t * 120) % 4 === 0) this.cavalca(dt * 4, waves, sp, cp); } else this.surf = Math.max(0, this.surf - dt);
    this.capsize(dt); this.record(dt);
  }

  // Lo scafo sull'acqua, fetta per fetta. Il galleggiamento spinge perpendicolare alla superficie: e' da qui, senza trucchi, che viene la spinta giu' dalla faccia dell'onda.
  // La parte dovuta alla corsa spinge perpendicolare al fondo dello scafo, e quella toglie sempre energia
  galleggia(dt, mt, Mb, Zb = 0, BA = null) {
    const O = this.O || (this.O = { X: 0, Y: 0, N: 0, D: 0, K: 0, ss: 0, uo: 0, vo: 0, ro: 0, xg: 0 }), A = this.A, E = this.mo, wl = this.wl, u = this.u, W = mt * G, g = GAL;
    if (this.mode !== 'sail') { const k = Math.min(1, dt * 5); this.heave += (A[24] - this.heave) * k + (wl > 0 ? wl * A[29] * dt * .97 : 0); this.heaveV = wl * A[29]; this.pitch += (this.monte - this.pitch) * Math.min(1, dt * lerp(1.7, 3, wl)); this.pitchV = 0; this.app = this.peso = this.bag = this.stab = 1; this.prua = -.4; this.fuori = 0; O.X = -W * A[25] * lerp(.5, 1, wl); O.Y = -W * A[26] * lerp(.5, 1, wl); O.N = O.D = O.K = 0; O.ss = A[26]; O.uo = A[27]; O.vo = A[28]; O.ro = 0; this.surf = Math.max(0, this.surf - dt * 2); this.volo = 0; return O; }
    const st = Math.sin(this.pitch), ct = Math.cos(this.pitch), z0 = this.heave, zv = this.heaveV, tv = this.pitchV, Q = this.qb, cs = lerp(1, g.cs, smooth(2.5, 5.5, wl > 0 ? lerp(u, u - A[27], wl) : u)), xg0 = O.xg, baffo = this.baffo = g.baffo * (u - wl * A[27]) ** 2 / (2 * G) * (1 - this.plane) * clamp((this.prua + .45) / .45, 0, 1.2); let Kf = 0, Vf = 0, Fz = 0, Mt = 0, X = 0, Y = 0, N = 0, Dd = 0, a0 = 0, a1 = 0, a2 = 0, bag = 0, stab = 0, S = 0, n = 0, uo = 0, vo = 0, so = 0;
    for (let i = 0; i < NF; i++) {
      const k = i * 8, x = XF[i] * ct, d = A[k] - z0 - XF[i] * st - FETTE.k[i] * ct; if (d <= 0) { Q[i] = 0; continue; } const q = d < g.su ? d / g.su : 1, l = FETTE.l[i], ur = u - A[k + 3];
      const ar = d < .0376 ? AF[i] * d * d * 13.3 : AF[i] * (d - .0188) + (d > .1 ? BF[i] * (d - .1) * (d - .1) : 0); let B = RW * G * ar; if (i < 2) B *= 1 - (i ? .25 : .5) * smooth(2.5, 5, wl > 0 ? lerp(u, ur, wl) : u); // allo specchio di poppa l'acqua si stacca e la pressione e' quella dell'aria
      const fr = E[i * 4 + 1]; if (fr > 0) { // il frangente: un muro di acqua e aria che corre alla velocita' dell'onda. Spinge lo scafo dov'e' piu' alto dell'acqua sotto, percio' di traverso lo rovescia; e prende prima la parte che gli arriva davanti, percio' lo gira
        const vx = A[k + 3] - u, vy = A[k + 4] - this.v - (XF[i] - xg0) * this.r, V = Math.hypot(vx, vy), fx = FRA.x * fr * V * vx / NF, fy = FRA.y * fr * V * vy / NF; X += fx; Y += fy / 1.5; N += fy * (XF[i] - xg0); Kf += fy * FRA.z; Vf += fr * V / NF; B *= 1 - FRA.aria * fr; }
      const V = ur * (st + FETTE.p[i]) + A[k + 5] - zv - x * tv; let c = RW * AF[i] * q * (.5 * g.cl * FETTE.r[i] * Math.abs(ur) + g.cw + .5 * g.cd * Math.abs(V)); if (V < 0) c *= cs; let L = c * V, R = B + L; if (R < 0) { R = 0; L = -B; }
      let Xi = -B * A[k + 1]; const Di = L * (st + FETTE.p[i]); Dd += Di;
      if (i > 3) { const o = d + baffo * (i - 3) / 3 - DP[i]; if (o > 0) { const q = Math.min(o, .35), T = .5 * RW * ur * Math.abs(ur) * g.ponte * 2 * FETTE.w[i] * q; Dd += T; R -= RW * G * .5 * q * 2 * FETTE.w[i] * FETTE.d + T * .35; } } // acqua sulla coperta: pesa, frena e tiene giu' la prua
      Fz += R; Mt += R * x; X += Xi; const Yi = -R * A[k + 2]; Y += Yi; N += Yi * (x - xg0); const a = g.ca * MF[i] * q; a0 += a; a1 += a * x; a2 += a * x * x; let T = a * (ur * tv + u * A[k + 6] + A[k + 7]); if (q > Q[i]) T += g.ca * MF[i] * (q - Q[i]) / dt * V; Q[i] = q; Fz += T; Mt += T * x; // l'acqua che si muove con lo scafo: la sua accelerazione vista dalla barca, e quella nuova che ogni fetta deve mettere in moto quando rientra
      bag += l * q; stab += L3[i] * q; S += l * q * A[k + 2]; uo += l * q * A[k + 3]; vo += l * q * A[k + 4]; so += l * q * x * A[k + 4]; }
    if (bag > 0) { S /= bag; uo /= bag; vo /= bag; so /= bag; } O.ss = S; O.uo = uo; O.vo = vo; O.ro = so / 1.45; O.X = X; O.Y = Y * 1.5; O.N = N; O.D = Dd; O.K = Kf; this.frV = Vf; // di lato l'onda porta con se' anche l'acqua che si muove con lo scafo
    bag /= SL; stab /= SL3;
    const hx = xTim(this.aftH), cx = xPro(this.aftC, this.trap, this.sv), mh = P.mMan * this.abH, mc = P.mMan * this.abC, ac = this.dn.acqua, xg = O.xg = (P.mBoat * -.10 + mh * hx + mc * cx - ac * .4) / mt, L = xg * ct - g.zg * st;
    this.bag = bag; this.stab = stab; this.peso += ((Fz > 0 ? Fz : 0) / W - this.peso) * Math.min(1, dt * 40); // peso: la spinta di tutta l'acqua che lo scafo sposta quando ricade su un'onda corta, in volte il peso della barca. Frena
    Fz += Zb - W; Mt += -W * L - Mb + mt * this.acc * g.zg; if (BA) { Fz += BA.Z; Mt += BA.M; } const m1 = mt * L + a1, m0 = mt + a0, m2 = g.I + mh * (hx * hx + .6) + mc * (cx * cx + .6) - 130 + a2, de = m0 * m2 - m1 * m1;
    // app: quanta parte del peso regge l'acqua. L'acqua che si muove con lo scafo pesa molto piu' della barca e la porta su e giu' con se': quello che conta e' di quanto accelera la barca. In cresta si e' piu' leggeri, nel cavo piu' pesanti, in aria non regge niente
    const az = (m2 * Fz - m1 * Mt) / de, ap = (m0 * Mt - m1 * Fz) / de; this.app += (Math.max(0, 1 + (az + L * ap) / G - Zb / W) - this.app) * Math.min(1, dt * 40);
    this.heaveV += az * dt; this.pitchV += ap * dt; this.heave += this.heaveV * dt; this.pitch += this.pitchV * dt;
    this.prua = A[48] + A[49] * .2 - this.heave - 2.18 * st - .43 * ct + baffo; this.volo += (smooth(.55, .08, bag) - this.volo) * Math.min(1, dt * 14);
    // salto: tutto lo scafo fuori. Si racconta quando ricade: quanto e' durato e a che velocita' ha toccato
    if (bag < .10) { this.aria += dt; this.vCad = Math.max(this.vCad, A[29] - this.heaveV); } else if (this.aria > 0 && bag > .2) { if (this.aria > .07) { this.ev.push(['salto', this.aria]); this.ev.push(['atterra', this.vCad]); } this.aria = this.vCad = 0; }
    // prua sotto: l'acqua passa sulla coperta
    this.ingT += dt; if (this.prua > .05 && u > 1.5) { this.sottoT += dt; if (this.sottoT > .15 && this.ingT > 5) this.ev.push(['ingavonata']); if (this.sottoT > .15) this.ingT = 0; } else this.sottoT = Math.max(0, this.sottoT - dt * 2);
    return O;
  }
  // Quanto si sta cavalcando un'onda, da 0 a 1: si e' sulla sua faccia davanti, l'onda e' abbastanza ripida e la barca le va dietro alla stessa velocita'
  cavalca(dt, waves, sp, cp) {
    const o = waves.lunga(this.x, this.y, this.t, this.w0), vx = this.u * sp + this.v * cp, vy = this.u * cp - this.v * sp, uw = vx * waves.dx + vy * waves.dy, q = o.fase; this.rel = uw / waves.c0 - 1; // velocita' della barca rispetto all'onda: 0 uguale, sopra zero la supera
    const su = this.mode === 'sail' ? smooth(-.5, .2, q) * smooth(3.05, 2.4, q) * smooth(.022, .055, o.alta * waves.k0) * smooth(.44, .20, Math.abs(this.rel)) : 0; this.surf += (su - this.surf) * Math.min(1, dt / (su > this.surf ? .45 : .6));
    if (!this.suOnda && this.surf > .6) { this.suOnda = true; this.ev.push(['onda', 'presa']); } else if (this.suOnda && this.surf < .22) { this.suOnda = false; this.ev.push(['onda', 'persa']); }
  }

  // Planata: la prua esce, lo scafo si appoggia sulla sua onda e l'attrito crolla. Parte solo se tutto torna insieme:
  // abbastanza veloci, barca piatta, pesi indietro, vele che spingono piu' di quanto serve per restarci.
  planing(dt, deg, au, push, W) {
    const on = this.onPlane, c = this.pl; if (this.mode !== 'sail') { this.plane = Math.max(0, this.plane - dt * 2); this.onPlane = false; this.planeT = 0; this.res = 0; return this.plane; }
    { const v = 1.67 * dt, q = this.cmd; this.aftH += clamp(clamp(q.aftH, LUNGO.H[0], LUNGO.H[1]) - this.aftH, -v, v); const pr = q.aftC < -1 || this.aftC < -1, fermo = this.aftC <= -1 && this.trap < .05 && Math.abs(this.crewY) > .64, giu = fermo || (q.trap && this.trapPhase === 'in') || (!q.trap && this.trap > 0) || this.genBusy || this.passT > 0 || this.gat ? -1 : LUNGO.C[0], vC = pr ? v * .42 : v; this.aftC += clamp(clamp(q.aftC, giu, LUNGO.C[1]) - this.aftC, -vC, vC);
      if (this.trap < .3 && this.helmY * this.crewY > 0 && this.aftH < LUNGO.H[1] && xPro(this.aftC, this.trap, this.sv) - xTim(this.aftH) < .42) this.aftH = Math.min(LUNGO.H[1], this.aftH + v * 1.2); } this.push += (push - this.push) * Math.min(1, dt / .9); // per andare a prua bisogna stare dentro la sartia, a mani libere // seduti dalla stessa parte non si sta uno sopra l'altro: chi e' dietro si fa piu' in la'
    const v = Math.max(au, 3.6), need = .5 * RW * .0043 * 2.15 * v * v + W * crPlan(v, clamp(this.aft, .6, 1)); c.need = need;
    c.vel = au > (on ? P.planeOff : P.planeOn) * (1 + this.dn.acqua / 220); c.piatta = deg < (on ? P.planeHeel + 8 : P.planeHeel); c.pesi = this.aft > (on ? .42 : .55); c.vele = this.push > (on ? need * .55 : Math.max(need, lerp(214, RES.on, smooth(.5, 1, this.hoist))) * lerp(1.11, 1.02, this.hoist)); // N; col gennaker, alto e avanti, per alzare la prua ci vuole piu' spinta: si parte orzando o in raffica
    if (!on) { if (c.vel && c.piatta && c.pesi && c.vele) { this.planeT += dt; if (this.planeT > .25) { this.onPlane = true; this.planeT = 0; this.res = .55; this.ev.push(['plane']); } } else this.planeT = 0; }
    else { // senza spinta la barca plana ancora qualche secondo sull'abbrivio, poi la prua ricade: e' il tempo che si ha per poggiare prima di dover orzare
      const ra = clamp(this.push / Math.max(need, lerp(RES.p0, RES.p1, this.hoist)), 0, 1.7); this.res = clamp(this.res + (ra < .93 ? -Math.min(RES.mg, (.93 - ra) * RES.giu) : Math.min(RES.ms, (ra - .93) * RES.su)) * dt, 0, 1);
      const bad = !c.vel ? 'vel' : !c.piatta ? 'piatta' : !c.pesi ? 'pesi' : this.res <= 0 ? 'vele' : null; if (bad) { this.planeT += dt; if (this.planeT > (bad === 'pesi' || bad === 'vel' ? 1.1 : .55)) { this.onPlane = false; this.planeT = 0; this.ev.push(['planeoff', bad]); } } else this.planeT = 0; }
    return this.plane += clamp((this.onPlane ? 1 : 0) - this.plane, -dt / 1.1, dt / .9);
  }
  gennaker(dt, wx, wy, cph, sph, up, free, add) {
    const h = this.hoist, open = smooth(.70, 1, h) * (this.mode === 'sail' ? 1 : smooth(88, 62, Math.abs(this.sb) / D)), awa = -free; // awa>0 vento da dritta. Sdraiata sull'acqua la vela non prende piu' vento
    // cambio di mura del gennaker: la bugna gira davanti allo strallo quando il vento passa dall'altra parte
    const cor = Math.abs(this.sb) > 1, want = cor ? Math.sign(this.sb) : free >= 0 ? 1 : -1; // coricata: cade dalla parte bassa anche lui
    if (want !== this.genSide && (cor || Math.abs(free) > 20 * D)) { this.genSide = want; this.genSwap = 0; this.ev.push(['genswap']); }
    if (this.genSwap < 1) this.genSwap = Math.min(1, this.genSwap + dt / 1.35 * (this.handsFree ? 1 : .4));
    const lim = (14 + 66 * (1 - this.sGen)) * D; this.genLim = lim;
    const tgt = clamp(Math.abs(free) - 2 * D, 5 * D, lim);
    this.genA += (tgt - this.genA) * Math.min(1, dt * 5);
    // aria sporca: la balumina del gennaker finisce nella scia della randa
    const lx = P.poleX - 3.7 * Math.cos(this.genA), ly = 3.7 * Math.sin(this.genA), V0 = Math.max(.5, this.AWS);
    const fxu = this.aw.x / V0, fyu = Math.max(.12, Math.abs(this.aw.y) / V0), x0 = lx - fxu * ly / fyu;
    const bx = P.mastX - 2.2 * Math.cos(this.boom), by = 2.2 * Math.sin(Math.abs(this.boom)); // balumina della randa
    const k0 = clamp(((lx - P.mastX) * (bx - P.mastX) + ly * by) / 4.84, 0, 1), gap = Math.hypot(lx - P.mastX - k0 * (bx - P.mastX), ly - k0 * by);
    const sh = Math.max(.30 * (1 - smooth(-2.8, .6, x0 - P.mastX)), .34 * (1 - smooth(.8, 2.1, gap))) * (.4 + .6 * this.fill.main);
    // randa tutta lasca: la vela sventola o sta di traverso davanti al vento, non accelera piu' l'aria sulla balumina del gennaker e lo copre
    const copre = .20 * Math.max(smooth(57, 76, Math.abs(this.boom) / D), .8 * (1 - this.fill.main)); this.copre = copre;
    this.shade += (Math.max(sh, copre) - this.shade) * Math.min(1, dt * 3);
    const dir = this.genSide; let fl = 0, qtot = 0, top = 0, avg = 0, gcl = 0;
    const tw = (TG.a + TG.b * (1 - this.sGen)) * D, gv = this.giusto.gen;
    for (let i = 0; i < 3; i++) {
      const s = P.gen[i], g = Math.pow(s.z / 3, .11), ang = dir * (this.genA + tw * s.f);
      const cx = P.gx(s.z) - .40 * s.c * Math.cos(ang), cy = .40 * s.c * Math.sin(ang);
      const IG = this.inf.o.gen, lx = wx * g + this.gx * (s.z - 3) - this.u + this.pitchV * s.z, ly = (wy * g + this.gy * (s.z - 3) - this.v - this.r * cx) * cph - this.p * s.z, ax = lx + IG[i * 4 + 2], ay = ly + IG[i * 4 + 3], qui = Math.atan2(ly + (IG[i * 4 + 1] + IG[i * 4 + 3]) / 2, -(lx + (IG[i * 4] + IG[i * 4 + 2]) / 2));
      const k = 1 - this.shade, V = Math.hypot(ax, ay) * k + 1e-6;
      let a = wrap(qui - ang) / D * dir; const neg = a < 0; a = Math.max(0, a); gv[i] += (qui * dir / D - gv[i]) * Math.min(1, dt * 5);
      // orecchia: l'inferitura si piega quando l'angolo cala, e si riapre solo con un po' di margine
      const crit = 10.5 + (this.curl[i] > .5 ? 3.5 : 0);
      let c = 1 - smooth(crit - 5, crit, a); if (this.genSwap < 1 || open < .5) c = 1;
      if (i < 2) c = Math.max(c, smooth(.72, 1, this.curl[i + 1]) * smooth(24, 14, a)); // si propaga verso il basso
      this.curl[i] += (c - this.curl[i]) * Math.min(1, dt * (c > this.curl[i] ? 5 : 2.2));
      { const M = this.gmem; M[i] += (a - M[i]) * Math.min(1, dt / (a > M[i] ? DIN.giu : DIN.su)); }
      const cu = this.curl[i]; sail(neg ? 0 : a, .9, 5.2, 1, true, neg ? 0 : this.gmem[i]);
      const eff = (1 - .92 * cu), q = .5 * RA * V * k * s.a * open * up * (1 + .22 * Math.sin(Math.PI * clamp(this.pumpT / .75, 0, 1)));
      const flog = smooth(62, 38, Math.abs(free) / D) * cu, jerk = 1 + .8 * flog * Math.sin(this.t * 11 + i * 1.3);
      const L = S.cl * eff * q * dir, Dg = (S.cd * (.35 + .65 * eff) + (.10 + .42 * flog) * jerk * cu) * q;
      const ef = this.dn.eff.gen[i], Dr = Dg * ef + .10 * q * (1 - ef); { const T = this.tt.gen[i], kt = .06; T.ang = ang; T.vento = qui; T.G = L * ef * s.c / (RA * s.a); T.V = V; T.st += ((neg ? 0 : S.st) * open - T.st) * kt; T.lu += (cu - T.lu) * kt; } add(L * ef * ay + Dr * ax, -L * ef * ax + Dr * ay, s.z, cx, cy); this._C.gen[i] = V * V * (Math.hypot(S.cl * eff, S.cd) + .5 * flog * jerk) * open * up * (.35 + .65 * ef);
      gcl += S.cl * eff * ef * k * s.a / 16.8; fl += (1 - cu) * s.a / 16.8; avg += a * s.a / 16.8; if (i === 2) { top = a; const e = open < 1 || this.genSwap < 1 ? 1 : 1 - smooth(crit - 4, crit + 4.5, a); this.ear += (e - this.ear) * Math.min(1, dt * 7); } qtot += Math.abs(L) * V;
    }
    if (open < 1) add(.5 * RA * this.AWS * this.aw.x * 1.2 * h * (1 - open), .5 * RA * this.AWS * this.aw.y * 1.2 * h * (1 - open), 2, 2.4, 0); // sventola mentre sale
    this._gcl = gcl * open * up; this.fill.gen += (fl * open - this.fill.gen) * Math.min(1, dt * 8); this.al.gen = avg; this.al.genTop = top; this.load.gen = qtot * .55 * this.dn.intera('gen'); if (open > .5 && this.mode === 'sail') this.dn.vela(dt, 'gen', this._C.gen, this.AWS, smooth(.2, .6, this.sGen), this.fill.gen, this.ev);
  }

  get handsFree() { return this.holder === 'helm' && this.passT <= 0 && this.abC > .5; } // mani del prodiere libere per il gennaker
  get crewPos() { if (this.trap <= 0) return this.crewY; const y = Math.abs(this.crewY), t = P.yTrap - (this.aftC < -1 ? Math.max(0, .84 - bordoY(xPro(this.aftC, this.trap))) : 0); return (Math.sign(this.crewY) || 1) * (y + this.trap * (t - y)); } // a prua il bordo e' piu' vicino al centro: stesso filo, meno leva

  hands(dt, c) {
    if (this.dn.palo && c.gen_up) c.gen_up = false; if (this.dn.timone) this.noRud = true;
    const H = this.abH > .5, C = this.abC > .5, tm = this.mode !== 'sail' && this.mob ? this.mob.helm : null, orza = tm && (tm.st === 'posto' ? smooth(.4, 1.3, tm.t) : tm.st === 'bordo' ? 1 : 0); // chi si fa raccogliere tiene la barra all'orza finche' la barca non e' dritta: la prua va al vento e non riparte da sola
    if (this.abH >= .3 || this.mode !== 'sail' || this.timona === 'crew') this.rud += clamp((orza ? .55 * orza * clamp(this.TWA / .35, -1, 1) : clamp(c.rud, -.72, .72)) - this.rud, -2.6 * dt, 2.6 * dt);
    const mv = (a, b, haul, ease) => a + clamp(b - a, -ease * dt, haul * dt);
    if (this.mode !== 'sail') { this.sMain = mv(this.sMain, .15, .5, 1.5); this.sJib = mv(this.sJib, .2, .5, 1.5); this.sGen = mv(this.sGen, 0, .5, 1.5); }
    else {
      if (this.passT > 0) { this.passT -= dt; if (this.passT <= 0) { this.holder = this.passTo; this.passTo = null; this.passT = 0; this.ev.push(['passed', this.holder]); } }
      else if (this.holder === 'helm' ? H : C) this.sMain = mv(this.sMain, clamp(c.main, 0, 1), .62 / (1 + this.load.main / 520), 1.9);
      this.sJib = mv(this.sJib, clamp(c.jib, 0, 1), .8, 1.6);
      if (this.handsFree) this.sGen = mv(this.sGen, clamp(c.gen, 0, 1), .62 / (1 + this.load.gen / 900), 1.6); else if (!C) this.sGen = Math.max(0, this.sGen - 1.2 * dt); // la teneva lui
    }
    this.out = mv(this.out, clamp(c.out, 0, 1), .4, .4); this.vang = mv(this.vang, clamp(c.vang, 0, 1), .45, .9); this.cun = mv(this.cun, clamp(c.cun, 0, 1), .45, .9);
    // la deriva la muove a mano il prodiere: dal trapezio non ci arriva, e ci vuole piu' tempo
    if (this.mode === 'sail' && c.aftC < -1.05 && this.holder === 'crew' && this.passT <= 0 && this.trap < .05) this.passMain();
    if (this.mode === 'sail') { const v = this.trap > .3 || this.passT > 0 || this.genBusy ? .35 : .9; this.der = mv(this.der, clamp(c.der, 0, 1), v, v); }
    // drizza: servono le mani del prodiere, che non deve essere al trapezio
    const can = this.mode === 'sail' && this.handsFree && H && this.trapPhase === 'in' && Math.abs(this.crewY) < .95, solo = this.mode === 'sail' && H !== C && (H || this.timona === 'crew') ? .5 : 0; // da soli si ammaina lo stesso, con la barra fra le ginocchia: il doppio del tempo
    if (c.gen_up && this.hoist < 1) { if (can) { const o = this.hoist; this.hoist = Math.min(1, o + dt / 3.0); if (this.hoist === 1) this.ev.push(['hoisted']); } }
    else if (!c.gen_up && this.hoist > 0) { if (can || solo) { this.hoist = Math.max(0, this.hoist - dt / 3.2 * (can ? 1 : solo)); if (this.hoist === 0) this.ev.push(['dropped']); } } // a barca coricata nessuno la molla da lontano: vedi person
  }

  bodies(dt, c) {
    if (this.mode !== 'sail') { this.trap = Math.max(0, this.trap - dt * 1.5); this.trapPhase = 'in'; return; }
    const mob = this.passT > 0 ? .5 : 1, v = P.vBody * mob;
    if (this.abH > .5) this.helmY = bodyMove(this.helmY, clamp(c.helmY, -P.yCinghie, P.yCinghie), Math.min(v, c.vH || 9, Math.abs(this.helmY) > .82 && Math.abs(c.helmY) > .82 ? .9 : 9), dt);
    if (this.abC < .5) return; const side = Math.sign(this.crewY) || 1, sv = this.aftC < -1 && this.trap < .05 && (c.farf || this.crewY * this.jibA > 0) ? smooth(.08, .30, Math.abs(this.crewY)) : 0; this.sv += clamp(sv - this.sv, -1.5 * dt, 1.5 * dt); // il fiocco e' venuto dalla sua parte: si fa indietro accanto all'albero
    if (this.trapPhase === 'in') {
      const pr = clamp(-this.aftC - 1, 0, 1), l0 = lerp(.88, lerp(.40, .62, this.sv), pr), lm = pr > 0 || (c.aftC < -1 && !c.trap) ? Math.min(.6, l0) : l0; this.crewY = bodyMove(this.crewY, clamp(c.crewY, -lm, lm), pr > .05 ? .52 : v, dt); // davanti all'albero lo spazio e' poco: ci si sposta bassi, senza scatti
      if (c.trap && Math.abs(this.crewY) > .72) { this.trapPhase = 'hook'; this.trapT = .35; this.ev.push(['hook']); }
    } else if (this.trapPhase === 'hook') {
      this.trapT -= dt; if (!c.trap) this.trapPhase = 'in';
      else if (this.trapT <= 0) { this.trapPhase = 'out'; this.ev.push(['trapout']); }
    } else if (this.trapPhase === 'out') {
      const want = c.trap ? clamp(c.trapExt, .12, 1) : this.aftC < -1.04 ? Math.max(.4, Math.min(this.trap, .7)) : 0; // da prua si rientra solo dopo essere tornati indietro lungo il bordo
      this.trap += clamp(want - this.trap, -1.45 * dt, .92 * dt);
      if (!c.trap && this.trap <= .001) { this.trap = 0; this.trapPhase = 'unhook'; this.trapT = .3; }
    } else { this.trapT -= dt; if (this.trapT <= 0) { this.trapPhase = 'in'; this.ev.push(['trapin']); } }
    this.crewY = Math.abs(this.crewY) < .001 && this.trap > 0 ? side * .8 : this.crewY;
  }

  capsize(dt) {
    const deg = Math.abs(this.sb) / D, tuffo = Math.max(this.pitch - this.monte, this.pitch + .45); // tuffo: quanto la prua va sotto rispetto all'acqua, non all'orizzonte
    if (this.mode === 'sail') { this.gatto(dt, deg);
      if (deg > 63 || tuffo < -.95 || (this.gat && this.gat.t >= this.gat.d)) { // oltre 55 gradi di prua sotto si va per occhio
        this.mode = 'capsized'; this.capT = 0; this.wet = 0; this.righting = null; this.wantR = false; this.capsizes++;
        this.capSide = Math.sign(this.sb) || 1; if (tuffo < -.95) { this.ingT = 0; this.p += this.capSide * 1.6; } this.cause = diagnose(this); this.ev.push(['capsize', this.cause]); this.colpoA = Math.max(Math.abs(this.p), Math.abs(this.pitchV) * 1.2); this.overboard();
        this.cmd.trap = false; this.cmd.gen_up = false; this.cmd.aft = 0; this.aft = this.sv = 0; if (this.passT > 0) { this.passT = 0; this.passTo = null; }
      }
      return;
    }
    this.capT += dt; if (this.gat || this.gatOpen || this.mob.crew.st === 'appeso') this.gatto(dt, deg);
    if (this.colpoA && deg > 85) { this.dn.schianto(this.colpoA, this.piega, this.ev); this.colpoA = 0; } // si spezza quando batte sull'acqua, non prima
    if (deg > 80) this.wet = Math.min(1, this.wet + dt / 38);     // dopo ~20-30 s si rovescia del tutto
    this.u -= (this.u - this.wl * (this.O?.uo || 0)) * .25 * dt; this.r *= 1 - .8 * dt; if (this.wantR) this.rightT += dt;
    this.vicini(); const { helm: H, crew: C } = this.mob; this.person(H, 'helm', dt, deg); this.person(C, 'crew', dt, deg);
    if (C.st === 'deriva' || C.st === 'scavalca') this.wet = Math.max(0, this.wet - dt * .08);
    if (C.st === 'deriva' || C.st === 'scavalca' || C.st === 'bordo') { const q = smooth(11, 16, this.w.tws); if (q) { const e = Math.abs(this.TWA) - 34 * D; this.r += (clamp(e * .6, -.15, .34) * (Math.sign(this.TWA) || 1) - this.r) * Math.min(1, dt * 5 * q); } } // col vento forte si gira la prua al vento prima di alzare l'albero, altrimenti ricade subito
    this.righting = C.st === 'bordo' || C.st === 'scavalca' ? 'board' : C.st === 'deriva' ? 'pull' : C.st === 'sale' ? 'climb' : this.wantR ? 'swim' : null;
    if (C.st === 'bordo' && this.sb * this.capSide < 24 * D) { // uno e' gia' a bordo e tiene su la barca mentre l'altro rientra
      this.p *= 1 - 1.2 * dt; const y = clamp(-(this.sb * 3.6 + this.vsb * 1.3), -.85, .85); this.crewY = bodyMove(this.crewY, y, 1.3, dt); }
    // si riparte con tutti e due dentro e la barca ferma, non mentre sta ancora rollando. Dopo il passo del gatto invece non ci si e' mai fermati
    if ((H.st === 'bordo' || H.st === 'lontano') && C.st === 'bordo' && deg < 26 && (this.dry || Math.abs(this.vsb) < 14 * D || C.t > 2)) { this.abC = 1; this.abH = H.st === 'bordo' ? 1 : 0; this.mode = 'sail'; this.righting = null; this.wantR = false; this.wet = 0; this.hist.length = 0; for (const [q, k] of [[H, 'helm'], [C, 'crew']]) if (q.era !== undefined) this.ripreso(k, q.era + this.t); this.mob = null; this.ev.push(['righted', this.dry]); }
    else if (deg > 70 && (H.st === 'bordo' || C.st === 'bordo')) { const lato = this.capSide; for (const [q, k] of [[H, 'helm'], [C, 'crew']]) if (q.st === 'bordo') this.fall(q, k); this.capSide = Math.sign(this.sb); for (const [q, k] of [[H, 'helm'], [C, 'crew']]) if (q.st === 'tiene' || (q.st === 'posto' && this.capSide !== lato)) this.fall(q, k); } // ricade dall'altra parte
  }
  // la finestra si apre quando la scuffia e' ormai decisa e si chiude con l'albero in acqua
  gatto(dt, deg) {
    const s = Math.sign(this.sb) || 1, v = this.vsb * s / D, G = this.gat; // gradi al secondo verso la scuffia
    if (G && this.mode === 'sail' && deg < 34 && v < 4) { this.gat = null; this.gatOpen = 0; this.trap = 0; this.trapPhase = 'in'; this.crewY = -s * .86; this.ev.push(['gattono']); return; } // la barca torna su da sola: si rientra
    if (G) { G.t += dt; const q = clamp(G.t / G.d, 0, 1); this.trap = Math.max(0, G.tr0 * (1 - q * 2.2)); this.trapPhase = 'in'; this.crewY = -s * lerp(Math.min(.88, Math.abs(G.y0)), .95, q);
      if (this.mode === 'capsized') { const C = this.mob.crew; this.abC = Math.max(.35, this.abC - dt * .5); if (q >= 1) { this.gat = null; C.st = 'deriva'; C.t = 0; C.cat = true; this.abC = 0; this.wantR = true; this.dry = true; this.ev.push(['gatto', true]); } else if (deg > 97) { this.gat = null; this.abC = 0; this.dry = false; C.st = 'cade'; C.t = 0; C.d = .5; C.a = [.05, -s * 1.0]; C.b = [.25, -s * 1.55]; this.ev.push(['gatto', false]); } }
      return; }
    if (this.mode === 'capsized') { this.gatOpen = this.mob.crew.st === 'appeso' ? this.gatOpen + dt : 0; return; }
    const tR = (94 - deg) / Math.max(v, 22) + .45; this.gatOpen = this.heelLee > 0 && deg > 39 && deg < 88 && (v > 7 || deg > 52) && this.gattoTime() < tR ? this.gatOpen + dt : 0;
  }
  // si finisce in acqua: da che punto si cade, e verso dove si nuota
  overboard() {
    const s = this.capSide, mk = (st, a, b, d) => ({ st, t: 0, d, a, b, s: 0, len: 0, path: null, cat: false }), wind = this.heelLee < 0; this.dry = false;
    const hy = this.helmY, cy = this.crewPos, su = !wind && cy * s < -.3 && this.trap < .3 && this.trapPhase === 'in'; this.mob = { helm: mk('cade', [-1.0, hy * .4], [-1.02, s * .95], .75), crew: mk('cade', [-.3, cy * .4], [.55, s * (this.gat ? 0 : 1.95)], .85) };
    if (this.ingT === 0 && this.trap > .3) this.mob.crew = mk('cade', [xPro(this.aftC, this.trap, this.sv), cy], [3.15, Math.sign(cy) * .95], .75); // prua piantata: chi e' al trapezio vola avanti, attorno allo strallo
    if (this.gat) { this.mob.crew.st = 'gatto'; if (!wind) { this.mob.helm.st = 'dentro'; } } else if (su) { this.mob.crew.st = 'appeso'; this.mob.helm.st = hy * s < -.2 ? 'appeso' : 'cade'; } // per un attimo ci si aggrappa alla falchetta alta: e' l'ultimo momento buono per scavalcarla // con un prodiere gia' sulla deriva il timoniere resta in piedi nel pozzetto e si fa raccogliere
    this.fallT = 0; { const o = [0, 0, 0], c = this.cavo; if (c) { allaBarca(this, c.p[0], c.p[1], c.p[2], o); const y = Math.sign(o[1]) * Math.max(1.35, Math.abs(o[1])); this.mob.crew = mk('cade', [o[0], y], [o[0], y], .4); this.abC = 0; this.cavo = null; } } for (const k of ['helm', 'crew']) if (this.uomo[k]) { this.mob[k] = mk('lontano', [0, 0], [0, 0], 0); this[k === 'helm' ? 'abH' : 'abC'] = 0; } this.timona = 'helm'; // chi era gia' in acqua arriva a nuoto da dove si trova
  }
  ripreso(k, sec) { this.ripresi = (this.ripresi || 0) + 1; this.ev.push(['ripreso', k, sec]); } // era in acqua, e' di nuovo a bordo
  // con la barca coricata: chi nuotava lontano e' arrivato. Da qui in poi fa quello che si fa in ogni scuffia
  vicini() {
    for (const k of ['helm', 'crew']) { const u = this.uomo[k], q = this.mob[k]; if (!u || q.st !== 'lontano') continue; const sp = Math.sin(this.psi), cp = Math.cos(this.psi), a = (u.x - this.x) * sp + (u.y - this.y) * cp, l = (u.x - this.x) * cp - (u.y - this.y) * sp, s = this.capSide; if (Math.hypot(clamp(a, -2.3, 2.3) - a, clamp(l, -1.2, 1.2) - l) > 1.6) continue; q.era = u.fuori - this.t; this.uomo[k] = null; const L = [[a, l]], casa = k === 'helm' && Math.abs(this.sb) < 104 * D, qui = casa && l * s > 0; // con la barca sul fianco il timoniere va diritto al suo posto, che spesso e' li' accanto
      if (k === 'helm') { if (a > -2.2 && !qui) L.push([-2.45, (Math.sign(l) || 1) * 1.25]); if (casa) { if (!qui) L.push([-2.45, s * 1.1]); L.push(POSTO(s)); } else L.push(POPPA(s)); } else { if (l * s > -1) L.push(a > 0 ? [2.95, l * .5] : [-3.0, l * .5], [a > 0 ? 2.2 : -2.3, -s * 1.2]); L.push(DERIVA(s)); } this.swimTo(q, L, casa); q.v = .8; }
  }
  fall(q, k) { const s = Math.sign(this.sb) || 1, y = k === 'helm' ? this.helmY : this.crewY; Object.assign(q, { st: 'cade', t: 0, d: .7, a: [k === 'helm' ? -1 : -.3, y], b: k === 'helm' ? [-1.02, s * .95] : [.3, s * 1.6], path: null, cat: false }); }
  // Il gennaker a barca coricata: resta issato e galleggia finche' uno, in piedi nel pozzetto, non lo tira nella calza. Di solito il timoniere, mentre il prodiere va alla deriva; se uno e' lontano lo fa l'altro
  ammaina(dt) { const k = this.dn.albero ? 'tela' : 'hoist'; if (this[k] <= 0) return; this[k] = Math.max(0, this[k] - dt / 4.4); if (!this[k]) this.ev.push(['dropped']); }
  get tocca() { return this.tela <= 0 ? null : this.mob.helm.st !== 'lontano' ? 'helm' : this.mob.crew.st !== 'lontano' ? 'crew' : null; }
  // va: arrivato li' sta nel pozzetto invece di tenersi allo scafo: a tirare il gennaker nella calza se tocca a lui, altrimenti il timoniere si mette al suo posto
  swimTo(q, pts, va = false) { q.va = va; q.st = 'nuota'; q.t = 0; q.s = 0; q.path = pts; q.len = 0; for (let i = 1; i < pts.length; i++) q.len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); }
  person(q, k, dt, deg) {
    const s = this.capSide, helm = k === 'helm', ab = helm ? 'abH' : 'abC', st = q.st, turt = deg > 128; q.t += dt;
    const out = () => { this[ab] = Math.max(0, this[ab] - dt / .35); };
    if (st === 'appeso') { this[ab] = Math.max(.35, this[ab] - dt * .8); if (this.gat && helm) { q.st = 'dentro'; q.t = 0; } else if (this.gat) { q.st = 'gatto'; q.t = 0; } else if (q.t > (helm ? .7 : .95)) { q.st = 'cade'; q.t = 0; } }
    else if (st === 'cade') { out(); if (q.t >= q.d) { // il prodiere gira da poppa e va alla deriva. Il timoniere non nuota: il giubbotto lo tiene a galla al suo posto. Solo se la barca e' rovesciata esce di li' e si attacca allo specchio di poppa. Col gennaker in acqua, in piedi nel pozzetto, prima lo tira nella calza
        const p = q.b, mio = this.tocca === k; if (helm) { if (deg > 112) this.swimTo(q, [p, [-2.2, s * 1.15], POPPA(s)]); else { q.st = 'posto'; q.t = 0; } } else if (mio && deg < 104) this.swimTo(q, p[1] * s < 0 ? [p, [-2.6, p[1]], [-3.0, 0], [-2.3, s * 1.2], POZZETTO(s)] : [p, POZZETTO(s)], true); else if (p[1] * s < 0) this.swimTo(q, [p, DERIVA(s)]); else this.swimTo(q, p[0] > -.2 && this.hoist < .02 ? [p, [2.15, s * 1.15], [2.95, 0], [2.15, -s * 1.0], DERIVA(s)] : [p, [-2.2, s * 1.35], [-3.15, s * .15], [-2.3, -s * 1.25], DERIVA(s)]); } }
    else if (st === 'lontano') this[ab] = 0;
    else if (st === 'nuota') { this[ab] = 0; const v = q.v || (helm ? 1.0 : 1.55); q.s = Math.min(q.len, q.s + v * Math.min(1, q.t / .5) * dt); if (q.s >= q.len - 1e-3) { q.st = !q.va ? 'tiene' : helm && this.tocca !== k ? 'posto' : deg < 104 ? 'dentro' : 'tiene'; q.t = 0; } }
    else if (st === 'tiene') { this[ab] = 0;
      if (!helm && this.tocca === k && deg > 62 && deg < 100 && q.t > .3) { this.swimTo(q, [DERIVA(s), [-2.3, -s * 1.25], [-3.1, 0], [-2.45, s * 1.2], [-1.7, s * 1.1], POZZETTO(s)], true); return; }
      if (!helm && this.wantR && this.der < .9) this.der = Math.min(1, this.der + dt * .8), this.cmd.der = 1; else if (!helm && this.wantR && !this.aspetta && q.t > .15 && deg > 50) { q.st = 'sale'; q.t = 0; q.d = turt ? 3.1 : 2.3; } else if (!helm && deg < 40 && q.t > .3) { q.st = 'rimonta'; q.t = 0; q.d = 2.8; q.side = -s; } // la barca si e' raddrizzata da sola
      if (helm && deg < 104 && deg > 60 && q.t > .2) this.swimTo(q, [POPPA(s), [-2.2, s * 1.1], POSTO(s)], true); // e' tornata sul fianco: si rimette al suo posto
      else if (helm && this.mob.crew.st === 'bordo' && deg < 26 && q.t > .2) { q.st = 'rimonta'; q.t = 0; q.d = 2.9; q.side = 0; } }
    else if (st === 'sale') { if (q.t >= q.d) { q.st = 'deriva'; q.t = 0; } else if (deg < 45) { q.st = 'tiene'; q.t = 0; } }
    else if (st === 'deriva') { if (this.tocca === 'crew' && deg < 100) Object.assign(q, { st: 'cade', t: 0, d: .6, a: [.05, -s * 1.0], b: [-.1, -s * 1.6], path: null, cat: false }); else if (deg < 64 && this.vsb * s < 0) { q.st = 'scavalca'; q.t = 0; q.q = 0; } }
    else if (st === 'scavalca') { q.q = Math.min(1, Math.min(q.q + dt / 1.45, .30 + .75 * smooth(62, 16, deg))); this.abC = smooth(.55, 1, q.q); this.crewY = -s * lerp(.88, .62, q.q); if (deg > 80) { q.st = 'deriva'; this.abC = 0; } else if (q.q >= 1) { q.st = 'bordo'; q.t = 0; this.abC = 1; } }
    else if (st === 'posto') { // a mollo dove siede di solito, piedi sotto le cinghie, barra all'orza: la barca che si alza lo raccoglie e lui pesa sul fianco basso man mano che esce dall'acqua
      const e = smooth(66, 38, deg); this[ab] = Math.max(smooth(0, 1.1, q.t) * e, q.t < .5 ? this[ab] - dt / .5 : 0); this.helmY = s * lerp(.72, .50, e); if (this.tocca === k && deg > 62 && deg < 100 && q.t > 1.1) { q.st = 'dentro'; q.va = true; q.t = 0; } /* il gennaker e' in acqua: si alza in piedi e lo tira nella calza */ else if (deg > 112) this.swimTo(q, [POSTO(s), [-2.2, s * 1.1], POPPA(s)]); else if (deg < 30 && q.t > 1.1) { q.st = 'bordo'; q.t = 0; this[ab] = 1; } }
    else if (st === 'dentro') { this[ab] = lerp(.55, .2, smooth(66, 86, deg) * (q.va ? 1 : 0)); if (this.tocca === k && q.t > .4) this.ammaina(dt); if (helm && q.va && this.tocca !== k && deg > 40) { q.st = 'posto'; q.t = 0; } /* il gennaker e' nella calza: piedi sotto le cinghie, barra in mano */ else if (!helm && this.tocca !== k && deg > 62) this.swimTo(q, [POZZETTO(s), [-1.7, s * 1.1], [-2.45, s * 1.2], [-3.1, 0], [-2.3, -s * 1.25], DERIVA(s)]); else if (deg < 34) { q.st = 'bordo'; q.t = 0; this[ab] = 1; this.helmY = s * .30; } else if (deg > 104) { this.fall(q, k); q.a = [-1.0, s * .6]; q.d = .6; } }
    else if (st === 'rimonta') { const e = clamp(q.t / q.d, 0, 1); this[ab] = smooth(.25, .8, e); if (helm) this.helmY = s * .42 * (1 - .5 * e); else this.crewY = q.side * lerp(.9, .5, e); if (deg > 60) { this[ab] = 0; q.st = 'tiene'; q.t = 0; } else if (e >= 1) { q.st = 'bordo'; q.t = 0; this[ab] = 1; } }
    else if (st === 'bordo') { this[ab] = 1; if (helm) this.helmY = bodyMove(this.helmY, this.windSide * .42, .7, dt); }
  }
  // momento di chi sta sulla deriva o a cavallo della falchetta
  mobMoment(m, deg) {
    if (!this.mob) return this.gat ? -Math.sign(this.sb) * m * .25 * clamp(this.gat.t / this.gat.d, 0, 1) : 0; const C = this.mob.crew, s = Math.sign(this.sb) || 1, a = Math.abs(this.sb);
    const board = deg > 120 ? .95 : 1.2 * Math.sin(Math.min(Math.PI / 2, a + .12)); const H = this.mob.helm, piano = deg > 70 && deg < 100 && (H.st === 'nuota' && H.va || H.st === 'posto' && H.t < 1.1) ? .3 : 1; if (C.st === 'deriva') return -s * m * board * piano * smooth(0, .6, C.t + (C.cat ? .35 : 0)); /* piano: aspetta che il timoniere sia al suo posto */ if (C.st === 'scavalca') return -s * m * lerp(board, .86 * Math.cos(Math.min(1.2, a)), smooth(0, .5, C.q)) * (1 - this.abC) - s * 160 * clamp(C.t - 3, 0, 8); if (C.st === 'sale') return -s * m * .55 * smooth(.45, 1, C.t / C.d) * (deg > 120 ? .7 : 1); return 0; // con la burrasca nelle vele resterebbe a mezz'aria per sempre: dopo tre secondi la prua gira al vento e l'albero si alza
  }

  record(dt) { // ultimi 5 s, per spiegare la scuffia
    this.histT -= dt; if (this.histT > 0 || this.mode !== 'sail') return; this.histT = .1;
    this.hist.push({ t: this.t, va: this.vw, phi: this.sb, fr: this.fr * this.frV, TWA: this.TWA, AWA: this.AWA, tws: this.w.tws, trap: this.trap, crew: this.crewPos, helm: this.helmY, main: this.sMain, gen: this.hoist, r: this.r, u: this.u, al: this.al.main, fill: this.fill.gen });
    if (this.hist.length > 130) this.hist.shift();
  }
}

// Una riga in italiano che dice perche', letta dai dati e non da un copione
export function diagnose(b) {
  const h = b.hist, R = (id, txt, ...a) => ({ id, txt: tr(txt, ...a) }); if (h.length < 5) return R('altro', 'Scuffia');
  const kn = v => Math.round(v / KN), last = h[h.length - 1], at = s => h[Math.max(0, h.length - 1 - Math.round(s * 10))];
  const side = Math.sign(b.sb), ws = Math.sign(last.TWA) || 1, toWind = side === ws; // side: il lato che affonda
  let f = -1; for (let i = h.length - 1; i > 0; i--) if (Math.sign(h[i].TWA) !== Math.sign(h[i - 1].TWA)) { f = i; break; } // ultimo passaggio della prua o della poppa nel vento
  const since = f < 0 ? 99 : (h.length - f) / 10, gybed = f >= 0 && Math.abs(h[f].TWA) > 1.6, m = at(.8), a4 = at(3.5);
  // dov'erano i corpi mentre la barca andava giu'; e chi e' rimasto fermo da prima della manovra
  const crewBad = m.crew * side > .5, helmBad = m.helm * side > .5, trapBad = crewBad && m.trap > .25, stuck = k => f > 3 && Math.sign(h[f - 3][k]) === side && h.slice(f - 3).every(q => q[k] * side > .3);
  if (h.slice(-25).some(q => q.fr > 2.2)) return Math.abs(Math.abs(at(1.5).TWA) - Math.PI / 2) < .75 ? R('frangente', 'Scuffia: frangente preso di traverso') : R('frangente', 'Scuffia: travolti dal frangente');
  if (b.ingT < 9) return R('ingavonata', b.aft < .45 ? 'Scuffia: prua sotto, pesi troppo avanti' : 'Scuffia: prua sotto nell’onda');
  const recent = since < 5 || (since < 11 && (stuck('crew') || stuck('helm')));
  if (recent && gybed) return crewBad || helmBad ? R('strambata-peso', 'Scuffia in strambata: pesi dal lato sbagliato') : R('strambata', 'Scuffia in strambata: uscita troppo stretta');
  if (recent && f >= 0) {
    if (trapBad || (stuck('crew') && h.slice(f - 3).some(q => q.trap > .4))) return R('virata-trapezio', 'Scuffia in virata: prodiere ancora al trapezio');
    if (crewBad || helmBad) return R('virata-peso', crewBad && helmBad ? 'Scuffia in virata: equipaggio in ritardo' : crewBad ? 'Scuffia in virata: prodiere in ritardo' : 'Scuffia in virata: timoniere in ritardo');
    if (since < 5 && !toWind) return R('virata', m.main > .45 ? 'Scuffia in virata: randa ancora cazzata' : 'Scuffia in virata: girata troppo in fretta'); }
  const past = h.slice(-60), maxW = Math.max(...past.map(k => k.tws)), first = Math.min(...past.slice(0, 25).map(k => k.tws));
  const va = b.wl > .3 ? h.slice(-60).map(k => k.va) : null; // fra onde piu' grandi della barca il vento lo fanno loro: in cresta l'acqua scappa col vento, nel cavo gli va incontro
  if (toWind) {
    if (va && last.va < Math.max(...va) * .6) return R('cresta', 'Scuffia sopravvento: in cresta il vento cala');
    if (last.tws < maxW * .82) return R('buco', 'Scuffia sopravvento: buco, da {0} a {1} nodi', kn(maxW), kn(last.tws));
    if (a4.trap < last.trap - .3) return R('trapezio-presto', 'Scuffia sopravvento: al trapezio troppo presto');
    if (last.main < a4.main - .15) return R('lasca-fuori', 'Scuffia sopravvento: randa lascata coi pesi fuori');
    return R('sopravvento', 'Scuffia sopravvento: troppo peso fuori');
  }
  if (trapBad) return R('trapezio-sotto', 'Scuffia: prodiere al trapezio sottovento');
  if (crewBad || helmBad) return R('peso', crewBad && helmBad ? 'Scuffia: pesi sottovento' : crewBad ? 'Scuffia: prodiere sottovento' : 'Scuffia: timoniere sottovento');
  if (m.gen > .6 && Math.abs(m.TWA) < 1.80) return R('gennaker-orza', 'Scuffia: troppo orzati col gennaker');
  if (va && Math.max(...va.slice(-25)) > Math.min(...va.slice(0, 35)) * 1.35) return R('cavo', 'Scuffia: nel cavo il vento rinforza');
  const tight = Math.max(m.al, at(1.8).al) > 8.5 && m.main > .12; // cazzata troppo: mentre la barca andava giu' la randa tirava ancora, con piu' di otto gradi d'attacco. Se invece sventolava, quello che mancava era il peso
  if (maxW > first * 1.18) return m.gen > .6 ? R('raffica-gennaker', 'Scuffia in raffica, {0} nodi: col gennaker si poggia', kn(maxW))
    : tight ? R('raffica', 'Scuffia in raffica, {0} nodi: randa troppo cazzata', kn(maxW)) : R('raffica', 'Scuffia in raffica, {0} nodi: poco peso fuori', kn(maxW));
  if (tight && m.main > a4.main + .12 && m.trap < .6) return R('cazza-presto', 'Scuffia: randa cazzata prima del trapezio');
  if (tight && m.trap < .4) return R('randa', 'Scuffia: randa troppo cazzata');
  return R('sottovento', 'Scuffia sottovento: poco peso fuori');
}

// Randa, fiocco e gennaker davanti all'aria di questo istante. Nessun angolo deciso prima: si guarda da dove arriva davvero il vento a ogni altezza della vela, con quello che le altre vele gli fanno.
// Quanto tirare vang, tesabase, cunningham, fiocco e deriva, e quanto aprire la randa quando di forza ce n'e' troppa, lo decide js/regola.js
export function advice(b, o = {}) {
  o.main = limScotta(b.giusto.main - 15); o.vuota = limScotta(b.giusto.main - 1); // main: la vela a 15 gradi d'attacco, dove tira di piu' senza stallare; vuota: qui la randa e' in filo al vento e non tira piu'. Lascarla oltre non toglie forza, fa solo perdere tempo dopo
  o.jib = clamp(1 - (b.giusto.jib - 16 - FIOCCO) / 28, 0, 1);
  // gennaker: lascato finche' la striscia messa peggio sta appena sopra la soglia dell'orecchia, col vento che arriva davvero li'. Quando un pezzo si e' sgonfiato si cazza finche' si riapre
  let ap = 1; const gg = b.giusto.gen, su = Math.abs(b.AWA) / D; for (let i = 0; i < 3; i++) { const f = P.gen[i].f, v = b.hoist > .5 ? gg[i] : su - 8 + 6 * i; ap = Math.min(ap, (v - TG.buono - TG.riapre * smooth(.35, .7, b.hoist > .98 ? b.curl[i] : 0) - 14 - TG.a * f) / (66 + TG.b * f)); }
  o.gen = clamp(1 - ap, 0, 1); if (b.hoist > .5) o.main = Math.max(o.main, .24); return o;
}
export { D as DEG };
