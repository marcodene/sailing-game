// Scafo, antenne e ferramenta modellati in Blender (tools/boat.py): caricamento, materiali, cime, quote di coperta
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp } from './wind.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const dec = (s, A) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new A(u.buffer); };
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
let B = null; const TEX = {};
async function image(url, srgb) { const im = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none' }); const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; }
export async function loadBoat(dir = 'data/') {
  const [j, a, m] = await Promise.all([fetch(dir + 'boat.json').then(r => r.json()), image(dir + 'deck.webp', true), image(dir + 'deck_m.webp', false)]); TEX.deck = a; TEX.deckM = m; B = { geo: {}, tex: j.tex, sec: j.sezioni };
  for (const p in j.parts) { B.geo[p] = {}; for (const mt in j.parts[p]) B.geo[p][mt] = geometry(j.parts[p][mt]); } const q = j.quote; B.q = { ...q, d: dec(q.d, Uint8Array) }; return B;
}
function geometry(d) {
  const n = d.n, q = dec(d.pos, Uint16Array), c = dec(d.col, Uint8Array), u = dec(d.uv, Uint16Array), P = new Float32Array(n * 3), C = new Float32Array(n * 3), A = new Float32Array(n), U = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { for (let e = 0; e < 3; e++) { P[i * 3 + e] = lerp(d.lo[e], d.hi[e], q[i * 3 + e] / 65535); C[i * 3 + e] = LIN[c[i * 4 + e]]; } A[i] = c[i * 4 + 3] / 255; U[i * 2] = lerp(d.ul[0], d.uh[0], u[i * 2] / 65535); U[i * 2 + 1] = lerp(d.ul[1], d.uh[1], u[i * 2 + 1] / 65535); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(dec(d.nor, Int8Array), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aAO', new THREE.BufferAttribute(A, 1)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(dec(d.idx, n > 65535 ? Uint32Array : Uint16Array), 1)); return g;
}
// sezioni dello scafo per l'acqua: mezza larghezza e quota della falchetta, chiglia, spigolo
export function sectionTex() { const n = B.sec.length, d = new Float32Array(n * 4); B.sec.forEach((r, i) => d.set(r, i * 4)); const t = new THREE.DataTexture(Uint16Array.from(d, THREE.DataUtils.toHalfFloat), n, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
// quota di fondo, trave o falchetta sotto un punto della barca
export function deckY(x, z) { const q = B.q, u = clamp((x - q.x[0]) / (q.x[1] - q.x[0]) * (q.w - 1), 0, q.w - 1.001), v = clamp((z - q.z[0]) / (q.z[1] - q.z[0]) * (q.h - 1), 0, q.h - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, d = (p, r) => q.d[r * q.w + p]; return lerp(q.lo, q.hi, lerp(lerp(d(i, j), d(i + 1, j), a), lerp(d(i, j + 1), d(i + 1, j + 1), a), b) / 255); }
export const ZB = .815, trackX = z => .396 + .040 * (Math.min(Math.abs(z), .5) / .5) ** 2, trackY = z => .275 + .205 * (Math.abs(z) / ZB) ** 1.45, mastX = y => .300 - .046 * (y - .28) - .0030 * (y - .28) ** 2;
export const BOOM = 1.28, HOUNDS = 4.75, RUDX = -2.40, SHOULDER = s => V(-.045, .512, s * .765);

// Sotto il pelo dell'acqua i colori si spengono verso il verde del lago: vale per scafo, deriva, persone e vele
export const ACQUA = [.0065, .062, .070], ACQ = { value: new THREE.Vector4(-99, 0, 0, 0) }; // x quota dell'acqua alla barca, y pendenza verso prua (con z, w = direzione della prua)
export function bagna(s) {
  s.uniforms.uAcq = ACQ; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWy;').replace('#include <project_vertex>', '#include <project_vertex>\n vWy=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader = `varying vec3 vWy; uniform vec4 uAcq; vec3 sotto(vec3 c){ float d=uAcq.x-.05-vWy.y; if(d<=0.) return c; vec3 k=exp(-d*vec3(3.1,1.05,1.25)); return c*k*mix(vec3(1.),vec3(.52,.80,.80),smoothstep(0.,.12,d))+vec3(${ACQUA.map(v => v.toFixed(4)).join(',')})*(1.-k); }\n` + s.fragmentShader.replace('#include <tonemapping_fragment>', ' gl_FragColor.rgb=sotto(gl_FragColor.rgb);\n#include <tonemapping_fragment>');
}
const AOF = `#include <aomap_fragment>
 { float ao=AOV; reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=clamp(ao*1.25,0.,1.)*mix(.35,1.,ao); reflectedLight.directDiffuse*=mix(.72,1.,ao); }`;
// --- vetroresina: coperta con la sua texture, fiancate con acqua che sale e riflessi del lago
export function gelcoat(hu, deck, decal) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .24, clearcoat: .75, clearcoatRoughness: .10, envMapIntensity: 1.05 }); const T = B.tex, U = { ...hu, uDeck: { value: TEX.deck }, uDeckM: { value: TEX.deckM }, uIsD: { value: deck ? 1 : 0 }, uDec: { value: decal }, uR: { value: new THREE.Vector4(T[0], T[2], 1 / (T[1] - T[0]), 1 / (T[3] - T[2])) } }; m.customProgramCacheKey = () => 'gel';
  m.onBeforeCompile = s => { bagna(s); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAO; varying float vAO; varying vec3 vM,vMW,vNW,vNM;').replace('#include <project_vertex>', '#include <project_vertex>\n vAO=aAO; vM=position; vNM=objectNormal; vMW=(modelMatrix*vec4(transformed,1.)).xyz; vNW=normalize(mat3(modelMatrix)*objectNormal);');
    s.fragmentShader = `varying float vAO; varying vec3 vM,vMW,vNW,vNM; uniform float uTm,uSpd,uIsD; uniform sampler2D uNz,uDeck,uDeckM,uDec; uniform vec3 uSunW; uniform vec4 uR;
      vec3 bmp(vec3 n, vec3 vp, float h){ vec3 sx=dFdx(vp), sy=dFdy(vp), r1=cross(sy,n), r2=cross(n,sx); float d=dot(sx,r1); return normalize(abs(d)*n-sign(d)*(dFdx(h)*r1+dFdy(h)*r2)); }\n` + s.fragmentShader.replace('#include <color_fragment>', `
      vec2 dU=(vM.xz-uR.xy)*uR.zw; vec3 dT=texture2D(uDeck,dU).rgb, dM=texture2D(uDeckM,dU).rgb; float az=abs(vM.z);
      float dirt=texture2D(uNz,vec2(vM.x*.55,vM.y*1.6+az*.4)).r, fin=texture2D(uNz,vM.xy*3.1).r; vec3 side=vec3(.86,.875,.87)*mix(.93,1.,dirt); side*=1.-.16*smoothstep(.20,.02,vM.y)*(.4+.9*fin)*step(.0,vM.y); // alone di lago sulla linea d'acqua
      { float sg=vM.z>0.?1.:-1.; vec2 q=vec2((vM.x-1.22)/.74,(vM.y-.13)/.235); if(sg<0.) q.x=1.-q.x; if(uIsD<.5&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&az>.02){ vec4 d=texture2D(uDec,vec2(q.x,q.y)); side=mix(side,d.rgb,d.a); } }
      side=mix(side,vec3(.055,.16,.30),(1.-smoothstep(.0045,.0045+max(fwidth(vM.y),.0008),abs(vM.y-(.345+.012*sin(vM.x*1.1)))))*step(-1.7,vM.x)*step(vM.x,2.12)*.9);
      diffuseColor.rgb=mix(side,dT,uIsD); float AOV=uIsD>.5?dM.b*mix(1.,vAO,.35):vAO;
      float qa=vMW.y-uAcq.x, wet=smoothstep(.24+.10*smoothstep(-.5,1.8,vM.x),.02,qa+(texture2D(uNz,vec2(vM.x*.9+uTm*.12,.3)).r-.5)*.30)*(1.-uIsD); diffuseColor.rgb*=1.-.13*wet-.30*exp(-abs(qa-.02)/.028)*(1.-uIsD); // fascia bagnata e filo scuro dove l'acqua tocca lo scafo
     `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor=mix(mix(.26,.16,fin),dM.g,uIsD); roughnessFactor=mix(roughnessFactor,.06,wet);`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float h=uIsD*dM.r*.0022+(1.-uIsD)*(texture2D(uNz,vM.xy*vec2(.9,1.6)).r*.0011+wet*texture2D(uNz,vec2(vM.x*2.2+uTm*.5,vM.y*7.)).r*.0030); normal=bmp(normal,-vViewPosition,h); }`).replace('#include <clearcoat_normal_fragment_maps>', '').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat*=1.-uIsD*smoothstep(.45,.8,dM.g);').replace('#include <aomap_fragment>', AOF).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float sd=smoothstep(.55,.0,vNW.y)*smoothstep(1.1,.05,vMW.y-uAcq.x); vec2 q=vec2(vMW.x-vMW.z,vMW.y*1.7+vMW.x*.3)*1.9; float c1=texture2D(uNz,q*.62+vec2(uTm*.10,-uTm*.16)).r,c2=texture2D(uNz,q*.81+vec2(-uTm*.13,-uTm*.11)+.4).r; float ca=pow(1.-min(abs(c1-c2)*9.,1.),2.)*smoothstep(.75,.10,vMW.y); totalEmissiveRadiance+=diffuseColor.rgb*(vec3(.010,.030,.034)+vec3(.30,.36,.30)*ca*.26)*sd*(1.-uIsD); }`); }; return m;
}
// --- tutto il resto: un solo shader, cambia il disegno (1 carbonio, 2 cima, 3 nastro, 4 schiuma, 5 tela a righe)
export function stuff(o, nz) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: o.c ?? 0xffffff, roughness: o.r ?? .5, metalness: o.m ?? 0, envMapIntensity: o.e ?? 1, side: o.two ? THREE.DoubleSide : THREE.FrontSide }); const P = { value: o.pat || 0 }; m.customProgramCacheKey = () => 'pezzi';
  m.onBeforeCompile = s => { bagna(s); s.uniforms.uPat = P; s.uniforms.uNz = { value: nz }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAO; varying float vAO; varying vec2 vU2; varying vec3 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vAO=aAO; vU2=uv; vM=position;');
    s.fragmentShader = `varying float vAO; varying vec2 vU2; varying vec3 vM; uniform float uPat; uniform sampler2D uNz; float pH,pR;
      vec3 bmp(vec3 n, vec3 vp, float h){ vec3 sx=dFdx(vp), sy=dFdy(vp), r1=cross(sy,n), r2=cross(n,sx); float d=dot(sx,r1); return normalize(abs(d)*n-sign(d)*(dFdx(h)*r1+dFdy(h)*r2)); }\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float AOV=vAO; pH=0.; pR=0.;
      if(uPat>.5&&uPat<1.5){ vec2 q=vec2(vU2.x*9.,vU2.y*14.); vec2 i=floor(q),f=fract(q)-.5; float w=mod(i.x+i.y,4.)<1.5?1.:0.; float fd=clamp(1.-fwidth(q.x)*1.4,0.,1.); diffuseColor.rgb*=1.+fd*(w>.5?.55-abs(f.y)*.8:-.15-abs(f.x)*.5); pR=fd*(w>.5?-.06:.10); }
      else if(uPat>1.5&&uPat<2.5){ vec2 q=vec2(vU2.x*26.,vU2.y*5.); float fd=clamp(1.-fwidth(q.x)*.9,0.,1.); float a=abs(fract(q.x+q.y)-.5),b=abs(fract(q.x-q.y)-.5); float br=max(a,b); float fl=step(.80,fract(floor(q.x+q.y)*.371+floor(q.x-q.y)*.173)); diffuseColor.rgb*=mix(.80,.45+1.1*br,fd); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.25+.02,fl*fd*.55); pH=br*.0011*fd; }
      else if(uPat>2.5&&uPat<3.5){ float q=vU2.x*60.,fd=clamp(1.-fwidth(q)*.8,0.,1.); diffuseColor.rgb*=1.+fd*.35*sin(q*6.283); pH=fd*sin(q*6.283)*.0004; diffuseColor.rgb+=.05*step(.42,abs(fract(vU2.y*2.+.25)-.5)); }
      else if(uPat>3.5&&uPat<4.5){ float n=texture2D(uNz,vM.xz*21.+vM.y*9.).r; diffuseColor.rgb*=.72+.6*n; pH=n*.0016; }
      else if(uPat>4.5){ float q=vU2.y*24.; float fd=clamp(1.-fwidth(q)*.8,0.,1.); float ln=smoothstep(.30,.42,abs(fract(q)-.5)); float hem=max(smoothstep(.060,.050,vU2.y),smoothstep(.940,.950,vU2.y)); float u=vU2.x; float ue=min(min(abs(u),abs(u-.5)),min(abs(u-.78),min(abs(u-.80),abs(u-.98)))); hem=max(hem,smoothstep(.030,.026,ue)); vec2 z=abs(vec2((u-.10)/.075,(vU2.y-.42)/.26)); float zp=step(max(z.x,z.y),1.)*(1.-step(max(z.x,z.y),.93)); vec3 c=mix(vec3(.52,.58,.62),vec3(.15,.17,.20),ln*mix(.45,1.,fd)*.75); c*=.75+.5*texture2D(uNz,vM.xz*2.3).r; c=mix(c,vec3(.02),zp); diffuseColor.rgb=mix(c,vec3(.85,.105,.035),hem); pH=texture2D(uNz,vM.xz*1.7).r*.022+texture2D(uNz,vM.xz*6.).r*.004; pR=-.25*(1.-hem); }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+pR,.05,1.);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if(uPat>1.5) normal=bmp(normal,-vViewPosition,pH);').replace('#include <aomap_fragment>', AOF); }; return m;
}
let MATS = null;
export function materials(nz) { return MATS || (MATS = { black: stuff({ c: 0x16181b, r: .42 }, nz), carbon: stuff({ c: 0x1b1d21, r: .20, pat: 1, e: 1.15 }, nz), alu: stuff({ c: 0xb3bac0, r: .32, m: .9 }, nz), steel: stuff({ c: 0xc6cbd0, r: .18, m: 1 }, nz), grip: stuff({ c: 0x5b636a, r: .95, pat: 4 }, nz), strap: stuff({ c: 0x141518, r: .85, pat: 3 }, nz), cord: stuff({ c: 0xffffff, r: .80, pat: 2 }, nz), white: stuff({ c: 0xe9edee, r: .22 }, nz), orange: stuff({ c: 0xff4a26, r: .6 }, nz), sleeve: stuff({ c: 0xff4a26, r: .55 }, nz), mesh: stuff({ r: .42, pat: 5, two: true }, nz) }); }
export function part(name, hu, nz, decal) { // un pezzo intero come gruppo di mesh
  const g = new THREE.Group(), M = materials(nz); for (const mt in B.geo[name]) { const m = new THREE.Mesh(B.geo[name][mt], mt === 'gel' ? gelcoat(hu, false, decal) : mt === 'deck' ? gelcoat(hu, true, decal) : M[mt]); m.castShadow = m.receiveShadow = true; m.name = mt; g.add(m); } return g;
}
export function decalTex(num) { const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#14233d'; g.font = '700 84px "Titillium Web",sans-serif'; g.textBaseline = 'middle'; g.fillText('ITA ' + num, 10, 82); g.fillStyle = '#ffd21f'; g.fillRect(392, 18, 112, 124); g.fillStyle = '#111'; g.font = '700 96px "Titillium Web",sans-serif'; g.textAlign = 'center'; g.fillText(num.slice(-2), 448, 84); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// --- cime: tubi con pancia e intreccio, tutti in una sola mesh
export class Ropes {
  constructor(parent, nz, cap = 32, seg = 16, sides = 6) {
    this.S = seg; this.K = sides; this.cap = cap; const n = cap * (seg + 1) * (sides + 1), g = this.g = new THREE.BufferGeometry(), at = (k, a) => { const b = new THREE.BufferAttribute(new Float32Array(n * k), k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(a, b); return b.array; }; this.p = at(3, 'position'); this.n = at(3, 'normal'); this.c = at(3, 'color'); this.u = at(2, 'uv'); at(1, 'aAO').fill(1); const ix = []; for (let r = 0; r < cap; r++) for (let i = 0; i < seg; i++) for (let j = 0; j < sides; j++) { const a = (r * (seg + 1) + i) * (sides + 1) + j, b = a + sides + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } g.setIndex(ix);
    this.m = new THREE.Mesh(g, materials(nz).cord); this.m.frustumCulled = false; this.m.castShadow = true; parent.add(this.m); this.i = 0; this.pt = Array.from({ length: seg + 1 }, () => V()); this.t = V(); this.a = V(); this.b = V(); this.dn = V(0, -1, 0); this.col = new THREE.Color();
  }
  begin(down) { this.i = 0; this.dn.copy(down); }
  line(a, b, r, col, sag = 0, off = 0) { const P = this.pt; for (let i = 0; i <= this.S; i++) { const t = i / this.S; P[i].lerpVectors(a, b, t).addScaledVector(this.dn, sag * 4 * t * (1 - t)); } this.tube(r, col, off); }
  path(pts, r, col, off = 0) { const P = this.pt, L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1])); let k = 0; for (let i = 0; i <= this.S; i++) { const s = L.at(-1) * i / this.S; while (k < pts.length - 2 && L[k + 1] < s) k++; const f = clamp((s - L[k]) / (L[k + 1] - L[k] || 1), 0, 1), A = pts[Math.max(0, k - 1)], b = pts[k], c = pts[k + 1], d = pts[Math.min(pts.length - 1, k + 2)], f2 = f * f, f3 = f2 * f; for (const e of ['x', 'y', 'z']) P[i][e] = .5 * (2 * b[e] + (c[e] - A[e]) * f + (2 * A[e] - 5 * b[e] + 4 * c[e] - d[e]) * f2 + (3 * b[e] - A[e] - 3 * c[e] + d[e]) * f3); } this.tube(r, col, off); }
  tube(r, col, off) {
    if (this.i >= this.cap) return; const P = this.pt, { S, K, p, n, c, u, t, a, b } = this; this.col.set(col); let k = this.i * (S + 1) * (K + 1), len = off; a.set(0, 0, 0);
    for (let i = 0; i <= S; i++) { t.subVectors(P[Math.min(S, i + 1)], P[Math.max(0, i - 1)]); if (t.lengthSq() < 1e-12) t.set(0, 1, 0); t.normalize(); if (i === 0) { a.set(Math.abs(t.y) > .9 ? 1 : 0, Math.abs(t.y) > .9 ? 0 : 1, 0); } a.addScaledVector(t, -a.dot(t)).normalize(); b.crossVectors(t, a); if (i) len += P[i].distanceTo(P[i - 1]);
      for (let j = 0; j <= K; j++, k++) { const q = j / K * 6.28319, x = Math.cos(q), y = Math.sin(q), nx = a.x * x + b.x * y, ny = a.y * x + b.y * y, nz = a.z * x + b.z * y, e = k * 3; p[e] = P[i].x + nx * r; p[e + 1] = P[i].y + ny * r; p[e + 2] = P[i].z + nz * r; n[e] = nx; n[e + 1] = ny; n[e + 2] = nz; c[e] = this.col.r; c[e + 1] = this.col.g; c[e + 2] = this.col.b; u[k * 2] = len; u[k * 2 + 1] = j / K; } }
    this.i++;
  }
  end() { this.g.setDrawRange(0, this.i * this.S * this.K * 6); for (const a of ['position', 'normal', 'color', 'uv']) this.g.attributes[a].needsUpdate = true; }
}
