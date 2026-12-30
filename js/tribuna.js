// La tribuna: chi guarda la regata, dove sta, come si toglie di mezzo e quando si entusiasma. Nessun codice grafico e nessun suono: js/pubblico.js la disegna, js/tifo.js la fa sentire.
// Le barche degli spettatori stanno fuori dal campo; se una vela gli va incontro si spostano in tempo. Quello che hanno fatto resta segnato, quattro volte al secondo: cosi' il replay le ritrova dov'erano, con le stesse voci. Chi e' in regata non sa che ci sono: ne' la fisica ne' i computer li guardano mai.
import { bordo } from './luoghi.js';
import { clamp, smooth, wrap } from './wind.js';
const H = .25, D = Math.PI / 180, { hypot, abs, min, max, sin, cos, sign } = Math;
// R: a che distanza vuole restare da una vela; avanti: quanti secondi prima se ne accorge; v, a, gira: quanto corre, quanto accelera, in quanto si volta; muro: sotto non ci si va mai (da centro a centro, un paio di metri d'acqua in mezzo)
export const TIPI = { gommone: { L: 5.8, R: 30, avanti: 11, v: 10.5, a: 2.6, gira: 1.5, muro: 11, posti: [3, 5] }, motoscafo: { L: 7.4, R: 33, avanti: 14, v: 8.5, a: 1.7, gira: .9, muro: 12, posti: [4, 6] }, vela: { L: 10.4, R: 38, avanti: 24, v: 4.6, a: .55, gira: .45, muro: 14, posti: [4, 6] } };
// quante barche e quanta gente a riva: nessuno, una regata di circolo, un campionato nazionale, un mondiale
export const QUANTI = [null, { barche: ['gommone', 'motoscafo', 'gommone', 'vela'], riva: 16 }, { barche: ['gommone', 'motoscafo', 'gommone', 'vela', 'motoscafo', 'gommone', 'vela'], riva: 38 }, { barche: ['gommone', 'motoscafo', 'gommone', 'vela', 'motoscafo', 'gommone', 'motoscafo', 'gommone', 'vela', 'motoscafo', 'gommone', 'vela'], riva: 84 }];
// sul Garda la gente sta sulla spiaggia e sul molo di Torbole (metri di gioco: data/terra.json); altrove lo dice la scheda del posto
const TORBOLE = [[1120, 1208], [1183, 1207], [1244, 1184], [1406, 1131]];
export const quanta = o => clamp(Math.round(o.pubblico ?? (o.mode === 'regata' ? 1 : 0)) || 0, 0, 3);
const caso = s => { let a = (s * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------- dove si regata ----------
// le gambe come le vede chi guarda: da dove a dove, e quanto si allargano le barche ai lati (di bolina e in poppa fino alle layline, al lasco poco). n: quanti avversari: tanti si allargano di piu'
export function campo(R, n = 0) {
  const w0 = 22 + 1.4 * n;
  const [ox, oy] = R.pt(0, 0), [ux, uy] = R.pt(1, 0), su = [ux - ox, uy - oy], centro = q => [(q.pin[0] + q.com[0]) / 2, (q.pin[1] + q.com[1]) / 2], linee = R.linee.map(q => ({ ...q, n: q.n || su })), G = [], P = []; // su: verso dove si taglia la linea del bastone
  if (R.gambe) for (const g of R.gambe) { if (g.k && g.leg !== 'fine') G.push({ a: R.pt(...g.da), b: R.pt(...g.P), k: g.tipo === 'largo' ? .10 : .88, w: w0 }); } else { const o = R.pt(0, 0); G.push({ a: o, b: R.windMark, k: .92, w: w0 }, { a: R.windMark, b: R.leeMark, k: .85, w: w0 }); }
  for (const q of linee) { const c = centro(q), l = hypot(q.n[0], q.n[1]) || 1, w = hypot(q.pin[0] - q.com[0], q.pin[1] - q.com[1]) / 2, z = q.id === 'arrivo' ? 45 : -65; G.push({ a: c, b: [c[0] + q.n[0] / l * z, c[1] + q.n[1] / l * z], k: 0, w: w + (q.id === 'arrivo' ? 15 : 45) }); P.push({ p: c, forza: 1, linea: true }); }
  for (const b of R.boe || [{ p: R.windMark }, { p: R.leeMark }]) P.push({ p: b.p, forza: .8 }); if (!R.gambe) { const [x, y] = R.windMark, o = R.pt(0, 0); P.push({ p: [(x + o[0]) / 2, (y + o[1]) / 2], forza: .45, largo: true }); } return { G, P, linee };
}
// quanti metri fuori dal campo: sotto zero si e' in mezzo alle barche
export const fuori = (G, x, y) => { let m = 1e9; for (const { a, b, k, w = 24 } of G) { const ux = b[0] - a[0], uy = b[1] - a[1], l = hypot(ux, uy) || 1, u = ((x - a[0]) * ux + (y - a[1]) * uy) / l, c = abs((x - a[0]) * uy - (y - a[1]) * ux) / l, t = clamp(u, 0, l), h = w + k * min(t, l - t), d = u < 0 ? -u : u > l ? u - l : 0; m = min(m, d ? hypot(d, max(0, c - w)) - 12 : c - h); } return m; };
// metri d'acqua libera attorno: dalla riva, dal bordo del posto, da dove le onde cominciano ad alzarsi davanti a una spiaggia (secca), o dal giro vero del lago per la lunga distanza
const largo = (S, x, y, o) => { const Q = S.race?.riva; if (!Q) { const L = S.luogo, s = L.secca; bordo(L, x, y, o); if (s) { const d = s.d + s.nx * x + s.ny * y - s.da - 40; if (d < o.d) { o.d = d; o.nx = -s.nx; o.ny = -s.ny; } } return o.d; } let m = 1e9, dentro = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { const [ax, ay] = Q[j], [bx, by] = Q[i], ux = bx - ax, uy = by - ay, k = clamp(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy), 0, 1), ex = ax + ux * k - x, ey = ay + uy * k - y, d = hypot(ex, ey); if (d < m) { m = d; o.nx = ex / (d || 1); o.ny = ey / (d || 1); } if (ay > y !== by > y && x < ux * (y - ay) / uy + ax) dentro = !dentro; } if (!dentro) { o.nx *= -1; o.ny *= -1; m = -m; } return o.d = m; };

// da che parte guarda la prua di chi sta fermo: contro il vento e la corrente insieme, ognuno per quanto spinge su una barca cosi' (newton per un gommone: 1,8 il vento e 75 l'acqua, alla seconda)
const orza = (S, x, y, o) => { const w = (S.o.wind?.mean ?? 12) * .5144, C = S.corrente?.in(x, y, S.b.t, o), v = C ? hypot(C.cx, C.cy) : 0; return Math.atan2(C ? -75 * v * C.cx : 0, -1.8 * w * w - (C ? 75 * v * C.cy : 0)); };
// i posti: attorno a quello che c'e' da vedere, fuori dal campo, non uno addosso all'altro
function posti(S, C, tipi, r) {
  const L = [], o = {}, presi = C.P.map(() => 0); for (const tipo of tipi) {
    const T = TIPI[tipo]; let m = -1e9, q = null; // a Nazare' davanti alla punta ci sono gli scogli: tutti a est di li'
    C.P.forEach((P, i) => { for (let k = 0; k < 30; k++) for (const d of [62, 78, 96, 118, 145, 175, 210]) { const a = (k + r() * .8) * 12 * D, x = P.p[0] + d * sin(a), y = P.p[1] + d * cos(a), f = fuori(C.G, x, y); if (f < T.R + 6 || largo(S, x, y, o) < 48 || S.luogo?.id === 'nazare' && x < -1040) continue; let v = P.forza * (1.25 - d / 170) - presi[i] * .42 + r() * .22 - max(0, f - 70) / 160; for (const z of L) { const e = hypot(z.x - x, z.y - y); v -= e < 42 ? 9 : e < 95 ? (95 - e) / 90 : 0; } if (v > m) { m = v; q = { tipo, x, y, i }; } } });
    if (q && m > -3) { presi[q.i]++; L.push(q); }
  } return L;
}

export class Tribuna {
  constructor(S) {
    this.n = quanta(S.sfida ? { pubblico: S.o.pubblico ?? 0 } : S.o); const r = caso((S.o.seed || 1) * 7919 + 17), Q = QUANTI[this.n], mare = S.waves?.H || 0, forte = S.o.wind?.mean ?? 12; this.t = null; this.T = []; this.M = []; this.era = new Map(); this.fatto = {}; this.gruppi = []; if (!Q) return; const C = this.C = S.o.mode === 'regata' ? campo(S.race, S.flotta?.altri.length) : { G: [], P: [{ p: S.race.pt(0, 0), forza: 1 }], linee: [] };
    // col mare grosso o la burrasca fuori restano i gommoni, e con le onde giganti nessuno
    this.barche = posti(S, C, mare > 8 ? [] : mare > 3.5 || forte > 27 ? Q.barche.filter((k, i) => k === 'gommone' && i < 6) : Q.barche, r).map((q, i) => { const T = TIPI[q.tipo], psi = orza(S, q.x, q.y, {}) + (r() - .5) * .6; return { ...q, id: i, k: q.tipo, casa: [q.x, q.y], vx: 0, vy: 0, psi, base: psi, gente: T.posti[0] + Math.floor(r() * (T.posti[1] - T.posti[0] + 1)), seme: r(), fase: r() * 6.28, calma: 9 }; });
    const R = S.luogo.id === 'garda' ? TORBOLE : S.luogo.gente || [], tot = R.length ? Q.riva : 0; this.rive = R.map(([x, y], i) => ({ id: this.barche.length + i, k: 'riva', x, y, gente: Math.round(tot / R.length * (.7 + .6 * r())), seme: r() })); this.gruppi = [...this.barche, ...this.rive]; this.vuoto = !this.gruppi.length;
  }
  get cE() { return this.gruppi.length > 0; }

  // ---------- dal vivo ----------
  // porta avanti le barche e la testa di chi guarda fino all'orologio della partita
  passo(S) {
    if (!this.cE) return; const t = S.b.t; if (this.t === null) { this.t = t - H; this.segna(); } let n = 0; while (this.t + H <= t + 1e-6 && n++ < 400) { this.t += H; this.muovi(S); this.segna(); this.guarda(S); } if (t - this.t > H * 2) this.t = t;
  }
  muovi(S) {
    const V = (S.flotta?.tutti || [{ b: S.b }]).map(({ b }) => { const s = sin(b.psi), c = cos(b.psi); return { x: b.x, y: b.y, vx: b.u * s + b.v * c, vy: b.u * c - b.v * s }; }), o = this.o ||= {}, seg = [...(S.race?.boe || (S.race?.windMark ? [{ p: S.race.windMark }, { p: S.race.leeMark }] : [])).map(q => q.p), ...(this.C.linee || []).flatMap(q => [q.pin, q.com])];
    for (const q of this.barche) {
      const T = TIPI[q.k], G = this.C.G; let via = null; const pericolo = (x, y) => { let sx = 0, sy = 0, vai = 0; for (const b of V) { const rx = x - b.x, ry = y - b.y, v2 = b.vx * b.vx + b.vy * b.vy, tc = v2 > .05 ? clamp((rx * b.vx + ry * b.vy) / v2, 0, T.avanti) : 0; if (tc >= T.avanti) continue; let mx = rx - b.vx * tc, my = ry - b.vy * tc, m = hypot(mx, my); if (m >= T.R) continue; const v = Math.sqrt(v2); let manca = T.R - m + 3; if (tc > .5 && m < 15) { // le taglia la strada: ci si sposta di lato, verso fuori dal campo se c'e' il tempo, se no dalla parte dove si e' gia'
          const nx = b.vy / v, ny = -b.vx / v, e = mx * nx + my * ny; via ||= G.length ? [fuori(G, x + 6, y) - fuori(G, x - 6, y), fuori(G, x, y + 6) - fuori(G, x, y - 6)] : [mx, my]; let l = sign(nx * via[0] + ny * via[1]) || 1; const qui = sign(e) || 1; if (l !== qui && (T.R + abs(e)) / (T.v * .55) + 1.2 > tc) l = qui; largo(S, x + nx * l * 40, y + ny * l * 40, o); if (o.d < 24) l = -l; mx = nx * l; my = ny * l; manca = T.R - l * e + 3; } else { mx /= m || 1; my /= m || 1; } const fra = max(1, tc * .7); sx += mx * manca; sy += my * manca; vai = max(vai, manca / fra * 1.7 + 1); } return vai ? { sx, sy, vai } : null; };
      const p = pericolo(q.x, q.y); let wx = 0, wy = 0; q.calma = p ? 0 : q.calma + H;
      if (p) { const l = hypot(p.sx, p.sy) || 1, v = min(T.v, p.vai); wx = p.sx / l * v; wy = p.sy / l * v; const f = G.length ? fuori(G, q.x, q.y) : 99; if (f < 18 && via) { const z = hypot(...via) || 1, k = (18 - f) / 18 * T.v * .8; wx += via[0] / z * k; wy += via[1] / z * k; const u = hypot(wx, wy); if (u > T.v) { wx *= T.v / u; wy *= T.v / u; } } } else { // a casa, piano, quando la strada e' libera; e li' si dondola all'ancora
        const u = this.t * .05 + q.fase, hx = q.casa[0] + 4 * sin(u * 1.3), hy = q.casa[1] + 5 * sin(u), dx = hx - q.x, dy = hy - q.y, d = hypot(dx, dy); if (d > 9 ? q.calma > 5 && !pericolo(...q.casa) : true) { const v = d > 9 ? min(T.v * .32, d * .16) : d * .10; wx = dx / (d || 1) * v; wy = dy / (d || 1) * v; } }
      const ax = wx - q.vx, ay = wy - q.vy, a = hypot(ax, ay), k = a > T.a * H ? T.a * H / a : 1; q.vx += ax * k; q.vy += ay * k; q.x += q.vx * H; q.y += q.vy * H;
      for (const [x, y] of seg) { const dx = q.x - x, dy = q.y - y, d = hypot(dx, dy) || 1, m = T.L / 2 + 6; if (d < m) { q.x += dx / d * (m - d); q.y += dy / d * (m - d); } }
      for (const z of this.barche) if (z !== q) { const dx = q.x - z.x, dy = q.y - z.y, d = hypot(dx, dy) || 1, m = (T.L + TIPI[z.k].L) / 2 + 5; if (d < m) { const f = min(1.2, (m - d) * .5); q.x += dx / d * f; q.y += dy / d * f; } }
      if (largo(S, q.x, q.y, o) < 26) { const f = min(3, 26 - o.d); q.x -= o.nx * f; q.y -= o.ny * f; }
      for (const b of V) { const dx = q.x - b.x, dy = q.y - b.y, d = hypot(dx, dy) || 1e-3; if (d < T.muro) { q.x = b.x + dx / d * T.muro; q.y = b.y + dy / d * T.muro; const f = (q.vx * dx + q.vy * dy) / d; if (f < 0) { q.vx -= dx / d * f; q.vy -= dy / d * f; } } }
      const v = hypot(q.vx, q.vy), verso = v > .7 ? Math.atan2(q.vx, q.vy) : q.base + .22 * sin(this.t * .11 + q.fase), e = wrap(verso - q.psi), g = (v > .7 ? T.gira * smooth(.7, 2.2, v) : .12) * H; q.psi = wrap(q.psi + clamp(e * .5, -g, g)); if (v > .7 || S.corrente) q.base = orza(S, q.x, q.y, this.oC ||= {}) + (q.seme - .5) * .6;
    }
  }
  segna() { const r = new Float32Array(this.barche.length * 5); this.barche.forEach((q, i) => { r[i * 5] = q.x; r[i * 5 + 1] = q.y; r[i * 5 + 2] = q.psi; r[i * 5 + 3] = q.vx; r[i * 5 + 4] = q.vy; }); if (!this.T.length) this.t0 = this.t; const i = Math.round((this.t - this.t0) / H); this.T[i] = r; for (let j = i - 1; j > 0 && !this.T[j]; j--) this.T[j] = r; }

  // ---------- quando ci si entusiasma ----------
  // che: 'onda' il via, 'urlo' una voce sola, 'incita' alla boa, 'ooh' una scuffia, 'bravi' raddrizzata, 'festa' chi vince, 'arriva' chi arriva, 'cortese' l'ultimo
  dice(che, forza, q, t = this.t) { this.M.push({ t: +t.toFixed(3), q: q.id, che, forza }); }
  intorno(x, y, r, f) { for (const q of this.gruppi) { const d = hypot(q.x - x, q.y - y); if (d < r) f(q, d); } }
  riposa(k, sec) { if (this.t - (this.fatto[k] ?? -1e9) < sec) return false; this.fatto[k] = this.t; return true; }
  guarda(S) {
    const F = S.flotta?.tutti || [{ b: S.b, e: S.me }], io = S.b, E = this.era, regata = S.o.mode === 'regata' && !S.lez, c = S.clock;
    if (regata && this.c0 < 0 && c >= 0) for (const l of this.C.linee.slice(0, 1)) this.intorno((l.pin[0] + l.com[0]) / 2, (l.pin[1] + l.com[1]) / 2, 420, (q, d) => this.dice('onda', clamp(1.15 - d / 420, .3, 1), q, this.t + .35 + q.seme * .7)); this.c0 = c;
    for (const q of F) { // scuffie e arrivi
      const b = q.b; let k = E.get(q); if (!k) { E.set(q, k = { m: b.mode, fatto: !!q.e?.done }); if (k.fatto) this.primi = (this.primi || 0) + 1; } const giu = b.mode === 'capsized', vicino = hypot(b.x - io.x, b.y - io.y) < 260; if (giu && k.m !== 'capsized' && vicino && this.riposa('ooh' + q.id, 30)) this.intorno(b.x, b.y, 230, (z, d) => this.dice('ooh', clamp(1.1 - d / 230, .3, 1), z, this.t + .5 + z.seme * .6)); if (!giu && b.mode === 'sail' && k.m === 'capsized' && q === S.io) this.intorno(b.x, b.y, 200, (z, d) => this.dice('bravi', clamp(1 - d / 220, .3, .8), z, this.t + .6 + z.seme * .8)); if (giu || b.mode === 'sail') k.m = b.mode;
      if (regata && q.e?.done && !k.fatto) { k.fatto = true; const n = this.primi = (this.primi || 0) + 1, ultimo = F.length > 1 && n >= F.length, l = this.C.linee[this.C.linee.length - 1], x = (l.pin[0] + l.com[0]) / 2, y = (l.pin[1] + l.com[1]) / 2, mio = q === S.io, che = n === 1 ? 'festa' : mio ? (ultimo ? 'cortese' : 'arriva') : 'cortese', f = n === 1 ? 1 : mio ? (ultimo ? .8 : .8) : .35; if (n === 1 || mio || this.riposa('altri', 9)) this.intorno(x, y, 520, (z, d) => this.dice(che, f * clamp(1.2 - d / 520, .35, 1), z, this.t + .15 + z.seme * .5)); }
    }
    if (regata && c > 5) for (const [i, z] of (S.race.boe || [{ p: S.race.windMark }, { p: S.race.leeMark }]).entries()) { const [x, y] = z.p, n = F.reduce((s, q) => s + (hypot(q.b.x - x, q.b.y - y) < 24), 0); if (n > 1 && hypot(io.x - x, io.y - y) < 60 && this.riposa('boa' + i, 50)) this.intorno(x, y, 170, (q, d) => this.dice('incita', clamp(1.1 - d / 190, .3, .85), q, this.t + .1 + q.seme * .9)); }
    const v = hypot(io.u, io.v); for (const q of this.gruppi) { const d = hypot(q.x - io.x, q.y - io.y), p = q.d0 ?? 1e9, r = q.k === 'riva' ? 110 : 62; if (d < r && d > p && p <= (q.d1 ?? 1e9) && v > 2.2 && io.mode === 'sail' && (!regata || c > 6) && this.riposa('voce', 24)) { if (this.riposa('passa' + q.id, 80)) this.dice('urlo', clamp(1.1 - d / (r * 1.6) + .3 * (io.plane || 0), .4, 1), q); else this.fatto.voce = -1e9; } q.d1 = p; q.d0 = d; }
  }

  // ---------- a un'ora qualunque: dal vivo e nel replay ----------
  // dove stava la barca i: x, y, prua e velocita'. Si guarda un quarto di secondo indietro, cosi' c'e' sempre anche il passo dopo
  posa(i, t, o = {}) { const T = this.T, u = clamp((t - H - this.t0) / H, 0, T.length - 1), k = min(Math.floor(u), T.length - 2), f = clamp(u - k, 0, 1), a = T[max(0, k)], b = T[k + 1] || a, j = i * 5; if (!a) { const q = this.barche[i]; return Object.assign(o, { x: q.x, y: q.y, psi: q.psi, v: 0 }); } o.x = a[j] + (b[j] - a[j]) * f; o.y = a[j + 1] + (b[j + 1] - a[j + 1]) * f; o.psi = a[j + 2] + wrap(b[j + 2] - a[j + 2]) * f; const vx = a[j + 3] + (b[j + 3] - a[j + 3]) * f, vy = a[j + 4] + (b[j + 4] - a[j + 4]) * f; o.v = hypot(vx, vy); return o; }
  dove(id, t, o = {}) { const q = this.gruppi[id]; if (!q) return null; if (q.k !== 'riva') return this.posa(id, t, o); o.x = q.x; o.y = q.y; o.v = 0; return o; }
  // quello che e' successo fra due istanti
  fra(a, b, f) { for (let i = this.M.length - 1; i >= 0; i--) { const m = this.M[i]; if (m.t > a && m.t <= b) f(m); else if (m.t < a - 6) break; } }
  // l'animo di un gruppo a un'ora: quanto alza le braccia, quanto batte le mani, quanto saluta
  animo(id, t, o = {}) { o.su = o.batte = o.saluta = 0; for (let i = this.M.length - 1; i >= 0; i--) { const m = this.M[i], e = t - m.t; if (e > 14) break; if (m.q !== id || e < 0) continue; const A = ANIMO[m.che], k = smooth(0, .5, e) * smooth(A.dura, A.dura * .55, e) * m.forza; o.su = max(o.su, k * A.su); o.batte = max(o.batte, k * A.batte); o.saluta = max(o.saluta, k * A.saluta); } return o; }
}
// quanto dura ogni momento e che gesti si fanno
export const ANIMO = { onda: { dura: 5, su: .55, batte: .5, saluta: .3 }, urlo: { dura: 3.5, su: .5, batte: .25, saluta: .9 }, incita: { dura: 4.5, su: .55, batte: .55, saluta: .2 }, ooh: { dura: 3.5, su: .35, batte: 0, saluta: 0 }, bravi: { dura: 5, su: .2, batte: .9, saluta: .1 }, festa: { dura: 11, su: 1, batte: .7, saluta: .5 }, arriva: { dura: 7, su: .5, batte: .9, saluta: .3 }, cortese: { dura: 6, su: .08, batte: 1, saluta: .1 } };
