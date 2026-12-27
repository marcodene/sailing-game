// Una vela che non e' piu' tesa da niente: cade, sbatte nel vento, si bagna e galleggia. Solo disegno: la fisica sa quanta ne resta fuori (boat.tela), non dove sta ogni piega.
import { clamp, lerp, smooth } from './wind.js';
import { V, mastX, SHOULDER } from './hull3d.js';
import { P } from './physics.js';
import { Rig, Sail, HEADGEN } from './sails.js';
import { Forma } from './forma.js';
const G = 9.81;
export const passi = dt => clamp(Math.ceil((dt || 0) / .012), 1, 4); // in quanti passi si divide un fotogramma
// pesi di Catmull-Rom per un punto a distanza x dall'inizio di una fila di N maglie
function base(x, N) { const i = Math.min(N - 1, Math.floor(x)), t = x - i, c = [-1, 0, 1, 2].map(d => clamp(i + d, 0, N)), t2 = t * t, t3 = t2 * t; return [c, [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2]]; }

// Rete di pochi punti nel mondo, legati fra loro. spinge: quanto un filo resiste a essere accorciato, 1 come un'asta, vicino a zero come la stoffa, che si arriccia e basta. stecche: le file che una stecca tiene distese. leggera: nylon da gennaker, che il vento porta via finche' e' asciutto
export class Telo {
  // M: dove sta la barca adesso; prima: dov'era un fotogramma fa (dt secondi), cosi' la tela parte da dove si vedeva e con la velocita' che aveva; misure: le posizioni a riposo da cui prendere le lunghezze, se quelle di adesso non valgono
  constructor(S, nu, nv, M, o = {}) {
    this.S = S; this.nu = nu; this.nv = nv; const n = this.n = (nu + 1) * (nv + 1), v = V(), p = this.p = new Float64Array(n * 3), l = this.l = new Float32Array(n * 3); this.o = new Float64Array(n * 3); this.q = new Float32Array(n * 3); this.w = new Float32Array(n).fill(1); this.h = new Float32Array(n); this.b = new Float32Array(n); this.a = new Float32Array(n); this.f = new Float32Array(n); this.leggera = !!o.leggera; this.colpi = []; const spinge = o.spinge ?? 1, dure = new Set((o.stecche || []).map(q => Math.round(q * nv)));
    const e = M.elements, z = o.dt > 0 && o.prima?.elements, r = 1 / passi(o.dt); for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k += 3) { S.at(i / nu, j / nv, v); l[k] = v.x; l[k + 1] = v.y; l[k + 2] = v.z; for (let c = 0; c < 3; c++) { const x = e[c] * v.x + e[4 + c] * v.y + e[8 + c] * v.z + e[12 + c], era = z ? z[c] * v.x + z[4 + c] * v.y + z[8 + c] * v.z + z[12 + c] : x; p[k + c] = era; this.o[k + c] = era - clamp(x - era, -.4, .4) * r; } }
    const m = o.misure || l, L = [], id = (i, j) => j * (nu + 1) + i, lega = (a, b, k, dura) => L.push(a, b, Math.hypot(m[a * 3] - m[b * 3], m[a * 3 + 1] - m[b * 3 + 1], m[a * 3 + 2] - m[b * 3 + 2]), k, k < .3 ? k * (dura || spinge) : dura ? k : k * spinge);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { if (i < nu) lega(id(i, j), id(i + 1, j), 1, dure.has(j)); if (j < nv) lega(id(i, j), id(i, j + 1), 1); if (i < nu && j < nv) { lega(id(i, j), id(i + 1, j + 1), .5); lega(id(i + 1, j), id(i, j + 1), .5); } if (i + 2 <= nu) lega(id(i, j), id(i + 2, j), .16); if (j + 2 <= nv) lega(id(i, j), id(i, j + 2), .10); }
    this.L = new Float32Array(L); this.X = null; if (o.misure) { const X = this.X = new Float32Array(L.length / 5); for (let e = 0; e < X.length; e++) { const a = L[e * 5] * 3, b = L[e * 5 + 1] * 3; X[e] = Math.max(0, Math.hypot(l[a] - l[b], l[a + 1] - l[b + 1], l[a + 2] - l[b + 2]) - L[e * 5 + 2]); } this.tende = 1; } // X: dove adesso e' piu' tesa delle misure a riposo si accorcia in mezzo secondo, non in un colpo
    for (let k = 0; k < n; k++) { const u = k % (nu + 1) / nu, c = Math.floor(k / (nu + 1)) / nv; this.a[k] = .030 - .085 * smooth(.35, 1, .5 + .32 * Math.sin(u * 7.3 + c * 3.1 + 1) + .32 * Math.sin(c * 8.7 - u * 4.4)); } // a: di quanto ogni pezzo galleggia sopra o sotto il pelo dell'acqua
    this.pezzi = []; // funi con lunghezza massima verso un punto fermo: [punto della tela, dove, metri]
  }
  fissa(k, v) { const { p, o } = this, a = k * 3; p[a] = o[a] = v.x; p[a + 1] = o[a + 1] = v.y; p[a + 2] = o[a + 2] = v.z; this.w[k] = 0; }
  libera(k) { this.w[k] = 1; }
  passo(dt, F) { // F: vento nel mondo, M e inversa della barca, tempo
    const { p, o, w, n, h, b, nu } = this, W = F.vento, V2 = Math.hypot(W.x, W.z), N1 = nu + 1, asciutta = this.leggera, spinta = Math.min(26, .11 * V2 * V2) / Math.max(1, V2), q = dt * dt;
    for (let k = 0; k < n; k++) {
      if (!w[k]) continue; const a = k * 3, sotto = h[k] - p[a + 1], u = sotto > -.02, s = u ? .80 : .992; let vx = (p[a] - o[a]) * s, vy = (p[a + 1] - o[a + 1]) * (u ? .72 : .992), vz = (p[a + 2] - o[a + 2]) * s; o[a] = p[a]; o[a + 1] = p[a + 1]; o[a + 2] = p[a + 2];
      if (u && b[k] < .3 && vy / dt < -1.3 && this.colpi.length < 12) this.colpi.push(p[a], -p[a + 2], -vy / dt); b[k] = clamp(b[k] + (u ? dt * 5 : -dt / 12), 0, 1); const f = this.f[k] = u ? .06 : 1 + .55 * Math.sin(F.t * (7 + k % 5) + k * 1.9);
      if (!asciutta || u) { p[a] += vx + W.x * spinta * f * q; p[a + 1] += vy + (u ? asciutta ? 0 : 7 : -G + 2.2 * Math.sin(F.t * (6 + k % 7) + k)) * q; p[a + 2] += vz + W.z * spinta * f * q; continue; }
      // stoffa leggera in aria: il vento spinge la faccia che incontra, non il taglio. Bagnata pesa il triplo e ricade
      const i = k % N1, A = i < nu ? a + 3 : a, B = i ? a - 3 : a, C = k + N1 < n ? a + 3 * N1 : a, E = k >= N1 ? a - 3 * N1 : a, ux = p[A] - p[B], uy = p[A + 1] - p[B + 1], uz = p[A + 2] - p[B + 2], tx = p[C] - p[E], ty = p[C + 1] - p[E + 1], tz = p[C + 2] - p[E + 2]; let nx = uy * tz - uz * ty, ny = uz * tx - ux * tz, nz = ux * ty - uy * tx; const nl = Math.hypot(nx, ny, nz) + 1e-6; nx /= nl; ny /= nl; nz /= nl;
      const rx = W.x * (.8 + .25 * f) - vx / dt, ry = -vy / dt, rz = W.z * (.8 + .25 * f) - vz / dt, c = (nx * rx + ny * ry + nz * rz) * (1 - .88 * b[k]) * Math.min(.5, dt * 7), g = -G * (1 + .6 * b[k]) * q; p[a] += vx + (nx * c + rx * .5 * dt) * dt; p[a + 1] += vy + (ny * c + ry * .5 * dt) * dt + g; p[a + 2] += vz + (nz * c + rz * .5 * dt) * dt;
    }
    const L = this.L, X = this.X, tx = X ? this.tende : 0; if (X && (this.tende -= dt / .5) <= 0) this.X = null; for (let g = 0; g < 7; g++) {
      for (let e = 0; e < L.length; e += 5) { const a = L[e], c = L[e + 1], wa = w[a], wb = w[c], s = wa + wb; if (!s) continue; const r = tx > 0 ? L[e + 2] + X[e / 5] * tx : L[e + 2]; let K = L[e + 3]; const i = a * 3, j = c * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9; if (d > r) { if (K < .3) continue; } else if (!(K = L[e + 4])) continue; const f = (d - r) / d / s * K, ca = f * wa, cb = f * wb; p[i] += dx * ca; p[i + 1] += dy * ca; p[i + 2] += dz * ca; p[j] -= dx * cb; p[j + 1] -= dy * cb; p[j + 2] -= dz * cb; }
      for (const [k, v, r] of this.pezzi) { if (!w[k]) continue; const i = k * 3, dx = v.x - p[i], dy = v.y - p[i + 1], dz = v.z - p[i + 2], d = Math.hypot(dx, dy, dz); if (d > r) { const c = Math.min(d - r, 3 * dt) / d; p[i] += dx * c; p[i + 1] += dy * c; p[i + 2] += dz * c; } } this.vincoli?.(dt); }
    // coperta e acqua: la tela ci si appoggia sopra; chi c'e' finito dentro di lato ne esce piano. Chi e' tenuto giu' dall'albero torna a galla piano, appena puo'
    const e = F.inv.elements, m = F.M.elements, su = asciutta ? 1.3 * dt : 9; for (let k = 0; k < n; k++) {
      if (!w[k]) continue; const a = k * 3, x = p[a], y = p[a + 1], z = p[a + 2], lx = e[0] * x + e[4] * y + e[8] * z + e[12], ly = e[1] * x + e[5] * y + e[9] * z + e[13], lz = e[2] * x + e[6] * y + e[10] * z + e[14], lar = .92 * smooth(2.45, .1, lx); if (lx > -2.35 && lx < 2.4 && Math.abs(lz) < lar && ly < .50 && ly > -.3) { const e = .50 - ly, d = e < .10 ? e : Math.min(e, 2.5 * dt); p[a] += m[4] * d; p[a + 1] += m[5] * d; p[a + 2] += m[6] * d; o[a] += (p[a] - o[a]) * .4; o[a + 2] += (p[a + 2] - o[a + 2]) * .4; }
      const f = h[k] + this.a[k]; if (p[a + 1] < f) { const d = Math.min(su, f - p[a + 1]); p[a + 1] += d; if (asciutta) o[a + 1] += d; }
      { const vx = p[a] - o[a], vy = p[a + 1] - o[a + 1], vz = p[a + 2] - o[a + 2], v = Math.hypot(vx, vy, vz), l = 10 * dt; if (v > l) { const c = l / v; p[a] = o[a] + vx * c; p[a + 1] = o[a + 1] + vy * c; p[a + 2] = o[a + 2] + vz * c; } } } // un angolo appena lasciato andare corre dagli altri, non ci salta
  }
  // quota dell'acqua sotto ogni punto: meta' per volta, che in un fotogramma cambia di un centimetro
  acqua(F) { const { p, h } = this, primo = this.giro === undefined; this.giro = primo ? 0 : 1 - this.giro; for (let k = primo ? 0 : this.giro; k < this.n; k += primo ? 1 : 2) h[k] = F.acqua(p[k * 3], -p[k * 3 + 2]); }
  // dai pochi punti alla maglia fitta della vela: curve morbide fra un punto e l'altro. Dove la tela e' ammucchiata nascono le pieghe
  disegna(inv, S = this.S) {
    const e = inv.elements, { p, q, n, nu, nv, L, f } = this; if (S !== this.S) { this.S = S; this.B = null; } for (let k = 0; k < n; k++) { const a = k * 3, x = p[a], y = p[a + 1], z = p[a + 2]; q[a] = e[0] * x + e[4] * y + e[8] * z + e[12]; q[a + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; q[a + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
    const pieghe = this.leggera; if (pieghe) { f.fill(0); for (let i = 0; i < L.length; i += 5) { if (L[i + 3] < 1) continue; const a = L[i], b = L[i + 1], r = L[i + 2]; if (r < .05) continue; const c = Math.max(0, 1 - Math.hypot(q[a * 3] - q[b * 3], q[a * 3 + 1] - q[b * 3 + 1], q[a * 3 + 2] - q[b * 3 + 2]) / r) * r * .5; f[a] += c; f[b] += c; } }
    const B = (this.B ||= [Array.from({ length: S.nu + 1 }, (_, i) => base(i / S.nu * nu, nu)), Array.from({ length: S.nv + 1 }, (_, j) => base(j / S.nv * nv, nv))]); for (let j = 0; j <= S.nv; j++) { const [cj, bj] = B[1][j]; for (let i = 0; i <= S.nu; i++) {
      const [ci, bi] = B[0][i]; let x = 0, y = 0, z = 0, c = 0; for (let r = 0; r < 4; r++) { const R = cj[r] * (nu + 1); for (let s = 0; s < 4; s++) { const k = (R + ci[s]) * 3, g = bj[r] * bi[s]; x += q[k] * g; y += q[k + 1] * g; z += q[k + 2] * g; if (pieghe) c += f[R + ci[s]] * g; } }
      if (c > .01) { const A = Math.min(.12, c * .30) * (Math.sin(i * 2.3 + j * .9 + 2 * Math.sin(j * .7)) + .5 * Math.sin(i * 1.1 - j * 2.2)); x += e[4] * A; y += e[5] * A; z += e[6] * A; } S.put(i, j, x, y, z); } } S.done();
  }
}

// il gennaker aperto e pieno, per sapere quanta tela c'e': serve anche a chi scuffia con la vela a mezz'asta
const INTERO = {}; function intero(nu, nv) {
  const c = nu + 'x' + nv; if (INTERO[c]) return INTERO[c]; const S = Object.assign(Object.create(Sail.prototype), { nu, nv, p: new Float32Array((nu + 1) * (nv + 1) * 3), m: {}, done() { }, taglio() { } });
  const forma = new Forma(), R = Object.assign(Object.create(Rig.prototype), { gen: S, main: S, jib: S, forma, o1: {}, ear: {}, lato: 1, ap: 1 }); forma.gen.pf = 1; forma.gen.ang.fill(1.1); R.genSail({ hoist: 1, genSwap: 1, genSide: 1, sGen: .5, boom: 0, jibA: 0, AWS: 8, dn: { tagli: { gen: null } } }, 0, 0, P.poleX, .5); return INTERO[c] = S;
}
const BOCCA = V(1.60, .545, -.02), DENTRO = V(1.46, .36, -.02); // la bocca della calza, in coperta davanti all'albero

// Il gennaker quando la barca e' coricata, o quando l'albero e' caduto: resta attaccato al bompresso, alla drizza e alle scotte, si stende sull'acqua, e poi la cima di recupero lo tira nella calza da meta' vela, piega dopo piega
export class GenAcqua {
  constructor(M) { this.M = M; this.attivo = false; this.vento = V(); this.v = V(); this.t = 0; }
  inizio(b, M4, dt, inv) {
    const M = this.M, S = M.rig.gen, grande = M.mio, nu = grande ? 12 : 8, nv = grande ? 14 : 9, R = intero(nu, nv); this.attivo = true; this.rt = M.rig.gen.m.material.roughness; this.res = null; if (!S.m.visible) { const q = M.rig; q.forma.passo(b, 0); q.forma.gen.pf = .6; q.lato = b.genSide; q.ap = 1; q.genSail(b, 0, 0, M.poleX || P.poleX, .50); }
    const T = this.T = new Telo(S, nu, nv, M4, { misure: R.p, prima: M.prima, dt: M.prima ? dt : 0, spinge: .07, leggera: true }); T.vincoli = h => this.tira(h); this.h0 = Math.max(.05, b.tela); this.d0 = 0; const c = V(), z = V(); R.at(.5, .40, c); this.g = new Float32Array(T.n); this.gm = 0; for (let k = 0; k < T.n; k++) { z.fromArray(R.p, k * 3); this.gm = Math.max(this.gm, this.g[k] = z.distanceTo(c)); }
    this.cima = Array.from({ length: nu + 1 }, (_, i) => nv * (nu + 1) + i); this.meta = Math.round(nv * .40) * (nu + 1) + (nu >> 1); this.bocca = V(); this.dentro = V(); this.testa = V(); this.mura = V(); this.blocco = V(); this.era = V().setFromMatrixPosition(M4); this.q = 0;
    { const p = S.p.slice(); T.disegna(M.prima && dt > 0 ? inv.clone().copy(M.prima).invert() : inv, S); for (let i = 0; i < p.length; i++) p[i] -= S.p[i]; this.resto = { p, t: 0, S }; } // la rete e' piu' larga della vela: la differenza si scioglie in un terzo di secondo invece di fare uno scatto
  }
  // torna una vela del bompresso: da dove si trovava la tela si passa alla forma vera in mezzo secondo
  via() { if (!this.attivo) return; this.attivo = false; this.lato = 0; const S = this.M.rig.gen; S.m.material.roughness = this.rt; this.res = { p: S.p.slice(), t: 0, S }; this.T = null; }
  sciogli(dt) { const r = this.res, S = this.M.rig.gen; if (!r) return; r.t += dt / .6; if (r.t >= 1 || r.S !== S || !S.m.visible) { this.res = null; return; } const k = 1 - smooth(0, 1, r.t); for (let i = 0; i < S.p.length; i++) S.p[i] += (r.p[i] - S.p[i]) * k; S.done(); }
  // la cima di recupero: chi e' gia' arrivato alla bocca sta dentro, gli altri non possono essere piu' lontani della tela che resta fra loro e la bocca
  tira(h) {
    const T = this.T, { p, w } = T, q = this.q; if (q <= 0) return; const r = q * 1.05 * (this.d0 + this.gm), B = this.bocca; for (let k = 0; k < T.n; k++) {
      if (this.preso[k]) { T.fissa(k, this.v.fromArray(p, k * 3).lerp(this.dentro, 1 - Math.exp(-h * 2))); continue; } const l = Math.max(0, this.d0 + this.g[k] - r); if (!w[k] && l > 0) continue; const a = k * 3, dx = B.x - p[a], dy = B.y - p[a + 1], dz = B.z - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l === 0) { T.libera(k); if (d < .16) { this.preso[k] = 1; continue; } }
      if (d > l) { const c = Math.min(d - l, .8 * h) / d; p[a] += dx * c; p[a + 1] += dy * c; p[a + 2] += dz * c; } }
  }
  passo(b, dt, M4, inv) {
    const M = this.M, R = M.rig, o = this.v.setFromMatrixPosition(M4); if (this.attivo && o.distanceTo(this.era) > 3) this.attivo = false; if (!this.attivo) this.inizio(b, M4, dt, inv); this.era.setFromMatrixPosition(M4); const T = this.T; if (!(dt > 0)) { this.forma(inv, 0); this.punti(); return; }
    this.t += dt; this.vento.set(b.w.tws * -Math.sin(b.w.twd), 0, b.w.tws * Math.cos(b.w.twd)); const F = { M: M4, inv, t: this.t, vento: this.vento, acqua: M.water }, n = passi(dt), h = dt / n, h1 = clamp(b.tela / this.h0, 0, 1);
    this.bocca.copy(BOCCA).applyMatrix4(M4); this.dentro.copy(DENTRO).applyMatrix4(M4); this.mura.set(M.poleX, .55, 0).applyMatrix4(M4); if (b.dn.albero && M.caduto?.attivo) M.caduto.su(HEADGEN, .08, 0, this.testa); else this.testa.set(mastX(HEADGEN) + .08, HEADGEN, 0); this.testa.applyMatrix4(M4); { const f = b.sb ?? b.phi; if (!this.lato || Math.abs(f) > 1) this.lato = Math.sign(f) || 1; if (b.dn.albero && b.dn.latoA) this.lato = b.dn.latoA; } this.blocco.copy(SHOULDER(this.lato)).applyMatrix4(M4);
    if (h1 < 1 && !this.d0) { this.d0 = Math.max(.3, o.fromArray(T.p, this.meta * 3).distanceTo(this.bocca)); this.preso = new Uint8Array(T.n); } this.q = 1 - h1; const su = this.q <= 0, giu = this.q * 9;
    T.acqua(F); for (let k = 0; k < n; k++) {
      if (!this.preso?.[0] && this.d0 + this.g[0] - this.q * 1.05 * (this.d0 + this.gm) > 0 || this.q <= 0) T.fissa(0, this.mura); for (const c of this.cima) if (su) T.fissa(c, this.testa); else if (!this.preso[c]) T.libera(c); T.pezzi = [[T.nu, this.blocco, 3.1]]; if (!su) for (const c of this.cima) if (!this.preso[c]) T.pezzi.push([c, this.testa, giu]); T.passo(h, F); }
    let u = 0; for (let k = 0; k < T.n; k++) u += T.b[k]; R.gen.m.material.roughness = lerp(this.rt, .20, u / T.n); R.gen.m.visible = true; R.ear.value = 0; this.forma(inv, dt); this.punti(); if (T.colpi.length) { (M.tocchi ||= []).push(...T.colpi); T.colpi.length = 0; }
  }
  forma(inv, dt) { const S = this.M.rig.gen, r = this.resto; this.T.disegna(inv, S); if (!r) return; r.t += dt / .35; if (r.t >= 1 || r.S !== S) { this.resto = null; return; } const k = 1 - smooth(0, 1, r.t); for (let i = 0; i < S.p.length; i++) S.p[i] += r.p[i] * k; S.done(); }
  punti() { const R = this.M.rig, S = R.gen; R.clew = S.at(1, 0); R.genHead = S.at(.5, 1); R.genMid = S.at(.5, .40); }
}
