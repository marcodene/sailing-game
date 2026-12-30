// Il marinaio computer. Usa gli stessi comandi del giocatore (boat.cmd) e la stessa fisica:
// vede la barca con ritardo, si muove con i limiti di mani e corpi, e sbaglia un po'.
import { DT, advice, DEG as D } from './physics.js';
import { Oceano } from './oceano.js';
import { Meglio, TIENE } from './regola.js';
import { clamp, lerp, smooth, wrap, KN } from './wind.js';
import { T } from './lingua.js';
import { precedenza, incrocio } from './urti.js';
import { scelte, PIEGA } from './aria.js';
import { Recupero } from './recupero.js';
import { franco } from './corpi.js';
import { S29 } from './barche/29er.js';
import { nellAcqua, scoglio, corsia, staLargo, versoLa } from './stratega.js';
import { scansa, posto as ceposto, sgombro, affollata, inFlotta, annuncia, ripensa, tieni, primaStringe } from './scansa.js';
const G = 9.81, di = P => P?.marinaio || S29.marinaio, spinta = P => [...P.main, ...(P.jib || [])].reduce((a, s) => a + s.a * s.z, 0), TIRA = spinta(S29); // di: come si porta quella barca (scheda.marinaio); spinta: metri quadri di vela per quanto stanno in alto, per confrontare la forza con cui due barche sbandano
// tardi: chi e' al trapezio rientra quando la barca cade sopravvento di tanti gradi, dopo un tempo a caso fra due (secondi); poi quanti secondi ci mette il timoniere a tirarsi dentro, e quanti secondi prima si vede arrivare l'acqua sotto la schiena. onde: quanto sa leggere l'acqua; peso: secondi prima di muoversi avanti o indietro. aria: nell'aria sporca di un altro, quanti metri deve convenire una manovra, dopo quanti secondi se ne accorge, quanto gli importa di coprire chi sta davanti in poppa
export const SKILL = {
  principiante: { delay: .40, noise: 1.8, gain: .85, trim: .55, hmax: 10, pred: .45, gat: .9, gatP: .7, onde: .35, peso: 1.0, tardi: [-9, .6, 1.8, .4, 0], aria: { m: 3, s: 5, uso: 0 } },
  buono:        { delay: .30, noise: 1.0, gain: 1.0, trim: 1.0, hmax: 8, pred: .7, gat: .55, gatP: .1, onde: .8, peso: .45, tardi: [-9, .3, .9, .2, .12], aria: { m: 1.2, s: 2.5, uso: .2 } },
  esperto:      { delay: .20, noise: .45, gain: 1.1, trim: 1.5, hmax: 7, pred: .9, gat: .35, gatP: -.6, onde: 1, peso: .22, tardi: [30, 0, .15, .12, .5], aria: { m: .5, s: 1.5, uso: .4 } },
};
// come si timona sulle onde. p: gradi di ogni correzione, k: quanto costa allontanarsi dalla rotta migliore, s: quanto deve convenire per cambiare idea, v: gradi al secondo. Col gennaker poco e piano, senza si gira molto di piu'. Di bolina non rende niente: si tira dritto
export const LEGGE = { giu: { p: 8, k: .03, s: .12, v: 20 }, gen: { p: 5, k: .15, s: .12, v: 14 } };
export const MATE = { delay: 1.0, pred: 1, trim: .55, h: 4, slow: 7 };
// I posti del timoniere sul 29er, metri sopravvento: al centro, dentro, sul bordo; il quarto e' tutto fuori, alle cinghie o al trapezio (K.fuoriH). Sulle altre barche in proporzione a dove siede il prodiere (Computer.s). Sta fermo e guida; a tenere piatta la barca pensa il prodiere,
// che gli dice quando cambiare posto (guida di classe UK 29er: "crew in charge of balance, direct helm where to sit").
export const POSTI = [.06, .42, .76];
// gli angoli che rendono di piu', di bolina e col gennaker, in radianti. P: la scheda della barca; di serie il 29er
export const upTWA = (kn, P) => di(P).bolina(kn) * D, dnTWA = (kn, P) => di(P).lasco(kn) * D;
// a che angolo si va verso la boa di sotto senza gennaker, radianti. serie: i gradi di chi non lo dice nella scheda; troppo: con che vento non si issa piu' (se e' gia' su, un nodo dopo)
export const senza = (P, kn, serie) => { const q = di(P).senza; return (typeof q === 'function' ? q(kn) : q ?? serie) * D; }, troppo = (b, tws) => tws / KN > (di(b.scheda).basta ?? 99) + (b.hoist > .5 ? 1 : 0);
export const ONDA = S29.marinaio.onda;
// con l'onda si va dritti: a caricare e scaricare ci pensano gia' le onde. mosso: 0 lago piatto, 1 mosso
export const tecnicaMigliore = (kn, ora, mosso = 0, P = null) => { const O = di(P).onda; return mosso < (ora === 'onda' ? .45 : .30) && kn > O.da - (ora === 'onda' ? .3 : 0) && kn < O.a + (ora === 'onda' ? .3 : 0) ? 'onda' : 'dritta'; };

// In raffica senza gennaker si orza fino a qui, piu' larghi si poggia; col gennaker si poggia sempre. Provato a mani ferme, 13 -> 20 nodi: a 75 gradi orzando 43 di sbandamento, poggiando scuffia; a 90 uguale; a 100 orzando 53, poggiando 30 (test/aiuto.test.mjs)
export const ORZA = 94;
const RUOTA = [9, 1.7, 24, 4, 1.1, 16, 0]; // col gennaker, la prua sotto l'albero: gradi sottovento da cui si poggia, quanto per ogni grado, al massimo; gli stessi sopravvento, per orzare; secondi di anticipo
const GRANDI = .3, ALTE = .15; // da che punto in poi le onde si portano come onde grandi (Waves.lungo), e da che punto il peso segue l'onda invece di mettersi seduto
const tackIn = a => !!(a.man || a.turning);
const perVento = (tipo, kn, o, L = PASSO) => { const A = L[tipo], F = L[tipo + 'F'], q = F ? smooth(9, 17, kn) : 0; for (const k in A) o[k] = F && k in F ? lerp(A[k], F[k], q) : A[k]; return o; };
// A rotta dritta il prodiere si mette dove serve in media e ci resta (siedi). Numeri scelti provando; bodies e posto usano gli stessi.
// t...: secondi con cui segue il peso che serve. t al lasco, tB di bolina, tG col gennaker, tF col gennaker e vento forte, tU col gennaker e una persona al timone, tP quando puo' star fermo del tutto, svelto quando la barca gira o sta andando. fG, fS: verso fuori si va piu' in fretta, col gennaker e senza.
// b: metri sotto i quali non si muove. via, viaG, viaP: gradi di sbandamento di troppo oltre i quali la barca sta andando e si corre (di solito, col gennaker, quando si poteva star fermi); p, pP: quanto conta la velocita' con cui sbanda, in gradi per grado al secondo.
// lato, tL, grave: si cambia parte se di la' servono almeno lato metri per tL secondi, o se la barca e' oltre grave gradi. sopravG, cadeG: col gennaker il prodiere sta sempre almeno a sopravG metri sopravvento, e passa sottovento solo se la barca gli cade addosso oltre cadeG gradi: cosi' dopo una strambata non torna indietro, e la planata riparte prima.
// sotto, sopra: in poppa, metri di peso con poco e con tanto vento. lvl, lv: quanto corregge lo sbandamento che resta, al massimo e al secondo. tim: gradi sopravvento a cui, in poppa, rientra anche il timoniere. ks, kg: col gennaker, metri di peso medio di troppo o di meno per cui il timoniere esce o rientra di un posto.
// g0, g1: col gennaker si puo' star fermi sotto g0 nodi, sopra g1 no. c0, c1: in poppa si puo' star fermi finche' servono in media meno di c0 metri. r0, r1 (u0, u1 con una persona al timone): radianti al secondo di accostata da cui si sta all'erta. sc: di quanto si scarica il gennaker per ogni grado che si sta per poggiare. cade: gradi sopravvento, subito dopo una manovra, per cui si smette di aspettare e si rientra
export const FERMO = {
  t: .5, tB: .9, tG: .8, tF: .25, tU: .2, tP: 3, svelto: .05, fG: .25, fS: .5, b: .14, via: 8, viaG: 16, viaP: 22, p: .35, pP: .1, lato: .15, tL: 1.1, grave: 26, sopravG: .15, cadeG: 18,
  sotto: -.35, sopra: .5, lvl: .3, lv: .1, tim: 14, ks: .65, kg: .05, g0: 7, g1: 8.5, c0: .9, c1: 1.4, r0: .08, r1: .20, u0: .06, u1: .16, sc: .045, cade: 13,
};
// Timone a una persona: gira a colpi e senza avvisare, e chi e' ancora fuori quando si poggia si tira la barca addosso. Il prodiere allora guarda la prua e non aspetta lo sbandamento.
// pesi: gradi dal vento e metri sopravvento, tutti e due insieme, che il gennaker regge a quell'andatura (misurati a rotta ferma); forte: quanti in piu' a venti nodi; guarda: secondi di anticipo sulla prua che poggia. prua, gb: lo stesso di bolina, quando si punta quasi nel vento.
// h0, kh: con vento forte, gradi di sbandamento sottovento oltre i quali il carico c'e' davvero, e metri in piu' per ogni grado. s1, s2: con vento forte, metri di peso medio da cui il timoniere sta sul secondo e sul terzo posto. d0, d1: gradi di dondolio sotto i quali non si insegue niente e sopra i quali si corre.
// vera: secondi di accostata decisa prima di credere a una virata. primo, esce: dopo la strambata, metri a cui ci si ferma e metri al secondo con cui poi si va fuori. u0, u1: metri al secondo; chi vira piano resta quasi fermo, e di la' ci si mette piu' dentro. randa: secondi dell'assestamento in cui la randa smette di tenere su la barca
const O8 = new Float64Array(8), O4 = new Float64Array(4);
export const SUA = { pesi: [[122, 3], [132, 1.7], [144, .45], [152, .2]], forte: 2.2, guarda: .9, prua: [[12, .3], [20, .8], [30, 2.2], [36, 3]], gb: .4, h0: 3, kh: .2, s1: .5, s2: .8, d0: 4, d1: 12, vera: .4, primo: .5, esce: .6, u0: .7, u1: 1.9, randa: 2 };
const regge = (x, T) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) return lerp(T[i - 1][1], T[i][1], (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T[T.length - 1][1]; };
// In una virata o in una strambata fatta bene ogni corpo va da un lato all'altro una volta sola, prima il prodiere e subito dopo il timoniere, mentre le vele cambiano lato. La barca piatta la tengono timone e scotte.
// Passaggio. resta: quanta parte del peso di prima resta fuori appena di la'. da, a: gradi prima e dopo la prua al vento (o la poppa) in cui avviene. pro: a che punto il prodiere e' gia' di la', tim: quando parte il timoniere. h, p: quanto lo sbandamento e la velocita' con cui cresce lo anticipano o lo ritardano; indietro non torna mai. min: secondi, piu' in fretta di cosi' non ci si muove.
// Virata. cazza, bh, bp: randa prima della prua al vento, e quanto si molla per ogni grado e per ogni grado al secondo; esce, mh, mp: lo stesso dopo. fiocco: dopo. tk, ts: barra e secondi per metterla. ang: gradi in piu' con cui si riparte. via: quanto trapezio puo' restare quando si comincia.
// Strambata, in gradi e gradi al secondo. r0: si poggia piano (kn, kh: di meno se la barca cade sopravvento, un po' di piu' se sbanda) fino a via gradi dalla poppa; r1: si attraversa; r2: di la' si orza fino a esce gradi. oltre: dove si smette di accostare, ke: quanto in fretta ci si arriva, kr: quanto si corregge. tira: gradi prima della poppa in cui si tira il boma. main, mdopo: randa prima e dopo che il boma e' passato; gen: scotta del gennaker
export const PASSO = {
  virata: { resta: .63, da: 37, a: 28, pro: .76, tim: .26, h: .4, p: .15, min: 1.05, cazza: .86, bh: .02, bp: .007, esce: .80, mh: .022, mp: .028, fiocco: 1, tk: .64, ts: .65, ang: 7, via: .4 },
  strambata: { resta: .30, da: 38, a: -2, pro: .78, tim: .26, h: 1.0, p: .25, min: 1.0, ke: 1.6, kh: .5, kn: 1.1, kr: .17, r0: 12, via: 27, r1: 42, oltre: 26, esce: 54, r2: 25, tira: 5, main: .53, mdopo: .30, gen: .35 },
  strambataF: { resta: .40, da: 52, r0: 18, via: 31, r1: 30, esce: 40, r2: 21, main: .58, mdopo: .15, gen: .30 }, // con vento forte, dai 17 nodi in su; fra 9 e 17 si sfuma
};
// metri che costa una virata o una strambata, misurati (docs/ARIA.md)
export const costoGiro = (kn, su, gen, P) => di(P).giro(kn, su, gen);
// i passaggi di una barca: quelli di PASSO, con quello che la sua scheda dice di diverso
const passi = P => { const A = P.marinaio?.passo; return A ? Object.fromEntries(Object.entries(PASSO).map(([k, v]) => [k, { ...v, ...A[k] }])) : PASSO; };
export class Computer {
  constructor(boat, field, o = {}) {
    this.b = boat; this.field = field; this.k = SKILL[o.skill || 'buono']; if (o.mate) { const m = this.k; this.k = { ...m, delay: m.delay * MATE.delay, pred: m.pred * MATE.pred, trim: m.trim * MATE.trim, hmax: m.hmax + MATE.h, slow: MATE.slow }; } // accanto al giocatore reagisce da persona: la raffica si deve sentire
    this.solo = !!o.solo; this.liv = o.skill || 'buono'; const P = this.P = boat.scheda, K = boat.K; this.uso = di(P); if (this.uso.pronti) this.k = { ...this.k, delay: this.k.delay * this.uso.pronti }; this.passi = passi(P); this.FE = this.uso.fermo ? { ...FERMO, ...this.uso.fermo } : FERMO;
    // Le abitudini qui sotto sono in metri, nodi e newton metro del 29er. Su un'altra barca si moltiplicano per questi rapporti, che sul 29er fanno uno: s quanto e' piu' larga da seduti, t quanto si arriva fuori in tutto coi due, mq quanto momento fanno, pv quanto tirano di traverso le vele, vq con che vento il 29er sarebbe carico uguale, ge quanto devono spostarsi i corpi per fermare lo stesso rollio
    { const due = K.due, s = this.s = due ? P.dentro / .88 : 1, t = this.t = due ? (K.fuoriH + K.fuoriC) / 2.85 : 1, mq = this.mq = due ? t * P.mMan / 65 : 1, pv = this.pv = due ? spinta(P) / TIRA : 1; this.vq = Math.sqrt(pv / mq); this.genA = P.gennaker ? P.gennaker.area / S29.gennaker.area : 1; this.ge = this.uso.svelti ?? 1; this.posti = [...POSTI.map(y => y * s), K.fuoriH]; } this.m = o.meglio || new Meglio(P); // solo = tutto computer (rivale); m: la regolazione giusta adesso (js/regola.js), la stessa che vede chi gioca
    this.ctl = { rud: true, helmY: true, main: true, out: true, vang: true, crewY: true, jib: true, gen: true, hoist: true, aft: true, cun: true, der: true }; this.dW = this.dT = 0; this.gT = 0; this.wL = 0; this.wT = 0; this.giuP = 0; this.plan = false; this.planT = 0;
    this.goal = { mode: 'bolina', side: 1, twa: null, hold: false }; // bolina | lasco | libero(twa) | punto
    this.man = null; this.manReq = null; this.buf = []; this.bi = 0; this.n = 0; this.I = 0; this.ease = 0; this.trapWant = false; this.trapCall = null;
    this.calls = []; this.callT = {}; this.seed = o.seed || 7; this.nz = { h: 0, tr: 0, g: 0, st: 0 }; this.lvl = 0; this.adv = {}; this.lastSide = 0;
    this.hoistWant = false; this.hoistT = 0; this.need = 0; this.upT = 0; this.stuck = 0; this.trapT = 0; this.manT = 9;
    this.seat = null; this.sos = null; this.seatT = 9; this.outS = 0; this.innS = 0; this.ovT = 0; this.ovG = 0; this.rete = null; // rete: gradi oltre i quali la randa in automatico del giocatore molla da sola
    this.tec = 'auto'; this.tecNow = 'dritta'; this.onda = null; this.ondaT = 0; this.pas = null; this.dopo = this.alto = 0; this.leva = 0; this.lato = 1; this.fermi = [0, 0, 0]; this.corpi = { Y: 0, X: 0, vc: 0, vh: 0 }; this.come = { virata: perVento('virata', 10, {}, this.passi), strambata: perVento('strambata', 10, {}, this.passi) }; // pas: il passaggio in corso, dopo: secondi di assestamento, leva: metri sopravvento di tutti e due, che nell'assestamento non calano; fermi: dove stanno di solito prodiere, timoniere e tutti e due insieme
    this.garbo = !!field?.cfg?.luogo; // fuori dal Garda anche chi ha un trapezio solo, con vento forte, poggia al passo con cui rientrano i pesi (poggiata) e fa il giro di penalita' in due pezzi: si scuffia molto meno e non si perde tempo. Sul Garda resta com'era: le regate di prima devono venire uguali
    this.pr = 0; this.prN = 1; this.prU = 0; this.gatT = this.lentoT = 0; this.dA = this.dAr = 0; // dA: radianti piu' larghi (sopra zero) o piu' stretti per uscire dall'aria sporca
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647 * 2 - 1; }
  say(who, id, gap = 4) { if (this.muto || this.b.manca) return false; const t = this.b.t; if (t - (this.callT[id] ?? -99) < gap) return false; this.callT[id] = t; this.calls.push({ who, id, txt: T(id), t }); return true; }
  // L'onda davanti: quanto starebbe sotto la coperta di prua fra t secondi (metri, sopra zero e' sotto), andando avanti cosi'. E' quello che vede chi guarda avanti: l'acqua dove la prua arrivera'
  davanti(t) { const b = this.b, F = b.K.fette, n = b.K.nf, s = Math.sin(b.psi), c = Math.cos(b.psi), x = F.x0 + (n - .5) * F.d, a = x + b.u * t; b.mare.fila(b.x + s * a + c * b.v * t + (b.w.cx || 0) * t, b.y + c * a - s * b.v * t + (b.w.cy || 0) * t, b.t + t, s, c, 1, 1, O8, O4); return O8[0] - (b.heave + b.heaveV * t * .5 + x * Math.sin(b.pitch + b.pitchV * t * .5) + F.g[n - 1]); }
  // quanto le onde lunghe sono grandi per la barca, qui e adesso: 0 si va come sul lago, 1 come fra onde giganti
  get lu() { const W = this.b.mare; return !W ? 0 : W.dolce ? this.b.wl || 0 : W.lungo; }
  corre() { const b = this.b, q = this.qb ||= {}; b.mare.lunga(b.x, b.y, b.t, q); return q.corre; }
  // cio' che vede e sente, in ritardo
  sense() {
    const b = this.b, N = Math.max(1, Math.round(this.k.delay / (DT * 4)));
    this.buf.push({ phi: b.sb, p: b.vsb, TWA: b.TWA, AWA: b.AWA, AWS: b.AWS, tws: b.w.tws, twd: b.w.twd, psi: b.psi, r: b.r, u: b.u, K: b.q.heel, curl: b.curl[2], cur1: b.curl[1], gt: b.al.genTop, mode: b.mode, prua: b.prua + .35 * Math.min(0, b.pitchV) * -1.2, fase: b.w0.fase, alta: b.w0.alta, pi: b.pitch, rel: b.rel ?? -1, corre: b.mare && this.lu > 0 ? this.corre() : undefined, pende: b.pende });
    if (this.buf.length > N + 1) this.buf.shift();
    const o = this.buf[0]; if (o.done === undefined) { o.done = 1; o.phi += clamp(o.p, -1.2, 1.2) * this.k.delay * this.k.pred; if (o.corre !== undefined) this.vedeOnda(o); } return o; // anticipa: sa dove sta andando la barca
  }
  // Fra onde grandi quello che conta e' il vento rispetto all'acqua, che in cresta corre avanti e nel cavo indietro: la vela si scarica in cresta e si carica nel cavo, a ogni onda. E l'acqua sotto cambia pendenza. Ma l'onda si vede arrivare: chi e' bravo si muove un attimo prima
  vedeOnda(o) {
    const b = this.b, W = b.mare, q = this.qa ||= {}, l = this.lu, T = .8, s = Math.sin(b.psi), c = Math.cos(b.psi); W.lunga(b.x + (b.u * s + b.v * c + (b.w.cx || 0)) * T, b.y + (b.u * c - b.v * s + (b.w.cy || 0)) * T, b.t + T, q); const df = W.dx * s + W.dy * c, ds = W.dx * c - W.dy * s, du = (q.corre - o.corre) * l;
    o.phi += l * Math.atan(q.pend * ds) - o.pende; const x = -Math.cos(o.AWA) * o.AWS - du * df, y = -Math.sin(o.AWA) * o.AWS - du * ds; const v0 = Math.max(1, o.AWS); o.AWS = Math.hypot(x, y); o.K *= clamp((o.AWS / v0) ** 2, 0, 2); if (o.AWS > .3) o.AWA = Math.atan2(-y, -x);
    const wx = -Math.sin(o.twd) * o.tws - q.corre * l * W.dx, wy = -Math.cos(o.twd) * o.tws - q.corre * l * W.dy; o.tws = Math.max(.6, -(wx * Math.sin(o.twd) + wy * Math.cos(o.twd)));
  }
  step(dt) {
    if (this.pas || this.dopo > 0 && this.lato > 0) this.porta(dt);
    if (this.n++ % 4) return; dt *= 4;                       // decide a 30 Hz
    const b = this.b, c = b.cmd, k = this.k, s = this.sense(), nz = this.nz; if (!this.solo) { this.m.trap = this.ctl.crewY ? b.holder !== 'helm' || this.ctl.rud || !!this.compagno || this.trapCall === true || b.hoist > .5 && this.trapCall !== false : b.trapPhase !== 'in' || c.trap; this.m.trapH = this.ctl.helmY || b.trapPhaseH !== 'in' || c.trapH; } this.m.step(b, dt);
    for (const q in nz) nz[q] += (-nz[q] * .5 * dt) + this.rnd() * Math.sqrt(dt) * k.noise;
    if (b.gatOpen && this.solo) { this.gatT += dt; if (this.gatT > (k.gat ?? .5)) { this.gatT = 0; if (this.rnd() > (k.gatP ?? 0)) b.startGatto(); } } else this.gatT = 0;
    b.aspetta = this.solo && b.mode !== 'sail' && !!b.uomo.helm && this.twsS > 9 && Math.hypot(b.uomo.helm.x - b.x, b.uomo.helm.y - b.y) < 70; // col vento forte da soli non si riparte: la barca coricata scarroccia piano, e lui ci arriva a nuoto
    if (b.mode !== 'sail') { this.man = null; this.manReq = null; this.I = 0; this.ease = .4; this.trapWant = false; this.trapCall = null; this.hoistWant = false; this.upT = 0; this.manT = 0; this.seat = null; this.onda = null; this.cwF = undefined; this.pas = null; this.dopo = 0; c.vH = 0; if (b.K.dueFili) { if (this.ctl.main) c.main = 0; if (this.ctl.jib) c.jib = .1; if (this.ctl.gen) c.gen = 0; } return; } // una barca con tanta vela si raddrizza a scotte libere, se no riparte da sola e si ricorica
    if (b.dn.albero) { this.man = null; this.manReq = null; this.turning = null; this.onda = null; this.I = 0; this.hoistWant = false; c.rud = 0; c.vH = 0; return; } // senza albero non c'e' piu' niente da regolare
    this.upT += dt; this.manT += dt;
    this.twsF = this.twsF === undefined || b.t - b.t0 < 1 ? s.tws : this.twsF + (s.tws - this.twsF) * dt / 1.2; this.twsS = this.twsS === undefined || b.t - b.t0 < 1 ? s.tws : this.twsS + (s.tws - this.twsS) * dt / 14; this.twdS = this.twdS === undefined ? s.twd : wrap(this.twdS + wrap(s.twd - this.twdS) * dt / 5);
    this.oscilla = Math.max((this.oscilla || 0) * (1 - dt / 1.6), Math.abs(s.p)); // quanto sta dondolando, radianti al secondo
    this.kF = this.kF === undefined ? s.K : this.kF + (s.K - this.kF) * Math.min(1, dt / (.12 + (Math.abs(s.TWA) > 100 * D ? (b.K.dueFili && this.dopo > 0 ? 0 : this.kt ?? .9) * smooth(.25, .75, this.oscilla) : 0)));
    this.mosso = b.mare ? smooth(.05, .30, b.mare.Hv ?? b.mare.H) * (1 - this.lu) : 0; // quanto e' mosso il lago: con l'onda si tengono le vele un filo piu' dentro e non si va al trapezio per ogni sbandata
    if (this.man || this.pas || this.dopo > 0 || !this.ctl.rud) for (const q in this.come) perVento(q, this.twsF / KN * this.vq, this.come[q], this.passi);
    this.consiglio(dt); if (b.manca || this.rec?.fase) (this.rec ||= new Recupero(this)).step(dt); // uno e' in acqua: si torna a prenderlo
    this.pressione(dt, s); this.guarda(dt, s); this.steer(dt, s, c); this.bodies(dt, s, c); this.planata(dt, s, c); this.lungo(dt, s, c); const m0 = c.main, j0 = c.jib; this.trims(dt, s, c); if (b.manca) { if (b.K.dueFili) { if (this.ctl.main) c.main = m0; if (this.ctl.jib) c.jib = j0; } this.rec.porta(dt, s, c); } /* rimasto solo su una barca con tanta vela la scotta la decide solo chi torna a prenderlo */ this.watch(dt, s);
  }

  // Dove vanno le scotte. Il punto giusto lo da' js/regola.js col vento di questi secondi; quello che cambia piu' in fretta, girando la prua o su un'onda, lo si sente subito dall'aria che arriva alle vele
  consiglio(dt) {
    const b = this.b, a = advice(b, this.adv), m = this.m.o, s = this.lenti || (this.lenti = { m: a.main, j: a.jib }), senza = b.hoist < .3, gen = b.hoist > .95 && !b.genBusy; this.base = senza || gen; s.m += (a.main - s.m) * Math.min(1, dt / 1.6); s.j += (a.jib - s.j) * Math.min(1, dt / 3);
    this.scatto = this.base ? a.main - s.m : 0; if (this.base) a.main = clamp(m.fermo + this.scatto, gen ? TIENE : 0, 1); if (senza) a.jib = clamp(m.jib + a.jib - s.j, 0, 1); a.der = m.der;
  }

  // --- lasco col gennaker: il prodiere sente sulla scotta se la vela carica o scarica e lo dice; il timoniere poggia o orza ---
  pressione(dt, s) {
    const b = this.b, kn = this.twsS / KN; if (b.hoist < .95 || Math.abs(s.TWA) < 90 * D || this.man || this.turning) { this.onda = null; this.ondaT = 0; this.pr = b.load.gen; return; }
    this.tecNow = this.tec === 'auto' ? tecnicaMigliore(kn, this.tecNow, this.mosso, this.P) : this.tec; const L0 = 1.95 * kn * kn * this.genA; // N: carico pieno per questo vento
    this.pr += (b.load.gen - this.pr) * Math.min(1, dt / (this.ctl.rud ? .3 : .8)); this.prN = this.pr / Math.max(30, L0); this.ondaT += dt; if (this.tecNow !== 'onda') { this.onda = null; return; }
    if (!this.onda) { this.onda = 'orza'; this.ondaT = 1; }
    const io = !this.umanoPro, muto = !io && this.ondaT < 8; // se il prodiere e' il giocatore le chiamate sono sue; dopo un po' il timoniere sente da solo
    if (muto) return;
    if (this.onda === "orza" && this.ondaT > (this.o3 ?? (this.ctl.rud ? 3.8 : 4.6)) && this.prN > (this.o1 ?? .93) && b.onPlane) this.chiama("poggia", io); else if (this.onda === "poggia" && this.ondaT > (this.o3 ?? (this.ctl.rud ? 3.8 : 4.6)) && (this.prN < (this.o2 ?? .62) || b.res < (this.o4 ?? .4))) this.chiama("orza", io);
  }
  chiama(v, voce = true) { if (this.onda === v) return; this.onda = v; this.ondaT = 0; if (voce && !this.solo) this.say('prodiere', v === 'poggia' ? 'Carica!' : 'Scarica!', 1); }

  // --- onde: si guarda l'acqua davanti e si sceglie la strada che scende ---------------------------------------
  // Per i prossimi due secondi si immagina di orzare o poggiare un po' e si tiene la rotta che da' piu' discesa. E' cosi' che si resta sulla faccia, si passa nel punto basso dell'onda davanti
  // e si cerca la prossima. Una correzione per volta: si cambia idea solo se conviene davvero
  guarda(dt, s) {
    const b = this.b, W = b.mare, x = Math.abs(s.TWA) / D, R = b.hoist > .5 ? LEGGE.gen : LEGGE.giu, rate = R.v * D * dt; if (!W || W.H < .06 || this.lu > GRANDI || this.man || this.turning || this.goal.hold || this.goal.frena || this.goal.preciso || !this.ctl.rud || x < 104) { this.dT = 0; this.dW -= clamp(this.dW, -rate, rate); return; }
    if ((this.gT -= dt) <= 0 && this.twaB) { this.gT = .20; const o = this._w || (this._w = {}), w = Math.sign(s.TWA) || 1, V = Math.max(1.5, s.u), P0 = b.psi, h = .42, n = 5, passo = R.p * D, kq = R.k, cx = b.w.cx || 0, cy = b.w.cy || 0; let best = -9, bd = 0, ora = -9;
      for (let j = -2; j <= 2; j++) { const d = j * passo, H = wrap(s.twd - w * clamp(this.twaB + d, 38 * D, 168 * D)); let X = b.x, Y = b.y, a = P0, J = 0; for (let k = 1; k <= n; k++) { a += clamp(wrap(H - a), -.55 * h, .55 * h); const sa = Math.sin(a), ca = Math.cos(a); X += sa * V * h + cx * h; Y += ca * V * h + cy * h; W.at(X, Y, b.t + k * h, o); J -= (o.sx * sa + o.sy * ca) * (k > 3 ? .7 : 1); }
        J = J * G * h * Math.abs(Math.cos(this.twaB + d)) - kq * V * (d / D / 10) ** 2; if (Math.abs(d - this.dT) < 1e-6) ora = J; if (J > best) { best = J; bd = d; } }
      if (best > ora + R.s) this.dT = bd; }
    const hl = -s.phi * (Math.sign(s.TWA) || 1) / D; if (hl < -3.5) this.dT = Math.min(0, this.dT); else if (hl > 13) this.dT = Math.max(0, this.dT); // prima la barca in piedi, poi le onde
    // senza gennaker si devia per un'onda solo quando la si puo' prendere: con poco vento, o al largo dove si va gia' forte, il serpeggiare costa fino al dieci per cento e l'onda scappa lo stesso
    this.dW += clamp(this.dT * this.k.onde * (b.hoist > .5 ? 1 : smooth(11, 15, this.twsS / KN) * smooth(116, 134, x)) - this.dW, -rate, rate);
  }

  // --- timone -----------------------------------------------------------
  // Se la poppa scappa di lato l'acqua arriva alla pala gia' storta: la barra di sempre, in piu', la manda in stallo e la barca non la ferma piu' nessuno. Chi timona lo sente (la barra si svuota) e ne da' meno: fra che angoli la pala tiene ancora
  morde(r, s) { if (!this.b.K.dueFili || !(s.u > 3)) return r; const a = Math.atan2(this.b.v - 2.93 * s.r, s.u), m = .30 + .6 * smooth(5, 3, s.u); return clamp(r, -m - a, m - a); }
  request(type) { this.manReq = type; }
  // Un trapezio solo, fuori dal Garda: con vento forte si poggia al passo con cui rientrano i pesi, 26 gradi al secondo, 18 dai venti nodi in su. Se la barca viene addosso sopravvento ci si ferma, e poi si orza di qualche grado finche' torna piatta. Chi ha appena virato non finisce di sistemarsi fuori: rientra subito
  poggiata(twa, s, kn, heel, dt) {
    const q = Math.abs(s.TWA), G = smooth(14, 20, kn); if (kn <= 13 || twa < q + 2 * D) { this.giuR = undefined; return twa; } if (this.dopo > 0 && this.dopoT === 'virata' && q > 58 * D) this.dopo = Math.min(this.dopo, dt);
    this.giuR = Math.min(twa, Math.max(q, Math.min(this.giuR ?? q, q + (14 - 4 * G) * D)) + (26 - 8 * G) * D * dt * (1 - smooth(1, 9, -heel))); return Math.min(this.giuR, q + (14 - 18 * smooth(7, 17, -heel)) * D);
  }
  steer(dt, s, c) {
    const b = this.b, g = this.goal, kn = this.twsF / KN, heel = -s.phi * (s.TWA >= 0 ? 1 : -1) / D + this.nz.h * .5;
    if (!this.ctl.rud) { // timone al giocatore: il prodiere legge la manovra dalla barca
      const w = Math.sign(s.TWA) || 1; const near = Math.abs(s.TWA) < 28 * D && s.r * w > .12, nearG = Math.abs(s.TWA) > 158 * D && -s.r * w > .1;
      this.turning = near ? 'virata' : nearG ? 'strambata' : null; this.man = null; return;
    }
    if (this.manReq && !this.man && this.manT > 1) {
      const up = Math.abs(b.TWA) < 95 * D && b.hoist < .3; const type = this.manReq === 'auto' ? // col gennaker su non si vira: si stramba
        (up ? 'virata' : 'strambata') : this.manReq;
      if (type === 'giro' && (b.K.dueFili || this.garbo && kn > 12)) { const a0 = Math.abs(b.TWA) / D; this.gG = { t: 0, a0, cose: a0 < 95 ? ['virata', 'strambata'] : ['strambata', 'virata'] }; } else this.man = { type, ph: 0, t: 0, from: b.windSide }; this.manReq = null; this.say('timoniere', type === 'virata' ? 'Viro!' : type === 'giro' ? 'Giro!' : 'Strambo!', 1);
    }
    if (this.gG && !this.man) this.giroDue(dt, s, heel); let twa; const qui = Math.sign(s.TWA) || 1, piano = b.K.dueFili && !this.man && g.side !== qui && s.u < 2.4 && this.upT > .5 && this.lentoT < 12 && Math.abs(s.TWA) > 34 * D; this.lentoT = piano ? this.lentoT + dt : 0; const side = piano ? qui : g.side; this.dAr += clamp(this.dA - this.dAr, -6 * D * dt, 6 * D * dt);
    if (this.man) { if (this.man.type === 'giro') { this.giro(dt, s, c, heel); return; } this.manoeuvre(dt, s, c, kn, heel); this.turning = this.man && this.man.ph > 0 ? this.man.type : null; return; }
    this.turning = null; const pieno = this.solo || b.crewPos * (Math.sign(s.TWA) || 1) > (this.trapWant || b.trap > .1 ? this.P.yTrap - .35 : .7 * this.s); // finche' il prodiere ha ancora peso da portare fuori la prua non si tocca
    if (g.mode === 'bolina') {
      twa = upTWA(kn, this.P) + (this.up0 || 0) * D; if (g.twa) twa = Math.max(twa, g.twa); this.extra = -twa;
      const due = b.K.dueFili, su = Math.abs(twa - upTWA(kn, this.P)) < .2 ? clamp((heel - (pieno ? 7 : 12)) * (due ? .5 : 1), 0, 11) * smooth(3, 7, kn) : 0; twa -= su * D; this.orzo = su;   // orza un po' in raffica
      twa += clamp((-heel - 1) * (due ? .6 : 1.2), 0, 10) * D + clamp((1.9 - s.u) * 7, 0, 12) * D;                       // buco: poggia un po'
      if (g.piano || b.K.dueFili) { } else if (b.onPlane) twa += 6.5 * D; else if (this.plan) twa += 9 * D;                                      // per planare di bolina si poggia qualche grado; chi ha due fili plana sempre, e la sua rotta lo sa gia'
      twa += this.dAr; this.extra += twa;
      if (b.K.dueFili && kn > 13) { const q = Math.abs(s.TWA); if (q > 78 * D && this.salgo === undefined) this.salgo = q; if (this.salgo !== undefined) { this.salgo = Math.min(this.salgo, q + 12 * D) - 14 * D * dt * (1 - smooth(8, 17, heel)); if (this.salgo <= twa) this.salgo = undefined; else twa = this.salgo; } } else this.salgo = undefined; // dal lasco alla bolina ci si torna piano, e se la barca sbanda ci si ferma li' finche' e' di nuovo in piedi
    } else if (g.mode === 'lasco') {
      const gen = b.hoist > .5, ks = this.twsS / KN; twa = g.twa || (gen ? dnTWA(ks, this.P) + (this.dn0 || 0) * D : senza(this.P, ks, 140)); this.extra = -twa;
      if (gen && !g.twa && this.onda) { const O = this.uso.onda, t = this.onda === 'poggia' ? O.giu(ks) * D : O.su(ks) * D - (b.onPlane || ks < 7.9 || !this.ctl.aft || this.dopoT !== 'strambata' || this.manT > 25 ? 0 : clamp((this.ondaT - 8) * 1.2, 0, 8) * D); /* appena strambato: se dopo otto secondi la planata non riparte si orza ancora un poco, finche' riparte */ this.ondaA = this.ondaA === undefined ? Math.abs(s.TWA) : this.ondaA + clamp(t - this.ondaA, -13 * D * dt, 10 * D * dt); twa = this.ondaA; } else this.ondaA = undefined;
      if (gen || this.uso.ruota) { const R = this.uso.ruota || RUOTA; twa += (clamp((heel + R[6] * -s.p * (Math.sign(s.TWA) || 1) / D - R[0]) * R[1], 0, R[2]) - clamp((-heel - R[6] * -s.p * (Math.sign(s.TWA) || 1) / D - R[3]) * R[4], 0, R[5])) * D - (gen ? clamp((Math.abs(s.AWA) / D - 97) * .55, 0, this.uso.scalda ? lerp(this.uso.scalda[0], this.uso.scalda[1], smooth(14, 18, ks)) : 20) * D : 0); } // poggia se sbanda troppo, orza se l'apparente scappa a poppa
      if (gen && !this.onda && (b.onPlane || this.plan)) twa -= clamp((4.5 - s.u) * 9, 0, 11) * D;         // vicino alla soglia orza per restare in planata
      twa += this.dAr; this.twaB = twa; twa = clamp(twa + this.dW, 100 * D, 165 * D); this.extra += twa;
      if (this.garbo && !b.K.dueFili && !gen) twa = this.poggiata(twa, s, ks, heel, dt); else if (b.K.dueFili && !gen && ks > 13) { const q = Math.abs(s.TWA); if (this.scendo === undefined && q < twa - 15 * D) this.scendo = q; if (this.scendo !== undefined) { this.scendo = Math.min(this.scendo, q + 14 * D) + 26 * D * dt * (1 - smooth(1, 9, -heel)); if (this.scendo >= twa) this.scendo = undefined; else twa = this.scendo; } } else this.scendo = undefined; // girata la boa di bolina si poggia al passo con cui rientrano i pesi: chi poggia in un secondo coi due ancora fuori se la tira addosso sopravvento
    } else { twa = g.twa; if (b.K.dueFili && twa && !b.manca) { const q = Math.abs(s.TWA); if (this.rottaL === undefined || kn < 9) this.rottaL = q; this.rottaL += clamp(twa - this.rottaL, -14 * D * dt, 26 * D * dt); if (kn >= 9) twa = this.rottaL; } else if (this.garbo && twa && !b.manca) twa = this.poggiata(twa, s, kn, heel, dt); this.extra = -twa; if (twa > 100 * D && b.hoist > .5) twa += clamp((heel - 8) * 1.7, 0, 25) * D; else if (twa > 84 * D && (this.uso.ruota || g.largo && twa > ORZA * D)) twa = Math.min(twa + (clamp((heel - 6) * 2, 0, 28) - clamp((-heel - 3) * 2, 0, 20)) * D, Math.max(twa, 156 * D)); else twa -= clamp((heel - 12) * 1, 0, 14) * D; this.twaB = twa; twa += this.dW; this.extra += twa; } // extra: di quanto la rotta si scosta da quella chiesta (raffiche, onde): lo vuole sapere chi si scansa (js/scansa.js)
    // appena in piedi, col vento forte: prima un po' di velocita' al traverso, con le vele che sbattono, e poi si poggia. Chi poggia da fermo si prende tutto il vento addosso, e la prua va sotto
    if (g.mode !== 'libero') this.rottaL = undefined; if (g.mode !== 'bolina') this.salgo = undefined; if (g.mode !== 'lasco') this.scendo = undefined; if (g.mode === 'bolina') this.giuR = undefined; if (b.K.dueFili && b.capsizes > 0 && this.upT < 7 && kn > 17 && twa > 72 * D && Math.abs(s.TWA) < 118 * D) twa = 72 * D; if (g.hold) twa = 58 * D; if (b.cmd.farf) twa = 173 * D;
    const W = b.mare, grandi = W && this.lu > GRANDI && !g.hold; if (grandi) { const O = this.oce ||= new Oceano(), d = O.rotta(b, W, twa, side, dt, { min: Math.min(twa, upTWA(kn, this.P)) }); this.dO = (this.dO || 0) + clamp(d - (this.dO || 0), -32 * D * dt, 32 * D * dt); twa = clamp(twa + this.dO, Math.min(twa, upTWA(kn, this.P)), Math.max(twa, 167 * D)); } else this.dO = 0;
    let want = wrap(s.twd - side * twa);
    // cambio di lato richiesto dalla tattica: e' una manovra
    this.prima = Math.max(0, (this.prima || 0) - dt); if (side !== (Math.sign(s.TWA) || 1) && b.hoist > .03 && Math.abs(s.TWA) > 100 * D && kn > (this.uso.giuPrima ?? 99)) { this.prima = .5; want = wrap(s.twd - qui * twa); } // con vento il gennaker si ammaina prima di strambare, e si riissa di la'
    else if (b.K.dueFili && side !== qui && kn > 9 && this.manT < 5 && Math.abs(s.TWA) > 90 * D) want = wrap(s.twd - qui * twa); // appena strambato non si ristramba: prima la barca in mano
    else if (b.K.dueFili && side !== qui && Math.abs(s.TWA) < 100 * D && kn > 9 && (Math.abs(s.TWA) > 62 * D || heel > 17) && (this.stringeT || 0) < 4.5) { this.stringeT = (this.stringeT || 0) + dt; want = wrap(s.twd - qui * upTWA(kn, this.P)); } // chi arriva lanzato al traverso prima stringe il vento con la barca in piedi, poi vira
    else if (side !== (Math.sign(s.TWA) || 1) && this.manT > 1.5) {
      const up = Math.abs(s.TWA) < 100 * D && Math.abs(s.TWA) + (this.rottaL !== undefined && g.twa ? g.twa : twa) < 185 * D; this.man = { type: up ? 'virata' : 'strambata', ph: 0, t: 0, from: Math.sign(s.TWA) || 1 };
      this.say('timoniere', up ? 'Viro!' : 'Strambo!', 1); return;
    }
    if (side === qui) this.stringeT = 0;
    const e = wrap(want - s.psi) + this.nz.st * .008, kv = clamp(3.6 / Math.max(1, Math.abs(s.u)), .3, 2.0); // piu' si va forte, meno barra: la pala morde col quadrato della velocita'. Col minimo a 0,45 sopra i sedici nodi la barra era troppa e la barca serpeggiava: su acqua piatta 13-21 gradi al secondo di imbardata, con 0,3 meno di uno (test/randa.test.mjs)
    this.I = clamp(this.I + e * dt * .5, -.22, .22);
    const lim = heel > 22 && Math.abs(s.TWA) > 80 * D ? .5 : lerp((Math.abs(e) > .5 ? .38 : .26) * clamp(5 / Math.max(3, s.u), .4, 1), .5, grandi ? smooth(.22, .7, Math.abs(e)) : 0); // sta partendo all'orza: tutta la barra che c'e'
   
    const piena = b.K.dueFili && b.manca && Math.abs(s.u) < 1.8 ? .55 : lim, hr = -s.p * (Math.sign(s.TWA) || 1) / D, su = (Math.sign(s.TWA) || 1) * (Math.abs(s.TWA) > 70 * D ? smooth(9, 24, heel + .4 * hr) * smooth(2.5, 4, s.u) : 0); // chi orza forte sbanda verso fuori: se la barca va giu' si smette di accostare finche' torna piatta
    c.rud = this.morde(clamp((1.25 * e - .62 * s.r + this.I) * kv, su < 0 ? -piena * (1 + su) : -piena, su > 0 ? piena * (1 - su) : piena) * (s.u < -.15 ? -1 : 1), s); // piena: quasi fermi, da soli, con uno in acqua: tutta la barra che c'e'
  }
  // 360 di penalita': un giro solo, prima poggiando (la barca prende velocita'), strambata, poi orza e vira sull'abbrivio
  // Una barca stretta con tanta vela a girare tutta d'un colpo si corica: il giro si fa con una virata e una strambata come tutte le altre, dalla stessa parte, e fra l'una e l'altra la barca torna in piedi. Chi stringe il vento comincia dalla virata, chi scende dalla strambata
  giroDue(dt, s, heel) {
    const b = this.b, G = this.gG, g = this.goal, w = Math.sign(s.TWA) || 1, a = Math.abs(s.TWA) / D, che = G.cose[0], fermo = Math.abs(heel) < 13 && Math.abs(s.p) < 14 * D && this.manT > 1.2; G.t += dt; if (b.mode !== 'sail' || G.t > 50) { this.gG = null; return; } if (G.aspetta) return; g.hold = g.frena = false; g.side = w;
    if (che === 'virata') { g.mode = 'bolina'; g.twa = null; if (a < 62 && fermo && s.u > 2.2) { G.cose.shift(); this.man = { type: 'virata', ph: 0, t: 0, from: w }; } }
    else if (che) { g.mode = 'libero'; g.twa = 150 * D; if (a > 112 && fermo) { G.cose.shift(); this.man = { type: 'strambata', ph: 0, t: 0, from: w }; } }
    else { g.mode = 'libero'; g.twa = (G.a0 < 95 ? Math.max(G.a0 - 11, 36) : Math.min(G.a0 + 14, 150)) * D; } // si finisce un filo oltre la rotta da cui si e' partiti: il giro dev'essere intero
  }
  giro(dt, s, c, heel) {
    const b = this.b, m = this.man, w = Math.sign(s.TWA) || 1, a = Math.abs(s.TWA) / D; m.t += dt; if (!m.dir) m.dir = -w; m.a = (m.a || 0) + b.r * m.dir * dt; this.turning = a > 142 ? 'strambata' : a < 46 && s.r * w > .08 ? 'virata' : null;
    const u = Math.max(1.2, Math.abs(s.u)), rT = m.dir * lerp(34, 56, smooth(1.5, 4.5, s.u)) * (this.uso.gira ?? 1) * (a < 60 ? 1.15 : 1) * D, mx = lerp(.66, .34, smooth(3.2, 8, u)); c.rud = clamp(rT * 2.6 / u + .6 * (rT - s.r), -mx, mx) * (s.u < -.1 ? -1 : 1);
    if (m.a > 338 * D && a > 36 || m.t > 26) { this.goal.side = w; this.man = null; this.manT = 0; this.turning = null; this.I = 0; }
  }
  manoeuvre(dt, s, c, kn, heel) {
    const b = this.b, m = this.man, dirW = m.from, VT = this.come.virata; m.t += dt; // dirW: +1 vento da dritta
    const now = Math.sign(s.TWA) || 1, crossed = now !== m.from;
    if (m.type === 'virata') {
      if (m.ph === 0) { // chiama, il prodiere rientra, un filo di velocita'
        const e = wrap(s.twd - dirW * upTWA(kn, this.P) * 1.0 - s.psi); c.rud = clamp((1.1 * e - .6 * s.r) * 1.1, -.2, .2);
        if (m.t > .6 * (this.voce ?? .5) && (b.trap < VT.via && b.trapH < VT.via || m.t > 1.7)) { m.ph = 1; m.t = 0; }
      } else if (m.ph === 1) {
        c.rud = dirW * lerp(.12, VT.tk * (this.tk ?? .64) / .64, clamp(m.t / VT.ts, 0, 1)); // vento da dritta: accosta a dritta
        if (crossed && Math.abs(s.TWA) > 24 * D) { m.ph = 2; m.t = 0; this.I = 0; }
        if (m.t > 5.5) { m.ph = 3; m.t = 0; }                  // rimasto in prua al vento
      } else if (m.ph === 2) {
        const w = wrap(s.twd + dirW * (upTWA(kn, this.P) + VT.ang * D) - s.psi); c.rud = clamp((1.3 * w - .75 * s.r) * 1.3, -.6, .6);
        if (m.t > 1.0 && Math.abs(w) < .2) { this.goal.side = -m.from; this.man = null; this.manT = 0; } else if (m.t > 6) { this.goal.side = now; this.man = null; this.manT = 0; }
      } else { // indietro: timone alla rovescia finche' la prua non cade
        const to = crossed ? -dirW : dirW; c.rud = (b.u < -.05 ? 1 : -1) * to * .5;
        if (Math.abs(s.TWA) > 42 * D) { this.goal.side = now; this.man = null; this.manT = 0; }
      }
    } else {
      // e: gradi che mancano alla poppa, sopra zero dalla parte vecchia. r: quanto in fretta si gira, gradi al secondo verso la strambata
      const M = this.come.strambata, e = wrap(Math.PI - s.TWA * dirW) / D, u = Math.max(1.3, Math.abs(s.u)), mx = clamp(1.5 / u, .16, .42), gira = r => { const R = -dirW * r * D; c.rud = this.morde(clamp(R * 2.4 / u + M.kr * (R - s.r), -mx, mx), s); };
      const tv = m.t - Math.max(0, (this.voce ?? .5) - .5); if (m.ph === 0) { // chi e' lento comincia dopo. Si poggia piano, al passo con cui rientrano i pesi: chi poggia con la gente ancora fuori se la tira addosso sopravvento
        gira(M.r0 * (tv > 0 ? clamp(tv / .4, .3, 1) : 0) + (heel < -2 ? Math.max(-20, M.kn * (heel + 2)) : heel > 4 ? Math.min(8, M.kh * (heel - 4)) : 0)); if (e < M.via || m.t > (b.K.dueFili ? 14 : 7)) { m.ph = 1; m.t = 0; } }
      else if (m.ph === 1) { // si attraversa la poppa girando sempre uguale, il boma passa
        if (!crossed && heel > 27) { this.goal.side = m.from; this.man = null; this.manT = 0; return; } // si sta coricando prima che il boma passi: niente strambata, prima la barca in piedi
        gira(e > -M.oltre ? M.r1 : clamp(M.ke * (e + M.oltre + 4), -10, M.r1));
        if (crossed && Math.sign(b.boom) === dirW && Math.abs(b.boom) > .25) { m.ph = 2; m.t = 0; } if (m.t > 5) { m.ph = 2; m.t = 0; } }
      else { // di la' si orza quel che serve a riempire le vele e a ripartire
        if (b.K.dueFili && heel > 12) { const R = dirW * clamp((heel - 12) * 1.6, 0, 26) * D, x = clamp(3 / u, .3, .5); c.rud = this.morde(clamp(R * 2.4 / u + .35 * (R - s.r), -x, x), s); } else /* sbanda gia' e tira la prua al vento: prima si poggia, tutta la barra che serve */ gira(clamp(M.ke * (e + M.esce) - M.kh * clamp(-heel - 9, 0, 12), -14, M.r2 * (b.K.dueFili ? 1 - smooth(3, 11, heel - (b.hoist > .3 ? .3 : 0) * s.p * now / D) : 1))); if (m.t > .8 && Math.abs(e + M.esce) < 10 || m.t > 4 || b.K.dueFili && m.t > .4 && (heel < -4 || e < -18 && heel < 10 && Math.abs(s.r) < .35)) { this.goal.side = -m.from; this.man = null; this.manT = 0; this.I = 0; } }
    }
    if (s.u < 0 && m.ph === 1) c.rud *= -1;
  }

  // un corpo parte e si ferma, non scatta: a ogni passo, con la velocita' e l'accelerazione di una persona. Y e X: dove vanno prodiere e timoniere, metri a dritta
  // Il comando dice dove si vuole arrivare ogni volta che si puo': chi guarda la barca da un'altra pagina la muove con quello, fra un messaggio e l'altro
  porta(dt) {
    const b = this.b, P = this.P, c = b.cmd, C = this.corpi, va = (v, ora, dove, m) => v + clamp(clamp((dove - ora) * 7, -m, m) - v, -9 * dt, 9 * dt);
    if (this.ctl.crewY) { if (b.trapPhase === 'in' && !c.trap) { C.vc = va(C.vc, b.crewY, C.Y, P.vBody); c.crewY = Math.abs(C.vc) > P.vBody - .05 && C.vc * (C.Y - b.crewY) > 0 ? C.Y : b.crewY + C.vc * dt; } else C.vc = 0; }
    if (this.ctl.helmY) { let X = C.X; if (b.K.dueFili) { const T = P.dentroH, y = Math.abs(X), l = Math.sign(X) || 1, fuori = y > T + .04 && b.helmY * l > b.K.agganciaH; c.trapH = fuori; if (fuori || b.trapPhaseH !== 'in') { if (fuori) c.trapExtH = clamp((y - T) / (P.yTrapH - T), Math.max(.12, b.trapH), 1); C.vh = 0; c.vH = 0; c.helmY = T * (Math.sign(b.helmY) || 1); return; } X = l * Math.min(y, T); } // al filo ci va da seduto sul bordo; e finche' e' appeso prima rientra
      C.vh = va(C.vh, b.helmY, X, P.vHelm ?? 1.6); const avanti = C.vh * (X - b.helmY) > 0; c.vH = avanti ? Math.max(.01, Math.abs(C.vh)) : 0; c.helmY = avanti ? X : b.helmY + C.vh * dt; }
  }
  // il timoniere al suo posto, y metri sopravvento: seduto fin dove c'e' da sedersi; piu' in la', dove ha un filo anche lui, al trapezio
  siediH(c, y, w) { const b = this.b, P = this.P; if (!b.K.dueFili) { c.helmY = y * w; return; } const T = P.dentroH, fuori = y > T + .04; c.trapH = fuori && !(b.helmY * w < 0) && !this.noTrapH; c.helmY = Math.min(y, T) * w; if (fuori) c.trapExtH = clamp((y - T) / (P.yTrapH - T), .12, 1); }
  // Il prodiere a rotta dritta: si mette dove serve in media e ci resta. Provato: con chi segue piano la media si va forte uguale e ci si muove da un terzo a un quinto; in poppa chi rincorre il rollio non serve a niente.
  // Solo se la barca sta andando (fuori: gradi dall'assetto giusto, piu' quelli che sta per fare) ci si sposta subito. piano: da 0 a 1, quanto si puo' star fermi
  siedi(dt, cw, fuori, ora, piano, min, cade) {
    const K = this.FE, S = this.s, G = this.b.hoist > .3, U = !this.ctl.rud, W = this.b.mare, g = W ? smooth(0, .3, this.lu) : 0, q0 = K.svelto, via = lerp(G && !U ? lerp(K.viaG, K.via, this.forte) : K.via, K.viaP, piano), corre = smooth(via, via + 8, fuori), t = lerp(lerp(this.su ? K.tB : G ? lerp(U ? K.tU : K.tG, K.tF, this.forte) : K.t, K.tP, piano), q0, this.pronto);
    const m = this.cwF = this.cwF === undefined ? cw : this.cwF + (cw - this.cwF) * Math.min(1, dt / lerp(cw > this.cwF ? Math.min(t, lerp(G ? K.fG : K.fS, t, piano)) : t, q0, corre)), l = this.cwL = this.cwL === undefined || ora === null ? cw : this.cwL + (cw - this.cwL) * dt / Math.max(t, K.tL); if (ora === null) return m; if (ora < min) { this.cwF = Math.max(m, min); return this.cwF; }
    if (m * ora < 0 && fuori < K.grave * (1 - .5 * this.forte) * (1 - this.pronto) && (l * ora > 0 || Math.abs(l) < K.lato * S)) return .04 * Math.sign(ora); // si passa dall'altra parte solo se serve davvero e da un po', non per un'oscillazione
    const b = lerp(K.b, .05, g) * S * (1 - corre) * (1 - .3 * this.pronto); if (G && !this.goal.hold && cade > -K.cadeG) { const q = Math.max(m, K.sopravG * S); return Math.abs(q - ora) < b && ora > K.sopravG * S - .05 ? ora : q; } // col gennaker il prodiere sta sopravvento: e' una scelta, non una conseguenza. Di la' ci va solo se la barca cade davvero
    return Math.abs(m - ora) < b ? ora : m;
  }
  // --- il passaggio ---------------------------------------------------------
  // Finche' dura la manovra i corpi non inseguono lo sbandamento: seguono la prua. q va da 0 (dalla parte vecchia) a 1 (appena di la') e va solo avanti; se la barca pende lo si anticipa o lo si ritarda.
  // Poi per qualche secondo (dopo) si va fuori man mano che le vele tirano, e solo verso fuori. Restituisce null quando non c'e' nessun passaggio in corso
  passa(dt, s, alte) {
    const b = this.b, P = this.P, k = this.k, w = Math.sign(s.TWA) || 1, F = this.fermi, m = this.man, C = this.corpi; let Q = this.pas; if (alte && !this.ctl.rud) { this.pas = null; this.dopo = 0; return null; }
    if (!Q) {
      const a = Math.abs(s.TWA) / D, v = s.r * w / D; let tipo = m && m.type !== 'giro' ? m.type : null, da = m && tipo ? m.from : w; if (tipo && m.pas) tipo = null;
      else if (!tipo && (!this.ctl.rud || m)) { // timone a una persona, o giro di penalita': la manovra la si legge dalla barca. La virata un secondo prima, dalla prua; la strambata quando la poppa e' passata e il boma sta per venire, perche' fino ad allora si puo' ancora tornare indietro
        const wB = -Math.sign(b.boom) || w; this.vira = v > 7 && a < 41 && a - v < 4 ? (this.vira || 0) + dt : 0; if (this.vira > (this.ctl.rud ? 0 : SUA.vera) || !this.ctl.rud && a < 14 && v > 4) tipo = 'virata'; else if (this.ctl.rud ? v < -6 && a > 140 && 180 - a + v * .8 < 4 : wB !== w && a > 135 && Math.abs(b.boom) > .1) { tipo = 'strambata'; if (!this.ctl.rud) da = wB; } }
      if (this.alto > 0) { this.alto -= dt; tipo = null; }
      if (!tipo) { const q = Math.min(1, dt / 2.5); F[0] += (b.crewY * w - F[0]) * q; F[1] += (b.helmY * w - F[1]) * q; F[2] += ((b.crewPos * b.abC + b.helmPos * b.abH) * w - F[2]) * q; return null; }
      const M = this.come[tipo], S = this.s, L = clamp(F[2] * M.resta, .3 * this.t, 1.7 * this.t), c0 = b.crewY * da, h0 = b.helmY * da, prua = b.aftC < -1.02; if (m) m.pas = true; if (this.dopo <= 0) C.vc = C.vh = 0; this.dopo = 0;
      Q = this.pas = { tipo, w: da, q: 0, t: 0, e: 0, v: 0, su: 0, via: 0, c0, h0, S0: F[2], fuori: b.trap > .05 || b.trapH > .05, c1: F[0] < .12 * S && tipo === 'strambata' && !prua ? clamp(c0, -.5 * S, -.12 * S) : prua || F[0] < .12 * S ? -F[0] : -clamp(L * .55, .2 * S, P.dentro), h1: tipo === 'virata' && F[0] < .12 * S ? -clamp(F[1], -.3 * S, P.yCinghie) : -clamp(L * .45, .12 * S, P.yCinghie), prua }; Q.C1 = Q.c1; Q.H1 = Q.h1; // in poppa chi e' gia' seduto sottovento si ritrova sopravvento: resta li' e passa il timoniere
    }
    const M = this.come[Q.tipo], V = Q.tipo === 'virata', e = Q.e = (V ? wrap(s.TWA) * Q.w : wrap(Math.PI - s.TWA * Q.w)) / D, v = Q.v = (V ? 1 : -1) * s.r * Q.w / D; Q.t += dt; // e: gradi che mancano, v: gradi al secondo con cui ci si arriva
    const pende = -s.phi * Q.w / D, cresce = -s.p * Q.w / D, io = this.ctl.rud || V, da = io ? M.da : 6, fin = io ? M.a : -2, vuole = clamp((da - (e - v * k.delay) - M.h * pende - M.p * cresce) / (da + fin), 0, 1); Q.q = Math.max(Q.q, Math.min(vuole, Q.q + dt / M.min)); // pende sopra zero: verso il vecchio sottovento
    if (pende + .3 * cresce > 27 && e > -12 || pende + .3 * cresce < -32) { this.pas = null; this.dopo = 0; this.alto = 1.2; this.cwF = b.crewPos * w; return null; } // non e' piu' una manovra, la barca sta andando giu': tutti dalla parte alta
    if (b.K.dueFili && !V && e < -8 && pende + .35 * cresce > 13) { this.pas = null; this.dopoT = Q.tipo; this.dopo = 0; this.alto = .3; this.lato = Q.c1 < 0 ? 1 : -1; this.leva = -Q.c1 - Q.h1; this.cwF = b.crewPos * w; this.cwL = undefined; return null; } // la poppa e' passata, le vele non tirano ancora e la barca cade addosso a chi e' gia' arrivato di la': non si aspetta la fine della manovra, si torna dentro
    // ci si ripensa: la prua torna indietro. Chi non e' ancora passato resta dov'e'; chi e' gia' passato torna, e quello e' un altro passaggio
    Q.via = e > (V ? 14 : 5) && v < 2 && !(m && m.type === Q.tipo) ? Q.via + dt : 0; if (Q.via > (V ? .5 : .15)) { this.pas = null; if (Q.q > .4) { this.dopo = 0; this.lato = 0; } return null; }
    if (alte && V && Q.q < .99) { Q.ferma = Math.abs(v) < 15 && Q.t > 1 ? (Q.ferma || 0) + dt : 0; if (Q.ferma > .7) { this.pas = null; this.dopo = this.lato = 0; this.alto = .5; this.cwF = b.crewPos * w; return null; } } // dietro una cresta il vento sparisce e la barca resta li', con la prua nel vento: il passaggio e' finito, si torna a seguire lo sbandamento
    if (V && !this.ctl.rud && !Q.prua && Q.q < .99) { const l = lerp(.35, 1, smooth(SUA.u0, SUA.u1, Math.abs(s.u))); Q.c1 = -Math.max(Math.min(.2 * this.s, -Q.C1), -Q.C1 * l); Q.h1 = -Math.max(Math.min(.12 * this.s, -Q.H1), -Q.H1 * l); } // una persona ha virato piano e la barca e' quasi ferma: di la' le vele tirano poco, ci si ferma piu' dentro
    C.Y = lerp(Q.c0, Q.c1, Q.prua || Q.c0 < .1 ? smooth(.5, 1, Q.q) : smooth(0, M.pro, Q.q)) * Q.w; C.X = lerp(Q.h0, Q.h1, smooth(M.tim, 1, Q.q)) * Q.w;
    // il boma e' passato e la barca pende gia' dalla parte nuova: si va fuori adesso, non a strambata finita
    if (b.K.dueFili && !V && e < (pende < -6 ? 28 : 6)) { const x = clamp((-pende - 3) * .1 - cresce * .04, 0, 1.4); C.Y -= .5 * x * Q.w; C.X -= .5 * x * Q.w; C.Y = clamp(C.Y, -P.dentro, P.dentro); C.X = clamp(C.X, -P.dentroH, P.dentroH); } if (this.ctl.crewY) b.cmd.trap = false; if (this.ctl.helmY) b.cmd.trapH = false;
    // appena di la': da qui in poi si va solo verso fuori
    Q.su = Q.q >= .99 && e < -8 ? Q.su + dt : 0; if (Q.su > .06) { this.pas = null; this.dopoT = Q.tipo; this.dopo = this.ctl.rud ? 6 : 4; this.basso = false; this.lato = Q.c1 < 0 ? 1 : -1; this.leva = -Q.c1 - Q.h1; this.trapT = Q.fuori ? .9 : 0; this.outT = this.inT = 0; F[0] = -Q.c1; F[1] = -Q.h1; F[2] = Q.S0; this.cwF = this.cwL = undefined; this.hF = -Q.h1; if (alte) { this.dopo = 0; this.trapT = 9; } return null; }
    return Q;
  }
  // --- pesi ---------------------------------------------------------------
  // Il timoniere resta al suo posto; lo cambia solo se il prodiere, arrivato a fondo corsa, glielo chiede.
  posto(dt, nd, cNow, kn, cross, heel) {
    const S = this.s, T = this.t; kn *= this.vq; // kn: il vento che caricherebbe uguale un 29er
    this.ndF = this.ndF === undefined || cross ? nd : this.ndF + (nd - this.ndF) * dt / 2.2; const x = Math.abs(this.b.TWA); this.aF = this.aF === undefined ? x : this.aF + (x - this.aF) * dt / 3; const inP = this.sua ? (kn < 10 ? 0 : kn < 15 ? 1 : 2) : kn < (x > 150 * D ? 12.5 : 10) ? 0 : 1, giu0 = this.poppa || this.sua; if (this.seat === null) this.seat = giu0 ? inP : this.goal.hold || nd < .7 * S ? 0 : kn < 6.5 ? 1 : 2; this.seatT += dt; if (cross) { this.outS = this.innS = 0; this.fretta = 0; this.sos = null; return; }
    const b = this.b, P = this.P, POSTI = this.posti, h = POSTI[this.seat], cMax = b.abC < .5 ? 0 : b.trap > .3 || this.trapWant ? P.yTrap : P.dentro, gen = b.hoist > .3, scelto = !this.ctl.rud && (gen || this.sua && kn > 9.5 && this.aF < 130 * D) && !this.goal.hold, nom = this.goal.hold ? 0 : kn < 6 ? 0 : kn < (gen ? 10 : 8.5) ? 1 : 2, su = (cNow > cMax - .16 * S && nd - h > cMax + .10 * S) || (!scelto && this.seat < nom && this.ndF - h > (gen ? this.FE.ks : .2) * S), giu = !scelto && (cNow < -.20 * S && nd - h < -.30 * S && !(giu0 && this.seat <= Math.max(1, inP)) || gen && this.seat === 2 && this.ndF - h < this.FE.kg * S) || (this.seat === 3 && cNow < .95 * S && nd < POSTI[2] + .95 * S);
    this.fretta = Math.max(0, (this.fretta || 0) - dt); const muovi = (n, u) => { this.seat = n; this.seatT = 0; this.outS = this.innS = 0; if (u) this.fretta = 1.2; };
    if (b.K.dueFili) { const via = this.seat === 3 && (nd < h - .3 * S || gen && nd < h + .25 * S && heel < -1.5); this.giuT = via ? (this.giuT || 0) + dt : 0; if (this.giuT > .1) { this.giuT = 0; muovi(2, true); return; } } // appeso non ci si resta se non c'e' piu' niente da tenere: con la prua che si ferma il vento apparente gira a poppa, e in un secondo i due si tirano addosso la barca
    // la barca gli sta cadendo addosso, o sta per partire sottovento: si sposta subito, senza aspettare la chiamata
    if (this.seat > 0 && nd - h < -.62 * S && (gen ? heel < -11 && cNow < (heel < -17 ? .6 : -.3) * S : giu0 ? heel < -this.FE.tim : heel < -5 || cNow < -.45 * S)) { this.urg = (this.urg || 0) + dt; if (this.urg > this.k.tardi[3]) { let n = this.seat - 1; while (n > 0 && nd - POSTI[n] < -.35 * S) n--; muovi(n, true); } return; }
    if (this.sos !== null && heel < 16) { this.seat = this.sos; this.sos = null; this.seatT = 2; this.fretta = 1; return; } // la barca torna su: il timoniere rientra subito dov'era, altrimenti cade dall'altra parte
    if (giu0 && !scelto && (this.seat < inP && heel > -7 || this.seat > inP && this.seatT > 2.5 && Math.abs(heel) < 8)) { muovi(inP, this.seat < inP); return; } // in poppa: al centro con poca aria, se no un passo sopravvento. Ci torna appena la barca smette di cadergli addosso
    // timone a una persona: il posto si sceglie perche' il prodiere lavori sempre dalla stessa parte. Quando tira poco, senza gennaker, sta sopravvento il timoniere e sottovento il prodiere; se no il timoniere sta dentro e il peso lo porta fuori il prodiere
    if (scelto) { const t = this.ndF; this.basso = !gen && t < (this.basso ? .6 : .15) * T; const f = gen ? smooth(12, 16, kn) : 0, v = gen && t > (this.seat === 3 ? 1.9 : 2.3) * T ? 3 : this.basso || t > (lerp(1.45, SUA.s2, f) - (h > .7 * S ? .25 : 0)) * T ? 2 : t > (lerp(1.05, SUA.s1, f) - (h > .3 * S ? .2 : 0)) * T ? 1 : 0; this.voT = v === this.seat || Math.abs(heel) > 12 ? 0 : (this.voT || 0) + dt; if (this.voT > .8 && this.seatT > 2) { this.voT = 0; muovi(v, false); return; } }
    if (this.seat < 3 && heel > 23 && -b.vsb * b.windSide / D > 3 && nd > h + .35 * S) { this.sos = this.seat; muovi(3, true); return; }
    if (this.seat < 3 && nd - h > cMax + .45 * S && heel > 15) { this.urg = (this.urg || 0) + dt; if (this.urg > .3) muovi(this.seat + 1, true); return; } this.urg = 0;
    this.outS = clamp(this.outS + (su ? dt : -1.5 * dt), 0, 3); this.innS = clamp(this.innS + (giu ? dt : -1.5 * dt), 0, 5); if (this.seatT < 3.5 || this.man) return;
    if (this.outS > 1.3 && this.seat < 3) muovi(this.seat + 1, false);
    else if (this.innS > (this.seat === 3 ? 3 : 1.6) && this.seat > 0) muovi(this.seat - 1, false);
  }
  bodies(dt, s, c) {
    const S = this.s, T = this.t, ge = this.ge, b = this.b, P = this.P, k = this.k, kn = this.twsF / KN * this.vq, m = P.mMan * G, w = Math.sign(s.TWA) || 1, gen = b.hoist > .3;
    const alte = !!b.mare && this.lu > ALTE, U = !this.ctl.rud, Q = this.passa(dt, s, alte), cross = !!Q; let tgt = gen ? 3 : lerp(6.5, 4, smooth(3.5, 7, kn)); this.dopo = Math.max(0, this.dopo - dt);
    this.gira = Math.max((this.gira || 0) - (U ? .07 : .35) * dt, Math.abs(s.r)); this.pronto = cross ? 0 : Math.max(U ? smooth(this.FE.u0, this.FE.u1, this.gira) : smooth(this.FE.r0, this.FE.r1, this.gira), b.mare ? smooth(0, .3, this.lu) : 0); // pronto: la barca gira in fretta, l'onda e' grande, o chi timona e' una persona che non tiene la rotta: non e' il momento di star fermi
    const run = !gen && !cross && Math.abs(s.TWA) > 112 * D, vivo = U && gen && !cross ? smooth(SUA.d0, SUA.d1, Math.abs(s.phi * w / D + tgt) + .35 * Math.abs(s.p) / D) : 1; // vivo: con una persona al timone sotto gennaker, quanto la barca sta dondolando davvero
    if (U && gen) this.pronto *= vivo; else if (U && run) this.pronto = Math.max(this.pronto, smooth(9, 12, kn)); if (!cross && this.dopo <= 0) { this.runT = run && this.pronto < .5 ? (this.runT || 0) + dt : 0; this.runU = run ? (this.runU || 0) + dt : 0; } /* chi stramba in poppa resta in poppa */ this.poppa = run && this.runT > 5; this.sua = U && run && !this.poppa && this.runU > 9; // poppa: senza gennaker, a rotta dritta da cinque secondi. sua: lo stesso, ma timona una persona e c'e' vento, si sta attenti
    if (this.sbT != null) tgt = this.sbT; const dentro = this.poppa ? smooth(.75, .45, Math.abs(b.boom) / Math.max(.3, b.mainLim)) : 0; if (this.poppa) tgt = lerp(tgt, 0, smooth(10, 16, kn)) + 5 * dentro; const muove = alte && U && !cross && (this.turning === 'virata' || this.turning === 'strambata'); if (cross || muove) tgt = 0; else if (this.sfo > .3) tgt -= 5 * this.sfo; // muove: fra onde giganti la prua di una persona va e viene nel vento a ogni cresta, e nessuno sa se e' una virata: il peso segue la barca, un poco in anticipo. dentro: il boma non esce da solo, lo fa cadere fuori la barca che pende un poco sottovento
    const pt = -w * tgt * D, hull = b.K.tiene(pt);
    // Di bolina si decide dai nodi che si sentono in faccia: pesi fuori per la potenza disponibile, la randa rifinisce. Fermi con la prua al vento le vele sbattono e di potenza non ce n'e'.
    // Alle portanti si segue lo sbandamento che c'e'.
    // Se la barca sta poggiando si guarda gia' dove sara' fra otto decimi: chi resta fuori mentre la vela si scarica la tira giu' sopravvento. Fra onde alte no: li' la prua scende e risale a ogni onda, e la vela con lei
    const scende = gen && !cross && !(alte && !U) ? clamp(-s.r * w - .12, 0, .5) * .8 / D * smooth(122, 142, Math.abs(s.TWA) / D) : 0, vele = this.kF * clamp(1 - this.FE.sc * scende, .15, 1), via = cross || gen || Math.abs(s.TWA) < 50 * D ? 0 : clamp(-s.r * w - .12, 0, 1) * .8, upw = Math.abs(s.TWA) + via < 100 * D && !gen, q = .5 * 1.225 * s.AWS * s.AWS, aw = Math.min(Math.PI, Math.abs(s.AWA) + via), ca = Math.cos(aw) + .3 * Math.sin(aw);
    let pot = upw ? q * 46 * this.pv * Math.max(0, ca) / m * (cross ? 1 : lerp(smooth(12, 32, Math.abs(s.TWA) / D), 1, smooth(1, 1.8, s.u))) - .5 * T : -(vele * w) / m - .3 * T; const raw = pot; pot = clamp(pot, -.6 * T, 2.9 * T);
    { const v = upw ? clamp((raw - 2.75 * T) / T, 0, 3) : 0; this.overF = (this.overF || 0) + (v - (this.overF || 0)) * Math.min(1, dt / .5); this.overS = (this.overS ?? v) + (v - (this.overS ?? v)) * dt / 9; this.over = this.base ? Math.max(0, this.overF - this.overS) : this.overF; } // forza che i due non possono tenere. Quella di sempre la conta gia' il giudizio, qui resta il colpo della raffica
    this.pot = this.pot === undefined ? pot : this.pot + (pot - this.pot) * Math.min(1, dt / (.35 * lerp(k.slow || 1, .6, b.mare ? this.lu : 0))); const heel = -s.phi * w / D;
    let Y = upw && !this.goal.hold ? w * Math.min(this.pot, -(vele + hull) * w / m + lerp(1.85, .35, Math.max(smooth(7, 20, Math.abs(heel - tgt) + .45 * Math.abs(s.p) / D), this.mosso * smooth(62, 84, Math.abs(s.TWA) / D))) * T) : -(vele + hull) / m;
    if (muove) { const v = this.turning === 'virata', a = wrap(s.TWA - s.r * ((v ? .42 : .35) + k.delay)), K = Math.sign(a) !== w || v && Math.abs(a) < 5 * D ? w * (v ? lerp(150, 420, clamp((kn - 5) / 9, 0, 1)) : 260) * this.mq : this.kF * (v ? .6 : 1); Y = clamp(-(K + hull) / m, -1.7 * T, 1.7 * T); }
    this.su = upw; this.forte = gen ? smooth(14, 18, kn) : 0; const calmi = 1 - this.pronto, piano = calmi * (b.K.dueFili && run ? 0 : run ? (this.poppa ? smooth(this.FE.c1 * T, this.FE.c0 * T, this.ndF ?? 0) : 0) : gen ? smooth(this.FE.g1, this.FE.g0, kn) : 0), va = piano ? 1 - piano * (1 - smooth(this.FE.viaP, this.FE.viaP + 8, Math.abs(heel - tgt) + this.FE.pP * Math.abs(s.p) / D)) : lerp(.2, 1, vivo); // piano: quanto si puo' star fermi. va: quanto si insegue il rollio, solo se la barca sta andando davvero
    if (run) Y = w * clamp(Y * w, (this.poppa ? lerp(this.FE.sotto, this.FE.sopra, smooth(7, 19, kn)) - .25 * dentro : -.7) * T, (this.poppa ? 1.6 : .9) * T) - k.gain * va * (.9 * (s.phi - pt) + 1.15 * s.p) * (this.uso.corre ?? ge) - this.nz.h * .02; else
    { const f = gen && !cross ? 1 - (this.uso.kr ?? this.kr ?? .6) * smooth(.30, .85, this.oscilla) : 1; Y -= va * k.gain * ((heel < -2 ? 3.4 : 2.1) * (this.kp ?? lerp(.5, .15, this.mosso)) * f * (s.phi - pt) + (this.uso.kd ?? this.kd ?? lerp(2, 1.5, this.mosso)) * (.4 + .6 * f) * s.p) * ge - this.nz.h * .02; } // se dondola forte chi corre da un lato all'altro arriva sempre tardi e peggiora: si sta fermi e la barca si calma
    if (cross) this.lvl *= 1 - dt; else { const q = lerp(run ? .6 - .5 * smooth(10, 24, Math.abs(heel)) : .6, this.FE.lvl * (1 - .8 * smooth(10, 24, Math.abs(heel))), piano); this.lvl = clamp(this.lvl - (s.phi - pt) * dt * lerp(.7, this.FE.lv, piano), -q, q); } Y += this.lvl * T;
    if (!cross && !upw && Math.abs(heel) > 18) Y += w * clamp((heel - 18 * Math.sign(heel)) * .05, -1.2, 1.6) * T; // qui non e' piu' un'onda, sta andando: pesi dall'altra parte
    if ((this.goal.hold || (this.goal.frena && !gen)) && this.ctl.rud && !cross) Y = w * Math.max(-.25 * T, Math.min(Y * w, Math.max(.3 * T, (b.helmPos * b.abH + b.crewPos * b.abC) * w - .75 * T))); // si aspetta: i pesi rientrano per primi, la randa si lascia andare dopo
    // In cresta a un'onda gigante il vento sparisce e lo scafo sta su da solo: ci si siede in mezzo e ci si muove poco. Chi rincorre ogni dondolio lo fa crescere
    const calma = b.mare && this.lu > 0 && !cross ? this.lu * smooth(9, 5, s.AWS / KN) : 0; if (calma > 0) { const l = (.6 + .03 * Math.max(0, Math.abs(heel) - 20)) * T; Y = lerp(Y, clamp(Y, -l, l), calma); }
    // Due fili, di bolina: prima i pesi, poi la randa. Appena le vele chiedono tutto quello che i due possono tenere si sta fuori tutti e due, e ci si resta: in un buco si piegano le gambe, non si rientra. A tenerla dritta pensa la scotta (trims)
    { const Z = this.uso.fuori, f0 = this.m.o.forza ?? 0, F = this.fzF = (this.fzF ?? f0) + (f0 - (this.fzF ?? f0)) * Math.min(1, dt / 1.5); this.tutti = !!Z && this.ctl.main && upw && !cross && !this.goal.hold && !this.goal.frena && !b.manca && Math.abs(s.TWA) < 80 * D && s.u > 1.4 && !(b.capsizes > 0 && this.upT < 6) && F > (this.tutti ? .8 : .93) && heel > (this.tutti ? -9 : -3) && heel < (this.tutti ? 26 : 18); if (this.tutti) { Y = w * (P.yTrapH + P.yTrap - clamp(Math.max(0, Z[0] - heel) * Z[1] + Math.max(0, s.p * w / D - Z[2]) * Z[3], 0, Z[4])); if (this.dopoT === 'virata' && heel > -6) this.dopo = 0; } }
    // chi timona e' una persona: a quell'andatura, dove sara' la prua fra poco, la vela regge solo questi pesi. Chi e' piu' fuori rientra subito, prima che la barca cominci a cadere
    this.rientro = 0; let tieni = 9; if (U && !cross && upw && !gen && !alte && Math.abs(s.TWA) < 40 * D) { const x = Math.abs(s.TWA) / D - Math.max(0, s.r * w / D) * SUA.gb; tieni = (regge(x, SUA.prua) + .15 * Math.max(0, heel - 3)) * T; this.rientro = smooth(.15 * T, .5 * T, (b.helmPos + b.crewPos) * w - tieni); Y = w * Math.min(Y * w, tieni); } // con la prua quasi nel vento le vele sbattono e la barca e' quasi ferma
    if (U && !cross && !upw && !alte) { const v = Math.max(0, -s.r * w / D, -b.rud * w / D * .27 * Math.abs(s.u)), x = Math.abs(s.TWA) / D + v * SUA.guarda, q14 = smooth(14, 17, kn); tieni = ((gen ? regge(x, this.uso.pesi || SUA.pesi) + SUA.forte * smooth(15, 20, kn) : lerp(3, .5, smooth(140, 156, x) * smooth(6, 12, v))) + lerp(.1, SUA.kh, q14) * Math.max(0, heel - lerp(10, SUA.h0, q14))) * T; // se la barca pende sottovento il carico c'e', e si puo' stare fuori
      this.rientro = smooth(.15 * T, .5 * T, (b.helmPos + b.crewPos) * w - tieni); Y = w * Math.min(Y * w, tieni); }
    const inPiedi = b.K.dueFili && !cross && b.capsizes > 0 && this.upT < 6; this.agiT = b.K.dueFili && !cross && (Math.abs(heel) > 13 || Math.abs(s.p) > 18 * D) ? 1.2 : Math.max(0, (this.agiT || 0) - dt); const due = inPiedi || this.tutti || this.agiT > 0 || b.K.dueFili && !upw && !cross && (gen || !this.goal.hold); if (inPiedi) Y = w * lerp(clamp(.055 * heel - .04 * s.p * w / D, -2.2, 2.8), Y * w, smooth(3.5, 6, this.upT)); // appena raddrizzata la barca viene su di slancio e senza vele che tirano cadrebbe dall'altra parte: per qualche secondo i due la fermano coi piedi, guardando solo quanto e come sbanda. agiT: quando la barca dondola forte si muovono insieme anche di bolina, senza aspettare che uno chiami l'altro
    if (due) { this.accF = (this.accF || 0) + (b.acc - (this.accF || 0)) * Math.min(1, dt / .08); this.colpo = this.accF < -2.6 ? .9 : Math.max(0, (this.colpo || 0) - dt); if (this.colpo > 0 && heel < 14 && !this.tutti) Y = w * Math.min(Y * w, .55 * S); } else this.colpo = 0; // la prua tocca e la barca si ferma: il vento apparente salta a poppa e il gennaker si svuota. Lo si sente nelle gambe prima di vederlo, e ci si accuccia tutti e due
    if (b.K.dueFili) { this.mS = this.mS === undefined ? b.sMain : this.mS + (b.sMain - this.mS) * dt / .8; if (upw && !cross && !(this.tutti && this.ctl.main) && this.mS - b.sMain > .1) Y -= w * clamp((this.mS - b.sMain - .1) * 9, 0, 3.2); } // la scotta che scappa si vede e si sente prima che la barca cada: chi e' appeso piega subito le gambe
    if (b.K.dueFili && !cross && Math.abs(heel) > 11) Y += w * clamp((heel - 11 * Math.sign(heel)) * .09, -3.2, 3.2); // oltre una decina di gradi non si bilancia piu' quello che tirano le vele in quel momento: si va dalla parte alta e basta
    if (this.uso.torna && !cross && !upw && !inPiedi) { const v = s.p * w / D - this.uso.torna[0]; if (v > 0) Y -= w * clamp(v * this.uso.torna[1], 0, 2.4); } // la barca che torna in piedi di slancio coi due ancora fuori cade dall'altra parte: si rientra mentre torna, non quando e' gia' piatta
    if (b.K.dueFili && !cross) Y += (P.mBoat / P.mMan + 2) * P.rollio.zg / G * s.u * s.r; // chi poggia forte si tira la barca addosso, chi orza la fa coricare: e' la forza che spinge in fuori nella curva, e va contata coi pesi
    if (b.K.dueFili && this.dopo > 0 && !cross) Y += w * (clamp((heel - 4) * .07, 0, 1.6) + clamp(-s.p * w / D * .035, 0, 1.2)); // appena passati le vele si riempiono in mezzo secondo: si va fuori guardando la barca che comincia a sbandare, non quanto tirava prima
    this.need = Y * w;                                        // >0 = serve peso sopravvento
    this.velF = this.velF === undefined || cross ? 0 : this.velF - (vele * w / m + this.velF) * dt; // quanto tirano le vele in media, in metri
    const nd = this.need, cNow = b.crewPos * b.abC * w, hNow = b.helmPos * b.abH * w;
    const crewAI = this.ctl.crewY, helmAI = this.ctl.helmY, holderHelmHuman = b.holder === 'helm' && !this.ctl.rud && !this.solo && !this.compagno; // autoTrapHuman: in modalita' principiante trapCall e' gia' vero
    if (helmAI && due) { const calmo = gen && !this.man && this.dopo <= 0 && this.colpo <= 0 && Math.abs(heel - tgt) + .3 * Math.abs(s.p) / D < 12 * (1 - smooth(18, 20, kn)); this.ndH = this.ndH === undefined || !calmo ? nd : this.ndH + (nd - this.ndH) * dt / 1.5; const v = clamp(this.ndH * .5, .1 * S, P.yTrapH); this.hG = this.hG === undefined || this.colpo > 0 || Math.abs(v - this.hG) > (calmo ? .35 : .14) * S ? v : this.hG; /* calmo: col gennaker, finche' la barca sta buona, chi timona segue la media e resta seduto; l'equilibrio lo tiene il prodiere */ const r = this.hG; this.seat = r > P.dentroH + .04 ? 3 : r > .6 * S ? 2 : r > .24 * S ? 1 : 0; this.seatT = 0; this.sos = null; } else { this.hG = undefined; if (helmAI) this.posto(dt, nd, cNow, kn, cross, heel); else this.seat = null; }
    const hS = b.abH < .5 ? 0 : helmAI && due ? this.hG : helmAI ? Math.min(this.posti[this.seat], this.rientro > 0 ? Math.max(.2 * S, tieni * .45) : 9) : hNow, cn = nd - hS; // cn: quello che resta da fare al prodiere
    // chi decide il trapezio
    const settled = !cross && !(this.man && this.man.type === 'giro') && this.upT > 1.5 && Math.abs(s.TWA) > 30 * D && Math.abs(s.TWA) < 158 * D;
    if (cross || (this.man && this.man.type === 'giro')) { this.trapWant = false; this.trapT = 0; }
    else { this.trapT += dt; this.outT = cn > .78 * S ? (this.outT || 0) + dt : 0; this.inT = cn < (b.trap > .5 ? .30 : .45) * S ? (this.inT || 0) + dt : 0;
      if (due) { this.outT = cn > 1.3 && heel > -4 ? this.outT0 = (this.outT0 || 0) + dt : this.outT0 = 0; this.inT = cn < 1.05 ? this.inT0 = (this.inT0 || 0) + dt * 4 : this.inT0 = 0; }
      const askOut = this.outT > (due ? .1 : .25) + this.mosso * (gen ? (kn < 11 ? 1.3 : .5) : 1.2 * smooth(90, 104, Math.abs(s.TWA) / D)) && settled && b.passT <= 0 && !b.genBusy && this.trapT > .9, askIn = this.inT > (gen ? heel < -6 || scende > 6 || this.rientro > .5 ? .10 : .9 : .35); // la vela si e' scaricata e la barca cade sopravvento: dentro subito
      
      if (holderHelmHuman && !((gen || b.K.dueFili) && this.trapCall !== false)) { // decide il giocatore chiamando; il prodiere rientra da solo solo per non cadere. Col gennaker in mano invece va fuori e rientra da se', finche' non gli si dice «Entra!»
        if (this.trapCall === true && settled && !b.genBusy && !(nd < .55 * T && b.trap > 0)) this.trapWant = nd > .75 * T || (b.trap > .3 && nd > .55 * T); else this.trapWant = false;
      } else if (askOut) this.trapWant = true; else if (askIn) { if (b.trap > .1 && this.trapWant && nd < .4 * T) this.say('prodiere', 'Entro!', 8); this.trapWant = false; }
    }
    if (b.genBusy || this.noTrap || b.abC < .5 || b.timona === 'crew') this.trapWant = false;
    const quiet = !this.man && Math.abs(b.vsb) < .13, hold = (o, v, band) => (quiet && Math.abs(v - o) < band && Math.sign(v) === Math.sign(o) ? o : v); // in assetto non si insegue ogni oscillazione
    if (cross) return;                                        // i corpi li porta il passaggio
    const hp = -s.p * w / D; if (this.dopo > 0 && this.lato > 0) { // appena passati: fuori man mano che le vele tirano, non indietro. Se la barca pende un poco sopravvento si caricano le vele; se cade davvero si rientra, e solo se non basta l'assestamento finisce qui
      const C = this.corpi, h1 = this.posti[Math.max(1, this.seat ?? 1)], h0 = helmAI ? .2 * S : hNow; this.cade = heel + (U ? .35 : .2) * hp < (U ? -17 : -this.FE.cade) ? (this.cade || 0) + dt : 0; if (this.cade > (U ? .1 : .2) || U && s.r * w < -.2 && Math.abs(s.TWA) > 138 * D) this.dopo = 0; // cade davvero, non e' solo il dondolio che sta gia' tornando; o chi timona sta poggiando verso un'altra strambata
      const piu = !U || heel - .25 * hp > 20, serve = piu ? nd : Math.min(nd, Math.max(SUA.primo * T, this.velF + .3 * T)); // con una persona al timone la botta del boma non e' ancora carico: si esce piano, a meno che la barca si stia coricando
      const L = this.leva = Math.max(h0 + .15 * S, this.leva - lerp(lerp(.2, .05, smooth(6, 12, kn)) + .25 * smooth(3.5, 1.5, this.dopo), 2.4, b.K.dueFili ? smooth(-1, -7, heel + hp * .3) : smooth(-8, -14, heel + hp * (U ? .3 : .15))) * T * dt, Math.min(serve, this.leva + (piu ? 1.8 : SUA.esce) * T * dt)), h = helmAI ? (U ? clamp(L - clamp(b.crewY * w, .15 * S, .5 * S), .1 * S, Math.min(.38 * S, h1)) : Math.min(L - .15 * S, .38 * S, h1)) + Math.max(0, h1 - .38 * S) * smooth(.7 * T, 1.9 * T, L) : hNow; C.X = h * w;
      if (crewAI) { C.Y = clamp(L - h, .15 * S, P.dentro) * w; if (b.trap > 0 || (this.trapWant && Math.abs(b.crewY) > .7 * S)) { if (!c.trap) c.crewY = P.dentro * w; c.trap = this.trapWant; } else c.trap = false; c.trapExt = clamp((nd - h - .85 * S) / (P.yTrap - .85 * S), Math.max(.15, b.trap), 1); }
      if (this.dopo < dt * 1.5) { this.cwF = b.crewPos * w; this.lvl = 0; if (helmAI) this.seat = this.posti.reduce((p, q, i) => (Math.abs(q - b.helmPos * w) < Math.abs(this.posti[p] - b.helmPos * w) ? i : p), 0); }
      if (!crewAI && b.holder === 'helm' && this.ctl.rud && settled && b.trapPhase === 'in' && nd > 1.45 * T && !b.genBusy) { this.say('timoniere', 'Trapezio!', 6); this.trapCall = true; } return; }
    let cw = clamp(nd - hNow, -.8 * S, P.yTrap);
    // fra le boe di uno slalom, fra onde grandi, appena si e' poggiato: la barca cambia di continuo e chi si siede arriva tardi. Li' il peso segue lo sbandamento, due decimi dopo
    const segue = alte || this.pronto > .5 && !gen || run && !this.poppa && !this.sua; if (this.tutti) this.cwF = this.cwL = cw; else if (segue) { this.cwF = this.cwF === undefined || Math.sign(cw) !== Math.sign(this.cwF) ? cw : this.cwF + (cw - this.cwF) * Math.min(1, dt / .20); this.cwL = undefined; cw = b.trapPhase === 'in' && !c.trap ? hold(c.crewY * w, clamp(this.cwF, -P.dentro, P.dentro), .12 * S) : this.cwF; }
    else cw = this.siedi(dt, cw, Math.abs(heel - tgt) + lerp(this.FE.p, this.FE.pP, piano) * Math.abs(s.p) / D + scende, b.trapPhase === 'in' ? c.crewY * w : null, piano, this.poppa && heel > -7 && !dentro ? lerp(-.55, .02, smooth(6, 19, kn)) * S : -9, heel + .35 * hp); if (this.trapWant && Math.abs(cw) < .86 * S) cw = Math.max(cw, .86 * S);
    if (b.K.dueFili && crewAI && b.genBusy) cw = clamp(cw, -.85, .85); // alla drizza ci si arriva solo da dentro la barca, e su una barca larga chi siede sul bordo e' troppo in la': finche' il gennaker non e' tutto su o tutto giu' il prodiere sta in mezzo, se no resta a meta' e con lui si ferma tutto
    if (!helmAI) c.vH = 0; if (helmAI) { c.vH = this.fretta > 0 || this.rientro > .3 || due && (this.colpo > 0 || Math.abs(hS - hNow) > .3 * S) ? 0 : (this.solo ? 1.0 : .75) * S; this.siediH(c, hS, w); if (b.K.dueFili && b.trapH > .4) { if ((this.frTH = (this.frTH || 0) - dt) <= 0) { this.frTH = .1; this.frH = franco(b, b.mare, .3, b.trapH, b.vsb, 'helm'); } if (this.frH < .12) c.trapExtH = Math.min(c.trapExtH, Math.max(.2, b.trapH - .5)); } }
    if (crewAI && b.aftC < -1.02 && !this.trapWant) { // davanti all'albero: seduto sopravvento, oppure sottovento accanto all'albero col timoniere dall'altra parte. In virata aspetta che il fiocco passi, poi passa lui
      const v = Math.sign(b.crewY * w) || 1; if (this.dopo > 0) this.prL = v; else if (this.upT > .6 || this.prL === undefined) { const q = nd - (helmAI ? .22 : hNow); this.prL = q > (this.prL > 0 ? -.05 : .24) ? 1 : -1; }
      c.trap = false; c.crewY = this.prL * w * (this.prL > 0 ? .40 : .58); if (helmAI) { const h = clamp(nd - cNow, c.farf ? -.9 : -.3, .95); this.hF = this.hF === undefined ? h : this.hF + (h - this.hF) * Math.min(1, dt / lerp(this.FE.tP, .3, smooth(8, 16, Math.abs(heel - tgt) + this.FE.p * Math.abs(s.p) / D))); c.vH = .75; if (Math.abs(this.hF - c.helmY * w) > this.FE.b) c.helmY = this.hF * w; }
    } else if (crewAI) {
      const canTrap = this.trapWant && Math.sign(b.crewY || w) === w; c.trap = canTrap && (cw > .8 * S || b.trap > 0);
      if (b.trapPhase === 'in') c.crewY = clamp(cw, -P.dentro, P.dentro) * w;
      const ext = clamp((cw - .85 * S) / (P.yTrap - .85 * S), .15, 1); c.trapExt = quiet && Math.abs(ext - c.trapExt) < .07 && ext < .97 ? c.trapExt : ext; this.tardi(dt, c, heel, via); if (b.trap > .5 && k.tardi[4]) { if ((this.frT = (this.frT || 0) - dt) <= 0) { this.frT = .1; this.fr = franco(b, b.mare, b.K.dueFili ? .3 : k.tardi[4]); } if (this.fr < .12) c.trapExt = Math.min(c.trapExt, Math.max(.3, b.trap - .5)); } // la schiena sta per toccare, per una cresta o perche' la barca cade: si piegano le ginocchia prima
    }
    // il timoniere con la randa chiama il prodiere umano
    if (!crewAI && b.holder === 'helm' && this.ctl.rud) {
      if (settled && b.trapPhase === 'in' && nd > 1.45 * T && !b.genBusy) { this.say('timoniere', 'Trapezio!', 6); this.trapCall = true; }
      if (b.trap > .3 && nd < .6 * T) { this.say('timoniere', 'Entra!', 3); this.trapCall = false; }
    }
  }

  // Rientrare e' la cosa che si fa sempre un attimo dopo, e chi impara se ne accorge quando la schiena tocca gia' l'acqua: da qui vengono le bustine. Quanti secondi dopo lo dice il livello (k.tardi), ogni volta un po' diverso. In manovra, e quando si poggia (via), lo sanno tutti che si rientra
  tardi(dt, c, heel, via) {
    const b = this.b, q = this.k.tardi; if (this.lu > GRANDI) return; if (this.man || // con un'onda di dieci metri davanti nessuno e' distratto
      this.turning || b.trapPhase !== 'out' || b.trap < .35 || c.trap && c.trapExt > b.trap - .05) { if (this.lagT !== 0) { this.lagT = 0; this.sL = ((this.sL || this.seed) * 48271) % 2147483647; this.lag = lerp(q[1], q[2], this.sL / 2147483647); } return; }
    if (b.K.dueFili && this.need < (b.helmPos * b.abH + b.crewPos * b.abC) * (Math.sign(b.TWA) || 1) - .7 * this.s) { this.lagT = this.lag; return; }
    if (via > 0) this.lagT += 4 * dt; else if (heel < (q[0] > 0 ? q[0] : q[0] * (this.uso.tardi ?? 1)) || !c.trap) this.lagT += dt; if (this.lagT < this.lag) { c.trap = true; c.trapExt = Math.max(c.trapExt, b.trap); }
  }

  // I due sono fuori e ci restano: a tenere la barca al suo sbandamento e' la scotta, un poco subito e il resto con calma. Chi sbaglia la randa o si lascia sbandare (js/personaggi.js) qui la tiene piu' piatta o piu' coricata del giusto
  tieni(dt, heel, hr) { const Z = this.uso.fuori, e = Z[5] + (this.cazza || 0) * Z[6] + (this.sbT != null ? (this.sbT - 5) * Z[7] : 0) - heel; this.tira = clamp((this.tira || 0) + e * Z[8] * dt, -.15, .25); return clamp(this.tira + clamp(e, -6, 6) * Z[9] - clamp(hr * Z[10], -Z[13], Z[13]), -.4, Z[12]); }

  // --- planata: con vento, velocita' e barca piatta si mandano i pesi indietro e chi ha la scotta da' una tirata. Parte da sola se tutto torna, nessuno la comanda
  planata(dt, s, c) {
    const b = this.b; this.planT += dt; const kn = this.twsF / KN, x = Math.abs(s.TWA) / D, gen = b.hoist > .5, heel = Math.abs(s.phi) / D, tack = this.turning === 'virata' || (this.man && this.man.type === 'virata');
    const osa = kn + (this.osa || 0), Z = this.uso.plana, pot = !this.goal.piano && (gen ? osa > Z.gen && x > 95 : x > 70 ? osa > Z.largo : osa > Z.bolina && x < 66); if (this.goal.piano) this.plan = false;
    if (!this.ctl.aft) this.plan = !tack && !b.genBusy && b.aft > .5 && (b.onPlane || s.u > 3); // i pesi li porta una persona: si prova quando li manda indietro lei
    else if (tack || b.genBusy || this.goal.piano) this.plan = false; else if (b.onPlane) { this.plan = true; this.planT = 0; } else if (this.plan) { if (this.planT > 5) { this.plan = false; this.planT = 0; } }
    else if (pot && heel < 14 && s.u > 3.0 && this.planT > 3.5 / this.k.trim) { this.plan = true; this.planT = 0; }
    if (this.plan && !b.onPlane && b.aft > .55 && heel < 13 && (s.u > 3.5 || this.planT > 1.5) && !this.noPump && (gen ? this.ctl.gen : this.ctl.main)) b.pump();
  }
  // --- pesi avanti e indietro. Con poca aria avanti; in planata indietro, di bolina non del tutto; sull'onda avanti quando alza la poppa e la barca e' piu' lenta di lei, per farla scivolare, poi indietro appena corre. Subito indietro se la prua si abbassa
  lungo(dt, s, c) {
    this.prende = false; if (!this.ctl.aft) { this.wL = c.aft; return; }
    const b = this.b, x = Math.abs(s.TWA) / D, gen = b.hoist > .5, kn = this.twsF / KN, W = b.mare; let w = this.plan || b.onPlane ? (gen ? this.uso.poppa?.(kn) ?? 1 : lerp(.7, 1, smooth(4.6, 6.4, s.u))) : gen && s.u > 2.8 ? .25 : lerp(-.9, 0, smooth(5, 7.5, kn));
    if (W && x > 104 && !this.man && !this.turning && s.alta * W.k0 > .04) { const q = s.fase; if (q > -1.1 && q < 1.7 && s.rel > -.62 && s.rel < -.05 && s.u < 4.6) { this.prende = true; w = -.8; } else if (s.rel >= -.05 && s.u > 3.3) w = Math.max(w, .7); }
    const g = this.goal, poggia = b.K.dueFili && !this.turning && x > 40 && (g.mode === 'lasco' || g.mode === 'libero' && (g.twa || 0) > 100 * D) && smooth(13, 17, kn) > .5; if (this.uso.poppa && kn > 10 && (gen || poggia || x > 96 && s.u > 2.5)) w = Math.max(w, this.uso.poppa(kn) * smooth(10, 12.5, kn)); // con vento non si torna avanti neanche quando la barca si e' fermata: riparte di colpo, e la prua va sotto. poggia: prima di poggiare si va a poppa, non dopo: al traverso la barca accelera in un secondo
    if (b.K.dueFili && !gen && x < 72 && !poggia && kn > 9) w = 0; else w = Math.max(w, clamp((s.prua + .24) / .16, -1, 1) * (this.uso.poppa?.(99) ?? 1)); // margine di prua, visto un attimo prima. Di bolina no: li' la prua che bagna non pianta la barca, e i pesi indietro a venti nodi costavano un decimo della velocita'
    if (Math.abs(w - this.wL) < .12) this.wT = 0; else if ((this.wT += dt) > (s.prua > -.10 ? .5 : 1) * this.k.peso) { this.wL = w; this.wT = 0; }
    if (!this.suoi?.[0]) c.aftH = this.wL; if (this.suoi?.[1]) return; // in due ciascuno puo' essersi preso il suo
    // fino a quattro nodi e mezzo il prodiere va davanti all'albero: lo specchio esce dall'acqua. Non ci va se ha la randa in mano, a meno che il computer porti tutta la barca, ne' se e' una persona
    const calma = this.P.lungo.C[0] < -1.9 && kn < (this.aPrua ? 5.4 : 4.4) && b.abH + b.abC > 1.9 && !this.umanoPro && this.ctl.hoist !== false && !gen && !b.genBusy && !this.hoistWant && x < 150 && s.u > .5; this.pruT = calma ? (this.pruT || 0) + dt : 0; if (!calma) this.aPrua = false; else if (this.pruT > 3 && !tackIn(this) && (b.holder === 'helm' || this.solo)) this.aPrua = true; c.aftC = this.aPrua ? -2 : this.wL;
  }
  // --- vele ---------------------------------------------------------------
  trims(dt, s, c) {
    const b = this.b, k = this.k, a = this.adv, w = Math.sign(s.TWA) || 1, heel = -s.phi * w / D + this.nz.h * .4, hr = -s.p * w / D, gen = b.hoist > .5, up = Math.abs(s.TWA) < 100 * D && !gen;
    const slow = (cur, want, rate) => cur + clamp(want - cur, -rate * dt, rate * dt);
    // Una correzione per volta: prima il peso del prodiere, poi la prua, e solo se non basta la scotta.
    const crewMax = this.trapWant || b.trap > .1 ? this.P.yTrap : this.P.dentro, res = b.abC < .5 ? 0 : clamp((crewMax - b.crewPos * w) / (.9 * this.s), 0, 1), lever = (b.helmPos * b.abH + b.crewPos * b.abC) * w / this.t; // lever: quanto sono fuori in due, in metri del 29er
    const pwr = !gen && (b.onPlane || this.plan), hm = pwr ? 8 + 2 * res : k.hmax + (gen ? 2 : 0) + 3 * res;
    // solo nelle raffiche vere si aspetta l'altro: a vento costante la scotta lavora sempre
    const tocca = heel > hm - 1 && !this.turning && !this.man; const raf = this.twsF > this.twsS * 1.07; this.ovT = tocca && raf ? this.ovT + dt : Math.max(0, this.ovT - dt * .6); const orza = up && (this.ctl.rud ? (this.orzo || 0) > 1.5 : b.r * w > .035), aspetta = !up ? .25 : (this.solo ? .25 : this.ctl.rud ? .5 : this.pazienza ?? 1.15) + (orza ? this.solo ? .4 : .9 : 0);
    this.ovG += ((raf && this.ovT < aspetta && heel < 20 ? 6 : 0) - this.ovG) * Math.min(1, dt / .25); const over = heel - hm - this.ovG; this.lasco = this.ovT > aspetta && over > 0;
    const kq = clamp(42 / Math.max(10, .6125 * s.AWS * s.AWS), .42, 1.25) * k.gain; // piu' vento, meno scotta serve
    this.ease = clamp(this.ease + (over > 0 ? over * (gen ? .03 : .05) * kq : -(heel < hm - 2 ? .14 : .04)) * dt, 0, .8);
    // trapezio e randa insieme: la scotta va dentro man mano che il peso esce davvero, non prima
    const manca = up && !this.turning && !this.man ? clamp(Math.min((this.pot ?? 0) / this.t, 2.8) - lever - .30, 0, 2.4) * .20 : 0;
    const calmo = up && Math.abs(s.TWA) < 70 * D && !this.turning && !this.man; this.aM = this.aM === undefined || !calmo ? a.main : this.aM + (a.main - this.aM) * dt / 2.5; // di bolina la scotta non insegue ogni accostata: quella la sente gia' il timone
    let main = this.aM - manca - this.ease - (pwr ? .045 : .085) * (this.over || 0) * smooth(1.6, 2.7, lever) - clamp((over + clamp(hr - 4, 0, 30) * .30 * (1 - .6 * res) * (this.ovG > 2 ? .3 : 1)) * .018 * (this.km ?? 1), this.base ? 0 : -.05, .5) * kq + this.nz.tr * .012;
    if ((calmo || gen && !this.turning && !this.man && !b.genBusy) && !this.goal.hold && !this.goal.frena && heel < 38 && !(this.sfo > .02)) { main = Math.max(main, a.vuota - .02); this.ease = Math.min(this.ease, Math.max(0, this.aM - a.vuota + .02)); }
    if (this.base && (this.solo || this.ctl.rud || this.tutti) && !this.turning && !this.man && !this.goal.hold && !this.goal.frena) { main = this.m.o.main + this.scatto - manca * (this.tutti ? smooth(-6, 0, heel) : 1) - clamp(hr - 8, 0, 30) * .004 + this.nz.tr * .012 + (this.tutti ? this.tieni(dt, heel, hr) : this.cazza || 0); this.ease = 0; const L = this.uso.lasca; if (L && up) main -= clamp((heel - L[0]) * L[1] + Math.max(0, hr - 4) * L[2] * smooth(L[0] - 8, L[0], heel), 0, .8) * (this.tutti ? this.uso.fuori[11] : 1); } // chi porta tutta la barca tiene la scotta nel verde, che tiene gia' conto di quanto si sbanda.
    let jib = a.jib;                                          // in virata: stringi la randa, lasca il fiocco (tutorial UK 29er)
    const Q = this.pas, vira = !!Q && Q.tipo === 'virata', VT = this.come.virata; // di la' dal vento la barca la tiene piatta la randa: dentro finche' le vele non tirano, fuori un poco quando tirano piu' di quanto pesano i due
    if (vira) { if (Q.e > 0) { main = clamp(VT.cazza - VT.bh * (heel - 5) - VT.bp * hr, .5, .97); jib = Q.e > 40 ? .55 : .5; } else { main = clamp(VT.esce - VT.mh * (heel - 4) - VT.mp * hr, .45, .96); jib = VT.fiocco; } }
    else if (this.turning === 'virata' && !this.ctl.rud && b.mare && this.lu > ALTE) { main = s.r * w < 0 ? (Math.sign(b.boom) !== w || Math.abs(s.TWA) > 20 * D ? .62 : .8) : heel > 13 ? .55 : heel > 9 ? .75 : .90; jib = s.r * w < 0 ? .85 : .5; }
    else if (!this.ctl.rud && this.dopo > SUA.randa && this.dopoT === 'virata' && Math.abs(s.TWA) < 75 * D) { main = clamp(VT.esce - VT.mh * (heel - 4) - VT.mp * hr, .45, .96); jib = VT.fiocco; } // ha virato una persona, spesso di colpo: finche' la barca non e' ferma la randa la tiene su, non insegue lo sbandamento
    else if (this.man && this.man.type === 'virata') jib = VT.fiocco;
    // la randa e' orziera: piano e con la barra tutta a poggiare non basta il timone, bisogna lascarla (fiocco dentro, barca un filo sopravvento)
    const vuole = up && !vira && !this.turning && !(this.man && this.man.type === 'virata') && !this.goal.hold ? smooth(.10, .24, -c.rud * w) * Math.max(smooth(2.5, 1.5, s.u), smooth(16, 27, heel)) * smooth(100, 80, Math.abs(s.TWA) / D) : 0;
    this.sfo = clamp((this.sfo || 0) + clamp(vuole - (this.sfo || 0), -.9 * dt, 1.4 * dt), 0, 1); if (this.sfo > .02) { jib = Math.max(jib, lerp(.96, jib, smooth(20, 32, heel))); this.ease *= 1 - dt; }
    const stra = Q && Q.tipo === 'strambata' ? Q : null, GT = this.come.strambata, wB = -Math.sign(b.boom) || 1, eB = wrap(Math.PI - s.TWA * wB) / D, giraP = this.turning === 'strambata' || !!stra; // eB: gradi che mancano alla poppa, contati dalla parte del boma: sotto zero la poppa e' passata e il boma no
    const sua = !this.ctl.rud; // timone a una persona: finche' la poppa non e' passata davvero puo' ancora tornare indietro, e il boma non si tocca
    // senza gennaker, con tanta tela (uso.poggia): mentre si poggia coi pesi gia' dentro la barca la tiene in piedi la randa. Cazzata subito la corica, mollata la fa cadere sopravvento: si cazza man mano che la poppa arriva, meno se sbanda, di piu' se cade di la'
    if (giraP && !stra && this.uso.poggia && !gen && this.man && wB === this.man.from && eB > 0) main = clamp(this.uso.poggia[0] - this.uso.poggia[1] * (heel - 5) - this.uso.poggia[2] * hr, 0, .8); else if (giraP) main = stra && wB === stra.w ? (sua ? (eB < 0 ? .5 : .3) : this.uso.poggia && !gen ? clamp(lerp(this.uso.poggia[0], GT.main, smooth(36, 12, stra.e)) - this.uso.poggia[1] * (heel - 5) - this.uso.poggia[2] * hr, 0, .8) : stra.e > 34 ? Math.max(main, .45) : GT.main) : b.K.dueFili && heel > 14 ? Math.min(GT.mdopo, .05) : GT.mdopo;  // corta finche' il boma non e' passato, poi si lascia andare
    if (this.ctl.main) { const tira = eB < (stra && !sua ? GT.tira : 0) && eB > -45; c.boomPull = tira ? wB : 0; if (tira) main = Math.max(main, .45); }
    if (Math.abs(s.TWA) > 112 * D && !gen && !this.turning && !this.man) main = clamp(this.m.o.fermo, .04, .5) + (heel < -6 ? .05 : 0) + .22 * smooth(.35, .9, this.oscilla); // niente gioco di scotta in poppa: alimenta il rollio. Se dondola forte si cazza un po': la vela tiene l'aria e ferma l'albero
    this.pogT = Math.abs(s.TWA) < 75 * D ? 5 : Math.max(0, (this.pogT || 0) - dt); if (this.pogT > 0 && !gen && !this.turning && !this.man && Math.abs(s.TWA) > 80 * D && heel + .35 * hr < -5) main = Math.max(main, Math.min(.70, c.main + .04 + .02 * Math.max(0, -heel - 8))); // poggiando, coi pesi ancora fuori: finche' cade sopravvento la randa non si molla, e' lei che la tiene su
    if ((this.goal.hold || this.goal.frena) && this.ctl.rud && !(this.goal.frena && gen)) { main = 0; }
    else if (heel < -4 && Math.abs(s.TWA) < 112 * D && !(this.sfo > .3) && !this.tutti) main = Math.max(main, a.main - manca * .7 + .04);       // cade sopravvento: cazza
    // timone in mano al giocatore: il compagno regola per il vento medio, alla raffica guarda se orzi; solo se non basta lasca lui (pazienza, secondi)
    const umano = !this.tutti && !this.ctl.rud && !this.solo && up && !this.turning && !this.goal.hold && this.rete === null && this.ctl.main;
    if (umano) { this.mBase = this.mBase === undefined ? a.main : this.mBase + (a.main - this.mBase) * dt / 2.6; this.ovL = this.ovL === undefined ? this.over || 0 : this.ovL + ((this.over || 0) - this.ovL) * dt / 3.2;
      const ferma = raf && this.ovT < aspetta && heel < 27; this.tende = clamp((this.tende ?? 1) + (ferma ? -dt / .15 : dt / .5), 0, 1); const fissa = clamp(this.mBase - manca - this.ease - .085 * this.ovL * smooth(1.6, 2.7, lever), 0, .97); if (this.lasco) main = Math.min(main, this.m.o.main - manca); main = lerp(Math.max(fissa, main), main, this.tende);  } else { this.ovL = undefined; } // finita la pazienza lasca fino al verde
    // dal traverso in giu', o quasi, orzare in raffica non serve piu': il compagno tiene la scotta buona per il vento di questi secondi, e se la barca resta sbandata apre fino al verde
    const largo = this.base && !this.tutti && !gen && !this.ctl.rud && !this.solo && !this.turning && !this.goal.hold && !this.goal.frena && this.rete === null && this.ctl.main ? smooth(58, 72, Math.abs(s.TWA) / D) : 0;
    if (largo > 0) { this.mLa = this.mLa === undefined ? a.main : this.mLa + (a.main - this.mLa) * dt / 2.2; this.hLa = this.hLa === undefined ? heel : this.hLa + (heel - this.hLa) * dt / 4.5; main = lerp(main, clamp(lerp(this.mLa, Math.min(this.mLa, this.m.o.main), smooth(7, 12, this.hLa)) - manca - Math.max(0, heel - 22) * .03, 0, .97), largo); } else this.mLa = this.hLa = undefined;
    if (this.rete !== null && !this.tutti && !this.turning && !this.goal.hold) { // randa del giocatore in automatico: tiene la regolazione buona per il vento medio, la raffica la gioca lui; molla da sola solo quando sta per finire male
      this.mBase = this.mBase === undefined ? a.main : this.mBase + (a.main - this.mBase) * dt / 2.2; this.hLen = this.hLen === undefined ? heel : this.hLen + (heel - this.hLen) * dt / 4.5; main = clamp(this.mBase - (this.base ? 0 : pwr ? .045 : .07) * (this.over || 0) * smooth(1.6, 2.7, lever), 0, .97); if (this.base) main = lerp(main, Math.min(main, this.m.o.main), smooth(7, 12, this.hLen)); main -= heel > this.rete ? (heel - this.rete) * .03 : 0; } else if (!umano) this.mBase = this.hLen = undefined; // se resta sbandata non e' piu' una raffica: la randa si apre fino al verde
    if (this.sfo > .02) { const ps = heel + .35 * hr; main = lerp(main, Math.min(main, clamp(c.main - clamp((ps - 1) * .05, -.25, .30), 0, .95)), this.sfo); } // si lasca quel che basta a tenere la barca piatta, non di piu'
    // prima rientrano i pesi, poi si lasca: con la gente fuori e la barca gia' piatta la randa non si molla
    if (up && !this.turning && !this.tutti && main < c.main && lever > .75 && heel + .4 * hr < (this.goal.hold || this.goal.frena ? 8 : 2.5)) main = Math.min(c.main, Math.max(main, .12 + .22 * lever)) + (heel + .4 * hr < -3 ? .12 : 0);
    if (!this.turning && !this.man && Math.abs(s.TWA) < 40 * D && s.u < 1.0 && !gen) main = Math.min(main, .06); // fermi con la prua al vento: la randa cazzata tiene la prua li', si lascia sbattere finche' la barca e' girata
    if (b.K.dueFili && gen && !this.turning) { this.piena = (this.piena ?? 1) + ((b.fill.gen || 0) - (this.piena ?? 1)) * Math.min(1, dt / .35); main = Math.min(main, lerp(.08, 1, smooth(.25, .55, this.piena))); } // il gennaker sgonfio non tiene piu' giu' la prua e la randa da sola la porta al vento: finche' non si riempie la randa resta fuori
    if (this.uso.lasca && !gen && !up && !this.turning && !this.man) main -= clamp((heel - 8) * .045 + Math.max(0, hr - 4) * .012 * smooth(0, 8, heel), 0, .9); // al traverso e piu' giu' la randa e' tutta potenza di lato: appena sbanda si apre
    if (this.garbo && !b.K.dueFili && !gen && !this.turning && !this.man && !this.goal.hold && this.twsF > 13 * KN) main -= smooth(56, 68, Math.abs(s.TWA) / D) * clamp((heel - 11) * .04 + Math.max(0, hr - 4) * .012 * smooth(2, 10, heel), 0, .9); // lo stesso per chi ha un trapezio solo, fuori dal Garda e col vento forte: orzando dopo la strambata la barca si corica proprio al traverso, e cazzare in quel momento la butta giu'
    if (b.K.dueFili && this.upT < 7 && b.t - b.t0 > 8) { const q = smooth(1.5, 6, this.upT); main = heel < -5 ? Math.max(main * q, clamp(-.03 * (heel + 3), 0, .7)) : Math.min(main, q * .95); jib = Math.min(jib, lerp(.25, 1, q)); } // appena in piedi: prima si risale e ci si siede, poi si cazza
    if (b.K.dueFili && this.man && this.man.type === 'virata' && this.man.ph === 3) { main = Math.min(main, .05); jib = 1; } // rimasti con la prua al vento: la randa cazzata ce la tiene, si lascia sbattere e il fiocco porta giu' la prua
    const torna = this.uso.torna && !gen && !up ? Math.max(0, -hr - this.uso.torna[0]) : 0; if (torna > 0) main = Math.max(main, clamp(torna * this.uso.torna[2], 0, .55)); // e la randa si riprende: e' lei che ferma la barca che cade sopravvento
    { const G = this.uso.guarda, forte = G ? smooth(G[4], G[4] + 3, this.twsS / KN) : 0, v = forte > 0 && !up && b.mare && !this.turning ? this.davanti(G[0]) : -1; this.vede = v > (this.vede ?? -1) || v === -1 ? v : this.vede + (v - this.vede) * Math.min(1, dt / G[3]); this.fila = v > -1 ? forte * smooth(G[1], G[2], this.vede) : 0; if (!gen) main *= 1 - this.fila; } // col vento forte chi guarda avanti vede dove la prua sta per infilarsi, e lascia la vela che spinge prima che succeda
    if (this.molla && gen) main = 0; if (this.ctl.main && b.passT <= 0) c.main = slow(c.main, clamp(main, 0, .97), (main < c.main ? 2.2 : torna > 0 ? 1.4 : (this.kin ?? .6)) * k.trim ** .5);
    if (this.ctl.jib) c.jib = slow(c.jib, clamp(((this.goal.hold || this.goal.frena) && this.ctl.rud ? .1 : jib) + (up ? 0 : this.nz.tr * .02) - (heel > hm + 9 ? .2 : 0) - (c.main < .12 && !this.turning ? .04 * clamp(heel - hm - 9, 0, 20) : 0), 0, 1), .8 * k.trim);
    // vang, tesabase e cunningham: finche' spostarli non rende quasi niente non si toccano; se mancano di molto si va in fretta, come girando la boa. Col gennaker basta restare nel verde: chi ha smollato tutto poi non fa in tempo a ritirare
    for (const q of ['out', 'vang', 'cun']) if (this.ctl[q] !== false) { const m = this.m.o, l = m.lo[q], h = m.hi[q], v = c[q], fuori = Math.max(l - v, v - h); if (fuori > 0 || !gen && Math.abs(m.perde[q]) > .006) (this.tocca ||= {})[q] = true; if (this.tocca?.[q]) { const z = gen ? clamp(v, l + (h - l) * .25, h - (h - l) * .25) : m[q]; c[q] = slow(v, z, .10 + .5 * clamp(fuori, 0, .5)); if (Math.abs(z - c[q]) < .02) this.tocca[q] = false; } }
    if (this.ctl.der !== false) c.der = this.man || this.turning || gen || Math.abs(s.TWA) > 78 * D || a.der > .92 ? 1 : Math.max(this.uso.deriva ?? .7, a.der); // la deriva resta giu', come fa quasi sempre chi va in skiff; su di un palmo solo stringendo il vento, quando e' forte
    // gennaker: lasca finche' compare l'orecchia, poi recupera quel tanto che basta
    if (this.ctl.gen) {
      this.gF = this.gF === undefined ? a.gen : this.gF + (a.gen - this.gF) * Math.min(1, dt / (.12 / k.trim)); let g = this.gF + (this.gB ?? (.02 + .025 * smooth(12, 16, s.tws / KN)) * this.mosso) + this.nz.g * .015 / Math.max(.6, k.trim);
      if (heel > (this.ctl.rud ? 14 : 18)) g -= .22; if (heel > 25 && Math.abs(s.TWA) < 112 * D) g = Math.min(g, .06); if (stra ? stra.e < 24 : this.turning === 'strambata') g = GT.gen; if (b.hoist < 1 && b.hoist > 0) g = Math.max(.2, a.gen);
      if (b.K.dueFili && giraP && heel > 14 && !(stra && stra.e > 0)) { g = Math.min(g, .05); } if (b.K.dueFili) { this.molla = heel > 30 || heel > 20 && Math.abs(s.TWA) < 105 * D ? true : heel < 17 ? false : !!this.molla; if (this.molla) g = 0; } // in straorza si lascia andare tutto, e si ricazza quando la barca e' di nuovo in piedi
      { const Z = this.uso.tuffo, x = s.pi / D; this.tuffo = !!Z && b.hoist > .5 && (this.tuffo ? x < -Z[1] : x < -Z[0] && s.prua > Z[2]); if (this.tuffo) g = Math.min(g, Z[3]); g *= 1 - (this.fila || 0); } // la prua va sotto: chi ha in mano la scotta del gennaker la lascia correre subito, e la riprende quando la prua torna su. Tenendola la barca fa la capriola
      c.gen = slow(c.gen, clamp(g, 0, 1), this.molla || this.tuffo || this.fila > 0 && g < c.gen ? 5 : .9 * k.trim);
    }
    // issata e ammainata
    if (this.ctl.hoist) {
      const x = Math.abs(s.TWA) / D, calm = !this.man && !this.turning && Math.abs(heel) < 14;
      if (this.hoistReq !== undefined) { this.hoistWant = this.hoistReq; }
      else if (this.autoHoist !== false) { this.hoistT = (x > (this.issaDa ?? 112) && x < 158 && calm && s.u > 1.5) ? this.hoistT + dt : 0; if (this.hoistT > (this.issaT ?? 1.6) && !this.noGen && !troppo(b, this.twsS)) this.hoistWant = true; if (x < 82 || this.noGen) this.hoistWant = false; if (this.prima > 0) { this.hoistWant = false; this.hoistT = 0; } }
      // di testa sua, con tanto vento, non issa finche' chi porta i pesi li tiene avanti: la prua andrebbe sotto appena il gennaker si gonfia. A un ordine invece ubbidisce
      const avanti = this.hoistWant && this.hoistReq === undefined && !this.ctl.aft && !c.gen_up && b.hoist < .02 && b.aft < .35 && this.twsF > 15 * KN; if (avanti && this.hoistT > 3.2) this.say('prodiere', 'Pesi a poppa, poi isso', 14);
      if (this.hoistWant && !avanti && b.holder === 'helm' && b.passT <= 0 && b.trapPhase === 'in' && x > 88) c.gen_up = true; if (!this.hoistWant) c.gen_up = false;
    }
    // il computer passa la randa da solo soltanto sul rivale, mai sulla barca del giocatore
    if (this.solo && b.passT <= 0 && !this.man && !this.turning) {
      if (this.holdMain !== false) { const x = Math.abs(s.TWA) / D;
        if (b.holder === 'crew' && (this.hoistWant || x > 100)) b.passMain(); else if (b.holder === 'helm' && this.goal.mode === 'bolina' && x < 62 && b.hoist < .01 && this.upT > 3 && this.manT > 3 && this.preferCrew !== false && !this.aPrua) b.passMain(); }
    }
  }
  // --- chiamate: poche, in anticipo, e solo per cio' che dura piu' di un'onda ---------------------------------
  watch(dt, s) {
    const b = this.b; this.wt = (this.wt || 0) + dt; if (this.wt < .25) return; const q = this.wt; this.wt = 0;
    const sp = Math.sin(b.psi), cp = Math.cos(b.psi); this.nextEv = this.field.next ? this.field.next(b.x, b.y, b.u * sp + b.v * cp, b.u * cp - b.v * sp, b.t) : null;
    const e = this.nextEv, who = this.ctl.rud ? 'timoniere' : 'prodiere', w = b.windSide, heel = -b.sb * w / D; this.hL = this.hL === undefined ? heel : this.hL + (heel - this.hL) * q / 1.7; // sbandamento medio su un'onda: quello che si puo' correggere
    if (this.solo) return;
    if (b.mare && this.lu > GRANDI && !this.goal.hold) { const O = this.ocv ||= new Oceano(); O.strada(b, b.mare, b.psi, b.w.tws / KN, b.hoist > .5, b.w.twd); this.bianca = O.fuori < 6.5 ? (this.bianca || 0) + q : 0; if (this.bianca > .4) this.say(who, 'Frangente!', 12); } // un'onda si sta rompendo e ci viene addosso: da dietro non la si vede
    if (e && e.eta < 4.6 && e.eta > 1.6 && Math.abs(e.st ?? 1) > .13) this.say(who, e.kind === 'raffica' ? 'Raffica!' : 'Buco!', 13);
    if (this.consigli || this.turning || this.man || b.t - b.t0 < 4 || b.genBusy) { this.troppo = this.poco = 0; return; } const helmH = !this.ctl.rud, mainH = (b.holder === 'helm') === helmH, a = Math.abs(b.TWA) / D, up = a < ORZA && b.hoist < .5, gen = b.hoist > .5, lim = 22; // H: comanda il giocatore. Con l'assistente acceso (js/aiuto.js) queste cose le dice lui, col tasto
    this.troppo = this.hL > lim ? (this.troppo || 0) + q : 0; this.poco = this.hL < -lim * .5 ? (this.poco || 0) + q : 0;
    if (this.troppo > .9) this.say(who, gen ? (helmH ? 'Poggia!' : 'Lasca il gennaker!') : helmH ? (up ? 'Orza!' : mainH ? 'Lasca!' : 'Poggia!') : mainH ? 'Lasca!' : 'Fuori il peso!', 11);
    else if (this.poco > .9) this.say(who, mainH && up ? 'Cazza!' : helmH && (a > 58 || gen) ? 'Orza!' : 'Rientra!', 11); // cade sopravvento: chi poggia se la tira addosso
  }
}

// --- tattica di regata: bordi, layline, giri di boa ----------------------
// le altre barche possono essere nessuna, una o tante
const elenco = o => (!o ? [] : Array.isArray(o) ? o : [o]);
// I posti alla partenza: chi stringe il vento dal primo secondo e tiene la rotta arriva sulla linea poco dopo lo sparo, dentro i due segni, con qualsiasi vento.
// quanta strada si fa in mezzo minuto sta nella scheda (marinaio.sale, misurata). FIANCO: le barche una accanto all'altra, la prima e' di chi gioca. P, da qui in giu': la scheda della barca, di serie il 29er
const FIANCO = [[0, 9], [-4, -13], [-8, -2], [-2, 21], [-6, -23], [-19, 2]];
// Oltre sei barche si parte tutti in una fila sola: otto metri e mezzo l'una dall'altra lungo la linea, chi gioca poco a destra del centro come sempre
export const posti = (n, P) => (n <= FIANCO.length ? FIANCO : ((w, p) => { const L = Array.from({ length: n }, (_, k) => [-(k % 3) * 1.5, -w + 2 * w * k / (n - 1)]), io = L.reduce((m, q, k) => (Math.abs(q[1] - 9) < Math.abs(L[m][1] - 9) ? k : m), 0); p = L.splice(io, 1)[0]; return [[0, p[1]], ...L]; })(mezza(n, P) - 6.5));
// mezza linea, metri. La regola di World Sailing per il 29er e' due lunghezze (4,4 m) per ogni barca (docs/FONTI.md); fino a sette barche resta quella di sempre
export const mezza = (n, P) => Math.max(32, di(P).linea * n);
export const sale = (kn, P) => { const SALE = di(P).sale; let k = 0; while (k < SALE.length - 2 && SALE[k + 1][0] < kn) k++; const a = SALE[k], b = SALE[k + 1], p = clamp((kn - a[0]) / (b[0] - a[0]), 0, 1); return [lerp(a[1], b[1], p), lerp(a[2], b[2], p)]; };
export function schiera(i, kn, n = 1, S = null) { const P = posti(n, S), [su, lato] = sale(kn, S), [da, dr] = P[i % P.length]; return [-su * 1.07 + da, lato * 1.07 + dr]; }
const TRATTO = .45, PASSI = Array.from({ length: 23 }, (_, i) => i); // chi si scansa guarda avanti dieci secondi, a passi di mezzo
export class Race {
  constructor(o = {}) {
    this.dir = (o.dir ?? 180) * D; this.laps = o.laps || 1; this.len = o.len || 360; this.low = 80; this.w = o.halfWidth || 32; this.cx = o.cx || 0; this.cy = o.cy || 0;
    this.up = [Math.sin(this.dir), Math.cos(this.dir)]; this.rt = [this.up[1], -this.up[0]]; // destra guardando il vento
    this.corrente = o.corrente || null; this.luogo = o.luogo || null; this.sposta = null; // dove l'acqua corre: la testa resta questa, la corrente gliela spiega js/stratega.js
    this.windMark = this.pt(this.len, 0); this.leeMark = this.pt(-this.low, 12); this.pin = this.pt(0, -this.w); this.com = this.pt(0, this.w);
  }
  pt(a, r) { return [this.cx + this.up[0] * a + this.rt[0] * r, this.cy + this.up[1] * a + this.rt[1] * r]; }
  ar(x, y) { const dx = x - this.cx, dy = y - this.cy; return [dx * this.up[0] + dy * this.up[1], dx * this.rt[0] + dy * this.rt[1]]; }
  entrant(b) { return { b, leg: 'via', lap: 1, pa: null, time: 0, done: false, ocs: false, wp: 0, pen: 0, penId: null, gira: null }; }
  legName(e) { return T({ via: 'Partenza', bolina: 'Boa di bolina', poppa: 'Boa di poppa', arrivo: 'Arrivo', fine: 'Arrivato' }[e.leg]); }
  // --- quello che ogni percorso sa dire di se' (js/percorsi.js ne fa altri): qui il bastone ---
  // l'ora di quel concorrente: secondi dal suo via. Nella staffetta il via di ognuno e' l'arrivo del compagno
  ora(e, c) { return c; }
  get percorso() { return 'bastone'; }
  // le boe in acqua: nome, dove, colore; k: quante volte piu' grandi del solito. Le linee: due segni, a destra guardando il percorso la barca del comitato
  get boe() { return [{ id: 'bolina', p: this.windMark, c: 0xff6a13, k: 1 }, { id: 'poppa', p: this.leeMark, c: 0xffd21f, k: 1 }]; }
  get linee() { return [{ id: 'via', pin: this.pin, com: this.com }]; }
  // dove si deve andare adesso: il punto, se e' una boa, e da che parte la si lascia (-1 a sinistra, 1 a dritta, 0 un cancello)
  mira(e) { const boa = e.leg === 'bolina' || e.leg === 'poppa'; return { p: this.target(e), boa, lato: -1 }; }
  // quali boe sono la prossima meta
  accese(e) { return e.leg === 'bolina' || e.leg === 'poppa' ? [e.leg] : []; }
  // da che parte si va: 'su' di bolina, 'giu' in poppa, 'largo' al lasco o al traverso, '' altrimenti
  andatura(e) { return e.leg === 'bolina' || e.leg === 'via' ? 'su' : e.leg === 'poppa' ? 'giu' : ''; }
  // la linea di partenza e' gia' alle spalle?
  oltre(e) { return e.pa?.[0] >= 0; }
  // metri di regata gia' fatti lungo il percorso: serve a dire chi e' davanti
  strada(e) { const [a] = this.ar(e.b.x, e.b.y), L = this.len, low = this.low, q = { via: 0, bolina: 1, poppa: 2, arrivo: 3, fine: 4 }[e.leg]; return (e.lap - 1) * 2 * (L + low) + (q === 1 ? a : q === 2 ? L + (L - a) : q === 3 ? 2 * L + low + (a + low) : q === 4 ? 1e5 - e.time : a); }
  // il gennaker deve venire giu' adesso? b: la barca di chi timona da se'
  ammaina(e, b) { const [x, y] = this.leeMark; return e.leg === 'poppa' && Math.hypot(b.x - x, b.y - y) < 24 + this.passoVerso(b, x, y) * 3.6; }
  // quanto in fretta ci si arriva, m/s: dove l'acqua corre conta anche lei
  passoVerso(b, x, y) { return this.corrente ? Math.max(b.u, versoLa(b, x, y)) : b.u; }
  // col gennaker su: e' tardi per tenerlo? E a barca in rotta: e' ora di issarlo? (le chiamate del timoniere al computer)
  tardi(e, b) { return e.leg !== 'poppa' || this.ar(b.x, b.y)[0] + this.low < 40 + b.u * 6; }
  chiama(e, b) { return e.leg === 'poppa' && Math.abs(b.TWA) > 112 * D; }
  // la boa e' abbastanza lontana da valere un'issata?
  issabile(e, b) { return e.leg === 'poppa' && Math.hypot(b.x - this.leeMark[0], b.y - this.leeMark[1]) >= 62 + b.u * 3; }
  // metri che mancano alla boa lungo il vento, andando su o giu'
  manca(e, su) { const [a] = this.ar(e.b.x, e.b.y); return su ? this.len - a : a + this.low; }
  // che cosa si dice a chi gioca quando parte, gira una boa o la sbaglia
  voce(e, che) { return che === 'partito' ? T('Partiti. Boe da lasciare a sinistra') : che === 'boa' ? T(e.leg === 'poppa' ? 'Boa di bolina girata' : e.leg === 'arrivo' ? 'Ora l’arrivo' : 'Boa di poppa girata') : T('Boa non girata: lasciala a sinistra'); }
  // il posto i di n sulla griglia di partenza: dove, a quanti gradi dal vento, e in che punto della linea si va (null: lo sa gia' chi chiama)
  posto(i, kn, n, S, avanti = 0) { const [su, lato] = schiera(i, kn, n, S), Q = posti(n, S); return { p: this.pt(su + avanti, lato), gradi: 58, rv: null, taglio: this.pt(0, Q[i % Q.length][1]) }; }
  // un punto che sta almeno m metri prima della linea di partenza
  indietro(x, y, m) { const [a, r] = this.ar(x, y); return this.pt(Math.min(a, -m), r); }
  // la linea e' passata: comincia la prima gamba
  partito(e) { e.leg = 'bolina'; e.wp = 0; }
  // quanto aspettare gli ultimi: di quante volte la regata e' piu' lunga di un giro
  get lunghezza() { return 1 + .4 * (this.laps - 1); }
  target(e) { return e.leg === 'bolina' ? this.windMark : e.leg === 'poppa' ? this.leeMark : this.pt(0, 0); }
  // clock: secondi dalla partenza (negativi prima del via)
  update(e, clock) {
    const [a, r] = this.ar(e.b.x, e.b.y), q = e.pa; e.pa = [a, r]; if (!q || e.done || e.b.manca) return null; // con uno in acqua boe e arrivo non valgono (regola 48.2)
    const crossUp = q[0] < 0 && a >= 0 && Math.abs(r) < this.w;
    if (e.leg === 'via') {
      if (clock < 0) { if (crossUp) { e.ocs = true; } if (q[0] >= 0 && a < 0) e.ocs = false; }
      else if (e.ocs) { if (a < 0) { e.ocs = false; if (e.penId === 'partenza') e.pen = 0; return 'ripulita'; } }
      else if (crossUp) { e.leg = 'bolina'; e.wp = 0; return 'partito'; } else if (q[0] < 0 && a >= 0) return 'fuori';
    } else if (e.leg === 'bolina') { // boa a sinistra: passa sopra la boa da destra a sinistra
      if (a > this.len && a < this.len + 90 && q[1] > 0 && r <= 0) { e.leg = 'poppa'; e.wp = 0; return 'boa'; }
      if (q[0] < this.len + 22 && a >= this.len + 22) return 'nongirata';
    } else if (e.leg === 'poppa') {   // passa sotto la boa da sinistra a destra
      if (a < -this.low && a > -this.low - 90 && q[1] < 12 && r >= 12) { e.wp = 0; if (e.lap < this.laps) { e.lap++; e.leg = 'bolina'; return 'boa'; } e.leg = 'arrivo'; return 'boa'; }
      if (q[0] > -this.low - 22 && a <= -this.low - 22) return 'nongirata';
    } else if (e.leg === 'arrivo') { if (crossUp && e.pen > 0) return 'arrivopen'; if (crossUp) { e.leg = 'fine'; e.done = true; e.time = clock; return 'arrivo'; } if (q[0] < 0 && a >= 0) return 'mancato'; }
    return null;
  }
  // il 360: gennaker giu', lontano dagli altri, poi strambata e virata dalla stessa parte
  paga(e, ai, altri) {
    const b = e.b, g = ai.goal; ai.noGen = true; ai.hoistWant = false; e.at = (e.at || 0) + .1; if (!e.fase) { e.fase = 1; e.at = 0; }
    if (e.fase === 1) { g.mode = 'libero'; g.side = b.windSide; g.twa = b.K.dueFili ? 132 * D : clamp(Math.abs(b.TWA), 60 * D, 130 * D); if (b.K.dueFili) { if (e.at < .15) e.penSu = Math.abs(b.TWA) < 95 * D; if (e.penSu && b.hoist < .3) { g.mode = 'bolina'; g.twa = null; } } if (b.hoist > .02 && e.at < 14) return; if (inFlotta(this, b) ? e.at < 45 && !sgombro(b, altri) : e.at < 16 && elenco(altri).some(o => { const I = incrocio(b, o); return Math.hypot(o.x - b.x, o.y - b.y) < 11 || (I.t < 6 && I.d < 8); })) { this.evita(e, ai, altri, 1); return; } if (b.K.dueFili ? ai.manT > 4 && ai.upT > 12 && b.u > (ai.twsS > 14 * KN ? 3.6 : 2.4) && Math.abs(b.sb) < .2 || e.at > 50 && ai.upT > 12 : ai.manT > 1 && b.u > 1.4) { ai.request('giro'); e.fase = 2; e.at = 0; } } else if (!ai.gG && e.at > 3 && ai.manT > .5) e.fase = 0; // se il giro non basta si ricomincia
  }
  // Due rotte che si incrociano: chi non ha la precedenza cambia rotta quel tanto che basta, chi ce l'ha la tiene e si scansa solo all'ultimo.
  // Ogni rotta possibile si prova per dieci secondi: la barca ci mette a girare e a cambiare velocita', gli altri tirano dritto. Si prende quella che costa meno; una volta scelta, cambiare idea costa
  evita(e, ai, altri, forza) {
    if (inFlotta(this, e.b)) return scansa(this, e, ai, altri, forza); if (ai.man) return false; const b = e.b, g = ai.goal, w = b.windSide, gen = b.hoist > .3, [ma, mr] = this.target(e), db = Math.hypot(b.x - ma, b.y - mr), zona = this.mira(e).boa && db < 24, stretto = zona ? .74 : 1, V0 = Math.max(1.2, Math.hypot(b.u, b.v)), sb = Math.sin(b.psi), cb = Math.cos(b.psi), Q = []; let io = false;
    // alla boa passa prima chi ci e' piu' vicino (regola 18); di bolina, su mure opposte, no
    for (const o of elenco(altri)) { const I = incrocio(b, o); if (I.dist > 60) continue; let chi = o.mode !== 'sail' ? 1 : precedenza(b, o, { penA: e.pen > 0, penB: false }).chi; if (zona && !(e.pen > 0) && o.mode === 'sail' && (e.leg !== 'bolina' || o.windSide === w)) { const d = Math.hypot(o.x - ma, o.y - mr); if (d < 24 && Math.abs(d - db) > .6) chi = db - d; } const vo = Math.hypot(o.u, o.v), fermo = V0 > 2.4 && vo < 1.7 && vo < V0 * .5, mio = chi > 0 || !!forza || fermo; if (mio ? I.t > (chi > 0 || forza ? 11 : 8) && !e.dev : I.t > 2.4 + .25 * Math.max(0, V0 - 3) || I.d > 3.4) continue; Q.push(this.va(o, b, mio ? (chi > 0 || forza ? 7 * (ai.modo?.spazio ?? 1) : 5.5) * stretto : 3.4)); io ||= mio; } // stretto: girando la boa si sta tutti piu' vicini; fermo: chi non si muove quasi (gira, si riprende da una scuffia) non si puo' scansare, e chi arriva veloce gli gira al largo anche se avrebbe ragione
    for (const [x, y, q] of this.scogli(e)) { if (this.corrente) { const p = scoglio(this, b, x, y, q, V0, sb, cb, PASSI.length, TRATTO); if (p) { Q.push(p); io = true; } continue; } const dx = x - b.x, dy = y - b.y, k = clamp((dx * sb + dy * cb) / V0, 0, 9); if (k < 7 && Math.hypot(dx - sb * V0 * k, dy - cb * V0 * k) < q) { Q.push({ x: PASSI.map(() => dx), y: PASSI.map(() => dy), q }); io = true; } }
    // scafo contro scafo da piu' di un secondo, tutti e due in corsa: girare non serve, l'altro gira insieme. Si lascano le vele e lo si lascia scorrere avanti
    { const o = elenco(altri).find(o => o.mode === 'sail' && Math.hypot(o.x - b.x, o.y - b.y) < 2.4); if (!o) e.tocca = null; else if (e.tocca == null) e.tocca = b.t; else if (b.t - e.tocca > 1.2 && !gen && Math.hypot(o.u, o.v) > 1.2) { const a = (o.x - b.x) * sb + (o.y - b.y) * cb; if (a > -1.2) { e.dev = 0; e.fr = g.frena = true; g.mode = 'libero'; g.side = w; g.twa = clamp(Math.abs(b.TWA), upTWA((ai.twsF || b.w.tws) / KN, b.scheda), 95 * D); g.hold = false; return true; } } }
    if (!Q.length) { e.dev = 0; e.fr = false; return false; } const kv = (ai.twsS || b.w.tws) / KN, up = upTWA((ai.twsF || b.w.tws) / KN, b.scheda), want = clamp(g.twa || (g.mode === 'bolina' ? up : 138 * D), up - 4 * D, 165 * D), forza1 = t => (t < 36 * D ? .4 : t < up - 5 * D ? .75 : t > 70 * D && !gen ? 1.2 : 1), Vn = Math.min(V0 / forza1(Math.abs(b.TWA)), V0 * 1.6), gira = gen ? .30 : .50; // Vn: velocita' piena; gira: radianti al secondo
    // quanto manca allo spazio che serve, andando a t gradi dal vento con una parte f della velocita' piena. gia: chi e' gia' addosso conta fra due secondi, cosi' vince la rotta che apre prima
    const manca = (t, f) => { const h = b.w.twd - w * t, vf = Vn * f, dt = TRATTO; let a = b.psi, v = V0, x = 0, y = 0, c = 0; for (const o of Q) { o.m = 1e9; o.t = 0; o.gia = Math.hypot(o.x[0], o.y[0]) < o.q * .6 ? 5 : 0; } for (let k = 1; k <= 22; k++) { a += clamp(wrap(h - a), -gira * dt, gira * dt); v += (vf - v) * dt / 2.2; x += Math.sin(a) * v * dt; y += Math.cos(a) * v * dt; for (const o of Q) { const d = Math.hypot(o.x[k] - x, o.y[k] - y); if (d < o.m && k > o.gia) { o.m = d; o.t = k * dt; } } } for (const o of Q) if (o.m < o.q) c += (o.q - o.m) * lerp(60, 18, clamp((o.t - 4) / 5, 0, 1)); return c; };
    let best = null; const pr = (c, t, k, f) => { if (!best || c < best.c) best = { c, t, k, f }; }; const alto = gen && b.K.dueFili ? dnTWA(kv, b.scheda) - lerp(30, 7, smooth(10, 18, kv)) * D : 27 * D; for (let k = 0; k <= 13; k++) for (const s of k ? [1, -1] : [1]) { const t = want + s * k * 9 * D; if (t < alto || t > 168 * D) continue; pr(k * 9 + (e.dev && !e.fr ? Math.min(15, Math.abs(s * k - e.dev) * 4) : 0) + (t < up - 5 * D ? 14 : 0) + manca(t, forza1(t)), t, s * k, false); }
    if (io && Math.abs(b.TWA) < 95 * D) for (const t of [want, Math.max(up, Math.abs(b.TWA))]) pr(34 - (e.fr ? 14 : 0) + manca(t, .3), t, 1, true); // oppure si lascano le vele e si lascia passare: dal traverso in giu' non serve, la barca non rallenta
    if (io && best.c > 40 && g.mode !== 'lasco' && Math.abs(b.TWA) < 62 * D && ai.manT > 6 && b.u > 1.8 && e.leg !== 'via' && elenco(altri).every(o => this.libera(e, ai, o, -w, 6.5))) { e.dev = 0; e.fr = g.frena = false; g.side = -w; g.mode = 'bolina'; g.twa = null; return true; } // scansarsi costerebbe piu' di una virata, e per virare c'e' posto
    e.fr = best.f; g.frena = best.f; e.dev = best.k; if (!best.k) return false; g.mode = 'libero'; g.side = w; g.twa = best.t; g.hold = false; return true;
  }
  // dove sara' un'altra barca nei prossimi dieci secondi, vista da b: finisce la curva che sta facendo e poi tira dritto
  va(o, b, q) { const lO = o.v * Math.cos(o.sb), r = clamp(o.r || 0, -.7, .7), X = [o.x - b.x], Y = [o.y - b.y]; for (let k = 1; k < PASSI.length; k++) { const h = o.psi + r * Math.min(k * TRATTO, 1.6) * .8, s = Math.sin(h), c = Math.cos(h); X.push(X[k - 1] + (o.u * s + lO * c) * TRATTO); Y.push(Y[k - 1] + (o.u * c - lO * s) * TRATTO); } return { x: X, y: Y, q }; }
  // quello che sta fermo e non e' la boa da girare: comitato, boa della linea, l'altra boa. x, y e a quanti metri dal centro si passa
  scogli(e) { const via = e.leg === 'via' || e.leg === 'arrivo', due = e.b.K.dueFili; return [[...this.com, via ? 5 : 7], [...this.pin, via ? (due ? 3.4 : 2.6) : 4.5], ...(e.leg === 'bolina' ? [[...this.leeMark, 5]] : e.leg === 'poppa' ? [[...this.windMark, 5]] : [])]; }
  // imposta la meta del computer
  steer(e, ai, clock, altri) {
    const g = ai.goal, L = elenco(altri); g.frena = false; if (this.corrente) nellAcqua(this, e, ai, clock, L, () => this.meta(e, ai, clock, altri)); else this.meta(e, ai, clock, altri); if (inFlotta(this, e.b)) e.b.in360 = e.pen > 0 && e.fase === 2; if (e.pen > 0 && e.fase === 2) { tieni(this, e, ai, L); return; } ripensa(this, e, ai, L); if (ai.man) { ai.dA = 0; return; } if (e.leg === 'fine') { ai.dA = 0; this.evita(e, ai, L, 1); return; } if (L.length) this.aria(e, ai, clock, L); else ai.dA = 0;
    primaStringe(this, e.b, ai); const sopra = e.leg === 'bolina' && e.b.windSide < 0 && this.ar(e.b.x, e.b.y)[0] > this.len + 1; // sopra la boa di bolina, venendo da sinistra: li' si vira appena c'e' un buco, e intanto si rallenta
    if (g.side !== e.b.windSide && !L.every(o => this.libera(e, ai, o, g.side, sopra ? (e.aspetta > 3 ? 4.6 : 6) : e.aspetta > 9 ? 5.5 : 8.5)) && (e.aspetta = (e.aspetta || 0) + .1) < (sopra ? 9 : 30)) { g.frena = sopra; g.side = e.b.windSide; if (g.mode === 'bolina' || g.twa === null) { } } else if (g.side === e.b.windSide) e.aspetta = Math.max(0, (e.aspetta || 0) - .05);
    this.evita(e, ai, L); this.stacca(e, ai, L); if (this.luogo) staLargo(this, e, ai); annuncia(this, e.b, ai);
  }
  // Due scafi appoggiati che spingono uno contro l'altro restano attaccati anche un minuto: dopo un secondo e mezzo il computer gira la prua dalla parte libera; se di la' c'e' il vento, lascia andare le vele e si lascia sfilare
  stacca(e, ai, L) {
    const b = e.b, g = ai.goal, w = b.windSide; let v = null, d = 2.5; for (const o of L) { const q = Math.hypot(o.x - b.x, o.y - b.y); if (q < d && o.mode === 'sail') { d = q; v = o; } }
    e.colla = v ? (e.colla || 0) + .1 : Math.max(0, (e.colla || 0) - .3); if (v) e.fianco = Math.sign((v.x - b.x) * Math.cos(b.psi) - (v.y - b.y) * Math.sin(b.psi)) || 1; if (e.colla > 1.5) { e.colla = -2; e.molla = 3.5; }
    if (e.molla > 0 && inFlotta(this, b) && Math.abs(b.TWA) < 37 * D) { e.molla -= .1; g.hold = g.frena = false; g.mode = 'libero'; g.side = e.fianco; g.twa = 62 * D; return; } // fermi prua al vento uno contro l'altro: ognuno cade dalla sua parte
    if (e.molla > 0) { e.molla -= .1; const t = Math.abs(b.TWA) + e.fianco * w * 35 * D; g.hold = false; g.mode = 'libero'; g.side = w; g.frena = t < 42 * D; g.twa = g.frena ? Math.abs(b.TWA) : Math.min(t, 162 * D); }
  }
  // Aria sporca. Due volte al secondo si pesano in metri le cose che si possono fare: restarci, girare, poggiare o stringere un filo per uscirne. Si gira solo se conviene davvero e da un po', mai due volte di fila.
  // Quando si gira per altri motivi si guarda prima se di la' c'e' una corsia pulita, altrimenti si aspetta qualche secondo. In poppa chi sta dietro mette la sua ombra su chi sta davanti
  aria(e, ai, clock, L) {
    const b = e.b, g = ai.goal, K = ai.k.aria, side = b.windSide, su = e.leg === 'bolina' && g.mode === 'bolina', giu = e.leg === 'poppa' && g.mode === 'lasco', A = e.ar || (e.ar = { n: 0, t: 0, via: 0, lato: 0, tieni: false, attesa: 0, fino: 0, gia: 0, R: {} });
    if (!b.scie || !K || e.pen > 0 || e.wp || !(su || giu) || b.mode !== 'sail' || b.genBusy || clock < 4) { ai.dA = 0; A.t = A.via = A.attesa = 0; A.tieni = false; return; } if (A.lato !== side) { A.lato = side; A.via = A.t = A.attesa = 0; A.tieni = false; ai.dA = 0; }
    const vuole = g.side !== side; if (A.n++ % 5 === 0) {
      const [a, r] = this.ar(b.x, b.y), gen = b.hoist > .5, kn = (ai.twsS || b.w.tws) / KN, manca = su ? this.len - a : a + this.low, v = b.ar; A.gia = Math.max(0, A.gia - .012); let q = null, d = 45; if (giu && gen && K.uso && manca > 70) for (const o of L) { const k = Math.hypot(o.x - b.x, o.y - b.y); if (k < d && o.mode === 'sail' && this.ar(o.x, o.y)[0] < a - 3) { d = k; q = o; } }
      const R = scelte(b, b.scie, { twa: su ? upTWA(kn, b.scheda) : gen ? dnTWA(kn, b.scheda) : senza(b.scheda, kn, 140), gira: costoGiro(kn, su, gen, b.scheda) * (manca > 110 && Math.abs(r) < 90 ? .75 : 1), contro: q, uso: K.uso }, A.R), piega = R.poggia < R.orza ? 'poggia' : 'orza', m = R[piega];
      if (vuole) { A.tieni = R.nuova - R.tieni > 3 && A.attesa < (manca < 90 ? 3 : 8); A.attesa += A.tieni ? .5 : 0; } else { A.tieni = false; A.attesa = Math.max(0, A.attesa - .1); }
      const puo = !vuole && ai.manT > 12 && a > 12 && b.u > 1.6 && !e.dev && manca > (su ? 50 : 80) && r * side < 120, caro = g.twa ? 12 : 0, G = R.tieni - R.gira - caro; // gia' in rotta per la boa: girare costa il doppio
      A.t = puo && G > K.m * (1 + A.gia) && R.gira + caro < m - .5 ? A.t + .5 : Math.max(0, A.t - .5); if (A.t >= K.s) { A.via = clock + 5; A.t = 0; A.gia++; }
      if (ai.dA) { if (clock > A.fino || (Math.abs(v.perso) < .015 && Math.abs(v.giro) < 1 * D && !q)) ai.dA = 0; } else if (!vuole && !g.twa && manca > 45 && R.tieni - m > K.m * .4 + (giu ? 1.2 : 0) && (!b.onPlane || giu)) { ai.dA = (piega === 'poggia' ? (su ? 8 : 6) : su ? -4 : -7) * D; A.fino = clock + PIEGA; }
    }
    if (A.via > clock) g.side = -side; else if (vuole && A.tieni) g.side = side;
  }
  // si puo' virare o strambare adesso senza finire davanti a qualcuno? Si guarda avanti dieci secondi
  libera(e, ai, o, lato, posto = 8.5) {
    if (inFlotta(this, e.b)) return ceposto(this, e, ai, o, lato, posto); const b = e.b, su = Math.abs(b.TWA) < 95 * D, kn = (ai.twsF || b.w.tws) / KN, t = su ? upTWA(kn, b.scheda) : 140 * D, V = Math.max(2, Math.hypot(b.u, b.v)), h1 = b.w.twd - lato * t, s0 = Math.sin(b.psi), c0 = Math.cos(b.psi), s1 = Math.sin(h1), c1 = Math.cos(h1), sO = Math.sin(o.psi), cO = Math.cos(o.psi), lO = o.v * Math.cos(o.sb), ox = o.u * sO + lO * cO, oy = o.u * cO - lO * sO; if (Math.hypot(o.x - b.x, o.y - b.y) > 60) return true;
    let x = b.x, y = b.y, X = o.x, Y = o.y; for (let k = 0; k < 20; k++) { const f = clamp(k / 7, 0, 1), v = V * (k < 9 ? .62 : .85) * .5; x += (s0 * (1 - f) + s1 * f) * v; y += (c0 * (1 - f) + c1 * f) * v; X += ox * .5; Y += oy * .5; if (k > 3 && Math.hypot(X - x, Y - y) < posto) return false; } return true;
  }
  // Gli ultimi cento metri prima della boa di bolina, che si lascia a sinistra: ci si passa sopra da destra a sinistra, mure a dritta.
  // Conta la strada vera, scarroccio compreso: dove si attraversa l'asse della boa andando avanti cosi', e dove dopo una virata. Se si passa sopra con qualche metro si va; se si finirebbe addosso si poggia un filo e si passa sotto.
  // Chi arriva da sinistra passa sopra, va avanti di una barca e mezza e vira li'
  bolina(e, ai, a, r, up, side, kn, altri) {
    const b = e.b, g = ai.goal, sh = wrap((ai.twdS ?? b.w.twd) - this.dir), V = Math.max(2, b.u), tw = Math.abs(b.TWA), lee = Math.atan2(Math.abs(b.v), Math.max(1, b.u)), tr = e.tr = clamp(e.tr === undefined ? up + 5 * D : e.tr + (tw < up + 9 * D && b.u > 1.8 ? tw + lee - e.tr : 0) * .04, up + 2 * D, up + 12 * D), M = this.len, gira = ai.manT > 4 && b.u > 1.6 && r * side < 130;
    const passa = (x, y, s) => { const t = sh - s * tr, q = -y / (Math.sin(t) || 1e-6); return q > 0 ? x + Math.cos(t) * q - M : 99 * Math.sign(x - M); }; // quanto sopra la boa si attraversa il suo asse, sulle mure s
    const t0 = sh - side * tr, t1 = sh + side * tr, x1 = a + Math.cos(t0) * V * 1.1 + Math.cos(t1) * V * .8, y1 = r + Math.sin(t0) * V * 1.1 + Math.sin(t1) * V * .8; // dove si sara' a virata finita
    ai.noGen = true; g.side = side; g.mode = 'bolina'; g.twa = null; const verso = r * side > 0, h = passa(a, r, side); // verso: ci si sta avvicinando all'asse
    const gente = inFlotta(this, b) && affollata(this, this.windMark, altri), folla = side < 0 && gente && a < M - 14, alto = side < 0 && gente && !folla, sotto = (!!this.sotto || folla) && side < 0, giu = folla ? 28 : 6, largo = side > 0 ? 3.4 : alto ? 24 : 4.4; // gente: con tante barche alla boa si passa ben sotto, e si vira dietro alla fila di chi arriva da destra; chi e' gia' troppo in su passa ben sopra (alto). In mezzo c'e' chi l'ha girata e poggia. sotto: chi arriva da sinistra passa sotto la boa e vira di la', come vuole la regola 28 (js/percorsi.js)
    if (verso && h > largo && !sotto) { const A = M + (side > 0 ? 4 : alto ? 24 : 5.5) - a, T = side * wrap(sh - Math.atan2(-r, A)); if (A > 0 && h > largo + 4 && T > up + 5 * D) { g.twa = T; if (T > up + 11 * D) g.mode = 'libero'; } return; }
    if (verso && side > 0 && h <= largo && !this.sotto && inFlotta(this, b)) { // corti di poco, mure a dritta: si stringe quel tanto che basta, costa un secondo o due. Se non basta, due virate corte finche' si e' lontani: passare sotto la boa e tornarci sopra ne costa dieci
      const T = wrap(sh - Math.atan2(-r, M + largo + .5 - a)) - lee; if (T > up - (r < 9 ? 11 : 6) * D) { g.mode = 'libero'; g.twa = Math.min(T, up); return; } if (gira && r > 26 && r < 80) { g.side = -1; return; }
    }
    if (verso && !alto && h > .5 - giu && (Math.abs(r) < 45 || sotto)) { g.mode = 'libero'; g.twa = clamp(side * wrap(sh - Math.atan2(-r, M - giu - a)) - lee, up, (folla ? 84 : 125) * D); } // la prenderebbe in pieno: si mira a sei metri sotto
    const h1 = passa(x1, y1, -side), d = Math.abs(y1);
    if (this.sotto && side > 0) { // la regola 28 presa sul serio: mure a dritta non ci si arriva per poco e si e' ancora a destra della boa: due virate corte, o l'ultimo pezzo stretti sull'abbrivio
      if (verso && h <= largo) { if (h > -.5 && r < 9 && b.u > 1.4) { g.mode = 'libero'; g.twa = up - 11 * D; return; } if (h < 2 && r > 5 && gira) { g.side = -1; g.mode = 'bolina'; g.twa = null; return; } if (h > 0) { g.mode = 'bolina'; g.twa = null; return; } }
      else if (!verso && r > -60 && h1 > -6) { g.mode = 'libero'; g.twa = 150 * D; if (tw > 84 * D && ai.manT > 2) g.side = -1; return; } // passata sotto la boa: si poggia, si stramba e si torna indietro sotto di lei
    }
    if (gira && (side > 0 ? y1 < 0 : y1 > 0) && (side > 0 && gente ? h1 > -75 && h1 < -12 || h1 > 22 + .05 * d : h1 > (side > 0 ? 5 : 4) + .05 * d + (b.K.dueFili ? 4 * smooth(12, 18, kn) + 4 * smooth(19, 24, kn) : 0))) { g.side = -side; g.mode = 'bolina'; g.twa = null; return; } // con tanta vela e vento forte, appena virato si va piano e si scade per tre secondi: si vira qualche metro piu' avanti, chi arriva corto passa sotto la boa e perde un quarto di minuto
    if (side < 0 && a > M + 2 && r > (alto ? 12 : 3.5) && r < 60) { g.side = 1; return; } // passata sopra venendo da sinistra: si vira
    if (gira && r * -side > 115) g.side = -side;
  }
  // Prima del via ognuno va verso il suo posto sulla linea, senza planare, e regola la velocita' per passarci quando suona: chi e' in anticipo molla le vele e aspetta, chi e' in ritardo tira.
  // ai.lateStart: secondi di anticipo che si prende; sotto zero e' prudente
  partenza(e, ai, clock, a, r, up, side, kn) {
    const b = e.b, g = ai.goal, [su, lato] = sale(kn, b.scheda), V = Math.hypot(su, lato) / 30; e.rv ??= clamp(r - lato * 1.07, 6.5 - this.w, this.w - 6.5); // rv: dove si taglia la linea, a chi non ha scelto un posto tocca quello da cui viene
    const shift = wrap((b.ar.twd || b.w.twd) - this.dir), da = Math.max(1, -a), T = wrap(Math.atan2(r - e.rv, da) + shift * .8), lee = Math.atan2(Math.abs(b.v), Math.max(1, b.u)), D0 = Math.hypot(da, r - e.rv), due = b.K.dueFili, t = D0 / Math.max(V, due ? .3 * V + .7 * b.u : (V + b.u) / 2) + 2 * clamp(1 - b.u / (.8 * V), 0, 1) + (ai.lateStart || 0); g.piano = true;
    if (side > 0) { g.mode = 'libero'; g.twa = clamp(T - lee, up - 4 * D, 85 * D); } // dritti al proprio posto; se e' un filo piu' su di dove si riesce a stringere, si stringe quanto si puo'
    if (clock < -t && a < -5) { g.hold = true; g.twa = null; return; } if (clock < -1 && a > (due ? -7 : -4) + (ai.lateStart || 0)) { g.frena = true; } // troppo presto: si frena prima della linea
    if ((r < -this.w + 7 || due && a < -6 && r < -this.w + 20 && r + a * lato / su < -this.w + 3) && side > 0) { g.side = -1; g.mode = 'bolina'; g.twa = null; } else if (r > this.w - 7 && side < 0) { g.side = 1; g.mode = 'bolina'; g.twa = null; }
  }
  // la meta e basta, per chi deve dare consigli: dove l'acqua corre ragiona come il marinaio al computer, che sa dove la corrente lo portera' (js/stratega.js)
  testa(e, ai, clock) { if (this.corrente) nellAcqua(this, e, ai, clock, [], () => this.meta(e, ai, clock)); else this.meta(e, ai, clock); }
  meta(e, ai, clock, altri) {
    const b = e.b, g = ai.goal, M = this.corrente ? corsia(this, e, ai) : ai.modo, [a, r] = this.ar(b.x, b.y), kn = (ai.twsF || b.w.tws) / KN, up = upTWA(kn, b.scheda), side = Math.sign(b.TWA) || 1; g.hold = false; g.twa = null; g.piano = g.preciso = false;
    if (b.mode !== 'sail' || ai.man) return;
    // il 360 si fa lontano dalle boe: prima si finisce di girarla
    if (e.pen > 0 && clock > 0 && e.leg !== 'fine') { const vicino = !e.fase && [[this.len, 0], [-this.low, 12], [0, -this.w], [0, this.w]].some(q => Math.hypot(a - q[0], r - q[1]) < (inFlotta(this, b) ? 45 : 27)) && (e.vb = (e.vb || 0) + .1) < 25; if (!vicino) { this.paga(e, ai, altri); return; } } else { e.fase = 0; e.vb = 0; ai.gG = null; }
    let A; // punto da raggiungere, in (a, r)
    if (e.leg === 'fine') { ai.noGen = true; g.mode = 'libero'; g.side = side; g.twa = 70 * D; return; } // arrivato: se ne va di lato, fuori dai piedi di chi regata ancora
    if (e.leg === 'via') {
      ai.noGen = true; g.mode = 'bolina'; if (!e.ocs && !e.torna && (clock < 0 || a < 0 && a > -70 && Math.abs(r) < this.w - 2)) { this.partenza(e, ai, clock, a, r, up, side, kn); return; }
      if (e.ocs && clock > 0) { g.mode = 'lasco'; g.twa = 130 * D; return; }
      if (clock > 0 && a > 1.5) e.torna = true; else if (a < -6 && Math.abs(r) < this.w - 8) e.torna = false;
      if (e.torna) { const due = b.K.dueFili, da = (due ? -16 : -10) - a, dr = (due && a > -12 && Math.abs(r) > this.w ? Math.sign(r) * (this.w + 18) : clamp(r, -this.w + 14, this.w - 14)) - r, t = wrap(Math.atan2(-dr, da)); g.mode = 'libero'; g.side = Math.abs(t) > 150 * D ? side : Math.sign(t) || 1; g.twa = clamp(Math.abs(t), up, 150 * D); return; } // passato fuori dalla linea: si torna sotto, dentro i due segni. Chi arriva da fuori gira largo dalla barca del comitato
      if (r < -this.w + 7 && side > 0) g.side = -1; else if (r > this.w - 7 && side < 0) g.side = 1; return;
    }
    if (e.leg === 'bolina' && e.wp === 0 && a > this.len + 3 && r < 16 && r > (a > this.len + 6 ? 0 : 3)) e.wp = 1; if (e.leg === 'bolina' && e.wp === 1 && (a < this.len + .5 || r < -1)) e.wp = 0; // non l'ha girata: si riprova
    if (e.leg === 'bolina' && e.wp === 1 && side < 0 && Math.abs(b.TWA) > 74 * D) { ai.noGen = true; g.side = -1; g.mode = 'libero'; g.twa = up + 6 * D; return; } // sopra la boa mure a sinistra: prima si orza, poi si vira. Strambando si tornerebbe sotto
    if (e.leg === 'bolina' && e.wp === 0 && a > this.len - 110 && a < this.len + 40 && Math.abs(r) < 120) { this.bolina(e, ai, a, r, up, side, kn, altri); return; }
    if (e.leg === 'poppa' && e.wp === 1 && r > 14) e.wp = 0; // e' passata sopra la boa di poppa: si torna a sinistra e si riprova
    if (e.leg === 'poppa' && e.wp === 0 && a < -this.low + 2 && r < 9) e.wp = 1; // il punto si sceglie dopo aver deciso a che punto della boa si e': al contrario, passata la boa, per un istante si puntava ancora quello di prima e si virava invece di poggiare
    if (e.leg === 'bolina') A = e.wp === 0 ? [this.len + 6, 8] : [this.len + 9, -14]; else if (e.leg === 'poppa') { const Q = b.K.dueFili ? 4 : 0; A = e.wp === 0 ? [-this.low - 1, 2.5] : [-this.low - 11, 22]; if (e.wp === 0 && r > 13 && a > -this.low + 1 && A[0] + (a - A[0]) * 9.5 / (r - 2.5) < -this.low + 5.5 + Q) A = [-this.low + 6.5 + Q, 9]; g.preciso = Q > 0 && Math.hypot(a + this.low, r - 12) < 60; } // chi arriva da destra attraversa sopra la boa, non addosso
     else { // l'arrivo si taglia dal basso: chi e' finito sopra senza tagliarlo (passato fuori dai segni, o con un giro ancora da fare) torna sotto, dentro i due segni, e risale
      if (a > 1.5) e.sopra = true; else if (a < -6 && Math.abs(r) < this.w - 4) e.sopra = false; if (e.sopra) { const da = (b.K.dueFili ? -16 : -10) - a, dr = clamp(r, -this.w + 10, this.w - 10) - r, t = wrap(Math.atan2(-dr, da)); ai.noGen = true; g.mode = 'libero'; g.side = Math.abs(t) > 150 * D ? side : Math.sign(t) || 1; g.twa = clamp(Math.abs(t), up, 150 * D); return; } A = [6, 0]; }
    const da = A[0] - a, dr = A[1] - r, dist = Math.hypot(da, dr);
    // angolo della meta rispetto al vento medio; positivo = vento da dritta (la meta e' a sinistra)
    const shift = wrap((b.ar.twd || b.w.twd) - this.dir), T = wrap(Math.atan2(-dr, da) + shift * .8), aT = Math.abs(T), sT = Math.sign(T) || 1;
    if (ai.prima > 0 && e.leg === 'poppa' && e.wp === 0) { g.mode = 'lasco'; g.twa = null; g.side = -side; return; } // ha gia' deciso di strambare e sta ammainando: non ci ripensa, se no riissa, passa la layline e ricomincia
    const q = b.scheda.marinaio?.giu, vicini = q || this.luogo; ai.noGen = !(e.leg === 'poppa' && e.wp === 0 && dist > (q ? q[0] + b.u * q[1] : 62 + b.u * 3) * (M?.giu ?? 1)) || (e.leg === 'poppa' && a < -this.low + 20) || troppo(b, ai.twsS || b.w.tws) || !!q && e.pen > 0;
    if (e.wp === 1 && e.leg === 'poppa' && sT !== side && Math.abs(b.TWA) < 95 * D && a > -this.low - 18) { g.side = side; g.mode = 'libero'; g.twa = 150 * D; return; } // appena sotto la boa e al contrario, stretti al vento: virando si risale e le si passa sopra. Prima si poggia, poi si stramba
    if (e.wp === 1) { g.side = sT; g.mode = 'libero'; g.twa = clamp(aT, up, 160 * D); if (g.twa <= up + .03) { g.mode = 'bolina'; g.twa = null; } if (sT !== side && aT > 150 * D) g.side = sT; return; }
    if (aT < 95 * D && (e.leg !== 'poppa')) {
      g.mode = 'bolina'; const lay = up + 4.5 * D;
      if (sT === side) { if (aT > lay + 1 * D) { g.twa = aT; if (aT > up + 12 * D) g.mode = 'libero'; } g.side = side; }  // si arriva: punta alla boa
      if (aT <= lay || sT !== side) {
        g.side = side; const other = sT !== side && aT > lay, wide = Math.abs(r) > 150 && Math.sign(r) === -side && Math.sign(dr) === side, shifty = shift * side < -(M?.salto ?? 7) * D && ai.manT > (M?.pausa ?? 18) && dist > 90, x = r / Math.max(30, (this.len - a) * Math.tan(up + 6 * D)); // x: -1 e 1 sono le due layline
        if (ai.manT > 4 && b.u > 1.6 && (other || wide || shifty || M?.corsia && clock > 4 && ai.manT > 11 && dist > 60 && (side > 0 ? x < M.corsia[0] : x > M.corsia[1]))) g.side = -side;
      }
    } else {
      const dn = b.hoist > .5 ? (ai.tecNow === 'onda' ? 131 * D : dnTWA((ai.twsS || b.w.tws) / KN, b.scheda)) : senza(b.scheda, (ai.twsS || b.w.tws) / KN, 138); g.mode = 'lasco';
      const lay = dn - 5 * D, V = Math.max(1.5, b.u), T2 = e.leg === 'poppa' ? wrap(Math.atan2(-dr, vicini && e.wp === 0 ? Math.min(da + V * (6.5 - 2.5 * smooth(2.5, 6, V)), -5) : da + V * (6.5 - 2.5 * smooth(2.5, 6, V))) + shift * .8) : T, s2 = Math.sign(T2) || 1; // T2: la meta vista da dove si sara' a strambata finita, piu' sotto
      if (sT === side && aT < lay) { g.mode = 'libero'; g.twa = Math.max(aT, 80 * D); g.side = side; }
      else if (vicini && e.leg === 'poppa' && ai.noGen && dist < 90 && (sT === side && aT < 168 * D || side < 0 && r + .3 * (a + this.low) < 7)) { g.mode = 'libero'; g.twa = sT === side ? Math.min(aT, 160 * D) : 163 * D; g.side = side; } // il gennaker scende e la boa e' li' sotto: ci si va diritti anche se e' bassa, senza due strambate in trenta metri
      else if (vicini && e.leg === 'poppa' && ai.noGen && dist < 60 && side < 0 && r < 10) { if (a + this.low > 24 && ai.manT > 3) g.side = 1; else { g.mode = 'libero'; g.side = side; g.twa = 100 * D; } } // di qui la boa non si passa piu' dalla parte giusta: si stramba subito, e se non c'e' posto le si passa sopra e si torna
      else { const x = (r - 12) / Math.max(30, (a + this.low) * Math.tan(Math.PI - dn)); g.side = side; if (s2 !== side && Math.abs(T2) < lay + 2 * D && ai.manT > 5) g.side = -side; else if (Math.abs(r) > 140 && Math.sign(r) === -side && ai.manT > 8) g.side = -side; else if (M?.poppa && e.leg === 'poppa' && ai.manT > 11 && dist > 90 && !b.genBusy && (side > 0 ? x < M.poppa[0] : x > M.poppa[1])) g.side = -side; }
    }

  }
}
