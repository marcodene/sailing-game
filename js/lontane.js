// Le altre barche in tre dimensioni. Conta quanto sono lontane dalla CAMERA, non dalla mia barca. Le due piu' vicine sono il modello intero; tutte le altre la barca leggera (leggera.js): un disegno solo per scafo, alberatura e persone, piu' le vele.
// Vele, pose e assetto sono gli stessi conti per tutte: chi e' lontano li rifa' piu' di rado, e chi e' fuori dall'inquadratura non costa quasi niente.
import * as THREE from '../vendor/three.module.min.js';
import { BoatModel } from './boat3d.js';
import { Leggera, forma } from './leggera.js';
import { magra } from './magra.js';
import { Sail } from './sails.js';
// modelli interi insieme, al massimo; entro quanti metri dalla camera si diventa interi e oltre quanti si torna leggeri; per la barca leggera da che distanza cambia la densita', quando si torna indietro, ogni quanti fotogrammi si rifanno vele e persone
const PIENE = 2, ENTRA = 9, ESCE = 11, LIVELLI = [{ ogni: 2 }, { da: 32, torna: 29, ogni: 3 }, { da: 62, torna: 56, ogni: 7 }];
const sf = new THREE.Sphere(new THREE.Vector3(), 6.2), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), MINUTI = /^(strap|cord|steel|grip)$/, ombra = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), niente = () => { }; let caldo = false;

export class Lontana {
  constructor(scene, world, o) {
    const m = this.m = new BoatModel(scene, { ...o, noise: world.noise, big: false }), R = m.root, V = m.rig; this.world = world; this.k = 0; this.n = 0; this.acc = 0; this.fresca = 0; this.cieca = 0; this.vista = true; this.piena = true; this.lod = 0; this.dc = 99; this.vuole = false;
    // anche da tre metri un centimetro non si vede: persone e ferramenta delle altre barche hanno un terzo dei triangoli in meno di quelle della mia
    R.traverse(q => { if (q.isMesh && !q.userData.muta && (q.isSkinnedMesh || /^(black|strap|steel|alu|grip|cord)$/.test(q.name) && q.geometry.index.count > 1200 && !q.geometry.morphAttributes.position)) q.geometry = magra(q.geometry, .010); });
    this.intera = R.children; this.grandi = { main: V.main, skirt: V.skirt, jib: V.jib, gen: V.gen }; const p = (nu, nv, S) => { const q = new Sail(nu, nv, S.m.material); q.m.renderOrder = S.m.renderOrder; q.m.castShadow = false; q.m.parent = R; return q; }; this.piccole = { main: p(10, 14, V.main), skirt: p(2, 2, V.skirt), jib: p(6, 9, V.jib), gen: p(10, 10, V.gen) }; // da lontano le stesse vele su una griglia piu' larga
    const l = this.l = new Leggera(m), vele = q => [q.gen.m, q.main.m, q.skirt.m, q.jib.m]; l.corpo.parent = R; this.leggere = [[l.corpo, ...vele(this.grandi), V.rb.m], [l.corpo, ...vele(this.piccole)]];
    // l'ombra di una barca intera la fa la leggera, muta: un disegno invece di trenta
    { const s = this.sagoma = new THREE.SkinnedMesh(forma(1, m.Z.id), ombra); s.bindMode = 'detached'; s.bind(l.sk, l.corpo.bindMatrix); s.frustumCulled = false; s.castShadow = s.userData.muta = true; s.customDepthMaterial = l.corpo.customDepthMaterial; s.layers.set(1); s.matrixAutoUpdate = false; R.traverse(q => { if (q.isMesh) q.castShadow = false; }); R.add(s); }
    // le immagini che serviranno piu' avanti (gennaker, giubbini) vanno alla scheda grafica una per fotogramma, prima che servano: chi si avvicina non fa scattare niente
    this.fredde = [m.helm, m.crew].flatMap(s => Object.values(s.mats).flatMap(q => [q.map, q.bumpMap])).concat(V.gen.m.material.map).filter(Boolean);
    this.gente = [R.userData.gente, [l.corpo]]; R.children = [...this.intera, l.corpo, ...vele(this.piccole)]; // finche' non la disegna nessuno ci sono tutti i pezzi: l'avvio prepara gli shader di tutti
  }
  // non serve piu' a nessuno: esce dalla scena e le sue immagini lasciano la memoria della scheda. Forme e fogli dei vestiti sono di tutti e restano
  via() { const m = this.m, V = this.grandi; m.root.removeFromParent(); m.dec.dispose(); for (const k in V) { V[k].g.dispose(); this.piccole[k].g.dispose(); V[k].m.material.map.dispose(); V[k].m.material.dispose(); } this.l.sk.boneTexture?.dispose(); }
  // si: questa barca c'e'. Chi esce dalla regata sparisce dal lago
  reset(si) { this.viva = si; this.fresca = 0; this.m.reset(); this.m.root.visible = this.vista = si; this.acc = 0; this.cieca = 0; this.fatta = this.vuole = false; if (si && this.piena) this.veste(false, 0); } // chi nasce fuori dall'inquadratura e' leggero da subito
  // intera o leggera: cambiano solo gli elenchi, nessun pezzo si costruisce adesso
  veste(piena, lod) {
    const m = this.m, V = m.rig, S = !piena && lod ? this.piccole : this.grandi; this.piena = piena; this.lod = lod; this.fatta = false; for (const k in S) { S[k].m.visible = V[k].m.visible; V[k] = S[k]; } m.main = S.main; m.jib = S.jib; m.gen = S.gen; m.root.children = piena ? this.intera : this.leggere[lod ? 1 : 0]; m.root.userData.gente = this.gente[piena ? 0 : 1]; if (piena) delete m.lines; else m.lines = niente; if (piena || !lod) delete V.tells; else V.tells = niente; this.l.densita(piena ? 0 : lod); // le cime le ha solo l'intera, i filetti chi e' a meno di trenta metri
  }
  // nei riflessi e nell'ombra sull'acqua mossa anche una barca intera puo' essere quella leggera
  riflesso(si) {
    if (!this.vista) return; const R = this.m.root; this.l.riflesso(si); if (!this.piena) return; if (si) { R.children = this.leggere[0]; R.userData.gente = this.gente[1]; } else { R.children = this.intera; R.userData.gente = this.gente[0]; if (this.world.fatte) R.updateMatrixWorld(true); } // i pezzi interi non erano in scena mentre le matrici si aggiornavano
  }
  // la luce fa ombra in un quadrato di quindici metri attorno alla mia barca: piu' in la' l'ombra sarebbe disegnata per niente
  ombre(si) { if (this.om === si) return; this.om = si; this.sagoma.castShadow = this.l.corpo.castShadow = si; for (const V of [this.grandi, this.piccole]) for (const k of ['main', 'jib', 'gen']) V[k].m.castShadow = si; }
  // fresca: secondi fra le ultime due pose, solo nel fotogramma in cui ce n'e' una nuova: chi guarda dove sono i corpi (main.js: contatti) la legge e la azzera
  // b: la barca; mia: la mia; i: il suo posto nell'elenco, perche' i conti pesanti non cadano tutti nello stesso fotogramma. Torna true se e' vicina alla mia e si vede
  disegna(b, mia, dt, sole, i = 0) {
    const m = this.m, R = m.root, d = Math.hypot(b.x - mia.x, b.y - mia.y), C = this.dc; this.n++; this.acc += dt; sf.center.set(b.x, m.Z.sfera[0] + (b.heave || 0), -b.y); sf.radius = m.Z.sfera[1]; const vede = fr.intersectsSphere(sf) || C < 13 || d < 13;
    if (!vede) { this.cieca += dt; if (this.vista) this.vista = R.visible = false; return false; }
    if (caldo && this.fredde.length) { caldo = false; this.world.r.initTexture(this.fredde.pop()); }
    this.ombre(d < 13); if (!this.vista) { this.vista = R.visible = true; if (this.cieca > .6 && b.mode === 'sail' && !b.gat && m.wasSail) m.reset(); this.cieca = 0; this.acc = Math.min(this.acc, .05); this.fatta = false; }
    let lod = this.lod; while (lod < 2 && C > LIVELLI[lod + 1].da) lod++; while (lod > 0 && C < LIVELLI[lod].torna) lod--; if (this.vuole !== this.piena || lod !== this.lod || R.children.length > this.intera.length) this.veste(this.vuole, lod);
    const ogni = this.piena ? C > 9 ? 2 : 1 : LIVELLI[lod].ogni;
    if (!this.fatta || ogni === 1 || (this.n + i) % ogni === 0) { m.update(b, Math.min(this.acc, .12), sole); this.l.posa(b); this.fresca = this.acc; this.acc = 0; this.fatta = true; }
    else { const as = m.as; R.position.set(b.x, b.heave + (as?.y || 0), -b.y); R.rotation.set(b.phi + (as?.r || 0), Math.PI / 2 - b.psi, (b.pitch + (as?.p || 0)) * Math.cos(b.phi)); } // fra un aggiornamento e l'altro la barca scorre comunque, e sale e scende con le onde
    return d < 45;
  }
}
// Una volta a fotogramma: che cosa vede la camera e quali barche sono intere. altre: [barca della fisica, Lontana]; svelta: grafica leggera, una intera sola e solo da molto vicino.
// Chi ha perso l'albero o il bompresso e' sempre intero: i pezzi caduti la barca leggera non li ha
export function inquadra(cam, altre = [], svelta = false) {
  caldo = true; pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); const p = cam.position, k = svelta ? .6 : 1; let n = svelta ? 1 : PIENE;
  for (const [b, f] of altre) f.dc = Math.hypot(b.x - p.x, -b.y - p.z, 1.5 + (b.heave || 0) - p.y); for (const [b, f] of [...altre].sort((x, y) => x[1].dc - (x[1].piena ? 2 : 0) - y[1].dc + (y[1].piena ? 2 : 0))) { const rotta = !!(b.dn.albero || b.dn.palo); f.vuole = rotta || (n > 0 && f.dc < (f.piena ? ESCE : ENTRA) * k); if (f.vuole && !rotta) n--; }
}
