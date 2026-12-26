// Le altre barche in tre dimensioni. Da vicino sono il modello intero; da lontano lo stesso modello con molti meno triangoli, senza cime e pezzetti, e con vele ed equipaggio rifatti piu' di rado.
// Chi e' fuori dall'inquadratura non costa quasi niente. Il modello vero (boat3d.js) non sa di essere guardato da lontano.
import * as THREE from '../vendor/three.module.min.js';
import { BoatModel } from './boat3d.js';
import { Wake } from './fx.js';
import { magra } from './magra.js';
// da che distanza (metri) si passa al livello 1 e 2, e quando si torna indietro; ogni quanti fotogrammi si rifanno vele e persone; lato del cubetto per scafo e per persone; grezza: non si guarda da che parte e' girata la superficie, e i pezzi minuscoli spariscono
const LIVELLI = [{ ogni: 1 }, { da: 26, torna: 23, ogni: 3, scafo: .13, gente: .062 }, { da: 60, torna: 54, ogni: 7, scafo: .22, gente: .11, grezza: true }];
const sf = new THREE.Sphere(new THREE.Vector3(), 6.2), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), MINUTI = /^(strap|cord|steel|grip)$/; // cinghie, cimette, ferramenta: da trenta metri non si vedono

export class Lontana {
  constructor(scene, world, o) { this.m = new BoatModel(scene, { ...o, noise: world.noise, big: false }); this.w = world.q.viva ? null : new Wake(scene, world); /* con l'acqua viva la scia sta nell'acqua (scia.js: lunga) */ this.lod = 0; this.pezzi = null; this.acc = 0; this.n = 0; this.cieca = 0; this.vista = true; this.m.root.traverse(q => { if (q.isMesh && MINUTI.test(q.name)) q.castShadow = false; }); }
  // si: questa barca c'e'. Chi esce dalla regata sparisce dal lago, scia compresa
  reset(si) { this.viva = si; this.fresca = 0; this.w?.reset(); this.m.reset(); this.m.root.visible = this.vista = si; if (this.w) this.w.m.visible = si; this.acc = 0; this.cieca = 0; if (this.lod) this.livello(0); }
  // scambia le geometrie: la prima volta le prepara, poi e' solo un cambio di riferimento
  livello(lod) {
    const m = this.m; this.lod = lod; if (!this.pezzi) { const via = new Set([m.ropes.m, m.rig.rb.m, m.gnav, m.ext, m.extG, m.vane, ...m.handles, ...m.rings]), gente = new Set([m.helm.mesh, m.crew.mesh]), vele = new Set([m.rig.main.m, m.rig.jib.m, m.rig.gen.m]); m.root.traverse(o => { if (o.isMesh && MINUTI.test(o.name)) via.add(o); }); this.via = [...via]; this.pezzi = []; m.root.traverse(o => { if (o.isMesh && o.geometry.index && o.geometry.index.count > 180 && !o.userData.muta && !via.has(o) && !vele.has(o) && o.parent !== m.vane) this.pezzi.push([o, o.geometry, gente.has(o) ? 'gente' : 'scafo']); }); }
    this.magro(lod); for (const o of this.via) o.visible = !lod; for (const [o] of this.pezzi) o.visible = lod < 2 || o.geometry.index.count > 180; if (lod) m.lines = () => { }; else delete m.lines;
  }
  magro(lod) { const L = LIVELLI[lod]; for (const p of this.pezzi || []) p[0].geometry = lod ? magra(p[1], L[p[2]], L.grezza) : p[1]; }
  // nei riflessi sull'acqua mossa anche una barca vicina puo' essere quella magra
  riflesso(si) { if (this.vista && this.d > 9) this.m.helm.mesh.visible = this.m.crew.mesh.visible = !si; if (!this.lod && this.vista) { // oltre nove metri le persone non si specchiano: nell'acqua mossa sono due macchie, e sono diciotto disegni a barca
    if (!this.pezzi) { this.livello(1); this.livello(0); } this.magro(si ? 1 : 0); } }
  // la luce fa ombra in un quadrato di quindici metri attorno alla mia barca: vele e persone, che three non scarta mai da solo, piu' in la' sarebbero disegnate per niente
  ombre(si) { if (this.om === si) return; this.om = si; const m = this.m; for (const o of [m.helm.ombra, m.crew.ombra, m.rig.main.m, m.rig.jib.m, m.rig.gen.m, m.ropes.m]) o.castShadow = si; }
  // fresca: secondi fra le ultime due pose, solo nel fotogramma in cui ce n'e' una nuova: chi guarda dove sono i corpi (main.js: contatti) la legge e la azzera
  // b: la barca; mia: la mia, per sapere quanto e' lontana; svelta: grafica leggera, si passa prima alla versione magra. Torna true se e' vicina e si vede
  disegna(b, mia, dt, cam, sole, svelta) {
    const m = this.m, R = m.root, d = Math.hypot(b.x - mia.x, b.y - mia.y), k = svelta ? .6 : 1; this.d = d; this.n++; this.acc += dt; sf.center.set(b.x, 2.6, -b.y); const vede = fr.intersectsSphere(sf) || d < 13;
    if (!vede) { this.cieca += dt; if (this.vista) { this.vista = R.visible = false; } if (this.w) { if (this.n % 12 === 0) this.w.update(b); this.w.m.visible = d < 160; } return false; }
    this.ombre(d < 13); if (!this.vista) { this.vista = R.visible = true; if (this.w) this.w.m.visible = true; if (this.cieca > .6 && b.mode === 'sail' && !b.gat && m.wasSail) m.reset(); this.cieca = 0; this.acc = Math.min(this.acc, .05); this.fatta = false; }
    let lod = this.lod; while (lod < 2 && d > LIVELLI[lod + 1].da * k) lod++; while (lod > 0 && d < LIVELLI[lod].torna * k) lod--; if (lod !== this.lod) { this.livello(lod); this.fatta = false; } const ogni = lod ? LIVELLI[lod].ogni : d > 9 ? 2 : 1; // oltre nove metri vele e persone a fotogrammi alterni: la barca scorre lo stesso a ogni fotogramma
    if (!this.fatta || ogni === 1 || (this.n + this.sfasa) % ogni === 0) { m.update(b, Math.min(this.acc, .12), sole); this.fresca = this.acc; this.acc = 0; this.fatta = true; this.w?.update(b); if (lod) { m.rig.rb.m.visible = false; } }
    else { const as = m.as; R.position.set(b.x, b.heave + (as?.y || 0), -b.y); R.rotation.set(b.phi + (as?.r || 0), Math.PI / 2 - b.psi, (b.pitch + (as?.p || 0)) * Math.cos(b.phi)); } // fra un aggiornamento e l'altro la barca scorre comunque, e sale e scende con le onde
    return d < 45;
  }
  get sfasa() { return this.k || 0; }
}
export const inquadra = cam => { pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); };
