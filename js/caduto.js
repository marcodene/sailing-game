// Albero rotto. Il troncone resta in piedi, il pezzo sopra cade sottovento attaccato alle sartie, randa e fiocco vanno in acqua con lui (il gennaker, se era su, e' in telo.js).
// Solo disegno: la fisica sa soltanto che non tira piu' niente (dn.albero) e da che parte e' caduto (dn.latoA).
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp } from './wind.js';
import { V, mastX, HOUNDS, SAILTOP, BD } from './hull3d.js';
import { Telo, passi } from './telo.js';
// Dove si spezza (BD.caduto.rotta): appena sopra il rinforzo del vang, dove l'albero e' piu' piegato
const G = 9.81;

// meta' di una mesh, tagliata di netto alla quota y. sopra: quale delle due
function meta(g, y, sopra) {
  const N = ['position', 'normal', 'color', 'aAO', 'uv'], A = N.map(k => g.attributes[k]), O = N.map(() => []), ix = g.index.array, S = sopra ? 1 : -1, leggi = i => A.map(a => Array.from({ length: a.itemSize }, (_, e) => a.getComponent(i, e)));
  for (let t = 0; t < ix.length; t += 3) { let P = [leggi(ix[t]), leggi(ix[t + 1]), leggi(ix[t + 2])]; const Q = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = (a[0][1] - y) * S, db = (b[0][1] - y) * S; if (da >= 0) Q.push(a); if (da * db < 0) { const f = da / (da - db); Q.push(a.map((q, k) => q.map((v, e) => lerp(v, b[k][e], f)))); } } for (let i = 1; i + 1 < Q.length; i++) for (const q of [Q[0], Q[i], Q[i + 1]]) q.forEach((v, k) => O[k].push(...v)); }
  const o = new THREE.BufferGeometry(); N.forEach((k, i) => o.setAttribute(k, new THREE.BufferAttribute(new Float32Array(O[i]), A[i].itemSize))); return o;
}

export class Caduto {
  constructor(M) { // M: BoatModel
    const ROTTA = this.rotta = BD.caduto.rotta, CIMA = SAILTOP + .10; this.lungo = CIMA - ROTTA; this.M = M; this.attivo = false; const lato = sopra => { const g = new THREE.Group(); for (const m of M.mast.children) { if (m.name === 'steel') continue; const G = meta(m.geometry, ROTTA, sopra); if (!G.attributes.position.count) continue; const q = new THREE.Mesh(G, m.material); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; if (sopra) q.position.set(-mastX(ROTTA), -ROTTA, 0); g.add(q); } g.visible = false; M.root.add(g); return g; };
    this.monco = lato(false); this.pezzo = lato(true); this.perno = V(mastX(ROTTA), ROTTA, 0); this.asse = V(mastX(CIMA) - mastX(ROTTA), CIMA - ROTTA, 0).normalize(); this.dir = V(0, 1, 0); this.punta = V(); this.prima = V(); this.H = V(); this.v = V();
    // bordi strappati del tubo
    const C = new THREE.MeshStandardMaterial({ color: 0x8d949a, roughness: .5, metalness: .7, side: THREE.DoubleSide }); for (const [g, y, s] of [[this.monco, ROTTA, 1], [this.pezzo, 0, -1]]) for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + (i * i % 3) * .25, h = .03 + (i * 37 % 11) * .008, c = new THREE.Mesh(new THREE.ConeGeometry(.011, h, 4), C), x = s > 0 ? this.perno.x : 0; c.position.set(x + Math.cos(a) * .029, y + s * h * .42, Math.sin(a) * .029); c.rotation.set(Math.sin(a) * .5 * s, 0, -Math.cos(a) * .5 * s + (s < 0 ? Math.PI : 0)); g.add(c); }
  }
  // un punto dell'albero a quota y, dovunque sia adesso
  su(y, dx = 0, dz = 0, o = V()) { o.set(mastX(y) + dx, y, dz); return y <= this.rotta ? o : o.sub(this.perno).applyQuaternion(this.pezzo.quaternion).add(this.perno); }
  inizio(b, M4, dt) {
    const M = this.M, R = M.rig, LUNGO = this.lungo; this.attivo = true; this.monco.visible = this.pezzo.visible = true; this.t = 0; this.bagnato = false; this.s = b.dn.latoA || 1; this.teli = [];
    const o = { prima: M.prima, dt: M.prima ? dt : 0 }; this.main = new Telo(R.main, 9, 13, M4, { ...o, spinge: .16, stecche: BD.randa.stecche }); this.teli.push(this.main); this.jib = new Telo(R.jib, 6, 9, M4, { ...o, spinge: .12, stecche: BD.fiocco.stecche }); this.teli.push(this.jib);
    for (const s of [R.main, R.jib]) { s.m.material.userData.str.value.y = 2; } R.slack.value = 1.25; R.ten.value.set(0, 0, 0, 0); R.guida.value.z = 0;
    this.H.copy(this.perno).applyMatrix4(M4); this.punta.copy(this.perno).addScaledVector(this.asse, LUNGO).applyMatrix4(M4); this.prima.copy(this.punta); if (M.prima && dt > 0) { const era = this.v.copy(this.perno).addScaledVector(this.asse, LUNGO).applyMatrix4(M.prima), r = 1 / passi(dt); this.prima.copy(era).multiplyScalar(1 + r).addScaledVector(this.punta, -r); this.punta.copy(era); } this.vento = V(b.w.tws * -Math.sin(b.w.twd), 0, b.w.tws * Math.cos(b.w.twd));
    // parte con la velocita' della barca, e gia' dalla parte dove tiravano le vele
    const d = V(b.tela > .5 ? .8 : .15, 0, this.s).normalize().transformDirection(M4); this.prima.addScaledVector(d, -.022);
  }
  via() { const M = this.M; if (!this.attivo) return; this.attivo = false; M.mast.visible = true; this.monco.visible = this.pezzo.visible = false; M.rig.skirt.m.visible = true; M.vane.visible = true; M.strallo.visible = true; M.rig.alza = 0; }
  passo(b, dt, M4, inv) {
    if (!this.attivo) this.inizio(b, M4, dt); this.t += dt; const M = this.M; for (const m of [M.mast, M.rig.skirt.m, M.vane, M.strallo]) m.visible = false; const F = { M: M4, inv, t: this.t, vento: this.vento, acqua: M.water }, n = passi(dt), h = dt / n; this.vento.set(b.w.tws * -Math.sin(b.w.twd), 0, b.w.tws * Math.cos(b.w.twd));
    const R = M.rig, LUNGO = this.lungo, Z = BD.caduto; R.alza += (Z.cala - R.alza) * Math.min(1, dt * 3.5); for (const T of this.teli) T.acqua(F); const loc = this.v; const pelo = M.water(this.punta.x, -this.punta.z);
    for (let k = 0; k < n; k++) {
      // il pezzo caduto e' un'asta appesa alla rottura: la punta affonda un poco, e l'acqua la trascina indietro
      const q = this.punta, o = this.prima, vx = q.x - o.x, vy = q.y - o.y, vz = q.z - o.z, giu = pelo - .10 - q.y, u = giu > 0, _ = u && !this.bagnato && (this.bagnato = true), a = u ? Math.exp(-3.2 * h) : Math.exp(-.12 * h), V2 = Math.hypot(this.vento.x, this.vento.z), W = u ? 0 : Math.min(9, .045 * V2 * V2) / Math.max(1, V2); o.copy(q); q.x += vx * a + this.vento.x * W * h * h; q.z += vz * a + this.vento.z * W * h * h; q.y += vy * (u ? Math.exp(-7 * h) : a) + (u ? Math.min(14, giu * 34) : -1.5 * G) * h * h;
      this.H.copy(this.perno).applyMatrix4(M4); loc.subVectors(q, this.H).normalize().multiplyScalar(LUNGO).add(this.H); q.copy(loc).applyMatrix4(inv); // sta sempre fuori dallo scafo, dalla parte dove e' caduto, e le sartie non lo lasciano andare ne' troppo a prua ne' troppo a poppa
      const lz = q.z * this.s, min = q.y < 2.0 ? Z.largo : lerp(Z.largo, 0, clamp((q.y - 2.0) / Z.per, 0, 1)); if (lz < min) q.z += (min - lz) * this.s * .35; q.x = clamp(q.x, Z.x[0], Z.x[1]); this.dir.subVectors(q, this.perno).normalize(); q.copy(this.perno).addScaledVector(this.dir, LUNGO).applyMatrix4(M4); this.pezzo.position.copy(this.perno); this.pezzo.quaternion.setFromUnitVectors(this.asse, this.dir);
      this.lega(b, M4); for (const T of this.teli) T.passo(h, F);
    }
    for (const T of this.teli) T.disegna(inv); R.jibClew = R.jib.at(1, 0); R.clewM = R.main.at(1, 0);
  }
  // dove le vele restano attaccate: inferitura della randa sull'albero, bugna sul boma, fiocco a prua e in cima
  lega(b, M4) {
    const B = this.M, v = this.v, T = this.main, nu = T.nu + 1; for (let j = 0; j <= T.nv; j++) { const k = j * nu, a = k * 3, y = T.l[a + 1]; if (y <= this.rotta) v.set(T.l[a], y, T.l[a + 2]); else v.set(T.l[a], y, T.l[a + 2]).sub(this.perno).applyQuaternion(this.pezzo.quaternion).add(this.perno); T.fissa(k, v.applyMatrix4(M4)); }
    T.fissa(T.nu, v.copy(B.onBoom(-BD.randa.base, .05)).applyMatrix4(M4)); const J = this.jib, ju = J.nu + 1; J.fissa(0, v.set(J.l[0], J.l[1], J.l[2]).applyMatrix4(M4)); const jt = J.nv * ju; J.fissa(jt, this.su(BD.fiocco.y1, BD.fiocco.dx, 0, v).applyMatrix4(M4)); J.fissa(jt + J.nu, this.su(BD.fiocco.y1 - .04, -.02, 0, v).applyMatrix4(M4)); J.pezzi = [[J.nu, B.car.position.clone().applyMatrix4(M4), .16]];
  }
}
