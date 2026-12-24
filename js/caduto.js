// Albero rotto. Il troncone resta in piedi, il pezzo sopra cade sottovento attaccato alle sartie, le vele vanno in acqua con lui.
// Solo disegno: la fisica sa soltanto che non tira piu' niente (dn.albero) e da che parte e' caduto (dn.latoA).
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
import { V, mastX, HOUNDS, BOOM } from './hull3d.js';
import { SAILTOP, HEADGEN } from './sails.js';
export const ROTTA = 2.36; // metri: appena sopra il rinforzo del vang, dove l'albero e' piu' piegato
const CIMA = SAILTOP + .10, LUNGO = CIMA - ROTTA, G = 9.81, UP = V(0, 1, 0);

// meta' di una mesh, tagliata di netto alla quota y. sopra: quale delle due
function meta(g, y, sopra) {
  const N = ['position', 'normal', 'color', 'aAO', 'uv'], A = N.map(k => g.attributes[k]), O = N.map(() => []), ix = g.index.array, S = sopra ? 1 : -1, leggi = i => A.map(a => Array.from({ length: a.itemSize }, (_, e) => a.getComponent(i, e)));
  for (let t = 0; t < ix.length; t += 3) { let P = [leggi(ix[t]), leggi(ix[t + 1]), leggi(ix[t + 2])]; const Q = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = (a[0][1] - y) * S, db = (b[0][1] - y) * S; if (da >= 0) Q.push(a); if (da * db < 0) { const f = da / (da - db); Q.push(a.map((q, k) => q.map((v, e) => lerp(v, b[k][e], f)))); } } for (let i = 1; i + 1 < Q.length; i++) for (const q of [Q[0], Q[i], Q[i + 1]]) q.forEach((v, k) => O[k].push(...v)); }
  const o = new THREE.BufferGeometry(); N.forEach((k, i) => o.setAttribute(k, new THREE.BufferAttribute(new Float32Array(O[i]), A[i].itemSize))); return o;
}

// Una vela come rete di pochi punti legati fra loro, nel mondo. Cade, prende vento, si appoggia sulla coperta e galleggia
class Telo {
  constructor(S, nu, nv, M) {
    this.S = S; this.nu = nu; this.nv = nv; const n = this.n = (nu + 1) * (nv + 1), v = V(), p = this.p = new Float64Array(n * 3); this.l = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.w = new Float32Array(n).fill(1); this.h = new Float32Array(n);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = (j * (nu + 1) + i) * 3; S.at(i / nu, j / nv, v); this.l.set([v.x, v.y, v.z], k); v.applyMatrix4(M); p[k] = v.x; p[k + 1] = v.y; p[k + 2] = v.z; }
    this.o = p.slice(); const L = [], id = (i, j) => j * (nu + 1) + i, lega = (a, b, k) => { const d = Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]); L.push([a, b, d, k]); };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { if (i < nu) lega(id(i, j), id(i + 1, j), 1); if (j < nv) lega(id(i, j), id(i, j + 1), 1); if (i < nu && j < nv) { lega(id(i, j), id(i + 1, j + 1), .5); lega(id(i + 1, j), id(i, j + 1), .5); } if (i + 2 <= nu) lega(id(i, j), id(i + 2, j), .16); if (j + 2 <= nv) lega(id(i, j), id(i, j + 2), .10); }
    this.L = L; this.pezzi = []; // pezzi: funi con lunghezza massima verso un punto della barca
  }
  fissa(k, v) { const { p, o } = this, a = k * 3; p[a] = o[a] = v.x; p[a + 1] = o[a + 1] = v.y; p[a + 2] = o[a + 2] = v.z; this.w[k] = 0; }
  passo(dt, F) { // F: vento nel mondo, M e inversa della barca, acqua
    const { p, o, w, n, h } = this, W = F.vento, V2 = Math.hypot(W.x, W.z), spinta = Math.min(26, .11 * V2 * V2) / Math.max(1, V2);
    for (let k = 0; k < n; k++) { if (!w[k]) continue; const a = k * 3, sotto = h[k] - p[a + 1], u = sotto > -.02, s = u ? .80 : .992, vx = (p[a] - o[a]) * s, vy = (p[a + 1] - o[a + 1]) * (u ? .72 : .992), vz = (p[a + 2] - o[a + 2]) * s; o[a] = p[a]; o[a + 1] = p[a + 1]; o[a + 2] = p[a + 2]; const f = u ? .06 : 1 + .55 * Math.sin(F.t * (7 + k % 5) + k * 1.9), q = dt * dt; p[a] += vx + W.x * spinta * f * q; p[a + 1] += vy + (u ? 7 : -G + 2.2 * (u ? 0 : Math.sin(F.t * (6 + k % 7) + k))) * q; p[a + 2] += vz + W.z * spinta * f * q; }
    for (let g = 0; g < 7; g++) { for (const [a, b, r, K] of this.L) { const wa = w[a], wb = w[b], s = wa + wb; if (!s) continue; const i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9; if (K < .3 && d > r) continue; const c = (d - r) / d / s * K, ca = c * wa, cb = c * wb; p[i] += dx * ca; p[i + 1] += dy * ca; p[i + 2] += dz * ca; p[j] -= dx * cb; p[j + 1] -= dy * cb; p[j + 2] -= dz * cb; }
      for (const [k, v, r] of this.pezzi) { const i = k * 3, dx = v.x - p[i], dy = v.y - p[i + 1], dz = v.z - p[i + 2], d = Math.hypot(dx, dy, dz); if (d > r) { const c = (d - r) / d; p[i] += dx * c; p[i + 1] += dy * c; p[i + 2] += dz * c; } } }
    // coperta e acqua: la tela ci si appoggia sopra
    const e = F.inv.elements, m = F.M.elements; for (let k = 0; k < n; k++) { if (!w[k]) continue; const a = k * 3, x = p[a], y = p[a + 1], z = p[a + 2], lx = e[0] * x + e[4] * y + e[8] * z + e[12], ly = e[1] * x + e[5] * y + e[9] * z + e[13], lz = e[2] * x + e[6] * y + e[10] * z + e[14], lar = .92 * smooth(2.45, .1, lx); if (lx > -2.35 && lx < 2.4 && Math.abs(lz) < lar && ly < .50 && ly > -.3) { const d = .50 - ly; p[a] += m[4] * d; p[a + 1] += m[5] * d; p[a + 2] += m[6] * d; o[a] += (p[a] - o[a]) * .4; o[a + 2] += (p[a + 2] - o[a + 2]) * .4; } const f = h[k] + .035 - .11 * ((k * 37 % 17) / 17) ** 2; if (p[a + 1] < f) p[a + 1] = f; }
  }
  acqua(F) { const { p, h } = this; for (let k = 0; k < this.n; k++) h[k] = F.acqua(p[k * 3], -p[k * 3 + 2]); }
  // dai pochi punti alla maglia fitta della vela: curve morbide fra un punto e l'altro
  disegna(inv) {
    const e = inv.elements, { p, q, n, nu, nv, S } = this; for (let k = 0; k < n; k++) { const a = k * 3, x = p[a], y = p[a + 1], z = p[a + 2]; q[a] = e[0] * x + e[4] * y + e[8] * z + e[12]; q[a + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; q[a + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
    const P = (this.B ||= [Array.from({ length: S.nu + 1 }, (_, i) => base(i / S.nu * nu, nu)), Array.from({ length: S.nv + 1 }, (_, j) => base(j / S.nv * nv, nv))]); for (let j = 0; j <= S.nv; j++) { const [cj, bj] = P[1][j]; for (let i = 0; i <= S.nu; i++) { const [ci, bi] = P[0][i]; let x = 0, y = 0, z = 0; for (let r = 0; r < 4; r++) { const R = cj[r] * (nu + 1); for (let s = 0; s < 4; s++) { const k = (R + ci[s]) * 3, g = bj[r] * bi[s]; x += q[k] * g; y += q[k + 1] * g; z += q[k + 2] * g; } } S.put(i, j, x, y, z); } } S.done();
  }
}
// pesi di Catmull-Rom per un punto a distanza x dall'inizio di una fila di N maglie
function base(x, N) { const i = Math.min(N - 1, Math.floor(x)), t = x - i, c = [-1, 0, 1, 2].map(d => clamp(i + d, 0, N)), t2 = t * t, t3 = t2 * t; return [c, [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2]]; }

export class Caduto {
  constructor(M) { // M: BoatModel
    this.M = M; this.attivo = false; const lato = sopra => { const g = new THREE.Group(); for (const m of M.mast.children) { if (m.name === 'steel') continue; const G = meta(m.geometry, ROTTA, sopra); if (!G.attributes.position.count) continue; const q = new THREE.Mesh(G, m.material); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; if (sopra) q.position.set(-mastX(ROTTA), -ROTTA, 0); g.add(q); } g.visible = false; M.root.add(g); return g; };
    this.monco = lato(false); this.pezzo = lato(true); this.perno = V(mastX(ROTTA), ROTTA, 0); this.asse = V(mastX(CIMA) - mastX(ROTTA), CIMA - ROTTA, 0).normalize(); this.dir = V(0, 1, 0); this.punta = V(); this.prima = V(); this.H = V(); this.v = V();
    // bordi strappati del tubo
    const C = new THREE.MeshStandardMaterial({ color: 0x8d949a, roughness: .5, metalness: .7, side: THREE.DoubleSide }); for (const [g, y, s] of [[this.monco, ROTTA, 1], [this.pezzo, 0, -1]]) for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + (i * i % 3) * .25, h = .03 + (i * 37 % 11) * .008, c = new THREE.Mesh(new THREE.ConeGeometry(.011, h, 4), C), x = s > 0 ? this.perno.x : 0; c.position.set(x + Math.cos(a) * .029, y + s * h * .42, Math.sin(a) * .029); c.rotation.set(Math.sin(a) * .5 * s, 0, -Math.cos(a) * .5 * s + (s < 0 ? Math.PI : 0)); g.add(c); }
  }
  // un punto dell'albero a quota y, dovunque sia adesso
  su(y, dx = 0, dz = 0, o = V()) { o.set(mastX(y) + dx, y, dz); return y <= ROTTA ? o : o.sub(this.perno).applyQuaternion(this.pezzo.quaternion).add(this.perno); }
  inizio(b, M4) {
    const M = this.M, R = M.rig; this.attivo = true; this.monco.visible = this.pezzo.visible = true; this.t = 0; this.bagnato = this.tuffo = false; this.s = b.dn.latoA || 1; this.teli = [];
    this.main = new Telo(R.main, 9, 13, M4); this.teli.push(this.main); this.jib = new Telo(R.jib, 6, 9, M4); this.teli.push(this.jib); this.gen = null; if (R.gen.m.visible && M.issato) { this.gen = new Telo(R.gen, 8, 9, M4); this.teli.push(this.gen); } else R.gen.m.visible = false;
    for (const s of [R.main, R.jib, R.gen]) { s.m.material.userData.str.value.y = 2; } R.slack.value = 1.25; R.ten.value.set(0, 0); R.guida.value.z = 0;
    this.H.copy(this.perno).applyMatrix4(M4); this.punta.copy(this.perno).addScaledVector(this.asse, LUNGO).applyMatrix4(M4); this.prima.copy(this.punta); this.vento = V(b.w.tws * -Math.sin(b.w.twd), 0, b.w.tws * Math.cos(b.w.twd));
    // parte gia' dalla parte dove tiravano le vele
    const d = V(b.hoist > .5 || this.gen ? .8 : .15, 0, this.s).normalize().transformDirection(M4); this.prima.addScaledVector(d, -.022);
  }
  via() { const M = this.M; if (!this.attivo) return; this.attivo = false; M.mast.visible = true; this.monco.visible = this.pezzo.visible = false; M.rig.skirt.m.visible = true; M.vane.visible = true; M.strallo.visible = true; M.rig.alza = 0; }
  passo(b, dt, M4, inv) {
    if (!this.attivo) this.inizio(b, M4); this.t += dt; const M = this.M; for (const m of [M.mast, M.rig.skirt.m, M.vane, M.strallo]) m.visible = false; const F = { M: M4, inv, t: this.t, vento: this.vento, acqua: M.water }, n = clamp(Math.ceil(dt / .012), 1, 4), h = dt / n; this.vento.set(b.w.tws * -Math.sin(b.w.twd), 0, b.w.tws * Math.cos(b.w.twd));
    const R = M.rig; R.alza += (-.62 - R.alza) * Math.min(1, dt * 3.5); for (const T of this.teli) T.acqua(F); const loc = this.v; const pelo = M.water(this.punta.x, -this.punta.z);
    for (let k = 0; k < n; k++) {
      // il pezzo caduto e' un'asta appesa alla rottura: la punta affonda un poco, e l'acqua la trascina indietro
      const q = this.punta, o = this.prima, vx = q.x - o.x, vy = q.y - o.y, vz = q.z - o.z, giu = pelo - .10 - q.y, u = giu > 0, _ = u && !this.bagnato && (this.bagnato = this.tuffo = true), a = u ? Math.exp(-3.2 * h) : Math.exp(-.12 * h), V2 = Math.hypot(this.vento.x, this.vento.z), W = u ? 0 : Math.min(9, .045 * V2 * V2) / Math.max(1, V2); o.copy(q); q.x += vx * a + this.vento.x * W * h * h; q.z += vz * a + this.vento.z * W * h * h; q.y += vy * (u ? Math.exp(-7 * h) : a) + (u ? Math.min(14, giu * 34) : -1.5 * G) * h * h;
      this.H.copy(this.perno).applyMatrix4(M4); loc.subVectors(q, this.H).normalize().multiplyScalar(LUNGO).add(this.H); q.copy(loc).applyMatrix4(inv); // sta sempre fuori dallo scafo, dalla parte dove e' caduto, e le sartie non lo lasciano andare ne' troppo a prua ne' troppo a poppa
      const lz = q.z * this.s, min = q.y < 2.0 ? 1.55 : lerp(1.55, 0, clamp((q.y - 2.0) / 3.2, 0, 1)); if (lz < min) q.z += (min - lz) * this.s * .35; q.x = clamp(q.x, -2.4, 2.9); this.dir.subVectors(q, this.perno).normalize(); q.copy(this.perno).addScaledVector(this.dir, LUNGO).applyMatrix4(M4); this.pezzo.position.copy(this.perno); this.pezzo.quaternion.setFromUnitVectors(this.asse, this.dir);
      this.lega(b, M4); for (const T of this.teli) T.passo(h, F);
    }
    for (const T of this.teli) T.disegna(inv); R.jibClew = R.jib.at(1, 0); R.clewM = R.main.at(1, 0); if (this.gen) R.clew = R.gen.at(1, 0);
  }
  // dove le vele restano attaccate: inferitura della randa sull'albero, bugna sul boma, fiocco a prua e in cima, gennaker sul palo e alla drizza
  lega(b, M4) {
    const B = this.M, v = this.v, T = this.main, nu = T.nu + 1; for (let j = 0; j <= T.nv; j++) { const k = j * nu, a = k * 3, y = T.l[a + 1]; if (y <= ROTTA) v.set(T.l[a], y, T.l[a + 2]); else v.set(T.l[a], y, T.l[a + 2]).sub(this.perno).applyQuaternion(this.pezzo.quaternion).add(this.perno); T.fissa(k, v.applyMatrix4(M4)); }
    T.fissa(T.nu, v.copy(B.onBoom(-2.26, .05)).applyMatrix4(M4)); const J = this.jib, ju = J.nu + 1; J.fissa(0, v.set(J.l[0], J.l[1], J.l[2]).applyMatrix4(M4)); const jt = J.nv * ju; J.fissa(jt, this.su(HOUNDS - .16, .045, 0, v).applyMatrix4(M4)); J.fissa(jt + J.nu, this.su(HOUNDS - .20, -.02, 0, v).applyMatrix4(M4)); J.pezzi = [[J.nu, B.car.position.clone().applyMatrix4(M4), .16]];
    const N = this.gen; if (N) { N.fissa(0, v.set(B.poleX, .55, 0).applyMatrix4(M4)); const t = N.nv * (N.nu + 1), H = this.su(HEADGEN, .08, 0).applyMatrix4(M4); N.pezzi = [[t, H, .35], [t + N.nu, H, .45], [N.nu, V(-.05, .5, this.s * .76).applyMatrix4(M4), 2.4]]; }
  }
}
