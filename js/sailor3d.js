// Figura articolata: ossa disegnate fra punti, gomiti e ginocchia calcolati (IK a due ossa)
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), _a = V(), _b = V(), _c = V(), _q = new THREE.Quaternion();
const limb = (r0, r1) => { const g = new THREE.CapsuleGeometry(1, 1, 5, 12); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = clamp(y + .5, 0, 1), r = lerp(r0, r1, t), e = y > .5 ? y - .5 : y < -.5 ? y + .5 : 0; p.setXYZ(i, p.getX(i) * r, clamp(y, -.5, .5) + .5 + e * r, p.getZ(i) * r); } g.computeVertexNormals(); return g; };
let G = null; const geo = () => G || (G = { thigh: limb(.082, .060), shin: limb(.060, .042), uarm: limb(.052, .042), farm: limb(.042, .032), neck: limb(.050, .048), foot: limb(.044, .034), hand: new THREE.SphereGeometry(.047, 12, 10), head: new THREE.SphereGeometry(.104, 20, 16), hip: new THREE.SphereGeometry(.150, 18, 12), sho: new THREE.SphereGeometry(.066, 12, 10),
  torso: (() => { const g = new THREE.CapsuleGeometry(1, 1, 6, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = clamp(y + .5, 0, 1), w = lerp(.140, .188, smooth(0, .8, t)), d = lerp(.115, .125, t), e = y > .5 ? y - .5 : y < -.5 ? y + .5 : 0; p.setXYZ(i, p.getX(i) * w, clamp(y, -.5, .5) + .5 + e * .11, p.getZ(i) * d); } g.computeVertexNormals(); return g; })(),
  vest: (() => { const g = new THREE.CapsuleGeometry(1, 1, 6, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = clamp(y + .5, 0, 1), w = lerp(.172, .205, smooth(0, .7, t)), d = lerp(.150, .162, t), e = y > .5 ? y - .5 : y < -.5 ? y + .5 : 0; p.setXYZ(i, p.getX(i) * w, .24 + (clamp(y, -.5, .5) + .5) * .60 + e * .12, p.getZ(i) * d); } g.computeVertexNormals(); return g; })(),
  cap: (() => { const g = new THREE.SphereGeometry(.112, 20, 10, 0, 6.283, 0, 1.35); g.translate(0, .012, 0); return g; })(), brim: (() => { const g = new THREE.CylinderGeometry(.085, .095, .014, 16, 1, false, -1.25, 2.5); g.scale(1, 1, 1.15); g.translate(0, .035, .065); return g; })(), harness: (() => { const g = new THREE.TorusGeometry(.150, .032, 8, 20); g.rotateX(Math.PI / 2); g.scale(1, 1.5, .88); return g; })() });

export class Sailor {
  constructor(color, skin = 0xc98f68) {
    const g = geo(), M = (c, r = .75, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, envMapIntensity: .7 });
    const suit = M(0x171a20, .62), slv = M(0x23272f, .62), vest = M(color, .8), sk = M(skin, .7), glove = M(0xe9ff57, .8), boot = M(0x0c0d10, .8), cap = M(0xf4f4f0, .8);
    this.root = new THREE.Group(); const add = (n, geom, mat) => { const m = new THREE.Mesh(geom, mat); m.castShadow = true; m.receiveShadow = true; this.root.add(m); this[n] = m; };
    for (const s of ['L', 'R']) { add('th' + s, g.thigh, suit); add('sh' + s, g.shin, suit); add('ft' + s, g.foot, boot); add('ua' + s, g.uarm, slv); add('fa' + s, g.farm, slv); add('hd' + s, g.hand, glove); add('so' + s, g.sho, slv); }
    add('hip', g.hip, suit); add('torso', g.torso, suit); add('vest', g.vest, vest); add('neck', g.neck, sk); add('head', g.head, sk); add('cap', g.cap, cap); add('brim', g.brim, cap); add('harness', g.harness, M(0x3a3f48, .6));
    this.p = null; this.hands = { L: V(), R: V() }; this.waist = V();
  }
  bone(m, a, b, k = 1) { _a.subVectors(b, a); const l = _a.length() || 1e-4; m.position.copy(a); m.quaternion.setFromUnitVectors(UP, _a.divideScalar(l)); m.scale.set(k, l, k); }
  ik(a, t, l1, l2, pole, out) { // ginocchio/gomito; accorcia il bersaglio se troppo lontano
    _a.subVectors(t, a); let d = _a.length() || 1e-4; const mx = (l1 + l2) * .998; if (d > mx) { t.copy(a).addScaledVector(_a, mx / d); d = mx; } _a.normalize(); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); _b.copy(pole).addScaledVector(_a, -pole.dot(_a)); if (_b.lengthSq() < 1e-6) _b.set(0, 1, 0); _b.normalize(); return out.copy(a).addScaledVector(_a, x).addScaledVector(_b, h); }
  // p: hip, up (busto), face (direzione dello sguardo), feet L/R, hands L/R, kneePole, look
  set(p, k = 1) {
    if (!this.p) { this.p = {}; for (const n in p) this.p[n] = p[n].clone(); } else for (const n in p) this.p[n] ? this.p[n].lerp(p[n], k) : (this.p[n] = p[n].clone());
    const q = this.p, up = _c.copy(q.up).normalize().clone(), f = q.face.clone().addScaledVector(up, -q.face.dot(up)).normalize(), right = V().crossVectors(f, up).normalize(); // destra della persona
    const chest = q.hip.clone().addScaledVector(up, .50), neck = q.hip.clone().addScaledVector(up, .58), basis = new THREE.Matrix4().makeBasis(V().copy(right).negate(), up, f), bq = _q.setFromRotationMatrix(basis).clone();
    this.hip.position.copy(q.hip); this.hip.scale.set(1.05, .85, .9); this.hip.quaternion.copy(bq); for (const m of [this.torso, this.vest]) { m.position.copy(q.hip); m.quaternion.copy(bq); } this.torso.scale.set(1, .50, 1); this.vest.scale.set(1, .52, 1); this.harness.position.copy(q.hip).addScaledVector(up, .06); this.harness.quaternion.copy(bq);
    const hu = up.clone().lerp(UP, .55).normalize(), hf = (q.look || q.face).clone(); hf.addScaledVector(hu, -hf.dot(hu)).normalize(); const head = neck.clone().addScaledVector(hu, .165); this.bone(this.neck, neck.clone().addScaledVector(up, -.05), head.clone().addScaledVector(hu, -.05)); const hb = new THREE.Matrix4().makeBasis(V().crossVectors(hu, hf), hu, hf); for (const m of [this.head, this.cap, this.brim]) { m.position.copy(head); m.quaternion.setFromRotationMatrix(hb); } this.head.scale.set(.86, 1.08, .98); this.cap.scale.set(.88, 1.05, 1); this.eye = head.clone().addScaledVector(hf, .10);
    for (const [s, k2] of [['L', -1], ['R', 1]]) {
      const h = q.hip.clone().addScaledVector(right, k2 * .095).addScaledVector(up, -.02), ft = q['foot' + s].clone(), kn = this.ik(h, ft, .43, .43, q.knee.clone().addScaledVector(right, k2 * .35), V()); this.bone(this['th' + s], h, kn); this.bone(this['sh' + s], kn, ft); const toe = _b.copy(q.toe || f).clone(); this.bone(this['ft' + s], ft.clone().addScaledVector(toe, -.05), ft.clone().addScaledVector(toe, .17));
      const so = chest.clone().addScaledVector(right, k2 * .185), hn = q['hand' + s].clone(), el = this.ik(so, hn, .285, .27, q.elbow ? q.elbow.clone().addScaledVector(right, k2 * .6) : V(0, -1, 0).addScaledVector(right, k2 * .7), V()); this['so' + s].position.copy(so); this.bone(this['ua' + s], so, el); this.bone(this['fa' + s], el, hn); this['hd' + s].position.copy(hn); this.hands[s].copy(hn);
    }
    this.waist.copy(q.hip).addScaledVector(up, .10).addScaledVector(f, .14);
  }
}

// ---- pose --------------------------------------------------------------
const L3 = (a, b, t) => a.clone().lerp(b, clamp(t, 0, 1));
const mix = (p, q, t) => { const o = {}; for (const k in p) o[k] = q[k] ? L3(p[k], q[k], t) : p[k]; return o; };
const EDGE = .435; // quota della falchetta (terrazza)
// seduto, alle cinghie, accovacciato: z e' il lato (segno), a la distanza dal centro
export function seat(x, z, o) {
  const s = Math.sign(z) || 1, a = Math.abs(z), y = (o.floor ?? .20);
  const crouch = { hip: V(x, .50 + .02 * Math.sin(o.t * 5), z), up: V(.52, .86, -s * .10), face: V(1, -.1, -s * .25), footL: V(x + .20, y + .05, z - .17), footR: V(x - .06, y + .05, z + .17), knee: V(.9, .7, 0), toe: V(1, 0, 0) };
  const sit = { hip: V(x, EDGE + .09, s * Math.max(.60, a - .03)), up: V(.10, 1, s * lerp(.02, .30, smooth(.6, .95, a))), face: V(.45, 0, -s), footL: V(x + .03 - s * .14, y + .07, s * .30), footR: V(x + .03 + s * .14, y + .07, s * .30), knee: V(.05, 1, -s * .2), toe: V(.2, .15, -s) };
  const k = smooth(.90, 1.05, a), hike = { hip: V(x, EDGE + .05, s * .97), up: V(.06, lerp(1, .52, k), s * lerp(.3, 1, k)), face: V(.40, .25, -s), footL: V(x - s * .13, y + .08, s * .26), footR: V(x + s * .13, y + .08, s * .26), knee: V(0, 1, 0), toe: V(.1, .55, -s) };
  let p = mix(crouch, sit, smooth(.42, .72, a)); p = mix(p, hike, smooth(.88, 1.02, a));
  if (o.stand > 0) { const st = { hip: V(x, .98, z), up: V(.10, 1, -s * .04), face: V(1, 0, -s * .15), footL: V(x + .13, y + .05, z - .16), footR: V(x - .16, y + .05, z + .16), knee: V(1, .2, 0), toe: V(1, 0, 0) }; p = mix(p, st, o.stand * smooth(.85, .5, a)); }
  p.look = o.look || V(1, -.05, -s * .1); return p;
}
// al trapezio: piedi sul bordo, corpo appeso al cavo. t 0..1 quanto e' fuori
export function wire(x, s, t, o) {
  const fz = s * .865, al = lerp(78, 13, smooth(0, 1, t)) * Math.PI / 180, bend = Math.sin(Math.PI * clamp(t, 0, 1)) * .16 + (o.flex || 0), L = .87 - bend, d = V(0, Math.sin(al), s * Math.cos(al));
  const hip = V(x, EDGE + .06, fz).addScaledVector(d, L), up = V(-.02, Math.sin(al + .20 * (1 - t) + .06), s * Math.cos(al + .10));
  return { hip, up, face: V(.42, .1, -s), footL: V(x + .02 - s * .16, EDGE + .05, fz), footR: V(x + .02 + s * .16, EDGE + .05, fz), knee: V(.1, 1, -s * .2), toe: V(.25, .35, -s), look: o.look || V(1, -.02, -s * .25) };
}
export { V, mix };
