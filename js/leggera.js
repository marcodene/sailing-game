// La barca delle altre vista da qualche metro in poi: scafo, alberatura, appendici, fili e due persone in un disegno solo. Le ossa, le pose e i conti sono quelli del modello vero (boat3d.js): cambia soltanto quanto e' fitta la superficie.
// Geometria e immagine (coperta, visi, giubbino, tela) sono una sola per tutte le barche. Ogni barca ha quattro colori suoi, la striscia col numero e le sue ossa.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
import { V, bagna, immagini, riquadro, mastX, BOOM, HOUNDS, SHOULDER } from './hull3d.js';
import { FLEX } from './sails.js';
import { magra } from './magra.js';
// pezzi che si muovono da soli; dopo di loro vengono le ossa del timoniere e quelle del prodiere
const OSSA = ['scafo', 'boma', 'timone', 'deriva', 'palo', 'carrello', 'vang', 'stick', 'impugna', 'vento', 'filoL', 'filoR', 'manigliaL', 'manigliaR', 'briglia', 'briglia2', 'scotta', 'scotta1', 'scotta2', 'scottaG', 'scottaG1', 'scottaG2'], O = Object.fromEntries(OSSA.map((n, i) => [n, i]));
// lato del cubetto (metri) per le tre densita': da vicino, da trenta metri, da sessanta. 0: quella densita' non ce l'ha. Il segno meno: non si guarda da che parte e' girata la superficie
const FITTA = { scafo: [.028, .10, -.17], gente: [.026, .050, -.095], testa: [.022, .042, .070], lenti: [.010, .022, .045], tubi: [.026, .09, .16], minuti: [.045, 0, 0], tasche: [.05, .13, -.24] };
// come si colora: 1 fiancata, 2 colore preso dall'immagine, 3 giubbino, 4 muta con i pannelli, 5 albero che si flette, 0 tinta unita
const LISCIO = 0, FIANCO = 1, FOTO = 2, GIUBBINO = 3, MUTA = 4, ALBERO = 5;
// l'immagine comune: dove sta ogni pezzo, in pixel
const LATO = 1024, POSTO = { coperta: [0, 0, 1024, 416], giubbino: [0, 432, 512, 256], timoniere: [528, 432, 256, 256], prodiere: [0, 704, 256, 256], tela: [272, 704, 256, 128] };
let G = null, IMM = null; const srgb = c => (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055);

function immagine(m) {
  const D = new Uint8Array(LATO * LATO * 4).fill(255), c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d', { willReadFrequently: true });
  const legge = (im, w, h) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
  const metti = ([x, y, w, h], f) => { const o = [0, 0, 0, 255]; for (let j = -8; j < h + 8; j++) for (let i = -8; i < w + 8; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= LATO || Y >= LATO) continue; f(clamp(i, 0, w - 1), clamp(j, 0, h - 1), o); D.set(o, (Y * LATO + X) * 4); } }; // otto pixel di bordo ripetuto: da lontano un pezzo non si mescola col vicino
  { const T = immagini(), P = POSTO.coperta, [, , w, h] = P, a = legge(T.deck.image, w, h), b = legge(T.deckM.image, w, h); metti(P, (i, j, o) => { const k = (j * w + i) * 4; o[0] = a[k]; o[1] = a[k + 1]; o[2] = a[k + 2]; o[3] = b[k + 2]; }); } // alfa: ombra degli angoli
  for (const [n, s] of [['timoniere', m.helm], ['prodiere', m.crew]]) { const P = POSTO[n], w = P[2], a = legge(s.mats.face.map.image, w, w); metti(P, (i, j, o) => { const k = (j * w + i) * 4; o[0] = a[k]; o[1] = a[k + 1]; o[2] = a[k + 2]; o[3] = 255; }); }
  { // giubbino: rosso quanto schiarisce il colore della barca, verde il grigio di cinture e cerniera, blu dove va il colore
    const [, , W, H] = POSTO.giubbino, y = v => H * (1 - v), k = W / 1024, buio = q => `rgb(0,${q},0)`, R = (x, a, w, h, col) => { g.fillStyle = col; g.fillRect(x, a, w, h); }; g.setTransform(1, 0, 0, -1, 0, H); g.globalCompositeOperation = 'source-over'; R(0, 0, W, H, 'rgb(255,0,255)');
    for (const u of [.25, .75]) { g.fillStyle = buio(25); g.beginPath(); g.moveTo(W * (u - .045), H); g.lineTo(W * (u - .055), 0); g.lineTo(W * (u + .055), 0); g.lineTo(W * (u + .045), H); g.fill(); } g.globalCompositeOperation = 'multiply'; for (const u of [.35, .65]) R(W * u - 26 * k, 0, 52 * k, H, 'rgb(214,214,255)'); const solco = (x0, y0, x1, y1, w = 5) => { g.strokeStyle = 'rgb(148,148,255)'; g.lineWidth = w * k; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    for (const v of [.30, .52, .72]) for (const [a, b] of [[.31, .485], [.515, .69], [0, .19], [.81, 1]]) solco(W * a, y(v), W * b, y(v)); for (const u of [.31, .69, .19, .81]) solco(W * u, y(.12), W * u, 0, 4); g.globalCompositeOperation = 'source-over';
    R(0, y(.145), W, H * .062, buio(17)); R(W * .494, 0, W * .012, H * .86, buio(17)); R(W * .4965, 0, W * .007, H * .86, buio(100)); R(W * .478, y(.158), W * .044, H * .088, buio(45)); R(W * .565, y(.655), W * .07, H * .05, buio(244)); for (const x of [.02, .85]) R(W * x, y(.66), W * .13, H * .035, buio(227));
    const a = g.getImageData(0, 0, W, H).data; metti(POSTO.giubbino, (i, j, o) => { const q = (j * W + i) * 4; o[0] = a[q]; o[1] = a[q + 1]; o[2] = a[q + 2]; o[3] = 255; });
  }
  { const [, , w, h] = POSTO.tela, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }; metti(POSTO.tela, (i, j, o) => { // tela della tasca del gennaker: righe scure e bordo arancio
      const u = (i + .5) / w, v = (j + .5) / h, f = v * 24 % 1, ln = ss(.30, .42, Math.abs(f - .5)), ue = Math.min(Math.abs(u), Math.abs(u - .5), Math.abs(u - .78), Math.abs(u - .80), Math.abs(u - .98)), or = Math.max(1 - ss(.050, .060, v), ss(.940, .950, v), 1 - ss(.026, .030, ue)); for (let e = 0; e < 3; e++) o[e] = 255 * srgb(lerp(lerp([.52, .58, .62][e], [.15, .17, .20][e], ln * .75), [.85, .105, .035][e], or)); o[3] = 255; }); }
  const t = new THREE.DataTexture(D, LATO, LATO); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// i pezzi del modello vero, ognuno con l'osso che lo porta, il modo di colorarlo e quanto si sfoltisce
function pezzi(m) {
  const L = [], C = (c, k = 1) => [c.r * k, c.g * k, c.b * k], piu = (mesh, osso, fam, o = {}) => { const t = mesh.material, B = mesh.geometry; L.push({ g: B, osso, fam, tipo: LISCIO, col: t.color ? C(t.color) : [1, 1, 1], ru: t.roughness ?? .5, me: t.metalness ?? 0, pal: 0, ...o }); };
  const gruppo = (g, osso, albero) => { for (const q of g.children) { const n = q.name, mini = /^(strap|cord|steel|orange)$/.test(n); if (n === 'gel') piu(q, osso, 'scafo', { tipo: FIANCO, col: [1, 1, 1], ru: .19 }); else if (n === 'deck') piu(q, osso, 'scafo', { tipo: FOTO, posto: 'coperta', piano: true, bianco: true, col: [1, 1, 1], ru: .5 }); else if (n === 'mesh') piu(q, osso, 'tasche', { tipo: FOTO, posto: 'tela', bianco: true, col: [1, 1, 1] }); else piu(q, osso, albero ? 'tubi' : n === 'grip' ? 'tasche' : mini ? 'minuti' : 'tubi', albero ? { tipo: ALBERO, fuori: n === 'sleeve' ? .007 : 0 } : {}); } };
  gruppo(m.root.children.find(q => q.children?.some(x => x.name === 'gel')), 0); gruppo(m.mast, 0, true); gruppo(m.boom, O.boma); gruppo(m.rud, O.timone); gruppo(m.board, O.deriva); gruppo(m.pole, O.palo); gruppo(m.car, O.carrello); piu(m.gnav, O.vang, 'tubi'); piu(m.ext, O.stick, 'tubi'); piu(m.extG, O.impugna, 'tubi'); m.strallo.updateMatrix(); piu(m.strallo, 0, 'tubi', { M: m.strallo.matrix.clone() });
  m.handles.forEach((h, i) => { for (const q of h.children) piu(q, i ? O.manigliaR : O.manigliaL, 'minuti'); }); for (const q of m.vane.children) { q.updateMatrix(); piu(q, O.vento, 'minuti', { M: q.matrix.clone(), ru: .9 }); }
  const filo = (r, osso, col) => L.push({ g: new THREE.CylinderGeometry(r, r, 1, 4, 1, true), osso, fam: 'fili', tipo: LISCIO, col, ru: .8, me: 0, pal: 0 }), chiaro = [.60, .65, .70], blu = new THREE.Color('#dfe6ec'), verde = new THREE.Color('#2fcf8a'); filo(.0026, O.filoL, chiaro); filo(.0026, O.filoR, chiaro); filo(.0040, O.briglia, C(blu)); filo(.0040, O.briglia2, C(blu)); L.push({ ...cima(.0040, O.scotta), col: C(blu) }, { ...cima(.0044, O.scottaG), col: C(verde) });
  [m.helm, m.crew].forEach((s, i) => { const B = s.d.g, base = OSSA.length + i * s.bones.length; s.d.groups.forEach((n, k) => { const t = s.mats[n], q = B.groups[k], o = { osso: base, pelle: true, col: [1, 1, 1], ru: t.roughness, me: t.metalness, pal: i * 2 }, g = new THREE.BufferGeometry(); for (const a in B.attributes) g.setAttribute(a, B.attributes[a]); g.setIndex(new THREE.BufferAttribute(B.index.array.subarray(q.start, q.start + q.count), 1)); // un gruppo per volta: si sfoltisce solo quello che serve
      if (/^(face|hair|cap)$/.test(n)) o.fam = 'testa'; if (n === 'lens') { o.fam = 'lenti'; o.fuori = .005; } else if (n === 'cap') o.fuori = .003; else if (n === 'face') Object.assign(o, { tipo: FOTO, posto: s.who }); else if (n === 'vest') Object.assign(o, { tipo: GIUBBINO, posto: 'giubbino' }); else if (n === 'suit') Object.assign(o, { tipo: MUTA, pal: i * 2 + 1 }); L.push({ g, fam: 'gente', tipo: LISCIO, ...o }); }); });
  return L;
}
// una scotta con la sua pancia: anelli fra due capi, che pesano sull'osso di partenza, su quello d'arrivo e su un terzo che porta solo lo scarto verso il basso
function cima(r, osso, n = 9) {
  const g = new THREE.BufferGeometry(), P = [], N = [], S = [], W = [], I = []; for (let i = 0; i < n; i++) { const t = i / (n - 1); for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); P.push(c * r, 0, s * r); N.push(c, 0, s); S.push(osso, osso + 1, osso + 2, 0); W.push(Math.round(255 * (1 - t)), 255 - Math.round(255 * (1 - t)), Math.round(255 * 4 * t * (1 - t)), 0); if (i) { const k = i * 4 + j, q = i * 4 + (j + 1) % 4; I.push(k - 4, k, q, k - 4, q, q - 4); } } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint8Array.from(S), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(Uint8Array.from(W), 4, true)); g.setIndex(I); return { g, osso: 0, fam: 'fili', pelle: true, tipo: LISCIO, ru: .8, me: 0, pal: 0 };
}
function prepara(m) {
  const L = pezzi(m), DENS = [0, 1, 2], idx = DENS.map(() => []), R = riquadro(), v = V(), P = [], N = [], K = [], U = [], T = [], SI = [], SW = []; let tot = 0;
  for (const q of L) {
    const g = q.g, A = g.attributes, I = g.index, mappa = new Map(), un = i => { let k = mappa.get(i); if (k === undefined) mappa.set(i, k = tot + mappa.size); return k; };
    for (const d of DENS) { let J = I; if (q.fam !== 'fili') { const lato = FITTA[q.fam][d]; if (!lato) continue; J = magra(g, Math.abs(lato), lato < 0).index; } for (let i = 0; i < J.count; i++) idx[d].push(un(J.getX(i))); }
    const nm = q.M && new THREE.Matrix3().getNormalMatrix(q.M), P0 = q.posto && POSTO[q.posto], col = A.color, ao = A.aAO, ruo = A.normal;
    for (const i of mappa.keys()) {
      v.fromBufferAttribute(A.position, i); const x = v.x, y = v.y, z = v.z; if (q.M) v.applyMatrix4(q.M); P.push(v.x, v.y, v.z); v.fromBufferAttribute(ruo, i); if (nm) v.applyMatrix3(nm); v.normalize(); N.push(v.x * 127, v.y * 127, v.z * 127, 0); if (q.fuori) { const k = P.length - 3; P[k] += v.x * q.fuori; P[k + 1] += v.y * q.fuori; P[k + 2] += v.z * q.fuori; }
      const c = q.bianco || !col ? [1, 1, 1] : [col.getX(i), col.getY(i), col.getZ(i)]; for (let e = 0; e < 3; e++) K.push(255 * Math.sqrt(clamp(c[e] * q.col[e], 0, 1))); K.push(255 * (ao ? ao.getX(i) : 1)); T.push(q.tipo, 255 * q.ru, 255 * q.me, q.pal);
      if (q.tipo === ALBERO) U.push((FLEX(y) + 1.3) / 2.3, smooth(2.5, 6.5, y)); else { let a = 0, b = 0; if (q.piano) { a = (x - R[0]) * R[2]; b = (z - R[1]) * R[3]; } else if (A.uv) { a = A.uv.getX(i); b = A.uv.getY(i); } if (P0) { a = (P0[0] + clamp(a, 0, 1) * P0[2]) / LATO; b = (P0[1] + clamp(b, 0, 1) * P0[3]) / LATO; } U.push(a, b); }
      if (q.pelle) for (let e = 0; e < 4; e++) { SI.push(A.skinIndex.array[i * 4 + e] + q.osso); SW.push(A.skinWeight.array[i * 4 + e]); } else { SI.push(q.osso, 0, 0, 0); SW.push(255, 0, 0, 0); }
    }
    tot += mappa.size;
  }
  const B = (a, T2, k, norm) => new THREE.BufferAttribute(T2.from(a), k, norm), cl = (a, lo, hi, k = 1) => a.map(x => clamp(Math.round(x * k), lo, hi)), at = { position: B(P, Float32Array, 3), normal: B(cl(N, -127, 127), Int8Array, 4, true), aCol: B(cl(K, 0, 255), Uint8Array, 4, true), aTip: B(cl(T, 0, 255), Uint8Array, 4), aImm: B(cl(U, 0, 65535, 65535), Uint16Array, 2, true), skinIndex: B(SI, Uint8Array, 4), skinWeight: B(SW, Uint8Array, 4, true) };
  return idx.map(J => { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new THREE.BufferAttribute(tot > 65535 ? Uint32Array.from(J) : Uint16Array.from(J), 1)); g.boundingSphere = new THREE.Sphere(V(0, 2.6, 0), 6.2); return g; });
}

function stoffa(u) {
  const m = new THREE.MeshStandardMaterial({ roughness: .5, envMapIntensity: .92, side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'leggera';
  m.onBeforeCompile = s => {
    bagna(s); Object.assign(s.uniforms, u, { uImm: { value: IMM } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol,aTip; attribute vec2 aImm; uniform vec2 uAlb; varying vec4 vCo; varying vec2 vUi; varying vec3 vM; flat varying vec4 vTi;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vCo=vec4(aCol.rgb*aCol.rgb,aCol.a); vUi=aImm; vTi=aTip; vM=position; if(aTip.x>4.5){ transformed.x+=uAlb.x*(aImm.x*2.3-1.3); transformed.z+=uAlb.y*aImm.y; }');
    s.fragmentShader = 'uniform sampler2D uImm,uDec; uniform vec3 uTin[4]; varying vec4 vCo; varying vec2 vUi; varying vec3 vM; flat varying vec4 vTi;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      vec3 C=vCo.rgb; float AOV=vCo.a, bagnato=0., tipo=vTi.x; vec3 tinta=uTin[int(vTi.w+.5)]; vec4 fo=texture2D(uImm,vUi);
      if(tipo>.5&&tipo<1.5){ C=vec3(.832,.846,.842)*(1.-.136*smoothstep(.20,.02,vM.y)*step(0.,vM.y)); vec2 q=vec2((vM.x-1.22)/.74,(vM.y-.13)/.235); if(vM.z<0.) q.x=1.-q.x; vec4 d=texture2D(uDec,q); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&abs(vM.z)>.02) C=mix(C,d.rgb,d.a);
        float f=max(fwidth(vM.y),.0008); C=mix(C,vec3(.055,.16,.30),(1.-smoothstep(.0045,.0045+f,abs(vM.y-(.345+.012*sin(vM.x*1.1)))))*step(-1.7,vM.x)*step(vM.x,2.12)*.9*min(1.,.009/f+.25)); float qa=vWy.y-uAcq.x; bagnato=smoothstep(.24+.10*smoothstep(-.5,1.8,vM.x),.02,qa); C*=1.-.13*bagnato-.30*exp(-abs(qa-.02)/.028); }
      else if(tipo>1.5&&tipo<2.5){ C*=fo.rgb; AOV*=fo.a; } else if(tipo>2.5&&tipo<3.5) C*=mix(vec3(fo.g),tinta*fo.r,fo.b);
      else if(tipo>3.5&&tipo<4.5){ float pd=(vUi.x-.5)*.2, sd=vUi.y*.1, a=max(fwidth(pd),.0004); C=mix(C,tinta,smoothstep(-a,a,pd)*.92); float ln=1.-smoothstep(.0010,.0010+max(a,.0006),abs(pd)), l2=1.-smoothstep(.0011,.0011+max(fwidth(sd),.0006),abs(sd-.002)); C=mix(C,vec3(.10,.105,.115),max(ln*.8,l2*.55)*min(1.,.004/a)); }
      diffuseColor.rgb=C;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(vTi.y/255.,.15,bagnato);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vTi.z/255.;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n { float ao=AOV; reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=clamp(ao*1.25,0.,1.)*mix(.35,1.,ao); reflectedLight.directDiffuse*=mix(.72,1.,ao); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if(tipo>.5&&tipo<1.5) totalEmissiveRadiance+=diffuseColor.rgb*vec3(.022,.044,.046)*smoothstep(1.1,.05,vWy.y-uAcq.x);');
  }; return m;
}
const PROF = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), UP = V(0, 1, 0), a = V(), b = V(), d = V(), g = V(), ID = new THREE.Matrix4();

export class Leggera {
  // m: il modello vero (BoatModel), che da' ossa, vele, pose e misure; o: i colori
  constructor(m, o) {
    IMM ||= immagine(m); G ||= prepara(m); const c = v => new THREE.Color(v); this.m = m; this.u = { uAlb: { value: new THREE.Vector2() }, uTin: { value: [c(o.helm), c(o.helmA), c(o.crew), c(o.crewA)] }, uDec: { value: m.dec } }; this.pose = OSSA.map(() => new THREE.Bone()); for (const q of this.pose) q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false;
    const tutte = this.tutte = [...this.pose, ...m.helm.bones, ...m.crew.bones], k = this.sk = new THREE.Skeleton(tutte, tutte.map(() => new THREE.Matrix4())); this.nuova = true;
    k.update = () => { if (!this.nuova) return; this.nuova = false; const A = k.boneMatrices; for (let i = 0; i < tutte.length; i++) tutte[i].matrixWorld.toArray(A, i * 16); if (k.boneTexture) k.boneTexture.needsUpdate = true; }; // le ossa sono gia' matrici finite: basta copiarle, e solo quando la posa cambia
    const q = this.corpo = new THREE.SkinnedMesh(G[0], stoffa(this.u)); q.name = 'leggera'; q.bindMode = 'detached'; q.bind(k, new THREE.Matrix4()); q.frustumCulled = false; q.castShadow = q.receiveShadow = true; q.customDepthMaterial = PROF; q.matrixAutoUpdate = false; this.fitta = 0;
  }
  densita(k) { if (this.fitta === k) return; this.fitta = k; this.corpo.geometry = G[k]; }
  // nel riflesso sull'acqua mossa basta una densita' piu' in la'
  riflesso(si) { this.corpo.geometry = G[si ? Math.min(2, this.fitta + 1) : this.fitta]; }
  tratto(i, da, a1) { const q = this.pose[i]; d.subVectors(a1, da); const l = d.length() || 1e-4; q.position.addVectors(da, a1).multiplyScalar(.5); q.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); q.scale.set(1, l, 1); q.matrixWorld.compose(q.position, q.quaternion, q.scale); }
  via(i) { this.pose[i].matrixWorld.makeScale(1e-6, 1e-6, 1e-6); }
  // una scotta da un punto a un altro, molle di tanti metri; giu: il basso visto dalla barca
  curva(i, da, a1, molle, giu) { const P = this.pose, q = P[i]; d.subVectors(a1, da).normalize(); q.quaternion.setFromUnitVectors(UP, d); q.scale.setScalar(1); q.matrixWorld.compose(da, q.quaternion, q.scale); P[i + 1].matrixWorld.compose(a1, q.quaternion, q.scale); const e = P[i + 2].matrixWorld.elements; e.fill(0); e[12] = giu.x * molle; e[13] = giu.y * molle; e[14] = giu.z * molle; }
  // la posa di questo istante: dopo BoatModel.update, che ha mosso boma, timone, vele e persone
  posa(q) {
    const m = this.m, P = this.pose, su = (i, o) => { o.updateMatrix(); P[i].matrixWorld.copy(o.matrix); }, S = m.people, A = m.a, vela = q.mode === 'sail', R = m.rig; this.nuova = true; this.u.uAlb.value.set(R.bend, R.r.cade || 0); P[0].matrixWorld.copy(ID); su(O.boma, m.boom); su(O.timone, m.rud); su(O.deriva, m.board); su(O.palo, m.pole); su(O.carrello, m.car); su(O.vento, m.vane);
    { const h = 1.98 - BOOM - .04, L = Math.hypot(h, .62), sp = Math.sin(m.bp), x = h * sp + Math.sqrt(Math.max(.01, L * L - h * h * (1 - sp * sp))); this.tratto(O.vang, m.onBoom(-x, .040), a.set(mastX(1.98) - .038 + R.bend * FLEX(1.98), 1.98, 0)); }
    const tiene = vela ? S.stick : m.mare.barra?.mano; if (tiene) { b.subVectors(tiene, A.tip); const L0 = b.length(), L = Math.max(1.06, L0 + .05); b.divideScalar(L0 || 1); const f = a.copy(A.tip).addScaledVector(b, L).clone(); this.tratto(O.stick, A.tip, f); this.tratto(O.impugna, a.copy(A.tip).addScaledVector(b, L - .30), f); } else { this.tratto(O.stick, A.tip, a.set(-.62, .30, .36)); this.via(O.impugna); }
    const giu = g.copy(m.wu).negate(), cM = clamp(q.load.main / 260, 0, 1), cG = clamp(q.load.gen / 320, 0, 1); this.curva(O.scotta, A.mid, vela && S.main ? S.main[0] : a.set(-.75, .20, .1), .012 + (1 - cM) * .10, giu); this.tratto(O.briglia, a.set(-1.58, .455, .010), m.onBoom(-1.86, -.072, .010)); this.tratto(O.briglia2, a.set(-1.58, .455, -.010), m.onBoom(-1.92, -.03, -.010));
    if (q.hoist > .70 && R.clew) this.curva(O.scottaG, R.clew, SHOULDER(m.ls), .01 + (1 - cG) * .14, giu); else for (let i = 0; i < 3; i++) this.via(O.scottaG + i);
    // trapezio: il filo va dalla testa delle sartie al gancio di chi e' fuori, oppure pende vicino alla sartia
    const lato = Math.sign(q.crewY) || 1, fuori = m.wired = vela && !q.gat && (q.trap > .02 || q.trapPhase === 'hook' || !!q.cavo), mano = q.cavo ? m.mare.r?.crew?.mano : S.onHandle; // cavo: ha perso i piedi e pende dal filo
    [-1, 1].forEach((s, i) => { const T = A.top(s), on = fuori && s === lato, f = on ? m.crew.waist : a.set(-.20, .80, s * .80); b.subVectors(T, f).normalize(); const h = on && mano ? m.crew.hands[mano] : f.clone().addScaledVector(b, on ? .47 : .20); this.tratto(i ? O.filoR : O.filoL, f, T); const H = P[i ? O.manigliaR : O.manigliaL]; H.position.copy(h); H.quaternion.setFromUnitVectors(UP, b); H.rotateY(Math.PI / 2); H.matrixWorld.compose(H.position, H.quaternion, H.scale); });
  }
}
export const forma = k => G[k], triangoli = () => (G || []).map(g => g.index.count / 3);
