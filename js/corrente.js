// La corrente: acqua che corre sul fondo. Nessuna pagina e niente a caso: in un punto e a un istante e' sempre la stessa, percio' in rete ogni pagina trova gli stessi numeri.
// La barca naviga nell'acqua: le sue velocita' (u, v), il vento che sente, i pesi, le vele, la scia sono visti da chi va alla deriva con l'acqua. Sul fondo ci stanno solo boe, comitato, linea e riva.
// Percio' nella fisica cambiano tre cose sole (js/physics.js, js/moto.js): il vento e' quello vero meno la corrente (sotto), la posizione avanza anche della corrente, e chi passa da un'acqua a un'altra che corre in un altro modo ci mette un poco a prenderne il passo (passaggio).
// Come e' fatta e da dove vengono i numeri: docs/CORRENTE.md. Prove: test/corrente.test.mjs
import { luogo, marea } from './luoghi.js';
import { campoDi } from './correnti/tutte.js';
export const NODI = 0.514444;

// Chi la usa chiede in(x, y, t, o): o.cx, o.cy velocita' dell'acqua verso est e verso nord (m/s); o.xx, o.xy, o.yx, o.yy quanto cambia cx (cy) andando un metro a est e un metro a nord
// Uguale dappertutto: serve alle prove
export class Uniforme {
  constructor(cx, cy) { this.cx = cx; this.cy = cy; this.luogo = this.marea = null; }
  in(x, y, t, o) { o.cx = this.cx; o.cy = this.cy; o.xx = o.xy = o.yx = o.yy = 0; return o; }
}
// Una griglia di velocita', lisciata con una B-spline cubica: il valore e quanto cambia non fanno mai un salto
export class Griglia {
  // G: { x0, y0, d, nx, ny, w } nodi da x0, y0 ogni d metri, una riga per y, quattro numeri per nodo: verso est e verso nord all'inizio, e quanto cambiano fino alla fine; quando(t): da zero (inizio) a uno (fine)
  constructor(G, quando = () => 0, chi = {}) { Object.assign(this, G); this.quando = quando; this.luogo = chi.luogo || null; this.marea = chi.marea || null; }
  in(x, y, t, o) {
    const { nx, ny, d, w } = this; let a = (x - this.x0) / d, b = (y - this.y0) / d; a = a < 1 ? 1 : a > nx - 2.001 ? nx - 2.001 : a; b = b < 1 ? 1 : b > ny - 2.001 ? ny - 2.001 : b;
    const i = Math.floor(a), j = Math.floor(b), p = a - i, q = b - j, p2 = p * p, q2 = q * q, p1 = 1 - p, q1 = 1 - q, z = this.quando(t);
    const A0 = p1 * p1 * p1 / 6, A1 = (3 * p2 * p - 6 * p2 + 4) / 6, A3 = p2 * p / 6, A2 = 1 - A0 - A1 - A3, B0 = q1 * q1 * q1 / 6, B1 = (3 * q2 * q - 6 * q2 + 4) / 6, B3 = q2 * q / 6, B2 = 1 - B0 - B1 - B3;
    const a0 = -p1 * p1 / 2, a1 = (3 * p2 - 4 * p) / 2, a3 = p2 / 2, a2 = -a0 - a1 - a3, b0 = -q1 * q1 / 2, b1 = (3 * q2 - 4 * q) / 2, b3 = q2 / 2, b2 = -b0 - b1 - b3; let n = 4 * ((j - 1) * nx + i - 1);
    let U = 0, V = 0, Ux = 0, Uy = 0, Vx = 0, Vy = 0;
    for (let h = 0; h < 4; h++, n += 4 * nx) {
      const c = h === 0 ? B0 : h === 1 ? B1 : h === 2 ? B2 : B3, dc = h === 0 ? b0 : h === 1 ? b1 : h === 2 ? b2 : b3;
      const u0 = w[n] + z * w[n + 2], v0 = w[n + 1] + z * w[n + 3], u1 = w[n + 4] + z * w[n + 6], v1 = w[n + 5] + z * w[n + 7], u2 = w[n + 8] + z * w[n + 10], v2 = w[n + 9] + z * w[n + 11], u3 = w[n + 12] + z * w[n + 14], v3 = w[n + 13] + z * w[n + 15];
      const su = A0 * u0 + A1 * u1 + A2 * u2 + A3 * u3, sv = A0 * v0 + A1 * v1 + A2 * v2 + A3 * v3; U += c * su; V += c * sv; Uy += dc * su; Vy += dc * sv; Ux += c * (a0 * u0 + a1 * u1 + a2 * u2 + a3 * u3); Vx += c * (a0 * v0 + a1 * v1 + a2 * v2 + a3 * v3); }
    o.cx = U; o.cy = V; o.xx = Ux / d; o.xy = Uy / d; o.yx = Vx / d; o.yy = Vy / d; return o;
  }
}

// la corrente di un luogo con quella marea; null dove l'acqua sta ferma. Una sola per tutti: non ha memoria
const FATTE = new Map();
// la marea cammina piano: in tre quarti d'ora dal primo momento al secondo, poi resta li'
const adagio = t => { const s = t <= 0 ? 0 : t >= 2700 ? 1 : t / 2700; return s * s * (3 - 2 * s); };
export function corrente(id, m) { const L = luogo(id); if (!L.corrente) return null; const k = L.id + ' ' + (m = marea(m)); let C = FATTE.get(k); if (!C) { FATTE.set(k, C = new Griglia(campoDi(L.id, m), adagio, { luogo: L.id, marea: m })); } return C; }

// Il vento che sente chi sta fermo sull'acqua: quello vero meno l'acqua che corre. w: { tws, twd } e la corrente in w.cx, w.cy. E' quello che misurano gli strumenti di una barca
export function sullAcqua(w) { const x = -w.tws * Math.sin(w.twd) - w.cx, y = -w.tws * Math.cos(w.twd) - w.cy; w.tws = Math.hypot(x, y); const d = Math.atan2(-x, -y) - w.twd; w.twd += d - 2 * Math.PI * Math.round(d / (2 * Math.PI)); return w; }

// Un'onda che da un'acqua ferma entra in una che corre a u m/s nel suo verso (sotto zero: contro). F: { H, L, c0 } com'era prima: alta, lunga, veloce. Torna r = c/c0, a = quante volte e' piu' alta, p = quanto e' ripida (altezza su lunghezza).
// I giri sul fondo restano gli stessi e l'azione si conserva (Longuet-Higgins e Stewart 1961; Phillips 1977): c/c0 = (1 + radice(1 + 4u/c0)) / 2, k/k0 = (c0/c)2, a/a0 = c0 / radice(c (c + 2u)). La teoria esagera contro corrente: li' le onde si rompono, e piu' ripide di RIPIDA non stanno; e se u passa un quarto di c0 non risalgono piu'.
// PARTE: quanta della corrente conta, perche' una parte del mare e' nata dentro il fiume e con lui, non fuori (stima)
const RIPIDA = .066, PARTE = .7;
export function onda(u, F) { const n = Math.max(-.2, u * PARTE / F.c0), r = (1 + Math.sqrt(1 + 4 * n)) / 2, a = 1 / Math.sqrt(r * (r + 2 * n)), k = 1 / (r * r), p0 = F.H / F.L, p = p0 * a * k, m = Math.max(RIPIDA, p0), q = p > .75 * m ? m * (.75 + .25 * Math.tanh((p / m - .75) / .25)) : p; return { r, a: p > 0 ? a * q / p : a, p: q }; }

// Chi va, di suo, a (ex, ny) m/s dentro un'acqua che da un metro all'altro cambia velocita' si trova ogni istante nell'acqua nuova col passo di quella vecchia. Il conto, con la massa d'acqua che si porta dietro e la spinta dell'acqua che accelera lei stessa, lascia un termine solo:
// d(velocita' nell'acqua)/dt = -(velocita' nell'acqua . grad) corrente. Chi e' alla deriva (ex = ny = 0) resta alla deriva; con una corrente uguale dappertutto e' zero
export const passaggio = (w, ex, ny, o) => { o[0] = -(ex * w.xx + ny * w.xy); o[1] = -(ex * w.yx + ny * w.yy); return o; };
