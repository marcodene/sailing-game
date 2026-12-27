// Le vele si parlano. Ogni vela che tira piega l'aria anche per le altre. Il fiocco fa arrivare alla randa, dietro, un vento piu' da prua, e sopra la sua penna un filo piu' da poppa. La randa da' al fiocco un vento piu' largo e piu' forte.
// Il gennaker chiude il vento a tutte e due e lo rallenta. Qui si calcola quanto, a ogni altezza, dalle circolazioni che le vele hanno in quel momento: niente angoli buoni decisi prima.
// Ogni striscia e' due o tre vortici legati con le loro code sottovento, e la loro immagine sotto l'acqua. Assi: x prua, y a dritta, z lungo l'albero (dentro i conti y rovesciata). Nessun codice grafico. Il conto fine, con tutto il campo, sta in flusso.js: serve per vedere l'aria e per controllare questo
import { S29 } from './barche/29er.js';
const PI4 = 4 * Math.PI;
// u, w: dove stanno i vortici lungo la corda e quanta circolazione portano. I bordi delle strisce (z) li dice la scheda della barca
const CORDA = { main: { u: [.15, .58], w: [.45, .55] }, jib: { u: [.15, .58], w: [.45, .55] }, gen: { u: [.10, .40, .75], w: [.30, .40, .30] } }, DOVE = { main: 'randa', jib: 'fiocco', gen: 'gennaker' };
const NOMI = ['main', 'jib', 'gen'], V = new Float64Array(3), RC2 = .30 * .30, RT2 = .40 * .40, SP = 2 * .35; // SP: due volte la quota dello specchio. Sotto le vele ci sono la coperta e poi l'acqua: l'aria non le attraversa, e per lei il piano sta poco sopra il pelo

// velocita' in (x y z) di un tratto verticale o quasi da a a b con circolazione G, sommata in V. Il raggio di nucleo tiene buono il conto quando una vela passa vicinissima all'altra
function tratto(ax, ay, az, bx, by, bz, G, x, y, z) {
  const px = x - ax, py = y - ay, pz = z - az, qx = x - bx, qy = y - by, qz = z - bz, cx = py * qz - pz * qy, cy = pz * qx - px * qz, cz = px * qy - py * qx, lx = bx - ax, ly = by - ay, lz = bz - az, l2 = lx * lx + ly * ly + lz * lz, c2 = cx * cx + cy * cy + cz * cz + RC2 * l2, ra = Math.sqrt(px * px + py * py + pz * pz) + 1e-6, rb = Math.sqrt(qx * qx + qy * qy + qz * qz) + 1e-6, k = G / PI4 / c2 * (lx * (px / ra - qx / rb) + ly * (py / ra - qy / rb) + lz * (pz / ra - qz / rb)); V[0] += cx * k; V[1] += cy * k;
}
function coda(ax, ay, az, dx, dy, G, x, y, z) { const px = x - ax, py = y - ay, pz = z - az, r = Math.sqrt(px * px + py * py + pz * pz) + 1e-6, d = px * dx + py * dy, k = G / PI4 * (1 + d / r) / (Math.max(0, r * r - d * d) + RT2); V[0] += dy * pz * k; V[1] -= dx * pz * k; } // la coda va via col vento, in piano: d x p

// S: { main: [{x, y0, ang, c}...] ...} -> vedi Influssi.calcola
// una vela com'e' adesso: x inferitura, S strisce della fisica (z, c), T quello che la fisica sa di ogni striscia (ang, G)
export const vela = (x, S, T) => { const N = S.length, seg = z => { let i = 0; while (i < N - 2 && S[i + 1].z < z) i++; return i; }; return { x, z: S.map(s => s.z), c: z => { const i = seg(z), a = S[i], b = S[i + 1]; return Math.max(.12, a.c + (b.c - a.c) * (z - a.z) / (b.z - a.z)); }, ang: z => { const i = seg(z), a = S[i], b = S[i + 1], q = (z - a.z) / (b.z - a.z), u = T[i].ang || 0; return u + ((T[i + 1].ang || 0) - u) * (q < -.4 ? -.4 : q > 1.4 ? 1.4 : q); } }; };
export class Influssi {
  constructor(scheda = S29) { this.o = {}; this.n = {}; this.P = {}; this.R = {}; for (const k of NOMI) { const n = this.n[k] = scheda[k]?.length || 0; this.o[k] = new Float64Array(n * 4); this.R[k] = { z: n ? scheda[DOVE[k]].bordi : [], u: CORDA[k].u, w: CORDA[k].w }; this.P[k] = new Float64Array(this.R[k].z.length * CORDA[k].u.length * 2); } this.zero(); }
  zero() { for (const k of NOMI) this.o[k].fill(0); }
  // geo[k]: { x(z), ang(z), c(z) } o niente se la vela non c'e'; G[k]: circolazione di ogni striscia (m2/s, segno della fisica); ex, ey: da che parte va il vento apparente, a dritta positivo
  // risultato: o[k][i * 4 ..] = velocita' in piu' (avanti, a dritta) a tre quarti di corda, dove si decide l'angolo, e a un quarto, dove nasce la spinta
  calcola(geo, G, ex, ey) {
    for (const k of NOMI) { const g = geo[k]; if (!g) continue; const R = this.R[k], P = this.P[k], n = R.u.length, xe = g.xe || (g.xe = R.z.map(g.x)); for (let e = 0; e < R.z.length; e++) { const z = R.z[e], a = g.ang(z), c = g.c(z), x = xe[e], ca = Math.cos(a) * c, sa = Math.sin(a) * c; for (let j = 0; j < n; j++) { P[(e * n + j) * 2] = x - ca * R.u[j]; P[(e * n + j) * 2 + 1] = -sa * R.u[j]; } } }
    for (const k of NOMI) { const o = this.o[k], g = geo[k]; if (!g) { o.fill(0); continue; } const N = this.n[k], xs = g.xs || (g.xs = g.z.map(g.x)); for (let i = 0; i < N; i++) { const z = g.z[i], a = g.ang(z), c = g.c(z); for (let q = 0; q < 2; q++) { const u = q ? .25 : .75, x = xs[i] - Math.cos(a) * c * u, y = -Math.sin(a) * c * u; V[0] = V[1] = 0; for (const h of NOMI) if (h !== k && geo[h]) this.somma(h, G[h], ex, -ey, x, y, z); o[i * 4 + q * 2] = V[0]; o[i * 4 + q * 2 + 1] = -V[1]; } } }
    return this.o;
  }
  somma(h, G, ex, ey, x, y, z) {
    const R = this.R[h], P = this.P[h], n = R.u.length, ns = R.z.length - 1; for (let s = 0; s < ns; s++) { const g = -G[s]; if (Math.abs(g) < .02) continue; const z0 = R.z[s], z1 = R.z[s + 1]; for (let j = 0; j < n; j++) { const f = g * R.w[j], a = (s * n + j) * 2, b = ((s + 1) * n + j) * 2, ax = P[a], ay = P[a + 1], bx = P[b], by = P[b + 1];
      tratto(ax, ay, z0, bx, by, z1, f, x, y, z); coda(bx, by, z1, ex, ey, f, x, y, z); coda(ax, ay, z0, ex, ey, -f, x, y, z);
      tratto(bx, by, SP - z1, ax, ay, SP - z0, f, x, y, z); coda(bx, by, SP - z1, ex, ey, -f, x, y, z); coda(ax, ay, SP - z0, ex, ey, f, x, y, z); } } // l'immagine nello specchio
  }
}
