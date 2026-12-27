// Uno scafo qualsiasi nell'acqua, dalle sue sezioni e basta. Nessun codice grafico, nessun numero di una barca in particolare: le forme stanno nelle schede (js/barche/), le leggi sono qui e sono uguali per tutte.
// Ogni sezione e' un contorno chiuso (carena, falchetta, coperta). A ogni passo si taglia col pelo dell'acqua che ha intorno, comunque sia sbandata, appruata o fra le onde, e da li' viene tutto:
// - Archimede: l'area immersa e il suo centro. Il momento che raddrizza la barca esce da solo, fino a rovesciata: non c'e' nessuna tabella
// - attrito: linea ITTC-57 sul contorno bagnato davvero, piu' un fattore di forma misurato in vasca (Day e altri 2019: 1,032)
// - portanza di planata e risucchio: l'acqua che una sezione deve spostare mentre la barca le corre sopra (von Karman 1929, Wagner 1932, Munk; teoria «2D+t»). Dove la carena si allarga o affonda spinge in su, dove si stringe tira giu'. In avanti costa quanto e' inclinata
// - onda: integrale di Michell (1898) con le sorgenti sul fianco vero invece che in mezzeria. Si calcola una volta per scafo (onda, qui sotto; tools/schede.mjs) e si legge da una tabella
// Fonti, controlli e tarature: docs/BARCA.md
import { clamp, lerp, smooth } from './wind.js';
const G = 9.81, RW = 1000, NU = 1.14e-6; // acqua dolce a 15 gradi

export const LEGGI = {
  forma: .032, // fattore di forma: quanto l'attrito di una carena supera quello di una lastra
  ca: .80, // quanta dell'acqua di mezzo cilindro si muove davvero con una sezione che galleggia
  suc: .55, // dove la carena si stringe l'acqua non la segue fino in fondo: quanta parte del risucchio resta
  cd: .7, cw: .16, // freno di piatto di una sezione che batte sull'acqua; quanta onda fa beccheggiando da ferma, in radici di (g larghezza)
  cy: .8, // freno di traverso di una sezione
  // specchio di poppa immerso: finche' l'acqua lo bagna dietro c'e' un vuoto che tira. Misurato sul Laser appoppato (Day e Nixon 2014): +30% a 4,5 nodi, niente sopra gli 8
  sp: .30, sp0: 4.2, sp1: 6.5,
  // lo specchio che si stacca dall'acqua lascia a pressione d'aria l'ultimo pezzo di carena: quanto galleggiamento perde, e in quanta parte della lunghezza
  secco: .67, coda: .34,
  sbanda: .55, // quanto costa in piu' l'onda a venti gradi di sbandamento
  orza: .037, // quanto una carena sbandata porta la prua al vento
  // La teoria lineare esagera l'onda dove la barca sale sulla propria gobba. Una correzione sola, funzione del numero di Froude, presa dal Laser in vasca e uguale per tutte le barche
  froude: [0, .15, .20, .25, .30, .35, .40, .45, .50, .55, .60, .70, .85, 3], giusta: [.35, .35, .45, .70, .75, .60, .45, .55, .75, .90, .95, 1, 1, 1],
};
const correggi = Fn => { const X = LEGGI.froude, Y = LEGGI.giusta; let i = 0; while (i < X.length - 2 && X[i + 1] < Fn) i++; return lerp(Y[i], Y[i + 1], clamp((Fn - X[i]) / (X[i + 1] - X[i]), 0, 1)); };
export const cfITTC = (U, L) => { const q = Math.log10(Math.max(2e4, U * L / NU)) - 2; return .075 / (q * q); };

// --- la carena, preparata una volta per scheda -------------------------------------------------------------------------------------------
// sezioni: { x0, d, n, p: per ogni fetta [y, z, y, z...] dalla chiglia alla falchetta, mezza barca }. z dal pelo dell'acqua a barca carica
export function carena(sez) {
  const n = sez.n, C = { n, d: sez.d, x: [], P: [], L: [], m: [], k: [], g: [], w: [], p: [], l: [], hS: 0, x0: sez.x0, xp: sez.x0 - sez.d / 2 }; // xp: dov'e' lo specchio
  for (let i = 0; i < n; i++) {
    const q = sez.p[i], h = q.length / 2, P = new Float64Array(q.length * 2), m = h * 2; for (let j = 0; j < h; j++) { P[j * 2] = q[j * 2]; P[j * 2 + 1] = q[j * 2 + 1]; P[(m - 1 - j) * 2] = -q[j * 2]; P[(m - 1 - j) * 2 + 1] = q[j * 2 + 1]; }
    const L = new Float64Array(m); for (let j = 0; j < m; j++) { const a = (j + m - 1) % m; L[j] = j === h ? 0 : Math.hypot(P[j * 2] - P[a * 2], P[j * 2 + 1] - P[a * 2 + 1]); } // lato j: dal punto prima a questo; quello della coperta non fa attrito
    C.x.push(sez.x0 + i * sez.d); C.P.push(P); C.L.push(L); C.m.push(m); C.k.push(q[1]); C.g.push(q[q.length - 1]); C.w.push(Math.max(...q.filter((_, j) => !(j & 1)))); let l = 0; for (let j = 1; j < h; j++) { const y0 = q[j * 2 - 2], z0 = q[j * 2 - 1], y1 = q[j * 2], z1 = q[j * 2 + 1]; if (z0 <= 0) l = Math.max(l, y0); if (z0 <= 0 && z1 > 0) l = Math.max(l, lerp(y0, y1, -z0 / (z1 - z0))); } C.l.push(l);
  }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); C.p.push((C.k[b] - C.k[a]) / ((b - a) * sez.d)); } return C;
}

// Una sezione tagliata dal pelo dell'acqua: sotto sta dove ny y + nz z < D. In R: a area, y z centro, g contorno bagnato, b larghezza al pelo, t suo centro lungo il pelo, f quanto e' profonda
const R = { a: 0, y: 0, z: 0, g: 0, b: 0, t: 0, f: 0 };
export function taglia(P, L, m, ny, nz, D) {
  const oy = ny * D, oz = nz * D; let a = 0, sy = 0, sz = 0, g = 0, t0 = 1e9, t1 = -1e9, f = 0, y0 = P[2 * m - 2], z0 = P[2 * m - 1], s0 = ny * y0 + nz * z0 - D;
  for (let i = 0; i < m; i++) {
    const y1 = P[2 * i], z1 = P[2 * i + 1], s1 = ny * y1 + nz * z1 - D;
    if (s0 < 0 || s1 < 0) {
      let ya = y0, za = z0, yb = y1, zb = z1, q = 1; if (s0 >= 0) { const t = s0 / (s0 - s1), e = (ya = y0 + (y1 - y0) * t, za = z0 + (z1 - z0) * t, ya * nz - za * ny); q = 1 - t; if (e < t0) t0 = e; if (e > t1) t1 = e; } else if (s1 >= 0) { const t = s0 / (s0 - s1), e = (yb = y0 + (y1 - y0) * t, zb = z0 + (z1 - z0) * t, yb * nz - zb * ny); q = t; if (e < t0) t0 = e; if (e > t1) t1 = e; }
      const c = ((ya - oy) * (zb - oz) - (yb - oy) * (za - oz)) * .5; a += c; sy += c * (oy + ya + yb); sz += c * (oz + za + zb); g += L[i] * q; if (-s1 > f) f = -s1; }
    y0 = y1; z0 = z1; s0 = s1; }
  R.a = a; if (a > 1e-9) { R.y = sy / (3 * a); R.z = sz / (3 * a); } else R.y = R.z = R.a = 0; R.g = g; R.b = t1 > t0 ? t1 - t0 : 0; R.t = t1 > t0 ? (t0 + t1) / 2 : 0; R.f = f; return R;
}
// Archimede ad acqua piatta: metri cubi, centro, e momento attorno all'origine (N m, positivo se spinge a dritta giu'), per qualsiasi quota, assetto e sbandamento
export function archimede(C, quota, assetto, fi, o = {}) { const s = Math.sin(assetto), cf = Math.cos(fi), sf = Math.sin(fi); let V = 0, X = 0, K = 0, S = 0, A = 0; for (let i = 0; i < C.n; i++) { const r = taglia(C.P[i], C.L[i], C.m[i], -sf, cf, -(quota + C.x[i] * s)), v = r.a * C.d; V += v; X += v * C.x[i]; K -= v * (r.y * cf + r.z * sf); S += r.g * C.d; A += r.b * C.d; } o.V = V; o.x = V ? X / V : 0; o.K = K * RW * G; o.S = S; o.A = A; return o; }
// a che quota e assetto galleggia con m chili, col peso a xg metri dal mezzo, tenuta a quello sbandamento
export function riposo(C, m, xg, fi = 0, o = {}) { let h = -.02, t = 0; for (let g = 0; g < 60; g++) { const q = archimede(C, h, t, fi, o), V = q.V, e1 = V * RW - m, e2 = V * RW * q.x - m * xg; if (Math.abs(e1) < .01 && Math.abs(e2) < .01) break; const d = 1e-4, a = archimede(C, h + d, t, fi, {}), b = archimede(C, h, t + d, fi, {}), j11 = (a.V - V) * RW / d, j12 = (b.V - V) * RW / d, j21 = (a.V * a.x - V * q.x) * RW / d, j22 = (b.V * b.x - V * q.x) * RW / d, D = j11 * j22 - j12 * j21; if (!D) break; h -= clamp((e1 * j22 - e2 * j12) / D, -.05, .05); t -= clamp((j11 * e2 - j21 * e1) / D, -.05, .05); } o.quota = h; o.assetto = t; return o; }

// --- resistenza d'onda ------------------------------------------------------------------------------------------------------------------
// Michell: la carena e' una fila di sorgenti che spostano l'acqua di quanto cambia la sezione, e ogni direzione d'onda le somma con la loro fase. Qui le sorgenti stanno sul fianco vero, a y di qua e di la': una carena larga e piatta fa molta meno onda obliqua di quanto direbbe la nave sottile.
// f[i][j]: mezza larghezza alla stazione i, quota j sotto il pelo; dx, dz passi. Newton
export function onda(f, dx, dz, U, N = 120) {
  const nx = f.length - 1, nz = f[0].length, k = G / (U * U), q = Math.PI / 2 / N, e = new Float64Array(nz); let s = 0;
  for (let a = 0; a < N; a++) {
    const L = 1 / Math.cos((a + .5) * q), ky = k * L * Math.sqrt(L * L - 1); if (k * L * L * dz * .5 > 30) continue; for (let j = 0; j < nz; j++) e[j] = Math.exp(-k * L * L * (j + .5) * dz) * dz;
    const P = (u, v) => (ky < 1e-6 || Math.abs(v - u) < 1e-9 ? (v - u) * Math.cos(ky * (u + v) / 2) : (Math.sin(ky * v) - Math.sin(ky * u)) / ky); let I = 0, J = 0;
    for (let i = -1; i <= nx; i++) { let d = 0; for (let j = 0; j < nz; j++) d += P(i < 0 ? 0 : f[i][j], i === nx ? 0 : f[i + 1][j]) * e[j]; const x = clamp(i + .5, 0, nx) * dx * k * L; I += d * Math.cos(x); J += d * Math.sin(x); } s += (I * I + J * J) * L ** 3 * q; }
  return 4 * RW * G * G / (Math.PI * U * U) * s;
}

// --- le forze a questo istante ---------------------------------------------------------------------------------------------------------------
// b: la barca (posizione, assetto, velocita', b.A e b.mo l'acqua sotto ogni fetta: vedi Waves.fila). H: { C carena, T tabella dell'onda, L lunghezza, m0 chili di progetto, ponte, fra }. O: dove si scrive.
// X avanti e Y a dritta (acqua inclinata e frangenti), Z in su, M beccheggio (prua su), K rollio, N imbardata, D freno; a0 a1 a2 acqua che si muove su e giu' con lo scafo; ay quella di traverso
const Fe = new Float64Array(40), Ge = new Float64Array(40), mz = new Float64Array(40), my = new Float64Array(40), Vz = new Float64Array(40), Vy = new Float64Array(40), Rb = new Float64Array(40 * 8);
export function forze(b, H, O) {
  const { C } = H, n = C.n, d = C.d, A = b.A, E = b.mo, Q = LEGGI, wl = b.wl, st = Math.sin(b.pitch), cf = Math.cos(b.phi), sf = Math.sin(b.phi), z0 = b.heave, zv = b.heaveV, tv = b.pitchV, u = b.u, mid = n >> 1;
  let X = 0, Y = 0, Z = 0, M = 0, K = 0, N = 0, D = 0, S = 0, B = 0, a0 = 0, a1 = 0, a2 = 0, ay = 0, sm = 0, uo = 0, vo = 0, so = 0, ss = 0, Sf = 0, Zd = 0, Kf = 0, Vf = 0, xa = 1e9, xb = -1e9;
  for (let i = 0; i < n; i++) {
    const k = i * 8, hy = A[k + 2], q = Math.sqrt(1 + hy * hy), zc = z0 + C.x[i] * st, r = taglia(C.P[i], C.L[i], C.m[i], -(sf + hy * cf) / q, (cf - hy * sf) / q, (A[k] - zc) / q), j = i * 8;
    Rb[j] = r.a; Rb[j + 1] = r.y * cf + r.z * sf; Rb[j + 2] = r.g; Rb[j + 3] = r.b; Rb[j + 4] = r.t; Rb[j + 5] = r.f; Rb[j + 6] = r.z * cf - r.y * sf; const ur = u - A[k + 3], h = r.b / 2;
    // mezzo cilindro d'acqua largo come la sezione al pelo, e di traverso profondo quanto pesca. Una sezione tutta sotto non ha pelo: resta l'acqua che ha intorno
    const g = r.b > 0 ? h : r.a > 0 ? C.w[i] : 0; mz[i] = RW * Math.PI / 2 * g * g * Q.ca; my[i] = RW * Math.PI / 2 * r.f * r.f * Q.ca; Vz[i] = ur * (st + C.p[i]) + A[k + 5] - zv - C.x[i] * tv; Vy[i] = A[k + 4] - b.v - C.x[i] * b.r;
    if (r.a > 0) { xa = Math.min(xa, C.x[i]); xb = Math.max(xb, C.x[i]); const w = r.b * d; sm += w; uo += w * A[k + 3]; vo += w * A[k + 4]; so += w * C.x[i] * A[k + 4]; ss += w * hy; } }
  if (sm > 0) { uo /= sm; vo /= sm; so /= sm; ss /= sm; } const ua = u - uo, au = Math.abs(ua), Lw = xb >= xa ? xb - xa + d : .3; O.uo = uo; O.vo = vo; O.ss = ss;
  // l'acqua che entra e che esce da ogni fetta mentre la barca corre: la differenza e' la spinta. In coda, allo specchio, se ne va con quello che le resta
  Fe[0] = mz[0] * Vz[0]; Ge[0] = my[0] * Vy[0]; for (let i = 1; i < n; i++) { Fe[i] = (mz[i - 1] * Vz[i - 1] + mz[i] * Vz[i]) / 2; Ge[i] = (my[i - 1] * Vy[i - 1] + my[i] * Vy[i]) / 2; } Fe[n] = Ge[n] = 0;
  // specchio: quanto e' immerso, e se l'acqua lo bagna ancora
  const aT = Math.max(0, Rb[0] * 1.5 - Rb[8] * .5), fT = Math.max(0, Rb[5] * 1.5 - Rb[13] * .5), FT = au / Math.sqrt(G * Math.max(.004, fT)), stacca = smooth(1.5, 3.2, FT);
  for (let i = 0; i < n; i++) {
    const k = i * 8, a = Rb[k]; if (a <= 0) continue; const x = C.x[i], bw = Rb[k + 3], V = Vz[i], ur = u - A[k + 3], dist = x - C.xp, incl = st + C.p[i];
    let F = RW * G * a * d * (1 - Q.secco * stacca * Math.max(0, 1 - dist / (Q.coda * (H.L)))); const fr = E[i * 4 + 1];
    if (fr > 0) { // il frangente: un muro di acqua e aria che corre alla velocita' dell'onda
      const W = H.fra, vx = A[k + 3] - u, vy = A[k + 4] - b.v - (x - O.xg) * b.r, v = Math.hypot(vx, vy), fx = W.x * fr * v * vx / n, fy = W.y * fr * v * vy / n; X += fx; Y += fy; N += fy * (x - O.xg); Kf += fy * W.z; Vf += fr * v / n; F *= 1 - W.aria * fr; }
    let L = ur * (Fe[i] - Fe[i + 1]); if (L < 0) L *= Q.suc; L += RW * bw * d * V * (.5 * Q.cd * Math.abs(V) + Q.cw * Math.sqrt(G * bw)); let T = F + L; if (T < 0) { T = 0; L = -F; } // l'acqua non tira giu' piu' di quanto regge
    D += L * incl; Zd += L; X -= F * A[k + 1]; const yi = -T * A[k + 2]; Y += yi; N += yi * (x - O.xg);
    // di traverso: portanza di una carena bassa e lunga, piu' il freno
    let y = ur * (Ge[i] - Ge[i + 1]); if (y * Vy[i] < 0) y *= Q.suc; y += .5 * RW * Q.cy * Rb[k + 5] * d * Vy[i] * Math.abs(Vy[i]) * (1 - .6 * Math.min(1, fr)); Y += y; N += y * (x - O.xg); K += y * (Rb[k + 6] - .3 * Rb[k + 5]);
    if (i > mid) { const o = A[k] - (z0 + x * st + C.g[i] * cf); if (o > 0) { const w = Math.min(o, .35), t = .5 * RW * ur * Math.abs(ur) * H.ponte * 2 * C.w[i] * w; D += t; T -= t * .35; } } // la prua sotto: l'acqua batte sulla coperta, frena e tiene giu'
    Z += T; M += T * x; B += F; K -= F * Rb[k + 1] + L * (Rb[k + 4] * .5 + Rb[k + 1] * .5); S += Rb[k + 2] * d; Sf += Rb[k + 2] * d * ur * Math.abs(ur);
    const m = mz[i] * d; a0 += m; a1 += m * x; a2 += m * x * x; ay += my[i] * d; const t = m * (ur * tv + u * A[k + 6] + A[k + 7]); Z += t; M += t * x; }
  // attrito, specchio, onda
  const Cf = cfITTC(au, .7 * Lw) * (1 + Q.forma), Rf = .5 * RW * Cf * Sf, Rs = (.5 * RW * au * au * aT * Q.sp * (1 - smooth(Q.sp0, Q.sp1, FT)) + RW * G * aT * fT * .45 * stacca) * Math.sign(ua), Fn = au / Math.sqrt(G * H.L), h = Math.abs(b.sb) * 180 / Math.PI / 20;
  const W = H.T, j = clamp((au - W.u0) / W.du, 0, W.r.length - 1.001), i = Math.floor(j), q = j - i, p = lerp(W.p[i], W.p[i + 1], q), peso = clamp(O.gal ?? B / (H.m0 * G), 0, 2), Rw = au < .05 ? 0 : lerp(W.r[i], W.r[i + 1], q) * smooth(0, W.u0, au) * correggi(Fn) * Math.pow(peso, p) * (1 + Q.sbanda * h * h * smooth(4, 14, h * 20)) * Math.sign(ua);
  O.X = X; O.Y = Y; O.Z = Z; O.M = M; O.K = K + Kf; O.N = N; O.D = D + Rs; O.Rf = Rf; O.Rw = Rw; O.R = D + Rs + Rf + Rw; O.S = S; O.B = B; O.Zd = Zd; O.a0 = a0; O.a1 = a1; O.a2 = a2; O.ay = ay; O.Lw = Lw; O.Fn = Fn; O.ro = so / Math.max(.2, Lw * Lw / 12); O.frV = Vf; return O;
}
