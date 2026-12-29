// Il vento che si vede: fili d'aria che corrono col vento vero attorno alla barca, e i nastri alle sartie che segnano l'apparente
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
import { V, HOUNDS, mastX, BOOM, SAILTOP, HEADGEN, BD } from './hull3d.js';
import { Ribbons } from './sails.js';
import { Flusso } from './flusso.js';
// bit di cfg.vis: 1 strumento, 2 aria, 4 nastri, 8 aria sulle vele
export const VIS = { strumento: 1, aria: 2, nastri: 4, vele: 8 };

// Ogni filo e' un nastro sottile lungo il vento, con la testa piu' chiara: si sposta col vento della sua quota, sfuma ai bordi del quadrato che segue la barca
export class Aria {
  constructor(scene, n = 210) {
    const SEG = 16, L = 30, p = [], ix = []; for (let i = 0; i <= SEG; i++) p.push(i / SEG, -1, 0, i / SEG, 1, 0); for (let i = 0; i < SEG; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.InstancedBufferGeometry(), q = new Float32Array(n * 4); let s = 4711; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n * 4; i++) q[i] = R(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('iP', new THREE.InstancedBufferAttribute(q, 4)); g.setIndex(ix); g.instanceCount = n;
    const U = this.u = { uC: { value: new THREE.Vector2() }, uS: { value: new THREE.Vector2() }, uD: { value: new THREE.Vector2(0, -1) }, uV: { value: 0 }, uT: { value: 0 }, uA: { value: 0 }, uH: { value: 0 }, uB: { value: 0 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec4 iP; uniform vec2 uC,uS,uD; uniform float uV,uT,uA,uH,uB; varying float vA,vU,vW;
      void main(){ const float L=${L.toFixed(1)}; float u=position.x, z=.45+6.4*iP.z*iP.z+.5*iP.w, k=pow(z/3.,.11); vec2 q=mod(iP.xy*L+uS*k-uC+L*.5,vec2(L))-L*.5, lat=vec2(uD.y,-uD.x);
        float len=clamp(uV*.34,.9,5.2)*(.65+.7*iP.w), s=(u-.5)*len, a=uT*1.6+iP.w*40., w=.10*sin(s*1.5+a)+.045*sin(s*3.6-a*1.3); vec2 c=uC+q+uD*s+lat*w; vec3 P=vec3(c.x,uH+z+.07*sin(s*1.8+a*.8),-c.y);
        vec3 t=normalize(vec3(uD.x,.07*cos(s*1.8+a*.8),-uD.y)), O=cameraPosition-P; float d=length(O); vec3 n=normalize(cross(t,O)); P+=n*position.y*(.004+.0021*d)*(.35+.65*u);
        float bordo=smoothstep(.5,.34,max(abs(q.x),abs(q.y))/L), vita=.55+.45*sin(uT*.7+iP.w*6.283*3.); vU=u; vW=position.y; vA=uA*bordo*smoothstep(1.2,4.5,d)*vita*mix(1.,smoothstep(5.,9.,length(q+uD*s)),uB); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: `varying float vA,vU,vW; void main(){ float a=vA*pow(clamp(vU,0.,1.),1.7)*(1.-smoothstep(.94,1.,vU))*(1.-vW*vW*.75); if(a<.004) discard; gl_FragColor=vec4(vec3(.93,.985,1.)*1.15,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false; scene.add(this.m); this.f = 0;
  }
  // w: vento nel punto della barca { tws, twd (da dove viene), g raffica }
  update(b, dt, on, vele) {
    this.f += ((on ? 1 : 0) - this.f) * Math.min(1, dt * 3); this.m.visible = this.f > .02; const U = this.u; U.uB.value += ((vele ? 1 : 0) - U.uB.value) * Math.min(1, dt * 3); const w = b.w, dx = -Math.sin(w.twd), dy = -Math.cos(w.twd); U.uD.value.set(dx, dy).normalize(); U.uS.value.x += dx * w.tws * dt; U.uS.value.y += dy * w.tws * dt; U.uC.value.set(b.x, b.y); U.uV.value = w.tws; U.uT.value = (U.uT.value + dt) % 3600; U.uH.value += ((b.mode === 'sail' ? b.heave : 0) - U.uH.value) * Math.min(1, dt); U.uA.value = this.f * lerp(.24, .62, smooth(1.5, 11, w.tws)) * (1 + clamp(w.g || 0, -.3, .5) * 1.4);
  }
}

// Due nastri di stoffa leggera alle sartie, rosa per non confonderli coi filetti delle vele, all'altezza degli occhi: con poca aria pendono
export class Nastri {
  constructor(root) { this.r = new Ribbons(root, 2, 10); this.r.color(0, '#ff4fa3'); this.r.color(1, '#ff4fa3'); this.dir = V(); this.dn = V(); this.o = V(); this.p = V(); }
  update(b, dt, inv, wu, on) {
    const R = this.r; R.m.visible = on && b.mode === 'sail'; if (!R.m.visible) return; const s = Math.sin(b.psi), c = Math.cos(b.psi), ax = b.aw.x, ay = b.aw.y / Math.max(.2, Math.cos(b.sb)); this.dir.set(s * ax + c * ay, 0, -(c * ax - s * ay)); if (this.dir.lengthSq() < .01) this.dir.set(0, 0, 1); this.dir.normalize().transformDirection(inv); this.dn.copy(wu).negate(); const [x0, y0, z0, t] = BD.aria.nastri;
    for (const [i, l] of [[0, -1], [1, 1]]) { this.p.set(lerp(x0, mastX(HOUNDS) - .01, t), lerp(y0, HOUNDS, t), l * lerp(z0, .018, t)); this.o.set(0, 0, l); R.set(i, this.p, this.dir, this.o, this.dn, .10 + .10 * smooth(6, 12, b.AWS), b.AWS, dt, .58, .024); } R.done();
  }
}

// L'aria che passa sulle vele: linee di corrente viste dalla barca, come il fumo in una galleria del vento (il calcolo e' in flusso.js).
// Blu dove corre e la pressione scende, rosso dove rallenta e la pressione sale. I tratti chiari partono tutti insieme davanti alla barca: sottovento arrivano prima. Dove la vela stalla l'aria si stacca e si aggroviglia
const NP = 44, PRIMA = 11, SCOSTI = [-1.7, -.80, -.20, .20, .80, 1.7];
export class AriaVele {
  constructor(root, piccolo) {
    this.F = new Flusso(); this.scosti = SCOSTI; this.quote = piccolo ? BD.aria.quote.slice(0, 2) : BD.aria.quote; this.zJ = BD.aria.fiocco; this.n = this.quote.length * SCOSTI.length; const N = this.n * NP * 2, g = this.g = new THREE.BufferGeometry(), at = (k, a) => { const b = new THREE.BufferAttribute(new Float32Array(N * k), k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(a, b); return b.array; }; this.P = at(3, 'position'); this.T = at(3, 'aT'); this.D = at(4, 'aD'); this.L = at(2, 'aL'); const ix = []; for (let l = 0; l < this.n; l++) for (let i = 0; i < NP - 1; i++) { const a = (l * NP + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix);
    for (let l = 0; l < this.n; l++) for (let i = 0; i < NP; i++) for (let s = 0; s < 2; s++) { const k = ((l * NP + i) * 2 + s) * 2; this.L[k] = s * 2 - 1; this.L[k + 1] = l; } this.c = new Float32Array(this.n * NP * 6); this.m = null; this.t = new Float32Array(this.n * NP * 6); this.vivo = new Float32Array(this.n); this.a = new Float32Array(this.n); this.i = 0; this.f = 0; this.fase = 0; this.calc = 9;
    const U = this.u = { uA: { value: 0 }, uF: { value: 0 }, uT: { value: 0 } }; this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec3 aT; attribute vec4 aD; attribute vec2 aL; uniform float uT; varying vec3 vD; varying float vW,vA;
      void main(){ vec3 q=position; float g=aD.z*smoothstep(0.,.5,aD.z), a=uT*4.+aL.y*2.7, s=aD.x*3.1; q+=g*vec3(.13*sin(s*1.7+a)+.07*sin(s*3.9-a*1.7),.16*sin(s*1.3-a*1.2+2.)+.08*sin(s*4.3+a),.17*sin(s*1.9+a*.8+4.)+.09*sin(s*3.3-a*2.1)); vec4 w=modelMatrix*vec4(q,1.); vec3 t=normalize(mat3(modelMatrix)*aT), O=cameraPosition-w.xyz; float d=length(O); vec3 n=normalize(cross(t,O)); w.xyz+=n*aL.x*(.005+.0024*d); vD=vec3(aD.xy,g); vW=aL.x; vA=aD.w*smoothstep(.8,2.6,d); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vD; varying float vW,vA; uniform float uA,uF; void main(){ float p=fract(uF-vD.x), h=pow(1.-p,2.2)*smoothstep(0.,.05,p), a=vA*uA*(1.-vW*vW*.8)*(.30+.70*h)*(1.-.45*vD.z); if(a<.004) discard; float q=clamp(vD.y,-1.,1.); vec3 c=mix(vec3(.92,.98,1.),q<0.?vec3(.05,.42,1.):vec3(1.,.20,.06),smoothstep(.05,.42,abs(q))); gl_FragColor=vec4(c*(1.+.5*h),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); this.m.frustumCulled = false; this.m.renderOrder = 8; this.m.visible = false; root.add(this.m); this.o = [0, 0, 0]; this.p = [0, 0, 0]; this.q = [0, 0]; this.v = [0, 0, 0]; this.pr = null; this.giro = 0;
  }
  // le vele si colorano con la pressione che hanno addosso: una griglia per vela, due facce. rig: SailRig di sails.js
  veste(rig) {
    this.pr = [['main', rig.main, 10, 12, BOOM, SAILTOP], ['jib', rig.jib, 8, 9, BD.fiocco.y0, BD.fiocco.y1], ['gen', rig.gen, 9, 10, BD.gen.y0, HEADGEN]].map(([k, S, nu, nv, z0, z1]) => { const d = new Uint8Array(nu * nv * 4).fill(182), t = new THREE.DataTexture(d, nu, nv); t.magFilter = t.minFilter = THREE.LinearFilter; const u = S.m.material.userData.pr; u.map.value = t; const q = { k, nu, nv, z0, z1, d, t, u, c: new Float32Array(nu * nv * 2), o: new Float32Array(nu * nv * 2), l: new THREE.Vector3(0, 0, 1), sec: 0 }; S.m.onBeforeRender = (r, s, cam) => { if (u.k.value > .004) u.lee.value.copy(q.l).transformDirection(S.m.matrixWorld).transformDirection(cam.matrixWorldInverse); }; return q; });
  }
  colora(dt) { // una vela per fotogramma, solo dopo un conto nuovo dell'aria: mezzo millesimo di secondo
    const F = this.F; if (!this.pr) return; for (const q of this.pr) { const c = !!F.att[q.k] && this.f > .02; q.u.k.value += ((c ? this.f : 0) - q.u.k.value) * Math.min(1, dt * 6); } if (!F.g || !Object.keys(F.att).length || this.f < .02) return; if (this.visto !== F.n) { this.visto = F.n; this.giro = 3; } if (this.giro <= 0) return;
    const q = this.pr[--this.giro], A = F.att[q.k]; if (!A) { q.sec = 0; return; } F.pressione(q.k, q.nu, q.nv, q.z0, q.z1, q.o); const e = q.sec++ ? .45 : 1, a = A.ang((q.z0 + q.z1) / 2); q.l.set(Math.sin(a) * A.lato, 0, Math.cos(a) * A.lato); for (let i = 0; i < q.o.length; i++) { q.c[i] += (q.o[i] - q.c[i]) * e; q.d[(i >> 1) * 4 + (i & 1)] = clamp((q.c[i] + 2.5) / 3.5, 0, 1) * 255; } q.t.needsUpdate = true;
  }
  // una linea che passa vicino all'inferitura della vela piu' avanti, a `sc` metri di lato: all'indietro fin dove l'aria e' ancora libera, poi avanti fino alla scia
  traccia(l, k0, z, sc) {
    const F = this.F, o = this.o, p = this.p, b = this.t, i0 = l * NP * 6, U = F.libero(z, this.v), Vl = Math.hypot(U[0], U[1], U[2]) || 1, ex = U[0] / Vl, ey = U[1] / Vl, e = Math.hypot(ex, ey) || 1, lato = F.att[k0].lato || 1, nx = -ey / e, ny = ex / e, s0 = (nx * 0 + ny) * lato >= 0 ? 1 : -1; F.punto(k0, z, 0, p); const X0 = p[0] + nx * sc * s0, Y0 = p[1] + ny * sc * s0;
    const metti = (i, x, y, zz, V, tb) => { const k = i0 + i * 6; b[k] = x; b[k + 1] = zz; b[k + 2] = y; b[k + 4] = clamp((1 - (V / Vl) ** 2) * 1.25, -1, 1); b[k + 5] = tb; }; let x = X0, y = Y0, zz = z; F.vel(x, y, zz, o); let V = Math.hypot(o[0], o[1], o[2]) || 1; metti(PRIMA, x, y, zz, V, 0);
    for (let i = PRIMA - 1; i >= 0; i--) { const h = -.27; F.vel(x + o[0] / V * h * .5, y + o[1] / V * h * .5, zz + o[2] / V * h * .5, o); V = Math.hypot(o[0], o[1], o[2]) || 1; x += o[0] / V * h; y += o[1] / V * h; zz = Math.max(.15, zz + o[2] / V * h); F.vel(x, y, zz, o); V = Math.hypot(o[0], o[1], o[2]) || 1; metti(i, x, y, zz, V, 0); }
    x = X0; y = Y0; zz = z; F.vel(x, y, zz, o); V = Math.hypot(o[0], o[1], o[2]) || 1; let tb = 0; const R = this.q, L = {}; for (const k in F.att) { F.rispetto(k, x, y, zz, R); L[k] = [R[0], R[1]]; }
    for (let i = PRIMA + 1; i < NP; i++) {
      const h = i < PRIMA + 26 ? .22 : .34; F.vel(x + o[0] / V * h * .5, y + o[1] / V * h * .5, zz + o[2] / V * h * .5, o); V = Math.hypot(o[0], o[1], o[2]) || 1; x += o[0] / V * h; y += o[1] / V * h; zz = Math.max(.15, zz + o[2] / V * h);
      for (const k in F.att) { // la tela non si attraversa: chi ci finirebbe dentro le scorre accanto. Una vela che sbatte invece sta nel filo dell'aria
        const A = F.att[k], S = F.P[k], M = L[k], r = F.rispetto(k, x, y, zz, R), j = Math.min(S.length - 1, S.findIndex((s, i) => i === S.length - 1 || zz < (s.z + S[i + 1].z) / 2)), dentro = r[0] > -.02 && r[0] < 1.03 && zz > S[0].z - .8 && zz < S.at(-1).z + .9, m = .055, sg = Math.sign(M[1]) || 1; if (dentro && A.lu[j] < .75 && (r[1] * sg < m)) { const d = sg * m - r[1], a = A.ang(zz); x += d * Math.sin(a); y += d * Math.cos(a); r[1] = sg * m; }
        if (dentro && r[0] > .06 && r[1] * A.lato > 0 && Math.abs(r[1]) < .75) tb += A.st[j] * h * 1.3; if (dentro && A.lu[j] > .4) tb += (A.lu[j] - .4) * h * .5; M[0] = r[0]; M[1] = r[1]; }
      F.vel(x, y, zz, o); V = Math.hypot(o[0], o[1], o[2]) || 1; tb = Math.min(1, tb) * (1 - .05 * h); metti(i, x, y, zz, V, tb); }
    for (let g = 0; g < 2; g++) for (let i = 1; i < NP - 1; i++) { const k = i0 + i * 6; for (let q = 0; q < 3; q++) b[k + q] += ((b[k + q - 6] + b[k + q + 6]) / 2 - b[k + q]) * .5; }
    // tempo di volo, contato in passi di un metro e mezzo d'aria libera: chi parte dalla stessa linea davanti alla barca parte insieme
    let t = (b[i0] * ex + b[i0 + 2] * ey) / 1.5; for (let i = 0; i < NP; i++) { const k = i0 + i * 6; if (i) { const h = Math.hypot(b[k] - b[k - 6], b[k + 1] - b[k - 5], b[k + 2] - b[k - 4]), q = Math.sqrt(Math.max(.05, 1 - (b[k + 4] + b[k - 2]) / 2.5)); t += h / q / 1.5; } b[k + 3] = t; }
  }
  update(b, dt, on) {
    const va = on && b.mode === 'sail' && !b.dn.albero && b.AWS > 1.2 && (b.hoist < .02 || b.hoist > .98); this.f += ((va ? 1 : 0) - this.f) * Math.min(1, dt * 3.5); this.m.visible = this.f > .02; this.colora(dt); if (!this.m.visible) { this.nuovo = true; return; } const F = this.F, U = this.u; U.uT.value = (U.uT.value + dt) % 3600; U.uF.value = (U.uF.value + b.AWS / 1.5 * dt) % 1; U.uA.value = this.f * .85;
    if (va) { if ((this.calc += dt) > .16 || this.nuovo) { this.calc = 0; F.aggiorna(b); } const sc = this.scosti, gen = !!F.att.gen; if (Object.keys(F.att).length) for (let q = this.nuovo ? this.n : Math.ceil(this.n / 9); q > 0; q--) { const l = this.i = (this.i + 1) % this.n, j = Math.floor(l / sc.length), z = this.quote[j], k0 = gen ? 'gen' : F.att.jib && z < this.zJ ? 'jib' : 'main'; if (!F.att[k0]) { this.vivo[l] = 0; continue; } this.traccia(l, k0, z, sc[l % sc.length] * (gen ? 1.25 : 1)); if (!this.vivo[l]) { this.a[l] = 0; this.c.set(this.t.subarray(l * NP * 6, (l + 1) * NP * 6), l * NP * 6); } this.vivo[l] = 1; } this.nuovo = false; }
    // le linee si spostano piano verso quelle nuove
    const { c, t, P: A, T: G, D } = this, e = Math.min(1, dt * 7); for (let l = 0; l < this.n; l++) { this.a[l] += (this.vivo[l] - this.a[l]) * Math.min(1, dt * 4); for (let i = 0; i < NP; i++) { const k = (l * NP + i) * 6; for (let q = 0; q < 6; q++) c[k + q] += (t[k + q] - c[k + q]) * e; } const orlo = i => smooth(0, 7, i) * smooth(NP - 1, NP - 16, i) * this.a[l] * (Math.abs(this.scosti[l % this.scosti.length]) > 1.5 ? .65 : 1); for (let i = 0; i < NP; i++) { const k = (l * NP + i) * 6, a = i ? k - 6 : k, z = i < NP - 1 ? k + 6 : k, tx = c[z] - c[a], ty = c[z + 1] - c[a + 1], tz = c[z + 2] - c[a + 2], al = orlo(i); for (let s = 0; s < 2; s++) { const v = (l * NP + i) * 2 + s; A[v * 3] = c[k]; A[v * 3 + 1] = c[k + 1]; A[v * 3 + 2] = c[k + 2]; G[v * 3] = tx; G[v * 3 + 1] = ty; G[v * 3 + 2] = tz; D[v * 4] = c[k + 3]; D[v * 4 + 1] = c[k + 4]; D[v * 4 + 2] = c[k + 5]; D[v * 4 + 3] = al; } } } for (const a of ['position', 'aT', 'aD']) this.g.attributes[a].needsUpdate = true;
  }
}
