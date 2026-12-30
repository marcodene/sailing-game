// Vento: campo stateless e deterministico (stesso seme = stesso vento).
// Raffiche e buchi sono chiazze che viaggiano sottovento. La stessa lista di
// chiazze alimenta la fisica e il disegno dell'acqua.
// Mondo: x = est, y = nord, metri. Direzioni in gradi bussola, "da dove viene".
import { T } from './lingua.js';
import { corrente, sullAcqua, onda } from './corrente.js';
import { luogo } from './luoghi.js';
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
  nazare:    { nome: 'Onde giganti',   mean: 11, gust: .12, gustFreq: .30, lull: .12, lullFreq: .20, shift: 3, waves: 1, onda: 22, ogni: 16 }, // l'onda dell'oceano che arriva da lontano, con poco vento
};

const CA = 170, CB = 150;            // celle: lungo il vento, di traverso
const LAYERS = [{ k: 1, speed: 1.05 }, { k: 2, speed: .80 }]; // raffiche, buchi

export class WindField {
  constructor(cfg, seed = 1, dir = 180) {
    this.cfg = { ...PRESETS.medio, ...cfg }; this.seed = seed | 0; this.dir = dir; this.dx = this.dy = 0; // di quanto e' spostato: nelle sfide in rete ogni corsia ha lo stesso vento, raffica per raffica
    this.corrente = corrente(this.cfg.luogo, this.cfg.marea); // dove l'acqua corre (js/corrente.js) il vento che si chiede qui e' quello sull'acqua, come lo misura una barca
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
    x -= this.dx; y -= this.dy; const a = x * this.ax + y * this.ay, b = x * this.bx + y * this.by;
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
    this.patchesAt(x, y, t, out); x -= this.dx; y -= this.dy;
    const a = x * this.ax + y * this.ay - this.U * .9 * t, b = x * this.bx + y * this.by;
    const k = .55 + 1.1 * Math.max(this.cfg.gust, this.cfg.lull); // turbolenza minuta
    const n1 = vnoise(a / 24, b / 20, this.seed) * .6 + vnoise(a / 9, b / 8, this.seed + 5) * .4;
    const n2 = vnoise(a / 27, b / 22, this.seed + 9) * .6 + vnoise(a / 10, b / 9, this.seed + 13) * .4;
    out.tws = this.U * this.base(t) * (1 + out.g) * (1 + .085 * k * n1);
    out.twd = (this.dir + this.swing(t) + out.turn + 4.2 * k * n2) * D;
    if (this.corrente) { this.corrente.in(x + this.dx, y + this.dy, t, out); sullAcqua(out); }
    return out;
  }
  // chiazze vicine a (x,y) per il disegno: array piatto [cx,cy,ra,rb,s,inner]
  list(x, y, t, R, max, arr) {
    x -= this.dx; y -= this.dy; const a = x * this.ax + y * this.ay, b = x * this.bx + y * this.by; const all = [];
    for (let L = 0; L < 2; L++) {
      const off = this.U * LAYERS[L].speed * t, af = a - off;
      for (let i = Math.floor((af - R) / CA); i <= Math.floor((af + R) / CA); i++)
        for (let j = Math.floor((b - R) / CB); j <= Math.floor((b + R) / CB); j++) {
          const c = this.cell(L, i, j); if (!c) continue;
          const ca = c.a + off, d = Math.hypot(ca - a, c.b - b); if (d > R + 80) continue;
          all.push([ca * this.ax + c.b * this.bx + this.dx, ca * this.ay + c.b * this.by + this.dy, c.ra, c.rb, c.s, c.inner, d]);
        }
    }
    all.sort((p, q) => p[6] - q[6]); const n = Math.min(max, all.length);
    for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) arr[i * 6 + k] = all[i][k];
    return n;
  }
  // prossima raffica o buco sulla rotta: {kind, eta, brg} o null
  next(x, y, vx, vy, t, horizon = 16) {
    const o = this._o || (this._o = {}); if (this.corrente) { this.corrente.in(x, y, t, o); vx += o.cx; vy += o.cy; } const g0 = this.patchesAt(x, y, t, o).g;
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
    if (c.onda >= 10) r.push(T('Onde di {0} m: di traverso sotto una cresta che si rompe la barca si rovescia.', Math.round(c.onda)), ...(c.mean >= 15 ? [T('Con questo vento e onde così si scuffia di continuo.')] : []));
    if (!(c.onda >= 10)) { const H = c.onda ?? Waves.altezza(c), P = Waves.periodo(c); if (H > .4 && H / (G0 * P * P / 2 / Math.PI) > .034 && c.mean > 11) r.push(T('Onda ripida: gennaker difficile da tenere portato.')); } // ripida, non alta: provato, su onde corte di mezzo metro il gennaker si arriccia un terzo del tempo, su quelle lunghe di quattro metri un quarto, sul lago piatto un settimo
    return r;
  }
}

// Vento a copione per i test
export class ScriptWind {
  constructor(tws, twd = () => 180) { this.f = tws; this.d = twd; this.cfg = { mean: tws(0), gust: 0, lull: 0, waves: 0 }; this.dir = 180; this.corrente = null; }
  sample(x, y, t, out) { out.tws = this.f(t) * KN; out.twd = this.d(t) * D; out.g = 0; out.turn = 0; if (this.corrente) { this.corrente.in(x, y, t, out); sullAcqua(out); } return out; }
  next() { return null; }
}

// ---------------------------------------------------------------- onde
// Onde del vento: quattro onde lunghe quasi parallele e di periodo vicino, che si sommano a gruppi, tre o quattro alte e poi una pausa, come sul lago; tre onde corte di traverso le increspano.
// Altezza e periodo sono quelli dell'Ora a Torbole: curve di Bretschneider con 9 km d'acqua libera (Favaretto e altri, Water 2022, 14, 1087).
// cfg.waves: 0 lago piatto, .5 l'onda che quel vento fa di solito a Torbole, 1 il doppio (e un po' piu' lunga).
// Onde scelte da chi gioca, cfg.onda in metri: quella e' l'altezza dell'onda che passa di solito, dal cavo alla cresta, non una media statistica. Un treno solo fa quasi tutto; due piu' piccoli lo incrociano di traverso e cosi' lungo la cresta ci sono picchi, dove l'onda e' un terzo piu' alta, e spalle, dove e' un terzo piu' bassa. Niente minuti di calma in mezzo.
// cfg.ogni: ogni quanti secondi ne passa una. Onde troppo alte per il loro periodo non esistono, si rompono prima: allora vale l'altezza, e il periodo e' il piu' corto possibile.
// Sopra i sei metri comincia a contare il fondale che sale, come davanti a Nazare': l'onda lunga dell'oceano rallenta, si accorcia, si alza, la faccia davanti diventa ripida e nei picchi la cresta si rompe.
export const LUNGHE = 4, TUTTE = 7, G0 = 9.81;
// lo stesso con F metri d'acqua libera
export const mareDi = (U, F) => { const q = G0 * F / (U * U); return { H: .283 * U * U / G0 * Math.tanh(.0125 * Math.pow(q, .42)), T: 7.54 * U / G0 * Math.tanh(.077 * Math.pow(q, .25)) }; };
export const oraTorbole = U => { const q = G0 * 9070 / (U * U); return { H: .283 * U * U / G0 * Math.tanh(.0125 * Math.pow(q, .42)), T: 7.54 * U / G0 * Math.tanh(.077 * Math.pow(q, .25)) }; }; // U in m/s: altezza significativa (m) e periodo (s)
export const FITTE = 11, ONDA_MAX = 30, OGNI_MAX = 20; // la lunghezza piu' corta di un'onda, in altezze: una sola non si rompe fino a sette, un mare intero di onde cosi' si rompe prima
// numero d'onda sopra un fondale di d metri: w2 = g k tanh(k d)
const numero = (w, d) => { let k = Math.max(w * w / G0, w / Math.sqrt(G0 * Math.min(d, 1e5))); if (d > 1e4) return w * w / G0; for (let i = 0; i < 20; i++) { const t = Math.tanh(k * d); k -= (G0 * k * t - w * w) / (G0 * (t + k * d * (1 - t * t))); } return k; };
const NF = 16, sB = new Float64Array(NF), cB = new Float64Array(NF), dB = new Float64Array(NF), eB = new Float64Array(NF), fB = new Float64Array(NF), gB = new Float64Array(NF), aB = new Float64Array(NF), bB = new Float64Array(NF), P0 = { h: 0, S: 0, C: 0, s: 0 }, CO = {}, MO = { l: 1, c: 1, r: 0 }, UNO = { l: 1, c: 1, r: 0 }, MA = { l: 1, c: 1, r: 0 }, MONTA = [.6, 1.25]; // appoggio di fila(): niente memoria nuova a ogni passo
export class Waves {
  constructor(cfg, seed = 1, dir = 180) {
    const U = Math.max(1.5, (cfg.mean || 10) * KN), o = oraTorbole(U), mia = this.mia = cfg.onda != null, H = this.H = mia ? cfg.onda : Waves.altezza(cfg), s = mia ? H / o.H : 2 * (cfg.waves || 0), T = this.T0 = Waves.periodo(cfg), w0 = 2 * Math.PI / T, fo = this.fondo = mia ? Waves.fondale(H) : 1e9, k0 = this.k0 = numero(w0, fo), L0 = this.L0 = 2 * Math.PI / k0, posto = cfg.luogo ? luogo(cfg.luogo) : null, gm = posto?.mosso != null ? wrap((posto.mosso - posto.giro - dir) * D) / D : 0; this.c = []; // H altezza, T0 periodo, L0 lunghezza delle onde da cavalcare; gm: di quanti gradi l'onda lunga dell'oceano arriva di traverso al vento
    const add = (w, a, turn, f = 1e9, p) => { const k = numero(w, f), t = (dir + 180 + turn) * D; this.c.push({ kx: k * Math.sin(t), ky: k * Math.cos(t), w, a, p: p ?? hash(this.c.length, 3, 9, seed) * 6.28 }); };
    // le corte non crescono piu' di tanto: si rompono. Quello che manca all'altezza ce lo mettono le lunghe
    const rc = [.50, .34, .24], tc = [-29, 33, -15], Lc = Math.min(L0, Math.max(14, 9 * o.T)), q = Math.min(1, s * 1.2), ac = rc.map(r => .0115 * r * Lc * q); let kc = 1;
    // piu' alta di cosi' un'onda di quella lunghezza non sta in piedi (Miche 1944): Hr
    const Hr = this.Hr = .142 * L0 * Math.tanh(k0 * Math.min(fo, 1e5)), b0 = H / Hr;
    if (mia) { const A = H / 2, p = hash(0, 3, 9, seed) * 6.28, lato = b0 > .7 ? Math.PI : Math.PI / 2; add(w0, .985 * A, gm, fo, p); add(w0 * 1.012, .115 * A, 30 + gm, fo, p + lato); add(w0 * .989, .115 * A, -30 + gm, fo, p + lato); add(w0 * 1.10, .085 * A, 5 + gm, fo); this.dir = dir + 180 + gm; } // dove le onde si rompono si parte da una spalla, non sotto un picco
    else { const m0 = (H / 4) ** 2, vc = ac.reduce((a, x) => a + x * x / 2, 0), vl = Math.max(.6 * m0, m0 - vc), f = [.88, .97, 1.06, 1.17], a = [.62, 1, .92, .60], tl = [5, -7, 4, -12], n = Math.sqrt(2 * vl / a.reduce((p, x) => p + x * x, 0)); kc = vc > 0 ? Math.min(1, Math.sqrt((m0 - vl) / vc)) : 0; f.forEach((r, i) => add(w0 * r, n * a[i], tl[i])); this.dir = dir + 177; }
    this.dolce = mia && posto?.mosso != null; this.Hv = undefined; if (posto?.fetch) { const m = mareDi(U, posto.fetch); this.Hv = m.H * Math.min(1, 2 * (cfg.waves ?? .5)); const l = G0 * m.T * m.T / (2 * Math.PI) / .46, k = m.H / 4 * Math.sqrt(2 / (1 + .48 + .25)) * Math.min(1, 2 * (cfg.waves ?? .5)); [1, .69, .5].forEach((q, i) => add(Math.sqrt(G0 * 2 * Math.PI / (rc[i] * l)), k * q, [-9, 14, -26][i])); } // sull'oceano il vento ha strada: sopra l'onda lunga ne alza una sua, che la incrocia
    else rc.forEach((r, i) => add(Math.sqrt(G0 * 2 * Math.PI / (r * Lc)), ac[i] * kc, tc[i]));
    this.c0 = w0 / k0; this.w1 = w0; const t = this.dir * D; this.dx = Math.sin(t); this.dy = Math.cos(t); // velocita' (m/s) e verso delle onde lunghe
    this.corrente = null; this.mx = this.my = 0; this.fiume = this.secca = null; const C = corrente(cfg.luogo, cfg.marea); if (C) { C.in(...posto.campo, 0, CO); this.porta(C, CO.cx, CO.cy); this.incontra(); return; } if (posto?.secca) this.secca = posto.secca;
    // forma: r va da 0 (sinusoide) a 1 (cresta a punta e cavo piatto), la' cresce con la ripidita' dell'onda; a di quanto la cresta pende in avanti
    const A = Math.max(1e-6, H / 2), r = mia ? Math.min(.62, 1.6 * k0 * A + .42 * smooth(.5, 1, b0)) : 0; this.forma(mia ? r / A : 1.6 * k0, mia ? .75 * smooth(.6, 1, b0) : 0, this.secca ? 1 + this.secca.alza : 1);
    this.lungo = mia ? smooth(24, 90, L0) : 0; // quanto l'onda e' grande rispetto alla barca: da 1 in su la barca non la taglia, ci sta appoggiata sopra e pende con lei
  }
  // Su acqua che corre le onde corrono con lei: per chi va alla deriva sono quelle di sempre. C: la corrente (js/corrente.js); mx, my: quella che porta le onde, m/s, una sola per tutto il campo, se no la stessa onda da una parte e dall'altra dopo un minuto non si riconosce piu'
  porta(C, mx, my) { this.corrente = C; this.mx = mx; this.my = my; return this; }
  // Che cosa fa la corrente alle onde che le entrano dentro (js/corrente.js, onda): contro si accorciano e si alzano finche' si rompono, a favore si allungano e si abbassano. Le corte di traverso nascono li' e non cambiano
  incontra() {
    const u = this.mx * this.dx + this.my * this.dy, H = this.H, L = this.L0, F = this.fiume = { H, L, c0: this.c0, qui: 1 }, q = onda(u, F); for (let i = 0; i < LUNGHE; i++) { const c = this.c[i], k = Math.hypot(c.kx, c.ky), r = onda((this.mx * c.kx + this.my * c.ky) / k, { H, L, c0: c.w / k }).r; c.kx /= r * r; c.ky /= r * r; c.w /= r; c.a *= q.a; }
    this.H = H * q.a; this.k0 /= q.r * q.r; this.L0 = 2 * Math.PI / this.k0; this.w1 /= q.r; this.T0 = 2 * Math.PI / this.w1; this.c0 = this.w1 / this.k0; this.Hr = .142 * this.L0 * Math.tanh(this.k0 * Math.min(this.fondo, 1e5)); F.qui = q.p;
    this.lungo = this.mia ? smooth(24, 90, this.L0) : 0; const A = Math.max(1e-6, this.H / 2), b0 = this.H / this.Hr, r = this.mia ? Math.min(.62, 1.6 * this.k0 * A + .42 * smooth(.5, 1, b0)) : 0; this.forma(this.mia ? r / A : 1.6 * this.k0, this.mia ? .75 * smooth(.6, 1, b0) : 0, MONTA[1]);
  }
  // Quante volte le onde sono piu' alte qui che in mezzo al campo: 1 dove l'acqua e' ferma e profonda dappertutto. Nella corrente contano quanto sono ripide: dove l'acqua corre contro si drizzano, dove va con loro si distendono, e da lontano si vede dov'e' il fiume. Davanti a una spiaggia dell'oceano l'onda lunga si alza sul fondale che sale
  // Scrive in M: lunghe, corte, e l'altezza a cui li' un'onda si rompe
  monta(x, y, t, M) {
    M.l = M.c = 1; M.r = this.Hr; if (this.fiume) { this.corrente.in(x, y, t, CO); M.l = M.c = this.fiume.qui > 0 ? clamp(onda(CO.cx * this.dx + CO.cy * this.dy, this.fiume).p / this.fiume.qui, MONTA[0], MONTA[1]) : 1; }
    else if (this.secca) { const Z = this.secca, q = Math.max(0, Z.nx * x + Z.ny * y + Z.d + Z.k * y * y), v = smooth(Z.fine[0], Z.fine[1], y); M.l = 1 + Z.alza * smooth(Z.da, Z.a, q) * v; M.r = Math.min(this.Hr, .78 * Math.max(1, Z.pende * q + 12e-5 * Math.max(0, q - Z.da) ** 2) + 60 * (1 - v)); } return M;
  }
  // per la scheda grafica: monta() e' quasi una retta nei trecento metri attorno a chi guarda. o: quanto cambia per metro verso est e verso nord, e quanto varrebbe nell'origine
  attorno(x, y, t, o) { if (!this.fiume) { o[0] = o[1] = 0; o[2] = 1; return o; } const h = 45, M = MA, v = (X, Y) => this.monta(X, Y, t, M).c, a = v(x, y); o[0] = (v(x + h, y) - v(x - h, y)) / (2 * h); o[1] = (v(x, y + h) - v(x, y - h)) / (2 * h); o[2] = a - o[0] * x - o[1] * y; return o; }
  // Quanto l'onda e' grande per una barca proprio qui: come `lungo`, ma nei luoghi veri conta anche quanto e' ripida. Due metri e mezzo ogni dodici secondi sono una collina che pende due gradi: la barca ci va come sul lago, e conta di piu' il mare del vento (Hv, metri). Dove il fondale la alza e la rompe torna un'onda grande
  grande(x, y, t) { return this.dolce ? this.lungo * smooth(.036, .06, this.k0 * this.H / 2 * this.monta(x, y, t, MO).l) : this.lungo; }
  // giri di un'onda visti da chi sta fermo sul fondo, rad/s
  giri(c) { return this.corrente ? c.w + c.kx * this.mx + c.ky * this.my : c.w; }
  // sposta le onde lunghe finche' in (x, y), all'inizio, si e' in quel punto dell'onda
  sposta(dx, dy) { for (const c of this.c) c.p -= c.kx * dx + c.ky * dy; } // tutto il mare, di tanti metri est e nord
  parti(x, y, fase, t = 0) { const o = this.lunga(x, y, t, {}), d = fase - o.fase; for (let i = 0; i < LUNGHE; i++) this.c[i].p += d; }
  forma(R, a, alte = 1) { this.R = Math.min(R, .9 / Math.max(1e-6, alte * this.c.slice(0, LUNGHE).reduce((p, x) => p + x.a, 0))); this.ca = Math.cos(a); this.sa = Math.sin(a); }
  // quanto e' alta l'onda che quel vento alza sul lago
  static altezza(cfg) { return Math.tanh(oraTorbole(Math.max(1.5, (cfg.mean || 10) * KN)).H * 2 * (cfg.waves || 0)); }
  // fino a sei metri mare profondo; poi il fondale sale fino a una volta e mezza l'altezza dell'onda: li' le onde lunghe si alzano e si rompono
  static fondale(H) { const q = smooth(6, 14, H); return q > 0 ? 1.55 * H / q : 1e9; }
  // il periodo piu' corto che un'onda alta H puo' avere
  static minimo(H) { const k = 2 * Math.PI / (FITTE * Math.max(.05, H)); return 2 * Math.PI / Math.sqrt(G0 * k * Math.tanh(k * Waves.fondale(H))); }
  // ogni quanti secondi passa un'onda. Un mare vecchio, di oceano, ha onde alte e rade: lunghe, veloci, dolci da cavalcare
  static periodo(cfg) { const o = oraTorbole(Math.max(1.5, (cfg.mean || 10) * KN)), mia = cfg.onda != null, H = mia ? cfg.onda : Waves.altezza(cfg), s = mia ? H / o.H : 2 * (cfg.waves || 0); return cfg.ogni != null ? Math.max(cfg.ogni, Waves.minimo(H)) : Math.max(o.T * Math.cbrt(clamp(s, .064, 4)), mia ? 1.35 * Waves.minimo(H) : 0); }
  // un'onda sola, sempre uguale: serve alle prove
  static regolari(H, L, dir = 180, d = 1e9) { const W = new Waves({ mean: 10, waves: 0 }, 1, dir), k = 2 * Math.PI / L, w = Math.sqrt(G0 * k * Math.tanh(k * d)), t = (dir + 180) * D; W.c.forEach((c, i) => Object.assign(c, { kx: k * Math.sin(t), ky: k * Math.cos(t), w, a: i ? 0 : H / 2, p: 0 })); Object.assign(W, { H, L0: L, T0: 2 * Math.PI / w, k0: k, c0: w / k, fondo: d, w1: w, Hr: .142 * L * Math.tanh(k * d), dx: Math.sin(t), dy: Math.cos(t) }); W.forma(k, 0); return W; }
  // La forma di un'onda vera (Abreu e altri, Coastal Engineering 2010): S e C sono la somma delle onde lunghe e la stessa somma un quarto d'onda dopo. Media zero, dal cavo alla cresta due volte l'ampiezza, qualunque sia la forma. Al secondo ordine e' l'onda di Stokes.
  // Scrive in o: h, e quanto cambia h al cambiare di S e di C; s: curvatura lungo la fase
  profilo(S, C, o) {
    const R = this.R, ca = this.ca, sa = this.sa, A2 = S * S + C * C, f = Math.sqrt(1 - R * R * A2), N = S - ca * R * A2 / (1 + f), Q = 1 - R * (S * ca - C * sa), h = f * N / Q, u = -R * R / f, E = R * (C * ca + S * sa);
    o.h = h; o.S = (u * S * N + f - ca * R * S + h * R * ca) / Q; o.C = (u * C * N - ca * R * C - h * R * sa) / Q; o.s = f * (-S + (2 * C * E - N * (1 - Q)) / Q + 2 * N * E * E / (Q * Q)) / Q; return o;
  }
  // Quanto la cresta si sta rompendo in un punto, 0..1: dipende da quanto e' alta li' rispetto a quella che sta in piedi. E quanta di quell'acqua bianca c'e' proprio qui: sulla cresta, e giu' per la faccia davanti man mano che crolla
  rotta(S, C, Hr = this.Hr) { const A = Math.sqrt(S * S + C * C), g = smooth(.92, 1.14, 2 * A / Hr); if (g <= 0) return 0; const m = lerp(.35, .95, g), w = lerp(.30, 1.05, g); return g * smooth(Math.cos(w), Math.cos(w * .5), (S * Math.cos(m) - C * Math.sin(m)) / A); }
  at(x, y, t, out) { // quota e pendenze
    const m = this.fiume || this.secca ? this.monta(x, y, t, MO) : UNO; if (this.corrente) { x -= this.mx * t; y -= this.my * t; } let h = 0, sx = 0, sy = 0, S = 0, C = 0, Sx = 0, Sy = 0, Cx = 0, Cy = 0; const L = this.c;
    for (let i = 0; i < TUTTE; i++) { const c = L[i], f = c.kx * x + c.ky * y - c.w * t + c.p, q = c.a * (i < LUNGHE ? m.l : m.c), s = Math.sin(f) * q, k = Math.cos(f) * q; if (i < LUNGHE) { S += s; C += k; Sx += k * c.kx; Sy += k * c.ky; Cx -= s * c.kx; Cy -= s * c.ky; } else { h += s; sx += k * c.kx; sy += k * c.ky; } }
    const o = this.profilo(S, C, P0); out.h = h + o.h; out.sx = sx + o.S * Sx + o.C * Cx; out.sy = sy + o.S * Sy + o.C * Cy; return out;
  }
  // Le sole onde lunghe in un punto: alta = ampiezza dell'onda che passa (m), fase = dove si e' lungo l'onda: 0 in cresta, da 0 a pi greco sulla faccia davanti, negativa dietro; quota; pend = pendenza nel verso dell'onda; corre = quanto corre li' l'acqua, nel verso dell'onda (m/s): avanti in cresta, indietro nel cavo; rompe = quanto si rompe la cresta di quest'onda, qui
  lunga(x, y, t, out) { const m = this.fiume || this.secca ? this.monta(x, y, t, MO) : null; if (this.corrente) { x -= this.mx * t; y -= this.my * t; } let S = 0, C = 0; for (let i = 0; i < LUNGHE; i++) { const c = this.c[i], f = c.kx * x + c.ky * y - c.w * t + c.p; S += Math.sin(f) * c.a; C += Math.cos(f) * c.a; } if (m) { S *= m.l; C *= m.l; } out.alta = Math.sqrt(S * S + C * C); out.fase = Math.atan2(-C, S); const v = this.profilo(S, C, P0); out.quota = v.h; out.pend = this.k0 * (v.S * C - v.C * S); out.corre = (this.fondo < 1e5 ? this.w1 / Math.tanh(this.k0 * (this.fondo + v.h)) : G0 / this.c0) * v.h; out.rompe = smooth(.92, 1.14, 2 * out.alta / (m ? m.r : this.Hr)); return out; }
  // L'acqua sotto lo scafo: n punti in fila lungo la prua (s, c = seno e coseno della rotta), il primo in (x, y), passo d.
  // o: otto numeri per punto, in assi barca: quota, pendenza in avanti, pendenza a dritta, velocita' dell'acqua in avanti, a dritta, in su; poi quanto cambia quella in su andando avanti di un metro e aspettando un secondo
  // e (se c'e'): quattro numeri per punto: pendenza a dritta delle sole onde lunghe, quanta acqua bianca di frangente c'e', e la velocita' dell'acqua mezzo metro sotto, avanti e a dritta. Dentro il frangente l'acqua corre alla velocita' dell'onda
  fila(x, y, t, s, c, d, n, o, e) {
    for (let i = 0; i < n; i++) { const k = i * 8; o[k] = o[k + 1] = o[k + 2] = o[k + 3] = o[k + 4] = o[k + 5] = o[k + 6] = o[k + 7] = 0; sB[i] = cB[i] = dB[i] = eB[i] = fB[i] = gB[i] = aB[i] = bB[i] = 0; } const L = this.c, corre = this.corrente, mo = this.fiume || this.secca ? this.monta(x, y, t, MO) : UNO, Hr = mo === UNO ? this.Hr : mo.r; let rx = 0, ry = 0; if (corre) { if (!this.fiume) corre.in(x, y, t, CO); rx = this.mx - CO.cx; ry = this.my - CO.cy; x -= this.mx * t; y -= this.my * t; } // rx, ry: quanto le onde scorrono sull'acqua che c'e' proprio qui, se corre in un altro modo da quella che le porta
    for (let j = 0; j < TUTTE; j++) {
      const w = L[j], wb = corre ? w.w + w.kx * rx + w.ky * ry : w.w, kf = w.kx * s + w.ky * c, ks = w.kx * c - w.ky * s, f = w.kx * x + w.ky * y - w.w * t + w.p, g = kf * d, sd = Math.sin(g), cd = Math.cos(g), ua = G0 / w.w, lu = j < LUNGHE, am = w.a * (lu ? mo.l : mo.c); let S = Math.sin(f) * am, C = Math.cos(f) * am;
      for (let i = 0, k = 0; i < n; i++, k += 8) {
        const a = kf * C, b = ks * C, v = ua * S, z = wb * S; o[k + 3] += v * kf; o[k + 4] += v * ks; o[k + 6] += z * kf; o[k + 7] -= z * wb; if (lu) { sB[i] += S; cB[i] += C; dB[i] += a; eB[i] += b; fB[i] -= kf * S; gB[i] -= ks * S; aB[i] -= wb * C; bB[i] += z; } else { o[k] += S; o[k + 1] += a; o[k + 2] += b; o[k + 5] -= wb * C; }
        const n1 = S * cd + C * sd; C = C * cd - S * sd; S = n1; } }
    const df = this.dx * s + this.dy * c, ds = this.dx * c - this.dy * s, k0 = this.k0, ci = this.c0, c0 = corre ? ci + rx * this.dx + ry * this.dy : ci, w0 = c0 * k0, wi = ci * k0, basso = this.fondo < 1e5, u1 = G0 / ci, v = P0; // ci: quanto corre l'onda nell'acqua sua, c0 in quella che c'e' qui
    for (let i = 0, k = 0; i < n; i++, k += 8) {
      const S = sB[i], C = cB[i]; this.profilo(S, C, v); const hf = v.S * dB[i] + v.C * fB[i], hs = v.S * eB[i] + v.C * gB[i], ug = basso ? wi / Math.tanh(k0 * (this.fondo + v.h)) : u1, ht = v.S * aB[i] + v.C * bB[i], g = v.S * C - v.C * S, b = e ? this.rotta(S, C, Hr) : 0; // g: pendenza lungo la fase
      o[k] += v.h; o[k + 1] += hf; o[k + 2] += hs; const pi = ug * v.h - u1 * S; let uf = o[k + 3] + pi * df, us = o[k + 4] + pi * ds; // le particelle vanno avanti in cresta e indietro nel cavo, tanto piu' quanto piu' e' alta li' l'acqua; sul fondale basso, quel tanto che fa passare sempre la stessa acqua
      const dw = k0 * k0 * (ug * g * g + (ug * v.h - c0) * v.s) - w0 * k0 * S; o[k + 6] += dw * df * (1 - b); o[k + 7] -= dw * c0 * (1 - b); const u0 = uf, v0 = us; if (b > 0) { uf += (c0 * df - uf) * b; us += (c0 * ds - us) * b; o[k + 6] *= 1 - b; o[k + 7] *= 1 - b; }
      o[k + 3] = uf; o[k + 4] = us; o[k + 5] += ht + uf * hf + us * hs; if (e) { const j = i * 4; e[j] = hs; e[j + 1] = b; e[j + 2] = u0 + (uf - u0) * .4; e[j + 3] = v0 + (us - v0) * .4; } } // chi sta sull'acqua ci resta: la velocita' in su e' quella che lo tiene sulla superficie
    return o;
  }
}
// La stessa superficie per la scheda grafica: chi la cambia qui sopra la cambia anche qui. uOn: R, coseno e seno di quanto pende la cresta, due diviso l'altezza che sta in piedi. oS e oC restano a disposizione di chi disegna la schiuma
// uMo: quanto le onde sono piu' alte o piu' basse attorno a chi guarda (monta): x, y quanto cambia per metro, z quanto vale nell'origine. uSe, uSf, uSg: la spiaggia davanti a cui si alzano e si rompono (secca): nx ny d alza, da a pende e uno se c'e', fine e quanto curva
export const ONDE_GLSL = `uniform vec4 uW[${TUTTE}]; uniform float uP[${TUTTE}]; uniform vec4 uOn,uMo,uSe,uSf; uniform vec3 uSg; float oS,oC,oR;
vec3 onda(vec2 p, float t){ float mo=clamp(dot(uMo.xy,p)+uMo.z,${MONTA[0]},${MONTA[1]}),ml=mo; oR=uOn.w; if(uSf.w>0.){ float q=max(0.,dot(uSe.xy,p)+uSe.z+uSg.z*p.y*p.y),v=1.-smoothstep(uSg.y,uSg.x,p.y),x=max(0.,q-uSf.x); ml=1.+uSe.w*(1.-smoothstep(uSf.y,uSf.x,q))*v; oR=max(oR,2./(.78*max(1.,uSf.z*q+12e-5*x*x)+60.*(1.-v))); } float h=0.,S=0.,C=0.; vec2 g=vec2(0.),a=vec2(0.),b=vec2(0.); for(int i=0;i<${TUTTE};i++){ float f=uW[i].x*p.x+uW[i].y*p.y-uW[i].z*t+uP[i], am=uW[i].w*(i<${LUNGHE}?ml:mo), s=sin(f)*am, c=cos(f)*am; if(i<${LUNGHE}){ S+=s; C+=c; a+=c*uW[i].xy; b-=s*uW[i].xy; } else { h+=s; g+=c*uW[i].xy; } }
  float R=uOn.x,A2=S*S+C*C,f=sqrt(max(.02,1.-R*R*A2)),N=S-uOn.y*R*A2/(1.+f),Q=1.-R*(S*uOn.y-C*uOn.z),H=f*N/Q,u=-R*R/f; oS=S; oC=C;
  return vec3(h+H, g+a*((u*S*N+f-uOn.y*R*S+H*R*uOn.y)/Q)+b*((u*C*N-uOn.y*R*C-H*R*uOn.z)/Q)); }
float matura(){ return smoothstep(.92,1.14,oR*sqrt(oS*oS+oC*oC)); }
float rotta(float g){ float m=mix(.35,.95,g),w=mix(.30,1.05,g); return g*smoothstep(cos(w),cos(w*.5),(oS*cos(m)-oC*sin(m))/max(1e-4,sqrt(oS*oS+oC*oC))); }`;
