// I percorsi oltre al bastone. Un percorso e' un elenco di gambe: ognuna ha la boa da passare (o le due di un cancello), da che parte la si lascia, e che cosa e' per chi naviga: bolina, lasco, poppa. Nessun codice grafico.
// Il bastone resta in ai.js (Race), numero per numero quello di sempre. Qui ci sono gli altri: come sono fatti, quando una boa e' girata davvero, e come li naviga il computer. Di bolina e in poppa usa la stessa testa del bastone: ogni gamba la guarda come se fosse la sua (vista).
// Dove stanno le cose si dice in metri [a, r]: a verso il vento dalla linea di partenza, r a destra guardando il vento. Da dove vengono le misure: docs/FONTI.md, «I percorsi»
import { Race, upTWA, dnTWA, senza, troppo, posti, schiera, PASSO } from './ai.js';
import { incrocio } from './urti.js';
import { nellAcqua, staLargo } from './stratega.js';
import { WindField, clamp, lerp, smooth, wrap, KN } from './wind.js';
import { T } from './lingua.js';
const D = Math.PI / 180, per = (p, q) => p[0] * q[0] + p[1] * q[1], meno = (p, q) => [p[0] - q[0], p[1] - q[1]], piu = (p, q, k = 1) => [p[0] + q[0] * k, p[1] + q[1] * k], uno = p => { const l = Math.hypot(p[0], p[1]) || 1; return [p[0] / l, p[1] / l]; };
const sinistra = p => [p[1], -p[0]], destra = p => [-p[1], p[0]], verso = (gradi, lato) => [Math.cos(gradi * D), lato * Math.sin(gradi * D)]; // un quarto di giro a sinistra e a destra; una rotta a tanti gradi dal vento, lato 1 verso destra

// quali ci sono, nell'ordine del menu
export const PERCORSI = { bastone: 'Bastone', trapezio: 'Trapezio', slalom: 'Slalom', lunga: 'Lunga distanza', staffetta: 'Staffetta' };
// la lunga distanza ha le boe nei posti veri del Garda: altrove non c'e'
export const percorsoBuono = (p, luogo) => (Object.hasOwn(PERCORSI, p || '') && !(p === 'lunga' && luogo && luogo !== 'garda') ? p : 'bastone');
const ARANCIO = 0xff6a13, GIALLA = 0xffd21f; // arancio si lascia a sinistra, gialla a dritta, come nella sfida dello slalom. Nel trapezio, dove stanno tutte a sinistra, e' giallo il cancello

// ---------- come sono fatti ----------
// L: metri del menu (180, 260, 360), giri, w: mezza linea di partenza, B: lunghezza della barca. Torna le boe, le gambe (tipo: su, largo, giu), la linea di partenza e quella d'arrivo (c centro, n verso dove la si taglia, w mezza larghezza)
const TRACCIATI = {
  // Il trapezio dei campionati (nel manuale di World Sailing e' il giro esterno, «O2»): bolina alla 1, lasco alla 2, poppa al cancello, bolina alla 2, poppa alla 3 e lasco corto all'arrivo. Con piu' giri, altre poppe e boline fra il cancello e la 2
  trapezio({ L, giri, w, B }) {
    const m1 = [.64 * L, 0], m2 = piu(m1, verso(112, -1), .55 * L), h = 4 * B, g = [m2[0] - .55 * L, m2[1]], sx = [g[0], g[1] - h], dx = [g[0], g[1] + h], fine = verso(110, 1);
    return { boe: { 1: [m1, ARANCIO], 2: [m2, ARANCIO], '3s': [sx, GIALLA], '3p': [dx, GIALLA] }, via: { c: [0, 0], n: [1, 0], w }, arrivo: { c: piu(dx, fine, .40 * L), n: fine, w: 22 },
      gambe: [{ tipo: 'su', boa: '1', lato: -1, nome: ['Boa {0}', 1] }, { tipo: 'largo', boa: '2', lato: -1, nome: ['Boa {0}', 2] }, ...Array.from({ length: giri }, (_, i) => [{ tipo: 'giu', porta: ['3s', '3p'], lato: 0, lap: i + 1, nome: ['Cancello'] }, { tipo: 'su', boa: '2', lato: -1, lap: i + 1, nome: ['Boa {0}', 2] }]).flat(), { tipo: 'giu', boa: '3p', lato: -1, lap: giri, nome: ['Boa {0}', 3] }, { tipo: 'largo', arrivo: true }] };
  },
  // Lo slalom: tutto in discesa col gennaker, una strambata a ogni boa. Si parte al traverso, con la linea di traverso alla prima gamba e il comitato all'estremo sopravvento, come le tavole
  slalom({ L, w, due }) {
    const S = .6 * L, N = 5, prima = verso(due ? 124 : 118, -1), via = due ? 137 : 128, boe = {}, gambe = []; let p = [0, 0]; for (let i = 0; i < N; i++) { p = piu(p, i ? verso(via, i % 2 ? 1 : -1) : prima, i ? S : 1.25 * S); const lato = i % 2 ? 1 : -1; boe[i + 1] = [p, lato < 0 ? ARANCIO : GIALLA]; gambe.push({ tipo: 'largo', boa: String(i + 1), lato, nome: ['Boa {0} di {1}', i + 1, N] }); }
    const fine = verso(via - 4, N % 2 ? 1 : -1); return { giu: 230, boe, via: { c: [0, 0], n: prima, w }, arrivo: { c: piu(p, fine, .8 * S), n: fine, w: 22 }, gambe: [...gambe, { tipo: 'largo', arrivo: true }] };
  },
  // La staffetta: una bolina e una poppa a testa. La barca del comitato sta in mezzo: guardando il vento, alla sua sinistra si parte e alla sua destra si arriva, in poppa col gennaker su. Chi aspetta di partire vede arrivare il compagno a una ventina di metri
  staffetta({ L, w }) { return { boe: { 1: [[.7 * L, 0], ARANCIO] }, via: { c: [0, -w], n: [1, 0], w }, arrivo: { c: [0, 24], n: [-1, 0], w: 24 }, gambe: [{ tipo: 'su', boa: '1', lato: -1, nome: ['Boa di bolina'] }, { tipo: 'giu', arrivo: true }] }; },
  lunga({ L, w }) {
    const G = GIRI[L <= 200 ? 'corto' : L <= 300 ? 'medio' : 'lungo'], [sx, sy] = G.via, q = ([x, y]) => [sy - y, sx - x], punti = G.boe.map(b => q(b.p)), F = q(G.arrivo), n = G.tipi[0] === 'su' ? [1, 0] : uno(punti[0]), fine = uno(meno(F, punti[punti.length - 1]));
    return { centro: G.via, riva: ACQUA, boe: Object.fromEntries(G.boe.map((b, i) => [i + 1, [punti[i], b.lato < 0 ? ARANCIO : GIALLA, 2.1]])), via: { c: [0, 0], n, w }, arrivo: { c: F, n: fine, w: 30 }, gambe: [...G.boe.map((b, i) => ({ tipo: G.tipi[i], boa: String(i + 1), lato: b.lato, nome: [b.nome || 'Boa {0}', i + 1] })), { tipo: G.tipi[G.tipi.length - 1], arrivo: true }] };
  },
};
// La lunga distanza sull'Alto Garda, coi posti veri: metri est e nord del gioco (js/terra.js), boe tutte a dritta. Al massimo una decina di minuti col vento medio.
// Corto: davanti a Torbole una bolina sotto le Busatte, giu' alla foce del Sarca, e ritorno. Medio: una bolina, gennaker fino a San Nicolo' ai piedi del Brione, e indietro stretti. Lungo: si parte sotto il Corno di Bo', gennaker fin sotto la strada del Ponale, strambata, gennaker fino a Torbole
const GIRI = {
  corto: { via: [1180, 600], boe: [{ p: [1290, 270], lato: 1 }, { p: [760, 740], lato: 1, nome: 'Sarca' }], arrivo: [1150, 800], tipi: ['su', 'largo', 'largo'] },
  medio: { via: [1000, 700], boe: [{ p: [1190, 370], lato: 1 }, { p: [200, 1080], lato: 1, nome: 'San Nicolò' }], arrivo: [900, 890], tipi: ['su', 'largo', 'largo'] },
  lungo: { via: [960, -900], boe: [{ p: [-900, 150], lato: 1, nome: 'Ponale' }], arrivo: [820, 700], tipi: ['largo', 'largo'] },
};
// dove l'acqua finisce, un centinaio di metri prima della riva vera (data/terra.json): in giro antiorario, metri est e nord
const ACQUA = [[-1290, 1760], [-1110, 1270], [-1110, 560], [-1190, 230], [-1110, -60], [-1110, -760], [-1020, -1080], [-820, -1400], [-850, -2600], [1300, -2600], [1300, -1900], [1200, -1420], [1230, -1240], [1420, -830], [1540, -420], [1790, 40], [1690, 470], [1720, 820], [1450, 950], [1150, 1080], [840, 1160], [830, 1420], [690, 1500], [350, 1320], [90, 1330], [-150, 1540], [-880, 1560]];

// ---------- il vento della lunga distanza ----------
// L'Ora non e' uguale da riva a riva: sotto le rocce di Ponale e davanti al Corno di Bo' corre di piu', e in fondo al lago si apre, verso Riva da una parte e verso la valle del Sarca dall'altra. Quanto: stima, le fonti dicono dove e non quanto (docs/FONTI.md). Sempre uguale: dipende solo dal posto
export class Ora extends WindField {
  dove(x, y) { const ponale = smooth(-350, -1000, x) * smooth(-1500, -500, y) * smooth(1500, 700, y), corno = smooth(700, 1200, x) * Math.exp(-(((y + 1330) / 420) ** 2)), fondo = smooth(850, 1500, y); return { k: 1 + .14 * ponale + .08 * corno - .10 * fondo, g: 10 * smooth(-200, 1100, x) * smooth(-500, 900, y) - 8 * smooth(100, -1000, x) * smooth(100, 1400, y) }; }
  sample(x, y, t, out) { super.sample(x, y, t, out); const q = this.dove(x, y); out.tws *= q.k; out.twd += q.g * D; return out; }
}
// il vento di una partita: quello di sempre, o quello della lunga distanza
export const ventoDi = (percorso, vento, seme, dir) => (percorso === 'lunga' ? new Ora(vento, seme, dir) : new WindField(vento, seme, dir));

// ---------- il percorso ----------
export const tracciato = o => (TRACCIATI[o.percorso] ? new Giro(o) : new Race(o));
const NOMI_GAMBA = { su: 'bolina', largo: 'lasco', giu: 'poppa' }, OLTRE = 22, LARGA = 160, FORTE = 15 * KN; // metri oltre la boa a cui si dice che non e' girata; piu' lontano di cosi' non la si sta girando
// Il concorrente visto da una gamba sola: per la testa del bastone la gamba e' sempre una bolina o una poppa, e la sua memoria (a che punto della boa e', da chi si sta scansando) sta qui. finta: la barca allo specchio, quando la boa si lascia a dritta
class Sguardo {
  constructor(e) { this.e = e; this.leg = 'via'; this.lap = 1; this.wp = 0; this.sana = false; this.finta = null; this.scade = 0; }
  get b() { return this.finta || this.e.b; } get pen() { return this.sana ? 0 : this.e.pen; } get penId() { return this.e.penId; } get ocs() { return this.e.ocs; } get done() { return this.e.done; } get rv() { return this.e.rv; } set rv(x) { this.e.rv = x; } get gira() { return this.e.gira; } get pa() { return this.e.pa; } get k() { return this.e.k; }
}
export class Giro extends Race {
  constructor(o) {
    super(o); this.che = o.percorso; const F = TRACCIATI[this.che]({ L: this.len, giri: this.laps, w: this.w, B: o.scheda?.L || 4.45, due: o.scheda?.trapezi > 1 }); if (this.che !== 'trapezio') this.laps = 1; if (F.centro) [this.cx, this.cy] = F.centro; if (F.giu) [this.cx, this.cy] = this.pt(F.giu, 0); this.riva = F.riva || null; // giu: metri piu' verso il vento, per chi va tutto in discesa
    this.B = Object.fromEntries(Object.entries(F.boe).map(([id, [p, c, k]]) => [id, { id, q: p, p: this.pt(...p), c, k: k || 1 }])); this.boe_ = Object.values(this.B);
    for (const L of [F.via, F.arrivo]) { L.t = destra(L.n); L.com = this.pt(...piu(L.c, L.t, L.w)); L.pin = this.pt(...piu(L.c, L.t, -L.w)); [L.x, L.y] = this.pt(...L.c); } this.via = F.via; this.arrivo = F.arrivo; this.pin = this.via.pin; this.com = this.via.com; this.comitati = Math.hypot(...meno(this.via.com, this.arrivo.com)) < 1 ? [this.via.com] : [this.via.com, this.arrivo.com]; this.segni = [...this.boe_.map(b => [b.id, b.p, .78 * b.k]), ['pin', this.via.pin, .42], ['pin2', this.arrivo.pin, .42]]; // quello che si puo' toccare: nome, dove, raggio (js/urti.js)
    // le gambe: da dove, a dove, con che rotta; o: dalla boa verso fuori, dove ci si gira attorno; d: il verso in cui si passa di li'. S: metri di percorso fatti quando comincia
    const G = this.gambe = [{ leg: 'via', tipo: F.gambe[0].tipo, P: F.via.c }, ...F.gambe.map(g => ({ lap: 1, ...g, leg: g.arrivo ? 'arrivo' : NOMI_GAMBA[g.tipo] })), { leg: 'fine' }]; let S = 0, da = F.via.c;
    G.forEach((g, k) => { g.k = k; if (!k || g.leg === 'fine') return; g.P = g.arrivo ? F.arrivo.c : g.porta ? piu([0, 0], piu(this.B[g.porta[0]].q, this.B[g.porta[1]].q), .5) : this.B[g.boa].q; g.da = da; g.d1 = g.tipo === 'su' ? [1, 0] : g.tipo === 'giu' ? [-1, 0] : uno(meno(g.P, da)); g.T0 = Math.atan2(-(g.P[1] - da[1]), g.P[0] - da[0]); g.S = S; g.x0 = per(da, g.d1); g.lungo = per(g.P, g.d1) - g.x0; S += g.lungo; da = g.P; });
    for (let k = 1; k < G.length - 1; k++) { const g = G[k], N = G[k + 1]; if (g.arrivo) continue; const giri = id => { const M = this.B[id], l = g.porta ? (id === g.porta[0] ? 1 : -1) : g.lato, d2 = N.tipo === 'su' ? [1, 0] : N.tipo === 'giu' ? [-1, 0] : uno(meno(N.P, M.q)), q = meno(g.d1, d2), o = uno(Math.hypot(...q) > .2 ? q : l < 0 ? destra(g.d1) : sinistra(g.d1)); return { id, lato: l, M: M.q, o, d: l < 0 ? sinistra(o) : destra(o), d2 }; }; g.poi = N; g.giri = (g.porta || [g.boa]).map(giri); }
    this.fineS = S; for (let k = 0; k < G.length - 1; k++) G[k].V = this.vista(G[k], k ? G[k - 1] : null); { const su = this.boe_.reduce((p, b) => (b.q[0] > p.q[0] ? b : p)), giu = this.boe_.reduce((p, b) => (b.q[0] < p.q[0] ? b : p)); this.windMark = su.p; this.leeMark = giu.p; } // la piu' sopravvento e la piu' sottovento, per chi chiede solo quelle
  }
  get percorso() { return this.che; } get boe() { return this.boe_; } get linee() { return this.linee_ ||= [this.via, this.arrivo].map((L, i) => { const [x, y] = this.pt(0, 0), [u, v] = this.pt(...L.n); return { id: i ? 'arrivo' : 'via', pin: L.pin, com: L.com, n: [u - x, v - y] }; }); } // n: verso dove la si taglia, est e nord
  // La gamba come la vede la testa del bastone: di bolina la boa sta in cima al suo asse, in poppa ottanta metri sotto la sua linea e dodici a destra. Le boe che si lasciano a dritta si navigano allo specchio
  vista(g, prima) {
    const V = (a, r, len, w = this.w) => { const [x, y] = this.pt(a, r); return new Race({ dir: this.dir / D, len, cx: x, cy: y, halfWidth: w, corrente: this.corrente, luogo: this.luogo }); }; if (g.leg === 'via') return V(...this.via.c, 200); if (g.arrivo) return g.tipo === 'su' ? V(...g.P, 200, this.arrivo.w) : null; if (g.tipo === 'su') { const l = Math.max(60, g.P[0] - g.da[0]), q = V(g.P[0] - l, g.P[1], l); q.sotto = true; return q; }
    if (g.tipo === 'giu') { const di = ([a, r], l) => V(a + 80, r - 12 * -l, g.da[0] - a - 80); return g.porta ? Object.fromEntries(g.giri.map(q => [q.id, di(q.M, q.lato)])) : { [g.boa]: di(g.P, g.lato) }; } return null;
  }
  entrant(b) { return { ...super.entrant(b), k: 0 }; }
  g(e) { return this.gambe[(e.e || e).k || 0]; }
  // mette il concorrente alla gamba k. Lo usa anche chi riceve lo stato dalla rete
  metti(e, k) { k = clamp(k | 0, 0, this.gambe.length - 1); e.k = k; e.leg = this.gambe[k].leg; e.lap = this.gambe[k].lap || (k ? this.laps : 1); e.wp = 0; e.dentro = false; e.filo = 0; e.ang = null; const v = e.vista; if (v) { v.wp = 0; v.tr = undefined; v.quale = null; v.rifa = v.torna = false; v.scade = 0; } }
  partito(e) { this.metti(e, 1); }
  // per disegnarlo: i punti da toccare in fila, e quali tratti sono di bolina (js/percorsiui.js, la mappa in ui.js)
  disegno() { const G = this.gambe.filter(g => g.P && g.leg !== 'via'); return this.disegno_ ||= { via: [this.pt(...this.via.c), ...G.map(g => this.pt(...g.P))], su: G.map(g => (g.tipo === 'su' ? 1 : 0)) }; }
  legName(e) { const g = this.g(e); return g.nome ? T(...g.nome) : T({ via: this.che === 'staffetta' ? 'Cambio' : 'Partenza', arrivo: 'Arrivo', fine: 'Arrivato' }[g.leg]); }
  target(e) { const g = this.g(e); return g.leg === 'fine' ? this.pt(0, 0) : g.leg === 'via' ? this.pt(...this.via.c) : this.pt(...g.P); }
  mira(e) { const g = this.g(e), boa = !!g.giri; return { p: this.target(e), boa, lato: g.porta ? 0 : g.lato || -1, k: this.B[g.boa]?.k || 1 }; }
  accese(e) { const g = this.g(e); return g.porta || (g.boa ? [g.boa] : []); }
  // il via di ognuno: per tutti lo sparo, nella staffetta l'arrivo del compagno (e.via0, lo scrive js/staffetta.js)
  ora(e, c) { return e.via0 === undefined ? c : c - e.via0; }
  andatura(e) { const g = this.g(e); return g.leg === 'fine' ? '' : g.leg === 'via' ? g.tipo : g.tipo; }
  oltre(e) { return !!e.pa && per(meno(e.pa, this.via.c), this.via.n) >= 0; }
  strada(e) { const g = this.g(e), p = this.ar(e.b.x, e.b.y); return g.leg === 'fine' ? 1e5 - e.time : g.leg === 'via' ? per(meno(p, this.via.c), this.via.n) : g.S + per(p, g.d1) - g.x0; }
  // dopo quella boa il gennaker non serve piu': si ammaina prima di arrivarci
  posa(g) { return !!g.poi && (g.poi.tipo === 'su' || g.poi.tipo === 'largo' && Math.abs(g.poi.T0) < 98 * D); }
  ammaina(e, b) { const g = this.g(e); if (g.leg === 'via' || g.arrivo || g.leg === 'fine' || !this.posa(g)) return false; const [x, y] = this.target(e); return Math.hypot(b.x - x, b.y - y) < 24 + this.passoVerso(b, x, y) * 3.6; }
  get lunghezza() { return this.fineS / 700; }
  manca(e) { const g = this.g(e), p = this.ar(e.b.x, e.b.y); return g.d1 ? per(meno(g.P, p), g.d1) : 1e3; }
  // al lasco il gennaker si chiama solo se paga (v.gen, js/percorsi.js tela)
  tardi(e, b) { const g = this.g(e), giu = g.tipo !== 'su' && g.leg !== 'fine' && g.leg !== 'via'; return !giu || g.tipo === 'largo' && e.vista?.gen === false || this.posa(g) && this.manca(e) < 40 + b.u * 6; }
  chiama(e, b) { const g = this.g(e); return g.tipo === 'giu' && g.leg !== 'via' && Math.abs(b.TWA) > 112 * D || g.tipo === 'largo' && g.leg !== 'via' && !!e.vista?.gen && Math.abs(b.TWA) > 98 * D; }
  issabile(e, b, ai) { const g = this.g(e); if (g.leg === 'via' || g.leg === 'fine' || g.tipo === 'su') return false; const m = this.manca(e) - (this.posa(g) ? 62 + b.u * 3 : 0); return m > 0 && (g.tipo === 'giu' || this.conviene(b, ai, Math.abs(b.TWA) / D, m)); }
  // quanto manca alla riva, dove il percorso arriva fin la' (ACQUA): d metri, sotto zero se si e' gia' oltre; n: da che parte sta; riva: falso a sud, dove finisce solo il campo (come bordo in js/luoghi.js)
  sponda(x, y, o = {}) { const P = this.riva; let m = 1e18, dentro = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, ay] = P[j], [bx, by] = P[i], ex = bx - ax, ey = by - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1), dx = ax + ex * t - x, dy = ay + ey * t - y, d2 = dx * dx + dy * dy; if (d2 < m) { m = d2; o.nx = dx; o.ny = dy; } if (ay > y !== by > y && x < ex * (y - ay) / ey + ax) dentro = !dentro; } const l = Math.sqrt(m) || 1; o.d = dentro ? l : -l; const s = dentro ? 1 / l : -1 / l; o.nx *= s; o.ny *= s; o.riva = o.ny > -.99; return o; }
  // chi timona da se' ha a prua uno che sa quando il gennaker paga: al lasco non lo issa se non serve, e se serve non aspetta i 112 gradi
  consiglia(e, ai) { const g = this.g(e), b = e.b, su = b.hoist > .3 || b.cmd.gen_up; ai.issaDa = undefined; ai.noGen = false; if (g.tipo === 'largo' && g.leg !== 'via' && !su) { const si = this.issabile(e, b, ai); ai.noGen = !si; if (si) ai.issaDa = 100; } }
  voce(e, che) {
    const g = this.g(e); if (che === 'partito') return this.che === 'slalom' ? T('Arancio a sinistra, gialle a dritta') : this.gambe[1].lato > 0 ? T('Partiti. Boe da lasciare a dritta') : T('Partiti. Boe da lasciare a sinistra');
    if (che === 'boa') return g.arrivo ? T('Ora l’arrivo') : g.porta ? T('Ora il cancello: passa fra le due gialle') : T('Ora: {0}', this.legName(e)); return g.porta ? T('Fuori dal cancello: passa fra le due gialle') : T(g.lato > 0 ? 'Boa non girata: lasciala a dritta' : 'Boa non girata: lasciala a sinistra');
  }

  // ---------- partito, boe, arrivo ----------
  // una linea tagliata fra p0 e p1: 1 fra i due segni, 2 di fuori, -1 all'indietro
  taglia(L, p0, p1) { const s0 = per(meno(p0, L.c), L.n), s1 = per(meno(p1, L.c), L.n); if (s0 >= 0 && s1 < 0) return -1; if (!(s0 < 0 && s1 >= 0)) return 0; const l = lerp(per(meno(p0, L.c), L.t), per(meno(p1, L.c), L.t), s0 / (s0 - s1)); return Math.abs(l) < L.w ? 1 : 2; }
  // Il filo teso della regola 28: 1 se la barca attraversa nel verso giusto la mezza retta che va dalla boa verso l'esterno, -1 se la attraversa al contrario, 0 niente. La boa e' girata quando i passaggi giusti sono uno piu' di quelli al contrario (e.filo): chi ci passa sopra dalla parte sbagliata e torna indietro non l'ha girata
  attorno(q, p0, p1) { const s0 = per(meno(p0, q.M), q.d), s1 = per(meno(p1, q.M), q.d), su = s0 < 0 && s1 >= 0; if (!su && !(s0 >= 0 && s1 < 0)) return 0; const t = lerp(per(meno(p0, q.M), q.o), per(meno(p1, q.M), q.o), s0 / (s0 - s1)); return t > 0 && t < LARGA ? (su ? 1 : -1) : 0; }
  // a che angolo si sta attorno alla boa: 0 sul raggio dove la si gira, fra -180 e 0 venendo dalla parte giusta, sotto -180 passati dalla parte sbagliata. Contato, non solo guardato: chi fa un giro in piu' lo deve disfare
  angolo(q, p) { const m = meno(p, q.M); return Math.atan2(per(m, q.d), per(m, q.o)); }
  update(e, tempo) {
    const clock = this.ora(e, tempo), p = this.ar(e.b.x, e.b.y), q = e.pa; e.pa = p; if (!q || e.done || e.b.manca) return null; const g = this.g(e);
    if (e.leg === 'via') {
      const c = this.taglia(this.via, q, p); if (clock < 0) { if (c === 1) e.ocs = true; if (c === -1) e.ocs = false; return null; } if (e.ocs) { if (per(meno(p, this.via.c), this.via.n) < 0) { e.ocs = false; if (e.penId === 'partenza') e.pen = 0; return 'ripulita'; } return null; }
      if (c === 1) { this.metti(e, 1); return 'partito'; } return c === 2 ? 'fuori' : null; }
    if (g.arrivo) { const c = this.taglia(this.arrivo, q, p); if (c === 1 && e.pen > 0) return 'arrivopen'; if (c === 1) { this.metti(e, g.k + 1); e.done = true; e.time = tempo; return 'arrivo'; } return c === 2 ? 'mancato' : null; }
    if (g.porta) { // il cancello: prima si passa fra le due boe, poi se ne gira una. Chi torna indietro fra le due ricomincia
      const [A, B] = g.porta.map(id => this.B[id].q), L = { c: g.P, n: g.d1, t: uno(meno(B, A)), w: Math.hypot(...meno(B, A)) / 2 }, c = this.taglia(L, q, p); if (c === 1) e.dentro = true; else if (c === -1 && Math.abs(per(meno(p, L.c), L.t)) < L.w) e.dentro = false; if (e.dentro) { if (g.giri.some(r => this.attorno(r, q, p) > 0)) { this.metti(e, g.k + 1); return 'boa'; } return null; }
    } else { const t = this.angolo(g.giri[0], p); e.ang = e.ang == null ? (t > 0 ? t - 2 * Math.PI : t) : e.ang + wrap(t - e.ang); const c = this.attorno(g.giri[0], q, p); if (c) { e.filo = (e.filo || 0) + c; if (e.filo > 0) { this.metti(e, g.k + 1); return 'boa'; } if (c > 0) return 'nongirata'; } }
    return per(meno(q, g.P), g.d1) < OLTRE && per(meno(p, g.P), g.d1) >= OLTRE ? 'nongirata' : null;
  }

  // ---------- la partenza ----------
  // il posto k di n: dove, con che prua, e in che punto della linea si va. Con la prima gamba di bolina e' quello di sempre
  posto(i, kn, n, S, avanti = 0) {
    if (this.gambe[1].tipo === 'su') { const q = super.posto(i, kn, n, S, avanti), [a, r] = this.ar(...q.p); q.p = this.pt(...piu([a, r], this.via.c)); return q; } const Q = posti(n, S), [da, dr] = Q[i % Q.length], L = this.via, T0 = Math.atan2(-L.n[1], L.n[0]), giu = -rincorsa(S, kn, Math.abs(T0) / D) + da + avanti, w = Math.max(6.5, L.w - 6.5), l = clamp(dr, -w, w);
    return { p: this.pt(...piu(piu(L.c, L.n, giu), L.t, l)), gradi: T0 / D, rv: l };
  }

  // un punto che sta almeno m metri prima della linea di partenza
  indietro(x, y, m) { const p = this.ar(x, y), L = this.via, s = per(meno(p, L.c), L.n); return s > -m ? this.pt(...piu(p, L.n, -m - s)) : [x, y]; }

  // ---------- il computer ----------
  sguardo(e) { return e.vista ||= new Sguardo(e); }
  scogli(v) {
    const g = this.g(v), via = g.leg === 'via', arr = g.arrivo, due = v.e.b.K.dueFili, L = []; for (const [l, q, m] of [[this.via, via, 1], [this.arrivo, arr, .7]]) L.push([...l.com, q ? 5 * m : 7], [...l.pin, q ? (due ? 3.4 : 2.6) * m : 4.5]); const mia = v.rifa ? [] : g.porta ? [v.quale] : [g.boa]; for (const b of this.boe_) if (!mia.includes(b.id)) L.push([...b.p, 4 + b.k]); return L;
  }
  // imposta la meta del computer: gli stessi passi di Race.steer, con ogni gamba guardata per quello che e'
  steer(e, ai, tempo, altri) {
    const clock = this.ora(e, tempo), v = this.sguardo(e), g = ai.goal, L = !altri ? [] : Array.isArray(altri) ? altri : [altri]; g.frena = false; if (this.corrente) nellAcqua(this, e, ai, clock, L, () => this.meta(e, ai, clock, L)); else this.meta(e, ai, clock, L); if (e.pen > 0 && v.fase === 2) return; if (ai.man) { ai.dA = 0; return; } if (e.leg === 'fine') { ai.dA = 0; this.evita(v, ai, L, 1); return; }
    const G = this.g(e), su = G.tipo === 'su' && G.leg === 'bolina', V = su ? G.V : G.tipo === 'giu' && !G.arrivo ? G.V[v.quale || (G.porta || [G.boa])[0]] : null, s = -(G.lato || -1), [a] = V ? V.ar(e.b.x, e.b.y) : [0]; if (L.length && V) V.aria(v, ai, clock, L); else ai.dA = 0;
    const sopra = su && e.b.windSide === -s && a > V.len + 1; // sopra la boa di bolina, venendo dalla parte sbagliata: li' si vira appena c'e' un buco
    if (g.side !== e.b.windSide && !L.every(o => this.libera(v, ai, o, g.side, sopra ? (v.aspetta > 3 ? 4.6 : 6) : v.aspetta > 9 || G.tipo === 'largo' ? 5.5 : 8.5)) && (v.aspetta = (v.aspetta || 0) + .1) < (sopra ? 9 : G.tipo === 'largo' ? 3 : 30)) { g.frena = sopra; g.side = e.b.windSide; } else if (g.side === e.b.windSide) v.aspetta = Math.max(0, (v.aspetta || 0) - .05);
    this.piano(v, ai); this.evita(v, ai, L); this.stacca(v, ai, L); if (this.luogo) staLargo(this, e, ai);
  }
  meta(e, ai, clock, altri) {
    const v = this.sguardo(e), b = e.b, g = ai.goal, G = this.g(e); ai.issaDa = undefined; v.finta = null; v.sana = false; g.largo = G.tipo === 'largo'; // largo: al lasco senza gennaker in raffica si poggia, non si orza (ORZA, js/ai.js)
    // il 360 si fa lontano dalle boe: prima si finisce di girarla
    if (e.pen > 0 && clock > 0 && e.leg !== 'fine' && b.mode === 'sail' && !ai.man) { const vicino = !v.fase && [...this.boe_.map(q => q.p), this.via.pin, this.via.com, this.arrivo.pin, this.arrivo.com].some(q => Math.hypot(b.x - q[0], b.y - q[1]) < 27) && (v.vicina = (v.vicina || 0) + .1) < 25; if (!vicino) { g.hold = false; g.piano = g.preciso = false; g.twa = null; this.paga(v, ai, altri); return; } } else if (!(e.pen > 0)) { v.vicina = v.fase = 0; v.passi = null; ai.gG = null; }
    if (e.leg === 'fine') { if (this.che === 'staffetta') { this.vai(v, ai, this.gambe[0], [-70, 170], 0); return; } v.leg = 'fine'; this.gambe[0].V.meta(v, ai, clock, altri); return; } // staffetta: dalla parte opposta a chi aspetta di partire
    if (e.leg === 'via') { if (this.gambe[1].tipo === 'su') { v.leg = 'via'; G.V.meta(v, ai, clock, altri); } else this.viaLarga(v, ai, clock); return; }
    v.sana = true; if (G.giri && b.mode === 'sail' && !ai.man && this.riprova(v, ai, G)) { v.sana = false; return; }
    if (G.arrivo && G.tipo === 'giu') { const p = this.ar(b.x, b.y), s = per(meno(p, this.arrivo.c), this.arrivo.n); if (s > 0 || v.torna) this.largo(v, ai, G); else this.scendi(v, ai); } else if (G.arrivo && G.tipo === 'su') { v.leg = 'arrivo'; G.V.meta(v, ai, clock, altri); } else if (G.tipo === 'su') { v.leg = 'bolina'; this.guarda(G.V, v, ai, clock, altri, G.lato); }
    else if (G.tipo === 'giu') { v.leg = 'poppa'; v.quale = G.porta ? this.scelta(v, ai, G, altri) : G.boa; this.guarda(G.V[v.quale], v, ai, clock, altri, G.porta ? G.giri.find(q => q.id === v.quale).lato : G.lato); } else this.largo(v, ai, G);
    v.sana = false;
  }
  // La testa del bastone (Race.meta) sulla gamba V. Una boa da lasciare a dritta e' una da lasciare a sinistra vista allo specchio: si mettono allo specchio barca, vento e abitudini, e la rotta che ne esce si gira di nuovo
  guarda(V, v, ai, clock, altri, lato) {
    V.sposta = this.sposta; V.corrente = lato > 0 ? null : this.corrente; if (lato <= 0) { V.meta(v, ai, clock, altri); return; } const b = v.e.b, // nello specchio la corrente sarebbe al contrario: li' si tengono le corsie di sempre
      g = ai.goal, [a, r] = V.ar(b.x, b.y), [x, y] = V.pt(a, -r), gira = t => (t === undefined ? undefined : 2 * V.dir - t), M = ai.modo, c = q => q && [-q[1], -q[0]]; v.finta = { x, y, u: b.u, v: -b.v, hoist: b.hoist, mode: b.mode, scheda: b.scheda, K: b.K, genBusy: b.genBusy, TWA: -b.TWA, windSide: -b.windSide, w: { tws: b.w.tws, twd: gira(b.w.twd) }, ar: { twd: gira(b.ar.twd || b.w.twd) } };
    const F = { ...g, side: -(g.side || b.windSide) }, A = { goal: F, man: ai.man, manT: ai.manT, upT: ai.upT, twsF: ai.twsF, twsS: ai.twsS, twdS: gira(ai.twdS), tecNow: ai.tecNow, prima: ai.prima, noGen: ai.noGen, modo: M && { ...M, corsia: c(M.corsia), poppa: c(M.poppa) } }; V.meta(v, A, clock, altri); v.finta = null; F.side = -F.side; Object.assign(g, F); ai.noGen = A.noGen; ai.gG = null;
  }
  // Quale boa del cancello: quella che fa fare meno strada, contando da che parte si vuole andare dopo e chi c'e' gia' attorno. Decisa a una sessantina di metri, non ci si ripensa piu'
  scelta(v, ai, G, altri) {
    const b = v.e.b, [a, r] = this.ar(b.x, b.y), h = a - G.P[0]; if (v.quale && (v.wp === 1 || h < 45)) return v.quale; const kn = (ai.twsS || b.w.tws) / KN, sh = wrap((ai.twdS ?? b.w.twd) - this.dir) / D, dopo = G.poi, lato = b.windSide, m = (ai.modo?.corsia ? (ai.modo.corsia[0] + ai.modo.corsia[1]) / 2 : 0); let meglio = null, c0 = 1e9;
    for (const q of G.giri) { let c = -q.M[0] * 1.6 + .45 * Math.abs(r - q.M[1]) * smooth(150, 40, h) + .25 * Math.abs(dopo.P[1] - q.M[1]) - q.lato * -1 * m * 6 + (q.lato < 0 ? 1 : -1) * clamp(sh, -8, 8) * .5; for (const o of altri || []) { const [oa, or] = this.ar(o.x, o.y); if (oa > q.M[0] - 14 && oa < a + 6 && Math.abs(or - q.M[1]) < 16) c += 6; } if ((q.lato < 0) === (lato > 0)) c += 9 + 25 * smooth(14, 20, kn); if (v.quale === q.id) c -= 5; if (c < c0) { c0 = c; meglio = q.id; } } return meglio; // con le mure sbagliate per quella boa si deve strambare proprio li': col vento forte e' una scuffia. Alla boa che sta a destra guardando il vento si arriva girando a sinistra e si riparte mure a sinistra, verso destra: conviene se il vento e' girato a sinistra, o se e' da quella parte che si vuole andare
  }

  // Il 360 col vento forte. Tutto d'un fiato non riesce: passata la poppa la barca si corica, e si ricomincia. Si fa a pezzi, e fra l'uno e l'altro si torna in piedi: virata, si poggia piano, strambata, si orza. Chi sta scendendo comincia dalla strambata. Fino a FORTE e' il giro di sempre
  paga(v, ai, altri) {
    const e = v.e, b = e.b, g = ai.goal, side = b.windSide, x = Math.abs(b.TWA), piatta = Math.abs(b.sb) < .2; if (v.cadute !== b.capsizes || v.penN !== e.pen) { v.cadute = b.capsizes; v.penN = e.pen; v.passi = null; v.fase = 0; ai.gG = null; }
    if ((ai.twsS || b.w.tws) < FORTE && !v.passi) { super.paga(v, ai, altri); return; }
    ai.noGen = true; ai.hoistWant = false; g.hold = g.frena = g.piano = g.preciso = false; g.side = side;
    if (!v.passi) {
      const su = x < 100 * D; if (v.fase !== 1) { v.fase = 1; v.at = 0; } v.at += .1; g.mode = su ? 'bolina' : 'libero'; g.twa = su ? upTWA((ai.twsF || b.w.tws) / KN, b.scheda) + 6 * D : 132 * D;
      if (b.hoist > .02 && v.at < 14) return; if (v.at < 16 && altri?.some(o => { const I = incrocio(b, o); return Math.hypot(o.x - b.x, o.y - b.y) < 13 || I.t < 7 && I.d < 9; })) { this.evita(v, ai, altri, 1); return; }
      if (!(ai.manT > 3 && ai.upT > 5 && b.u > 2.8 && piatta) && v.at < 40) return; v.passi = su ? ['virata', 'strambata', 'orza'] : ['strambata', 'virata', 'poggia']; v.da = side; v.fase = 2; v.giu = x; v.at = 0; v.vai = false;
    }
    const P = v.passi[0], via = side !== v.da && !ai.man; if ((v.at += .1) > 40) { v.passi = null; v.fase = 0; return; } const scendi = () => { v.giu = Math.min(138 * D, Math.max(v.giu, x - 3 * D) + 1.6 * D * (1 - smooth(3, 9, -b.heelLee / D))); g.mode = 'libero'; g.twa = v.giu; }; // si poggia al passo con cui rientrano i pesi
    if (P === 'virata') { g.mode = 'bolina'; g.twa = null; if (via) { v.passi.shift(); v.da = side; v.giu = x; v.vai = false; } else { if (x < 64 * D && piatta && b.u > 2.4 && ai.manT > 2.2) v.vai = true; g.side = v.vai ? -v.da : v.da; } }
    else if (P === 'strambata') { if (via) { v.passi.shift(); v.da = side; v.vai = false; g.mode = 'bolina'; g.twa = null; } else { scendi(); if (x > 120 * D && piatta && ai.manT > 2.2) v.vai = true; g.side = v.vai ? -v.da : v.da; } }
    else if (P === 'orza') { g.mode = 'bolina'; g.twa = null; this.piano(v, ai); } else scendi();
  }
  // Col vento forte si orza al passo con cui la barca resta in piedi: chi passa dalla poppa al vento in due secondi si corica. Il 49er lo fa gia' da se' (js/ai.js)
  piano(v, ai) {
    const b = v.e.b, g = ai.goal, kn = (ai.twsS || b.w.tws) / KN, x = Math.abs(b.TWA), up = upTWA(kn, b.scheda); if (b.K.dueFili || kn < 13 || ai.man || g.side !== b.windSide || g.hold || g.mode === 'lasco') { v.orzo = undefined; return; }
    const vuole = g.mode === 'bolina' ? Math.max(up, g.twa || 0) : g.twa; if (!vuole || x < vuole + (v.orzo === undefined ? 24 : 7) * D) { v.orzo = undefined; return; } v.orzo = Math.max(vuole, Math.min(v.orzo ?? x, x + 2 * D) - 1.7 * D * (1 - smooth(9, 17, b.heelLee / D))); g.mode = 'libero'; g.twa = v.orzo;
  }

  // --- in poppa verso una linea ---
  // dove si taglia l'arrivo andando a t gradi dal vento sulle mure s, da [a, r]: metri a destra guardando il vento
  dove(s, t, sh, a, r) { const h = sh - s * t, c = Math.cos(h); return c > -.05 ? 1e4 : r + Math.sin(h) * (a - this.arrivo.c[0]) / -c; }
  // Si scende alla rotta che rende di piu', col gennaker su fino in fondo. Si stramba quando di la' la linea la si prende in mezzo; chi e' sceso troppo orza e punta dritto
  scendi(v, ai) {
    const b = v.e.b, g = ai.goal, P = b.scheda, L = this.arrivo, [a, r] = this.ar(b.x, b.y), kn = (ai.twsS || b.w.tws) / KN, s = b.windSide, sh = wrap((ai.twdS ?? b.w.twd) - this.dir), dn = b.hoist > .5 || !troppo(b, ai.twsS || b.w.tws) ? dnTWA(kn, P) : senza(P, kn, 140), V = Math.max(2, b.u), h = sh - s * dn, c = L.c[1], w = L.w; ai.noGen = troppo(b, ai.twsS || b.w.tws); g.hold = g.piano = g.preciso = false; g.side = s; g.mode = 'lasco'; g.twa = null; if (ai.man) return;
    const x1 = this.dove(s, dn, sh, a, r), x2 = this.dove(-s, dn, sh, a - 2.6 * V, r + Math.sin(h) * V * 1.3), verso = Math.sign(Math.sin(h)) || 1; if (Math.abs(x1 - c) < w - 6) return; // cosi' si passa dentro
    if (a > 22 && ai.manT > 5 && (x2 - c) * verso > -.35 * w && Math.abs(x2 - c) < w + 30) { g.side = -s; return; } // di la' si va in mezzo, o e' gia' tardi
    if ((c - x1) * verso > 0) { const q = wrap(sh - Math.atan2(c - verso * w * .45 - r, L.c[0] - 4 - a)) * s; g.mode = b.hoist > .5 ? 'lasco' : 'libero'; g.twa = clamp(q, 95 * D, dn); } // troppo bassi: si orza verso la linea
  }

  // --- al lasco ---
  // il gennaker conviene, per andare a tanti gradi dal vento (x) per tanti metri (m)? Lo dice la polare della barca; issarlo e ammainarlo costa qualche secondo
  conviene(b, ai, x, m) {
    const P = b.scheda, kn = (ai.twsS || b.w.tws) / KN, su = b.hoist > .3 || b.cmd?.gen_up; if (!P.gennaker || troppo(b, ai.twsS || b.w.tws) || b.dn?.palo) return false; const con = P.possibile(kn, clamp(x, 100, 155), true), se = P.possibile(kn, x, false), forte = .10 * smooth(17, 22, kn);
    const regge = tabella(REGGE[P.id] || REGGE['29er'], kn); return su ? x > regge - 5 && con > se * .96 && m > 0 : x > regge && con > se * (1.06 + forte) && m / KN * (1 / se - 1 / con) > 4;
  }
  // Dove porta una strambata cominciata adesso: [metri a, metri r] a passi di due decimi. La prua va come la fa andare il marinaio (Computer.manoeuvre): si poggia piano, si attraversa in fretta, di la' si orza fino a T2. H: prua, W: vento, v: metri al secondo
  svolta(ai, H, W, v, T2) {
    const M = ai.come?.strambata || PASSO.strambata, h = .2, P = []; let t = wrap(W - H), s = Math.sign(t) || 1, x = Math.abs(t) / D, a = 0, r = 0, k = 0, oltre = false; const fine = Math.min(Math.abs(T2) / D, 180 - M.esce); for (let i = 0; i < 60; i++) { k += h; if (!oltre) { if (k > .3 + Math.max(0, (ai.voce ?? .5) - .5)) x += (180 - x > M.via ? M.r0 * lerp(.45, 1, smooth(95, 122, x)) : M.r1) * h; if (x >= 180 + M.oltre) oltre = true; } else x = Math.min(360 - fine, x + M.r2 * h); const b = W - s * x * D - this.dir, u = v * (1 - .12 * Math.min(1, k / 3)); a += Math.cos(b) * u * h; r += Math.sin(b) * u * h; P.push([a, r]); } return P;
  }
  largo(v, ai, G) {
    const b = v.e.b, g = ai.goal, p = this.ar(b.x, b.y), P = b.scheda, kn = (ai.twsS || b.w.tws) / KN, side = Math.sign(b.TWA) || 1; g.hold = false; g.twa = null; g.piano = g.preciso = false; if (b.mode !== 'sail' || ai.man) return;
    const W = b.ar?.twd || b.w.twd, sh = wrap(W - this.dir), angolo = q => wrap(Math.atan2(-(q[1] - p[1]), q[0] - p[0]) + sh * .8), V = Math.max(1.5, Math.hypot(b.u, b.v)), lee = clamp(Math.atan2(Math.abs(b.v), Math.max(1.5, b.u)), 0, 9 * D), N = G.poi, ro = (b.K.dueFili ? 5.4 : 4.4) + (this.B[G.boa]?.k > 1 ? 1 : 0);
    let A, dist, stramba = false; if (G.arrivo) { const L = this.arrivo, l = clamp(per(meno(p, L.c), L.t), -L.w + 10, L.w - 10), s = per(meno(p, L.c), L.n); v.torna = s > 0 || !!v.torna && s > -16; A = piu(piu(L.c, L.t, v.torna ? l * .5 : clamp(l + Math.sign(L.t[0]) * 7 * smooth(10, 45, -s), -L.w + 8, L.w - 8)), L.n, v.torna ? -26 : 5); dist = Math.hypot(...meno(A, p)); } // da lontano si mira sette metri piu' su: col gennaker si scade, e poggiare alla fine e' facile // gia' di la' senza averla tagliata: si torna indietro e si rifa'
    else {
      const q = G.giri[0], M = q.M, dM = Math.hypot(...meno(M, p)), T2 = N.tipo === 'largo' ? Math.atan2(-q.d2[1], q.d2[0]) + sh * .8 : 0; stramba = N.tipo === 'largo' && Math.sign(T2) !== side && Math.sign(T2) !== 0 && !(dM > 50 && Math.abs(wrap(angolo(M) - b.TWA)) > 95 * D); dist = dM; // chi se la lascia alle spalle non deve strambarci attorno: deve tornarci
      if (stramba && Math.abs(b.TWA) > 100 * D) { // si stramba attorno alla boa: da quando la strambata ci passa fuori di quel che serve, si va
        const X = this.svolta(ai, b.psi, ai.twdS ?? W, V, T2), t = X.reduce((m, x) => Math.max(m, per(x, q.o)), -1e9), i = X.findIndex(x => per(x, q.o) === t); A = piu(meno(M, X[i]), q.o, ro); // si mira a dove la strambata va cominciata: larghi prima della boa, stretti dopo
        if (dM < 70) { let x0 = p, fuori = null; for (const x of X) { const x1 = piu(p, x), s0 = per(meno(x0, M), q.d), s1 = per(meno(x1, M), q.d); if (s0 < 0 && s1 >= 0) { fuori = lerp(per(meno(x0, M), q.o), per(meno(x1, M), q.o), s0 / (s0 - s1)); break; } x0 = x1; } if (fuori !== null && fuori >= ro && fuori < 60 && ai.manT > 2) { g.side = -side; g.mode = b.hoist > .5 ? 'lasco' : 'libero'; g.twa = clamp(Math.abs(T2), 100 * D, 150 * D); this.tela(v, ai, N, Math.abs(T2), N.lungo); return; } }
      } else if (stramba) { // si arriva stretti e si deve tornare indietro: si passa sopra la boa, le si gira attorno poggiando e si stramba di la'
        const s = per(meno(p, M), q.d); if (s > -13 && per(meno(p, M), q.o) > -6 && dM < 45) { g.side = side; g.mode = 'libero'; g.twa = (s < -4 && per(meno(p, M), q.o) < 3 ? Math.abs(b.TWA) / D : 140) * D; ai.noGen = true; return; } A = piu(M, q.d, -(ro + 5)); }
      else { const curva = Math.abs(wrap(Math.atan2(-q.d2[1], q.d2[0]) - Math.atan2(-G.d1[1], G.d1[0]))) / D; A = piu(M, q.o, ro + .5 + 4 * smooth(40, 110, curva)); if (per(meno(p, M), q.o) > 2 && per(meno(p, M), q.d) > -9) A = piu(piu(M, q.o, ro + 3), q.d, 14); }
    }
    this.vai(v, ai, G, A, dist, stramba);
  }
  // La boa e' passata dalla parte sbagliata, o il cancello di fuori: si torna indietro da dove si e' venuti, attorno alla boa, e si rifa'. Vero finche' lo si sta facendo
  riprova(v, ai, G) {
    const e = v.e, p = this.ar(e.b.x, e.b.y); if (G.porta) {
      const [, c] = G.P, h = p[0] - G.P[0], w = Math.abs(G.giri[0].M[1] - c), l = Math.abs(p[1] - c); if (e.dentro || h > 14 && l < w + .6 * (h - 14) || h > 40) v.rifa = false; else if (h < (l > w ? 2 : -3)) v.rifa = true; if (!v.rifa) return false; v.wp = 0; const A = [G.P[0] + 24, c]; this.vai(v, ai, G, A, 0); return true; }
    const q = G.giri[0], th = e.ang, su = G.tipo === 'su', d = Math.hypot(...meno(p, q.M)); if (th == null || !(th < (v.rifa ? su ? -120 : -75 : su ? -215 : -190) * D) || su && d > 200) { v.rifa = false; return false; }
    v.rifa = true; v.wp = 0; const R = clamp(d * .85, 14, 24), f = th + 65 * D; this.vai(v, ai, G, piu(piu(q.M, q.o, R * Math.cos(f)), q.d, R * Math.sin(f)), 0); return true;
  }
  // corr: col gennaker chi timona poggia a ogni sbandata, e in media si scade: si mira altrettanto piu' su
  // a un punto qualsiasi, da dovunque: diritti se si puo'; se e' controvento si stringe e si vira quando di la' ci si arriva. m: quanti metri mancano alla fine della gamba (0: niente gennaker)
  vai(v, ai, G, A, dist, stramba = false) {
    const b = v.e.b, g = ai.goal, p = this.ar(b.x, b.y), P = b.scheda, kn = (ai.twsS || b.w.tws) / KN, side = Math.sign(b.TWA) || 1, lee = clamp(Math.atan2(Math.abs(b.v), Math.max(1.5, b.u)), 0, 9 * D), q = meno(A, p), t = wrap(Math.atan2(-q[1], q[0]) + wrap((b.ar?.twd || b.w.twd) - this.dir) * .8), aT = Math.abs(t), s = Math.sign(t) || 1, up = upTWA(kn, P), da = Math.hypot(...q); g.hold = g.piano = g.preciso = false; g.twa = null;
    if (s !== side && !stramba && da > 12 && aT > up + 1 * D) { g.side = s; g.mode = 'libero'; g.twa = clamp(aT, up, 150 * D); this.tela(v, ai, G, aT, dist); return; } // si e' sul bordo sbagliato
    if (aT < up + 3 * D) { g.mode = 'bolina'; g.side = side; ai.noGen = true; return; } // caduti sotto la rotta: si stringe, e si vira quando di la' ci si arriva
    const alto = !stramba || dist > 260 ? this.alza(v, ai, aT, dist) : 0; if (alto) { v.gen = false; ai.noGen = true; ai.issaDa = undefined; g.side = side; g.mode = 'libero'; g.twa = Math.max(up, alto - lee); return; }
    this.tela(v, ai, G, aT, dist); g.side = side; const gen = b.hoist > .5; if (aT > 152 * D && da > 60) { g.mode = 'lasco'; g.twa = null; return; } g.mode = gen && aT > 99 * D ? 'lasco' : 'libero'; v.corr = gen ? clamp((v.corr || 0) + (Math.abs(b.TWA) - aT) * .02, 0, 22 * D) : 0; g.twa = clamp(aT - lee - v.corr, up, 160 * D); g.preciso = da < 60;
  }
  // Quando la boa sta a un angolo dove il gennaker non si tiene, e la strada e' lunga, si va prima piu' alti senza, veloci, e poi giu' col gennaker: due rotte buone invece di una lenta. Torna l'angolo a cui andare adesso, o 0 se conviene tirare dritto
  alza(v, ai, aT, m) {
    const b = v.e.b, P = b.scheda, kn = (ai.twsS || b.w.tws) / KN, x = aT / D; if (!P.gennaker || b.hoist > .3 || m < 230 || troppo(b, ai.twsS || b.w.tws)) return v.alto = 0; const basso = tabella(REGGE[P.id] || REGGE['29er'], kn) + 4; if (x < 98 || x > basso - 1) return v.alto = 0;
    if ((v.altoT = (v.altoT || 0) - 1) > 0 && v.alto !== undefined) return v.alto; v.altoT = 20; const dritto = m / P.possibile(kn, x, false); let c = dritto * (v.alto ? 1 : .94) - 7 * KN, t1 = 0; for (let a = 84; a <= x - 4; a += 4) for (let z = basso; z <= basso + 15; z += 5) { const s = Math.sin((z - a) * D), l1 = m * Math.sin((z - x) * D) / s, l2 = m * Math.sin((x - a) * D) / s, T = l1 / P.possibile(kn, a, false) + l2 / (P.possibile(kn, z, true) * .97); if (T < c) { c = T; t1 = a; } } return v.alto = t1 * D;
  }
  // gennaker su o giu', per la gamba G ad aT radianti dal vento, con m metri ancora da fare
  // v.dubbio: se e' gia' su non lo si ammaina per un istante storto. v.scade: da quanto, col gennaker su, si va piu' bassi di dove si dovrebbe: chi non tiene la rotta lo ammaina e per quella gamba non ci riprova
  tela(v, ai, G, aT, m) {
    const b = v.e.b, giu = this.posa(G) ? 62 + 3 * Math.max(1, b.u) : 0; if (v.scade < 4) v.scade = b.hoist > .9 && Math.abs(b.TWA) > aT + 7 * D && aT < 122 * D && m > 30 ? (v.scade || 0) + .1 : Math.max(0, (v.scade || 0) - .1); let si = !(v.scade >= 4) && this.conviene(b, ai, aT / D, m - giu); if (!si && b.hoist > .9 && m > giu && !(v.scade >= 4)) { v.dubbio = (v.dubbio || 0) + .1; si = v.dubbio < 1.2; } else v.dubbio = 0; v.gen = si; ai.noGen = !si; ai.issaDa = si ? 100 : undefined;
  }
  // la partenza al traverso: ognuno va al suo punto della linea a tutta velocita'. Chi e' in anticipo orza, lascia sbattere le vele e aspetta
  viaLarga(v, ai, clock) {
    const e = v.e, b = e.b, g = ai.goal, L = this.via, p = this.ar(b.x, b.y), s = per(meno(p, L.c), L.n), l = per(meno(p, L.c), L.t), w = Math.max(6.5, L.w - 6.5), T0 = Math.atan2(-L.n[1], L.n[0]), lato = Math.sign(T0) || 1, kn = (ai.twsF || b.w.tws) / KN, side = Math.sign(b.TWA) || 1; ai.noGen = true; g.hold = false; g.twa = null; g.piano = true; g.preciso = false; e.rv ??= clamp(l, -w, w);
    const sh = wrap((b.ar?.twd || b.w.twd) - this.dir), angolo = q => wrap(Math.atan2(-(q[1] - p[1]), q[0] - p[0]) + sh * .8), up = upTWA(kn, b.scheda), V = b.scheda.possibile(kn, Math.abs(T0) / D, false) * KN * .94, lee = Math.atan2(Math.abs(b.v), Math.max(1.5, b.u)); if (b.mode !== 'sail' || ai.man) return;
    if (clock > 0 && s > 1.5 || v.torna) { v.torna = s > -14 || Math.abs(l) > L.w - 4; if (v.torna) { const t = angolo(piu(piu(L.c, L.t, clamp(l, -w + 8, w - 8)), L.n, -22)); g.mode = 'libero'; g.side = Math.abs(t) > 150 * D ? side : Math.sign(t) || 1; g.twa = clamp(Math.abs(t), up, 150 * D); return; } } // di la' senza essere partiti: si torna indietro
    const A = piu(piu(L.c, L.t, e.rv), L.n, 6), t = angolo(A), manca = -s / Math.max(.6 * V, .25 * V + .75 * b.u) + 2.2 * clamp(1 - b.u / (.85 * V), 0, 1) + (ai.lateStart || 0) - .35 - 4 / Math.max(3, b.u); g.side = lato; g.mode = 'libero'; g.twa = clamp(Math.sign(t) === lato ? Math.abs(t) - lee : up, up, 140 * D);
    if (clock < -manca - .4 && s < -5) { g.hold = true; g.twa = null; } else if (clock < -.6 && s > -5) g.frena = true; // troppo presto
  }
}
// quanti metri si fanno al traverso, da fermi e senza gennaker, nei trenta secondi prima del via: tanto sta la griglia dalla linea, cosi' chi va subito e non sbaglia niente ci arriva con lo sparo. Due angoli dal vento, poi [nodi, metri al primo, metri al secondo], misurati col marinaio al computer
const CORSA = { '29er': [108, 118, [[6, 61, 57], [8, 75, 71], [10, 95, 88], [12, 104, 102], [16, 128, 126], [20, 177, 172], [25, 217, 217]]], '49er': [108, 124, [[6, 76, 66], [8, 98, 91], [10, 157, 132], [12, 183, 144], [16, 197, 196], [20, 205, 200], [25, 237, 237]]] };
const tabella = (Q, kn) => { let i = 0; while (i < Q.length - 2 && Q[i + 1][0] < kn) i++; const [a, b] = [Q[i], Q[i + 1]]; return lerp(a[1], b[1], clamp((kn - a[0]) / (b[0] - a[0]), 0, 1)); }, rincorsa = (S, kn, t) => { const [t0, t1, Q] = CORSA[S.id] || CORSA['29er']; return lerp(tabella(Q, kn), tabella(Q.map(q => [q[0], q[2]]), kn), clamp((t - t0) / (t1 - t0), 0, 1)); };
// quanto stretti al vento si va davvero col gennaker, e ci si guadagna: [nodi, gradi]. Piu' su la barca sbanda e chi timona deve poggiare, e senza gennaker si arriva prima. Misurato tenendo una rotta per un minuto con e senza, raffiche comprese
const REGGE = { '29er': [[6, 100], [12, 104], [14, 110], [16, 115], [20, 124], [23, 131]], '49er': [[6, 110], [8, 116], [10, 122], [12, 127], [16, 129], [20, 138], [23, 143]] };
