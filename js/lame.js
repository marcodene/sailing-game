// Lame d'acqua: due fogli che partono da dove lo scafo incontra l'acqua, volano bassi verso l'esterno e ricadono lasciando schiuma.
// Ogni riga e' acqua partita nello stesso istante e vola per conto suo: se lo scafo si stacca il foglio smette di nascere, e quello gia' in volo ricade.
// Qui si muovono solo le righe, trecento punti per lato; velo e gocce li disegna la scheda grafica leggendo quei punti.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
const K = 13, R = 26, OGNI = 1 / 44, VITA = (R - 1) * OGNI; // punti lungo il bordo, righe, ogni quanto ne nasce una
const S = Array.from({ length: K }, (_, k) => Math.pow(k / (K - 1), 1.35)), O = {};

// punto e velocita' in un posto qualunque del foglio: s lungo il bordo, r riga (le prime R sono del lato sinistro, le altre del destro), h fra quella riga e la successiva. Vuoto se le due righe non sono nate una dopo l'altra
const LEGGI = `uniform sampler2D tP,tV; const int K=${K},R=${R}; vec4 su(sampler2D t,float x,int r){ int i=min(int(x),K-2); return mix(texelFetch(t,ivec2(i,r),0),texelFetch(t,ivec2(i+1,r),0),x-float(i)); }
  bool foglio(float s,int r,float h,out vec4 p,out vec4 v){ int l=r/R*R, q=l+(r-l+1)%R; float x=s*float(K-1); vec4 a=su(tV,x,r),b=su(tV,x,q); if(a.w<b.w||a.w-b.w>.07||a.w>${VITA.toFixed(3)}) return false; p=mix(su(tP,x,r),su(tP,x,q),h); v=mix(a,b,h); return p.w>.01; }`;
const COLORE = `vec3 bianca(float d,vec3 V){ return mix(vec3(.42,.55,.61),vec3(1.10,1.03,.93),d)+vec3(1.,.86,.62)*pow(max(dot(V,uSun),0.),5.)*1.7; }`, FINE = `
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*t,t); }`;

export class Lame {
  constructor(scene, world, macchie, gocce = 4200) {
    const riga = i => ({ i, t: 9, giu: new Uint8Array(K) }); this.lati = [-1, 1].map((lato, l) => ({ lato, ora: 0, righe: Array.from({ length: R }, (_, i) => riga(l * R + i)) })); this.acc = 0; this.forza = 0;
    const T = () => { const t = new THREE.DataTexture(new Float32Array(K * R * 2 * 4), K, R * 2, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; return t; }; this.tP = T(); this.tV = T(); this.P = this.tP.image.data; this.V = this.tV.image.data; for (let i = 3; i < this.V.length; i += 4) this.V[i] = 9;
    const w = world.wu, U = this.u = { uNoise: w.uNoise, uSun: w.uSun, tA: macchie, tP: { value: this.tP }, tV: { value: this.tV } }, mat = (vertexShader, fragmentShader) => new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    { // il velo: bianco e fitto vicino allo scafo, poi si apre in strie e sparisce
      const n = 2 * R * 2 * K, a = new Float32Array(n * 3), ix = []; for (let r = 0; r < 2 * R; r++) for (let h = 0; h < 2; h++) for (let k = 0; k < K; k++) { const i = (r * 2 + h) * K + k; a[i * 3] = k / (K - 1); a[i * 3 + 1] = r; a[i * 3 + 2] = h; if (!h && k < K - 1) ix.push(i, i + 1, i + K, i + 1, i + K + 1, i + K); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setIndex(ix); this.velo = new THREE.Mesh(g, mat(`${LEGGI} varying vec4 vL; varying vec3 vP; void main(){ vec4 p,v; vL=vec4(0.); vP=vec3(0.); if(!foglio(position.x,int(position.y+.5),position.z,p,v)){ gl_Position=vec4(9.,9.,9.,1.); return; } vL=vec4(p.w,v.w/${VITA.toFixed(3)},position.x*3.2+floor(position.y/${R}.)*7.3,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p.xyz,1.); }`,
        `uniform sampler2D uNoise; uniform vec3 uSun; varying vec4 vL; varying vec3 vP; ${COLORE} void main(){ if(vL.w<.999) discard; float f=min(vL.x,1.2), e=vL.y; vec2 m=vec2(vL.z,vP.x*.31+vP.z*.27); float a=texture2D(uNoise,vec2(m.x*.55,m.y*.45)).r, b=texture2D(uNoise,vec2(m.x*1.9+a*.5,m.y*.8)+.3).r, c=texture2D(uNoise,vP.xz*1.7+vP.y).r, d=a*.40+b*.36+c*.24;
          float sg=mix(.12,.74,sqrt(e))+(1.-min(f,1.))*.22, t=smoothstep(sg-.06,sg+.30,d)*smoothstep(.75,.30,e)*smoothstep(.01,.12,f)*.86; if(t<.006) discard; gl_FragColor=vec4(bianca(.10+.80*smoothstep(sg-.05,sg+.45,d),normalize(vP-cameraPosition)),1.);${FINE}`)); }
    { // gli spruzzi: ognuno sta sempre nello stesso posto del foglio e si allarga man mano che l'acqua vola. Le macchie sono quelle di Spray
      const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(gocce * 4), e = new Float32Array(gocce * 4); let q = 4711; const c = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < gocce; i++) { a.set([Math.pow(c(), 1.15), Math.floor(c() * 2 * R), c(), c()], i * 4); e.set([c() - .5 + c() - .5, c() - .5 + c() - .5, c() - .5 + c() - .5, c()], i * 4); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aG', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aE', new THREE.InstancedBufferAttribute(e, 4)); g.instanceCount = gocce;
      this.gocce = new THREE.Mesh(g, mat(`${LEGGI} attribute vec4 aG,aE; varying vec2 vU; varying float vA; varying vec3 vP; void main(){ vec4 p,v; if(!foglio(aG.x,int(aG.y+.5),aG.z,p,v)||aG.w>p.w*.46){ gl_Position=vec4(9.,9.,9.,1.); return; } float e=v.w; vec3 w=p.xyz+aE.xyz*vec3(.04+.80*e,.03+.60*e,.04+.80*e), vv=v.xyz+aE.xyz*1.1; vP=w;
          float m=fract(aE.w*7.13), tipo=m<.46?0.:m<.72?1.:2.; float g=mix(.07,.26,aE.w*aE.w)*(1.+e*1.7)*(tipo>1.5?1.35:1.)*(.85+.25*min(p.w,2.2)); vec4 c=viewMatrix*vec4(w,1.); vec3 q=(viewMatrix*vec4(vv,0.)).xyz; float l=length(q.xy); vec2 x=l>.05?q.xy/l:vec2(1.,0.), y=vec2(-x.y,x.x); float st=1.+min(l*.10,.9); c.xy+=(x*position.x*st+y*position.y/sqrt(st))*g;
          vU=vec2((position.x+.5+tipo)/4.,position.y+.5); vA=smoothstep(${VITA.toFixed(3)},${(VITA * .45).toFixed(3)},e)*(tipo>1.5?.34:.80)*smoothstep(0.,.35,p.w)*smoothstep(.15,.9,-c.z); gl_Position=projectionMatrix*c; }`,
        `uniform sampler2D tA; uniform vec3 uSun; varying vec2 vU; varying float vA; varying vec3 vP; ${COLORE} void main(){ float m=texture2D(tA,vU).a, t=min(1.,m*vA*1.55); if(t<.004) discard; gl_FragColor=vec4(bianca(.30+.55*m,normalize(vP-cameraPosition)),1.);${FINE}`)); }
    this.velo.renderOrder = 5; this.gocce.renderOrder = 6; for (const m of [this.velo, this.gocce]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
  }
  azzera() { this.P.fill(0); for (let i = 3; i < this.V.length; i += 4) this.V[i] = 9; for (const L of this.lati) for (const r of L.righe) r.t = 9; this.velo.visible = this.gocce.visible = false; this.tP.needsUpdate = this.tV.needsUpdate = true; }
  // c: Contatto della barca; vento: aria vera [x, y] m/s; pelo(x, y): quota dell'acqua; cade(x, y, ax, ay, w, k): schiuma dove ricade
  update(c, b, dt, vento, pelo, cade) {
    if (!(dt > 0)) return; const vela = b.mode === 'sail'; this.acc += dt; let nuove = 0; while (this.acc >= OGNI) { this.acc -= OGNI; if (nuove < 3) nuove++; } let viva = 0; const P = this.P;
    for (const L of this.lati) {
      for (const r of L.righe) { if (r.t > VITA + .1) continue; r.t += dt; if (r !== L.righe[L.ora]) this.vola(r, dt, vento, pelo, cade); }
      for (let i = nuove; i > 0; i--) { L.ora = (L.ora + 1) % R; const r = L.righe[L.ora]; r.giu.fill(0); this.nasce(r, c, L.lato, vela, b.t, (i - 1) * OGNI); } if (!nuove) this.nasce(L.righe[L.ora], c, L.lato, vela, b.t, 0);
      for (const r of L.righe) { const q = r.i * K * 4; for (let k = 0; k < K; k++) { this.V[q + k * 4 + 3] = r.t; if (r.t < VITA) viva = Math.max(viva, P[q + k * 4 + 3]); } } }
    this.forza = viva; this.velo.visible = this.gocce.visible = viva > .02; this.tP.needsUpdate = this.tV.needsUpdate = true;
  }
  // la riga attaccata allo scafo: posizione e velocita' vengono dal contatto di adesso. eta: secondi fa, quando in un fotogramma ne nascono due
  nasce(r, c, lato, vela, t, eta) {
    r.t = eta; const { P, V } = this, u = Math.abs(c.u); for (let k = 0; k < K; k++) {
      const s = S[k], j = (r.i * K + k) * 4, o = vela ? c.bordo(lato, s, O) : (O.k = 0, O); if (!(o.k > 0)) { P[j + 3] = 0; if (k) for (let i = 0; i < 3; i++) { P[j + i] = P[j - 4 + i]; V[j + i] = V[j - 4 + i]; } else { P[j] = c.scafo[0].x; P[j + 1] = -3; P[j + 2] = -c.scafo[0].y; V[j] = V[j + 1] = V[j + 2] = 0; } continue; }
      // av: davanti, dove lo scafo incontra l'acqua, il foglio parte piu' alto. b: la sezione che ha appena picchiato lo manda lontano, tanto piu' quanto piu' in fretta cadeva
      const av = 1 - smooth(0, .75, s), b = Math.max(0, Math.max(o.cad, o.botta) - .45), pulsa = 1 + .20 * Math.sin(t * 13.1 + s * 5 + lato) + .16 * Math.sin(t * 23.7 - s * 9 + lato * 2.1), preme = smooth(10, 230, o.din), colpo = smooth(.25, 2.8, b);
      const fuori = (u * lerp(.20, .40, av) * lerp(.6, 1, preme) + 1.45 * b) * pulsa, su = (u * lerp(.12, .34, av) * lerp(.55, 1, preme) + .85 * b) * pulsa, avanti = u * lerp(.55, .38, av);
      P[j] = o.x + o.nx * .02; P[j + 1] = o.q + .02; P[j + 2] = -(o.y + o.ny * .02); P[j + 3] = clamp(o.k * (preme * smooth(2.6, 6.2, u) * lerp(.45, 1.1, av) + 1.9 * colpo), 0, 2.4);
      V[j] = c.fx * avanti + o.nx * fuori; V[j + 1] = su + o.pt + avanti * o.pf + fuori * lato * o.ps; V[j + 2] = -(c.fy * avanti + o.ny * fuori); // su: rispetto alla faccia dell'onda, non al piatto
      if (eta) { P[j] += (V[j] - c.vx) * eta; P[j + 1] += V[j + 1] * eta; P[j + 2] += (V[j + 2] + c.vy) * eta; } }
  }
  vola(r, dt, w, pelo, cade) {
    const { P, V } = this, q = r.i * K * 4, d = Math.min(1, dt * (.5 + 2.2 * r.t)); for (let j = q; j < q + K * 4; j += 4) { V[j + 1] -= 9.4 * dt; V[j] += (w[0] - V[j]) * d; V[j + 2] += (-w[1] - V[j + 2]) * d; P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt; }
    for (let k = 0; k < K; k++) { const j = q + k * 4, f = P[j + 3]; if (r.giu[k] || f < .03) continue; const x = P[j], y = -P[j + 2], h = pelo(x, y); if (h === null || P[j + 1] > h) continue; r.giu[k] = 1; const i = q + (k ? k - 1 : 1) * 4, ax = (P[i] - x) * .55, ay = (-P[i + 2] - y) * .55, l = Math.hypot(ax, ay) || 1, m = clamp(1, .34 / l, .8 / l); cade(x, y, ax * m, ay * m, .22 + .08 * f, .46 * Math.min(f, 1.6)); }
  }
}
