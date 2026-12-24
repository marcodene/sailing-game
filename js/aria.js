// L'aria sporca: che cosa fa al vento una barca che ci naviga dentro. Nessun codice grafico, niente a caso: tutto viene dallo stato delle barche, percio' in rete ogni pagina trova gli stessi numeri.
// Ogni barca lascia due cose, tutte e due distese lungo il suo vento APPARENTE:
// - un vortice a ferro di cavallo: in piedi lungo le vele, poi via sottovento dalla testa d'albero, con la sua immagine sotto l'acqua. Viene dalla portanza e GIRA il vento.
//   Dietro e un po' sopravvento il vento arriva piu' da prua (scarso) e piu' piano; davanti e sottovento un filo piu' da poppa e piu' forte: e' il posto buono di chi sta sottovento e avanti.
// - una scia lenta e agitata: viene dalla resistenza, si allarga e si mescola andando lontano. TOGLIE vento. In poppa, con le vele di traverso, e' quasi tutto qui.
// Fonti, numeri e confronti: docs/ARIA.md. Prove: test/aria.test.mjs
import { clamp, lerp, smooth, wrap, KN } from './wind.js';
const RO = 1.225, R2P = Math.sqrt(2 * Math.PI), PI4 = 4 * Math.PI;
// h: quota del vortice di testa, tre quarti dell'attrezzatura (e' li' che si arrotola); hs: quanto e' alta la scia lenta; n, nk: nucleo del vortice (m) e quanto si gonfia per metro; leg: quanto conta il vortice in piedi accanto alla barca
// cx: scafo, albero e persone (m2); k: quanto si allarga la scia per metro, con poco e con tanto vento; l: metri dopo cui il giro del vento si riduce a un terzo, con poco e con tanto vento; b: mezza larghezza di chi ascolta: una vela non e' un punto
export const ARIA = { h: 4.7, hs: 5.9, n: 2.2, nk: .05, leg: .7, cx: .9, k: [.030, .055], l: [38, 20], b: 1.2, turb: .40, tau: .5, lontano: 72 };
const A = ARIA, ZB = 1.6, ZA = 4.5, ZC = 3;

// quello che una barca lascia nell'aria, com'e' adesso
export class Scia {
  constructor() { this.v = false; this.g = this.d = 0; this.x = this.y = this.t = this.vx = this.vy = this.mx = this.my = this.ex = this.ey = this.V = this.H = this.Hs = this.tg = this.l = this.k = this.s0 = this.c0 = 0; }
  // b: la barca dopo il suo ultimo passo. dt: quanto tempo e' passato; una vela che si gonfia o si sventa ci mette mezzo secondo a cambiare l'aria dietro
  leggi(b, dt) {
    const w = b.w, s = Math.sin(b.psi), c = Math.cos(b.psi), cf = Math.cos(b.phi), f = b.f; if (!(w.tws > 0)) { this.v = false; return this; }
    const vx = this.vx = b.u * s + b.v * c * cf, vy = this.vy = b.u * c - b.v * s * cf, ax = -w.tws * Math.sin(w.twd) - vx, ay = -w.tws * Math.cos(w.twd) - vy, V = Math.max(.8, Math.hypot(ax, ay)), ex = this.ex = ax / V, ey = this.ey = ay / V; this.V = V; { const q = this.v && dt > 0 ? Math.min(1, dt / (Math.abs(vx - this.mx) + Math.abs(vy - this.my) > 3 ? .5 : 2)) : 1; this.mx += (vx - this.mx) * q; this.my += (vy - this.my) * q; } // mx, my: velocita' media degli ultimi due secondi, per guardare avanti senza seguire ogni oscillazione
    // senza vele, o senza albero, niente vortice: resta solo la scia bassa di scafo e persone
    const su = b.dn.albero ? 0 : 1, m = Math.hypot(f.main[0], f.main[1]) * su, j = Math.hypot(f.jib[0], f.jib[1]) * su, g = Math.hypot(f.gen[0], f.gen[1]) * su, X = (f.main[0] + f.jib[0] + f.gen[0]) * su, Y = (f.main[1] + f.jib[1] + f.gen[1]) * cf * su, wx = X * s + Y * c, wy = X * c - Y * s, D = Math.max(0, wx * ex + wy * ey), L = wy * ex - wx * ey, H = this.H = Math.max(.7, A.h * Math.abs(cf)), r = RO * V * V;
    this.Hs = lerp(1.4, Math.max(1.4, A.hs * Math.abs(cf)), smooth(.02, .3, (m + j + g) / r)); this.tg = clamp(Math.tan(clamp(b.phi, -1.1, 1.1)), -1.2, 1.2); const xc = (-.3 * m + 1.3 * j + 1.9 * g) / (m + j + g + 5), yc = ZC * this.tg; this.x = b.x + xc * s + yc * c; this.y = b.y + xc * c - yc * s; this.rx = c; this.ry = -s; // il centro delle vele, a tre metri di quota
    // g: circolazione divisa per la velocita', metri; d: resistenza che resta nella scia divisa per rho V2, metri quadrati. Quella indotta e' gia' nel vortice
    const G = L / (r * H), ind = L * L / (r * 5.1 * H * H), R = Math.max(D - ind, .03 * D) / r + .5 * A.cx, e = this.v ? Math.min(1, dt / A.tau) : dt > 0 ? 0 : 1; if (!this.v) { this.g = this.d = 0; this.v = true; } this.g += (clamp(G, -6, 6) - this.g) * e; this.d += (clamp(R, 0, 12) - this.d) * e;
    // quanto in fretta l'aria si rimescola: piu' vento, piu' turbolenza; e conta il tempo, non la strada: con l'apparente debole la scia va piano e si mescola prima
    const q = smooth(3.5, 9, w.tws), T = clamp(w.tws / V, .55, 2); this.l = lerp(A.l[0], A.l[1], q) / Math.sqrt(T); this.k = lerp(A.k[0], A.k[1], q) * T; this.s0 = .25 + this.d / (R2P * this.Hs * .345); this.t = b.t; return this;
  }
}

// Una scia sola in un punto: somma in o.x, o.y (m/s, est e nord) quello che aggiunge al vento, e in o.tb quanto l'aria e' agitata (m/s)
function posa(S, x, y, z, t, o) {
  const h = t - S.t, sh = (z - ZC) * S.tg, dx = x - S.x - (h > 1 ? S.mx : S.vx) * h - S.rx * sh, dy = y - S.y - (h > 1 ? S.my : S.vy) * h - S.ry * sh, d2 = dx * dx + dy * dy; if (d2 > A.lontano * A.lontano) return; // la barca si sposta; in alto l'albero sbandato sta piu' sottovento
  const ex = S.ex, ey = S.ey, s = dx * ex + dy * ey, m0 = dy * ex - dx * ey, g = S.g, sg = g < 0 ? -1 : 1, H = S.H, p = s > 0 ? s : 0, f = Math.exp(-p / S.l), giu = Math.abs(g) / (Math.PI * H) * S.l * (1 - f) * .75, m = m0 + sg * giu, n2 = (A.n + A.nk * p) ** 2; // la scia si sposta da sola sopravvento, spinta dal vortice
  const a = H - z, b = H + z, q1 = m * m + a * a + n2, q2 = m * m + b * b + n2, r2 = d2 + A.n * A.n, bo = .5 * (a / Math.sqrt(r2 + a * a) + b / Math.sqrt(r2 + b * b)), le = A.leg * g / (PI4 * .5) / r2 * bo;
  let un = -g / PI4 * f * (a / q1 * (1 + s / Math.sqrt(s * s + q1)) + b / q2 * (1 + s / Math.sqrt(s * s + q2))) - le * s, ue = le * m0, tb = 0;
  if (s > -2.5) { // la scia lenta: quantita' di moto tolta al vento, larga s0 alla partenza. Subito dietro a una vela di traverso l'aria e' quasi ferma
    const sl = S.s0 + S.k * p, al = S.Hs + .5 * S.k * p, cd = Math.min(.35, S.d / (R2P * sl * al)), C = Math.min(.72, (1 - Math.sqrt(1 - 2.8284 * cd)) / 1.4142 * Math.exp(-p / (1.6 * S.l)) * (1 + .9 * smooth(1.5, 5, S.d) * Math.exp(-p / 6))) * smooth(-2.5, 2, s), l2 = sl * sl + A.b * A.b, su = smooth(al + .8, al - 1.6, z), q = C * su; ue -= q * sl / Math.sqrt(l2) * Math.exp(-.5 * m * m / l2); tb = q * Math.exp(-.5 * m * m / (l2 + .6)) + .12 * Math.abs(g) / H * f * Math.exp(-.5 * m * m / (l2 + 2)) * smooth(-2.5, 3, s); }
  const V = S.V * (1 - smooth(.72, 1, Math.sqrt(d2) / A.lontano)); o.x += V * (ue * ex - un * ey); o.y += V * (ue * ey + un * ex); o.tb += V * tb;
}

// quello che una barca sente: perso (0..1) e giro (rad) del vento, tb aria agitata (m/s), tws e twd il vento pulito che avrebbe da sola; gx, gy quanto cambia salendo di un metro; fx, fy i colpi dell'aria agitata adesso
export const pulita = () => ({ perso: 0, giro: 0, tb: 0, gx: 0, gy: 0, fx: 0, fy: 0, tws: 0, twd: 0 });
const O = { x: 0, y: 0, tb: 0 }, Q = { x: 0, y: 0, tb: 0 };
// Tutte le scie di un lago. Una per tutte le barche: chi ascolta non sente mai la propria
export class Scie {
  constructor() { this.b = []; this.n = 0; }
  // da chiamare una volta per passo, prima che le barche si muovano: vuota, poi una barca alla volta
  vuota() { this.n = 0; }
  metti(b, dt) { (b.scia ||= new Scia()).leggi(b, dt); this.b[this.n++] = b; }
  // Quello che le barche (tranne io) aggiungono al vento nel punto x, y (est, nord), quota z sull'acqua, all'istante t (tempo delle barche; se manca, adesso).
  // o.x, o.y: m/s da sommare al vento; o.tb: quanto e' agitata l'aria, m/s
  in(x, y, z, t, io, o = {}) { o.x = o.y = o.tb = 0; for (let i = 0; i < this.n; i++) { const b = this.b[i], S = b.scia; if (b !== io && S.v) posa(S, x, y, z, t ?? S.t, o); } return o; }
  // Lo stesso in parole da velista: dato il vento pulito w {tws, twd} dice quello che c'e' davvero: o.tws, o.twd, o.perso (0..1, quanto vento manca; sotto zero ce n'e' di piu') e o.giro (rad, di quanto e' girato; sopra zero verso destra)
  vento(x, y, z, w, io = null, o = {}, t) { this.in(x, y, z, t, io, o); somma(w, o.x, o.y, o); return o; }
  // La barca b ascolta: il vento del suo punto cambia. Due quote, un terzo e tre quarti dell'albero, dalla parte dove l'albero sbanda; quello che cambia salendo resta in b.ar per ogni striscia di vela
  su(b, w) {
    const r = b.ar; r.tws = w.tws; r.twd = w.twd; r.perso = r.giro = r.tb = r.gx = r.gy = r.fx = r.fy = 0; if (this.n < 2 && this.b[0] === b) return r;
    const cf = Math.cos(b.phi), sf = Math.sin(b.phi), s = Math.sin(b.psi), c = Math.cos(b.psi); this.in(b.x + c * ZB * sf, b.y - s * ZB * sf, ZB * cf, b.t, b, O); this.in(b.x + c * ZA * sf, b.y - s * ZA * sf, ZA * cf, b.t, b, Q); const x = (O.x + Q.x) / 2, y = (O.y + Q.y) / 2; r.tb = (O.tb + Q.tb) / 2; if (Math.abs(x) + Math.abs(y) + r.tb < 1e-4) return r;
    r.gx = (Q.x - O.x) / (ZA - ZB); r.gy = (Q.y - O.y) / (ZA - ZB); { const v = w.tws, d = w.twd; somma(w, x, y, r); w.tws = r.tws; w.twd = r.twd; r.tws = v; r.twd = d; }
    // l'aria agitata: vortici di qualche metro che passano due o tre volte al secondo. Seni e non caso: ogni pagina sente gli stessi
    const t = b.t, k = A.turb * r.tb, i = (b.x + b.y) * .9; r.fx = k * (.8 * Math.sin(9.1 * t + i) + .6 * Math.sin(16.7 * t - 1.7 * i + 1)); r.fy = k * (.8 * Math.sin(7.7 * t - 1.3 * i + 2) + .6 * Math.sin(14.9 * t + 1.1 * i + 4)); return r;
  }
}
// Per la mappa: dove sta l'aria sporca della barca b. o: { x, y punto di partenza, px, py punto dove quasi non conta piu', da, a mezza larghezza ai due capi (m), k quanto pesa 0..1 }
export function striscia(b, o = {}) { const S = b.scia; if (!S?.v) return null; const L = clamp(1.05 * S.l, 14, 45), sg = S.g < 0 ? -1 : 1, giu = sg * Math.abs(S.g) / (Math.PI * S.H) * S.l * (1 - Math.exp(-L / S.l)) * .75; o.x = S.x; o.y = S.y; o.px = S.x + S.ex * L + S.ey * giu; o.py = S.y + S.ey * L - S.ex * giu; o.da = 1.6 + .5 * S.s0; o.a = o.da + S.k * L + 1.4; o.k = clamp(Math.abs(S.g) * .28 + (S.d - .45) * .13, 0, 1); return o; }
// vento w piu' una spinta x, y: mai piu' di tre quarti del vento che c'era
function somma(w, x, y, o) {
  const k = Math.hypot(x, y), mx = .75 * w.tws + 1e-6; if (k > .5 * mx) { const q = mx * (.5 + .5 * Math.tanh((k / mx - .5) * 2)) / k; x *= q; y *= q; } const X = -w.tws * Math.sin(w.twd) + x, Y = -w.tws * Math.cos(w.twd) + y, v = Math.hypot(X, Y), d = wrap(Math.atan2(-X, -Y) - w.twd); o.perso = 1 - v / (w.tws + 1e-6); o.giro = d; o.tws = v; o.twd = w.twd + d;
}

// --- vale la pena uscirne? ---------------------------------------------------------------------------------------------------------
// Quanto costa l'aria in un punto, in frazione della strada verso la meta: sopra zero si perde, sotto si guadagna. Conta il vento che manca e quanto e' girato dalla parte sbagliata. Col gennaker fra 8 e 10 nodi costa il triplo: si smette di planare
const C = {}, D = Math.PI / 180;
function pena(W, b, x, y, t, lato, twa, gen) { W.in(x, y, ZC, t, b, C); if (Math.abs(C.x) + Math.abs(C.y) < .02) return 0; const r = b.ar; somma(r, C.x, C.y, C); const kn = r.tws / KN; return (gen ? 1.2 + 2.6 * smooth(6.5, 8.5, kn) * (1 - smooth(9, 10.8, kn)) : lerp(.8, .45, smooth(6, 17, kn))) * C.perso + (twa < 95 * D ? -1 : 1) * lato * C.giro * Math.min(1.3, Math.abs(Math.tan(twa))); }
// Quanti metri si perdono verso la meta nei prossimi quaranta secondi: tenendo la rotta, girando (virata, o strambata alle portanti), poggiando o orzando. Le altre barche si immaginano dritte, come vanno adesso.
// o: { twa: angolo buono al vento (rad), gira: metri che costa la manovra, contro: la barca davanti da coprire, uso: quanto conta quello che perde lei }. Quanto rendono e costano otto gradi piu' larghi o quattro piu' stretti viene dalle prove (docs/ARIA.md)
export const ORIZZONTE = 40, PIEGA = 9; // secondi: fin dove si guarda; quanto dura una correzione di rotta
// metri al secondo che la barca q perde per colpa di b, se fra t secondi b sta in x, y e q ha tirato dritto
function subisce(b, x, y, q, t) { const Z = q.scia; if (!Z?.v) return 0; C.x = C.y = C.tb = 0; posa(b.scia, q.x + Z.mx * t - x + b.x, q.y + Z.my * t - y + b.y, ZC, b.scia.t, C); const r = q.ar, a = Math.abs(q.TWA); somma(r, C.x, C.y, C); return Math.max(0, C.perso + (a < 95 * D ? -1 : 1) * Math.sign(q.TWA) * C.giro * Math.min(1.3, Math.abs(Math.tan(a)))) * Math.hypot(Z.vx, Z.vy) * Math.abs(Math.cos(a)); }
export function scelte(b, W, o, R = {}) {
  const r = b.ar, S = b.scia, lato = Math.sign(b.TWA) || 1, su = Math.abs(b.TWA) < 95 * D, gen = b.hoist > .5, V = Math.max(1.5, Math.hypot(S.mx, S.my)), h0 = Math.atan2(S.mx, S.my), vm = V * Math.abs(Math.cos(o.twa)), dt = 2, h1 = r.twd + lato * (o.twa + (su ? 3 * D : 0)); // h1: rotta sulle altre mure
  const via = (dh, vel, costo, gira) => { let x = b.x, y = b.y, m = 0; for (let t = dt / 2; t < ORIZZONTE; t += dt) { const k = clamp((t - 1) / (gira ? 2.5 : 2), 0, 1) * (gira || t < PIEGA ? 1 : 0), h = gira ? h0 + wrap(h1 - h0) * k : h0 + dh * k, v = gira ? V * (t < 1 ? 1 : lerp(.55, 1, clamp((t - 2) / 5, 0, 1))) : V * lerp(1, vel, k); x += Math.sin(h) * v * dt / 2; y += Math.cos(h) * v * dt / 2; if (o.contro && !gira) m -= o.uso * subisce(b, x, y, o.contro, t) * dt; m += ((gen ? 1.5 : 1.7) * pena(W, b, x, y, b.t + t, gira && k > .5 ? -lato : lato, o.twa, gen) + (gira ? 0 : costo * k)) * vm * dt * Math.exp(-t / 45); x += Math.sin(h) * v * dt / 2; y += Math.cos(h) * v * dt / 2; } return m; };
  R.tieni = via(0, 1, 0); R.nuova = via(0, 1, 0, true); R.gira = R.nuova + o.gira; if (su) { R.poggia = via(-lato * 8 * D, 1.07, .05); R.orza = via(lato * 4 * D, .94, .01); } else { R.poggia = via(-lato * 6 * D, .93, gen ? .05 : .02); R.orza = via(lato * 7 * D, 1.04, gen ? lerp(.03, .10, smooth(9, 11.5, r.tws / KN)) : .05); } return R;
}
