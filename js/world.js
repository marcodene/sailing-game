// Lago di Garda nel pomeriggio: cielo, montagne, paese, acqua. Solo grafica.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth, KN, ONDE_GLSL, TUTTE } from './wind.js';
import { Cascade, Foam, foamTexture } from './water.js';
import { Scia } from './scia.js';
import { ACQUA } from './hull3d.js';
import { Terra, usa, height } from './terra.js';
import { corre } from './acquaviva.js';
import { luogo, sole } from './luoghi.js';
import { LUCI, CIELO, FOSCHIA, LUCE, ACQUE } from './paesaggi/luce.js';

export const SUN = new THREE.Vector3().setFromSphericalCoords(1, (90 - 31) * Math.PI / 180, 0);
{ // azimut 238 gradi (sud-ovest), alto 31
  const az = 238 * Math.PI / 180, el = 31 * Math.PI / 180; SUN.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); }
const SOLE_GARDA = SUN.clone();
export const HAZE = new THREE.Color(.60, .74, .84);

// ---------- rumore ----------
function rng(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export const SKY = /* glsl */`
uniform vec3 uSun; uniform sampler2D uNoise; uniform float uLow;
vec3 skyBase(vec3 d){ float h=max(d.y,0.); float s=max(dot(d,uSun),0.);
  vec3 c=mix(vec3(.50,.70,.87),vec3(.060,.215,.56),1.-exp(-h*2.9)); c=mix(c,vec3(.80,.81,.80),exp(-h*9.)*(.30+.50*pow(s,3.)));
  c+=vec3(1.,.87,.69)*(pow(s,5.)*.17+pow(s,40.)*.34+pow(s,400.)*1.4); return c; }
float cloudN(vec2 p){ return texture2D(uNoise,p).r*.55+texture2D(uNoise,p*2.7+.3).r*.28+texture2D(uNoise,p*6.1+.7).r*.17; }
vec3 skyFull(vec3 d){ vec3 c=skyBase(d); if(d.y>.01){ vec2 p=d.xz/(d.y+.16); float s=max(dot(d,uSun),0.);
    float ci=smoothstep(.52,.86,cloudN(p*vec2(.055,.13)+.2))*.40*smoothstep(.10,.45,d.y); c=mix(c,vec3(1.02,.99,.95),ci);
    float q=cloudN(p*.085+vec2(.13,.41)); float q2=cloudN(p*.085+vec2(.13,.41)+uSun.xz*.012); float cu=smoothstep(.565,.70,q)*smoothstep(.03,.12,d.y)*(1.-smoothstep(.34,.62,d.y)*.85);
    vec3 lit=mix(vec3(.60,.67,.76),vec3(1.12,1.05,.96),clamp(.62+(q-q2)*7.,0.,1.)); c=mix(c,lit+vec3(1.,.8,.5)*pow(s,12.)*.4,cu*.92); }
  return c; }`;
export const HAZEF = /* glsl */`
vec3 haze(vec3 c, vec3 V, float dist){ float s=max(dot(V,uSun),0.), z=max(V.y*dist,0.)/1500.; float k=dist*(z>.01?(1.-exp(-z))/z:1.); vec3 T=exp(-k*vec3(3.6,4.7,6.6)*1e-5); vec3 h=mix(vec3(.33,.51,.74),vec3(.62,.735,.82),1.-exp(-k*3.2e-5)); h=mix(h,vec3(.98,.84,.64),pow(s,4.)*.70); return c*T+h*(1.-T); }`;

function noiseTex(n = 256) { // rumore ripetibile
  const d = new Uint16Array(n * n * 4), hf = THREE.DataUtils.toHalfFloat, one = hf(1), r = rng(77), oct = [4, 8, 16, 32], g = oct.map(k => Float32Array.from({ length: k * k }, r));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0, a = .5, t = 0; oct.forEach((k, o) => { const u = x / n * k, w = y / n * k, i = u | 0, j = w | 0, fx = u - i, fy = w - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), G = g[o], q = (a, b) => G[((b % k) * k) + (a % k)]; v += a * lerp(lerp(q(i, j), q(i + 1, j), sx), lerp(q(i, j + 1), q(i + 1, j + 1), sx), sy); t += a; a *= .5; }); const c = hf(v / t), p = (y * n + x) * 4; d[p] = d[p + 1] = d[p + 2] = c; d[p + 3] = one; }
  const T = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType); T.wrapS = T.wrapT = THREE.RepeatWrapping; T.magFilter = THREE.LinearFilter; T.minFilter = THREE.LinearMipmapLinearFilter; T.generateMipmaps = true; T.anisotropy = 4; T.needsUpdate = true; return T;
}
function rippleTex(n = 256) { // increspature: normale (rg) e altezza (b), ripetibile
  const h = new Float32Array(n * n), r = rng(991); for (let k = 0; k < 58; k++) { const m = 2 + r() * 22, a = (r() - .5) * 2.1 + Math.PI / 2, kx = Math.round(Math.cos(a) * m), ky = Math.round(Math.sin(a) * m) || 1, p = r() * 6.28, A = 1 / Math.pow(Math.hypot(kx, ky), 1.15); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] += A * Math.sin(2 * Math.PI * (kx * x + ky * y) / n + p); }
  const d = new Uint8Array(n * n * 4); let sd = 0; const gx = new Float32Array(n * n), gy = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; gx[i] = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n]; gy[i] = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]; sd += gx[i] ** 2 + gy[i] ** 2; } sd = Math.sqrt(sd / n / n / 2);
  for (let i = 0; i < n * n; i++) { d[i * 4] = clamp(127.5 + gx[i] / sd * 40, 0, 255); d[i * 4 + 1] = clamp(127.5 + gy[i] / sd * 40, 0, 255); d[i * 4 + 2] = clamp(127.5 + h[i] * 45, 0, 255); d[i * 4 + 3] = 255; }
  const T = new THREE.DataTexture(d, n, n); T.wrapS = T.wrapT = THREE.RepeatWrapping; T.magFilter = THREE.LinearFilter; T.minFilter = THREE.LinearMipmapLinearFilter; T.generateMipmaps = true; T.anisotropy = 8; T.needsUpdate = true; return T;
}

// i luoghi oltre al Garda: ognuno costruisce la sua terra la prima volta che lo si sceglie
const SCENE = { sanfrancisco: () => import('./paesaggi/sanfrancisco.js'), nazare: () => import('./paesaggi/nazare.js') }, NIENTE = async () => { };
// Piu' un'onda e' corta, piu' le sorelle vanno ciascuna per conto suo: sotto il mezzo metro si aprono a ventaglio anche di cinquanta gradi dal vento, e la superficie e' a celle. Dove nel riflesso c'e' solo cielo, con una direzione sola si vedevano righe lunghe, come una foto mossa: li' le stesse mattonelle si leggono tre volte, girate e un po' storte, e le grinze incrociate stanno a chiazze: forti qui, quasi niente un metro piu' in la'. s, r: quelle di sempre, per le schede lente e per il lontano
const giro = g => `vec2(${Math.cos(g * Math.PI / 180).toFixed(4)},${Math.sin(g * Math.PI / 180).toFixed(4)})`, VENTAGLIO = `vec2 gira(sampler2D t,vec2 q,vec2 c,float k,vec2 o,float m){ vec2 s=texture2D(t,vec2(q.x*c.x+q.y*c.y,q.y*c.x-q.x*c.y)*k+o).xy-m; return vec2(s.x*c.x-s.y*c.y,s.y*c.x+s.x*c.y); }
        vec2 qW=vec2(0.),nW=vec2(.5); // qW: il posto storto; nW: quanto sono forti qui le due famiglie incrociate
        vec2 corte(vec2 q,vec2 s,float n2){ if(uLow>.5||n2<=0.) return s; nW=vec2(texture2D(uNoise,q*.09).r,texture2D(uNoise,q*.09+vec2(.37,.61)).r); qW=q+(nW-.5)*.55; vec2 m=clamp(1.+(nW-.5)*2.2,.1,2.2); return gira(tBs,qW,${giro(27)},1./uLB,vec2(0.),0.)*.58*m.x+gira(tBs,qW,${giro(-46)},.772/uLB,vec2(.4),0.)*.56*m.y+gira(tBs,qW,${giro(71)},1.22/uLB,vec2(.17),0.)*.44; }
        vec2 grinze(vec2 q,vec2 r,float n2,float n4){ if(uLow>.5||n2<=0.) return r; vec2 m=clamp(1.+(vec2(texture2D(uNoise,q*.43+.13).r,texture2D(uNoise,q.yx*.31+.71).r)-.5)*3.2,.05,3.), o=(gira(uRip,qW,${giro(52)},.42,vec2(.37,.37-uT*.27),.5)*m.x+gira(uRip,qW,${giro(-48)},.48,vec2(.2,.2-uT*.31),.5)*m.y)*2.0*n2; if(n4>0.) o+=(gira(uRip,qW,${giro(78)},1.25,vec2(.11,.11-uT*.55),.5)+gira(uRip,qW,${giro(-35)},1.5,vec2(.53,.71-uT*.62),.5))*1.7*m.y*n4; return o; }
        `;
// l'acqua bianca contro scogli, muri e sabbia dei luoghi veri: tRiva dice quanti metri mancano alla riva e se li' c'e' roccia; ogni cresta che arriva la spinge piu' in fuori. r: larghezza in metri sulla sabbia e sulla roccia
const RIVA = ([sabbia, roccia]) => ` { vec2 u=vec2(p.x-uRiv.x,uRiv.y-p.y)*uRiv.zw; if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){ vec2 k=texture2D(tRiva,u).rg; if(k.x<.98){ float m=k.x*63.75, l=mix(${sabbia.toFixed(1)},${roccia.toFixed(1)},k.y), a=texture2D(uNoise,p*.017+uDrift*uT*.004).r, b=texture2D(uNoise,p*.071-uDrift*uT*.015).r; float v=smoothstep(l*(1.15+.85*clamp(h/max(uH,.3),-1.,1.)),l*.12,m+(a-.5)*l*1.7+(b-.5)*l*.9); v=max(v*1.15,.66*smoothstep(l*4.2,l*.5,m+(a-.5)*l*5.)*smoothstep(.42,.74,b*.8+a*.35)); cov=max(cov,v); body=mix(body,body*1.25+vec3(.018,.050,.044),smoothstep(46.,0.,m)*.8); } } }`;
export class World {
  constructor(renderer, scene, q) {
    this.r = renderer; this.scene = scene; this.q = q; this.noise = noiseTex(); this.ripple = rippleTex(); this.bub = foamTexture();
    this.shared = { uSun: { value: SUN }, uNoise: { value: this.noise } };
    this.shared.uAng = { value: .001 }; this.shared.uOra = { value: 0 }; // radianti per pixel e secondi: servono ai luoghi nuovi
    this.shared.uLow = { value: 0 }; // 1 = scheda grafica lenta: meno strati di dettaglio in acqua e montagne
  }
  // una tappa alla volta, lasciando respirare la pagina; ready(scena) aspetta che gli shader siano pronti senza bloccare
  async build(tick, ready) { await tick(.05); this.sky(); this.terra = await new Terra(this.scene, this.shared, { SKY, HAZEF }, (this.q.land || 420) < 420).build(k => tick(.05 + .40 * k)); this.terra.cielo(this.skyM); this.lights(); await tick(.5); await ready(this.scene, .5, .75); this.envMap(); await tick(.85); this.water(); this.qui = 'garda'; this.posti = { garda: { g: this.terra.g, cielo: this.skyM.material, acqua: this.waterMat, env: this.envRT, amb: this.scene.environment, sole: SOLE_GARDA, dir: 'data/', fondale: ACQUA, luci: null, scena: { riflesso: v => this.terra.riflesso(v) } } }; await tick(1); }
  // Cambia luogo (js/luoghi.js). La prima volta scarica e costruisce, senza toccare quello che si vede: tick(0..1) dice a che punto e', ready aspetta gli shader. Poi scambia soltanto, in un colpo
  pronto(id) { return !!this.posti?.[luogo(id).id]; }
  async vai(id, tick = NIENTE, ready = NIENTE) { const L = luogo(id); if (!this.posti[L.id]) await ((this.arriva ||= {})[L.id] ||= this.fai(L, tick, ready).finally(() => { delete this.arriva[L.id]; })); this.mostra(L.id); }
  async fai(L, tick, ready) {
    const id = L.id, l = LUCI[id], G = { SKY: CIELO(l), HAZEF: FOSCHIA(l), LUCE: LUCE(l) }, g = new THREE.Group(), a = sole(L), dir = 'data/luoghi/' + id + '/', p = { g, dir, luci: l.barca, fondale: l.fondale, sole: new THREE.Vector3(a[0], a[2], -a[1]), campo: L.campo }; g.matrixAutoUpdate = false; g.name = id;
    p.scena = await (await SCENE[id]()).fai({ world: this, L, l, G, gruppo: g, shared: this.shared, leggera: (this.q.land || 420) < 420, dir, tick: k => tick(.8 * k), sole: p.sole }); p.cielo = p.scena.cielo; p.acqua = this.acqua(ACQUE[id], G.SKY + G.HAZEF);
    const prova = new THREE.Scene(), pez = new THREE.PlaneGeometry(1, 1); prova.add(g, new THREE.Mesh(pez, p.cielo), new THREE.Mesh(pez, p.acqua)); await ready(prova, .8, 1); g.visible = false; this.scene.add(g); this.posti[id] = p; return p;
  }
  mostra(id) {
    if (id === this.qui) return; const p = this.posti[id], s = this.sun, m = this.emi; this.posti[this.qui].g.visible = false; p.g.visible = true; this.qui = id; SUN.copy(p.sole); usa(p.dir); this.skyM.material = p.cielo; this.waterM.material = this.waterMat = p.acqua; this.fondo.material.color.setRGB(...p.fondale); const q = p.luci || { sole: 0xffe6c0, forza: 3.3, cielo: 0xb9d4f2, acqua: 0x2f5a58, mezza: 1.15 }; s.color.set(q.sole); s.intensity = q.forza; m.color.set(q.cielo); m.groundColor.set(q.acqua); m.intensity = q.mezza;
    if (!p.env) this.envMap(p); this.wu.uEnv.value = p.env.texture; this.scene.environment = p.amb; const R = p.scena.riva; if (R) { this.wu.tRiva.value = R.t; this.wu.uRiv.value.set(R.x, R.y, 1 / R.l, 1 / R.a); }
  }
  get posto() { return this.posti[this.qui]; }
  // quota del suolo dove si cammina, in metri di gioco; niente se li' c'e' acqua (js/pubblico.js ci mette la gente)
  suolo(x, y) { const z = this.posto?.scena.suolo?.(x, y) ?? height(x, y); return z > .15 ? z : null; }
  get passList() { return [this.cA.pass, this.cB.pass, this.foam.p].map(p => [p.s, p.c]).concat(this.field.passList, [[this.windScene, this.windCam]]); }
  sky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.shared, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: SKY + 'varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=skyFull(d); c+=vec3(1.,.93,.8)*smoothstep(.99965,.9999,dot(d,uSun))*18.; gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' });
    this.skyM = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); this.skyM.frustumCulled = false; this.skyM.renderOrder = -10; this.scene.add(this.skyM);
  }
  fogify(m) { m.onBeforeCompile = s => { s.uniforms.uSun = this.shared.uSun; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\n vec4 wpp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n wpp=instanceMatrix*wpp;\n#endif\n vWP=(modelMatrix*wpp).xyz;'); s.fragmentShader = 'uniform vec3 uSun; varying vec3 vWP;\n' + HAZEF + '\n' + s.fragmentShader.replace('#include <tonemapping_fragment>', '{ vec3 V=vWP-cameraPosition; float d=length(V); gl_FragColor.rgb=haze(gl_FragColor.rgb,V/d,d*1.35); }\n#include <tonemapping_fragment>'); }; }
  lights() {
    const s = this.sun = new THREE.DirectionalLight(0xffe6c0, 3.3); s.position.copy(SUN).multiplyScalar(30); this.scene.add(s, s.target);
    this.scene.add(this.emi = new THREE.HemisphereLight(0xb9d4f2, 0x2f5a58, 1.15));
    if (this.q.shadow) { s.castShadow = true; s.shadow.mapSize.set(this.q.shadow, this.q.shadow); const c = s.shadow.camera; c.left = c.bottom = -7.5; c.right = c.top = 7.5; c.near = 1; c.far = 60; s.shadow.bias = -.0006; s.shadow.normalBias = .02; s.shadow.radius = 3; }
  }
  envMap(p = null) { // il paesaggio visto dal centro del lago, o del campo di regata, per i riflessi
    const rt = new THREE.WebGLCubeRenderTarget(this.q.env, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); const cam = new THREE.CubeCamera(1, 40000, rt); cam.position.set(p ? p.campo[0] : 0, 6, p ? -p.campo[1] : 0); const sc = p ? p.scena : this.terra, via = p ? this.scene.children.filter(c => c.visible && c !== p.g && c !== this.skyM && !c.isLight) : []; for (const c of via) c.visible = false; this.scene.add(cam); sc.riflesso?.(true); cam.update(this.r, this.scene); sc.riflesso?.(false); this.scene.remove(cam); for (const c of via) c.visible = true;
    const pm = new THREE.PMREMGenerator(this.r), amb = pm.fromCubemap(rt.texture).texture; if (p) { p.env = rt; p.amb = amb; } else { this.envRT = rt; this.scene.environment = amb; } this.scene.environmentIntensity = .55; pm.dispose();
  }
  maglia(B, raggio) {
    const A = this.q.seg, pos = new Float32Array((A + 1) * (B + 1) * 3), idx = []; for (let j = 0; j <= B; j++) { const rad = j ? raggio(j) : 0; for (let i = 0; i <= A; i++) { const a = i / A * Math.PI * 2, k = (j * (A + 1) + i) * 3; pos[k] = Math.cos(a) * rad; pos[k + 2] = Math.sin(a) * rad; if (i < A && j < B) { const p = j * (A + 1) + i, q = p + A + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); return g;
  }
  // Con le onde alte si vede lontano: una collina d'acqua a mezzo chilometro deve avere la sua forma. Maglie larghe sempre la stessa parte della distanza, meno del tre per cento, fino a un chilometro e mezzo
  magliaGrande() {
    const B = Math.round(this.q.rings * 1.6), D0 = .21, R1 = 1600, F = 14; let a = .01, b = .3; const quanti = g => 1 / g + Math.log(R1 * g / D0) / Math.log(1 + g) + F; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (quanti(m) > B) a = m; else b = m; } const g = b, n0 = Math.round(1 / g), r0 = D0 * n0, n1 = B - F, r1 = r0 * (1 + g) ** (n1 - n0), h = (9000 / r1) ** (1 / F);
    return this.maglia(B, j => (j <= n0 ? D0 * j : j <= n1 ? r0 * (1 + g) ** (j - n0) : r1 * h ** (j - n1)));
  }
  water() {
    // griglia polare che segue la barca: maglie di 20-25 cm vicino, larghe lontano
    const B0 = this.q.rings, g = this.maglia(B0, j => { const t = j / B0; return .21 * j + 9000 * t ** 8.5 + 26 * t ** 3; });
    this.cA = new Cascade(27, 9, 22, 4711, 256); this.cB = new Cascade(6.1, 2, 17, 991, 256); this.foam = new Foam(this.cA); this.field = new Scia(this.q.scia); this.field.u.uNoise.value = this.noise;
    // mappa del vento disegnata dalla lista delle chiazze
    this.windRT = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, depthBuffer: false }); this.patches = new Float32Array(32 * 6); this.windSize = 760;
    this.windU = { uA: { value: Array.from({ length: 32 }, () => new THREE.Vector4()) }, uB: { value: Array.from({ length: 32 }, () => new THREE.Vector2()) }, uN: { value: 0 }, uC: { value: new THREE.Vector2() }, uS: { value: this.windSize }, uAx: { value: new THREE.Vector4() } };
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.windU, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform vec4 uA[32]; uniform vec2 uB[32]; uniform int uN; uniform vec2 uC; uniform float uS; uniform vec4 uAx; varying vec2 vU; void main(){ vec2 p=uC+vU*uS*.5; float g=0.,l=1.; for(int i=0;i<32;i++){ if(i>=uN) break; vec2 d=p-uA[i].xy; float a=dot(d,uAx.xy)/uA[i].z,b=dot(d,uAx.zw)/uA[i].w; float w=1.-smoothstep(uB[i].y,1.,length(vec2(a,b))); float s=uB[i].x; if(s>0.) g=max(g,s*w); else l=min(l,1.+s*w); } gl_FragColor=vec4((1.+g)*l-1.,0.,0.,1.); }` })); quad.frustumCulled = false;
    this.windScene = new THREE.Scene(); this.windScene.add(quad); this.windCam = new THREE.Camera();
    // riflesso e ombra della barca
    { this.mirRT = new THREE.WebGLRenderTarget(this.q.mirror, this.q.mirror >> 1, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 }); this.mirCam = new THREE.PerspectiveCamera(); this.shRT = new THREE.WebGLRenderTarget(512, 512); this.shCam = new THREE.OrthographicCamera(-9, 9, 9, -9, 1, 80); }
    const U = this.wu = { ...this.shared, uT: { value: 0 }, uW: { value: Array.from({ length: TUTTE }, () => new THREE.Vector4()) }, uP: { value: new Float32Array(TUTTE) }, uOn: { value: new THREE.Vector4(0, 1, 0, 0) }, uMo: { value: new THREE.Vector4(0, 0, 1, 0) }, uSe: { value: new THREE.Vector4() }, uSf: { value: new THREE.Vector4() }, uSg: { value: new THREE.Vector3() }, uGiu: { value: new THREE.Vector2() }, tRiva: { value: null }, uRiv: { value: new THREE.Vector4() }, uGr: { value: 0 }, uMirK: { value: 1 }, uRip: { value: this.ripple }, uEnv: { value: this.envRT.texture }, uWind: { value: this.windRT.texture }, uWC: { value: new THREE.Vector2() }, uWS: { value: this.windSize }, uDrift: { value: new THREE.Vector2(0, 1) }, uU: { value: 6 }, uH: { value: .4 }, uHS: { value: 0 }, uRp: { value: 1 }, uVF: { value: new THREE.Vector2(120, 420) },
      tA: { value: this.cA.rt.textures[0] }, tAs: { value: this.cA.rt.textures[1] }, tBs: { value: this.cB.rt.textures[1] }, tF: { value: null }, tL: { value: null }, uLC: { value: new THREE.Vector2() }, uLS: { value: this.field.size }, uLA: { value: this.cA.L }, uLB: { value: this.cB.L }, tBub: { value: this.bub }, uSec: { value: null }, uSx: { value: new THREE.Vector2(2.20, 1 / 4.50) }, uSag: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uB1: { value: new THREE.Matrix4() }, uB2: { value: new THREE.Matrix4() }, uBon: { value: new THREE.Vector2() }, uHull: { value: new THREE.Vector4() }, uHull2: { value: new THREE.Vector4() },
      uMir: { value: this.mirRT ? this.mirRT.texture : null }, uMM: { value: new THREE.Matrix4() }, uSh: { value: this.shRT ? this.shRT.texture : null }, uSM: { value: new THREE.Matrix4() }, uLod: { value: Math.log2(this.q.env) }, uVedo: { value: new THREE.Vector3(.25, 2.6, .80) }, tO: { value: null }, tG: { value: null }, uGC: { value: new THREE.Vector3(0, 0, 1) },
      uTele: { value: 1 } }; // il replay guarda anche col teleobiettivo: i dettagli dell'acqua spariscono con la distanza che si vede, non con quella vera. 1 nel gioco
    this.waterMat = this.acqua(ACQUE.garda, SKY + HAZEF);
    { const f = this.fondo = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000), new THREE.MeshBasicMaterial({ color: new THREE.Color(...ACQUA) })); f.rotation.x = -Math.PI / 2; f.position.y = -2.6; f.renderOrder = -9; f.frustumCulled = false; this.scene.add(f); }
    this.mg = [g, null]; this.waterM = new THREE.Mesh(g, this.waterMat); this.waterM.frustumCulled = false; this.waterM.renderOrder = -5; this.scene.add(this.waterM);
  }
  // il materiale dell'acqua coi colori di un luogo (js/paesaggi/luce.js, ACQUE); cielo: SKY e HAZEF di quel luogo
  acqua(A, cielo) {
    const U = this.wu;
    // le onde alte calano prima della riva, che e' oltre il limite dove si naviga: cento-duecento metri piu' in la'. A sud il lago e' aperto
    const FN = /* glsl */`uniform float uGr; float costa(vec2 p){ return ${A.costa}; }
      uniform vec4 uHull,uHull2,uSag[4]; uniform vec2 uLC; // uSag: la sagoma dello scafo sul pelo dell'acqua (BD.acqua)
      uniform float uLS; uniform sampler2D tL;
      float inHull(vec2 p, vec4 h){ vec2 d=p-h.xy; float s=sin(h.z),c=cos(h.z); vec2 l=vec2(d.x*s+d.y*c,d.x*c-d.y*s); float t=clamp((l.x+uSag[0].x)/uSag[0].y,0.,1.); float w=uSag[0].z*(1.-pow(t,uSag[0].w))+.02; return h.w*smoothstep(uSag[1].x,uSag[1].y,l.x)*smoothstep(uSag[1].z,uSag[1].w,l.x)*smoothstep(w+.18,w-.05,abs(l.y)); }
      float hullE(vec2 p, vec4 h){ vec2 d=p-h.xy; float s=sin(h.z),c=cos(h.z); vec2 l=vec2(d.x*s+d.y*c,d.x*c-d.y*s); float t=clamp((l.x+uSag[2].x)/uSag[2].y,0.,1.); vec2 q=vec2(max(max(l.x-uSag[3].x,-uSag[3].y-l.x),0.),max(abs(l.y)-uSag[2].z*(1.-pow(t,uSag[2].w)),0.)); return length(q); } // metri dal bordo dello scafo sul pelo dell'acqua
      uniform sampler2D tO,tG; uniform vec3 uGC; // tO: quota e pendenza delle onde mosse da chi tocca l'acqua; tG: scia lontana
      float dentroW(vec2 u,float m){ vec2 e=min(u,1.-u); return e.x>0.&&e.y>0.?clamp(e.x*m,0.,1.)*clamp(e.y*m,0.,1.):0.; } // quanto si e' dentro la finestra, sfumato al bordo
      vec4 mossa(vec2 p){ vec2 u=(p-uLC)/uLS+.5; float e=dentroW(u,20.); return e>0.?textureLod(tO,u,0.)*e:vec4(0.); }
      `;
    const m = new THREE.ShaderMaterial({ uniforms: U, defines: { MIRROR: 1 }, vertexShader: /* glsl */`uniform float uT,uLA,uH; uniform sampler2D uNoise; uniform vec2 uVF; ${ONDE_GLSL} uniform sampler2D tA; uniform vec2 uDrift; varying vec3 vP; varying vec2 vQ; varying float vF; ${FN}
      void main(){ vec4 w=modelMatrix*vec4(position,1.); float r=length(position.xz); vec2 p=vec2(w.x,-w.z); vF=(1.-smoothstep(uVF.x,uVF.y,r))*costa(p); vQ=p; float h=onda(p,uT).x;
        vec2 bx=vec2(uDrift.y,-uDrift.x); vec2 q=vec2(dot(p,bx),dot(p,uDrift)); float n=1.-smoothstep(35.,95.,r), hm=max(inHull(p,uHull),inHull(p,uHull2)); vec4 a=texture2DLodEXT(tA,q/uLA,0.); float k=n*(1.-.55*hm); float ro=rotta(matura())*uGr; if(ro>0.) h+=ro*(1.-hm)*smoothstep(1.5,11.,length(p-uHull.xy))*uH*.075*(textureLod(uNoise,p*.021-uDrift*uT*.10,0.).r*1.3+textureLod(uNoise,p*.083+vec2(uT*.06,.3),0.).r*.9-.8); // il frangente e' un ammasso che ribolle
        vec2 d=(bx*a.x+uDrift*a.y)*1.15*k;
        vec4 L=mossa(p);
        w.xz+=vec2(d.x,-d.y); w.y+=h*vF+a.z*n+L.x*n*(1.-hm*.35); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`.replace(/texture2DLodEXT/g, 'textureLod'),
      fragmentShader: cielo + /* glsl */`uniform float uT,uWS,uU,uH,uRp,uLod,uLA,uLB,uTele; ${ONDE_GLSL} uniform sampler2D uRip,uWind,tAs,tBs,tF,tBub; uniform samplerCube uEnv; uniform vec2 uWC,uDrift; uniform vec3 uVedo; varying vec3 vP; varying vec2 vQ; varying float vF; ${FN}
        #ifdef MIRROR
        uniform float uMirK; uniform sampler2D uMir,uSh; uniform mat4 uMM,uSM; uniform float uHS;
        #endif
        ${A.riva ? 'uniform sampler2D tRiva; uniform vec4 uRiv; ' : ''}${A.basso ? VENTAGLIO : ''}uniform sampler2D uSec; uniform mat4 uB1,uB2; uniform vec2 uBon,uSx;
        bool dentro(mat4 m){ vec3 l=(m*vec4(vP,1.)).xyz; float u=(l.x+uSx.x)*uSx.y; if(u<0.||u>1.) return false; vec4 s=texture2D(uSec,vec2((u*63.+.5)/64.,.5)); float b=s.z+min(.13,(s.y-s.z)*.34); float w=l.y<b?s.w+.03:mix(s.w+.03,s.x,clamp((l.y-b)/(s.y-b),0.,1.)); return l.y>s.z+.02&&l.y<s.y+.03&&abs(l.z)<w-.022; }
        float D_GGX(float nh,float a){ float a2=a*a, d=nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d); }
        void main(){ if((uBon.x>.5&&dentro(uB1))||(uBon.y>.5&&dentro(uB2))) discard; vec2 p=vec2(vP.x,-vP.z); vec3 V=cameraPosition-vP; float dist=length(V); V/=dist; float vista=dist*uTele;
          float g=0.; { vec2 u=(p-uWC)/uWS+.5; vec2 e=smoothstep(vec2(0.),vec2(.06),u)*smoothstep(vec2(0.),vec2(.06),1.-u); g=texture2D(uWind,u).r*e.x*e.y; }
          // raffiche: bordi irregolari, come le zampe di gatto; buchi: acqua liscia
          float cat=texture2D(uNoise,p*.021-uDrift*uT*.05).r, cat2=texture2D(uNoise,p*.09-uDrift*uT*.10).r; float gv=g*(.72+.75*(cat-.5)+.55*(cat2-.5)+.28);
          float U=uU*(1.+gv); vec3 on=onda(vQ,uT); vec2 s=on.yz*vF; float h=on.x; float rm=0.,ro=0.,fs=0.; if(uGr>0.){ rm=matura()*vF; if(rm>0.){ ro=rotta(rm)*vF; fs=atan(-oC,oS); } } // rm: quanto si rompe quest'onda; ro: l'acqua bianca che c'e' qui adesso; fs: zero in cresta, sotto zero dietro
          vec2 bx=vec2(uDrift.y,-uDrift.x), q=vec2(dot(vQ,bx),dot(vQ,uDrift)); 
          vec4 LF=vec4(0.),LO=LF,LG=LF; float calm; { vec2 u=(p-uGC.xy)/uGC.z+.5; float e=dentroW(u,25.); if(e>0.){ LG=textureLod(tG,u,0.)*e; u=(p-uLC)/uLS+.5; e=dentroW(u,20.); if(e>0.){ LF=textureLod(tL,u,0.)*e; LO=textureLod(tO,u,0.)*e; } } } float piana=clamp(max(LF.y,LG.y),0.,1.), gru=.5; LF.z=max(LF.z,LG.x*1.4); LF.w=max(LF.w,LG.z*.8); if(LF.z>.02){ gru=smoothstep(.30,.70,texture2D(uNoise,p*.61+.17).r*.55+texture2D(uNoise,p*1.7+.4).r*.45); LF.z=min(LF.z*(.66+.70*gru),.86+.42*gru); } calm=(1.-.55*clamp(LF.w,0.,1.))*(1.-.62*piana); // la schiuma non e' mai un tappeto: grumi e buchi
          float mA=clamp(1.+gv*1.1,.45,1.7), mB=clamp(1.+gv*2.4,.16,2.3)*calm, mC=clamp(1.+gv*3.0,.10,2.7)*calm;
          vec4 a1=texture2D(tAs,q/uLA), a2=texture2D(tAs,q.yx*vec2(1.,-1.)/(uLA*2.63)+.31), b1=texture2D(tBs,q/uLB), b2=uLow>.5?b1.yxzw:texture2D(tBs,vec2(q.x*.83+q.y*.56,q.y*.83-q.x*.56)/(uLB*1.71)+.4);
          float n1=1.-smoothstep(260.,1500.,vista), n2=1.-smoothstep(50.,420.,vista), n4=1.-smoothstep(8.,70.,vista);
          vec2 d=(a1.xy*.80+vec2(-a2.y,a2.x)*.0+a2.yx*.32)*mA*n1+${A.basso ? 'corte(q,b1.xy*.72+b2.xy*.52,n2)' : '(b1.xy*.72+b2.xy*.52)'}*mB*n2;
          vec2 qd=vec2(0.,uT); vec3 r2=texture2D(uRip,q/1.9-qd*.33+.37).xyz-.5, r4=texture2D(uRip,q/.71-qd*.80+.11).xyz-.5; float mic=clamp(.018+.0085*uU,.03,.13); d+=${A.basso ? 'grinze(q,r2.xy*1.5*n2+r4.xy*1.7*n4,n2,n4)' : '(r2.xy*1.5*n2+r4.xy*1.7*n4)'}*mic*mC*1.5; d=bx*d.x+uDrift*d.y;
          d+=clamp(LO.yz,-1.1,1.1)*(1.-smoothstep(45.,110.,vista));
          if(abs(LF.x)>.0012&&vista<40.){ vec2 u=(p-uLC)/uLS+.5; float t=1.3/float(textureSize(tL,0).x); d+=clamp(vec2(textureLod(tL,u+vec2(t,0.),0.).x,textureLod(tL,u+vec2(0.,t),0.).x)-LF.x,-.09,.09)/(t*uLS)*(1.-vista/40.); } // LF.x: solchi stretti di gambe e piedi
          if(piana>.02&&vista<70.) d+=(texture2D(uRip,p*.17+vec2(uT*.031,-uT*.022)).xy-.5)*.42*piana*(1.-vista/70.); // dove e' passato lo scafo l'acqua e' liscia ma ribolle piano
          if(ro>.01){ vec2 e=vec2(.006,0.),pn=p*.055-uDrift*uT*.16,pm=p*.0137-uDrift*uT*.05; d+=(vec2(texture2D(uNoise,pn+e).r-texture2D(uNoise,pn-e).r,texture2D(uNoise,pn+e.yx).r-texture2D(uNoise,pn-e.yx).r)*7.+vec2(texture2D(uNoise,pm+e).r-texture2D(uNoise,pm-e).r,texture2D(uNoise,pm+e.yx).r-texture2D(uNoise,pm-e.yx).r)*8.)*ro; } vec2 sl=s+d; vec3 N=normalize(vec3(-sl.x,1.,sl.y)); float lost=(1.-n1)*.0135*uU*mA+(1.-n2)*(.03+.0105*uU)*mB*.9+(1.-n4)*mic*mC*.8; float sg=clamp(.018+lost,.02,.34);
          float nv=max(dot(N,V),.012); float F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));
          vec3 R=reflect(-V,normalize(vec3(N.x*.85,N.y+smoothstep(100.,900.,dist)*.5,N.z*.85))); ${A.basso ? 'R.y=sqrt(R.y*R.y+.0034)+.003;' : 'R.y=abs(R.y)+.012;'} vec3 refl=textureLod(uEnv,R,clamp(${A.basso ? '2.8' : '1.5'}+sg*20.,0.,uLod-3.)).rgb; refl=mix(refl,skyBase(normalize(R+vec3(0.,sg*1.1,0.))),clamp(sg*2.0,0.,.75));
          float shadow=1.;
          #ifdef MIRROR
          { if(uLow<.5){ vec4 u=uMM*vec4(vP.x,uHS,vP.z,1.); vec2 uv=u.xy/u.w; vec2 off=vec2(sl.x*.9-sl.y*.2,abs(sl.y)*1.2+abs(sl.x)*.5)*.10; vec2 o1=off*vec2(1.,-1.); float lb=1.0+sg*7.; vec4 m=textureLod(uMir,uv+o1,lb)*.5+textureLod(uMir,uv+o1*1.6+vec2(.002,0.),lb+.6)*.25+textureLod(uMir,uv+o1*.45-vec2(.002,0.),lb+.6)*.25; if(u.w>0.&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.) refl=mix(refl,m.rgb/max(m.a,.001),clamp(m.a,0.,1.)*.92*uMirK);
            vec4 z=uSM*vec4(vP+vec3(sl.x,0.,-sl.y)*.35,1.); if(z.x>0.&&z.x<1.&&z.y>0.&&z.y<1.){ float o=.004; shadow=1.-.66*(texture2D(uSh,z.xy).a*.4+.15*(texture2D(uSh,z.xy+vec2(o,o)).a+texture2D(uSh,z.xy-vec2(o,o)).a+texture2D(uSh,z.xy+vec2(-o,o)).a+texture2D(uSh,z.xy+vec2(o,-o)).a)); } } }
          #endif
          // colore dell'acqua: profondo e scuro in basso, verde-petrolio dove il sole attraversa la cresta
          float hh=h+(vP.y-h*vF)*1.4; float crest=clamp(hh/max(uH,.12)*.55+.38,0.,1.35); float sunN=max(dot(N,uSun),0.); vec3 sunC=${A.sole};
          vec3 deep=${A.fondo}, sss=${A.sss}; float back=pow(max(dot(-V,normalize(uSun+N*.35)),0.),4.);
          vec3 body=deep*(.75+.7*sunN*shadow)+sss*(.17+.20*crest*crest)*(.35+.9*sunN*shadow)*pow(nv,.6)*1.35+sss*back*crest*(.35+min(uH,1.1)*1.3)*shadow*1.5; body+=vec3(.045,.21,.195)*smoothstep(0.,1.3,LF.w)*(.35+.65*shadow*sunN)*.60;
          body*=mix(vec3(1.),vec3(.36,.46,.60),clamp(gv*2.6,0.,1.)); body=mix(body,${A.chiara},clamp(-gv*.70,0.,.42));
          vec3 col=mix(body,refl,F*mix(1.,.62,clamp(gv*2.8,0.,1.))*mix(1.,1.25,clamp(-gv*2.,0.,1.)));
          vec3 H=normalize(V+uSun); float nh=max(dot(N,H),0.); float al=clamp(.045+sg*.75,.045,.34); float sp=D_GGX(nh,al*al+.002)*F*.20/max(nv,.12); col+=sunC*min(sp*3.2,28.)*shadow*max(sunN,.15);
          // la raffica si legge da lontano: acqua increspata e scura; il buco e' liscio e chiaro
          col*=mix(vec3(1.),vec3(.46,.55,.66),smoothstep(.03,.26,gv)); col=mix(col,col*1.10+vec3(.030,.040,.044),smoothstep(.05,.30,-gv));
          // accanto allo scafo: ombra di contatto, e l'acqua limpida lascia vedere quello che sta sotto (barca e gambe sono gia' disegnate)
          float eH=min(uHull.w>-.5?hullE(p,uHull):99.,99.), om=exp(-eH/.17)*uHull.w; col*=1.-.40*om; float tr=uVedo.z*smoothstep(uVedo.y,uVedo.x,eH)*(1.-F)*pow(nv,.35)*(1.-.6*clamp(LF.w,0.,1.));
          // schiuma: creste rotte + scia + impatti
          float cv=texture2D(tF,q/uLA).r*(1.-smoothstep(60.,700.,dist)*.55); float ph=clamp(mix(.50,crest,uRp)*.9+.1,0.,1.)*smoothstep(4.4,8.5,U); float wc=cv*ph*clamp(1.+gv*1.8,.2,2.); if(uU>11.){ float tem=smoothstep(11.,20.,U), n5=texture2D(uNoise,p*.047-uDrift*uT*.022).r, n6=texture2D(uNoise,vec2(q.x*.21+n5*.12,q.y*.012-uT*.008)).r, n7=texture2D(uNoise,vec2(q.x*.55,q.y*.035-uT*.02)+.3).r; float rompe=uRp*smoothstep(.80,1.22,crest+(n5-.5)*1.0+(n7-.5)*.35)*smoothstep(.25,.6,uH), soglia=mix(.60,.44,smoothstep(14.,24.,U)), strisce=smoothstep(soglia,soglia+.24,n6*.68+n7*.40)*.74; wc=max(wc,tem*(rompe*.95+strisce*(1.-.5*rompe))*(1.-.35*smoothstep(150.,900.,dist))); } float bu=texture2D(tBub,p*.42+sl*.05).r*.6+texture2D(tBub,p*1.37+.3).r*.4, bn=texture2D(uNoise,p*.33).r; bu=mix(bu,.55,smoothstep(20.,120.,vista));
          float nr=1.-smoothstep(22.,110.,vista); float b3=texture2D(tBub,p*3.1+.6+sl*.04).r, b4=texture2D(uNoise,p*1.13).r; wc=min(wc,1.05)*(.35+1.25*smoothstep(.25,.75,b4*.6+bn*.5)); float cov=max(wc*.95,LF.z);${A.riva ? RIVA(A.riva) : ''} float bi=0.; if(rm>.005){ // l'onda che si rompe: davanti un muro bianco che ribolle, dietro la schiuma stesa che si apre e sparisce in una decina di secondi
            // gobbe al sole e buche in ombra
            float g1=texture2D(uNoise,p*.031-uDrift*uT*.03).r,g2=texture2D(uNoise,p*.13-uDrift*uT*.09).r,g3=texture2D(uNoise,vec2(q.x*.095,q.y*.016)).r; float die=rm*exp(min(0.,fs)*1.15)*smoothstep(.30,-.12,fs)*smoothstep(-3.1,-2.4,fs), g4=texture2D(uNoise,vec2(q.x*.041,q.y*.011+uT*.02)).r; float g5=texture2D(uNoise,vec2(q.x*.13+g1*.2,q.y*.013+uT*.03)).r; bi=smoothstep(.0,.30,ro*1.35-.52+(g1-.5)*1.3+(g4-.5)*1.1+(g5-.5)*.9+(g2-.5)*.5)*smoothstep(.0,.12,ro); cov=max(cov,max(bi*1.25,die*1.15*smoothstep(.30,.66,g1*.45+g3*.65+die*.25))); } float net=bu*.50+bn*.26+mix(.5,b3,nr)*.18+b4*.16; float fo=smoothstep(1.06-cov*.86,1.30-cov*.62,net)*smoothstep(.02,.14,cov); fo=max(fo*.92,smoothstep(1.0,1.5,cov+(b4-.5)*.8)*.95); fo=max(fo,bi*(.80+.20*b4)); float bs=1.; if(bi>.01){ float lo=.022+min(.04,dist*.00012); vec2 su=uSun.xz*vec2(-1.,1.)*lo; float ga=texture2D(uNoise,p*.031-uDrift*uT*.03+su).r-texture2D(uNoise,p*.031-uDrift*uT*.03).r,gc=texture2D(uNoise,p*.11-uDrift*uT*.08+su).r-texture2D(uNoise,p*.11-uDrift*uT*.08).r,gd=texture2D(uNoise,p*.0137-uDrift*uT*.03+su).r-texture2D(uNoise,p*.0137-uDrift*uT*.03).r; bs=mix(1.,clamp(1.12-ga*2.8-gc*1.9*nr-gd*2.2,.46,1.42),bi); }
          float rel=(texture2D(tBub,p*1.37+.3+uSun.xz*vec2(.045,-.045)).r-texture2D(tBub,p*1.37+.3-uSun.xz*vec2(.045,-.045)).r)*.55+(texture2D(uNoise,p*1.13+uSun.xz*vec2(.03,-.03)).r-b4)*1.7; vec3 fc=vec3(.50,.60,.66)*(.52+.30*N.y)+sunC*(.50+.50*sunN)*shadow*(.62-rel*1.1*nr); fc*=.70+.36*mix(.6,b3,nr)+.14*bn; fc*=bs*mix(vec3(1.),mix(vec3(.86,.95,1.),vec3(1.),clamp(bs,0.,1.)),bi); 
          { float v=smoothstep(.55,1.1,LF.z)*(1.-smoothstep(25.,90.,vista)); if(v>0.) fc*=mix(vec3(1.),mix(vec3(.66,.76,.80),vec3(1.05),smoothstep(.22,.62,texture2D(uNoise,p*3.3+.7).r*.55+gru*.45)),v); } // la schiuma fitta ha gobbe chiare e conche piu' scure
          fc=mix(vec3(.10,.30,.30)+fc*.45,fc,smoothstep(.10,.70,fo)); tr*=1.-clamp(fo*1.15,0.,1.); col-=body*(1.-F)*tr*.92; col=mix(col,fc,clamp(fo,0.,1.)*.95);
          col=haze(max(col,vec3(0.)),-V,dist*1.15); gl_FragColor=vec4(col,tr);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    corre(m); return Object.assign(m, { transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); // si disegna dopo la barca: colore suo piu' quello che traspare
  }
  // di che barca e' lo scafo che sta sull'acqua: le sue sezioni (dove l'acqua non si disegna) e la sua sagoma sul pelo (BD.acqua, js/disegni.js)
  // luce: mezza larghezza di quello che la luce vede attorno alla barca per farne l'ombra: coricata, l'albero ci deve stare
  scafo(tex, [x0, x1], A, luce = 7.5) { const c = this.sun.shadow.camera; if (c.right !== luce) { c.left = c.bottom = -luce; c.right = c.top = luce; c.updateProjectionMatrix(); } const h = this.shCam; h.left = h.bottom = -luce - 1.5; h.right = h.top = luce + 1.5; const U = this.wu; U.uSec.value = tex; U.uSx.value.set(-x0, 1 / (x1 - x0)); A.forEach((q, i) => U.uSag.value[i].fromArray(q)); }
  setWind(field, waves) {
    this.wf = field; this.waves = waves; const U = this.wu; waves.c.forEach((c, i) => { U.uW.value[i].set(c.kx, c.ky, waves.giri(c), c.a); U.uP.value[i] = c.p; }); { const Z = waves.secca; U.uSf.value.set(Z?.da || 0, Z?.a || 0, Z?.pende || 0, Z ? 1 : 0); if (Z) { U.uSe.value.set(Z.nx, Z.ny, Z.d, Z.alza); U.uSg.value.set(...Z.fine, Z.k); } } U.uMo.value.set(0, 0, 1, 0); U.uOn.value.set(waves.R, waves.ca, waves.sa, 2 / waves.Hr); U.uH.value = Math.max(.05, waves.H * .6); U.uRp.value = smooth(.018, .042, waves.H / waves.L0);
    const alte = waves.H > 1.2, L0 = waves.L0; U.uGr.value = smooth(1, 2.5, waves.H); this.waterM.geometry = this.mg[alte ? 1 : 0] ||= this.magliaGrande(); if (alte) U.uVF.value.set(clamp(4 * L0, 200, 1500), clamp(8 * L0, 560, 2600)); else U.uVF.value.set(clamp(1.2 * L0, 120, 300), clamp(5 * L0, 420, 1000)); // fin dove l'acqua disegnata ha la forma vera
   
    U.uDrift.value.set(field.ax ?? 0, field.ay ?? 1); const Uw = U.uU.value = (field.U ?? field.cfg.mean * KN); this.cA.wind(.0135 * Uw); this.cB.wind(.03 + .0105 * Uw); this.foamTh = .0135 * Uw * lerp(3.4, 1.45, smooth(4.9, 8.8, Uw)); this.field.reset(); this.windU.uAx.value.set(field.ax ?? 0, field.ay ?? 1, field.bx ?? 1, field.by ?? 0);
  }
  // quota dell'acqua che si vede: le onde della fisica piu' le increspature sotto i tre metri, che nella fisica non ci sono. corte = solo la seconda parte
  corte(x, y, t) { const U = this.wu.uDrift.value, o = this._o || (this._o = [0, 0, 0]), A = this.cA, g = this.wu.uGiu.value; x -= g.x; y -= g.y; let a = x * U.y - y * U.x, c = x * U.x + y * U.y; A.punto(a, c, t, o); return A.punto(a - 1.15 * o[0], c - 1.15 * o[1], t, o)[2]; }
  pelo(x, y, t) { return this.waves.at(x, y, t, this._w || (this._w = { h: 0, sx: 0, sy: 0 })).h + this.corte(x, y, t); }
  // boats: gli scafi dentro cui l'acqua non si disegna, il mio e il piu' vicino; contatti: chi la tocca (scia.js: update); dt per far avanzare onde e schiuma
  // fuoco: dove l'acqua dev'essere piu' fitta, quando non e' la mia barca: chi nuota lontano, visto da vicino
  update(t, x, y, cam, casters, boats, dt, only, contatti) {
    const U = this.wu; U.uT.value = t; if (this.waves.fiume) { const m = this.waves.attorno(x, y, t, this._mo ||= [0, 0, 1]); U.uMo.value.set(m[0], m[1], m[2], 0); } if (dt > 0 || !U.tF.value) { if (!only || !U.tF.value) { this.cA.update(this.r, t); this.cB.update(this.r, t); this.foam.update(this.r, Math.max(dt, .004), this.foamTh); } if (contatti) { this.acc = Math.min(.05, (this.acc || 0) + dt); const n = Math.floor(this.acc * 60 + .02); this.acc -= n / 60; this.field.update(this.r, contatti, t, n, Math.max(0, this.acc), this.fuoco); } U.tF.value = this.foam.tex; U.tL.value = this.field.tex; U.tO.value = this.field.vista.texture; U.tG.value = this.field.larga.texture; U.uGC.value.copy(this.field.uL.value); { const g = this.field.uG.value; U.uGiu.value.copy(g); U.uLC.value.set(this.field.c[0] * this.field.dx + g.x, this.field.c[1] * this.field.dx + g.y); } }
    if (boats) { const h = (v, b) => (b ? v.set(b.x, b.y, b.psi, b.mask ?? 1) : v.set(0, 0, 0, 0)); h(U.uHull.value, boats[0]); h(U.uHull2.value, boats[1]); U.uBon.value.set(boats[0]?.inv ? 1 : 0, boats[1]?.inv ? 1 : 0); { const cap = boats[0] && !boats[0].mask, v = U.uVedo.value; v.y += ((cap ? 8.5 : 2.6) - v.y) * .05; } if (boats[0]?.inv) U.uB1.value.copy(boats[0].inv); if (boats[1]?.inv) U.uB2.value.copy(boats[1].inv); } { const f = this.fuoco, cx = f ? f.x : x, cy = f ? f.y : y; this.waterM.position.set(Math.round(cx * 2) / 2, 0, Math.round(-cy * 2) / 2); this.fondo.position.set(cx, -2.6 - Math.max(0, this.waves.H - 1) * .8, -cy); }
    if (only) return; if (this.qui !== 'garda') { this.shared.uAng.value = 2 * Math.tan(cam.fov * Math.PI / 360) / this.r.domElement.height; this.shared.uOra.value = t; this.posto.scena.passo?.(t, cam, x, y); } { const W = this.waves; U.uMirK.value = W.lungo > .1 ? 1 - smooth(.10, .30, Math.abs(W.lunga(x, y, t, this._q || (this._q = {})).pend)) : 1; } // su una faccia ripida lo specchio piano non vale piu'
    if (this.wf.list) { const n = this.wf.list(x, y, t, this.windSize * .62, 32, this.patches), P = this.patches, W = this.windU; for (let i = 0; i < n; i++) { W.uA.value[i].set(P[i * 6], P[i * 6 + 1], P[i * 6 + 2], P[i * 6 + 3]); W.uB.value[i].set(P[i * 6 + 4], P[i * 6 + 5]); } W.uN.value = n; W.uC.value.set(x, y); U.uWC.value.set(x, y); const o = this.r.getRenderTarget(); this.r.setRenderTarget(this.windRT); this.r.render(this.windScene, this.windCam); this.r.setRenderTarget(o); }
    this.wu.uHS.value = boats?.[0]?.quota ?? 0; this.sun.target.position.set(x, 2.2 + this.wu.uHS.value, -y); this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 30); // specchio e ombre alla quota dell'acqua sotto la barca
    if (this.mirOn) { this.passes(x, y, cam, casters); this.mirDirty = true; } else if (this.mirDirty !== false) { const r = this.r, o = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setClearColor(0, 0); for (const t of [this.mirRT, this.shRT]) { r.setRenderTarget(t); r.clear(); } r.setRenderTarget(o); r.setClearColor(cc, ca); this.mirDirty = false; } // riflessi spenti: immagini vuote
  }
  // solo barche e boe, su sfondo trasparente: il riflesso e la sagoma dell'ombra sull'acqua. Con tre o piu' barche accanto si rifanno a fotogrammi alterni
  passes(x, y, cam, casters) {
    const alterna = casters.length > 4, specchio = !alterna || (this.giro = (this.giro || 0) + 1) % 2 === 0, ombra = !alterna || !specchio;
    const r = this.r, o = r.getRenderTarget(), S = this.scene, hidden = [], tm = r.toneMapping, env = S.environment, au = r.shadowMap.autoUpdate, cc = new THREE.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); r.toneMapping = THREE.NoToneMapping; r.shadowMap.autoUpdate = false;
    for (const c of S.children) if (c.visible && !casters.includes(c) && !c.isLight) { c.visible = false; hidden.push(c); }
    const G = casters.flatMap(c => (c.visible && c.userData.gente) || []).map(m => [m, m.material, m.geometry]); for (const g of G) if (g[0].userData.magra) g[0].geometry = g[0].userData.magra; const hs = this.wu.uHS.value; r.setClearColor(0, 0);
    if (specchio) { const M = this.mirCam; M.copy(cam); M.layers.set(0); M.projectionMatrix.copy(cam.projectionMatrix); const flip = new THREE.Matrix4().makeScale(1, -1, 1); // camera specchiata sotto l'acqua
    const pos = cam.getWorldPosition(new THREE.Vector3()), dir = cam.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())); pos.y = 2 * hs - pos.y; dir.y *= -1; up.y *= -1; M.position.copy(pos); M.up.copy(up); M.lookAt(pos.clone().add(dir)); M.updateMatrixWorld(true); M.matrixWorldInverse.copy(M.matrixWorld).invert();
    this.wu.uMM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(M.projectionMatrix).multiply(M.matrixWorldInverse);
    { // piano vicino inclinato sul pelo dell'acqua (Lengyel): taglia cio' che sta sotto senza raddoppiare gli shader
      const e = M.projectionMatrix.elements, n = new THREE.Vector3(0, 1, 0).transformDirection(M.matrixWorldInverse), p = new THREE.Vector3(0, hs, 0).applyMatrix4(M.matrixWorldInverse), c = new THREE.Vector4(n.x, n.y, n.z, -n.dot(p)), q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; M.projectionMatrixInverse.copy(M.projectionMatrix).invert(); }
      r.setRenderTarget(this.mirRT); r.clear(); r.render(S, M); }
    if (ombra) { const C = this.shCam; C.position.set(x, hs, -y).addScaledVector(SUN, 40); C.up.set(0, 1, 0); C.lookAt(x, 1.5 + hs, -y); C.updateMatrixWorld(true); C.matrixWorldInverse.copy(C.matrixWorld).invert(); C.updateProjectionMatrix(); this.wu.uSM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(C.projectionMatrix).multiply(C.matrixWorldInverse); r.setRenderTarget(this.shRT); r.clear(); S.matrixWorldAutoUpdate = !specchio; const via = casters.filter(c => c.visible && c.userData.barca && Math.hypot(c.position.x - x, c.position.z + y) > 15); for (const c of via) c.visible = false; this.nera ||= new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide }); for (const g of G) g[0].material = this.nera; r.render(S, C); for (const c of via) c.visible = true; S.matrixWorldAutoUpdate = true; } // le matrici sono quelle di questo fotogramma: chi disegna dopo non le rifa'. L'ombra sull'acqua copre nove metri attorno alla mia barca, e conta solo la sagoma: per le persone basta un materiale solo
    for (const g of G) { g[0].material = g[1]; g[0].geometry = g[2]; } this.fatte = true;
    for (const c of hidden) c.visible = true; r.setRenderTarget(o); r.setClearColor(cc, ca); r.toneMapping = tm; r.shadowMap.autoUpdate = au;
  }
}
