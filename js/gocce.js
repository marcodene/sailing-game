// L'acqua sulla lente di chi guarda in prima persona. Le gocce arrivano dagli schizzi veri (fx.js): quando uno passa davanti al viso, li' resta la sua goccia.
// Poi ognuna fa quello che fa una goccia su un vetro: sta ferma finche' peso e aria non vincono l'attrito del bordo, allora corre, lascia una scia di goccioline, si unisce a quelle che incontra, si asciuga.
// Il disegno costa due passaggi piccoli e nessuna seconda scena: le gocce si scrivono in un'immagine ridotta come pendenza e spessore (le vicine si sommano e si fondono da sole), e l'ultimo passaggio di post.js guarda il mondo attraverso quella pendenza.
// Unita' di misura: altezza dello schermo; x a destra, y in su, zero al centro.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
const HF = THREE.HalfFloatType, MAX = 230, CAMPI = ['x', 'y', 'r', 'vx', 'vy', 's', 'soglia', 't', 'fermo', 'corsa', 'scia', 'tipo'];
// Quando una goccia si muove: peso ~ r^3, aria ~ U^2 r^2, attrito del bordo ~ r (Furmidge 1962). Raggi critici: PESO da sola su un vetro verticale, ARIA con 10 m/s di vento. Le gocce vere partono piu' tardi: qui sono piu' svelte, stima di gioco
export const PESO = .027, ARIA = .0165, ASCIUGA = 4.2e-6; // ASCIUGA: quanto quadrato di raggio se ne va in un secondo ad aria ferma. Una goccia piccola, 6 millesimi, dura otto secondi, con 15 nodi in faccia cinque. Una vera, larga un millimetro, ci metterebbe un minuto o due
const CG = 1 / (PESO * PESO), CW = 1 / (100 * ARIA);
const VQ = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';

export class Gocce {
  constructor(noise, caso = Math.random) {
    this.R = caso; this.n = 0; this.max = 200; for (const k of CAMPI) this[k] = new Float32Array(MAX); this.velo = 0; this.schiuma = 0; this.fT = 0; this.asp = 16 / 9; this.colpi = 0; this.sotto = 0; this.era = 0; this.linea = new THREE.Vector4(0, 0, 0, 0); this.alto = new THREE.Vector4(); this.sole = new THREE.Vector3(); this.flusso = new THREE.Vector2(0, -1); this.bolle = 0;
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new Float32Array(MAX * 4); this.b = new Float32Array(MAX * 4); for (const [k, v] of [['iA', this.a], ['iB', this.b]]) { const q = new THREE.InstancedBufferAttribute(v, 4); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, q); } g.instanceCount = 0;
    const somma = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }; this.uA = { value: 16 / 9 };
    // ogni goccia: spessore (1-d2)^2 e la sua pendenza. Dove la somma passa la soglia c'e' acqua: due gocce che si toccano fanno il collo da sole
    this.mG = new THREE.ShaderMaterial({ ...somma, uniforms: { uA: this.uA }, vertexShader: `attribute vec4 iA,iB; uniform float uA; varying vec2 vQ,vX,vY; varying vec3 vK; void main(){ vec2 d=iB.xy; float st=iB.z; vec2 e=vec2(-d.y,d.x); vec2 q=position.xy*1.16; float R=iA.z*1.414; vec2 p=iA.xy+(d*q.x*st+e*q.y/sqrt(st))*R; vQ=q; vX=d; vY=e; vK=vec3(iA.w,iB.w,st); gl_Position=vec4(p.x*2./uA,p.y*2.,0.,1.); }`,
      fragmentShader: `varying vec2 vQ,vX,vY; varying vec3 vK; void main(){ vec2 q=vQ; float corre=clamp(vK.z-1.,0.,1.), bolla=step(1.5,vK.y); q.y/=mix(1.,.55,smoothstep(.25,-1.,q.x)*corre); float a=atan(q.y,q.x), s=vK.x*6.283, irr=(1.-corre)*(1.-bolla); float ro=1.+irr*(.085*sin(2.*a+s)+.055*sin(3.*a+s*2.7)+.035*sin(5.*a+s*4.1)); float d=dot(q,q)/(ro*ro); if(d>=1.) discard; float k=1.-d; vec2 g=4.*k*q; gl_FragColor=vec4((vX*g.x+vY*g.y)*mix(1.,-1.,bolla),k*k,bolla*k*k); }` });
    // il velo: acqua che copre tutto e cola. Quando cala restano rivoli, poi niente
    this.uV = { tN: { value: noise }, uV: { value: 0 }, uS: { value: 0 }, uT: { value: 0 }, uA: this.uA, uD: { value: this.flusso } };
    this.mV = new THREE.ShaderMaterial({ ...somma, uniforms: this.uV, vertexShader: VQ, fragmentShader: `uniform sampler2D tN; uniform float uV,uT,uA,uS; uniform vec2 uD; varying vec2 vU; float th;
      float H(vec2 p){ float l=dot(p,uD), c=dot(p,vec2(-uD.y,uD.x)), T=uT; c+=.045*sin(l*2.6-T*1.7+1.2*sin(c*2.3))+.016*sin(l*7.3-T*3.9+c*5.); return .50+.20*sin(c*6.1+.9*sin(l*1.3-T*.9))+.13*sin(c*11.7+1.3+1.6*sin(l*1.9-T*1.5))+.07*sin(c*23.1+2.*sin(l*2.7-T*2.2))+.09*sin(l*5.2-T*4.2+2.*sin(c*4.1))+.05*sin(l*12.1-T*7.5+3.*sin(c*7.3+1.7)); }
      float Z(vec2 p){ float h=H(p); return smoothstep(th,th+.20,h)*(.55+.45*h); }
      void main(){ vec2 p=(vU-.5)*vec2(uA,1.); th=mix(1.02,-.18,smoothstep(0.,.92,uV)); float z=Z(p), e=.005; vec2 g=vec2(Z(p+vec2(e,0.))-z,Z(p+vec2(0.,e))-z)/e; float m=smoothstep(.02,.40,z); gl_FragColor=vec4(-g*.115*(.40+.60*uV),m*.42,uS*m*.62*smoothstep(.42,.72,texture2D(tN,p*.62-uD*uT*.30).r*.42+texture2D(tN,p.yx*2.3-uD.yx*uT*.8+.3).r*.36+texture2D(tN,p*6.1-uD*uT*1.6).r*.22)); }` });
    const T = new THREE.PlaneGeometry(2, 2), mesh = (G, m, o) => { const q = new THREE.Mesh(G, m); q.frustumCulled = false; q.renderOrder = o; return q; }; this.scena = new THREE.Scene(); this.cam = new THREE.Camera(); this.telo = mesh(T, this.mV, 0); this.scena.add(this.telo, mesh(g, this.mG, 1));
    // il mondo visto in una goccia e' piccolo e sfocato: basta una copia ridotta dell'immagine
    this.uR = { t: { value: null }, px: { value: new THREE.Vector2() } }; this.mR = new THREE.ShaderMaterial({ uniforms: this.uR, depthTest: false, depthWrite: false, vertexShader: VQ, fragmentShader: `uniform sampler2D t; uniform vec2 px; varying vec2 vU; vec3 S(float x, float y){ return min(texture2D(t,vU+vec2(x,y)*px).rgb,vec3(14.)); } void main(){ vec3 c=S(-.75,-2.25)+S(.75,-2.25)+S(-2.25,-.75)+S(-.75,-.75)+S(.75,-.75)+S(2.25,-.75)+S(-2.25,.75)+S(-.75,.75)+S(.75,.75)+S(2.25,.75)+S(-.75,2.25)+S(.75,2.25); gl_FragColor=vec4(c/12.,1.); }` }); this.s2 = new THREE.Scene(); this.s2.add(mesh(T, this.mR, 0));
  }
  svuota() { this.n = 0; this.velo = this.schiuma = this.colpi = this.sotto = this.era = this.linea.w = 0; }
  get viva() { return this.n > 0 || this.velo > .01 || this.linea.w > 0; }
  // una goccia nuova; quando non c'e' posto se ne va la piu' piccola fra alcune prese a caso
  goccia(x, y, r, vx = 0, vy = 0, tipo = 0) {
    let i = this.n; if (i >= Math.min(this.max, MAX)) { i = 0; for (let k = 0; k < 6; k++) { const j = Math.floor(this.R() * this.n); if (k === 0 || this.r[j] < this.r[i]) i = j; } } else this.n++; const s = this.R();
    this.x[i] = x; this.y[i] = y; this.r[i] = r; this.vx[i] = vx; this.vy[i] = vy; this.s[i] = s; this.soglia[i] = .65 + .75 * this.R(); this.t[i] = 0; this.fermo[i] = tipo ? 0 : .04 + .30 * this.R(); this.corsa[i] = this.scia[i] = 0; this.tipo[i] = tipo; return i;
  }
  togli(i) { const j = --this.n; if (i !== j) for (const k of CAMPI) this[k][i] = this[k][j]; }
  // uno schizzo che arriva: q quanta acqua (.1 una goccia, 1 una sberla), vx vy come si muoveva sul piano della lente. Al centro ne resta meno: ci si deve vedere
  colpo(x, y, q, vx = 0, vy = 0) {
    const R = this.R, c = smooth(.10, .36, Math.hypot(x / this.asp * 1.6, y)), n = Math.round((2 + 5.5 * q) * (.5 + R())); this.colpi += q; if (R() > .40 + .60 * c) return; const a = Math.atan2(vy, vx), v = Math.min(1, Math.hypot(vx, vy) / 6), k = lerp(.60, 1, c);
    this.goccia(x, y, (.0085 + .040 * Math.sqrt(q) * Math.pow(R(), 1.9)) * k, vx * .02, vy * .02); for (let i = 0; i < n; i++) { const d = (.012 + .085 * R() * R()) * (.6 + q), b = lerp(R() * 6.283, a + (R() - .5) * 1.5, v); this.goccia(x + Math.cos(b) * d, y + Math.sin(b) * d, (.0034 + .0125 * R() * R() * (.5 + q)) * k); }
  }
  // acqua addosso: per un momento e' tutto bagnato, poi cola via e restano le gocce
  secchiata(q) { const k = clamp(q, 0, 1); if (k > this.velo) { this.velo = k; this.resta = Math.max(this.resta || 0, k); } this.schiuma = Math.max(this.schiuma, k * .8); }

  // amb: gx gy peso sul piano della lente (g, verso dove tira), wx wy aria di lato (m/s), wz aria in faccia (m/s, positiva se arriva davanti)
  passo(dt, amb) {
    if (!(dt > 0)) return; dt = Math.min(dt, .05); const { x, y, r, vx, vy, s, soglia, t, fermo, corsa, scia, tipo, R } = this, { gx, gy, wx, wy, wz } = amb, W = Math.hypot(wx, wy, wz), via = this.asp / 2, kv = 1 - Math.exp(-dt * 13), secco = ASCIUGA * (1 + W / 14) * dt, pieno = Math.max(0, this.n / Math.max(1, this.max) - .55), li = this.linea;
    this.uV.uT.value = (this.uV.uT.value + dt * (.55 + .06 * W)) % 512; { const fx = gx + wx * .10, fy = gy + wy * .10, l = Math.hypot(fx, fy) || 1; this.flusso.set(lerp(this.flusso.x, fx / l, dt * 4), lerp(this.flusso.y, fy / l, dt * 4)).normalize(); }
    if (this.velo > 0) { const p = this.velo; this.velo = Math.max(0, this.velo - dt * (.30 + .60 * this.velo + W * .018)); if (p > .35 && this.velo <= .35 || (this.velo > 0 && R() < dt * 26 * (this.resta || 0))) { const k = this.resta || .5; for (let i = 0; i < 1 + 5 * k * (this.velo <= .35 && p > .35 ? 3 : 1); i++) { const px = (R() - .5) * this.asp, py = (R() - .5) * 1.05, c = smooth(.08, .34, Math.hypot(px / this.asp * 1.6, py)); if (R() < .35 + .65 * c) this.goccia(px, py, (.004 + .024 * R() * R() * k) * lerp(.6, 1, c)); } } if (this.velo === 0) this.resta = 0; } this.schiuma = Math.max(0, this.schiuma - dt * 2.6);
    this.colpi *= Math.exp(-dt * 3.2); if (this.colpi > 7) { this.secchiata(smooth(5, 15, this.colpi)); }
    for (let i = this.n - 1; i >= 0; i--) {
      t[i] += dt; const giu = li.w ? li.x + li.y * x[i] + li.z * y[i] : 1; if (tipo[i] < 1.5 ? giu < -.004 : giu > .006) { this.togli(i); continue; } // sott'acqua non ci sono gocce, fuori non ci sono bolle
      if (tipo[i] > 1.5) { // bolle: salgono ballando
        const a = t[i] * 9 + s[i] * 40; x[i] += (-gx * .55 + Math.cos(a) * .10) * dt * (.6 + r[i] * 22); y[i] += (-gy * .55 + Math.sin(a * 1.3) * .06) * dt * (.6 + r[i] * 22); vx[i] = vy[i] = 0; if (t[i] > 1.6 || Math.abs(x[i]) > via + .05 || Math.abs(y[i]) > .56) this.togli(i); continue; }
      const c = lerp(1.9, 1, smooth(.06, .34, Math.hypot(x[i] / this.asp * 1.6, y[i]))), r2 = r[i] * r[i] - secco * c * (1 + 3 * pieno) * (1 + 2.5 * smooth(5, 14, t[i])); if (r2 < 7.5e-6) { this.togli(i); continue; } r[i] = Math.sqrt(r2);
      // aria: quella di lato spinge, quella in faccia si apre dal centro verso i bordi
      const ux = wx * .6 + x[i] * wz * 1.35, uy = wy * .6 + y[i] * wz * 1.35, U = Math.hypot(ux, uy), fx = CW * U * ux * r[i] + CG * gx * r[i] * r[i], fy = CW * U * uy * r[i] + CG * gy * r[i] * r[i], f = Math.hypot(fx, fy), so = soglia[i]; let tx = 0, ty = 0;
      if (fermo[i] > 0) fermo[i] -= dt; else if (f > so * (vx[i] || vy[i] ? .62 : 1)) { const v = Math.min(1.9, (f - so * .55) * .17 * (.5 + r[i] * 34)), on = Math.sin(corsa[i] * 34 + s[i] * 50) * .22; tx = (fx - fy * on) / f * v; ty = (fy + fx * on) / f * v; if (R() < dt * 1.5) fermo[i] = .05 + .4 * R() * R(); }
      vx[i] += (tx - vx[i]) * kv; vy[i] += (ty - vy[i]) * kv; const v = Math.hypot(vx[i], vy[i]); if (v < .004) { if (!tx && !ty) vx[i] = vy[i] = 0; } else {
        x[i] += vx[i] * dt; y[i] += vy[i] * dt; corsa[i] += v * dt; if (Math.abs(x[i]) > via + r[i] * 1.6 || Math.abs(y[i]) > .5 + r[i] * 1.6) { this.togli(i); continue; }
        // la scia: goccioline che restano indietro, e la goccia che si consuma
        scia[i] += v * dt; if (scia[i] > r[i] * 2.1 && r[i] > .0062) { scia[i] = 0; const q = r[i] * (.15 + .17 * R()), l = (R() - .5) * r[i] * .7; if (this.n < this.max * .92) this.goccia(x[i] - vx[i] / v * r[i] * 1.1 - vy[i] / v * l, y[i] - vy[i] / v * r[i] * 1.1 + vx[i] / v * l, Math.max(q, .0030)); r[i] = Math.cbrt(Math.max(1e-9, r[i] ** 3 * .965 - q ** 3)); }
        // si uniscono
        for (let j = this.n - 1; j >= 0; j--) { if (j === i || tipo[j] > 1.5 || t[j] < .10) continue; const dx = x[j] - x[i], dy = y[j] - y[i], q = (r[i] + r[j]) * .80; if (dx * dx + dy * dy > q * q) continue; const a = r[i] ** 3, b = r[j] ** 3, m = a + b; x[i] = (x[i] * a + x[j] * b) / m; y[i] = (y[i] * a + y[j] * b) / m; r[i] = Math.min(.040, Math.cbrt(m)); const ult = this.n - 1; this.togli(j); if (i === ult) i = j; break; } } }
  }
  // Dov'e' il pelo dell'acqua rispetto alla lente, che sta un palmo davanti all'occhio. quota(x, z): altezza dell'acqua in quel punto del mondo
  acqua(cam, quota, dt) {
    const P = cam.position, e = cam.matrixWorld.elements, h = quota(P.x, P.z), d = h - P.y, L = .13, ty = Math.tan(cam.fov * Math.PI / 360) * 2, l = this.linea; this.sotto = smooth(-.02, .06, d); if (d < -.42) { l.w = 0; this.era = 0; return; }
    const sx = (quota(P.x + .2, P.z) - quota(P.x - .2, P.z)) / .4, sz = (quota(P.x, P.z + .2) - quota(P.x, P.z - .2)) / .4, q = i => e[i + 1] - sx * e[i] - sz * e[i + 2]; // destra 0, su 4, dietro 8
    l.set(-d - L * q(8), L * ty * q(0), L * ty * q(4), 1); this.alto.set(-e[9], e[1] * ty, e[5] * ty, Math.max(0, d)); if (Math.min(l.x - Math.abs(l.y) * this.asp / 2 - Math.abs(l.z) / 2) > .02) l.w = 0;
    if (this.sotto > .5) { if (this.era < .5) this.bolle = 1; this.era = 1; this.velo = 0; this.bolle = Math.max(this.bolle - dt * .8, .12); const R = this.R; for (let i = R() < dt * 70 * this.bolle ? 1 + Math.floor(3 * R()) : 0; i > 0; i--) this.goccia((R() - .5) * this.asp, -.45 + R() * .8, .004 + .022 * R() ** 3 * (.4 + this.bolle), 0, 0, 2); } else if (this.era > .5 && this.sotto < .2) { this.era = 0; this.secchiata(1); } // si torna su: l'acqua scorre via
  }
  misura(w, h, low) { const H = Math.min(low ? 270 : 560, Math.round(h / 2)), W = Math.round(H * w / h); this.asp = this.uA.value = w / h; this.max = low ? 70 : 200; if (this.rt && this.rt.width === W && this.rt.height === H) return; this.rt?.dispose(); this.mini?.dispose(); this.rt = new THREE.WebGLRenderTarget(W, H, { type: HF, depthBuffer: false }); this.mini = new THREE.WebGLRenderTarget(Math.max(8, W >> 2), Math.max(8, H >> 2), { type: HF, depthBuffer: false }); }
  // scrive le due immagini piccole; src: la scena appena disegnata
  disegna(ren, src) {
    const { a, b, n } = this; for (let i = 0; i < n; i++) { const j = i * 4, v = Math.hypot(this.vx[i], this.vy[i]), w = this.s[i] * 6.283, k = smooth(.02, .16, v); a[j] = this.x[i]; a[j + 1] = this.y[i]; a[j + 2] = this.r[i] * (this.tipo[i] > 1.5 ? 1 : smooth(0, .05, this.t[i] + .02)); a[j + 3] = this.s[i]; let dx = Math.cos(w), dy = Math.sin(w); if (v > .01) { dx = lerp(dx, this.vx[i] / v, k); dy = lerp(dy, this.vy[i] / v, k); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; } b[j] = dx; b[j + 1] = dy; b[j + 2] = 1 + k * (.35 + Math.min(.55, v * .5)); b[j + 3] = this.tipo[i]; }
    this.g.instanceCount = n; this.g.attributes.iA.needsUpdate = this.g.attributes.iB.needsUpdate = true; this.telo.visible = this.velo > .004; this.uV.uV.value = this.velo; this.uV.uS.value = this.schiuma; const c = ren.getClearColor(this._k || (this._k = new THREE.Color())), al = ren.getClearAlpha(); ren.setClearColor(0, 0);
    this.uR.t.value = src; this.uR.px.value.set(1 / this.mini.width / 6, 1 / this.mini.height / 6); ren.setRenderTarget(this.mini); ren.render(this.s2, this.cam); ren.setRenderTarget(this.rt); ren.clear(); ren.render(this.scena, this.cam); ren.setClearColor(c, al);
  }
}
