// La barca delle altre vista da qualche metro in poi: scafo, alberatura, appendici, fili e due persone in un disegno solo. Le ossa, le pose e i conti sono quelli del modello vero (boat3d.js): cambia soltanto quanto e' fitta la superficie.
// Geometria e immagine (coperta, abiti, visi, tela) sono una sola per tutte le barche della stessa classe. Ogni barca ha quattro colori suoi, la striscia col numero e le sue ossa.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
import { V, arma, BD, bagna, immagini, riquadro, mastX, BOOM, HOUNDS, SHOULDER } from './hull3d.js';
import { FLEX } from './sails.js';
import { magra } from './magra.js';
// pezzi che si muovono da soli; dopo di loro vengono le ossa del timoniere e quelle del prodiere. ALTRE: quelle in piu' di chi ha due stick, quattro fili e la briglia della scotta in coperta (49er)
const OSSA = ['scafo', 'boma', 'timone', 'deriva', 'palo', 'carrello', 'vang', 'stick', 'impugna', 'vento', 'filoL', 'filoR', 'manigliaL', 'manigliaR', 'briglia', 'briglia2', 'scotta', 'scotta1', 'scotta2', 'scottaG', 'scottaG1', 'scottaG2'], ALTRE = ['stick2', 'impugna2', 'filoL2', 'filoR2', 'manigliaL2', 'manigliaR2', 'gamba0', 'gamba1', 'gamba2', 'gamba3', 'bozzello'], O = Object.fromEntries([...OSSA, ...ALTRE].map((n, i) => [n, i]));
// lato del cubetto (metri) per le tre densita': da vicino, da trenta metri, da sessanta. 0: quella densita' non ce l'ha. Il segno meno: non si guarda da che parte e' girata la superficie
const FITTA = { scafo: [.028, .10, -.17], gente: [.026, .050, -.095], testa: [.022, .042, .070], tubi: [.026, .09, .16], minuti: [.045, 0, 0], tasche: [.05, .13, -.24] };
// come si colora: 1 fiancata, 2 colore preso dall'immagine, 3 abiti e pelle dei velisti (l'alfa dell'immagine dice dove vanno i colori della barca), 5 albero che si flette, 0 tinta unita
const LISCIO = 0, FIANCO = 1, FOTO = 2, VELISTA = 3, ALBERO = 5;
// l'immagine comune: dove sta ogni pezzo, in pixel. Dei velisti: a abiti, p pelle
const LATO = 1024, POSTO = { coperta: [0, 0, 1024, 416], atimoniere: [0, 432, 384, 384], aprodiere: [400, 432, 384, 384], ptimoniere: [800, 432, 208, 208], pprodiere: [800, 656, 208, 208], tela: [0, 832, 256, 128] }, RUVIDO = {};
const FATTE = {}; // classe -> { ossa: quante, G: la forma alle tre densita', IMM: l'immagine }
const srgb = c => (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055);

function immagine(m) {
  const D = new Uint8Array(LATO * LATO * 4).fill(255), c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d', { willReadFrequently: true });
  const legge = (im, w, h) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
  const metti = ([x, y, w, h], f) => { const o = [0, 0, 0, 255]; for (let j = -8; j < h + 8; j++) for (let i = -8; i < w + 8; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= LATO || Y >= LATO) continue; f(clamp(i, 0, w - 1), clamp(j, 0, h - 1), o); D.set(o, (Y * LATO + X) * 4); } }; // otto pixel di bordo ripetuto: da lontano un pezzo non si mescola col vicino
  { const T = immagini(), P = POSTO.coperta, [, , w, h] = P, a = legge(T.deck.image, w, h), b = legge(T.deckM.image, w, h); metti(P, (i, j, o) => { const k = (j * w + i) * 4; o[0] = a[k]; o[1] = a[k + 1]; o[2] = a[k + 2]; o[3] = b[k + 2]; }); } // alfa: ombra degli angoli
  // velisti: il colore e' gia' scurito dove c'e' una piega; alfa sotto meta' prende il colore del giubbino, sopra meta' quello d'accento
  for (const [n, s] of [['timoniere', m.helm], ['prodiere', m.crew]]) for (const k of ['a', 'p']) { const P = POSTO[k + n], [, , w, h] = P, F = s.d.fogli, a = legge(F[k + 'c'].image, w, h), b = legge(F[k + 'n'].image, w, h), c = legge(F[k + 'm'].image, w, h); RUVIDO[k + n] = c; metti(P, (i, j, o) => { const e = (j * w + i) * 4, om = lerp(.45, 1, b[e + 2] / 255), v = c[e + 1] / 255; for (let x = 0; x < 3; x++) o[x] = a[e + x] * om; o[3] = 255 * clamp(.5 - (v > .8 ? 0 : Math.min(.5, v)) + c[e + 2] / 510, 0, 1); }); }
  { const [, , w, h] = POSTO.tela, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }; metti(POSTO.tela, (i, j, o) => { // tela della tasca del gennaker: righe scure e bordo arancio
      const u = (i + .5) / w, v = (j + .5) / h, f = v * 24 % 1, ln = ss(.30, .42, Math.abs(f - .5)), ue = Math.min(Math.abs(u), Math.abs(u - .5), Math.abs(u - .78), Math.abs(u - .80), Math.abs(u - .98)), or = Math.max(1 - ss(.050, .060, v), ss(.940, .950, v), 1 - ss(.026, .030, ue)); for (let e = 0; e < 3; e++) o[e] = 255 * srgb(lerp(lerp([.52, .58, .62][e], [.15, .17, .20][e], ln * .75), [.85, .105, .035][e], or)); o[3] = 255; }); }
  const t = new THREE.DataTexture(D, LATO, LATO); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// i pezzi del modello vero, ognuno con l'osso che lo porta, il modo di colorarlo e quanto si sfoltisce
function pezzi(m, ossa) {
  const L = [], C = (c, k = 1) => [c.r * k, c.g * k, c.b * k], piu = (mesh, osso, fam, o = {}) => { const t = mesh.material, B = mesh.geometry; L.push({ g: B, osso, fam, tipo: LISCIO, col: t.color ? C(t.color) : [1, 1, 1], ru: t.roughness ?? .5, me: t.metalness ?? 0, pal: 0, ...o }); };
  const gruppo = (g, osso, albero) => { for (const q of g.children) { const n = q.name, mini = /^(strap|cord|steel|orange)$/.test(n); if (n === 'gel') piu(q, osso, 'scafo', { tipo: FIANCO, col: [1, 1, 1], ru: .19 }); else if (n === 'deck') piu(q, osso, 'scafo', { tipo: FOTO, posto: 'coperta', piano: true, bianco: true, col: [1, 1, 1], ru: .5 }); else if (n === 'mesh') piu(q, osso, 'tasche', { tipo: FOTO, posto: 'tela', bianco: true, col: [1, 1, 1] }); else if (n === 'parete') piu(q, osso, 'scafo', { bianco: true, col: [.832, .846, .842], ru: .3 }); else if (n === 'telo' || n === 'rete') piu(q, osso, 'tasche'); else piu(q, osso, albero ? 'tubi' : n === 'grip' ? 'tasche' : mini ? 'minuti' : 'tubi', albero ? { tipo: ALBERO, fuori: n === 'sleeve' ? .007 : 0 } : {}); } };
  gruppo(m.root.children.find(q => q.children?.some(x => x.name === 'gel')), 0); gruppo(m.mast, 0, true); gruppo(m.boom, O.boma); gruppo(m.rud, O.timone); gruppo(m.board, O.deriva); gruppo(m.pole, O.palo); gruppo(m.car, O.carrello); if (m.vang) gruppo(m.vang, O.vang); else piu(m.gnav, O.vang, 'tubi'); piu(m.ext, O.stick, 'tubi'); piu(m.extG, O.impugna, 'tubi'); if (m.ext2) { piu(m.ext2, O.stick2, 'tubi'); piu(m.ext2G, O.impugna2, 'tubi'); } if (m.briglia) gruppo(m.briglia, O.bozzello); m.strallo.updateMatrix(); piu(m.strallo, 0, 'tubi', { M: m.strallo.matrix.clone() });
  m.handles.forEach((h, i) => { for (const q of h.children) piu(q, MAN[i], 'minuti'); }); for (const q of m.vane.children) { q.updateMatrix(); piu(q, O.vento, 'minuti', { M: q.matrix.clone(), ru: .9 }); }
  const filo = (r, osso, col) => L.push({ g: new THREE.CylinderGeometry(r, r, 1, 4, 1, true), osso, fam: 'fili', tipo: LISCIO, col, ru: .8, me: 0, pal: 0 }), chiaro = [.60, .65, .70], blu = new THREE.Color('#dfe6ec'), verde = new THREE.Color('#2fcf8a'); filo(.0026, O.filoL, chiaro); filo(.0026, O.filoR, chiaro); if (ossa > OSSA.length) { filo(.0026, O.filoL2, chiaro); filo(.0026, O.filoR2, chiaro); for (let i = 0; i < 4; i++) filo(.0042, O.gamba0 + i, [.02, .02, .025]); } filo(.0040, O.briglia, C(blu)); filo(.0040, O.briglia2, C(blu)); L.push({ ...cima(.0040, O.scotta), col: C(blu) }, { ...cima(.0044, O.scottaG), col: C(verde) });
  [m.helm, m.crew].forEach((s, i) => { const B = s.d.g, base = ossa + i * s.bones.length; s.d.groups.forEach((n, k) => { const q = B.groups[k], g = new THREE.BufferGeometry(); for (const a in B.attributes) g.setAttribute(a, B.attributes[a]); g.setIndex(new THREE.BufferAttribute(B.index.array.subarray(q.start, q.start + q.count), 1)); // un gruppo per volta: si sfoltisce solo quello che serve
      L.push({ g, osso: base, pelle: true, fam: n === 'testa' ? 'testa' : 'gente', tipo: VELISTA, posto: (n === 'testa' ? 'p' : 'a') + s.who, col: [.5, .5, .5], ru: .7, me: 0, pal: i * 2 }); }); });
  return L;
}
// una scotta con la sua pancia: anelli fra due capi, che pesano sull'osso di partenza, su quello d'arrivo e su un terzo che porta solo lo scarto verso il basso
function cima(r, osso, n = 9) {
  const g = new THREE.BufferGeometry(), P = [], N = [], S = [], W = [], I = []; for (let i = 0; i < n; i++) { const t = i / (n - 1); for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); P.push(c * r, 0, s * r); N.push(c, 0, s); S.push(osso, osso + 1, osso + 2, 0); W.push(Math.round(255 * (1 - t)), 255 - Math.round(255 * (1 - t)), Math.round(255 * 4 * t * (1 - t)), 0); if (i) { const k = i * 4 + j, q = i * 4 + (j + 1) % 4; I.push(k - 4, k, q, k - 4, q, q - 4); } } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint8Array.from(S), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(Uint8Array.from(W), 4, true)); g.setIndex(I); return { g, osso: 0, fam: 'fili', pelle: true, tipo: LISCIO, ru: .8, me: 0, pal: 0 };
}
function prepara(m, ossa) {
  const Z = m.Z, L = pezzi(m, ossa), DENS = [0, 1, 2], idx = DENS.map(() => []), R = riquadro(), v = V(), P = [], N = [], K = [], U = [], T = [], SI = [], SW = []; let tot = 0;
  for (const q of L) {
    const g = q.g, A = g.attributes, I = g.index, mappa = new Map(), un = i => { let k = mappa.get(i); if (k === undefined) mappa.set(i, k = tot + mappa.size); return k; };
    for (const d of DENS) { let J = I; if (q.fam !== 'fili') { const lato = FITTA[q.fam][d]; if (!lato) continue; J = magra(g, Math.abs(lato), lato < 0).index; } for (let i = 0; i < J.count; i++) idx[d].push(un(J.getX(i))); }
    const nm = q.M && new THREE.Matrix3().getNormalMatrix(q.M), P0 = q.posto && POSTO[q.posto], col = A.color, ao = A.aAO, ruo = A.normal, tin = A.aTin, ruv = RUVIDO[q.posto];
    for (const i of mappa.keys()) {
      v.fromBufferAttribute(A.position, i); const x = v.x, y = v.y, z = v.z; if (q.M) v.applyMatrix4(q.M); P.push(v.x, v.y, v.z); v.fromBufferAttribute(ruo, i); if (nm) v.applyMatrix3(nm); v.normalize(); N.push(v.x * 127, v.y * 127, v.z * 127, 0); if (q.fuori) { const k = P.length - 3; P[k] += v.x * q.fuori; P[k + 1] += v.y * q.fuori; P[k + 2] += v.z * q.fuori; }
      const c = tin ? [tin.getX(i), tin.getX(i), tin.getX(i)] : q.bianco || !col ? [1, 1, 1] : [col.getX(i), col.getY(i), col.getZ(i)]; let ru = q.ru, me = q.me; if (ruv) { const e = (Math.min(P0[3] - 1, Math.floor(A.uv.getY(i) * P0[3])) * P0[2] + Math.min(P0[2] - 1, Math.floor(A.uv.getX(i) * P0[2]))) * 4; ru = ruv[e] / 255; me = ruv[e + 1] > 204 ? 1 : 0; } for (let e = 0; e < 3; e++) K.push(255 * Math.sqrt(clamp(c[e] * q.col[e], 0, 1))); K.push(255 * (ao ? ao.getX(i) : 1)); T.push(q.tipo, 255 * ru, 255 * me, q.pal);
      if (q.tipo === ALBERO) U.push((FLEX(y) + 1.3) / 2.3, smooth(Z.cade[0], Z.cade[1], y)); else { let a = 0, b = 0; if (q.piano) { a = (x - R[0]) * R[2]; b = (z - R[1]) * R[3]; } else if (A.uv) { a = A.uv.getX(i); b = A.uv.getY(i); } if (P0) { a = (P0[0] + clamp(a, 0, 1) * P0[2]) / LATO; b = (P0[1] + clamp(b, 0, 1) * P0[3]) / LATO; } U.push(a, b); }
      if (q.pelle) for (let e = 0; e < 4; e++) { SI.push(A.skinIndex.array[i * 4 + e] + q.osso); SW.push(A.skinWeight.array[i * 4 + e]); } else { SI.push(q.osso, 0, 0, 0); SW.push(255, 0, 0, 0); }
    }
    tot += mappa.size;
  }
  const B = (a, T2, k, norm) => new THREE.BufferAttribute(T2.from(a), k, norm), cl = (a, lo, hi, k = 1) => a.map(x => clamp(Math.round(x * k), lo, hi)), at = { position: B(P, Float32Array, 3), normal: B(cl(N, -127, 127), Int8Array, 4, true), aCol: B(cl(K, 0, 255), Uint8Array, 4, true), aTip: B(cl(T, 0, 255), Uint8Array, 4), aImm: B(cl(U, 0, 65535, 65535), Uint16Array, 2, true), skinIndex: B(SI, Uint8Array, 4), skinWeight: B(SW, Uint8Array, 4, true) };
  return idx.map(J => { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new THREE.BufferAttribute(tot > 65535 ? Uint32Array.from(J) : Uint16Array.from(J), 1)); g.boundingSphere = new THREE.Sphere(V(0, Z.sfera[0], 0), Z.sfera[1]); return g; });
}

// il primo di ogni classe prepara forma e immagine per tutti
function classe(m) { const id = m.Z.id; if (FATTE[id]) return FATTE[id]; arma(id); const ossa = OSSA.length + (m.handles.length > 2 ? ALTRE.length : 0); return FATTE[id] = { ossa, IMM: immagine(m), G: prepara(m, ossa) }; }
const MAN = [O.manigliaL, O.manigliaR, O.manigliaL2, O.manigliaR2], FILI = [O.filoL, O.filoR, O.filoL2, O.filoR2], num = v => { const s = String(v); return /[.e]/.test(s) ? s : s + '.'; };
function stoffa(u, Z, IMM) {
  const m = new THREE.MeshStandardMaterial({ roughness: .5, envMapIntensity: .92, side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'leggera' + Z.id; const { numero: [nx, ny, nl, nh], riga: [rq, ro, ra, rb] } = Z.fianco; // il numero sulla prua e la riga: dove li mette la scheda di disegno
  m.onBeforeCompile = s => {
    bagna(s); Object.assign(s.uniforms, u, { uImm: { value: IMM } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol,aTip; attribute vec2 aImm; uniform vec2 uAlb; varying vec4 vCo; varying vec2 vUi; varying vec3 vM; flat varying vec4 vTi;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vCo=vec4(aCol.rgb*aCol.rgb,aCol.a); vUi=aImm; vTi=aTip; vM=position; if(aTip.x>4.5){ transformed.x+=uAlb.x*(aImm.x*2.3-1.3); transformed.z+=uAlb.y*aImm.y; }');
    s.fragmentShader = 'uniform sampler2D uImm,uDec; uniform vec3 uTin[4]; varying vec4 vCo; varying vec2 vUi; varying vec3 vM; flat varying vec4 vTi;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      vec3 C=vCo.rgb; float AOV=vCo.a, bagnato=0., tipo=vTi.x; vec3 tinta=uTin[int(vTi.w+.5)]; vec4 fo=texture2D(uImm,vUi);
      if(tipo>.5&&tipo<1.5){ C=vec3(.832,.846,.842)*(1.-.136*smoothstep(.20,.02,vM.y)*step(0.,vM.y)); vec2 q=vec2((vM.x-${num(nx)})/${num(nl)},(vM.y-${num(ny)})/${num(nh)}); if(vM.z<0.) q.x=1.-q.x; vec4 d=texture2D(uDec,q); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&abs(vM.z)>.02) C=mix(C,d.rgb,d.a);
        float f=max(fwidth(vM.y),.0008); C=mix(C,vec3(.055,.16,.30),(1.-smoothstep(.0045,.0045+f,abs(vM.y-(${num(rq)}+${num(ro)}*sin(vM.x*1.1)))))*step(${num(ra)},vM.x)*step(vM.x,${num(rb)})*.9*min(1.,.009/f+.25)); float qa=vWy.y-peloQui(); bagnato=smoothstep(.24+.10*smoothstep(-.5,1.8,vM.x),.02,qa); C*=1.-.13*bagnato-.30*exp(-abs(qa-.02)/.028); }
      else if(tipo>1.5&&tipo<2.5){ C*=fo.rgb; AOV*=fo.a; } else if(tipo>2.5&&tipo<3.5){ float k=fo.a*2.-1.; C*=2.*fo.rgb*mix(vec3(1.),tinta,smoothstep(.06,.9,-k))*mix(vec3(1.),uTin[int(vTi.w+1.5)],smoothstep(.06,.9,k)); }
      diffuseColor.rgb=C;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(vTi.y/255.,.15,bagnato);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vTi.z/255.;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float ao=AOV; reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=clamp(ao*1.25,0.,1.)*mix(.35,1.,ao); reflectedLight.directDiffuse*=mix(.72,1.,ao); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if(tipo>.5&&tipo<1.5) totalEmissiveRadiance+=diffuseColor.rgb*vec3(.022,.044,.046)*smoothstep(1.1,.05,vWy.y-peloQui());');
  }; return m;
}
const PROF = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), UP = V(0, 1, 0), a = V(), b = V(), d = V(), g = V(), ID = new THREE.Matrix4();

export class Leggera {
  // m: il modello vero (BoatModel), che da' ossa, vele, pose e misure; o: i colori
  constructor(m, o) {
    const F = this.F = classe(m), c = v => new THREE.Color(v); this.m = m; this.u = { uAlb: { value: new THREE.Vector2() }, uTin: { value: [c(o.helm), c(o.helmA), c(o.crew), c(o.crewA)] }, uDec: { value: m.dec } }; this.pose = Array.from({ length: F.ossa }, () => new THREE.Bone()); for (const q of this.pose) q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false;
    const tutte = this.tutte = [...this.pose, ...m.helm.bones, ...m.crew.bones], k = this.sk = new THREE.Skeleton(tutte, tutte.map(() => new THREE.Matrix4())); this.nuova = true;
    k.update = () => { if (!this.nuova) return; this.nuova = false; const A = k.boneMatrices; for (let i = 0; i < tutte.length; i++) tutte[i].matrixWorld.toArray(A, i * 16); if (k.boneTexture) k.boneTexture.needsUpdate = true; }; // le ossa sono gia' matrici finite: basta copiarle, e solo quando la posa cambia
    const q = this.corpo = new THREE.SkinnedMesh(F.G[0], stoffa(this.u, m.Z, F.IMM)); q.name = 'leggera'; q.bindMode = 'detached'; q.bind(k, new THREE.Matrix4()); q.frustumCulled = false; q.castShadow = q.receiveShadow = true; q.customDepthMaterial = PROF; q.matrixAutoUpdate = false; this.fitta = 0;
  }
  densita(k) { if (this.fitta === k) return; this.fitta = k; this.corpo.geometry = this.F.G[k]; }
  // nel riflesso sull'acqua mossa basta una densita' piu' in la'
  riflesso(si) { this.corpo.geometry = this.F.G[si ? Math.min(2, this.fitta + 1) : this.fitta]; }
  tratto(i, da, a1) { const q = this.pose[i]; d.subVectors(a1, da); const l = d.length() || 1e-4; q.position.addVectors(da, a1).multiplyScalar(.5); q.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); q.scale.set(1, l, 1); q.matrixWorld.compose(q.position, q.quaternion, q.scale); }
  via(i) { this.pose[i].matrixWorld.makeScale(1e-6, 1e-6, 1e-6); }
  // una scotta da un punto a un altro, molle di tanti metri; giu: il basso visto dalla barca
  curva(i, da, a1, molle, giu) { const P = this.pose, q = P[i]; d.subVectors(a1, da).normalize(); q.quaternion.setFromUnitVectors(UP, d); q.scale.setScalar(1); q.matrixWorld.compose(da, q.quaternion, q.scale); P[i + 1].matrixWorld.compose(a1, q.quaternion, q.scale); const e = P[i + 2].matrixWorld.elements; e.fill(0); e[12] = giu.x * molle; e[13] = giu.y * molle; e[14] = giu.z * molle; }
  // la posa di questo istante: dopo BoatModel.update, che ha mosso boma, timone, vele e persone
  posa(q) {
    const m = this.m, P = this.pose, su = (i, o) => { o.updateMatrix(); P[i].matrixWorld.copy(o.matrix); }, S = m.people, A = m.a, vela = q.mode === 'sail', R = m.rig; this.nuova = true; this.u.uAlb.value.set(R.bend, R.r.cade || 0); P[0].matrixWorld.copy(ID); su(O.boma, m.boom); su(O.timone, m.rud); su(O.deriva, m.board); su(O.palo, m.pole); su(O.carrello, m.car); su(O.vento, m.vane);
    if (m.vang) { m.puntone(q); su(O.vang, m.vang); } else { const h = 1.98 - BOOM - .04, L = Math.hypot(h, .62), sp = Math.sin(m.bp), x = h * sp + Math.sqrt(Math.max(.01, L * L - h * h * (1 - sp * sp))); this.tratto(O.vang, m.onBoom(-x, .040), a.set(mastX(1.98) - .038 + R.bend * FLEX(1.98), 1.98, 0)); }
    if (m.ext2) { m.dueStick(q, .05, vela); su(O.stick, m.ext); su(O.impugna, m.extG); su(O.stick2, m.ext2); su(O.impugna2, m.ext2G); } else { const tiene = vela ? S.stick : m.mare.barra?.mano; if (tiene) { b.subVectors(tiene, A.tip); const L0 = b.length(), L = Math.max(1.06, L0 + .05); b.divideScalar(L0 || 1); const f = a.copy(A.tip).addScaledVector(b, L).clone(); this.tratto(O.stick, A.tip, f); this.tratto(O.impugna, a.copy(A.tip).addScaledVector(b, L - .30), f); } else { this.tratto(O.stick, A.tip, a.set(-.62, .30, .36)); this.via(O.impugna); } }
    const giu = g.copy(m.wu).negate(), cM = clamp(q.load.main / 260, 0, 1), cG = clamp(q.load.gen / 320, 0, 1); if (m.briglia) { const Z = m.Z, [k1, k2] = Z.scotta.boma, pm = m.onBoom(-(k1 + k2) / 2, -.074), al = m.onBoom(-k1, -.074), bl = m.onBoom(-k2, -.074), giu2 = V(...Z.briglia.apice).addScaledVector(giu, .9), dv = m.tiraBriglia(vela ? pm.lerp(giu2, .10 * (1 - cM)) : giu2, giu, 1), bz = m.apice.clone().addScaledVector(dv, .048); su(O.bozzello, m.briglia); Z.briglia.piedi.forEach(([x, y, z], i) => this.tratto(O.gamba0 + i, a.set(x, y, z), m.apice)); this.curva(O.scotta, A.mid, vela && S.main ? S.main[0] : a.set(-1.05, .14, .1), .012 + (1 - cM) * .10, giu); this.tratto(O.briglia, al, bz); this.tratto(O.briglia2, bl, bz); } else { this.curva(O.scotta, A.mid, vela && S.main ? S.main[0] : a.set(-.75, .20, .1), .012 + (1 - cM) * .10, giu); this.tratto(O.briglia, a.set(-1.58, .455, .010), m.onBoom(-1.86, -.072, .010)); this.tratto(O.briglia2, a.set(-1.58, .455, -.010), m.onBoom(-1.92, -.03, -.010)); }
    if (q.hoist > .70 && R.clew) this.curva(O.scottaG, R.clew, SHOULDER(m.ls), .01 + (1 - cG) * .14, giu); else for (let i = 0; i < 3; i++) this.via(O.scottaG + i);
    // trapezio: i cavi dalla testa delle sartie agli anelli e le maniglie, dove li mette BoatModel.trapezi
    m.Z.fili.forEach(({ s, chi }, i) => { const { p, d: v, hd, T } = (chi === 'helm' ? m.people.cavoH : m.people.cavo).q[s]; this.tratto(FILI[i], p, T); const H = P[MAN[i]]; H.position.copy(hd); H.quaternion.setFromUnitVectors(UP, v); H.rotateY(Math.PI / 2); H.matrixWorld.compose(H.position, H.quaternion, H.scale); });
  }
}
export const forma = (k, id = '29er') => FATTE[id].G[k], triangoli = (id = '29er') => (FATTE[id]?.G || []).map(g => g.index.count / 3);
