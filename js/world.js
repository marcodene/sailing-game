// Lago di Garda nel pomeriggio: cielo, montagne, paese, acqua. Solo grafica.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth, KN } from './wind.js';
import { Cascade, Field, Foam, foamTexture } from './water.js';
import { ACQUA } from './hull3d.js';

export const SUN = new THREE.Vector3().setFromSphericalCoords(1, (90 - 31) * Math.PI / 180, 0);
{ // azimut 238 gradi (sud-ovest), alto 31
  const az = 238 * Math.PI / 180, el = 31 * Math.PI / 180; SUN.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); }
export const HAZE = new THREE.Color(.60, .74, .84);

// ---------- rumore ----------
function rng(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const PERM = (() => { const r = rng(1234), p = [...Array(256).keys()]; for (let i = 255; i; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } return [...p, ...p]; })();
function n2(x, y) { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const h = (a, b) => PERM[PERM[a & 255] + (b & 255)] / 127.5 - 1, a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
const fbm = (x, y, o) => { let s = 0, a = .5; for (let k = 0; k < o; k++) { s += a * n2(x, y); x = x * 2.03 + 17; y = y * 2.03 + 31; a *= .5; } return s; };
const ridge = (x, y, o) => { let s = 0, a = .5, w = 1; for (let k = 0; k < o; k++) { let n = 1 - Math.abs(n2(x, y)); n *= n * w; w = clamp(n * 1.6, 0, 1); s += a * n; x = x * 2.07 + 11; y = y * 2.07 + 7; a *= .5; } return s; };

// quota del terreno in metri; x est, y nord. Il lago si apre verso sud.
export function terrain(x, y) {
  const wob = 100 * n2(y / 700, 3.3) + 46 * n2(y / 210, 8.1) + 30 * Math.abs(n2(y / 92, 4.4));
  const south = Math.max(0, -y - 600);
  const xw = -1080 + wob - south * .16, xe = 1180 + 110 * n2(y / 800, 21.7) + south * .20 + smooth(600, 1500, y) * 200, yn = 1500 + 60 * n2(x / 300, 5.5);
  const dw = xw - x, de = x - xe, dn = y - yn, d = Math.max(dw, de, dn); if (d < -60) return -20;
  const r = ridge(x / 1900 + 5, y / 1900, 5), f = fbm(x / 420, y / 420, 4); let h = 0;
  if (dw > -60) { const t = Math.max(0, dw); h = Math.max(h, (430 * smooth(0, 190, t) + 950 * (1 - Math.exp(-t / 850))) * (.62 + .72 * r) + 70 * f * smooth(0, 260, t)); }
  if (de > -60) { const t = Math.max(0, de), low = smooth(700, 1500, y) * smooth(1500, 300, t); h = Math.max(h, ((60 * smooth(0, 120, t) + 1750 * (1 - Math.exp(-t / 1750))) * (.5 + .85 * r) + 60 * f * smooth(0, 300, t)) * (1 - .8 * low)); }
  if (dn > -60) { const t = Math.max(0, dn); h = Math.max(h, 4 + 1900 * smooth(2300, 6500, t) * (.45 + .95 * r) + 6 * smooth(0, 60, t));
    // Monte Brione: dolce a ovest, a picco a est
    const bx = x - 330, by = y - 2150; if (Math.abs(by) < 900) { const a = smooth(-620, 40, bx) * smooth(95, 40, bx); h = Math.max(h, 340 * a * smooth(900, 480, Math.abs(by)) * (.88 + .3 * f)); } }
  return h * smooth(-10, 26, d) - 6 * smooth(20, -60, d);
}

const SKY = /* glsl */`
uniform vec3 uSun; uniform sampler2D uNoise; uniform float uLow;
vec3 skyBase(vec3 d){ float h=max(d.y,0.); float s=max(dot(d,uSun),0.);
  vec3 c=mix(vec3(.58,.73,.84),vec3(.095,.27,.60),1.-exp(-h*3.1)); c=mix(c,vec3(.80,.80,.76),exp(-h*9.)*(.25+.55*pow(s,3.)));
  c+=vec3(1.,.74,.45)*(pow(s,6.)*.12+pow(s,40.)*.35+pow(s,400.)*1.4); return c; }
float cloudN(vec2 p){ return texture2D(uNoise,p).r*.55+texture2D(uNoise,p*2.7+.3).r*.28+texture2D(uNoise,p*6.1+.7).r*.17; }
vec3 skyFull(vec3 d){ vec3 c=skyBase(d); if(d.y>.01){ vec2 p=d.xz/(d.y+.16); float s=max(dot(d,uSun),0.);
    float ci=smoothstep(.52,.86,cloudN(p*vec2(.055,.13)+.2))*.40*smoothstep(.10,.45,d.y); c=mix(c,vec3(1.02,.99,.95),ci);
    float q=cloudN(p*.085+vec2(.13,.41)); float q2=cloudN(p*.085+vec2(.13,.41)+uSun.xz*.012); float cu=smoothstep(.565,.70,q)*smoothstep(.03,.12,d.y)*(1.-smoothstep(.34,.62,d.y)*.85);
    vec3 lit=mix(vec3(.60,.67,.76),vec3(1.12,1.05,.96),clamp(.62+(q-q2)*7.,0.,1.)); c=mix(c,lit+vec3(1.,.8,.5)*pow(s,12.)*.4,cu*.92); }
  return c; }`;
const HAZEF = /* glsl */`
vec3 haze(vec3 c, vec3 V, float dist){ float s=max(dot(V,uSun),0.); vec3 h=mix(vec3(.40,.58,.77),vec3(.92,.80,.62),pow(s,4.)*.72); float f=1.-exp(-dist*.000072); return mix(c,h,clamp(f,0.,.93)); }`;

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

export class World {
  constructor(renderer, scene, q) {
    this.r = renderer; this.scene = scene; this.q = q; this.noise = noiseTex(); this.ripple = rippleTex(); this.bub = foamTexture();
    this.shared = { uSun: { value: SUN }, uNoise: { value: this.noise } };
    this.shared.uLow = { value: 0 }; // 1 = scheda grafica lenta: meno strati di dettaglio in acqua e montagne
  }
  // una tappa alla volta, lasciando respirare la pagina; ready(scena) aspetta che gli shader siano pronti senza bloccare
  async build(tick, ready) { await tick(.05); this.sky(); this.land(); await tick(.4); this.town(); this.lights(); await tick(.5); await ready(this.scene, .5, .75); this.envMap(); await tick(.85); this.water(); await tick(1); }
  get passList() { return [this.cA.pass, this.cB.pass, this.foam.p, this.field.pass].map(p => [p.s, p.c]).concat([[this.windScene, this.windCam]]); }
  sky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.shared, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: SKY + 'varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=skyFull(d); c+=vec3(1.,.93,.8)*smoothstep(.99965,.9999,dot(d,uSun))*18.; gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' });
    this.skyM = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); this.skyM.frustumCulled = false; this.skyM.renderOrder = -10; this.scene.add(this.skyM);
  }
  land() {
    const N = this.q.land || 420, R = 11500, c0 = [0, 600]; const H = new Float32Array(N * N), at = (i, j) => H[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
    // griglia piu' fitta vicino al lago
    const map = t => { const u = t * 2 - 1; return Math.sign(u) * (Math.abs(u) * .28 + .72 * Math.abs(u) ** 2.6) * R; };
    const X = Float32Array.from({ length: N }, (_, i) => map(i / (N - 1)) + c0[0]), Y = Float32Array.from({ length: N }, (_, j) => map(j / (N - 1)) + c0[1]);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = terrain(X[i], Y[j]);
    const pos = [], shade = [], idx = [], id = new Int32Array(N * N).fill(-1); let n = 0;
    const look = (x, y) => { const inv = v => { v /= R; let u = Math.abs(v), t = u; for (let k = 0; k < 5; k++) t -= (t * .28 + .72 * t ** 2.6 - u) / (.28 + .72 * 2.6 * t ** 1.6 + 1e-6); return (Math.sign(v) * clamp(t, 0, 1) + 1) / 2 * (N - 1); }; const a = inv(x - c0[0]), b = inv(y - c0[1]), i = a | 0, j = b | 0, u = a - i, v = b - j; return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v); };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const h = H[j * N + i]; const near = h > -5 || at(i + 1, j) > -5 || at(i - 1, j) > -5 || at(i, j + 1) > -5 || at(i, j - 1) > -5; if (!near) continue; id[j * N + i] = n++; pos.push(X[i], h, -Y[j]);
      let sh = 1; for (let s = 90; s < 4200; s *= 1.32) { const g = look(X[i] + SUN.x * s, Y[j] - SUN.z * s), z = h + 12 + SUN.y * s; sh = Math.min(sh, clamp((z - g) / (s * .06) + .5, 0, 1)); } shade.push(sh); }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = id[j * N + i], b = id[j * N + i + 1], c = id[(j + 1) * N + i], d = id[(j + 1) * N + i + 1]; if (a < 0 || b < 0 || c < 0 || d < 0) continue; idx.push(a, b, d, a, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(shade, 1)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.ShaderMaterial({ uniforms: { ...this.shared, tC: { value: this.bub } }, vertexShader: 'attribute float aS; varying float vS; varying vec3 vP,vN; void main(){ vS=aS; vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: SKY + HAZEF + '\n' + /* glsl */`varying float vS; varying vec3 vP,vN; uniform sampler2D tC;
        float N(vec2 p){ return texture2D(uNoise,p).r; }
        float M(vec2 p){ vec2 q=mat2(.80,.60,-.60,.80)*p; return N(p)*.5+N(q*2.31+.17)*.3+N(q.yx*5.03+.53)*.2; }
        float T3(vec3 p, vec3 w, float s){ return N(p.zy*s)*w.x+N(p.xz*s+.37)*w.y+N(p.xy*s+.71)*w.z; }
        vec3 bump(vec3 P, vec3 n, float h){ vec3 dx=dFdx(P), dy=dFdy(P); vec3 r1=cross(dy,n), r2=cross(n,dx); float det=dot(dx,r1); return normalize(abs(det)*n-sign(det)*(dFdx(h)*r1+dFdy(h)*r2)); }
        vec4 strat(vec2 ax, float y, float a, float b, float r1, float r2, float r3){ float lay=y+ax.x*.16+(b-.5)*190.+(r2-.5)*70.+(r3-.5)*22.; ax+=vec2((r2-.5)*70.+(r3-.5)*22.,(r1-.5)*60.+(r3-.5)*14.); return vec4(N(vec2(ax.x*.0009+a,lay*.0105)),N(vec2(ax.x*.0031+b,lay*.043+.3)),N(vec2(ax.x*.0165+r2*.35,ax.y*.0042+a)),N(vec2(ax.x*.061+r3*.3,ax.y*.017+.4))); }
        void main(){ vec3 n0=normalize(vN), n=n0; vec2 p=vP.xz; vec3 V=vP-cameraPosition; float dist=length(V); vec3 w=pow(abs(n0),vec3(3.)); w/=w.x+w.y+w.z; vec2 axA=vec2(vP.z,vP.y), axB=vec2(vP.x,vP.y); float kx=smoothstep(.30,.70,w.x/(w.x+w.z+1e-4));
          float a=M(p*.00037), b=M(p*.0019+.3), r1=T3(vP,w,.0031), r2=T3(vP,w,.0112), r3=T3(vP,w,.041), r4=uLow>.5?.5:T3(vP,w,.16);
          // strati inclinati e spaccature viste da due lati e fuse: nessun mosaico dove la parete gira
          vec4 S1=strat(axA,vP.y,a,b,r1,r2,r3), S2=uLow>.5?S1:strat(axB,vP.y,a,b,r1,r2,r3); if(uLow>.5) S1=strat(kx>.5?axA:axB,vP.y,a,b,r1,r2,r3); vec4 SS=uLow>.5?S1:mix(S2,S1,kx); float st=SS.x, st2=SS.y, cr=SS.z, cr2=SS.w; vec2 ax=vec2(kx>.5?vP.z:vP.x,vP.y)+vec2((r2-.5)*70.,(r1-.5)*60.);
          float dk=mix(N(vec2(axB.x*.0071+.2,axB.y*.0011+b*.4)),N(vec2(axA.x*.0071+.2,axA.y*.0011+b*.4)),kx);
          float slope=1.-n0.y; float ledge=smoothstep(.50,.76,st*.55+st2*.35+r2*.12+(r3-.5)*.5);
          float rock=smoothstep(.36,.60,slope+(r1-.5)*.62+(r2-.5)*.42+(b-.5)*.30+smoothstep(1250.,2100.,vP.y)*.42-ledge*.30); 
          // roccia calcarea
          vec3 lime=mix(vec3(.205,.200,.185),vec3(.405,.375,.325),clamp((r1-.5)*1.3+(st-.5)*1.5+(r2-.5)*.9+.52,0.,1.)); lime*=.55+.60*smoothstep(.30,.62,cr*.55+cr2*.45)+.30*(r3-.5)+.25*(r4-.5); lime=mix(lime,vec3(.125,.125,.122),smoothstep(.56,.72,dk)*.50); lime=mix(lime,vec3(.36,.265,.175),smoothstep(.58,.74,r1*.5+st2*.5)*.45);
          // bosco: chiome una per una
          float c1=1.-texture2D(tC,p*.0088).r, c2=uLow>.5?c1:1.-texture2D(tC,mat2(.83,.56,-.56,.83)*p*.0147+.23).r; float crown=c1*.6+c2*.5; float mixT=clamp(b*1.5+r2*.9-.72,0.,1.);
          vec3 wood=mix(vec3(.020,.041,.018),vec3(.072,.098,.030),mixT); wood=mix(wood,vec3(.105,.115,.045),smoothstep(.55,.70,r2)*.45); wood*=.38+1.05*crown; wood*=.8+.5*(r3-.3); 
          float mead=smoothstep(.56,.66,a+(r1-.5)*.25)*smoothstep(.34,.16,slope); vec3 meadow=mix(vec3(.110,.138,.046),vec3(.165,.160,.070),r2); wood=mix(wood,meadow,mead*.85);
          float shr=smoothstep(.55,.64,mix(texture2D(tC,axB*.012+.1).r,texture2D(tC,axA*.012+.1).r,kx)*.4+r3*.5+.10)*(1.-smoothstep(.75,1.,rock)*.35); rock=clamp(rock-shr*.16*step(vP.y,1500.),0.,1.);
          
          // pareti: costoloni e canaloni larghi, cespugli sulle cenge
          vec2 wa=vec2((r1-.5)*210.+(b-.5)*260.+vP.y*(a-.42)*1.1,(r1-.5)*90.); vec2 qa=axA+wa, qb=axB+wa; float rA=N(vec2(qa.x*.0021,qa.y*.0008+.21))*.6+N(vec2(qa.x*.0067+.4,qa.y*.0021+.7))*.4, rB=N(vec2(qb.x*.0021,qb.y*.0008+.21))*.6+N(vec2(qb.x*.0067+.4,qb.y*.0021+.7))*.4; float rib=mix(rB,rA,kx); float gul=smoothstep(.34,.66,rib+(r2-.5)*.30+(cr-.5)*.16);
          float green=smoothstep(.50,.60,st2*.46+(1.-gul)*.10+r3*.36+(r4-.5)*.22+.055)*smoothstep(1500.,900.,vP.y); lime*=.80+.30*gul;
          vec3 al=mix(wood,lime,rock); al=mix(al,vec3(.030,.050,.020)*(.55+.9*r4)+vec3(.030,.030,.006)*r2,green*rock*.88); float shore=smoothstep(8.,2.,vP.y+(r4-.5)*4.); al=mix(al,vec3(.30,.285,.25)*(.7+.6*r4),shore*.8);
          float fade=1.-smoothstep(2500.,7000.,dist); float px=max(length(dFdx(vP)),length(dFdy(vP))); 
#define FA(c) (1.-smoothstep(.22,.85,px*(c)))
 n=bump(vP,n0,(crown*7.5*FA(.16)*(1.-mead)*(1.-rock)+((cr-.5)*30.*FA(.53)+(cr2-.5)*9.*FA(1.95)+(st2-.5)*4.*FA(1.4)+(r3-.5)*9.*FA(1.3)+(rib-.5)*110.*FA(.42))*rock)*(.35+.65*fade)+((r1-.5)*60.*FA(.10)+(r2-.5)*18.*FA(.36))*.55);
          float cs=smoothstep(.40,.60,N(p*.00021+vec2(.13,.62))*.7+N(p*.00063)*.3); float L=max(dot(n,uSun),0.)*smoothstep(0.,1.,vS)*mix(.42,1.,cs);
          float ao=mix(.62+.45*crown,(.62+.45*cr)*(.74+.38*gul),rock); vec3 amb=mix(vec3(.10,.125,.12),vec3(.21,.30,.44),n.y*.5+.5)*ao; vec3 trans=vec3(.05,.07,.01)*(1.-rock)*pow(max(dot(V/dist,uSun),0.),3.)*crown*vS;
          vec3 col=al*(vec3(3.15,2.62,1.95)*L+amb*1.15)+trans; col=haze(col,V/dist,dist*1.55); gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.landM = new THREE.Mesh(g, m); this.landM.frustumCulled = false; this.scene.add(this.landM);
  }
  town() { // Torbole e Riva, cipressi e ulivi lungo la riva nord
    const r = rng(4242), box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, .5, 0); const roof = new THREE.CylinderGeometry(.02, .74, .42, 4, 1); roof.rotateY(Math.PI / 4); roof.translate(0, 1.21, 0);
    const mk = c => { const m = new THREE.MeshLambertMaterial({ color: c }); this.fogify(m); return m; };
    const spots = []; let guard = 0; while (spots.length < 330 && guard++ < 9000) { const k = r(), cx = k < .5 ? 980 : k < .82 ? -620 : 260, sp = k < .5 ? 300 : k < .82 ? 420 : 900; const x = cx + (r() + r() - 1) * sp, y = 1485 + r() * r() * (k < .5 ? 420 : 520); const h = terrain(x, y); if (h > 2 && h < 90) spots.push([x, h, y]); }
    const W = new THREE.InstancedMesh(box, mk(0xffffff), spots.length), Rf = new THREE.InstancedMesh(roof, mk(0xffffff), spots.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), C = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    const walls = [0xf1dcb0, 0xe9c48f, 0xf5ead6, 0xe6b08a, 0xf3e2c4, 0xd99c78, 0xfaf3e6]; spots.forEach(([x, h, y], i) => { const w = 10 + r() * 12, d = 9 + r() * 7, t = 7 + r() * 9; Q.setFromAxisAngle(up, (r() - .5) * .7); M.compose(new THREE.Vector3(x, h - 2, -y), Q, new THREE.Vector3(w, t, d)); W.setMatrixAt(i, M); Rf.setMatrixAt(i, M); W.setColorAt(i, C.set(walls[(r() * walls.length) | 0])); Rf.setColorAt(i, C.setRGB(.42 + r() * .12, .17 + r() * .05, .10)); });
    const extra = new THREE.Group(); { const [tx, ty] = [1010, 1530]; const b = new THREE.Mesh(box, mk(0xf0dfbf)); b.scale.set(7, 34, 7); b.position.set(tx, 6, -ty); const c = new THREE.Mesh(new THREE.ConeGeometry(5.2, 9, 4), mk(0x8a3f28)); c.rotation.y = Math.PI / 4; c.position.set(tx, 44, -ty); extra.add(b, c); }
    const cone = new THREE.ConeGeometry(1, 1, 7); cone.translate(0, .5, 0); const ball = new THREE.IcosahedronGeometry(.5, 1); ball.translate(0, .45, 0); const T1 = [], T2 = []; guard = 0;
    while (T1.length + T2.length < 1900 && guard++ < 40000) { const k = r(); let x, y; if (k < .55) { x = -1000 + r() * 2300; y = 1500 + r() * r() * 700; } else { y = -900 + r() * 2300; x = r() < .3 ? -1090 - r() * 90 : 1190 + r() * 260; } const h = terrain(x, y); if (h < 1.5 || h > 46) continue; (r() < .28 ? T1 : T2).push([x, h, y]); }
    const inst = (geo, arr, f, col) => { const m = new THREE.InstancedMesh(geo, mk(0xffffff), arr.length); arr.forEach(([x, h, y], i) => { const [w, t] = f(); M.compose(new THREE.Vector3(x, h - .5, -y), Q.identity(), new THREE.Vector3(w, t, w)); m.setMatrixAt(i, M); m.setColorAt(i, col(C)); }); return m; };
    this.scene.add(W, Rf, extra, inst(cone, T1, () => [2.2 + r() * 1.4, 13 + r() * 10], c => c.setRGB(.035 + r() * .02, .075 + r() * .03, .035)), inst(ball, T2, () => { const a = 6 + r() * 7; return [a, a * .8]; }, c => c.setRGB(.045 + r() * .06, .085 + r() * .06, .028 + r() * .03)));
  }
  fogify(m) { m.onBeforeCompile = s => { s.uniforms.uSun = this.shared.uSun; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\n vec4 wpp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n wpp=instanceMatrix*wpp;\n#endif\n vWP=(modelMatrix*wpp).xyz;'); s.fragmentShader = 'uniform vec3 uSun; varying vec3 vWP;\n' + HAZEF + '\n' + s.fragmentShader.replace('#include <tonemapping_fragment>', '{ vec3 V=vWP-cameraPosition; float d=length(V); gl_FragColor.rgb=haze(gl_FragColor.rgb,V/d,d*1.35); }\n#include <tonemapping_fragment>'); }; }
  lights() {
    const s = this.sun = new THREE.DirectionalLight(0xffe6c0, 3.3); s.position.copy(SUN).multiplyScalar(30); this.scene.add(s, s.target);
    this.scene.add(new THREE.HemisphereLight(0xb9d4f2, 0x2f5a58, 1.15));
    if (this.q.shadow) { s.castShadow = true; s.shadow.mapSize.set(this.q.shadow, this.q.shadow); const c = s.shadow.camera; c.left = c.bottom = -7.5; c.right = c.top = 7.5; c.near = 1; c.far = 60; s.shadow.bias = -.0006; s.shadow.normalBias = .02; s.shadow.radius = 3; }
  }
  envMap() { // il paesaggio visto dal centro del lago, per i riflessi
    const rt = this.envRT = new THREE.WebGLCubeRenderTarget(this.q.env, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); const cam = new THREE.CubeCamera(1, 40000, rt); cam.position.set(0, 6, 0); this.scene.add(cam); cam.update(this.r, this.scene); this.scene.remove(cam);
    const pm = new THREE.PMREMGenerator(this.r); this.scene.environment = pm.fromCubemap(rt.texture).texture; this.scene.environmentIntensity = .55; pm.dispose();
  }
  water() {
    // griglia polare che segue la barca: maglie di 20-25 cm vicino, larghe lontano
    const A = this.q.seg, B = this.q.rings, pos = new Float32Array((A + 1) * (B + 1) * 3), idx = []; for (let j = 0; j <= B; j++) { const t = j / B, rad = j ? .21 * j + 9000 * t ** 8.5 + 26 * t ** 3 : 0; for (let i = 0; i <= A; i++) { const a = i / A * Math.PI * 2, k = (j * (A + 1) + i) * 3; pos[k] = Math.cos(a) * rad; pos[k + 2] = Math.sin(a) * rad; if (i < A && j < B) { const p = j * (A + 1) + i, q = p + A + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    this.cA = new Cascade(27, 2, 15, 4711, 256); this.cB = new Cascade(6.1, 2, 17, 991, 256); this.foam = new Foam(this.cA); this.field = new Field(this.q.field || 384, 48); this.field.u.uNoise.value = this.noise;
    // mappa del vento disegnata dalla lista delle chiazze
    this.windRT = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, depthBuffer: false }); this.patches = new Float32Array(32 * 6); this.windSize = 760;
    this.windU = { uA: { value: Array.from({ length: 32 }, () => new THREE.Vector4()) }, uB: { value: Array.from({ length: 32 }, () => new THREE.Vector2()) }, uN: { value: 0 }, uC: { value: new THREE.Vector2() }, uS: { value: this.windSize }, uAx: { value: new THREE.Vector4() } };
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.windU, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform vec4 uA[32]; uniform vec2 uB[32]; uniform int uN; uniform vec2 uC; uniform float uS; uniform vec4 uAx; varying vec2 vU; void main(){ vec2 p=uC+vU*uS*.5; float g=0.,l=1.; for(int i=0;i<32;i++){ if(i>=uN) break; vec2 d=p-uA[i].xy; float a=dot(d,uAx.xy)/uA[i].z,b=dot(d,uAx.zw)/uA[i].w; float w=1.-smoothstep(uB[i].y,1.,length(vec2(a,b))); float s=uB[i].x; if(s>0.) g=max(g,s*w); else l=min(l,1.+s*w); } gl_FragColor=vec4((1.+g)*l-1.,0.,0.,1.); }` })); quad.frustumCulled = false;
    this.windScene = new THREE.Scene(); this.windScene.add(quad); this.windCam = new THREE.Camera();
    // riflesso e ombra della barca
    { this.mirRT = new THREE.WebGLRenderTarget(this.q.mirror, this.q.mirror >> 1, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 }); this.mirCam = new THREE.PerspectiveCamera(); this.shRT = new THREE.WebGLRenderTarget(512, 512); this.shCam = new THREE.OrthographicCamera(-9, 9, 9, -9, 1, 80); }
    const U = this.wu = { ...this.shared, uT: { value: 0 }, uW: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) }, uP: { value: new Float32Array(5) }, uRip: { value: this.ripple }, uEnv: { value: this.envRT.texture }, uWind: { value: this.windRT.texture }, uWC: { value: new THREE.Vector2() }, uWS: { value: this.windSize }, uDrift: { value: new THREE.Vector2(0, 1) }, uU: { value: 6 }, uH: { value: .4 },
      tA: { value: this.cA.rt.textures[0] }, tAs: { value: this.cA.rt.textures[1] }, tBs: { value: this.cB.rt.textures[1] }, tF: { value: null }, tL: { value: null }, uLC: { value: new THREE.Vector2() }, uLS: { value: this.field.size }, uLA: { value: this.cA.L }, uLB: { value: this.cB.L }, tBub: { value: this.bub }, uSec: { value: null }, uB1: { value: new THREE.Matrix4() }, uB2: { value: new THREE.Matrix4() }, uBon: { value: new THREE.Vector2() }, uHull: { value: new THREE.Vector4() }, uHull2: { value: new THREE.Vector4() },
      uMir: { value: this.mirRT ? this.mirRT.texture : null }, uMM: { value: new THREE.Matrix4() }, uSh: { value: this.shRT ? this.shRT.texture : null }, uSM: { value: new THREE.Matrix4() }, uLod: { value: Math.log2(this.q.env) }, uVedo: { value: new THREE.Vector3(.25, 2.6, .80) } };
    const FN = /* glsl */`uniform vec4 uHull,uHull2; uniform vec2 uLC; uniform float uLS; uniform sampler2D tL;
      float inHull(vec2 p, vec4 h){ vec2 d=p-h.xy; float s=sin(h.z),c=cos(h.z); vec2 l=vec2(d.x*s+d.y*c,d.x*c-d.y*s); float t=clamp((l.x+.2)/2.5,0.,1.); float w=.60*(1.-pow(t,2.2))+.02; return h.w*smoothstep(-2.45,-2.1,l.x)*smoothstep(2.35,2.1,l.x)*smoothstep(w+.18,w-.05,abs(l.y)); }
      float hullE(vec2 p, vec4 h){ vec2 d=p-h.xy; float s=sin(h.z),c=cos(h.z); vec2 l=vec2(d.x*s+d.y*c,d.x*c-d.y*s); float t=clamp((l.x+.2)/2.45,0.,1.); vec2 q=vec2(max(max(l.x-2.2,-2.12-l.x),0.),max(abs(l.y)-.52*(1.-pow(t,2.3)),0.)); return length(q); } // metri dal bordo dello scafo sul pelo dell'acqua
      vec4 local(vec2 p){ vec2 u=(p-uLC)/uLS+.5; vec2 e=smoothstep(vec2(0.),vec2(.05),u)*smoothstep(vec2(0.),vec2(.05),1.-u); return texture2D(tL,u)*e.x*e.y; }`;
    this.waterMat = new THREE.ShaderMaterial({ uniforms: U, defines: { MIRROR: 1 }, vertexShader: /* glsl */`uniform float uT,uLA; uniform vec4 uW[5]; uniform float uP[5]; uniform sampler2D tA; uniform vec2 uDrift; varying vec3 vP; varying vec2 vQ; varying float vF; ${FN}
      void main(){ vec4 w=modelMatrix*vec4(position,1.); float r=length(position.xz); vF=1.-smoothstep(120.,420.,r); vec2 p=vec2(w.x,-w.z); vQ=p; float h=0.; for(int i=0;i<5;i++) h+=uW[i].w*sin(uW[i].x*p.x+uW[i].y*p.y-uW[i].z*uT+uP[i]);
        vec2 bx=vec2(uDrift.y,-uDrift.x); vec2 q=vec2(dot(p,bx),dot(p,uDrift)); float n=1.-smoothstep(35.,95.,r), hm=max(inHull(p,uHull),inHull(p,uHull2)); vec4 a=texture2DLodEXT(tA,q/uLA,0.); float k=n*(1.-.55*hm);
        vec2 d=(bx*a.x+uDrift*a.y)*1.15*k; vec4 L=local(p); w.xz+=vec2(d.x,-d.y); w.y+=h*vF+a.z*n+L.x*n*(1.-hm*.35); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`.replace(/texture2DLodEXT/g, 'textureLod'),
      fragmentShader: SKY + HAZEF + /* glsl */`uniform float uT,uWS,uU,uH,uLod,uLA,uLB; uniform vec4 uW[5]; uniform float uP[5]; uniform sampler2D uRip,uWind,tAs,tBs,tF,tBub; uniform samplerCube uEnv; uniform vec2 uWC,uDrift; uniform vec3 uVedo; varying vec3 vP; varying vec2 vQ; varying float vF; ${FN}
        #ifdef MIRROR
        uniform sampler2D uMir,uSh; uniform mat4 uMM,uSM;
        #endif
        uniform sampler2D uSec; uniform mat4 uB1,uB2; uniform vec2 uBon;
        bool dentro(mat4 m){ vec3 l=(m*vec4(vP,1.)).xyz; float u=(l.x+2.20)/4.50; if(u<0.||u>1.) return false; vec4 s=texture2D(uSec,vec2((u*63.+.5)/64.,.5)); float b=s.z+min(.13,(s.y-s.z)*.34); float w=l.y<b?s.w+.03:mix(s.w+.03,s.x,clamp((l.y-b)/(s.y-b),0.,1.)); return l.y>s.z+.02&&l.y<s.y+.03&&abs(l.z)<w-.022; }
        float D_GGX(float nh,float a){ float a2=a*a, d=nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d); }
        void main(){ if((uBon.x>.5&&dentro(uB1))||(uBon.y>.5&&dentro(uB2))) discard; vec2 p=vec2(vP.x,-vP.z); vec3 V=cameraPosition-vP; float dist=length(V); V/=dist;
          float g=0.; { vec2 u=(p-uWC)/uWS+.5; vec2 e=smoothstep(vec2(0.),vec2(.06),u)*smoothstep(vec2(0.),vec2(.06),1.-u); g=texture2D(uWind,u).r*e.x*e.y; }
          // raffiche: bordi irregolari, come le zampe di gatto; buchi: acqua liscia
          float cat=texture2D(uNoise,p*.021-uDrift*uT*.05).r, cat2=texture2D(uNoise,p*.09-uDrift*uT*.10).r; float gv=g*(.72+.75*(cat-.5)+.55*(cat2-.5)+.28);
          float U=uU*(1.+gv); vec2 s=vec2(0.); float h=0.; for(int i=0;i<5;i++){ float f=uW[i].x*vQ.x+uW[i].y*vQ.y-uW[i].z*uT+uP[i]; s+=uW[i].xy*uW[i].w*cos(f); h+=uW[i].w*sin(f); } s*=vF;
          vec2 bx=vec2(uDrift.y,-uDrift.x), q=vec2(dot(vQ,bx),dot(vQ,uDrift)); vec4 LF=local(p); float calm=1.-.55*clamp(LF.w,0.,1.);
          float mA=clamp(1.+gv*1.1,.45,1.7), mB=clamp(1.+gv*2.4,.16,2.3)*calm, mC=clamp(1.+gv*3.0,.10,2.7)*calm;
          vec4 a1=texture2D(tAs,q/uLA), a2=texture2D(tAs,q.yx*vec2(1.,-1.)/(uLA*2.63)+.31), b1=texture2D(tBs,q/uLB), b2=uLow>.5?b1.yxzw:texture2D(tBs,vec2(q.x*.83+q.y*.56,q.y*.83-q.x*.56)/(uLB*1.71)+.4);
          float n1=1.-smoothstep(260.,1500.,dist), n2=1.-smoothstep(50.,420.,dist), n4=1.-smoothstep(8.,70.,dist);
          vec2 d=(a1.xy*.80+vec2(-a2.y,a2.x)*.0+a2.yx*.32)*mA*n1+(b1.xy*.72+b2.xy*.52)*mB*n2;
          vec2 qd=vec2(0.,uT); vec3 r2=texture2D(uRip,q/1.9-qd*.33+.37).xyz-.5, r4=texture2D(uRip,q/.71-qd*.80+.11).xyz-.5; float mic=clamp(.018+.0085*uU,.03,.13); d+=(r2.xy*1.5*n2+r4.xy*1.7*n4)*mic*mC*1.5; d=bx*d.x+uDrift*d.y;
          { float e=uLS/384.*1.5; float x0=local(p-vec2(e,0.)).x,x1=local(p+vec2(e,0.)).x,y0=local(p-vec2(0.,e)).x,y1=local(p+vec2(0.,e)).x; d+=clamp(vec2(x1-x0,y1-y0)/(2.*e),-1.1,1.1)*(1.-smoothstep(30.,80.,dist)); }
          vec2 sl=s+d; vec3 N=normalize(vec3(-sl.x,1.,sl.y)); float lost=(1.-n1)*.0135*uU*mA+(1.-n2)*(.03+.0105*uU)*mB*.9+(1.-n4)*mic*mC*.8; float sg=clamp(.018+lost,.02,.34);
          float nv=max(dot(N,V),.012); float F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));
          vec3 R=reflect(-V,normalize(vec3(N.x*.85,N.y+smoothstep(100.,900.,dist)*.5,N.z*.85))); R.y=abs(R.y)+.012; vec3 refl=textureLod(uEnv,R,clamp(sg*15.,0.,uLod-3.)).rgb; refl=mix(refl,skyBase(normalize(R+vec3(0.,sg*1.1,0.))),clamp(sg*2.0,0.,.75));
          float shadow=1.;
          #ifdef MIRROR
          { if(uLow<.5){ vec4 u=uMM*vec4(vP.x,0.,vP.z,1.); vec2 uv=u.xy/u.w; vec2 off=vec2(sl.x*.9-sl.y*.2,abs(sl.y)*1.2+abs(sl.x)*.5)*.10; vec2 o1=off*vec2(1.,-1.); float lb=1.0+sg*7.; vec4 m=textureLod(uMir,uv+o1,lb)*.5+textureLod(uMir,uv+o1*1.6+vec2(.002,0.),lb+.6)*.25+textureLod(uMir,uv+o1*.45-vec2(.002,0.),lb+.6)*.25; if(u.w>0.&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.) refl=mix(refl,m.rgb/max(m.a,.001),clamp(m.a,0.,1.)*.92);
            vec4 z=uSM*vec4(vP+vec3(sl.x,0.,-sl.y)*.35,1.); if(z.x>0.&&z.x<1.&&z.y>0.&&z.y<1.){ float o=.004; shadow=1.-.66*(texture2D(uSh,z.xy).a*.4+.15*(texture2D(uSh,z.xy+vec2(o,o)).a+texture2D(uSh,z.xy-vec2(o,o)).a+texture2D(uSh,z.xy+vec2(-o,o)).a+texture2D(uSh,z.xy+vec2(o,-o)).a)); } } }
          #endif
          // colore dell'acqua: profondo e scuro in basso, verde-petrolio dove il sole attraversa la cresta
          float hh=h+(vP.y-h*vF)*1.4; float crest=clamp(hh/max(uH,.12)*.55+.38,0.,1.35); float sunN=max(dot(N,uSun),0.); vec3 sunC=vec3(1.,.87,.66);
          vec3 deep=vec3(.0035,.030,.040), sss=vec3(.012,.165,.150); float back=pow(max(dot(-V,normalize(uSun+N*.35)),0.),4.);
          vec3 body=deep*(.75+.7*sunN*shadow)+sss*(.17+.20*crest*crest)*(.35+.9*sunN*shadow)*pow(nv,.6)*1.35+sss*back*crest*(.35+uH*1.3)*shadow*1.5; body+=vec3(.045,.21,.195)*smoothstep(0.,1.3,LF.w)*(.35+.65*shadow*sunN)*.60;
          body*=mix(vec3(1.),vec3(.36,.46,.60),clamp(gv*2.6,0.,1.)); body=mix(body,vec3(.10,.235,.262),clamp(-gv*.70,0.,.42));
          vec3 col=mix(body,refl,F*mix(1.,.62,clamp(gv*2.8,0.,1.))*mix(1.,1.25,clamp(-gv*2.,0.,1.)));
          vec3 H=normalize(V+uSun); float nh=max(dot(N,H),0.); float al=clamp(.045+sg*.75,.045,.34); float sp=D_GGX(nh,al*al+.002)*F*.20/max(nv,.12); col+=sunC*min(sp*3.2,28.)*shadow*max(sunN,.15);
          // la raffica si legge da lontano: acqua increspata e scura; il buco e' liscio e chiaro
          col*=mix(vec3(1.),vec3(.46,.55,.66),smoothstep(.03,.26,gv)); col=mix(col,col*1.10+vec3(.030,.040,.044),smoothstep(.05,.30,-gv));
          // accanto allo scafo: ombra di contatto, e l'acqua limpida lascia vedere quello che sta sotto (barca e gambe sono gia' disegnate)
          float eH=min(uHull.w>-.5?hullE(p,uHull):99.,99.), om=exp(-eH/.17)*uHull.w; col*=1.-.40*om; float tr=uVedo.z*smoothstep(uVedo.y,uVedo.x,eH)*(1.-F)*pow(nv,.35)*(1.-.6*clamp(LF.w,0.,1.));
          // schiuma: creste rotte + scia + impatti
          float cv=texture2D(tF,q/uLA).r*(1.-smoothstep(60.,700.,dist)*.55); float ph=clamp(crest*.9+.1,0.,1.)*smoothstep(4.4,8.5,U); float wc=cv*ph*clamp(1.+gv*1.8,.2,2.); float bu=texture2D(tBub,p*.42+sl*.05).r*.6+texture2D(tBub,p*1.37+.3).r*.4, bn=texture2D(uNoise,p*.33).r; bu=mix(bu,.55,smoothstep(20.,120.,dist));
          float nr=1.-smoothstep(22.,110.,dist); float b3=texture2D(tBub,p*3.1+.6+sl*.04).r, b4=texture2D(uNoise,p*1.13).r; wc=min(wc,1.05)*(.35+1.25*smoothstep(.25,.75,b4*.6+bn*.5)); float cov=max(wc*.95,LF.z); float net=bu*.50+bn*.26+mix(.5,b3,nr)*.18+b4*.16; float fo=smoothstep(1.06-cov*.86,1.30-cov*.62,net)*smoothstep(.02,.14,cov); fo=max(fo*.92,smoothstep(1.0,1.5,cov+(b4-.5)*.8)*.95);
          float rel=(texture2D(tBub,p*1.37+.3+uSun.xz*vec2(.045,-.045)).r-texture2D(tBub,p*1.37+.3-uSun.xz*vec2(.045,-.045)).r)*.55+(texture2D(uNoise,p*1.13+uSun.xz*vec2(.03,-.03)).r-b4)*1.7; vec3 fc=vec3(.50,.60,.66)*(.52+.30*N.y)+sunC*(.50+.50*sunN)*shadow*(.62-rel*1.1*nr); fc*=.70+.36*mix(.6,b3,nr)+.14*bn; fc=mix(vec3(.10,.30,.30)+fc*.45,fc,smoothstep(.10,.70,fo)); tr*=1.-clamp(fo*1.15,0.,1.); col-=body*(1.-F)*tr*.92; col=mix(col,fc,clamp(fo,0.,1.)*.95);
          col=haze(max(col,vec3(0.)),-V,dist*1.15); gl_FragColor=vec4(col,tr);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    Object.assign(this.waterMat, { transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); // si disegna dopo la barca: colore suo piu' quello che traspare
    { const f = this.fondo = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshBasicMaterial({ color: new THREE.Color(...ACQUA) })); f.rotation.x = -Math.PI / 2; f.position.y = -2.6; f.renderOrder = -9; f.frustumCulled = false; this.scene.add(f); }
    this.waterM = new THREE.Mesh(g, this.waterMat); this.waterM.frustumCulled = false; this.waterM.renderOrder = -5; this.scene.add(this.waterM);
  }
  setWind(field, waves) {
    this.wf = field; this.waves = waves; const U = this.wu; waves.c.forEach((c, i) => { U.uW.value[i].set(c.kx, c.ky, c.w, c.a); U.uP.value[i] = c.p; }); U.uH.value = Math.max(.05, waves.H * .6);
    U.uDrift.value.set(field.ax ?? 0, field.ay ?? 1); const Uw = U.uU.value = (field.U ?? field.cfg.mean * KN); this.cA.wind(.0135 * Uw); this.cB.wind(.03 + .0105 * Uw); this.foamTh = .0135 * Uw * lerp(3.4, 1.45, smooth(4.9, 8.8, Uw)); this.field.reset(); this.windU.uAx.value.set(field.ax ?? 0, field.ay ?? 1, field.bx ?? 1, field.by ?? 0);
  }
  // quota dell'acqua che si vede: onde della fisica piu' onde corte (che nella fisica non ci sono). corte = solo la seconda parte
  corte(x, y, t) { const U = this.wu.uDrift.value, o = this._o || (this._o = [0, 0, 0]), A = this.cA; let a = x * U.y - y * U.x, c = x * U.x + y * U.y; A.punto(a, c, t, o); return A.punto(a - 1.15 * o[0], c - 1.15 * o[1], t, o)[2]; }
  pelo(x, y, t) { return this.waves.at(x, y, t, this._w || (this._w = { h: 0, sx: 0, sy: 0 })).h + this.corte(x, y, t); }
  // boats: scafi vicini; dt per far avanzare campo e schiuma
  update(t, x, y, cam, casters, boats, dt, only) {
    const U = this.wu; U.uT.value = t; if (dt > 0 || !U.tF.value) { if (!only || !U.tF.value) { this.cA.update(this.r, t); this.cB.update(this.r, t); this.foam.update(this.r, Math.max(dt, .004), this.foamTh); } if (boats) { this.acc = Math.min(.05, (this.acc || 0) + dt); const n = Math.floor(this.acc * 60 + .02); this.acc -= n / 60; this.field.update(this.r, boats, t, n); } U.tF.value = this.foam.tex; U.tL.value = this.field.tex; U.uLC.value.set(this.field.c[0] * this.field.dx, this.field.c[1] * this.field.dx); }
    if (boats) { const h = (v, b) => (b ? v.set(b.x, b.y, b.psi, b.mask ?? 1) : v.set(0, 0, 0, 0)); h(U.uHull.value, boats[0]); h(U.uHull2.value, boats[1]); U.uBon.value.set(boats[0]?.inv ? 1 : 0, boats[1]?.inv ? 1 : 0); { const cap = boats[0] && !boats[0].mask, v = U.uVedo.value; v.y += ((cap ? 8.5 : 2.6) - v.y) * .05; } if (boats[0]?.inv) U.uB1.value.copy(boats[0].inv); if (boats[1]?.inv) U.uB2.value.copy(boats[1].inv); } this.waterM.position.set(Math.round(x * 2) / 2, 0, Math.round(-y * 2) / 2); this.fondo.position.set(x, -2.6, -y);
    if (only) return; if (this.wf.list) { const n = this.wf.list(x, y, t, this.windSize * .62, 32, this.patches), P = this.patches, W = this.windU; for (let i = 0; i < n; i++) { W.uA.value[i].set(P[i * 6], P[i * 6 + 1], P[i * 6 + 2], P[i * 6 + 3]); W.uB.value[i].set(P[i * 6 + 4], P[i * 6 + 5]); } W.uN.value = n; W.uC.value.set(x, y); U.uWC.value.set(x, y); const o = this.r.getRenderTarget(); this.r.setRenderTarget(this.windRT); this.r.render(this.windScene, this.windCam); this.r.setRenderTarget(o); }
    this.sun.target.position.set(x, 2.2, -y); this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 30);
    if (this.mirOn) { this.passes(x, y, cam, casters); this.mirDirty = true; } else if (this.mirDirty !== false) { const r = this.r, o = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setClearColor(0, 0); for (const t of [this.mirRT, this.shRT]) { r.setRenderTarget(t); r.clear(); } r.setRenderTarget(o); r.setClearColor(cc, ca); this.mirDirty = false; } // riflessi spenti: immagini vuote
  }
  passes(x, y, cam, casters) { // solo barche e boe, su sfondo trasparente
    const r = this.r, o = r.getRenderTarget(), S = this.scene, hidden = [], tm = r.toneMapping, env = S.environment, au = r.shadowMap.autoUpdate, cc = new THREE.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); r.toneMapping = THREE.NoToneMapping; r.shadowMap.autoUpdate = false;
    for (const c of S.children) if (c.visible && !casters.includes(c) && !c.isLight) { c.visible = false; hidden.push(c); }
    const M = this.mirCam; M.copy(cam); M.projectionMatrix.copy(cam.projectionMatrix); const flip = new THREE.Matrix4().makeScale(1, -1, 1); // camera specchiata sotto l'acqua
    const pos = cam.getWorldPosition(new THREE.Vector3()), dir = cam.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())); pos.y *= -1; dir.y *= -1; up.y *= -1; M.position.copy(pos); M.up.copy(up); M.lookAt(pos.clone().add(dir)); M.updateMatrixWorld(true); M.matrixWorldInverse.copy(M.matrixWorld).invert();
    this.wu.uMM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(M.projectionMatrix).multiply(M.matrixWorldInverse);
    { // piano vicino inclinato sul pelo dell'acqua (Lengyel): taglia cio' che sta sotto senza raddoppiare gli shader
      const e = M.projectionMatrix.elements, n = new THREE.Vector3(0, 1, 0).transformDirection(M.matrixWorldInverse), p = new THREE.Vector3(0, 0, 0).applyMatrix4(M.matrixWorldInverse), c = new THREE.Vector4(n.x, n.y, n.z, -n.dot(p)), q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; M.projectionMatrixInverse.copy(M.projectionMatrix).invert(); }
    r.setClearColor(0, 0); r.setRenderTarget(this.mirRT); r.clear(); r.render(S, M);
    const C = this.shCam; C.position.set(x, 0, -y).addScaledVector(SUN, 40); C.up.set(0, 1, 0); C.lookAt(x, 1.5, -y); C.updateMatrixWorld(true); C.matrixWorldInverse.copy(C.matrixWorld).invert(); C.updateProjectionMatrix(); this.wu.uSM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(C.projectionMatrix).multiply(C.matrixWorldInverse); r.setRenderTarget(this.shRT); r.clear(); r.render(S, C);
    for (const c of hidden) c.visible = true; r.setRenderTarget(o); r.setClearColor(cc, ca); r.toneMapping = tm; r.shadowMap.autoUpdate = au;
  }
}
