// L'occhio di chi gioca in prima persona. Sta nella testa del velista, sempre: il punto fra gli occhi lo da' il corpo (sailor3d.js), qui si decide dove si guarda e quanto la testa balla.
// Nessuna pagina e nessun disegno: si prova anche senza browser (test/occhi.test.mjs).
//  - il posto: nelle coordinate della barca, non del mondo. La barca puo' correre quanto vuole, l'occhio non resta indietro
//  - la mira: collo e occhi tengono fermo l'orizzonte (Pozzo e Berthoz 1990: la testa di chi corre o salta gira meno di 20 gradi e di 140 gradi al secondo). Passano solo una parte dello sbandamento, i colpi e dove si guarda
//  - lo sguardo: da solo va dove guarda un velista, piano; il mouse lo porta altrove, fin dove arriva un collo
import * as THREE from '../vendor/three.module.min.js';
import { clamp, lerp, smooth, wrap } from './wind.js';
import { V } from './hull3d.js';
const D = Math.PI / 180, UP = V(0, 1, 0);
export const LARGO = .022; // metri: di quanto al massimo la vista sta lontana dal punto fra gli occhi
export const COLLO = { lato: 116 * D, su: 62 * D, giu: 74 * D, comodo: 62 * D, comodoV: 34 * D }; // collo piu' occhi, dal petto: 80 gradi di collo e quasi 40 di occhi. Oltre la zona comoda non ci si resta: la testa torna indietro da sola
// molla a smorzamento critico, esatta per qualunque passo
export const molla = (s, a, w, dt) => { const d = s.x - a, j = s.v + w * d, e = Math.exp(-w * dt); s.x = a + (d + j * dt) * e; s.v = (s.v - w * j * dt) * e; return s.x; };
const gira = (s, a, w, dt) => molla(s, s.x + wrap(a - s.x), w, dt), m0 = () => ({ x: 0, v: 0 });
const morbido = (v, l) => { const k = l * .78; return v <= k ? v : k + (l - k) * Math.tanh((v - k) / (l - k)); }; // si ferma piano invece di sbattere contro il limite

// La fisica va a passi di un centoventesimo di secondo. Il tempo che avanza fra l'ultimo passo e il fotogramma (h) si disegna lo stesso, con la velocita' che le barche hanno: senza, a cento fotogrammi al secondo l'acqua scorre a scatti, 8 8 8 8 16 centimetri.
// Vale solo per il disegno: torna la funzione che rimette tutto com'era
export function anticipa(S, h) {
  if (!(h > 1e-5) || h > .02) return null; const onda = b => S.waves.at(b.x, b.y, b.t, W0).h; const L = [S.b, ...S.altri.map(q => q.b)].map(b => { const c = [b, b.t, b.x, b.y, b.psi, b.phi, b.pitch, b.heave, b.wave.h], s = Math.sin(b.psi), k = Math.cos(b.psi), h0 = onda(b); gente(b, h); b.t += h; b.x += (b.u * s + b.v * k + (b.w.cx || 0)) * h; b.y += (b.u * k - b.v * s + (b.w.cy || 0)) * h; b.psi += b.r * h; if (b.mode === 'sail') { b.phi += b.p * h; b.pitch += b.pitchV * h; b.heave += b.heaveV * h; } b.wave.h += onda(b) - h0; return c; });
  return () => { for (const [b, t, x, y, psi, phi, pitch, heave, onda] of L) { Object.assign(b, { t, x, y, psi, phi, pitch, heave }); b.wave.h = onda; gente(b, -h); } };
}
// lo stesso per chi e' appeso al filo o in acqua
const gente = (b, h) => { const U = [b.w.cx || 0, b.w.cy || 0, 0]; for (const c of [b.cavo, b.cavoH]) if (c) for (let i = 0; i < 9; i++) c.p[i] += (c.v[i] + U[i % 3]) * h; for (const k of ['helm', 'crew']) { const u = b.uomo?.[k]; if (u) { u.x += (u.vx + U[0]) * h; u.y += (u.vy + U[1]) * h; } } }; // le loro velocita' sono nell'acqua, come quelle della barca

export class Occhi {
  constructor() { this.p = V(); this.q = new THREE.Quaternion(); this.dir = V(1, 0, 0); this.e = V(); this.mx = this.my = 0; this.fermo = 9; this.io = { chi: null, dir: V(1, 0, 0), capo: .62 }; this.reset(); }
  reset() { this.ok = false; this.az = this.el = 0; this.s = { x: m0(), y: m0(), z: m0(), psi: m0(), az: m0(), el: m0(), mx: m0(), my: m0(), roll: m0(), pit: m0(), nod: m0(), r: m0() }; this.phL = this.thL = 0; this.sc = 0; this.tg = 0; this.vy = null; this.ay = 0; }
  // il mouse trascinato, in frazioni di altezza dello schermo; su: tasto premuto
  trascina(dx, dy, k) { if (!dx && !dy) return; this.mx = clamp(this.mx + dx * k, -2.4, 2.4); this.my = clamp(this.my - dy * k, -COLLO.giu, COLLO.su); this.fermo = 0; }
  dritto() { this.mx = this.my = 0; this.fermo = 9; }

  // dove guarda da solo un velista, in gradi dalla prua (positivi a dritta) e dall'orizzonte; w quanto conta il punto preciso
  sguardo(b, m, M, dt) {
    // giu: con l'albero caduto non ci sono vele da guardare, si guarda avanti
    const w = b.windSide, a = Math.abs(b.TWA) / D, pro = this.io.pro, giu = !!b.dn?.albero, gen = b.hoist > .7 && !giu, T = this._t || (this._t = V()), verso = q => { T.copy(q).applyMatrix4(M).sub(this.p); const l = T.length() || 1; return [wrap(Math.atan2(T.x, -T.z) - b.psi), Math.asin(clamp(T.y / l, -1, 1))]; }, verso2 = (q, k, A, E) => { const [x, y] = verso(q); return [A + clamp(wrap(x - A), -1.2, 1.2) * k, E + clamp(y - E, -.9, .9) * k]; };
    this.tg += dt; const t = this.tg, onda = smooth(-.25, .25, Math.sin(t * .78) + .55 * Math.sin(t * .47 + 1.3)); // 1 le vele, 0 l'acqua davanti: si alternano ogni quattro o cinque secondi
    let A = -w * (a < 80 ? .20 : .07), E = -.015, v = 1.7; // v: quanto in fretta ci si gira
    if (gen) { const L = m.rig.gen.at(.02, .66); [A, E] = verso2(L, (pro ? .42 : .24) * lerp(pro ? .55 : .35, 1, onda), -w * .02, -.03); } // l'inferitura del gennaker: li' si vede quando sta per ripiegarsi
    else if (a < 80 && b.hoist < .05 && !giu) { const L = m.rig.jib.at(.20, lerp(.26, .50, .3)); [A, E] = verso2(L, .34 * onda, -w * .17, -.055); } // i filetti del fiocco, poi l'acqua davanti alla prua
    if (b.cmd.gen_up !== b.hoist > .98 && (b.hoist > .01 || b.cmd.gen_up) && pro && !giu) { E = lerp(E, .20, .6); A *= .5; } // issando si guarda la vela che sale
    if (b.passT > 0 && m.people.main) { [A, E] = verso2(m.people.main[0], .52 * Math.sin(Math.PI * clamp(1 - b.passT, 0, 1)), A, E); v = 5; } // un'occhiata alle mani che si passano la randa
    const poppa = a > 150 && b.mode === 'sail' && !giu, stra = poppa && (Math.abs(b.boomV) > .5 || (a > 163 && Math.abs(b.r) > .12)); this.stra = (this.stra || 0) + ((stra ? 1 : 0) - (this.stra || 0)) * (1 - Math.exp(-dt * (stra ? 5 : 1.6))); if (this.stra > .01) { const [x, y] = verso2(m.a.mid, .30 * this.stra, A, E); A = x; E = Math.max(y, E); v = lerp(v, 4.5, this.stra); } // prima di strambare si cerca il boma
    return [clamp(A, -1.0, 1.0), clamp(E, -.35, .42), v];
  }

  // un fotogramma: b barca, m modello gia' aggiornato, pro prodiere (altrimenti timoniere), a: { sx, sy scosse, calmo }
  passo(b, m, pro, dt, a = {}) {
    const io = this.io, nuovo = !this.ok || io.pro !== pro; if (nuovo) { if (io.pro !== undefined && io.pro !== pro) this.dritto(); this.reset(); io.pro = pro; } // chi cambia posto ricomincia a guardare avanti
    const me = pro ? m.crew : m.helm, M = m.root.matrixWorld, S = this.s, E = me.eye, vela = b.mode === 'sail';
    // --- il posto
    if (nuovo) for (const k of ['x', 'y', 'z']) { S[k].x = E[k]; S[k].v = 0; } else for (const k of ['x', 'y', 'z']) molla(S[k], E[k], 24, dt);
    this.e.set(S.x.x, S.y.x, S.z.x).sub(E); { const l = this.e.length(); if (l > 1e-6) this.e.multiplyScalar(LARGO * Math.tanh(l / LARGO) / l); } this.e.add(E); this.p.copy(this.e).applyMatrix4(M);
    // --- la mira
    const H = me.M('head').elements, fz = this._z || (this._z = V()), uz = this._u || (this._u = V()); fz.set(H[8], H[9], H[10]).transformDirection(M); uz.set(H[4], H[5], H[6]).transformDirection(M); const azH = Math.atan2(fz.x, -fz.z), elH = Math.asin(clamp(fz.y, -1, 1));
    const psi = nuovo ? (S.psi.x = b.psi) : gira(S.psi, b.psi, 7.5, dt), [A, G, v] = this.sguardo(b, m, M, dt); if (nuovo) { S.az.x = A; S.el.x = G; this.sc = vela ? 0 : 1; } else { molla(S.az, A, v, dt); molla(S.el, G, v, dt); }
    this.sc = nuovo ? this.sc : this.sc + clamp((vela && !(b.gat && pro) && !b.uomo?.[pro ? 'crew' : 'helm'] ? 0 : 1) - this.sc, -dt / .9, dt / .45); const sc = smooth(0, 1, this.sc); // in acqua comanda la posa: si guarda la barca, la deriva, la cima
    const giro = molla(S.r, clamp(b.r, -1.2, 1.2), 6.5, dt); let az = psi + S.az.x + clamp(giro * lerp(.27, .52, smooth(.15, .6, Math.abs(giro))), -.44, .44), el = S.el.x; // virando si guarda dentro la curva, non dove punta la prua
    if (sc > 0) { if (nuovo || !this.sc0) { S.capo = { x: nuovo ? azH : az, v: 0 }; S.capoE = { x: nuovo ? elH : el, v: 0 }; } gira(S.capo, azH, 3.4, dt); molla(S.capoE, clamp(elH, -.75, .6), 4, dt); if (sc === 1) S.capo.x += 2 * Math.PI * Math.round((az - S.capo.x) / (2 * Math.PI)); /* i giri interi fatti in acqua non si disfano risalendo */ az += (S.capo.x - az) * sc; el = lerp(el, S.capoE.x, sc); } this.sc0 = sc;
    if (nuovo) { this.azP = az; this.elP = el; } az = this.azP += clamp(wrap(az - this.azP), -2.4 * dt, 2.4 * dt); el = this.elP += clamp(el - this.elP, -1.8 * dt, 1.8 * dt); // da sola la testa non gira mai piu' in fretta di cosi'
    // il mouse, coi limiti di un collo: contano dal petto
    this.fermo += dt; if (this.fermo > 2.2) { const k = 1 - Math.exp(-dt * 1.1 * smooth(2.2, 3.4, this.fermo)); this.mx += (clamp(this.mx, -COLLO.comodo, COLLO.comodo) - this.mx) * k; this.my += (clamp(this.my, -COLLO.comodoV, COLLO.comodoV) - this.my) * k; }
    molla(S.mx, this.mx, 16, dt); molla(S.my, this.my, 16, dt); { const c = me.chestM.elements, f = _f.set(c[8], c[9], c[10]).transformDirection(M), l = nuovo || !S.petto ? (S.petto = { x: wrap(az - Math.atan2(f.x, -f.z)), v: 0 }).x : Math.hypot(f.x, f.z) > .3 ? gira(S.petto, wrap(az - Math.atan2(f.x, -f.z)), 5, dt) : S.petto.x, a = wrap(l), su = Math.max(.7, COLLO.lato - a), giu = Math.max(.7, COLLO.lato + a); if (this.fermo === 0) this.mx = clamp(this.mx, -giu * 1.05, su * 1.05); const q = S.mx.x; az += q > 0 ? morbido(q, su) : -morbido(-q, giu); el = clamp(el + S.my.x, -COLLO.giu, COLLO.su); }
    // --- quanto passa della barca: poco di quello che dura, un po' di piu' di quello che succede in fretta
    const ph = b.phi + (m.as?.r || 0), th = (b.pitch + (m.as?.p || 0)) * Math.cos(b.phi); if (nuovo) { this.phL = ph; this.thL = th; } const kl = 1 - Math.exp(-dt / .55); this.phL += (ph - this.phL) * kl; this.thL += (th - this.thL) * kl; const calmo = a.calmo ? .35 : 1, rv = clamp(ph, -.7, .7) * .17 + clamp(ph - this.phL, -.35, .35) * .34, pv = clamp(th, -.4, .4) * .10 + clamp(th - this.thL, -.25, .25) * .30; molla(S.roll, rv * calmo, 13, dt); molla(S.pit, pv * calmo, 13, dt); if (nuovo) { S.roll.x = rv * calmo; S.pit.x = pv * calmo; }
    // il peso della testa: quando la barca picchia il mento va giu' e torna su
    if (dt > 0) { const y = this.p.y, vy = this.vy === null || nuovo ? 0 : (y - this.y0) / dt; if (this.vy === null || nuovo) this.vy = 0; const ac = clamp((vy - this.vy) / Math.max(dt, .008), -40, 40); this.vy = lerp(this.vy, vy, 1 - Math.exp(-dt * 26)); this.ay = lerp(this.ay, ac, 1 - Math.exp(-dt * 18)); this.y0 = y; const n = S.nod, w = 17; let k = Math.max(1, Math.ceil(dt / .012)), h = dt / k; while (k--) { n.v += (-w * w * n.x - 1.05 * w * n.v - clamp(this.ay, -14, 14) * .32 * calmo * (1 - .7 * sc)) * h; n.x += n.v * h; } n.x = clamp(n.x, -.05, .05); }
    // --- dalla mira alla vista. Quello che passa della barca gira attorno ai suoi assi: guardando di lato lo sbandamento si vede come un su e giu'
    const Q = this.q, d = this.dir, ce = Math.cos(el), sx = a.sx || 0, sy = a.sy || 0; el += S.nod.x + sy * .35; const az2 = az + sx * .35; d.set(Math.sin(az2) * Math.cos(el), Math.sin(el), -Math.cos(az2) * Math.cos(el)); _m.lookAt(ZERO, d, UP); Q.setFromRotationMatrix(_m); const s = Math.sin(b.psi), c = Math.cos(b.psi), R = S.roll.x * (1 - sc), P = S.pit.x * (1 - sc); _v.set(s * R + c * P, 0, -c * R + s * P); { const l = _v.length(); if (l > 1e-6) Q.premultiply(_q.setFromAxisAngle(_v.multiplyScalar(1 / l), l)); }
    if (sc > 0) { const rt = _r.set(Math.cos(az), 0, Math.sin(az)), up = _w.crossVectors(rt, d).normalize(), tl = Math.atan2(uz.dot(rt), Math.max(.15, uz.dot(up))); if (!S.capoR) S.capoR = m0(); molla(S.capoR, clamp(tl * .55, -.42, .42) * calmo, 7, dt); Q.multiply(_q.setFromAxisAngle(AV, -S.capoR.x * sc)); } else S.capoR = null; // in acqua la testa si piega col corpo
    io.chi = pro ? 'crew' : 'helm'; io.dir.set(Math.sin(az) * ce, Math.sin(el), -Math.cos(az) * ce).transformDirection(m.inv); this.azV = az; this.elV = el; this.ok = true; if (!Number.isFinite(Q.w + this.p.x + this.p.y + this.p.z)) { this.mx = this.my = 0; this.ok = false; Q.identity(); this.p.copy(E).applyMatrix4(M); } return this; // un numero storto non deve lasciare lo schermo nero: si riparte da capo
  }
}
const W0 = { h: 0, sx: 0, sy: 0 }, ZERO = V(), AV = V(0, 0, 1), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = V(), _r = V(), _w = V(), _f = V();
