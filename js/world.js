// Lago di Garda nel pomeriggio: cielo, montagne, paese, acqua. Solo grafica.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth, KN } from './wind.js';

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
  const wob = 90 * n2(y / 700, 3.3) + 30 * n2(y / 210, 8.1);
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
uniform vec3 uSun; uniform sampler2D uNoise;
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
  const d = new Uint8Array(n * n * 4), r = rng(77), oct = [4, 8, 16, 32], g = oct.map(k => Float32Array.from({ length: k * k }, r));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0, a = .5, t = 0; oct.forEach((k, o) => { const u = x / n * k, w = y / n * k, i = u | 0, j = w | 0, fx = u - i, fy = w - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), G = g[o], q = (a, b) => G[((b % k) * k) + (a % k)]; v += a * lerp(lerp(q(i, j), q(i + 1, j), sx), lerp(q(i, j + 1), q(i + 1, j + 1), sx), sy); t += a; a *= .5; }); const c = v / t * 255, p = (y * n + x) * 4; d[p] = d[p + 1] = d[p + 2] = c; d[p + 3] = 255; }
  const T = new THREE.DataTexture(d, n, n); T.wrapS = T.wrapT = THREE.RepeatWrapping; T.magFilter = THREE.LinearFilter; T.minFilter = THREE.LinearMipmapLinearFilter; T.generateMipmaps = true; T.needsUpdate = true; return T;
}
function rippleTex(n = 256) { // increspature: normale (rg) e altezza (b), ripetibile
  const h = new Float32Array(n * n), r = rng(991); for (let k = 0; k < 58; k++) { const m = 2 + r() * 22, a = (r() - .5) * 2.1 + Math.PI / 2, kx = Math.round(Math.cos(a) * m), ky = Math.round(Math.sin(a) * m) || 1, p = r() * 6.28, A = 1 / Math.pow(Math.hypot(kx, ky), 1.15); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] += A * Math.sin(2 * Math.PI * (kx * x + ky * y) / n + p); }
  const d = new Uint8Array(n * n * 4); let sd = 0; const gx = new Float32Array(n * n), gy = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; gx[i] = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n]; gy[i] = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]; sd += gx[i] ** 2 + gy[i] ** 2; } sd = Math.sqrt(sd / n / n / 2);
  for (let i = 0; i < n * n; i++) { d[i * 4] = clamp(127.5 + gx[i] / sd * 40, 0, 255); d[i * 4 + 1] = clamp(127.5 + gy[i] / sd * 40, 0, 255); d[i * 4 + 2] = clamp(127.5 + h[i] * 45, 0, 255); d[i * 4 + 3] = 255; }
  const T = new THREE.DataTexture(d, n, n); T.wrapS = T.wrapT = THREE.RepeatWrapping; T.magFilter = THREE.LinearFilter; T.minFilter = THREE.LinearMipmapLinearFilter; T.generateMipmaps = true; T.anisotropy = 8; T.needsUpdate = true; return T;
}

export class World {
  constructor(renderer, scene, q) {
    this.r = renderer; this.scene = scene; this.q = q; this.noise = noiseTex(); this.ripple = rippleTex();
    this.shared = { uSun: { value: SUN }, uNoise: { value: this.noise } };
    this.sky(); this.land(); this.town(); this.lights(); this.envMap(); this.water();
  }
  sky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.shared, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: SKY + 'varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=skyFull(d); c+=vec3(1.,.93,.8)*smoothstep(.99965,.9999,dot(d,uSun))*18.; gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' });
    this.skyM = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); this.skyM.frustumCulled = false; this.skyM.renderOrder = -10; this.scene.add(this.skyM);
  }
  land() {
    const N = 420, R = 11500, c0 = [0, 600]; const H = new Float32Array(N * N), at = (i, j) => H[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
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
    const m = new THREE.ShaderMaterial({ uniforms: this.shared, vertexShader: 'attribute float aS; varying float vS; varying vec3 vP,vN; void main(){ vS=aS; vP=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: SKY + HAZEF + '\n' + /* glsl */`varying float vS; varying vec3 vP,vN;
        float N(vec2 p){ return texture2D(uNoise,p).r; }
        float M(vec2 p){ vec2 q=mat2(.80,.60,-.60,.80)*p; return N(p)*.5+N(q*2.31+.17)*.3+N(q.yx*5.03+.53)*.2; }
        void main(){ vec3 n=normalize(vN); vec2 p=vP.xz; float a=M(p*.00037),b=M(p*.0019+.3),c=M(p*.0083+.6); float al2=p.x*.78+p.y*.62, al3=p.y*.83-p.x*.55; float ax=abs(vN.x)>abs(vN.z)?p.y:p.x;
          float e=N(vec2(ax*.0023+a*.35,vP.y*.0006+b*.10)), e2=N(vec2(ax*.0091+b*.3,vP.y*.0021+c*.08)), e3=N(vec2(ax*.031+c*.2,vP.y*.011)), st=N(vec2(ax*.0011+b*.2,vP.y*.0125+a*.6)); // colate, spaccature, strati
          vec3 dn=vec3(M(p*.0042+.004)-M(p*.0042-.004),0.,M(p*.0042+vec2(.004,-.004))-M(p*.0042+vec2(-.004,.004))); n=normalize(n+dn*2.2+vec3(e2-.5,0.,e3-.5)*.75);
          float slope=1.-normalize(vN).y; float rock=smoothstep(.30,.56,slope+(b-.5)*.55+(e2-.5)*.35+smoothstep(900.,1700.,vP.y)*.30-smoothstep(260.,30.,vP.y)*.05);
          vec3 lime=mix(vec3(.300,.285,.255),vec3(.560,.525,.465),clamp(e*.55+e2*.5+(st-.5)*.8,0.,1.)); lime*=.60+.75*smoothstep(.22,.74,e2*.6+e3*.4); lime=mix(lime,vec3(.215,.215,.20),smoothstep(.54,.78,e)*.6); lime=mix(lime,vec3(.46,.36,.26),smoothstep(.60,.80,st*.6+c*.4)*.35);
          vec3 wood=mix(vec3(.026,.058,.024),vec3(.092,.130,.046),clamp(b*.8+c*.8-.35,0.,1.)); wood*=.55+.95*c; vec3 meadow=vec3(.17,.215,.075); wood=mix(wood,meadow,smoothstep(.55,.68,a)*smoothstep(.24,.08,slope)*.75);
          rock=clamp(rock-smoothstep(.55,.75,c)*.55,0.,1.); vec3 al=mix(wood,lime,rock); float shore=smoothstep(7.,1.5,vP.y); al=mix(al,vec3(.40,.38,.33),shore*.6);
          float L=max(dot(n,uSun),0.)*smoothstep(0.,1.,vS); vec3 amb=mix(vec3(.13,.16,.17),vec3(.24,.33,.47),n.y*.5+.5);
          vec3 col=al*(vec3(2.75,2.35,1.80)*L+amb*1.10); vec3 V=vP-cameraPosition; float d=length(V); col=haze(col,V/d,d*1.35); gl_FragColor=vec4(col,1.);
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
    // griglia polare che segue la barca: fitta vicino, larga lontano
    const A = this.q.seg, B = this.q.rings, pos = new Float32Array((A + 1) * (B + 1) * 3), idx = []; for (let j = 0; j <= B; j++) { const t = j / B, rad = j ? 1.2 * j * .55 + 9000 * t ** 5.5 : 0; for (let i = 0; i <= A; i++) { const a = i / A * Math.PI * 2, k = (j * (A + 1) + i) * 3; pos[k] = Math.cos(a) * rad; pos[k + 2] = Math.sin(a) * rad; if (i < A && j < B) { const p = j * (A + 1) + i, q = p + A + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    // mappa del vento disegnata dalla lista delle chiazze
    this.windRT = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, depthBuffer: false }); this.patches = new Float32Array(32 * 6); this.windSize = 760;
    this.windU = { uA: { value: Array.from({ length: 32 }, () => new THREE.Vector4()) }, uB: { value: Array.from({ length: 32 }, () => new THREE.Vector2()) }, uN: { value: 0 }, uC: { value: new THREE.Vector2() }, uS: { value: this.windSize }, uAx: { value: new THREE.Vector4() } };
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.windU, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform vec4 uA[32]; uniform vec2 uB[32]; uniform int uN; uniform vec2 uC; uniform float uS; uniform vec4 uAx; varying vec2 vU; void main(){ vec2 p=uC+vU*uS*.5; float g=0.,l=1.; for(int i=0;i<32;i++){ if(i>=uN) break; vec2 d=p-uA[i].xy; float a=dot(d,uAx.xy)/uA[i].z,b=dot(d,uAx.zw)/uA[i].w; float w=1.-smoothstep(uB[i].y,1.,length(vec2(a,b))); float s=uB[i].x; if(s>0.) g=max(g,s*w); else l=min(l,1.+s*w); } gl_FragColor=vec4((1.+g)*l-1.,0.,0.,1.); }` })); quad.frustumCulled = false;
    this.windScene = new THREE.Scene(); this.windScene.add(quad); this.windCam = new THREE.Camera();
    // riflesso e ombra della barca
    if (this.q.mirror) { this.mirRT = new THREE.WebGLRenderTarget(this.q.mirror, this.q.mirror >> 1, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 }); this.mirCam = new THREE.PerspectiveCamera(); this.shRT = new THREE.WebGLRenderTarget(512, 512); this.shCam = new THREE.OrthographicCamera(-9, 9, 9, -9, 1, 80); }
    const U = this.wu = { ...this.shared, uT: { value: 0 }, uW: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) }, uP: { value: new Float32Array(5) }, uRip: { value: this.ripple }, uEnv: { value: this.envRT.texture }, uWind: { value: this.windRT.texture }, uWC: { value: new THREE.Vector2() }, uWS: { value: this.windSize }, uDrift: { value: new THREE.Vector2(0, 1) }, uU: { value: 6 }, uH: { value: .4 },
      uMir: { value: this.mirRT ? this.mirRT.texture : null }, uMM: { value: new THREE.Matrix4() }, uSh: { value: this.shRT ? this.shRT.texture : null }, uSM: { value: new THREE.Matrix4() }, uLod: { value: Math.log2(this.q.env) } };
    this.waterMat = new THREE.ShaderMaterial({ uniforms: U, defines: this.q.mirror ? { MIRROR: 1 } : {}, vertexShader: /* glsl */`uniform float uT; uniform vec4 uW[5]; uniform float uP[5]; varying vec3 vP; varying float vF; void main(){ vec4 w=modelMatrix*vec4(position,1.); float r=length(position.xz); vF=1.-smoothstep(120.,420.,r); float h=0.; for(int i=0;i<5;i++) h+=uW[i].w*sin(uW[i].x*w.x-uW[i].y*w.z-uW[i].z*uT+uP[i]); w.y+=h*vF; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: SKY + HAZEF + /* glsl */`uniform float uT,uWS,uU,uH,uLod; uniform vec4 uW[5]; uniform float uP[5]; uniform sampler2D uRip,uWind; uniform samplerCube uEnv; uniform vec2 uWC,uDrift; varying vec3 vP; varying float vF;
        #ifdef MIRROR
        uniform sampler2D uMir,uSh; uniform mat4 uMM,uSM;
        #endif
        void main(){ vec2 p=vec2(vP.x,-vP.z); vec3 V=cameraPosition-vP; float dist=length(V); V/=dist;
          float g=0.; { vec2 u=(p-uWC)/uWS+.5; vec2 e=smoothstep(vec2(0.),vec2(.06),u)*smoothstep(vec2(0.),vec2(.06),1.-u); g=texture2D(uWind,u).r*e.x*e.y; }
          // bordi irregolari, come le "zampe di gatto"
          float cat=texture2D(uNoise,p*.021-uDrift*uT*.05).r, cat2=texture2D(uNoise,p*.09-uDrift*uT*.10).r; float gv=g*(.72+.75*(cat-.5)+.55*(cat2-.5)+.28);
          float U=uU*(1.+gv); float ruf=clamp(.030+.0145*U+max(gv,0.)*.10,.015,.34)*(1.-.72*smoothstep(0.,-.45,gv));
          vec2 s=vec2(0.); float h=0.; for(int i=0;i<5;i++){ float f=uW[i].x*p.x+uW[i].y*p.y-uW[i].z*uT+uP[i]; s+=uW[i].xy*uW[i].w*cos(f); h+=uW[i].w*sin(f); } s*=vF;
          vec2 dr=uDrift*uT; vec2 bx=vec2(uDrift.y,-uDrift.x); vec2 q=vec2(dot(p,bx),dot(p,uDrift)), qd=vec2(0.,uT);
          vec3 r1=texture2D(uRip,q/7.3-qd*.15).xyz-.5, r2=texture2D(uRip,q/2.9-qd*.30+.37).xyz-.5, r3=texture2D(uRip,q.yx/29.+qd.yx*.03).xyz-.5, r4=texture2D(uRip,q/1.13-qd*.62+.11).xyz-.5;
          float n1=1.-smoothstep(140.,900.,dist), n2=1.-smoothstep(40.,260.,dist), n4=1.-smoothstep(10.,70.,dist);
          vec2 d=(r1.xy*2.1*n1+r2.xy*1.9*n2+r3.xy*1.4+r4.xy*1.5*n4)*ruf*2.1; d=bx*d.x+uDrift*d.y; vec2 sl=s+d; vec3 N=normalize(vec3(-sl.x,1.,sl.y));
          float sg=ruf*1.15+smoothstep(60.,1200.,dist)*.085; float nv=max(dot(N,V),.012); float F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));
          vec3 R=reflect(-V,normalize(vec3(N.x*.8,N.y+smoothstep(100.,900.,dist)*.6,N.z*.8))); R.y=abs(R.y)+.012; vec3 refl=textureLod(uEnv,vec3(R.x,R.y,R.z),clamp(sg*16.,0.,uLod-3.)).rgb; refl=mix(refl,skyBase(normalize(R+vec3(0.,sg*1.1,0.))),clamp(sg*2.1,0.,.75));
          float shadow=1.;
          #ifdef MIRROR
          { vec4 u=uMM*vec4(vP.x,0.,vP.z,1.); vec2 uv=u.xy/u.w; vec2 off=vec2(sl.x*.9-sl.y*.2,abs(sl.y)*1.2+abs(sl.x)*.5)*.11; vec2 o1=off*vec2(1.,-1.); float lb=1.2+sg*7.; vec4 m=textureLod(uMir,uv+o1,lb)*.5+textureLod(uMir,uv+o1*1.6+vec2(.002,0.),lb+.6)*.25+textureLod(uMir,uv+o1*.45-vec2(.002,0.),lb+.6)*.25; if(u.w>0.&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.) refl=mix(refl,m.rgb/max(m.a,.001),clamp(m.a,0.,1.)*.92); vec4 z=uSM*vec4(vP,1.); if(z.x>0.&&z.x<1.&&z.y>0.&&z.y<1.){ float o=.004; shadow=1.-.62*(texture2D(uSh,z.xy).a*.4+.15*(texture2D(uSh,z.xy+vec2(o,o)).a+texture2D(uSh,z.xy-vec2(o,o)).a+texture2D(uSh,z.xy+vec2(-o,o)).a+texture2D(uSh,z.xy+vec2(o,-o)).a)); } }
          #endif
          float sunS=max(dot(N,uSun),0.); vec3 deep=vec3(.006,.050,.062), teal=vec3(.010,.150,.145); float crest=clamp(h/max(uH,.12)+.35,0.,1.); vec3 body=mix(deep,teal,.34+.30*crest)*(.55+1.05*sunS*shadow); body+=vec3(.02,.20,.17)*pow(max(dot(-V,uSun),0.),3.)*crest*uH*.9*shadow; body=mix(body,body*vec3(.52,.62,.74),clamp(gv*1.7,0.,1.)); body=mix(body,vec3(.13,.27,.30),clamp(-gv*.75,0.,.45));
          vec3 col=mix(body,refl,F*mix(1.,.86,clamp(gv*2.,0.,1.)));
          vec3 H=normalize(V+uSun); float nh=max(dot(N,H),0.); float gl=pow(nh,1200.)*22.*n4+pow(nh,mix(520.,110.,clamp(sg*3.2,0.,1.)))*mix(5.5,1.35,clamp(sg*3.2,0.,1.)); col+=vec3(1.,.82,.58)*gl*shadow;
          // ochette
          float cap=smoothstep(4.6,9.5,U)*(.10+.42*smoothstep(5.,11.,U)); float fo=smoothstep(1.-cap*.55,1.05,crest*.62+.46*(r1.z+.5)+.10*r2.z)*smoothstep(.42,.62,texture2D(uNoise,p*.13-dr*.02).r+.06*cap); fo*=1.-smoothstep(500.,1500.,dist)*.6; col=mix(col,vec3(.86,.90,.92)*(.55+.6*sunS*shadow),clamp(fo,0.,1.)*.85);
          col=haze(col,-V,dist*1.15); gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.waterM = new THREE.Mesh(g, this.waterMat); this.waterM.frustumCulled = false; this.waterM.renderOrder = -5; this.scene.add(this.waterM);
  }
  setWind(field, waves) {
    this.field = field; this.waves = waves; const U = this.wu; waves.c.forEach((c, i) => { U.uW.value[i].set(c.kx, c.ky, c.w, c.a); U.uP.value[i] = c.p; }); U.uH.value = Math.max(.05, waves.H * .6);
    U.uDrift.value.set(field.ax ?? 0, field.ay ?? 1); U.uU.value = (field.U ?? field.cfg.mean * KN); this.windU.uAx.value.set(field.ax ?? 0, field.ay ?? 1, field.bx ?? 1, field.by ?? 0);
  }
  update(t, x, y, cam, casters) {
    const U = this.wu; U.uT.value = t; this.waterM.position.set(Math.round(x * 2) / 2, 0, Math.round(-y * 2) / 2);
    if (this.field.list) { const n = this.field.list(x, y, t, this.windSize * .62, 32, this.patches), P = this.patches, W = this.windU; for (let i = 0; i < n; i++) { W.uA.value[i].set(P[i * 6], P[i * 6 + 1], P[i * 6 + 2], P[i * 6 + 3]); W.uB.value[i].set(P[i * 6 + 4], P[i * 6 + 5]); } W.uN.value = n; W.uC.value.set(x, y); U.uWC.value.set(x, y); const o = this.r.getRenderTarget(); this.r.setRenderTarget(this.windRT); this.r.render(this.windScene, this.windCam); this.r.setRenderTarget(o); }
    this.sun.target.position.set(x, 2.2, -y); this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 30);
    if (this.mirRT && this.mirOn !== false) this.passes(x, y, cam, casters);
  }
  passes(x, y, cam, casters) { // solo barche e boe, su sfondo trasparente
    const r = this.r, o = r.getRenderTarget(), S = this.scene, hidden = [], tm = r.toneMapping, env = S.environment, au = r.shadowMap.autoUpdate, cc = new THREE.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); r.toneMapping = THREE.NoToneMapping; r.shadowMap.autoUpdate = false;
    for (const c of S.children) if (c.visible && !casters.includes(c) && !c.isLight) { c.visible = false; hidden.push(c); }
    const M = this.mirCam; M.copy(cam); M.projectionMatrix.copy(cam.projectionMatrix); const flip = new THREE.Matrix4().makeScale(1, -1, 1); // camera specchiata sotto l'acqua
    const pos = cam.getWorldPosition(new THREE.Vector3()), dir = cam.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())); pos.y *= -1; dir.y *= -1; up.y *= -1; M.position.copy(pos); M.up.copy(up); M.lookAt(pos.clone().add(dir)); M.updateMatrixWorld(true); M.matrixWorldInverse.copy(M.matrixWorld).invert();
    this.wu.uMM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(M.projectionMatrix).multiply(M.matrixWorldInverse);
    r.setClearColor(0, 0); r.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), .0)]; r.setRenderTarget(this.mirRT); r.clear(); r.render(S, M); r.clippingPlanes = [];
    const C = this.shCam; C.position.set(x, 0, -y).addScaledVector(SUN, 40); C.up.set(0, 1, 0); C.lookAt(x, 1.5, -y); C.updateMatrixWorld(true); C.matrixWorldInverse.copy(C.matrixWorld).invert(); C.updateProjectionMatrix(); this.wu.uSM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(C.projectionMatrix).multiply(C.matrixWorldInverse); r.setRenderTarget(this.shRT); r.clear(); r.render(S, C);
    for (const c of hidden) c.visible = true; r.setRenderTarget(o); r.setClearColor(cc, ca); r.toneMapping = tm; r.shadowMap.autoUpdate = au;
  }
}
