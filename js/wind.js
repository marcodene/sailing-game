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
  burrasca:  { nome: 'Burrasca',       mean: 32, gust: .30, gustFreq: .60, lull: .20, lullFreq: .30, shift: 7, waves: .60, onda: 2.5 },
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
    if (c.mean >= 26) r.push(T('Burrasca: si scuffia spesso e le vele si strappano.')); else if (peak >= 24) r.push(T('Raffiche fino a {0} nodi: scuffia molto probabile.', Math.round(peak)));
    else if (peak >= 19) r.push(T('Raffiche fino a {0} nodi: servono riflessi pronti.', Math.round(peak)));
    if (c.lull >= .4 && c.lullFreq > .25 && c.mean >= 9) r.push(T('Buchi fino a {0} nodi: rischio di scuffia sopravvento al trapezio.', Math.round(low)));
    if (c.mean < 6) r.push(T('Poco vento: virate lente, si rischia di restare fermi in prua al vento.'));
    { const H = c.onda ?? Waves.altezza(c), P = Waves.periodo(c); if (H > .4 && H / (G0 * P * P / 2 / Math.PI) > .034 && c.mean > 11) r.push(T('Onda ripida: gennaker difficile da tenere portato.')); } // ripida, non alta: provato, su onde corte di mezzo metro il gennaker si arriccia un terzo del tempo, su quelle lunghe di quattro metri un quarto, sul lago piatto un settimo
    return r;
  }
}

// Vento a copione per i test
export class ScriptWind {
  constructor(tws, twd = () => 180) { this.f = tws; this.d = twd; this.cfg = { mean: tws(0), gust: 0, lull: 0, waves: 0 }; this.dir = 180; }
  sample(x, y, t, out) { out.tws = this.f(t) * KN; out.twd = this.d(t) * D; out.g = 0; out.turn = 0; return out; }
  next() { return null; }
}

// ---------------------------------------------------------------- onde
// Quattro onde lunghe quasi parallele e di periodo vicino: si sommano a gruppi, tre o quattro onde alte e poi una pausa, e si vedono arrivare da dietro.
// Tre onde corte di traverso le increspano. Le lunghe hanno la cresta piu' aguzza del cavo (Stokes, secondo ordine).
// Altezza e periodo sono quelli dell'Ora a Torbole: curve di Bretschneider con 9 km d'acqua libera (Favaretto e altri, Water 2022, 14, 1087).
// cfg.waves: 0 lago piatto, .5 l'onda che quel vento fa di solito a Torbole, 1 il doppio (e un po' piu' lunga).
// cfg.onda: altezza significativa in metri scelta da chi gioca, senza limiti di lago: le onde alte sono anche lunghe, una ogni venti altezze, come in mare aperto. Le corte che le increspano restano quelle del vento.
export const LUNGHE = 4, TUTTE = 7, G0 = 9.81;
export const oraTorbole = U => { const q = G0 * 9070 / (U * U); return { H: .283 * U * U / G0 * Math.tanh(.0125 * Math.pow(q, .42)), T: 7.54 * U / G0 * Math.tanh(.077 * Math.pow(q, .25)) }; }; // U in m/s: altezza significativa (m) e periodo (s)
const NF = 9, sB = new Float64Array(NF), cB = new Float64Array(NF), dB = new Float64Array(NF), eB = new Float64Array(NF), fB = new Float64Array(NF), gB = new Float64Array(NF); // appoggio di fila(): niente memoria nuova a ogni passo
export class Waves {
  constructor(cfg, seed = 1, dir = 180) {
    const U = Math.max(1.5, (cfg.mean || 10) * KN), o = oraTorbole(U), mia = cfg.onda != null, H = this.H = mia ? cfg.onda : Waves.altezza(cfg), s = mia ? H / o.H : 2 * (cfg.waves || 0), T = this.T0 = Waves.periodo(cfg), w0 = 2 * Math.PI / T, L0 = this.L0 = 2 * Math.PI * G0 / (w0 * w0); this.c = []; // H altezza significativa, L0 lunghezza, T0 periodo delle onde da cavalcare
    const add = (w, a, turn) => { const k = w * w / G0, t = (dir + 180 + turn) * D; this.c.push({ kx: k * Math.sin(t), ky: k * Math.cos(t), w, a, p: hash(this.c.length, 3, 9, seed) * 6.28 }); };
    // le corte non crescono piu' di tanto: si rompono. Quello che manca all'altezza ce lo mettono le lunghe
    const rc = [.50, .34, .24], tc = [-29, 33, -15], Lc = Math.min(L0, Math.max(14, 9 * o.T)), q = Math.min(1, s * 1.2), ac = rc.map(r => .0115 * r * Lc * q), m0 = (H / 4) ** 2, vc = ac.reduce((a, x) => a + x * x / 2, 0), vl = Math.max(.6 * m0, m0 - vc), kc = vc > 0 ? Math.min(1, Math.sqrt((m0 - vl) / vc)) : 0;
    const f = [.88, .97, 1.06, 1.17], a = [.62, 1, .92, .60], tl = [5, -7, 4, -12], n = Math.sqrt(2 * vl / a.reduce((p, x) => p + x * x, 0)); f.forEach((r, i) => add(w0 * r, n * a[i], tl[i])); rc.forEach((r, i) => add(Math.sqrt(G0 * 2 * Math.PI / (r * Lc)), ac[i] * kc, tc[i]));
    this.k0 = w0 * w0 / G0; this.c0 = G0 / w0; this.q2 = .8 * this.k0; const t = (dir + 177) * D; this.dx = Math.sin(t); this.dy = Math.cos(t); // velocita' (m/s) e verso delle onde lunghe
  }
  // quanto e' alta l'onda che quel vento alza sul lago
  static altezza(cfg) { return Math.tanh(oraTorbole(Math.max(1.5, (cfg.mean || 10) * KN)).H * 2 * (cfg.waves || 0)); }
  // ogni quanti secondi passa un'onda. cfg.ogni: lo sceglie chi gioca; un mare vecchio, di oceano, ha onde alte e rade: lunghe, veloci, dolci da cavalcare. Sotto un certo periodo onde cosi' alte non esistono: si rompono (altezza significativa oltre un quattordicesimo della lunghezza)
  static periodo(cfg) { const o = oraTorbole(Math.max(1.5, (cfg.mean || 10) * KN)), mia = cfg.onda != null, H = mia ? cfg.onda : Waves.altezza(cfg), s = mia ? H / o.H : 2 * (cfg.waves || 0), rip = r => Math.sqrt(2 * Math.PI * H * r / G0); return cfg.ogni != null ? Math.max(cfg.ogni, rip(14)) : Math.max(o.T * Math.cbrt(clamp(s, .064, 4)), mia ? rip(20) : 0); }
  // un'onda sola, sempre uguale: serve alle prove
  static regolari(H, L, dir = 180) { const W = new Waves({ mean: 10, waves: 0 }, 1, dir), k = 2 * Math.PI / L, w = Math.sqrt(G0 * k), t = (dir + 180) * D; W.c.forEach((c, i) => Object.assign(c, { kx: k * Math.sin(t), ky: k * Math.cos(t), w, a: i ? 0 : H / 2, p: 0 })); Object.assign(W, { H, L0: L, T0: 2 * Math.PI / w, k0: k, c0: w / k, q2: .5 * k, dx: Math.sin(t), dy: Math.cos(t) }); return W; }
  at(x, y, t, out) { // quota e pendenze
    let h = 0, sx = 0, sy = 0, S = 0, C = 0, Sx = 0, Sy = 0, Cx = 0, Cy = 0; const L = this.c, q = this.q2;
    for (let i = 0; i < TUTTE; i++) { const c = L[i], f = c.kx * x + c.ky * y - c.w * t + c.p, s = Math.sin(f) * c.a, k = Math.cos(f) * c.a; h += s; sx += k * c.kx; sy += k * c.ky; Cx -= s * c.kx; Cy -= s * c.ky; if (i === LUNGHE - 1) { S = h; Sx = sx; Sy = sy; h += q * (S * S - (C += k) * C); sx += 2 * q * (S * Sx - C * Cx); sy += 2 * q * (S * Sy - C * Cy); } else C += k; }
    out.h = h; out.sx = sx; out.sy = sy; return out;
  }
  // Le sole onde lunghe in un punto: alta = ampiezza dell'onda che passa (m), fase = dove si e' lungo l'onda: 0 in cresta, da 0 a pi greco sulla faccia davanti, negativa dietro
  lunga(x, y, t, out) { let S = 0, C = 0; for (let i = 0; i < LUNGHE; i++) { const c = this.c[i], f = c.kx * x + c.ky * y - c.w * t + c.p; S += Math.sin(f) * c.a; C += Math.cos(f) * c.a; } out.alta = Math.sqrt(S * S + C * C); out.fase = Math.atan2(-C, S); return out; }
  // L'acqua sotto lo scafo: n punti in fila lungo la prua (s, c = seno e coseno della rotta), il primo in (x, y), passo d.
  // o: otto numeri per punto, in assi barca: quota, pendenza in avanti, pendenza a dritta, velocita' dell'acqua in avanti, a dritta, in su; poi quanto cambia quella in su andando avanti di un metro e aspettando un secondo
  fila(x, y, t, s, c, d, n, o) {
    for (let i = 0; i < n; i++) { const k = i * 8; o[k] = o[k + 1] = o[k + 2] = o[k + 3] = o[k + 4] = o[k + 5] = o[k + 6] = o[k + 7] = 0; sB[i] = cB[i] = dB[i] = eB[i] = fB[i] = gB[i] = 0; } const L = this.c, q = this.q2;
    for (let j = 0; j < TUTTE; j++) {
      const w = L[j], kf = w.kx * s + w.ky * c, ks = w.kx * c - w.ky * s, f = w.kx * x + w.ky * y - w.w * t + w.p, g = kf * d, sd = Math.sin(g), cd = Math.cos(g), ua = G0 / w.w, lu = j < LUNGHE; let S = Math.sin(f) * w.a, C = Math.cos(f) * w.a;
      for (let i = 0, k = 0; i < n; i++, k += 8) {
        const a = kf * C, b = ks * C, e = ua * S; o[k] += S; o[k + 1] += a; o[k + 2] += b; o[k + 3] += e * kf; o[k + 4] += e * ks; o[k + 5] -= w.w * C; const z = w.w * S; o[k + 6] += z * kf; o[k + 7] -= z * w.w; if (lu) { sB[i] += S; cB[i] += C; dB[i] += a; eB[i] += b; fB[i] -= kf * S; gB[i] -= ks * S; }
        const n1 = S * cd + C * sd; C = C * cd - S * sd; S = n1; } }
    for (let i = 0, k = 0; i < n; i++, k += 8) { const S = sB[i], C = cB[i]; o[k] += q * (S * S - C * C); o[k + 1] += 2 * q * (S * dB[i] - C * fB[i]); o[k + 2] += 2 * q * (S * eB[i] - C * gB[i]); }
    return o;
  }
}
// La stessa superficie per la scheda grafica: chi la cambia qui sopra la cambia anche qui
export const ONDE_GLSL = `uniform vec4 uW[${TUTTE}]; uniform float uP[${TUTTE}]; uniform float uQ2;
vec3 onda(vec2 p, float t){ float h=0.,S=0.,C=0.; vec2 g=vec2(0.),a=vec2(0.),b=vec2(0.); for(int i=0;i<${TUTTE};i++){ float f=uW[i].x*p.x+uW[i].y*p.y-uW[i].z*t+uP[i], s=sin(f)*uW[i].w, c=cos(f)*uW[i].w; h+=s; g+=c*uW[i].xy; if(i<${LUNGHE}){ S+=s; C+=c; a+=c*uW[i].xy; b-=s*uW[i].xy; } } return vec3(h+uQ2*(S*S-C*C), g+2.*uQ2*(S*a-C*b)); }`;
