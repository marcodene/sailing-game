// Chi decide un contatto fra barche guidate da computer diversi: l'arbitro, con le due posizioni prese allo STESSO istante della regata.
// Nessuna fisica e nessuna grafica: gira nel servitore (Node o Cloudflare) e, se serve, nel browser di chi ha creato la partita.
const F = [[2.30, 0], [1.25, .46], [.35, .84], [-1.90, .885], [-2.15, .60], [-2.15, -.60], [-1.90, -.885], [.35, -.84], [1.25, -.46]]; // contorno dello scafo visto dall'alto, m
export const contorno = (p, g = 0) => { const s = Math.sin(p.psi), c = Math.cos(p.psi); return F.map(([a, b]) => { a += Math.sign(a) * g; b += Math.sign(b) * g; return [p.x + a * s + b * c, p.y + a * c - b * s]; }); }; // g: margine in metri
// sovrapposizione di due contorni convessi: null, oppure quanto e in che direzione (da B verso A) vanno separati, e dove
export function tocca(A, B) {
  let d = 1e9, nx = 0, ny = 0; for (const [P, Q, g] of [[A, B, 1], [B, A, -1]]) for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; let ex = b[1] - a[1], ey = a[0] - b[0]; const l = Math.hypot(ex, ey); ex /= l; ey /= l; let m = -1e9, n = 1e9; for (const p of P) m = Math.max(m, p[0] * ex + p[1] * ey); for (const q of Q) n = Math.min(n, q[0] * ex + q[1] * ey); let s = m - n; let fx = ex, fy = ey; let m2 = 1e9, n2 = -1e9; for (const p of P) m2 = Math.min(m2, p[0] * ex + p[1] * ey); for (const q of Q) n2 = Math.max(n2, q[0] * ex + q[1] * ey); const s2 = n2 - m2; if (s <= 0 || s2 <= 0) return null; if (s < d) { d = s; nx = -fx * g; ny = -fy * g; } }
  let x = 0, y = 0, k = 0; const dentro = (p, Q) => { let sg = 0; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], z = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); if (z) { if (sg && Math.sign(z) !== sg) return false; sg = Math.sign(z); } } return true; };
  for (const p of A) if (dentro(p, B)) { x += p[0]; y += p[1]; k++; } for (const p of B) if (dentro(p, A)) { x += p[0]; y += p[1]; k++; } if (!k) { x = (A[0][0] + B[0][0]) / 2; y = (A[0][1] + B[0][1]) / 2; k = 1; } return { d, nx, ny, x: x / k, y: y / k };
}
const PI = Math.PI, giro = a => { a = (a + PI) % (2 * PI); if (a < 0) a += 2 * PI; return a - PI; }, DT = 1 / 120;
const vel = k => { const c = Math.cos(k.phi), s = Math.sin(k.psi), o = Math.cos(k.psi); return [k.u * s + k.v * c * o, k.u * o - k.v * c * s]; };
export function fra(a, b, passo) { // posizione fra due stati ricevuti, con le velocita' ai capi
  const h = (b.passo - a.passo) * DT, t = (passo - a.passo) / (b.passo - a.passo), t2 = t * t, t3 = t2 * t, A = vel(a), B = vel(b), H = (p, v, q, w) => (2 * t3 - 3 * t2 + 1) * p + (t3 - 2 * t2 + t) * h * v + (3 * t2 - 2 * t3) * q + (t3 - t2) * h * w;
  return { x: H(a.x, A[0], b.x, B[0]), y: H(a.y, A[1], b.y, B[1]), psi: giro(a.psi + giro(b.psi - a.psi) * t), vx: A[0] + (B[0] - A[0]) * t, vy: A[1] + (B[1] - A[1]) * t };
}
export class Arbitro {
  constructor(o = {}) { this.barche = new Map(); this.coppie = new Map(); this.fatto = -1e9; this.vmax = o.vmax ?? 16; this.pausa = o.pausa ?? 240; this.strani = []; } // vmax m/s; pausa: passi prima che la stessa coppia conti di nuovo
  // s: testata di uno stato. Restituisce i contatti appena accertati
  stato(s) {
    let b = this.barche.get(s.n); if (!b) this.barche.set(s.n, b = { q: [], salti: 0 }); const u = b.q[b.q.length - 1]; if (u) { if (s.passo <= u.passo) return []; const dt = (s.passo - u.passo) * DT, d = Math.hypot(s.x - u.x, s.y - u.y); if (d > this.vmax * dt + 1.5) { b.salti++; this.strani.push({ n: s.n, passo: s.passo, d: +d.toFixed(1), dt: +dt.toFixed(2) }); b.q.length = 0; } } b.q.push(s); if (b.q.length > 60) b.q.shift();
    // si giudica fino all'istante per cui si hanno notizie di TUTTE le barche vive
    let fin = 1e9; for (const k of this.barche.values()) { const z = k.q[k.q.length - 1]; if (z.passo > s.passo - 120) fin = Math.min(fin, z.passo); } const out = []; let t = Math.max(this.fatto + 2, fin - 60); for (; t <= fin; t += 2) this.giudica(t, out); this.fatto = Math.max(this.fatto, t - 2); return out;
  }
  // Chi vede un urto lo dice subito: le barche rimbalzano gia' sui due schermi e fra uno stato e l'altro l'arbitro potrebbe non accorgersene. Si crede a chi parla solo se le due posizioni note a quell'istante tornano.
  tocco(n, m) {
    const a = this.barche.get(n), b = this.barche.get(m.n | 0), t = m.passo | 0; if (!a || !b || a === b) return null; const k = n < m.n ? n + '-' + m.n : m.n + '-' + n, u = this.coppie.get(k); if (u !== undefined && Math.abs(t - u) < this.pausa) return null;
    const P = this.presso(a, t), Q = this.presso(b, t); if (!P || !Q) return null; const c = tocca(contorno(P, .35), contorno(Q, .35)); if (!c) return null; this.coppie.set(k, t); const vn = (P.vx - Q.vx) * c.nx + (P.vy - Q.vy) * c.ny; return { t: 'urto', passo: t, a: n, b: m.n | 0, x: +c.x.toFixed(2), y: +c.y.toFixed(2), nx: +c.nx.toFixed(3), ny: +c.ny.toFixed(3), colpo: +Math.max(0, -vn).toFixed(2), detto: true };
  }
  presso(b, t) { const q = b.q.filter(k => k.passo <= t).pop(); if (!q || t - q.passo > 40) return null; const [vx, vy] = vel(q), h = (t - q.passo) * DT; return { x: q.x + vx * h, y: q.y + vy * h, psi: q.psi, vx, vy }; } // dall'ultimo stato PRIMA dell'urto: velocita' vere d'arrivo
  dove(b, t) { const q = b.q; if (q.length < 2 || t < q[0].passo || t > q[q.length - 1].passo) return null; let i = q.length - 1; while (i > 1 && q[i - 1].passo >= t) i--; return fra(q[i - 1], q[i], t); }
  giudica(t, out) {
    const L = []; for (const [n, b] of this.barche) { const p = this.dove(b, t); if (p) L.push([n, p]); }
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const [na, a] = L[i], [nb, b] = L[j]; if (Math.hypot(a.x - b.x, a.y - b.y) > 4.6) continue; const k = na < nb ? na + '-' + nb : nb + '-' + na, u = this.coppie.get(k); const c = tocca(contorno(a), contorno(b)); if (!c) continue; if (u !== undefined && t - u < this.pausa) { this.coppie.set(k, t); continue; } this.coppie.set(k, t); const vn = (a.vx - b.vx) * c.nx + (a.vy - b.vy) * c.ny; out.push({ t: 'urto', passo: t, a: na, b: nb, x: +c.x.toFixed(2), y: +c.y.toFixed(2), nx: +c.nx.toFixed(3), ny: +c.ny.toFixed(3), colpo: +Math.max(0, -vn).toFixed(2) }); }
  }
}
// La spinta di un urto su una barca: funzione pura, uguale su tutti i computer. segno: +1 per la barca A dell'evento, -1 per la B. (Segnaposto: qui andra' il modulo urti e danni del gioco.)
export function spinta(b, e, segno) { const J = .25 + .55 * e.colpo, nx = e.nx * segno, ny = e.ny * segno, sp = Math.sin(b.psi), cp = Math.cos(b.psi); b.u = (b.u + (nx * sp + ny * cp) * J) * .85; b.v += (nx * cp - ny * sp) * J; b.r += .4 * e.colpo * Math.sign((e.x - b.x) * ny - (e.y - b.y) * nx) * -1; }
