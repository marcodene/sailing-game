// Vento: campo stateless e deterministico (stesso seme = stesso vento).
// Raffiche e buchi sono chiazze che viaggiano sottovento. La stessa lista di
// chiazze alimenta la fisica e il disegno dell'acqua.
// Mondo: x = est, y = nord, metri. Direzioni in gradi bussola, "da dove viene".
import { T } from './lingua.js';
export const KN = 0.514444;
const D = Math.PI / 180;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };

function hash(i, j, k, s) { // -> [0,1)
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, s) { // rumore liscio in [-1,1]
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(i, j, 7, s), b = hash(i + 1, j, 7, s), c = hash(i, j + 1, 7, s), d = hash(i + 1, j + 1, 7, s);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

export const PRESETS = {
  brezza:    { nome: 'Brezza leggera', mean: 7,  gust: .20, gustFreq: .35, lull: .25, lullFreq: .30, shift: 6, waves: .25 },
  medio:     { nome: 'Medio',          mean: 11, gust: .25, gustFreq: .45, lull: .25, lullFreq: .35, shift: 5, waves: .45 },
  fresco:    { nome: 'Fresco',         mean: 16, gust: .25, gustFreq: .50, lull: .20, lullFreq: .30, shift: 5, waves: .65 },
  rafficato: { nome: 'Rafficato',      mean: 13, gust: .50, gustFreq: .75, lull: .50, lullFreq: .65, shift: 9, waves: .50 },
};

const CA = 170, CB = 150;            // celle: lungo il vento, di traverso
const LAYERS = [{ k: 1, speed: 1.05 }, { k: 2, speed: .80 }]; // raffiche, buchi

export class WindField {
  constructor(cfg, seed = 1, dir = 180) {
    this.cfg = { ...PRESETS.medio, ...cfg }; this.seed = seed | 0; this.dir = dir;
    this.setup();
  }
  setup() {
    const t = (this.dir + 180) * D;           // verso cui soffia
    this.ax = Math.sin(t); this.ay = Math.cos(t);  // asse a: sottovento
    this.bx = Math.cos(t); this.by = -Math.sin(t); // asse b: di traverso
    this.U = this.cfg.mean * KN;
    this.p1 = hash(1, 2, 3, this.seed) * 6.28; this.p2 = hash(4, 5, 6, this.seed) * 6.28;
    this.cache = [new Map(), new Map()];
  }
  // chiazza della cella (i,j) dello strato L, o null
  cell(L, i, j) {
    const key = i * 100003 + j, m = this.cache[L]; let c = m.get(key);
    if (c !== undefined) return c;
    const s = this.seed + L * 977, h = k => hash(i, j, k, s), cfg = this.cfg;
    const freq = L ? cfg.lullFreq : cfg.gustFreq, amp = L ? cfg.lull : cfg.gust;
    c = null;
    if (amp > .005 && h(1) < freq * .8) {
      const wb = lerp(20, 75, h(2)), wa = lerp(20, 55, h(3));  // semiassi: 40-150 m di larghezza
      const str = amp * lerp(.55, 1, h(4)) * (L ? -1 : 1);
      const soft = lerp(10, 18, h(5));
      c = { a: (i + lerp(.25, .75, h(6))) * CA, b: (j + lerp(.2, .8, h(7))) * CB, ra: wa, rb: wb, s: str,
            inner: clamp(1 - soft / Math.min(wa, wb), .05, .9), turn: (h(8) * 2 - 1) * cfg.shift * .9 };
    }
    if (m.size > 4000) m.clear();
    m.set(key, c); return c;
  }
  // somma delle chiazze in (x,y): out.g (intensita' con segno), out.turn (gradi)
  patchesAt(x, y, t, out) {
    const a = x * this.ax + y * this.ay, b = x * this.bx + y * this.by;
    let g = 0, l = 1, turn = 0;
    for (let L = 0; L < 2; L++) {
      const af = a - this.U * LAYERS[L].speed * t, i0 = Math.floor(af / CA), j0 = Math.floor(b / CB);
      for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
        const c = this.cell(L, i, j); if (!c) continue;
        const da = (af - c.a) / c.ra, db = (b - c.b) / c.rb, d = Math.sqrt(da * da + db * db);
        if (d >= 1) continue;
        const w = 1 - smooth(c.inner, 1, d);
        if (c.s > 0) g = Math.max(g, c.s * w); else l = Math.min(l, 1 + c.s * w);
        turn += c.turn * w;
      }
    }
    out.g = (1 + g) * l - 1; out.turn = turn; return out;
  }
  base(t) { return 1 + .035 * Math.sin(t / 17 + this.p1) + .025 * Math.sin(t / 7.3 + this.p2); }
  swing(t) { return this.cfg.shift * (.55 * Math.sin(t / 15 + this.p2) + .35 * Math.sin(t / 6.1 + this.p1)); }
  sample(x, y, t, out) {
    this.patchesAt(x, y, t, out);
    const a = x * this.ax + y * this.ay - this.U * .9 * t, b = x * this.bx + y * this.by;
    const k = .55 + 1.1 * Math.max(this.cfg.gust, this.cfg.lull); // turbolenza minuta
    const n1 = vnoise(a / 24, b / 20, this.seed) * .6 + vnoise(a / 9, b / 8, this.seed + 5) * .4;
    const n2 = vnoise(a / 27, b / 22, this.seed + 9) * .6 + vnoise(a / 10, b / 9, this.seed + 13) * .4;
    out.tws = this.U * this.base(t) * (1 + out.g) * (1 + .085 * k * n1);
    out.twd = (this.dir + this.swing(t) + out.turn + 4.2 * k * n2) * D;
    return out;
  }
  // chiazze vicine a (x,y) per il disegno: array piatto [cx,cy,ra,rb,s,inner]
  list(x, y, t, R, max, arr) {
    const a = x * this.ax + y * this.ay, b = x * this.bx + y * this.by; const all = [];
    for (let L = 0; L < 2; L++) {
      const off = this.U * LAYERS[L].speed * t, af = a - off;
      for (let i = Math.floor((af - R) / CA); i <= Math.floor((af + R) / CA); i++)
        for (let j = Math.floor((b - R) / CB); j <= Math.floor((b + R) / CB); j++) {
          const c = this.cell(L, i, j); if (!c) continue;
          const ca = c.a + off, d = Math.hypot(ca - a, c.b - b); if (d > R + 80) continue;
          all.push([ca * this.ax + c.b * this.bx, ca * this.ay + c.b * this.by, c.ra, c.rb, c.s, c.inner, d]);
        }
    }
    all.sort((p, q) => p[6] - q[6]); const n = Math.min(max, all.length);
    for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) arr[i * 6 + k] = all[i][k];
    return n;
  }
  // prossima raffica o buco sulla rotta: {kind, eta, brg} o null
  next(x, y, vx, vy, t, horizon = 16) {
    const o = this._o || (this._o = {}); const g0 = this.patchesAt(x, y, t, o).g;
    for (let s = .5; s <= horizon; s += .5) {
      const g = this.patchesAt(x + vx * s, y + vy * s, t + s, o).g, d = g - g0;
      const thr = .5 * Math.max(.08, d > 0 ? this.cfg.gust * .5 : this.cfg.lull * .5);
      if (Math.abs(d) > thr) {
        // solo eventi veri: ingresso in raffica o in buco, non il ritorno alla media
        const kind = d > 0 ? (g > .05 ? 'raffica' : null) : (g < -.05 ? 'buco' : null);
        if (!kind) return null;
        const px = x + vx * s - this.U * s * this.ax, py = y + vy * s - this.U * s * this.ay; // dov'e' ora
        return { kind, eta: s, brg: Math.atan2(px - x, py - y), str: g };
      }
    }
    return null;
  }
  difficulty() { // avviso prima della partenza
    const c = this.cfg, peak = c.mean * (1 + c.gust), low = c.mean * (1 - c.lull), r = [];
    if (peak >= 24) r.push(T('Raffiche fino a {0} nodi: scuffia molto probabile.', Math.round(peak)));
    else if (peak >= 19) r.push(T('Raffiche fino a {0} nodi: servono riflessi pronti.', Math.round(peak)));
    if (c.lull >= .4 && c.lullFreq > .25 && c.mean >= 9) r.push(T('Buchi fino a {0} nodi: rischio di scuffia sopravvento al trapezio.', Math.round(low)));
    if (c.mean < 6) r.push(T('Poco vento: virate lente, si rischia di restare fermi in prua al vento.'));
    if (c.waves > .75 && c.mean > 13) r.push(T('Onda ripida: gennaker difficile da tenere portato.'));
    return r;
  }
}

// Vento a copione per i test
export class ScriptWind {
  constructor(tws, twd = () => 180) { this.f = tws; this.d = twd; this.cfg = { mean: tws(0), gust: 0, lull: 0, waves: 0 }; this.dir = 180; }
  sample(x, y, t, out) { out.tws = this.f(t) * KN; out.twd = this.d(t) * D; out.g = 0; out.turn = 0; return out; }
  next() { return null; }
}

// Onde: somma di sinusoidi, identica nella fisica e nello shader
export class Waves {
  constructor(cfg, seed = 1, dir = 180) {
    const U = (cfg.mean || 10) * KN, H = Math.min(.95, (cfg.waves || 0) * .02 * Math.pow(U, 1.75));
    const lam = [1.0, .72, .55, .38, .27], w = [.42, .36, .30, .20, .13], turn = [4, -17, 21, -34, 41];
    const L0 = clamp(5 + U * 1.05, 6, 17); this.H = H; this.c = [];
    for (let i = 0; i < 5; i++) {
      const L = L0 * lam[i], k = 2 * Math.PI / L, t = (dir + 180 + turn[i]) * D;
      this.c.push({ kx: k * Math.sin(t), ky: k * Math.cos(t), w: Math.sqrt(9.81 * k), a: H * .5 * w[i], p: hash(i, 3, 9, seed) * 6.28 });
    }
  }
  at(x, y, t, out) { // quota e pendenze
    let h = 0, sx = 0, sy = 0;
    for (const c of this.c) { const f = c.kx * x + c.ky * y - c.w * t + c.p, co = Math.cos(f) * c.a; h += Math.sin(f) * c.a; sx += co * c.kx; sy += co * c.ky; }
    out.h = h; out.sx = sx; out.sy = sy; return out;
  }
}
