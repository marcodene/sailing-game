// L'aria attorno alle vele: dove si piega, dove corre (bassa pressione) e dove rallenta (alta pressione).
// Ogni vela e' un reticolo di vortici legati, con le code che se ne vanno sottovento. Prima si trova la soluzione in cui l'aria non attraversa nessuna tela: da qui escono da soli l'aria che gira prima di arrivare all'albero,
// il fiocco che la riceve gia' girata dalla randa, il canale fra le due vele dove rallenta. Poi ogni fetta si riporta alla portanza che la fisica del gioco sta usando in quel momento: una vela che stalla o sbatte piega meno aria.
// Assi: x prua, y a dritta, z lungo l'albero. Dentro i conti y e' rovesciata, perche' servono assi destrorsi. Nessun codice grafico.
import { S29 } from './barche/29er.js';
import { clamp, lerp, smooth } from './wind.js';
const PI4 = 4 * Math.PI, RA = 1.225;
// bordi delle fette in quota, quanti vortici lungo la corda, freccia del profilo (parti di corda, in basso e in alto), dove sta il grasso
// le vele di una classe di barca: le fette sono le strisce della sua scheda
const fatte = new WeakMap(), veleDi = S => { let V = fatte.get(S); if (!V) fatte.set(S, V = { main: { z: S.randa.bordi, n: 5, s: S.main, x: S.alb, f: [.12, .085] }, jib: { z: S.fiocco.bordi, n: 4, s: S.jib, x: S.str, f: [.11, .09] }, gen: { z: S.gennaker.bordi, n: 6, s: S.gen, x: S.gx, f: [.21, .19] } }); return V; };
const VELE = veleDi(S29); // quelle del 29er, per le prove
const corda = (S, z) => { const L = S.s; let i = 0; while (i < L.length - 2 && L[i + 1].z < z) i++; const a = L[i], b = L[i + 1]; return Math.max(.12, a.c + (b.c - a.c) * (z - a.z) / (b.z - a.z)); };
const grasso = u => 4 * u * (1 - u) * (1.25 - .5 * u); // profilo con la pancia un po' avanti, 1 nel punto piu' fondo

export class Flusso {
  constructor() { this.P = S29; this.VELE = veleDi(S29); this.v = [0, 0, 0]; this.nz = 0; this.seg = new Float64Array(0); this.cod = new Float64Array(0); this.att = {}; this.o = [0, 0]; }
  // vento che arriva alla quota z, senza vele: [avanti, a dritta, in su lungo l'albero]
  libero(z, o) { const g = Math.pow(Math.max(z, .25) / 3, .11), W = this.W; o[0] = W.x * g - W.u; const h = W.y * g - W.v; o[1] = h * W.c; o[2] = h * W.s; return o; }
  // un punto della tela: k vela, z quota, u parte di corda dall'inferitura
  punto(k, z, u, o) { const S = this.VELE[k], A = this.att[k], a = A.ang(z), c = corda(S, z), n = c * lerp(S.f[0], S.f[1], clamp((z - 1) / 4, 0, 1)) * grasso(u) * A.lato, ca = Math.cos(a), sa = Math.sin(a); o[0] = S.x(z) - ca * c * u + sa * n; o[1] = sa * c * u + ca * n; o[2] = z; return o; }
  // Legge la barca e trova i vortici. solo: usa soltanto queste vele (per le prove); ideale: non riportare alla portanza del gioco
  aggiorna(b, o = {}) { this.n = (this.n || 0) + 1; const P = this.P = b.scheda || S29, VELE = this.VELE = veleDi(P);
    const w = b.w, W = this.W = { x: -w.tws * Math.cos(b.TWA), y: -w.tws * Math.sin(b.TWA), u: b.u, v: b.v, c: Math.cos(b.phi), s: Math.sin(b.phi) }, T = b.tt, att = this.att = {}; this.b = b;
    const lin = (L, k) => z => { let i = 0; while (i < L.length - 2 && P[k][i + 1].z < z) i++; const a = P[k][i].z, d = P[k][i + 1].z; return L[i] + (L[i + 1] - L[i]) * clamp((z - a) / (d - a), -.4, 1.4); };
    const usa = k => !o.solo || o.solo.includes(k), G = k => T[k].map(t => t.G || 0), lato = (k, r) => { const g = T[k].reduce((a, t) => a + Math.sin((t.vento || 0) - (t.ang || 0)) * (t.V || 0) ** 2, 0); return Math.abs(g) > .05 ? Math.sign(g) : r; }; // da che parte e' gonfia: dove preme l'aria, come nella vela disegnata (forma.js). In poppa la circolazione e' quasi zero e il suo segno balla
    if (usa('main') && !b.dn.albero) att.main = { ang: lin(T.main.map(t => t.ang || 0), 'main'), G: G('main'), lato: 0, st: T.main.map(t => t.st), lu: T.main.map(t => t.lu), ef: b.dn.eff.main }; if (usa('jib') && !b.dn.albero) att.jib = { ang: lin(T.jib.map(t => t.ang || 0), 'jib'), G: G('jib'), lato: 0, st: T.jib.map(t => t.st), lu: T.jib.map(t => t.lu), ef: b.dn.eff.jib };
    if (usa('gen') && b.hoist > .7 && !b.dn.albero) att.gen = { ang: lin(T.gen.map(t => t.ang || 0), 'gen'), G: G('gen'), lato: 0, st: T.gen.map(t => t.st), lu: T.gen.map(t => t.lu), ef: b.dn.eff.gen };
    for (const k in att) att[k].lato = lato(k, Math.sign(att[k].ang(2)) || 1);
    // reticolo: nodi sui bordi delle fette, alla posizione dei vortici e in balumina
    const nomi = Object.keys(att), F = []; let N = 0; const p = [0, 0, 0], U = [0, 0, 0]; for (const k of nomi) { const S = VELE[k], ns = S.z.length - 1, n = S.n, nodi = []; for (let e = 0; e <= ns; e++) { const r = []; for (let j = 0; j <= n; j++) { this.punto(k, S.z[e], j < n ? (j + .25) / n : 1, p); r.push([p[0], -p[1], p[2]]); } this.libero(S.z[e], U); const m = Math.hypot(U[0], U[1], U[2]) || 1; r.d = [U[0] / m, -U[1] / m, U[2] / m]; nodi.push(r); } F.push({ k, S, ns, n, nodi, i0: N }); N += ns * n; }
    this.F = F; if (!N) { this.cose(); return this; }
    // condizione: a tre quarti di ogni pannello l'aria non attraversa la tela
    const A = new Float64Array(N * (N + 1)), M = N + 1, q = [0, 0, 0], v = this.v; let r = 0; for (const f of F) for (let s = 0; s < f.ns; s++) for (let j = 0; j < f.n; j++, r++) {
      const z = (f.S.z[s] + f.S.z[s + 1]) / 2, u = (j + .75) / f.n; this.punto(f.k, z, u - .02, p); this.punto(f.k, z, u + .02, q); let tx = q[0] - p[0], ty = -(q[1] - p[1]); const m = Math.hypot(tx, ty); tx /= m; ty /= m; const nx = -ty, ny = tx, X = (p[0] + q[0]) / 2, Y = -(p[1] + q[1]) / 2; let c = 0;
      for (const g of F) for (let a = 0; a < g.ns; a++) for (let i = 0; i < g.n; i++, c++) { v[0] = v[1] = v[2] = 0; const L = g.nodi[a], H = g.nodi[a + 1]; tratto(L[i], H[i], 1, X, Y, z, v, .02); tratto(H[i], H[i + 1], 1, X, Y, z, v, .02); tratto(L[i + 1], L[i], 1, X, Y, z, v, .02); if (i < g.n - 1) tratto(H[i + 1], L[i + 1], 1, X, Y, z, v, .02); else { coda(H[i + 1], H.d, 1, X, Y, z, v, .02); coda(L[i + 1], L.d, -1, X, Y, z, v, .02); } A[r * M + c] = v[0] * nx + v[1] * ny; }
      this.libero(z, U); A[r * M + N] = -(U[0] * nx - U[1] * ny); }
    const g = risolvi(A, N); this.ideali = {}; this.scala = {};
    for (const f of F) { const I = [], K = []; for (let s = 0; s < f.ns; s++) { const t = g[f.i0 + s * f.n + f.n - 1], G = -att[f.k].G[s]; I.push(t); let k = o.ideale ? 1 : Math.abs(t) < .05 ? 0 : clamp(G / t, 0, 1.6); K.push(k); for (let j = 0; j < f.n; j++) g[f.i0 + s * f.n + j] *= k; } this.ideali[f.k] = I; this.scala[f.k] = K; }
    this.g = g; this.cose(); return this;
  }
  // tratti di vortice pronti per il calcolo veloce: [ax ay az bx by bz forza raggio] e code [ax ay az dx dy dz forza raggio]
  cose() {
    const S = [], C = [], g = this.g; for (const f of this.F) { const { ns, n, nodi, i0 } = f, G = (s, j) => (s < 0 || s >= ns || j < 0 ? 0 : g[i0 + s * n + j]); for (let s = 0; s < ns; s++) for (let j = 0; j < n; j++) { const k = G(s, j) - G(s, j - 1); S.push(...nodi[s][j], ...nodi[s + 1][j], k, .16 * corda(f.S, (f.S.z[s] + f.S.z[s + 1]) / 2) / Math.sqrt(n) + .04); }
      for (let e = 0; e <= ns; e++) { for (let j = 0; j < n; j++) { const k = G(e - 1, j) - G(e, j); if (Math.abs(k) > 1e-4) S.push(...nodi[e][j], ...nodi[e][j + 1], k, .22); } const k = G(e - 1, n - 1) - G(e, n - 1); if (Math.abs(k) > 1e-4) C.push(...nodi[e][n], ...nodi[e].d, k, .40); } }
    this.seg = Float64Array.from(S); this.cod = Float64Array.from(C);
  }
  // velocita' dell'aria in un punto, assi della barca
  vel(x, y, z, o) {
    const v = this.v, S = this.seg, C = this.cod, Y = -y; v[0] = v[1] = v[2] = 0; for (let i = 0; i < S.length; i += 8) { const ax = x - S[i], ay = Y - S[i + 1], az = z - S[i + 2], bx = x - S[i + 3], by = Y - S[i + 4], bz = z - S[i + 5], cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, lx = S[i + 3] - S[i], ly = S[i + 4] - S[i + 1], lz = S[i + 5] - S[i + 2], l2 = lx * lx + ly * ly + lz * lz, c2 = cx * cx + cy * cy + cz * cz + S[i + 7] * S[i + 7] * l2, ra = Math.sqrt(ax * ax + ay * ay + az * az) + 1e-6, rb = Math.sqrt(bx * bx + by * by + bz * bz) + 1e-6, k = S[i + 6] / PI4 / c2 * (lx * (ax / ra - bx / rb) + ly * (ay / ra - by / rb) + lz * (az / ra - bz / rb)); v[0] += cx * k; v[1] += cy * k; v[2] += cz * k; }
    for (let i = 0; i < C.length; i += 8) { const ax = x - C[i], ay = Y - C[i + 1], az = z - C[i + 2], dx = C[i + 3], dy = C[i + 4], dz = C[i + 5], r = Math.sqrt(ax * ax + ay * ay + az * az) + 1e-6, d = ax * dx + ay * dy + az * dz, cx = dy * az - dz * ay, cy = dz * ax - dx * az, cz = dx * ay - dy * ax, h2 = Math.max(0, r * r - d * d), k = C[i + 6] / PI4 * (1 + d / r) / (h2 + C[i + 7] * C[i + 7]); v[0] += cx * k; v[1] += cy * k; v[2] += cz * k; }
    const u = this.libero(z, o), giu = smooth(0, 1.1, z); o[0] = u[0] + v[0]; o[1] = u[1] - v[1]; o[2] = (u[2] + v[2]) * giu; return o; // sull'acqua l'aria non puo' scendere
  }
  // Pressione sulle due facce di una vela, in griglia: o[(j * nu + i) * 2] sottovento, +1 sopravvento, come coefficiente (sotto zero = risucchio). v: parte di altezza della vela disegnata, da z0 a z1
  pressione(k, nu, nv, z0, z1, o) {
    const A = this.att[k], p = this.pp ||= [0, 0, 0], q = this.qq ||= [0, 0, 0], u0 = this.uu ||= [0, 0, 0]; if (!A) { o.fill(0); return o; } for (let j = 0; j < nv; j++) { const z = lerp(z0, z1, (j + .5) / nv), a = A.ang(z), d = Math.min(.16, .11 * corda(this.VELE[k], z) + .02), sa = Math.sin(a) * A.lato * d, ca = Math.cos(a) * A.lato * d; this.libero(z, u0); const V2 = u0[0] ** 2 + u0[1] ** 2 + u0[2] ** 2 + .01; for (let i = 0; i < nu; i++) { this.punto(k, z, (i + .5) / nu, p); for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; this.vel(p[0] + sa * g, p[1] + ca * g, z, q); o[(j * nu + i) * 2 + s] = clamp(1 - (q[0] ** 2 + q[1] ** 2 + q[2] ** 2) / V2, -2.5, 1); } } } return o; }
  // dove sta un punto rispetto a una vela, in pianta: o[0] parte di corda, o[1] metri dalla tela (positivi verso dritta della vela)
  rispetto(k, x, y, z, o) { const S = this.VELE[k], A = this.att[k], a = A.ang(z), c = corda(S, z), dx = x - S.x(z), ca = Math.cos(a), sa = Math.sin(a), u = (-dx * ca + y * sa) / c, n = dx * sa + y * ca; o[0] = u; o[1] = n - (u > 0 && u < 1 ? c * lerp(S.f[0], S.f[1], clamp((z - 1) / 4, 0, 1)) * grasso(u) * A.lato : 0); return o; }
}
// Biot e Savart: un tratto di vortice da a a b, forza G, visto dal punto x y z
function tratto(a, b, G, x, y, z, v, rc) { const ax = x - a[0], ay = y - a[1], az = z - a[2], bx = x - b[0], by = y - b[1], bz = z - b[2], cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, lx = b[0] - a[0], ly = b[1] - a[1], lz = b[2] - a[2], l2 = lx * lx + ly * ly + lz * lz, c2 = cx * cx + cy * cy + cz * cz + rc * rc * l2, ra = Math.hypot(ax, ay, az) + 1e-9, rb = Math.hypot(bx, by, bz) + 1e-9, k = G / PI4 / c2 * (lx * (ax / ra - bx / rb) + ly * (ay / ra - by / rb) + lz * (az / ra - bz / rb)); v[0] += cx * k; v[1] += cy * k; v[2] += cz * k; }
// la coda: parte da a e va all'infinito lungo d
function coda(a, d, G, x, y, z, v, rc) { const ax = x - a[0], ay = y - a[1], az = z - a[2], r = Math.hypot(ax, ay, az) + 1e-9, q = ax * d[0] + ay * d[1] + az * d[2], cx = d[1] * az - d[2] * ay, cy = d[2] * ax - d[0] * az, cz = d[0] * ay - d[1] * ax, k = G / PI4 * (1 + q / r) / (Math.max(0, r * r - q * q) + rc * rc); v[0] += cx * k; v[1] += cy * k; v[2] += cz * k; }
function risolvi(A, N) { // eliminazione di Gauss con scelta del perno
  const M = N + 1; for (let i = 0; i < N; i++) { let p = i; for (let r = i + 1; r < N; r++) if (Math.abs(A[r * M + i]) > Math.abs(A[p * M + i])) p = r; if (p !== i) for (let c = i; c < M; c++) { const t = A[i * M + c]; A[i * M + c] = A[p * M + c]; A[p * M + c] = t; } const d = A[i * M + i] || 1e-9; for (let r = i + 1; r < N; r++) { const f = A[r * M + i] / d; if (f) for (let c = i; c < M; c++) A[r * M + c] -= f * A[i * M + c]; } }
  const x = new Float64Array(N); for (let i = N - 1; i >= 0; i--) { let s = A[i * M + N]; for (let c = i + 1; c < N; c++) s -= A[i * M + c] * x[c]; x[i] = s / (A[i * M + i] || 1e-9); } return x;
}
export { VELE };
