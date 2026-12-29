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
  // G: { x0, y0, d, nx, ny, u, v } nodi da x0, y0 ogni d metri, una riga per y; forza: quanto conta all'istante t
  constructor(G, forza, chi = {}) { Object.assign(this, G); this.forza = forza; this.luogo = chi.luogo || null; this.marea = chi.marea || null; }
  in(x, y, t, o) {
    const { nx, ny, d, u, v } = this; let a = (x - this.x0) / d, b = (y - this.y0) / d; a = a < 1 ? 1 : a > nx - 2.001 ? nx - 2.001 : a; b = b < 1 ? 1 : b > ny - 2.001 ? ny - 2.001 : b;
    const i = Math.floor(a), j = Math.floor(b), p = a - i, q = b - j, p2 = p * p, q2 = q * q, p1 = 1 - p, q1 = 1 - q, k = this.forza(t);
    const A0 = p1 * p1 * p1 / 6, A1 = (3 * p2 * p - 6 * p2 + 4) / 6, A3 = p2 * p / 6, A2 = 1 - A0 - A1 - A3, B0 = q1 * q1 * q1 / 6, B1 = (3 * q2 * q - 6 * q2 + 4) / 6, B3 = q2 * q / 6, B2 = 1 - B0 - B1 - B3;
    const a0 = -p1 * p1 / 2, a1 = (3 * p2 - 4 * p) / 2, a3 = p2 / 2, a2 = -a0 - a1 - a3, b0 = -q1 * q1 / 2, b1 = (3 * q2 - 4 * q) / 2, b3 = q2 / 2, b2 = -b0 - b1 - b3; let n = (j - 1) * nx + i - 1;
    let U = 0, V = 0, Ux = 0, Uy = 0, Vx = 0, Vy = 0;
    for (let h = 0; h < 4; h++, n += nx) {
      const w = h === 0 ? B0 : h === 1 ? B1 : h === 2 ? B2 : B3, dw = h === 0 ? b0 : h === 1 ? b1 : h === 2 ? b2 : b3, su = A0 * u[n] + A1 * u[n + 1] + A2 * u[n + 2] + A3 * u[n + 3], sv = A0 * v[n] + A1 * v[n + 1] + A2 * v[n + 2] + A3 * v[n + 3];
      U += w * su; V += w * sv; Uy += dw * su; Vy += dw * sv; Ux += w * (a0 * u[n] + a1 * u[n + 1] + a2 * u[n + 2] + a3 * u[n + 3]); Vx += w * (a0 * v[n] + a1 * v[n + 1] + a2 * v[n + 2] + a3 * v[n + 3]); }
    const g = k / d; o.cx = U * k; o.cy = V * k; o.xx = Ux * g; o.xy = Uy * g; o.yx = Vx * g; o.yy = Vy * g; return o;
  }
}

// la corrente di un luogo con quella marea; null dove l'acqua sta ferma. Una sola per tutti: non ha memoria
const FATTE = new Map();
export function corrente(id, m) { const L = luogo(id); if (!L.corrente) return null; const k = L.id + ' ' + (m = marea(m)); let C = FATTE.get(k); if (!C) { const { G, forza } = campoDi(L.id, m); FATTE.set(k, C = new Griglia(G, forza, { luogo: L.id, marea: m })); } return C; }

// Il vento che sente chi sta fermo sull'acqua: quello vero meno l'acqua che corre. w: { tws, twd } e la corrente in w.cx, w.cy. E' quello che misurano gli strumenti di una barca
export function sullAcqua(w) { const x = -w.tws * Math.sin(w.twd) - w.cx, y = -w.tws * Math.cos(w.twd) - w.cy; w.tws = Math.hypot(x, y); const d = Math.atan2(-x, -y) - w.twd; w.twd += d - 2 * Math.PI * Math.round(d / (2 * Math.PI)); return w; }

// Chi va, di suo, a (ex, ny) m/s dentro un'acqua che da un metro all'altro cambia velocita' si trova ogni istante nell'acqua nuova col passo di quella vecchia. Il conto, con la massa d'acqua che si porta dietro e la spinta dell'acqua che accelera lei stessa, lascia un termine solo:
// d(velocita' nell'acqua)/dt = -(velocita' nell'acqua . grad) corrente. Chi e' alla deriva (ex = ny = 0) resta alla deriva; con una corrente uguale dappertutto e' zero
export const passaggio = (w, ex, ny, o) => { o[0] = -(ex * w.xx + ny * w.xy); o[1] = -(ex * w.yx + ny * w.yy); return o; };
