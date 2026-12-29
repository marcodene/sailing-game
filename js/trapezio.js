// Al trapezio: aggancio, uscita, posizione fuori e rientro. Sul 29er il prodiere, sul 49er tutti e due: ognuno ha il suo Appeso e il suo Cavo.
// La fisica da' il tempo (fase, trap) e dice dove sta il peso; qui si decide come ci arriva il corpo. Le pose chiave vengono dalla scheda docs/manovre/uscita-trapezio.md.
// Sopra le pose lavora la geometria: il cavo non si allunga, i piedi restano dove poggiano, le gambe cedono quando la barca rolla.
import { Quaternion, Matrix4 } from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
import { V, deckY, BD } from './hull3d.js';
import { LEVA } from './corpi.js';
import { divario } from './ingombri.js';

const D = Math.PI / 180, Y = V(0, 1, 0), ZERO = V(), S2 = ['L', 'R'], ease = t => t * t * t * (t * (6 * t - 15) + 10);
export const AGG = .35, USC = 1 / .92, FUORI = AGG + USC, FERMO = 1.90; // secondi della clip: fine aggancio, durata dell'uscita, peso tutto fuori, corpo a posto. I primi due sono quelli della fisica
// Quello che cambia da una barca all'altra sta in BD.trap (js/disegni.js): dov'e' il bordo, dove sta il peso seduto e tutto fuori, quando si staccano i piedi, dove riposa l'anello
const LASCIA = { prua: 1.29, poppa: 1.42 }; // quando le mani lasciano maniglia e anello
const PIA = .066, TALLO = .040; // suola: dalla caviglia al punto che preme sul bordo, e al tallone
const FIANCO = 1.25; // radianti da prua: piu' avanti di cosi' il cavo libero sarebbe davanti agli occhi

// inclinazione verso fuori (90 = dritto), rotazione verso l'interno della barca (0 = verso prua), piegato in avanti -> alto e avanti di un pezzo di corpo. s: lato
export function axes([A, P, L], s, U, F) { const a = A * D, p = P * D, l = L * D, u = V(0, Math.sin(a), s * Math.cos(a)), q = V(0, Math.cos(a), -s * Math.sin(a)), f = V(Math.cos(p), 0, 0).addScaledVector(q, Math.sin(p)).normalize(); U.copy(u).multiplyScalar(Math.cos(l)).addScaledVector(f, Math.sin(l)); F.copy(f).multiplyScalar(Math.cos(l)).addScaledVector(u, -Math.sin(l)); }

// t secondi; z bacino oltre il bordo; dx verso prua; p bacino, c busto (come in axes); g dove guarda; kp, ka da che parte vanno le ginocchia di prua e di poppa
export const CLIP = [
  { t: 0, z: .038, dx: 0, p: [88, 60, -8], c: [86, 34, 12], g: [1, .02, -.20], kp: [.42, .75, -.6], ka: [-.1, .75, -.6] },
  { t: .20, z: .040, dx: 0, p: [87, 62, -5], c: [82, 44, 13], g: [.35, -.95, -.35], kp: [.42, .75, -.6], ka: [-.1, .75, -.6] },
  { t: .35, z: .070, dx: 0, p: [83, 62, 0], c: [74, 46, 13], g: [.70, -.45, -.30], kp: [.38, .8, -.5], ka: [-.09, .78, -.55] },
  { t: .60, z: .221, dx: 0, p: [72, 63, 4], c: [61, 46, 14], g: [1, -.12, -.25], kp: [.27, .92, -.2], ka: [-.08, .82, -.48] },
  { t: .78, z: .371, dx: 0, p: [62, 64, 2], c: [60, 46, 16], g: [1, .02, -.25], kp: [.22, .96, .08], ka: [-.07, .86, -.32] },
  { t: 1.08, z: .599, dx: -.04, p: [44, 68, 0], c: [55, 48, 14], g: [1, .02, -.20], kp: [.17, .98, .1], ka: [-.07, .98, .1] },
  { t: 1.44, z: .861, dx: -.10, p: [34, 72, 0], c: [50, 50, 8], g: [1, .02, -.15], kp: [.12, 1, .1], ka: [-.08, 1, .1] },
  { t: 1.90, z: .880, dx: -.17, p: [24, 74, -2], c: [30, 52, 4], g: [1, .03, -.12], kp: [.12, 1, .1], ka: [-.1, 1, .1] }];

// passa per tutti i punti senza tornare indietro fra l'uno e l'altro (Fritsch e Carlson), ferma ai due capi
function curva(T, P) {
  const n = T.length, h = [], d = [], m = new Array(n).fill(0); for (let i = 0; i < n - 1; i++) { h[i] = T[i + 1] - T[i]; d[i] = (P[i + 1] - P[i]) / h[i]; }
  for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) { const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i]); }
  return t => { if (t <= T[0]) return P[0]; if (t >= T[n - 1]) return P[n - 1]; let i = 0; while (t > T[i + 1]) i++; const u = (t - T[i]) / h[i], u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * P[i] + (u3 - 2 * u2 + u) * h[i] * m[i] + (3 * u2 - 2 * u3) * P[i + 1] + (u3 - u2) * h[i] * m[i + 1]; };
}
let CH = null; export function prepara() { const T = CLIP.map(k => k.t), tre = n => [0, 1, 2].map(i => curva(T, CLIP.map(k => k[n][i]))); CH = { z: curva(T, CLIP.map(k => k.z)), dx: curva(T, CLIP.map(k => k.dx)), p: tre('p'), c: tre('c'), g: tre('g'), kp: tre('kp'), ka: tre('ka') }; } prepara();

// una lunghezza che si avvicina al suo massimo senza sbatterci contro
const morbida = (L, mx, e) => (L <= mx - e ? L : mx - e * Math.exp(-(L - mx + e) / e));
// e una che non scende sotto il suo minimo: comincia a frenare poco prima, e ci arriva piano
const almeno = (L, mn, e) => (L >= mn + e ? L : L <= mn - e ? mn : L + (mn + e - L) ** 2 / (4 * e));
// il bordo a quella distanza dalla poppa: mezza larghezza e quota dove preme la suola
const bordo = x => { const z = BD.trap.bordo(x); return { z, y: deckY(x, z - .013) - .002 }; };

// di quanto e verso dove si sposta il bacino perche' fra anca (d, dalla caviglia; L lunga) e caviglia ci siano almeno la radice di m2 metri
const sale = (d, L, m2) => { const e = d.clone().divideScalar(L || 1).lerp(Y, smooth(-.02, .08, d.y)).normalize(), k = d.dot(e); return e.multiplyScalar(Math.sqrt(Math.max(0, k * k + m2 - L * L)) - k); };

// un piede appoggiato dove la coperta pende: la suola la segue, in su e in giu', finche' una caviglia ci arriva. p: caviglia, solo x e z; toe: punta, in orizzontale
export function pianta(p, toe, ank) { const a = deckY(p.x, p.z), r = clamp(Math.atan2(deckY(p.x + toe.x * .09, p.z + toe.z * .09) - deckY(p.x - toe.x * .05, p.z - toe.z * .05), .14), -.62, .62), c = Math.cos(r), q = Math.sin(r), t = V(toe.x, 0, toe.z).normalize(); const o = { p: V(p.x, a + ank / c + .006, p.z), toe: t.clone().multiplyScalar(c).setY(q), up: t.clone().multiplyScalar(-q).setY(c) }; let su = 0; for (const d of [-.045, .02, .066, .10]) su = Math.max(su, deckY(o.p.x - o.up.x * ank + o.toe.x * d, o.p.z - o.up.z * ank + o.toe.z * d) - (o.p.y - o.up.y * ank + o.toe.y * d)); o.p.y += su; return o; } // dove la coperta fa uno spigolo la suola ci si appoggia sopra, non ci entra

export class Appeso {
  constructor(c, chi = 'crew') { this.c = c; this.chi = chi; this.via(); }
  serve(o) { return o.trap > 0 || o.fase === 'hook' || o.fase === 'out' || o.fase === 'unhook'; }
  via() { this.on = false; this.su = 0; this.fi = this.sd = this.vs = 0; this.a0 = this.sc = null; this.sh = this.vh = 0; }

  // Il tempo della clip insegue la fisica: prende la sua velocita' e recupera piano quello che manca, senza saltare nemmeno se lo stato arriva a strappi dalla rete.
  // Quello che conta e' dove sta il peso: chi si aggancia prima di essere arrivato sul bordo ci arriva scivolando (sh), e solo da li' esce.
  // fi arriva a FUORI insieme al peso; l'ultimo pezzo, distendersi e sdraiarsi (sd, 0-1), va per conto suo: uscendo viene dopo, rientrando si scioglie mentre si torna dentro
  tempo(o, dt, subito) {
    const lega = o.fase === 'hook', y = Math.abs(o.y), [SEDE, FINE] = BD.trap[this.chi].corsa(o.x), e = y + o.trap * (FINE - y) - SEDE, a = lega ? AGG : o.fase === 'unhook' ? 0 : AGG + USC * Math.max(0, e) / (FINE - SEDE), m = smooth(.80, 1, o.trap); this.spo = Math.min(0, e); if (subito) { this.sh = this.spo; this.vh = 0; this.fi = lega ? 0 : a; this.sd = lega ? 0 : m; this.vs = 0; this.a0 = a; this.da = this.vf = lega ? 1 : 0; return; }
    if (!(dt > 0)) return; { const w = 15, j = this.vh + w * (this.sh - this.spo), q = Math.exp(-w * dt); this.sh = this.spo + (this.sh - this.spo + j * dt) * q; this.vh = (this.vh - w * j * dt) * q; } if (this.a0 === null) { this.a0 = a; this.da = this.vf = 1; } const f = this.fi, v = lega ? 1 : o.fase === 'unhook' ? -AGG / .3 : clamp((a - this.a0) / dt, -2, 1); this.a0 = a; this.da += (v - this.da) * (lega ? 1 : 1 - Math.exp(-dt * 22));
    if (lega) { this.vf = 1; this.fi = Math.min(AGG + .05, f + dt); } else { this.vf += clamp(clamp(this.da + (a - f) * (this.da < 0 ? 5 : 8), -2.3, 1.12) - this.vf, -13 * dt, 18 * dt); this.fi = clamp(f + dt * this.vf, 0, FUORI); }
    const R = FERMO - FUORI, vuole = this.fi > FUORI - .03 ? m : Math.min(m, this.sd), w = clamp((vuole - this.sd) * 7, -1 / .34, 1 / R); if (f < FUORI && this.fi >= FUORI) this.vs = Math.max(this.vs, this.vf / R); this.vs += clamp(w - this.vs, -18 * dt, 9 * dt); this.sd = clamp(this.sd + this.vs * (f < FUORI && this.fi >= FUORI ? clamp((f + dt * this.vf - FUORI) / Math.max(this.vf, .1), 0, dt) : dt), 0, 1);
  }
  get ora() { return this.fi + (FERMO - FUORI) * this.sd; }
  leggi(c) { return this.sd > 0 ? c(this.fi) + c(FUORI + (FERMO - FUORI) * this.sd) - c(FUORI) : c(this.fi); }

  // dove sta il gancio del trapezio con il bacino in h
  gancio(h, pu, pf) { const s = this.c.s, q = s.cinta, k = s.hc; return h.clone().addScaledVector(pu, q.y - k.y).addScaledVector(pf, q.z - k.z); }

  // acc: accovacciato sul bordo mentre rientra: le punte guardano dentro la barca, non in alto
  // piede che preme sul bordo in c: la suola segue lo stinco, con la caviglia piegata quanto riesce una caviglia. Di lato la suola resta piatta sul bordo: li' cede la caviglia
  appoggio(c, n, prua, hip, polo) {
    const S = this.c.s, s = this.s, j = this.c.jointOf(n, hip), acc = this.acc || 0, dito = V(prua ? lerp(.25, .34, acc) : lerp(.10, .14, acc), lerp(1, .25, acc), -s * lerp(.45, 1, acc)), up = V(0, .9, .43 * s).normalize(), toe = V(), p = V();
    for (let i = 0; i < 5; i++) { toe.copy(dito).addScaledVector(up, -dito.dot(up)).normalize(); p.copy(c).addScaledVector(up, S.ank).addScaledVector(toe, -PIA); const l = Math.min(S.leg * .998, j.distanceTo(p)), fl = Math.PI - Math.acos(clamp((S.len.th ** 2 + S.len.sh ** 2 - l * l) / (2 * S.len.th * S.len.sh), -1, 1)), st = S.ik(j, p.clone(), S.len.th, S.len.sh, polo).m.sub(p).normalize(); st.x *= .30; st.normalize(); if (st.z * s < -.24) { st.z = -.24 * s; st.normalize(); } /* accucciato la suola resta sul bordo: e' la caviglia che si piega */ const d = lerp(2, 17, smooth(20, 110, fl / D)) * D, t0 = dito.clone().addScaledVector(st, -dito.dot(st)).normalize(); up.copy(st).multiplyScalar(Math.cos(d)).addScaledVector(t0, -Math.sin(d)).normalize(); }
    toe.copy(dito).addScaledVector(up, -dito.dot(up)).normalize(); p.copy(c).addScaledVector(up, S.ank).addScaledVector(toe, -PIA); return { p, toe, up };
  }
  // il piede che preme si gira alla velocita' di una caviglia
  lento(F, q, dt, w = 7) { const B = (t, u) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(V().crossVectors(u, t), u, t)), a = B(F.toe, F.up), b = B(q.toe, q.up), an = a.angleTo(b); if (!(dt > 0) || an < 1e-4) return q; a.rotateTowards(b, Math.min(w * dt, an * (1 - Math.exp(-dt * lerp(20, 200, smooth(.03, .08, an)))))); /* a gamba quasi tesa un millimetro del bacino gira la caviglia di qualche grado */ q.toe = V(0, 0, 1).applyQuaternion(a); q.up = V(0, 1, 0).applyQuaternion(a); q.p.copy(F.c).addScaledVector(q.up, this.c.s.ank).addScaledVector(q.toe, -PIA); return q; }
  fondo(x, prua) {
    const s = this.s, S = this.c.s, fx = x + (prua ? .165 : -.165), toe = V(prua ? .34 : .10, 0, -s).normalize(), A = BD.trap.ala; if (!A) return { p: V(fx, deckY(fx + toe.x * .07, .325) + S.ank + .012, s * .395), toe, up: V(0, 1, s * .10).normalize() };
    const z = A.piede(Math.abs(this.c.hip.z)); return pianta(V(fx, 0, s * z), toe, S.ank); // sull'ala i piedi seguono il bacino, fra il fondo e il bordo
  }

  corpo(o, dt) {
    const ala = BD.trap.ala, c = this.c, S = c.s, first = !c.ok, nuovo = !this.on, s = this.s = nuovo ? (o.y < 0 ? -1 : 1) : this.s, t = o.t; this.on = true; this.tempo(o, dt, first || (nuovo && o.fase !== 'hook' && o.fase !== 'out')); const fi = this.fi, esce = this.esce = o.out !== false && o.fase !== 'unhook';
    { const xo = ala ? Math.min(o.x + (c.sco || 0) * (1 - Math.min(1, o.trap)), ala.prua - .18) : o.x, d = (xo - c.x) * (1 - Math.exp(-dt * (ala ? 5 : 3.2))); c.x = first ? xo : c.x + (ala ? clamp(d, -.85 * dt, .85 * dt) : d); } /* sull'ala si cammina: non piu' in fretta di quanto facciano le gambe, e non davanti alla sartia */ const x = c.x, B = bordo(x), L = c => this.leggi(c), dz = L(CH.z) + this.sh, _acc = this.acc = nuovo ? 0 : (this.acc || 0) + ((esce ? 0 : smooth(1.10, .70, fi)) - (this.acc || 0)) * (1 - Math.exp(-dt * 14)), su = this.su = nuovo ? 0 : clamp(this.su + ((!esce && (o.passa || 0) > .5 && fi < .95 && (c.f.L.edge || c.f.R.edge) ? 1 : 0) > this.su ? dt / .16 : -dt / .3), 0, 1), pu = V(), pf = V(), cu = V(), cf = V(), P = CH.p.map(L), C = CH.c.map(L);
    // il bordo scende, il corpo per inerzia resta: le gambe cedono; il bordo sale: si stendono. Il busto arriva un attimo dopo
    { const u = (o.phi || 0) * s; if (nuovo) { this.r = this.r2 = u; this.rv = 0; } else { const w = 6.5, q = Math.max(1, Math.ceil(dt / .012)), h = dt / q; for (let i = 0; i < q; i++) { this.rv += (w * w * (u - this.r) - 1.2 * w * this.rv) * h; this.r += this.rv * h; } } const m = clamp((u - this.r) * 1.5, -.06, .15); this.r2 = nuovo ? 0 : this.r2 + (m - this.r2) * (1 - Math.exp(-dt * 7)); this.sente = smooth(.72, 1.05, fi); this.cede = this.sente * Math.max(lerp(-.06, -.02, smooth(1, 1.4, fi)), m + .010 + .008 * Math.sin(t * 1.9 + c.seed)); }
    // disteso fuori del tutto sta basso quanto dice js/corpi.js (al: gradi delle gambe sopra l'orizzonte): quello che la fisica fa toccare all'acqua e' quello che si vede toccare. ce: metri di cui l'acqua gli porta indietro il corpo, che gira attorno ai piedi
    const giu = smooth(0, 1, this.sd), al = o.al ?? 12, ce = clamp(o.cede || 0, -.8 * LEVA, .8 * LEVA), gi = -s * Math.asin(ce / LEVA); P[0] = lerp(P[0], 12 + al, giu); C[0] = lerp(C[0], 21 + al * 1.15, giu);
    // rientra per attraversare: non si siede, resta accovacciato in piedi sul bordo tenendosi alla maniglia; il cavo si allenta e l'anello cade da solo
    const alto = ease(su) * smooth(.95, .45, fi); if (alto) { [88, 56, 16].forEach((v, i) => { P[i] = lerp(P[i], v, alto); }); [87, 40, 40].forEach((v, i) => { C[i] = lerp(C[i], v, alto); }); }
    P[0] += this.cede * 40; C[0] += this.r2 * 70 * this.sente + (c.bu || 0) * .7; axes(P, s, pu, pf); axes(C, s, cu, cf); if (ce) for (const v of [pu, pf, cu, cf]) v.applyAxisAngle(Y, gi); this.gi = gi; { const l = (1 - smooth(AGG, .75, fi)) * .72; cu.addScaledVector(V().subVectors(o.wu, Y), l).normalize(); pu.addScaledVector(V().subVectors(o.wu, Y), l * .5).normalize(); } // finche' e' seduto sta dritto rispetto al mondo, poi rispetto al cavo
    pf.addScaledVector(pu, -pf.dot(pu)).normalize(); cf.addScaledVector(cu, -cf.dot(cu)).normalize();
    if (o.push) { c.swv.addScaledVector(o.push, dt).addScaledVector(c.sway, -46 * dt).multiplyScalar(Math.exp(-8 * dt)); c.sway.addScaledVector(c.swv, dt); c.sway.clampLength(0, .22); }
    const sull = ala && dz < 0 ? deckY(x, B.z - .013 + dz) - .002 - B.y : 0, hip = V(x + L(CH.dx) + c.sway.x * .22 * smooth(.7, 1.3, fi) - ce, B.y + .094 + sull, s * (B.z + (dz - this.cede) * Math.cos(gi)));
    // il cavo: regolato per agganciarsi da seduto a quella distanza dall'albero, in forza non si allunga e non si accorcia. Il gancio sta su una sfera attorno all'attacco in testa
    if (o.top) { const g = this.gancio(V(), pu, pf), T = o.top; { const a = V(), b = V(); axes(CLIP[2].p, s, a, b); this.L = this.gancio(V(x, B.y + .094, s * (B.z + CLIP[2].z)), a, b).distanceTo(T) - .028; } const dx = T.x - hip.x - g.x, dl = T.z - hip.z - g.z, k = smooth(.30, .52, fi); hip.y = lerp(hip.y, T.y - Math.sqrt(Math.max(1, (this.L + (ala ? .07 * smooth(.6, 1.35, fi) : 0)) ** 2 - dx * dx - dl * dl)) - g.y, k); /* con le ali il cavo parte piu' largo e uscendo si salirebbe: si comincia a calarsi prima */ hip.y = lerp(hip.y, B.y - .008 + LEVA * Math.sin(al * D) + this.cede * .5, giu);
      const A = c.f.L, Z = c.f.R, su = F => (F.on ? F.edge : ala && F.be); if (giu > 0 && su(A) && su(Z)) { const e = S.leg * (ala ? .965 - .09 * smooth(.15, .6, Math.abs(this.vx || 0)) : .95) - this.cede, dy = hip.y - (A.p.y + Z.p.y) / 2, dx = hip.x - (A.p.x + Z.p.x) / 2; let z = (A.p.z + Z.p.z) / 2 + s * Math.sqrt(Math.max(.1, e * e - dy * dy - dx * dx)); if (ala) { const [a, b] = S2.map(n => { const o = c.jointOf(n, hip), F = c.f[n], p = F.on ? F.p : F.b; return p.z * s - (o.z - hip.z) * s + Math.sqrt(Math.max(.1, e * e - (o.y - p.y) ** 2 - (o.x - p.x) ** 2)); }), h = Math.max(0, .06 - Math.abs(a - b)); z = Math.min(a, b) - h * h / .24; this.zg = this.zg === undefined || !(dt > 0) ? z : this.zg + (z - this.zg) * (1 - Math.exp(-dt * 9)); z = this.zg * s; } /* il bordo dell'ala stringe verso la sartia: comanda la gamba che arriva meno lontano. Un piede in volo conta per dove si posera' */ hip.z = lerp(hip.z, z, giu); } else this.zg = undefined; } // gambe quasi distese, un poco piu' piegate mentre si cammina lungo l'ala; per scendere allenta il paranchino fra maniglia e anello: il cavo resta lungo uguale
    if (alto) { const zz = B.z + .02 + (ala ? this.sh : 0); hip.y = lerp(hip.y, (ala ? deckY(x, Math.min(zz, B.z - .013)) : B.y) + .36, alto); hip.z = lerp(hip.z, s * zz, alto); }
    cu.addScaledVector(c.sway, .8).normalize(); cf.addScaledVector(cu, -cf.dot(cu)).normalize(); const look = o.svelto ? o.look.clone().normalize() : V(...CH.g.map(L)).multiply(V(1, 1, s)).normalize().lerp(o.look.clone().normalize(), smooth(.80, 1.30, fi)).normalize();
    // si parte dalla posa in cui si era: la differenza si scioglie in tre decimi
    const io = [hip, pu, pf, cu, cf], ora = [c.hip, c.pu, c.pf, c.cu, c.cf]; if (first) this.sc = null; else { if (nuovo) this.sc = io.map((v, i) => ({ x: V().subVectors(ora[i], v), v: i ? V() : c.hv.clone() })); if (this.sc) { const w = 13, e = Math.exp(-w * dt); let m = 0; this.sc.forEach((q, i) => { const j = q.v.clone().addScaledVector(q.x, w); q.x.addScaledVector(j, dt).multiplyScalar(e); q.v.addScaledVector(j, -w * dt).multiplyScalar(e); io[i].add(q.x); m = Math.max(m, q.x.lengthSq()); }); for (const v of [pu, pf, cu, cf]) v.normalize(); if (m < 1e-7) this.sc = null; } }
    pf.addScaledVector(pu, -pf.dot(pu)).normalize(); cf.addScaledVector(cu, -cf.dot(cu)).normalize(); const h0 = c.hip.clone(); c.hip.copy(hip); c.pu.copy(pu); c.pf.copy(pf); c.cu.copy(cu); c.cf.copy(cf); if (first) c.look.copy(look); if (nuovo || first || o.svelto) this.lg = c.look.clone(); if (o.svelto) c.look.lerp(look, 1 - Math.exp(-dt * 16)); else { const w = 1 - Math.exp(-dt * (ala ? 8 : 17)); c.look.lerp(this.lg.lerp(look, w), w); } // due filtri in fila: la testa non parte di colpo
    if (dt > 0 && !first) c.hv.subVectors(c.hip, h0).divideScalar(dt); else c.hv.set(0, 0, 0); c.g2.forEach((v, i) => v.copy([c.pu, c.pf, c.cu, c.cf][i])); // chi viene dopo riparte da qui
    c.side = s; c.kS = 1; c.pq = c.via = c.ab = 0; c.y = c.ys = o.y; c.vy = c.vx = 0; c.rg = 6; c.go = false; c.xo = o.x; c.still = 0; this.piedi(o, dt, first, nuovo, esce);

    // le gambe non si allungano: se serve e' il bacino che cede
    const q = c.q; q.hip = c.hip.clone(); for (let i = 0; i < 2; i++) for (const n of S2) { const F = c.f[n], d = V().subVectors(c.jointOf(n, q.hip), F.p), L = d.length(), m = morbida(L, S.leg * .998, ala ? .05 : .014); if (m < L) q.hip.addScaledVector(d, (m - L) / L * (F.on ? 1 : .5)); else if (!ala && F.on && L < .205) q.hip.addScaledVector(sale(d, L, .042), 1); } // ne' il ginocchio si chiude oltre quello che puo': chi passa sopra il proprio tallone si alza quel tanto. Con le ali comincia ad alzarsi mentre il piede e' in volo, per dove si posera', e resta su finche' il piede che rientra non e' passato
    if (ala) { const u = V(), p = V(); for (const n of S2) { const F = c.f[n], volo = !F.on && F.be, d = V().subVectors(c.jointOf(n, p.copy(q.hip).add(u)), volo ? F.b : F.p), L = d.length(); if (L < .25) u.addScaledVector(sale(d, L, almeno(L, .205, .045) ** 2), volo ? smooth(0, 1, F.t) : 1); } this.um ||= V(); this.uv ||= V(); if (nuovo) { this.um.set(0, 0, 0); this.uv.set(0, 0, 0); } const w = 22, x = this.um.clone().sub(u), j = this.uv.clone().addScaledVector(x, w).multiplyScalar(dt), e = Math.exp(-w * dt); this.um.copy(u).addScaledVector(x.add(j), e); this.uv.addScaledVector(j, -w).multiplyScalar(e); q.hip.add(this.um); }
    q.pu = c.pu; q.pf = c.pf; q.cu = c.cu; q.cf = c.cf; q.look = c.look; for (const n of S2) { const F = c.f[n], g = q.foot[n]; g.libero = F.on ? 0 : smooth(0, .3, F.t); g.p = F.p; g.toe = F.toe; g.up = F.up; g.bend = F.bend; q.knee[n].copy(this.polo(n)); g.perno = (F.on ? F.edge : F.da) ? PIA : 0; } // perno: dove preme la suola, davanti alla caviglia (sailor3d.js alza il tallone attorno a quello)
    c.chest.copy(q.hip).addScaledVector(c.pu, .20).addScaledVector(c.cu, .27); c.belly = q.hip.clone().addScaledVector(c.pu, .12).addScaledVector(c.cu, .06); c.rt = V().crossVectors(c.cf, c.cu).normalize(); c.home ||= {}; c.ok = true;
  }
  polo(n) { return V(...((n === 'R') === (this.s > 0) ? CH.kp : CH.ka).map(c => this.leggi(c))).multiply(V(1, 1, this.s)).applyAxisAngle(Y, this.gi || 0).normalize(); }

  // I piedi. Uscendo: prima quello di prua, e quello di poppa parte solo quando il primo preme sul bordo. Rientrando il contrario. Sempre almeno un piede appoggiato
  piedi(o, dt, first, nuovo, esce) {
    const PASSI = BD.trap.passi, ala = BD.trap.ala, zf = ala ? ala.piede(Math.abs(this.c.hip.z)) : 0, z1 = ala ? zf + .07 : .42, z0 = ala ? zf - .13 : .28, c = this.c, S = c.s, s = this.s, fi = this.fi, x = c.x, nP = s > 0 ? 'R' : 'L', nA = s > 0 ? 'L' : 'R', A = c.f[nA], Q = c.f[nP], su = xc => { const b = bordo(xc); return V(xc, b.y, s * (b.z + .004)); };
    this.vx = nuovo ? 0 : this.vx + (clamp((x - this.x0) / Math.max(dt, .002), -2, 2) - this.vx) * (1 - Math.exp(-dt * 10)); this.x0 = x; const av = this.vx * (ala ? .33 : .22), [a0, a1] = BD.trap[this.chi].avanti, casa = { [nP]: Math.min(x + av + .17 + lerp(a0, a1, smooth(.8, 1.2, fi)) * (ala ? 1 - smooth(.2, .6, Math.abs(this.vx)) : 1), ala ? ala.prua : 9), [nA]: x + av - .135 - (ala ? .025 : 0) }, vuole = o.ext ?? 1; // quanto si vuole stare fuori: col corpo appena oltre il bordo i piedi restano dentro
    if (first) for (const n of S2) { const F = c.f[n], prua = n === nP; F.on = true; F.bend = 0; F.age = 9; F.edge = fi > (prua ? .45 : .80); if (F.edge) { F.c = su(casa[n]); Object.assign(F, this.appoggio(F.c, n, prua, c.hip, this.polo(n))); } else Object.assign(F, this.fondo(x, prua)); }
    if (nuovo) for (const n of S2) { const F = c.f[n]; F.f0 = null; F.r = 0; F.da = F.edge; F.xc = x; F.piega = 0; if (!F.on) { F.be = F.da = false; F.a = F.p.clone(); F.at = F.toe.clone(); F.au = F.up.clone(); F.d = Math.max(.15, F.d * (1 - F.t)); F.t = 0; F.lift = .03; } } // un passo cominciato in barca si finisce in barca, da dove il piede si trova
    for (const [n, prua] of [[nP, true], [nA, false]]) { const F = c.f[n], G = prua ? A : Q; F.age += dt;
      if (!F.on) { if (F.be && !F.da && (!esce || vuole < .24) && F.t < .75) { this.stacca(F, false, .20, .03); F.xc = x; } continue; } // si cambia idea a meta' passo: il piede torna giu'
      if (!G.on) continue; const fuori = F.edge, lontano = (f, x) => (f.edge ? Math.abs(x - f.c.x) : Math.hypot(x - f.p.x, Math.max(0, f.p.z * s - z1, z0 - f.p.z * s))), passo = lontano(F, casa[n]), altro = lontano(G, casa[prua ? nA : nP]), tocca = passo > (ala && fuori && (!esce || fi < FUORI - .02) ? .24 : .11) && passo >= altro - .002 && G.age > .04; // chi e' rimasto piu' indietro si muove per primo
      if (!fuori && esce && (prua ? fi > PASSI.prua[0] && vuole > .27 : fi > PASSI.poppa[0] && Q.edge && Q.age > .03)) { const [t0, t1, su1] = prua ? PASSI.prua : PASSI.poppa; this.stacca(F, true, t1 - t0, su1); F.xc = casa[n]; }
      else if (fuori && (!esce && (prua ? !A.edge && A.on && fi < .60 && !((o.passa || 0) > .3) : fi < (this.su > .5 ? .20 : .90)) || vuole < .24 && fi < .62 && (!prua || !A.edge))) { this.stacca(F, false, ala ? .26 : esce ? .24 : .21, .10); F.xc = x + av; }
      else if (tocca) { this.stacca(F, fuori, ala ? lerp(.22, .17, smooth(.2, .7, Math.abs(this.vx))) : .22, ala && !fuori ? .11 : .05); F.xc = fuori ? casa[n] : x + av; } } // lungo il bordo, e sul fondo, ci si sposta a passi. Chi si aggancia appena arrivato dall'altra parte ha ancora un piede in mezzo alla barca: lo porta con se' prima di uscire, se no la gamba lo tira indietro
    for (const [n, prua] of [[nP, true], [nA, false]]) { const F = c.f[n];
      if (F.on) { if (F.edge) { const q = this.lento(F, this.appoggio(F.c, n, prua, c.hip, this.polo(n)), dt); F.p.copy(q.p); F.toe.copy(q.toe); F.up.copy(q.up); F.bend = 0; } else { F.f0 ||= { p: F.p.clone(), toe: F.toe.clone(), up: F.up.clone() }; const q = this.tallone(F.f0, n, F.r); F.p.copy(q.p); F.toe.copy(q.toe); F.up.copy(q.up); F.r = q.r; F.bend = 0; } continue; }
      F.t = Math.min(1, F.t + dt / F.d); const u = F.t, e = ease(u); if (F.be) { F.c = su(F.xc); let q = this.appoggio(F.c, n, prua, c.hip, this.polo(n)); if (ala && F.va) q = this.lento({ c: F.c, toe: F.bt, up: F.bu }, q, dt, 14); F.va = true; /* col bacino sopra il piede l'appoggio cercato puo' girarsi di colpo: anche in aria lo si segue alla velocita' di una caviglia */ F.b.copy(q.p); F.bt.copy(q.toe); F.bu.copy(q.up); } else { F.f1 = this.fondo(F.xc, prua); const q = this.tallone(F.f1, n, F.r); F.r = q.r; F.b.copy(q.p); F.bt.copy(q.toe); F.bu.copy(q.up); }
      const sale = F.be && !F.da, scende = !F.be && F.da, ey = sale ? ease(clamp(u * 1.30, 0, 1)) : scende ? ease(clamp(u * 1.30 - .30, 0, 1)) : e, ez = sale ? ease(clamp(u * 1.12 - .12, 0, 1)) : scende ? ease(clamp(u * 1.12, 0, 1)) : e; // verso il bordo prima si alza e poi esce, verso il fondo prima entra e poi scende
      F.p.set(lerp(F.a.x, F.b.x, e), lerp(F.a.y, F.b.y, ey) + F.lift * Math.sin(Math.PI * u) ** 1.2, lerp(F.a.z, F.b.z, ez)); { const g = F.be && !F.da ? ease(clamp(u * 1.7, 0, 1)) : e; F.up.lerpVectors(F.au, F.bu, g).normalize(); F.toe.lerpVectors(F.at, F.bt, g).addScaledVector(F.up, .45 * Math.sin(Math.PI * clamp(u * 1.1, 0, 1)) * smooth(0, .25, u)).normalize(); } // uscendo la punta si alza subito e la suola guarda dentro la barca
      F.up.addScaledVector(F.toe, -F.up.dot(F.toe)).normalize(); F.bend = F.piega * (1 - smooth(0, .5, u)); { const j = c.jointOf(n); if (ala) F.p.x += (prua ? 1 : -1) * clamp(.25 - Math.abs(F.p.x - j.x), 0, .18) * (scende ? smooth(0, .28, u) * smooth(1, .55, u) : smooth(0, .45, u) * smooth(1, .72, u)); /* con le ali il piede fra il pozzetto e il bordo passa davanti all'anca (quello di poppa dietro), non sotto: se no il ginocchio si chiudeva tutto e girava di colpo */ const d = V().subVectors(F.p, j), l = d.length(), m = ala ? .20 * smooth(0, .35, u) * smooth(1, .65, u) : .27 * Math.sin(Math.PI * clamp(u, 0, 1)) ** .5; if (l < m) { d.addScaledVector(V(prua ? .5 : -.2, .2, -s), (m - l) * 1.6); F.p.copy(j).addScaledVector(d.normalize(), l + (m - l) * .85); } } this.caviglia(F, n, 1 - smooth(0, .16, u)); // il ginocchio non si chiude oltre: il piede gli gira attorno
      if (u >= 1) { F.on = true; F.edge = F.be; F.age = 0; F.bend = 0; if (F.be) { F.f0 = null; F.r = 0; } else F.f0 = F.f1; F.p.copy(F.b); F.toe.copy(F.bt); F.up.copy(F.bu); c.steps++; } }
  }
  // in aria il piede segue lo stinco: la caviglia non va oltre quello che fa una caviglia
  caviglia(F, n, k) {
    const S = this.c.s, st = S.ik(this.c.jointOf(n), F.p.clone(), S.len.th, S.len.sh, this.polo(n)).m.sub(F.p).normalize(), a = Math.atan2(st.dot(F.toe), st.dot(F.up)), q = a > .30 ? .30 + .10 * (1 - Math.exp(-(a - .30) / .10)) : a < -.60 ? -.60 - .14 * (1 - Math.exp((a + .60) / .14)) : a, e = a - q, d0 = (F.d0 ??= e) * k, d = e > 0 ? e - clamp(d0, 0, e) : e - clamp(d0, e, 0); if (Math.abs(d) < 1e-4) return; // k: quanto conta ancora la piega che aveva sul bordo, che si scioglie mentre il piede parte
    const C = Math.cos(d), Z = Math.sin(d), t = F.toe.clone(); F.toe.multiplyScalar(C).addScaledVector(F.up, -Z).normalize(); F.up.multiplyScalar(C).addScaledVector(t, Z).normalize();
  }
  // un passo: da dov'e' il piede adesso al bordo (be) o al fondo, in d secondi
  stacca(F, be, d, lift) { F.d0 = undefined; F.va = false; F.da = F.edge; F.on = false; F.t = 0; F.d = d; F.a = F.p.clone(); F.at = F.toe.clone(); F.au = F.up.clone(); F.b = F.p.clone(); F.bt = F.toe.clone(); F.bu = F.up.clone(); F.be = be; F.lift = lift; F.piega = F.bend || 0; F.pr = 'radente'; F.pr0 = false; }
  // piede sul fondo con il corpo che va fuori: quando la caviglia non si apre piu' la punta si alza e si resta sul tallone, che non si muove. f: come starebbe piatto
  tallone(f, n, r = 0) {
    const c = this.c, S = c.s, j = c.jointOf(n), po = this.polo(n), b = f.p.clone().addScaledVector(f.toe, -TALLO).addScaledVector(f.up, -S.ank), p = V(), toe = V(), up = V();
    for (let i = 0; i < 5; i++) { const C = Math.cos(r), Z = Math.sin(r); toe.copy(f.toe).multiplyScalar(C).addScaledVector(f.up, Z).normalize(); up.copy(f.up).multiplyScalar(C).addScaledVector(f.toe, -Z).normalize(); p.copy(b).addScaledVector(toe, TALLO).addScaledVector(up, S.ank); const st = S.ik(j, p.clone(), S.len.th, S.len.sh, po).m.sub(p).normalize(), ap = Math.atan2(-st.dot(f.toe), st.dot(f.up)); r = lerp(r, clamp(ap - 20 * D, 0, 1.15), .7); } return { p, toe, up, r };
  }

  // che cosa fanno le mani adesso. impegnata: la mano di poppa tiene gia' una scotta, e ad agganciare e' quella di prua
  mani(esce, impegnata) { const f = this.ora, m = f < LASCIA.prua && !(BD.trap.ala && this.lontana) || !esce; /* con le ali si esce piu' in la': se la maniglia non ci arriva piu' la mano la lascia, non piega il cavo in forza */ return { prua: impegnata && f < (esce ? .31 : .40) ? 'gancio' : m ? 'maniglia' : null, poppa: !impegnata && f < (esce ? LASCIA.poppa : .75) && !(this.su > .3) ? 'gancio' : null }; }
}

// Anello e maniglia, uno per lato. A riposo l'elastico li tiene bassi accanto alla sartia; la mano porta l'anello sotto il gancio, poi il cavo va in forza. La distanza fra i due non cambia mai. so: di quanto la mano tiene la maniglia fuori dalla linea del cavo
export class Cavo {
  constructor(chi = 'crew') { this.chi = chi; this.q = { '-1': { p: null, k: 0 }, 1: { p: null, k: 0 } }; }
  passo(ap, a, dt, t, attivo, ing) {
    const RIPOSO = BD.trap[this.chi].riposo, MAN = BD.trap.man, [p0, p1] = BD.trap.porta, c = ap.c, h = c.s.eye.clone(), lk = c.look.clone().normalize(); if (c.chest && this.cc) h.add(c.chest).sub(this.cc); if (c.chest) this.cc = c.chest.clone(); h.addScaledVector(lk, -.085).addScaledVector(c.cu, .03); // il centro della testa adesso: gli occhi del fotogramma prima, piu' quanto si e' mosso il busto
    for (const s of [-1, 1]) { const q = this.q[s], T = a.top(s), riposo = V((RIPOSO.segue && c.ok && c.hip.z * s > .7 ? clamp(c.x + RIPOSO.segue, -1.9, RIPOSO.x) : RIPOSO.x) + .012 * Math.sin(t * 2.3 + s), RIPOSO.y, s * RIPOSO.z + .012 * Math.sin(t * 1.9 + s)); q.T = T; const mio = attivo && ap.on && ap.s === s; const kl = mio ? ap.esce ? clamp((ap.fi - p0) / p1, 0, 1) : clamp((ap.fi - .05) / .15, 0, 1) : 0; q.kl = BD.trap.ala && mio && !ap.esce ? Math.max(kl, (q.kl ?? 1) - dt / .17) : kl; /* sganciato, l'elastico lo tira via in un sesto di secondo, non in tre fotogrammi */ q.k = ease(q.kl); if (mio && BD.trap.ala) ap.lontana = ap.esce && (ap.lontana || ap.fi > .9 && !!q.so && q.so.length() > .14);
      if (mio && q.k > 0) { const g = ap.gancio(c.q.hip, c.pu, c.pf); q.l = riposo.lerp(g, q.k).addScaledVector(c.pu, -.055 * Math.sin(Math.PI * q.k)).addScaledVector(c.pf, .03 * Math.sin(Math.PI * q.k)); } else if (!q.l || !(dt > 0)) q.l = riposo; else q.l.lerp(riposo, 1 - Math.exp(-dt * 12));
      q.p = q.l.clone(); if (attivo) this.scosta(q, h, lk, dt, s, RIPOSO.segue && c.ok ? (c.hip.z * s > RIPOSO.z - .26 ? -1 : 1) : 0); if (ing) this.lontano(q, ing, dt);
      q.d = V().subVectors(T, q.p).normalize(); q.m = q.p.clone().addScaledVector(q.d, MAN + (mio && ap.L ? q.k * Math.max(0, T.distanceTo(q.p) - ap.L) : 0)); q.so ||= V(); q.so.lerp(q.presa || ZERO, 1 - Math.exp(-dt * (q.presa ? 32 : 16))); q.presa = null; }
  }
  // Con due persone e quattro fili, quello libero gira anche attorno ai busti: di chi lo ha appena sganciato e del compagno. ing: dove sono i corpi (js/ingombri.js)
  lontano(q, ing, dt) {
    const g = 1 - smooth(.5, 1, q.k), n = this.n1 ||= V(); q.la2 ||= V(); if (g > 0) for (const [C, ok] of [[ing.ch, ing.okH], [ing.cc, ing.okC]]) if (ok) for (const k of ['tronco', 'spalle', 'bacino']) { const c = C[k]; divario(q.p, q.T, c[0], c[1], n); const l = Math.hypot(n.x, n.z), m = c[2] + .035 - n.length(); if (m > 0) { const f = m * g / (l || 1); q.agg ||= V(); q.agg.x += n.x * f; q.agg.z += n.z * f; } }
    const A = q.agg || ZERO; q.la2.lerp(A, 1 - Math.exp(-dt * 14)); q.agg?.set(0, 0, 0); q.p.x += q.la2.x; q.p.z += q.la2.z;
  }
  // chi ha perso i piedi e pende dal filo: l'anello e' al suo gancio, il cavo in forza
  appeso(s, p, T) { const q = this.q[s]; q.T = T; q.k = 1; q.l = p.clone(); q.p = p.clone(); q.d = V().subVectors(T, p).normalize(); q.m = q.p.clone().addScaledVector(q.d, BD.trap.man); q.so ||= V(); q.la = null; }
  // Finche' non e' in forza il cavo cede: non tocca la testa e non resta davanti agli occhi. Sta di fianco: verso fuori se il prodiere e' dentro la barca, verso dentro se e' seduto sul bordo; quando lui ci passa sotto gli gira davanti al viso, senza scavalcarlo. q.th: angolo attorno alla testa, 0 = verso prua, positivo = verso fuori; q.la: da che parte sta
  // lato: con le ali non si aspetta che il cavo gli passi davanti da solo: chi arriva sul bordo ce l'ha gia' all'interno quando si aggancia
  scosta(q, h, lk, dt, s, lato) {
    const L = q.T.distanceTo(q.p), d = V().subVectors(q.T, q.p).divideScalar(L), u = clamp(V().subVectors(h, q.p).dot(d), 0, L * .6), w = q.p.clone().addScaledVector(d, u), x = w.x - h.x, z = (w.z - h.z) * s, l = Math.hypot(x, z), th = Math.atan2(z, x), g = 1 - smooth(.6, 1, q.k), v = 1 - smooth(.32, .45, l);
    if (v <= 0 || g <= 0) { q.la = th > 0 ? 1 : -1; q.th = th; return; }
    q.la ||= th > 0 ? 1 : -1; if (lato) q.la = lato; else if (q.la > 0 ? th < -.17 && th > -2 : th > .44 && th < 2) q.la = -q.la;
    const davanti = q.la > 0 ? th > -1.6 && th < FIANCO : th < 1.6 && th > -FIANCO, meta = davanti ? lerp(th, q.la * FIANCO, v) : th; q.th ??= meta; q.th += clamp(Math.atan2(Math.sin(meta - q.th), Math.cos(meta - q.th)), -12 * dt, 12 * dt);
    const cx = Math.cos(q.th), cz = Math.sin(q.th) * s, R = .148 + .05 * Math.max(0, (cx * lk.x + cz * lk.z) / (Math.hypot(lk.x, lk.z) || 1)) ** 2, e = R - l, m = l + (e < -.02 ? 0 : e < .02 ? (e + .02) ** 2 / .08 : e), f = g / (1 - u / L); q.p.x += (h.x + cx * m - w.x) * f; q.p.z += (h.z + cz * m - w.z) * f;
  }
}
