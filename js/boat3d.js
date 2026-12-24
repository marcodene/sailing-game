// Il 29er in tre dimensioni. Coordinate modello: x prua, y alto, z dritta. Legge lo stato della fisica, non lo cambia.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth } from './wind.js';
import { P } from './physics.js';
import { Sailor } from './sailor3d.js';
import { Mare } from './mare.js';
import { V, part, stuff, materials, decalTex, Ropes, deckY, mastX, trackX, trackY, BOOM, HOUNDS, RUDX, SHOULDER } from './hull3d.js';
import { Rig, HEADGEN, SAILTOP, FLEX } from './sails.js';
import { People } from './motion.js';
const D = Math.PI / 180, UP = V(0, 1, 0), S2 = ['L', 'R'];
const COL = { main: '#dfe6ec', jib: '#d8402f', gen: '#2fcf8a', drizza: '#e8d75a', stay: '#aeb6bd', trap: '#c9ced4', elastic: '#23262c' };

export class BoatModel {
  constructor(scene, o = {}) {
    this.root = new THREE.Group(); scene.add(this.root); this.root.rotation.order = 'YZX'; const nz = o.noise, hu = this.hu = { uTm: { value: 0 }, uNz: { value: nz }, uSunW: { value: V(0, 1, 0) }, uSpd: { value: 0 } }, M = materials(nz), dec = decalTex(o.num || '2947'), add = (n, p = this.root) => { const g = part(n, hu, nz, dec); p.add(g); return g; };
    add('hull'); this.mast = add('mast'); this.flette(this.mast); this.board = add('board'); this.rud = add('rudder'); this.rud.position.set(RUDX, 0, 0); this.boom = add('boom'); this.boom.position.set(mastX(BOOM), BOOM, 0); this.pole = add('pole'); this.car = add('car'); this.handles = [-1, 1].map(() => add('handle')); this.rings = [-1, 1].map(() => add('ring'));
    const cyl = (r, m, n = 10) => { const g = new THREE.CylinderGeometry(r, r, 1, n, 1), k = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(k * 3).fill(1), 3)); g.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(k).fill(1), 1)); const x = new THREE.Mesh(g, m); x.castShadow = true; this.root.add(x); return x; };
    this.gnav = cyl(.0135, M.alu); this.ext = cyl(.0105, M.carbon); this.extG = cyl(.0145, M.grip); this.seg(cyl(.0085, M.black), V(2.118, .462, 0), V(mastX(HOUNDS) + .03, HOUNDS, 0));
    // segnavento in testa d'albero: gira col vento apparente
    const vane = this.vane = new THREE.Group(); vane.position.set(mastX(SAILTOP) - .012, SAILTOP + .20, 0); this.root.add(vane); { const st = cyl(.0025, M.black, 6); st.position.set(0, -.065, 0); st.scale.set(1, .17, 1); vane.add(st); const sh = new THREE.Shape(); sh.moveTo(.17, 0); sh.lineTo(.09, .018); sh.lineTo(.09, .004); sh.lineTo(-.08, .004); sh.lineTo(-.14, .045); sh.lineTo(-.20, .045); sh.lineTo(-.15, 0); sh.lineTo(-.20, -.045); sh.lineTo(-.14, -.045); sh.lineTo(-.08, -.004); sh.lineTo(.09, -.004); sh.lineTo(.09, -.018); const a = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: '#ff3b1f', side: THREE.DoubleSide })); a.rotation.x = -Math.PI / 2; const a2 = a.clone(); a2.rotation.x = 0; vane.add(a, a2); }
    this.rig = new Rig(this.root, { num: o.num || '2947', gen: o.gen, big: o.big }); this.main = this.rig.main; this.jib = this.rig.jib; this.gen = this.rig.gen; this.ropes = new Ropes(this.root, nz);
    this.helm = new Sailor('timoniere', o.helm || '#129c8c', o.helmA || '#0f6f69'); this.crew = new Sailor('prodiere', o.crew || '#f0a916', o.crewA || '#c98a10'); this.root.add(this.helm.root, this.crew.root); this.people = new People(this); this.mare = new Mare(this);
    this.gx = mastX(BOOM); this.t = 0; this.m4 = new THREE.Matrix4(); this.water = () => 0; this.touch = []; this.wasSail = false; this.wu = V(0, 1, 0); this.carZ = 0; this.sheetSl = 0;
  }
  seg(m, a, b) { const d = V().subVectors(b, a), l = d.length() || 1e-4; m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); m.scale.set(1, l, 1); m.visible = true; }
  reset() { this.people.reset(); this.helm.p = this.crew.p = null; for (const s of [this.helm, this.crew]) s.sm = { L: {}, R: {} }; this.wasSail = this.wasGat = false; this.mare.reset(); }
  // punto del boma, che si alza in fondo quando il vang e' lasco e segue l'albero che si flette
  onBoom(x, y, z = 0) { const c = Math.cos(this.ba), s = Math.sin(this.ba), p = this.bp || 0, q = x * Math.cos(p) + y * Math.sin(p), h = y * Math.cos(p) - x * Math.sin(p); return V(this.gx + q * c + z * s, BOOM + h, -q * s + z * c); }
  flette(g) { for (const m of g.children) { const G = m.geometry = m.geometry.clone(), P = G.attributes.position, n = P.count, a = new Float32Array(n * 3), c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const y = P.getY(i); a[i * 3] = FLEX(y); c[i * 3 + 2] = smooth(2.5, 6.5, y); } G.morphAttributes.position = [new THREE.BufferAttribute(a, 3), new THREE.BufferAttribute(c, 3)]; G.morphTargetsRelative = true; m.updateMorphTargets(); m.frustumCulled = false; } }

  update(b, dt, sun) {
    this.t += dt; this.hu.uTm.value = this.t % 600; const t = this.t, R = this.root; R.position.set(b.x, b.heave - .015 + .012 * smooth(3, 7, b.u) + .07 * b.plane, -b.y); R.rotation.set(b.phi, Math.PI / 2 - b.psi, b.pitch * Math.cos(b.phi)); if (b.mode !== 'sail') R.position.y += .16 * Math.abs(Math.sin(b.phi)) - .12 * smooth(110, 170, Math.abs(b.phi) / D);
    R.updateMatrixWorld(); const inv = this.inv = this.m4.copy(R.matrixWorld).invert(), wu = this.wu.set(0, 1, 0).transformDirection(inv); this.rig.sun(this.viewSun || sun); this.helm.wu.copy(wu); this.crew.wu.copy(wu); // l'alto vero, anche a barca rovesciata
    this.ba = b.boom; this.rud.rotation.y = b.rud; this.vane.rotation.y = -b.AWA; const px = lerp(2.50, P.poleX, smooth(0, .2, b.hoist)); this.pole.position.set(px, .474, 0); this.poleX = px;
    this.rig.mainSail(b, dt, t); { const G = this.rig; this.gx = mastX(BOOM) + G.bend * FLEX(BOOM); this.bp = G.alza / 2.2; this.boom.position.x = this.gx; this.boom.rotation.set(0, b.boom, -this.bp); for (const m of this.mast.children) { m.morphTargetInfluences[0] = G.bend; m.morphTargetInfluences[1] = G.r.cade || 0; } this.vane.position.x = mastX(SAILTOP) - .012 + G.bend * FLEX(SAILTOP); this.vane.position.z = G.r.cade || 0; } this.rig.jibSail(b, dt, t); this.rig.genSail(b, dt, t, px, .50); if (b.mode === 'sail') this.rig.tells(b, dt, wu); this.anchors(b, dt); this.rig.rb.m.visible = b.mode === 'sail';
    if (b.mode === 'sail') { // chi rientra ricomincia dalla posa che aveva in acqua o a bordo
      if (!this.wasSail) { this.people.reset(); for (const [q, k] of [[this.people.helm, 'helm'], [this.people.crew, 'crew']]) { const p = this.mare.fine(k); if (p) { q.y = 0; q.ok = false; q.from = p; } } this.mare.reset(); }
      this.people.update(b, dt, t, wu, this.a); this.wasSail = true; if (b.gat) { if (!this.wasGat) this.mare.inizio('crew', this.people.crew, this.crew); this.mare.update(b, dt, t, ['crew']); } else if (this.wasGat) { const q = this.people.crew, p = this.mare.fine('crew'); if (p) { q.y = 0; q.ok = false; q.from = p; } } this.wasGat = !!b.gat;
    } else { if (this.wasSail) { if (this.people.helm.ok) { this.mare.inizio('helm', this.people.helm, this.helm); if (!this.wasGat) this.mare.inizio('crew', this.people.crew, this.crew); } this.wasSail = this.wasGat = false; } this.mare.update(b, dt, t); }
    this.lines(b, dt, t);
    // punti che toccano l'acqua: corpi fuori bordo, ala sottovento, boma
    this.touch = []; if (b.mode === 'sail') { const tp = (v, r) => { const p = v.clone().applyMatrix4(R.matrixWorld), d = this.water(p.x, -p.z) + r - p.y; if (d > 0) this.touch.push([p.x, -p.z, p.y + d - r + .03, clamp(d * 5, 0, 1)]); }; tp(this.crew.waist, .16); tp(this.helm.waist, .16); tp(V(-1.2, .43, Math.sign(b.phi) * .88), .02); tp(V(-.3, .45, Math.sign(b.phi) * .88), .02); }
  }
  anchors(b, dt) {
    const r = b.rud, cl = this.rig.jibClew; this.carZ += (clamp(cl.z, -.40, .40) - this.carZ) * Math.min(1, dt * 10); this.car.position.set(trackX(this.carZ), trackY(this.carZ) + .006, this.carZ); this.car.rotation.x = -Math.sign(this.carZ) * .30 * Math.abs(this.carZ) / .4;
    const ls = Math.sign(b.hoist > .02 && this.rig.clew ? this.rig.clew.z : -b.windSide) || 1; this.ls = ls; const top = s => V(mastX(HOUNDS), HOUNDS - .03, s * .03);
    this.a = { tip: V(RUDX + .885 * Math.cos(r), .428, -.885 * Math.sin(r)), mid: this.onBoom(-1.02, -.095), boomGrab: this.onBoom(-1.16, -.02), boomDir: V(-Math.cos(b.boom), 0, Math.sin(b.boom)), halyard: V(.175, .262, 0), sail: this.main.at(.30, .45), gblock: b.hoist > .70 && this.rig.clew ? SHOULDER(ls) : null, top,
      handle: s => { const C = this.people.crew, hk = C.belly.clone().addScaledVector(C.pf, .13), T = top(s); return hk.addScaledVector(T.sub(hk).normalize(), .47).add(V(.09, 0, -s * .04)); } };
  }
  lines(b, dt, t) {
    const R = this.ropes, wu = this.wu, dn = wu.clone().negate(), sail = b.mode === 'sail', a = this.a, S = this.people; R.begin(dn); const fl = (x, z, h = .012) => V(x, deckY(x, z) + h, z);
    // randa: briglia, bozzello in fondo al boma, bozzello a meta', mani
    const br = V(-1.58, .455, 0), e1 = this.onBoom(-1.86, -.072), load = clamp(b.load.main / 260, 0, 1), sl = 1 - load; R.line(br.clone().add(V(0, 0, .010)), e1.clone().add(V(0, 0, .010)), .0036, COL.main, sl * .03); R.line(br.clone().add(V(0, 0, -.010)), this.onBoom(-1.92, -.03), .0036, COL.main, sl * .03); R.line(this.onBoom(-1.84, -.040), this.onBoom(-1.04, -.052), .0036, COL.main, .004);
    if (sail && S.main) { const [h1, h2] = S.main; R.line(a.mid, h1, .0036, COL.main, .012 + sl * .10); if (h1 !== h2) R.line(h1, h2, .0036, COL.main, .02); const s = Math.sign(h2.z) || 1, out = Math.abs(h2.z) > .9, f1 = fl(-.78, s * .20), f2 = fl(-1.02, s * .02), f3 = fl(-.70, -s * .16), pts = out ? [h2, V().lerpVectors(h2, V(-.55, .53, s * .84), .55).addScaledVector(dn, .10), V(-.56, .50, s * .80), f1, f2, f3] : [h2, h2.clone().addScaledVector(dn, .16).add(V(.02, 0, -s * .04)), fl(h2.x + .02, clamp(h2.z - s * .12, -.6, .6), .02), f1, f2, f3]; R.path(pts, .0036, COL.main); }
    else R.path([a.mid, a.mid.clone().addScaledVector(dn, .35), fl(-.75, .1), fl(-1.1, -.1)], .0036, COL.main);
    // fiocco: bugna, carrello, piede d'albero
    const cr = this.car.position.clone().add(V(0, .055, 0)); R.line(this.rig.jibClew, cr, .0028, COL.jib, .004); R.line(cr, V(.46, .285, 0), .0028, COL.jib, .003);
    // gennaker
    const up = b.hoist > .70 && this.rig.clew, B1 = SHOULDER(this.ls), B2 = SHOULDER(-this.ls), mouth = V(1.60, .545, -.02), G = S.genH; if (up) { const C = this.rig.clew, gl = clamp(b.load.gen / 320, 0, 1); R.line(C, B1, .0040, COL.gen, .01 + (1 - gl) * .14); const s = this.ls; if (sail && G) { R.line(B1, G[0], .0040, COL.gen, .01 + (1 - gl) * .08); const h2 = G[1] || G[0]; if (G[1]) R.line(G[0], h2, .0040, COL.gen, .02); R.path([h2, V().lerpVectors(h2, fl(-.6, -s * .3), .5).addScaledVector(dn, .10), fl(-.55, -s * .30), fl(-.85, s * .05), fl(-.40, s * .20)], .0040, COL.gen); } else R.path([B1, fl(-.35, s * .5), fl(-.6, s * .2), fl(-.9, 0)], .0040, COL.gen);
      R.path([C, V(2.75, .95, s * .55), V(2.28, .72, 0), V(1.2, .58, -s * .42), B2], .0040, COL.gen); R.path([B2, fl(-.30, -s * .45), fl(-.55, -s * .10)], .0040, COL.gen); R.line(this.rig.genHead, V(mastX(5.48) + .040, 5.50, 0), .0030, COL.drizza); R.line(this.rig.genMid, mouth, .0026, '#b9c2ca', .35 + .10 * Math.sin(t * 1.7)); }
    else { R.path([B1, V(.75, .52, this.ls * .50), V(1.35, .52, this.ls * .22), mouth], .0040, COL.gen); R.path([B2, V(.75, .52, -this.ls * .50), V(1.35, .52, -this.ls * .22), mouth], .0040, COL.gen); if (this.rig.gen.m.visible) R.line(this.rig.genHead, V(mastX(5.48) + .040, 5.50, 0), .0030, COL.drizza); }
    if (sail && S.halH) { R.line(a.halyard, S.halH, .0032, COL.drizza, .01); R.path([S.halH, S.halH.clone().addScaledVector(dn, .25).add(V(-.12, 0, .06)), fl(-.45, .12), fl(-.75, -.10), fl(-.50, -.22)], .0032, COL.drizza); }
    // trapezio
    const cs = Math.sign(b.crewY) || 1, wired = this.wired = sail && !b.gat && (b.trap > .02 || b.trapPhase === 'hook'), hk = this.crew.waist; [-1, 1].forEach((s, i) => { const T = a.top(s), on = wired && s === cs, sw = V(.02 * Math.sin(t * 2.3 + s), 0, .02 * Math.sin(t * 1.9 + s)), rest = V(-.20, .80, s * .80).add(sw); const end = on ? hk.clone() : rest, d = V().subVectors(T, end).normalize(), hd = end.clone().addScaledVector(d, on ? .47 : .20), oh = on && S.onHandle; if (oh) hd.copy(this.crew.hands[S.onHandle]).add(V(0, .036, 0)); R.line(hd.clone().addScaledVector(d, .055), T, .0018, COL.stay); R.line(end.clone().addScaledVector(d, .015), hd.clone().addScaledVector(d, .05), .0024, COL.trap, .004); if (!on) R.line(end, V(-.20, deckY(-.20, s * .80) + .01, s * .80), .0022, COL.elastic, .0); const m = this.handles[i]; m.position.copy(hd); m.quaternion.setFromUnitVectors(UP, d); m.rotateY(Math.PI / 2); const r = this.rings[i]; r.position.copy(end); r.quaternion.copy(m.quaternion); });
    this.seg(this.gnav, this.onBoom(-.62, .040), V(mastX(1.98) - .038 + this.rig.bend * FLEX(1.98), 1.98 - .12 * (1 - b.vang), 0)); R.line(this.rig.clewM, this.onBoom(-2.30, .030), .0034, COL.main, .002);
    // stick: dallo snodo della barra attraverso la mano
    if (sail && S.stick) { const dir = V().subVectors(S.stick, a.tip).normalize(), L = Math.max(1.06, S.stick.distanceTo(a.tip) + .05); this.seg(this.ext, a.tip, a.tip.clone().addScaledVector(dir, L)); this.seg(this.extG, a.tip.clone().addScaledVector(dir, L - .30), a.tip.clone().addScaledVector(dir, L + .004)); } else { const e = V(-.62, .30, .36); this.seg(this.ext, a.tip, e); this.extG.visible = false; }
    const cd = !sail && this.mare.corda; if (cd) { const h = this.crew.hands, d1 = cd.G.clone().applyMatrix4(this.inv), pr = h.L.distanceTo(d1) < h.R.distanceTo(d1) ? [h.L, h.R] : [h.R, h.L]; R.line(d1, pr[0], .0045, COL.gen, .002); R.line(pr[0], pr[1], .0045, COL.gen, .004); R.path([pr[1], pr[1].clone().addScaledVector(dn, .30).add(V(.10, 0, 0)), pr[1].clone().addScaledVector(dn, .62).add(V(-.06, 0, 0))], .0045, COL.gen); } R.end();
  }
}
