// Il vento che si vede: fili d'aria che corrono col vento vero attorno alla barca, e i nastri alle sartie che segnano l'apparente
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
import { V, HOUNDS, mastX } from './hull3d.js';
import { Ribbons } from './sails.js';
// bit di cfg.vis: 1 strumento, 2 aria, 4 nastri
export const VIS = { strumento: 1, aria: 2, nastri: 4 };

// Ogni filo e' un nastro sottile lungo il vento, con la testa piu' chiara: si sposta col vento della sua quota, sfuma ai bordi del quadrato che segue la barca
export class Aria {
  constructor(scene, n = 210) {
    const SEG = 16, L = 30, p = [], ix = []; for (let i = 0; i <= SEG; i++) p.push(i / SEG, -1, 0, i / SEG, 1, 0); for (let i = 0; i < SEG; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.InstancedBufferGeometry(), q = new Float32Array(n * 4); let s = 4711; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n * 4; i++) q[i] = R(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('iP', new THREE.InstancedBufferAttribute(q, 4)); g.setIndex(ix); g.instanceCount = n;
    const U = this.u = { uC: { value: new THREE.Vector2() }, uS: { value: new THREE.Vector2() }, uD: { value: new THREE.Vector2(0, -1) }, uV: { value: 0 }, uT: { value: 0 }, uA: { value: 0 }, uH: { value: 0 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec4 iP; uniform vec2 uC,uS,uD; uniform float uV,uT,uA,uH; varying float vA,vU,vW;
      void main(){ const float L=${L.toFixed(1)}; float u=position.x, z=.45+6.4*iP.z*iP.z+.5*iP.w, k=pow(z/3.,.11); vec2 q=mod(iP.xy*L+uS*k-uC+L*.5,vec2(L))-L*.5, lat=vec2(uD.y,-uD.x);
        float len=clamp(uV*.34,.9,5.2)*(.65+.7*iP.w), s=(u-.5)*len, a=uT*1.6+iP.w*40., w=.10*sin(s*1.5+a)+.045*sin(s*3.6-a*1.3); vec2 c=uC+q+uD*s+lat*w; vec3 P=vec3(c.x,uH+z+.07*sin(s*1.8+a*.8),-c.y);
        vec3 t=normalize(vec3(uD.x,.07*cos(s*1.8+a*.8),-uD.y)), O=cameraPosition-P; float d=length(O); vec3 n=normalize(cross(t,O)); P+=n*position.y*(.004+.0021*d)*(.35+.65*u);
        float bordo=smoothstep(.5,.34,max(abs(q.x),abs(q.y))/L), vita=.55+.45*sin(uT*.7+iP.w*6.283*3.); vU=u; vW=position.y; vA=uA*bordo*smoothstep(1.2,4.5,d)*vita; gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: `varying float vA,vU,vW; void main(){ float a=vA*pow(clamp(vU,0.,1.),1.7)*(1.-smoothstep(.94,1.,vU))*(1.-vW*vW*.75); if(a<.004) discard; gl_FragColor=vec4(vec3(.93,.985,1.)*1.15,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false; scene.add(this.m); this.f = 0;
  }
  // w: vento nel punto della barca { tws, twd (da dove viene), g raffica }
  update(b, dt, on) {
    this.f += ((on ? 1 : 0) - this.f) * Math.min(1, dt * 3); this.m.visible = this.f > .02; const U = this.u, w = b.w, dx = -Math.sin(w.twd), dy = -Math.cos(w.twd); U.uD.value.set(dx, dy).normalize(); U.uS.value.x += dx * w.tws * dt; U.uS.value.y += dy * w.tws * dt; U.uC.value.set(b.x, b.y); U.uV.value = w.tws; U.uT.value = (U.uT.value + dt) % 3600; U.uH.value += ((b.mode === 'sail' ? b.heave : 0) - U.uH.value) * Math.min(1, dt); U.uA.value = this.f * lerp(.24, .62, smooth(1.5, 11, w.tws)) * (1 + clamp(w.g || 0, -.3, .5) * 1.4);
  }
}

// Due nastri di stoffa leggera alle sartie, rosa per non confonderli coi filetti delle vele, all'altezza degli occhi: con poca aria pendono
export class Nastri {
  constructor(root) { this.r = new Ribbons(root, 2, 10); this.r.color(0, '#ff4fa3'); this.r.color(1, '#ff4fa3'); this.dir = V(); this.dn = V(); this.o = V(); this.p = V(); }
  update(b, dt, inv, wu, on) {
    const R = this.r; R.m.visible = on && b.mode === 'sail'; if (!R.m.visible) return; const s = Math.sin(b.psi), c = Math.cos(b.psi), ax = b.aw.x, ay = b.aw.y / Math.max(.2, Math.cos(b.phi)); this.dir.set(s * ax + c * ay, 0, -(c * ax - s * ay)); if (this.dir.lengthSq() < .01) this.dir.set(0, 0, 1); this.dir.normalize().transformDirection(inv); this.dn.copy(wu).negate(); const t = .315;
    for (const [i, l] of [[0, -1], [1, 1]]) { this.p.set(lerp(-.16, mastX(HOUNDS) - .01, t), lerp(.58, HOUNDS, t), l * lerp(.838, .018, t)); this.o.set(0, 0, l); R.set(i, this.p, this.dir, this.o, this.dn, .10 + .10 * smooth(6, 12, b.AWS), b.AWS, dt, .58, .024); } R.done();
  }
}
