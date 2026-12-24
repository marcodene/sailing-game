// Le altre barche in tre dimensioni. Da vicino sono il modello intero; da lontano lo stesso modello con molti meno triangoli, senza cime e pezzetti, e con vele ed equipaggio rifatti piu' di rado.
// Chi e' fuori dall'inquadratura non costa quasi niente. Il modello vero (boat3d.js) non sa di essere guardato da lontano.
import * as THREE from '../vendor/three.module.min.js';
import { BoatModel } from './boat3d.js';
import { Wake } from './fx.js';
// da che distanza (metri) si passa al livello 1 e 2, e quando si torna indietro; ogni quanti fotogrammi si rifanno vele e persone; lato del cubetto per scafo e per persone; grezza: non si guarda da che parte e' girata la superficie, e i pezzi minuscoli spariscono
const LIVELLI = [{ ogni: 1 }, { da: 26, torna: 23, ogni: 3, scafo: .13, gente: .062 }, { da: 60, torna: 54, ogni: 7, scafo: .22, gente: .11, grezza: true }];
const MAGRE = new WeakMap(), sf = new THREE.Sphere(new THREE.Vector3(), 6.2), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), MINUTI = /^(strap|cord|steel|grip)$/; // cinghie, cimette, ferramenta: da trenta metri non si vedono

// La stessa geometria con meno triangoli: i vertici che stanno nello stesso cubetto, guardano dalla stessa parte e prendono lo stesso pezzo di immagine diventano uno solo.
// Cambia soltanto l'elenco dei triangoli: i vertici restano quelli, quindi vanno bene anche ossa, forme e colori, e non serve nessuno shader nuovo
export function magra(G, lato, grezza) {
  const gia = MAGRE.get(G) || {}; if (gia[lato]) return gia[lato]; const P = G.attributes.position, N = G.attributes.normal, U = G.attributes.uv, n = P.count, I = G.index, tot = I ? I.count : n, chi = new Int32Array(n).fill(-1), celle = new Map(), q = v => Math.floor(v / lato + 512), quadro = v => Math.floor(v * 3);
  const usati = new Uint8Array(n); for (let i = 0; i < tot; i++) usati[I ? I.getX(i) : i] = 1; for (let i = 0; i < n; i++) if (usati[i]) { const k = ((q(P.getX(i)) * 1024 + q(P.getY(i))) * 1024 + q(P.getZ(i))) * 512 + (N && !grezza ? (N.getX(i) > 0 ? 1 : 0) + (N.getY(i) > 0 ? 2 : 0) + (N.getZ(i) > 0 ? 4 : 0) : 0) + 8 * (U ? (quadro(U.getX(i)) & 7) + 8 * (quadro(U.getY(i)) & 7) : 0); let c = celle.get(k); if (!c) celle.set(k, c = { x: 0, y: 0, z: 0, n: 0, d: 1e9, i }); c.x += P.getX(i); c.y += P.getY(i); c.z += P.getZ(i); c.n++; chi[i] = k; usati[i] = 2; c.l = c.l || []; c.l.push(i); }
  for (const c of celle.values()) { const x = c.x / c.n, y = c.y / c.n, z = c.z / c.n; for (const i of c.l) { const d = (P.getX(i) - x) ** 2 + (P.getY(i) - y) ** 2 + (P.getZ(i) - z) ** 2; if (d < c.d) { c.d = d; c.i = i; } } for (const i of c.l) chi[i] = c.i; c.l = null; } // resta il vertice piu' vicino alla media
  const M = new THREE.BufferGeometry(), out = [], gr = G.groups.length ? G.groups : [{ start: 0, count: tot, materialIndex: 0 }]; for (const k in G.attributes) M.setAttribute(k, G.attributes[k]); M.morphAttributes = G.morphAttributes; M.morphTargetsRelative = G.morphTargetsRelative; M.boundingSphere = G.boundingSphere; M.boundingBox = G.boundingBox;
  for (const g of gr) { const s0 = out.length, visti = new Set(); for (let i = g.start; i + 2 < Math.min(tot, g.start + g.count); i += 3) { const a = chi[I ? I.getX(i) : i], b = chi[I ? I.getX(i + 1) : i + 1], c = chi[I ? I.getX(i + 2) : i + 2]; if (a === b || b === c || a === c) continue; const k = a < b && a < c ? a + '_' + b + '_' + c : b < c ? b + '_' + c + '_' + a : c + '_' + a + '_' + b; if (visti.has(k)) continue; visti.add(k); out.push(a, b, c); } if (grezza && G.groups.length && out.length - s0 < 150) out.length = s0; else if (G.groups.length) M.addGroup(s0, out.length - s0, g.materialIndex); }
  M.setIndex(out); gia[lato] = M; MAGRE.set(G, gia); return M;
}

export class Lontana {
  constructor(scene, world, o) { this.m = new BoatModel(scene, { ...o, noise: world.noise, big: false }); this.w = new Wake(scene, world); this.lod = 0; this.pezzi = null; this.acc = 0; this.n = 0; this.cieca = 0; this.vista = true; }
  // si: questa barca c'e'. Chi esce dalla regata sparisce dal lago, scia compresa
  reset(si) { this.viva = si; this.w.reset(); this.m.reset(); this.m.root.visible = this.w.m.visible = this.vista = si; this.acc = 0; this.cieca = 0; if (this.lod) this.livello(0); }
  // scambia le geometrie: la prima volta le prepara, poi e' solo un cambio di riferimento
  livello(lod) {
    const m = this.m; this.lod = lod; if (!this.pezzi) { const via = new Set([m.ropes.m, m.rig.rb.m, m.gnav, m.ext, m.extG, m.vane, ...m.handles, ...m.rings]), gente = new Set([m.helm.mesh, m.crew.mesh]), vele = new Set([m.rig.main.m, m.rig.jib.m, m.rig.gen.m]); m.root.traverse(o => { if (o.isMesh && MINUTI.test(o.name)) via.add(o); }); this.via = [...via]; this.pezzi = []; m.root.traverse(o => { if (o.isMesh && o.geometry.index && o.geometry.index.count > 180 && !via.has(o) && !vele.has(o) && o.parent !== m.vane) this.pezzi.push([o, o.geometry, gente.has(o) ? 'gente' : 'scafo']); }); }
    this.magro(lod); for (const o of this.via) o.visible = !lod; for (const [o] of this.pezzi) o.visible = lod < 2 || o.geometry.index.count > 180; if (lod) m.lines = () => { }; else delete m.lines;
  }
  magro(lod) { const L = LIVELLI[lod]; for (const p of this.pezzi || []) p[0].geometry = lod ? magra(p[1], L[p[2]], L.grezza) : p[1]; }
  // nei riflessi sull'acqua mossa anche una barca vicina puo' essere quella magra
  riflesso(si) { if (!this.lod && this.vista) { if (!this.pezzi) { this.livello(1); this.livello(0); } this.magro(si ? 1 : 0); } }
  // b: la barca; mia: la mia, per sapere quanto e' lontana; svelta: grafica leggera, si passa prima alla versione magra. Torna true se e' vicina e si vede
  disegna(b, mia, dt, cam, sole, svelta) {
    const m = this.m, R = m.root, d = Math.hypot(b.x - mia.x, b.y - mia.y), k = svelta ? .6 : 1; this.n++; this.acc += dt; sf.center.set(b.x, 2.6, -b.y); const vede = fr.intersectsSphere(sf) || d < 13;
    if (!vede) { this.cieca += dt; if (this.vista) { this.vista = R.visible = false; } if (this.n % 12 === 0) this.w.update(b); this.w.m.visible = d < 160; return false; }
    if (!this.vista) { this.vista = R.visible = this.w.m.visible = true; if (this.cieca > .6 && b.mode === 'sail' && !b.gat && m.wasSail) m.reset(); this.cieca = 0; this.acc = Math.min(this.acc, .05); this.fatta = false; }
    let lod = this.lod; while (lod < 2 && d > LIVELLI[lod + 1].da * k) lod++; while (lod > 0 && d < LIVELLI[lod].torna * k) lod--; if (lod !== this.lod) { this.livello(lod); this.fatta = false; } const ogni = LIVELLI[lod].ogni;
    if (!this.fatta || ogni === 1 || (this.n + this.sfasa) % ogni === 0) { m.update(b, Math.min(this.acc, .12), sole); this.acc = 0; this.fatta = true; this.w.update(b); if (lod) { m.rig.rb.m.visible = false; } }
    else { const as = m.as; R.position.set(b.x, b.heave + (as?.y || 0), -b.y); R.rotation.set(b.phi + (as?.r || 0), Math.PI / 2 - b.psi, (b.pitch + (as?.p || 0)) * Math.cos(b.phi)); } // fra un aggiornamento e l'altro la barca scorre comunque, e sale e scende con le onde
    return d < 45;
  }
  get sfasa() { return this.k || 0; }
}
export const inquadra = cam => { pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); };
