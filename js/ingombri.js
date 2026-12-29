// Due persone in due metri di barca: nessuno passa dentro l'altro. Si misura sull'ultima posa disegnata, con una capsula per ogni parte del corpo, e ci si scosta: chi timona verso poppa, il prodiere verso prua, le ginocchia di lato.
import { clamp, lerp } from './wind.js';
import { V, deckY, BD } from './hull3d.js';

const RAGGI = { bacino: .095, tronco: .115, spalle: .075, testa: .11, braccioL: .042, braccioR: .042, avambraccioL: .034, avambraccioR: .034, cosciaL: .068, cosciaR: .068, stincoL: .046, stincoR: .046 }, NOMI = Object.keys(RAGGI), OSSO = { bacino: [['thighL', 0], ['thighR', 0]], tronco: [['spine', 0], ['neck', 0]], spalle: [['uarmL', 0], ['uarmR', 0]] };
for (const s of ['L', 'R']) { OSSO['braccio' + s] = [['uarm' + s, 0], ['uarm' + s, 1]]; OSSO['avambraccio' + s] = [['farm' + s, 0], ['farm' + s, 1]]; OSSO['coscia' + s] = [['thigh' + s, 0], ['thigh' + s, 1]]; OSSO['stinco' + s] = [['shin' + s, 0], ['shin' + s, 1]]; }
const CAPO = V(0, .10, .02);
// K: il velista, dopo solve. Scrive in casa: { nome: [a, b, r] }, in coordinate barca
export function capsule(K, casa = {}) {
  const B = K.d.bones; for (const n of NOMI) { const c = casa[n] ||= [V(), V(), RAGGI[n]]; if (n === 'testa') { c[0].copy(B.head[0]).add(CAPO).applyMatrix4(K.M('head')); c[1].copy(c[0]); continue; } OSSO[n].forEach(([o, i], j) => c[j].copy(B[o][i]).applyMatrix4(K.M(o))); } return casa;
}
const d1 = V(), d2 = V(), rr = V(), P = V(), Q = V(), n0 = V(), fra = [V(), V(), V(), V()], PRESTO = [0, .13], SUBITO = .09, ALTO = V(0, 1, 0); // ci si scosta gia' da dove l'altro sara' fra un decimo
// punti piu' vicini fra due segmenti: scrive P e Q, torna s (0..1 sul primo)
export function vicini(a, b, c, d) {
  d1.subVectors(b, a); d2.subVectors(d, c); rr.subVectors(a, c); const A = d1.lengthSq(), E = d2.lengthSq(), f = d2.dot(rr); let s = 0, t = 0;
  if (A < 1e-9) t = E < 1e-9 ? 0 : clamp(f / E, 0, 1); else { const g = d1.dot(rr); if (E < 1e-9) s = clamp(-g / A, 0, 1); else { const h = d1.dot(d2), den = A * E - h * h; s = den > 1e-9 ? clamp((h * f - g * E) / den, 0, 1) : 0; t = (h * s + f) / E; if (t < 0) { t = 0; s = clamp(-g / A, 0, 1); } else if (t > 1) { t = 1; s = clamp((h - g) / A, 0, 1); } } }
  P.copy(a).addScaledVector(d1, s); Q.copy(c).addScaledVector(d2, t); return s;
}
// da dove a dove passa il tratto piu' corto fra due segmenti, dal secondo verso il primo
export const divario = (a, b, c, d, o) => { vicini(a, b, c, d); return o.subVectors(P, Q); };
export const distanza = (a, b, c, d) => { vicini(a, b, c, d); return P.distanceTo(Q); };
export const TRONCO = ['bacino', 'tronco', 'spalle', 'cosciaL', 'cosciaR'];
const CORPO = ['bacino', 'tronco', 'spalle', 'cosciaL', 'cosciaR', 'braccioL', 'braccioR'];
// una mano (p) e il suo avambraccio, dal gomito g, restano fuori dal corpo dell'altro
export function scansaBraccio(casa, g, p) { let q = p; for (let k = 0; k < 2; k++) for (const n of CORPO) { const c = casa[n], s = vicini(g, q, c[0], c[1]), l = P.distanceTo(Q), d = c[2] + lerpR(s) - l; if (d <= 0 || s < .25) continue; if (q === p) q = p.clone(); q.addScaledVector(n0.subVectors(P, Q).divideScalar(l || 1), Math.min(d / Math.max(s, .5), .20)); } return q; }
const lerpR = s => .034 + .012 * s;
const DIETRO = ['tronco', 'spalle', 'testa', 'bacino', 'cosciaL', 'cosciaR'], TIM = ['cosciaL', 'cosciaR', 'stincoL', 'stincoR', 'tronco', 'testa'], PRO = ['bacino', 'tronco', 'cosciaL', 'cosciaR', 'stincoL', 'stincoR'], VISO = [...PRO, 'spalle', 'testa', 'braccioL', 'braccioR', 'avambraccioL', 'avambraccioR']; // il viso di chi timona sta lontano da tutto, gomiti compresi
export class Ingombri {
  constructor() { this.ch = {}; this.cc = {}; this.moto = [{}, {}]; this.via(); }
  via() { this.ok = false; this.h = 0; this.c = 0; this.sH = this.sC = 0; this.x = 0; this.asta = null; this.visti = [false, false]; }
  // dopo aver disegnato. Si tiene anche la velocita' di ogni capo, per sapere dove sara' fra un attimo
  misura(H, C, dt = 0) {
    this.okH = !!H; this.okC = !!C; [[H, this.ch], [C, this.cc]].forEach(([K, casa], i) => { if (!K) { this.visti[i] = false; return; } capsule(K, casa); const M = this.moto[i], e = 1 - Math.exp(-dt * 25); for (const n of NOMI) for (const j of [0, 1]) { const m = (M[n] ||= [{ p: V(), v: V() }, { p: V(), v: V() }])[j], p = casa[n][j]; if (!this.visti[i]) m.v.set(0, 0, 0); else if (dt > 0) m.v.lerp(d1.subVectors(p, m.p).divideScalar(dt).clampLength(0, 3), e); m.p.copy(p); } this.visti[i] = true; });
  }
  // quanto spostarsi lungo la barca (metri, h chi timona e c il prodiere) e quanto aprire o chiudere le ginocchia di chi timona. muove: 0 se il prodiere e' appeso o a prua, e non si sposta
  passo(H, C, dt, muove) {
    let su = 0, x = 0, viso = 0; const ap = { L: 0, R: 0 }, nv = V(); if (this.okH && this.okC) for (const a of TIM) for (const b of a === 'testa' ? VISO : PRO) { const A = this.ch[a], B = this.cc[b], mA = this.moto[0][a], mB = this.moto[1][b], g = a[a.length - 1]; for (const T of PRESTO) { vicini(fra[0].copy(A[0]).addScaledVector(mA[0].v, T), fra[1].copy(A[1]).addScaledVector(mA[1].v, T), fra[2].copy(B[0]).addScaledVector(mB[0].v, T), fra[3].copy(B[1]).addScaledVector(mB[1].v, T)); n0.subVectors(P, Q); const l = n0.length(), d = A[2] + B[2] + (a === 'testa' ? BD.trap.ala ? .115 : .075 : .012) - l; if (d <= 0) continue; n0.divideScalar(l || 1); if (a === 'testa' && d > viso) { viso = d; nv.copy(n0); } x = Math.max(x, d * Math.max(.35, -n0.x)); if (!T && (a.startsWith('cos') || a.startsWith('sti'))) { const v = d * n0.dot(H.rt) * (g === 'R' ? 1 : -1); if (Math.abs(v) > Math.abs(ap[g])) ap[g] = v; } } }
    su = x; const e = 1 - Math.exp(-dt * 12), L = Math.exp(-dt * .9); this.h = clamp(this.h * L - (muove ? .62 : 1) * su * e, -.30, 0); this.c = clamp(this.c * (muove ? L : Math.exp(-dt * 6)) + (muove ? .38 : 0) * su * e, 0, .26); H.sco = this.h; C.sco = this.c; if (BD.trap.ala) { if (viso > 0) (H.capo ||= V()).addScaledVector(nv.setY(0), viso * e * 1.4); /* se il compagno gli passa davanti al viso chi timona tira indietro la testa */ this.sH = this.sartia(this.ch, this.okH, this.moto[0], this.sH, dt, H.capo ||= V()); this.sC = this.sartia(this.cc, this.okC, this.moto[1], this.sC, dt, C.capo ||= V()); H.sco += this.sH; C.sco += this.sC; } const Z = H.apri ||= { L: 0, R: 0 }; for (const g of ['L', 'R']) Z[g] = clamp(Z[g] * L + ap[g] * e * 6, -.6, 1.1);
  }
  // con le ali si siede e si passa accanto alla sartia: busto e cosce le restano dietro, la testa le gira attorno piegando il busto. di: quanto si e' gia' piu' a poppa, metri; capo: di quanto e verso dove si sposta la testa
  sartia(casa, ok, moto, di = 0, dt, capo) {
    const e = 1 - Math.exp(-dt * 12); capo.multiplyScalar(Math.exp(-dt * 1.5)); let su = 0; const [x, y, z] = BD.sartie[0]; if (ok) for (const n of DIETRO) { const c = casa[n], m = moto[n]; if (Math.max(c[0].x, c[1].x) < x - .45) continue; for (const l of [-1, 1]) for (const T of PRESTO) { vicini(fra[0].copy(c[0]).addScaledVector(m[0].v, T), fra[1].copy(c[1]).addScaledVector(m[1].v, T), fra[2].set(x, y, z * l), fra[3].set(BD.mastX(BD.HOUNDS), BD.HOUNDS - .03, .03 * l)); n0.subVectors(P, Q); if (n === 'testa') { n0.y = 0; const l = n0.length(), d = c[2] + .04 - l; if (d > 0) capo.addScaledVector(n0, d * e / (l || 1)).clampLength(0, .32); continue; } const r = c[2] + .03, q = r * r - n0.z * n0.z - n0.y * n0.y; if (q > 0 && n0.x < .30) su = Math.max(su, n0.x + Math.sqrt(q)); } }
    return clamp(di * Math.exp(-dt * .9) - su * e, -.45, 0);
  }
  // due che cadono o nuotano vicini: metri di cui ognuno si scosta lungo la barca, chi timona verso poppa e il prodiere verso prua. uno: si sposta uno solo, l'altro sta al suo posto
  insieme(dt, uno) { let d = 0; if (this.okH && this.okC) for (const a of VISO) for (const b of VISO) { const A = this.ch[a], B = this.cc[b]; vicini(A[0], A[1], B[0], B[1]); d = Math.max(d, A[2] + B[2] + .02 - P.distanceTo(Q)); } this.x = clamp(this.x * Math.exp(-dt * .8) + d * (uno ? 1.3 : .7) * (1 - Math.exp(-dt * 16)), 0, uno ? .55 : .26); }
  // lo stick: dallo snodo tip verso hp, gira attorno allo snodo finche' non tocca nessuno. verso: da che parte del busto di chi timona deve passare (+1 il busto gli resta a destra; un vettore: da quella parte), 0 dove capita. Le gambe le scavalca, verso su; il prodiere anche
  stick(tip, hp, dt, verso, mano, su = ALTO) {
    const L0 = hp.distanceTo(tip), vuole = V().subVectors(hp, tip).divideScalar(L0 || 1), dir = vuole.clone(), lungo = Math.max(BD.stick.L, L0 + .05), a = V(), b = V(), u = V(), p = V();
    for (let k = 0; k < 4; k++) { let fermo = true; for (const [io, casa, ok, moto] of [[true, this.ch, this.okH, this.moto[0]], [false, this.cc, this.okC, this.moto[1]]]) { if (!ok) continue; for (const n of NOMI) { if (io && (n === 'braccio' + mano || n === 'avambraccio' + mano)) continue; const m = moto[n], c = [fra[0].copy(casa[n][0]).addScaledVector(m[0].v, SUBITO), fra[1].copy(casa[n][1]).addScaledVector(m[1].v, SUBITO)], r = casa[n][2] + (BD.trap.ala && n === 'testa' ? .055 : .020); a.copy(tip).addScaledVector(dir, .16); b.copy(tip).addScaledVector(dir, lungo); if (this.er) { a.addScaledVector(this.er, .16); b.addScaledVector(this.er, lungo); } const s = .16 + (lungo - .16) * vicini(a, b, c[0], c[1]); u.subVectors(P, Q); const l = u.length(), busto = io && (n === 'bacino' || n === 'tronco' || n === 'testa' || n === 'spalle');
          if (busto && verso) { if (verso.isVector3) p.copy(verso); else p.set(dir.z, 0, -dir.x).multiplyScalar(verso); } else { p.subVectors(c[1], c[0]); const v = p.lengthSq() > 1e-6 ? Math.abs(p.normalize().y) : 0; if (io) p.copy(su); else p.set(-v, 1 - v * .8, 0); } p.addScaledVector(dir, -p.dot(dir)).normalize(); // da che parte si scosta: sempre la stessa, cosi' non salta
          const g = u.dot(p); if (l >= r && !(busto && verso && g < 0 && l < r + .12)) continue; const t = Math.min(.28, -g + Math.sqrt(Math.max(0, g * g + r * r - l * l))); if (t < .001) continue; fermo = false; dir.addScaledVector(p, t / Math.max(s, .3)).normalize(); } } if (fermo) break; }
    this.er = null;
    // la mano arriva dove deve senza scatti
    const O = this.asta; if (!O || !(dt > 0)) this.asta = { d: dir.clone(), v: V() }; else { const w = 24, n = Math.max(1, Math.ceil(dt / .012)), h = dt / n, e = Math.exp(-2 * w * h); for (let i = 0; i < n; i++) { O.v.addScaledVector(u.subVectors(dir, O.d), w * w * h).multiplyScalar(e).clampLength(0, 9); O.d.addScaledVector(O.v, h); } O.d.normalize(); dir.copy(O.d); }
    return tip.clone().addScaledVector(dir, clamp(V().subVectors(hp, tip).dot(dir), .34, BD.stick.presa));
  }
}

// --- Lo scafo, pieno: dalla chiglia allo spigolo al bordo (le sezioni di tools/boat.py, una riga per stazione lungo la barca) e la coperta sopra.
// Chi cade, chi sta sulla deriva, chi scavalca e chi rientra dall'acqua gli passa a pochi centimetri: gambe, piedi, bacino, mani e testa ne restano fuori
const SX = [-2.15, -1.8, -1.4, -1, -.6, -.3, -.1, .05, .2, .4, .65, .9, 1.2, 1.6, 2, 2.3], LARGO = [.835, .869, .88, .885, .884, .881, .865, .812, .73, .631, .536, .463, .375, .253, .136, .03], BORDO = [.425, .446, .461, .469, .475, .478, .477, .469, .458, .447, .436, .428, .423, .42, .426, .432], CHIGLIA = [-.035, -.054, -.076, -.094, -.113, -.123, -.125, -.125, -.125, -.125, -.125, -.124, -.114, -.09, -.044, .16], SPIGOLO = [.515, .522, .531, .535, .523, .502, .484, .47, .455, .428, .381, .33, .267, .175, .073, .012], FETTE = new Map();
// il 29er dalle sue tabelle; le altre dicono da sole la loro sezione (BD.pieno, js/disegni.js), ali comprese
const fetta = x => {
  const Z = BD.pieno, k = Math.round(clamp(x, Z.fetta[0], Z.fetta[1]) * 25); if (Z.sezione) { const F = Z.fette ||= new Map(); let L = F.get(k); if (L) return L; x = k / 25; L = Z.sezione(x); for (let z = L.w - .02; z > .02; z -= .06) L.push([z, Math.min(deckY(x, z), L.g + .03)]); L.push([0, deckY(x, 0)]); F.set(k, L); return L; }
  let L = FETTE.get(k); if (L) return L; x = k / 25; let i = 0; while (i < SX.length - 2 && SX[i + 1] < x) i++; const t = (x - SX[i]) / (SX[i + 1] - SX[i]), q = A => lerp(A[i], A[i + 1], t), w = q(LARGO), g = q(BORDO), c = q(CHIGLIA), l = q(SPIGOLO), f = Math.max(0, w - l), b = Math.min(.13, (g - c) * .34), h = g - c - b;
  L = [[0, c], [.5 * l, c + .012], [.92 * l, c + .040], [l + .045 * Math.min(1, f / .3), c + b], [l + f * .42, c + b + h * .42], [l + f * .80, c + b + h * .76], [w - .010, g - .034], [w + .002, g - .016]]; for (let z = w - .012; z > -.03; z -= .06) L.push([Math.max(0, z), Math.min(deckY(x, Math.max(0, z)), g + .03)]); L.w = w; L.g = g; FETTE.set(k, L); return L;
};
// quanto un punto p, grosso r, sta dentro lo scafo (metri, 0 se non lo tocca); n: da che parte se ne esce. Vicino al bordo si esce verso l'alto, scavalcandolo
export function dentroScafo(p, r, n) {
  const E = BD.pieno.x; if (p.x < E[0] - r || p.x > E[1]) return 0; const z = Math.abs(p.z), y = p.y, L = fetta(p.x), s = p.z < 0 ? -1 : 1; if (y > L.g + .20 || z > L.w + .20) return 0; let din = false, d = 9, cz = 0, cy = 0;
  for (let i = 0; i < L.length; i++) { const A = L[i], B = L[(i + 1) % L.length]; if ((A[1] > y) !== (B[1] > y) && z < (B[0] - A[0]) * (y - A[1]) / (B[1] - A[1]) + A[0]) din = !din; if (i === L.length - 1) continue; const u = clamp(((z - A[0]) * (B[0] - A[0]) + (y - A[1]) * (B[1] - A[1])) / ((B[0] - A[0]) ** 2 + (B[1] - A[1]) ** 2 || 1), 0, 1), a = A[0] + (B[0] - A[0]) * u, b = A[1] + (B[1] - A[1]) * u, q = Math.hypot(z - a, y - b); if (q < d) { d = q; cz = a; cy = b; } }
  const giu = din ? r + d : r - d; if (giu <= 0) return 0; const v = din ? -1 : 1, l = Math.max(d, 1e-4); n.set(0, v * (y - cy) / l, s * v * (z - cz) / l); const su = clamp(1 - Math.hypot(z - L.w + .02, y - L.g + .03) / .16, 0, 1); if (su > 0) { n.y += 1.6 * su; n.normalize(); } return giu;
}
// Scostamenti di una persona dallo scafo e dal boma: si misura dove sono finiti gli arti nell'ultima posa disegnata e si sposta il bersaglio di quella dopo. Piano a tornare, svelti a uscire
const PARTI = ['fL', 'fR', 'kL', 'kR', 'hL', 'hR', 'hip', 'capo'], nn = V(), pp = V();
export class Fuori {
  constructor() { this.o = {}; this.vuole = {}; for (const k of PARTI) { this.o[k] = V(); this.vuole[k] = V(); } }
  via() { for (const k of PARTI) this.o[k].set(0, 0, 0); }
  // K: il velista appena disegnato. boma: [a, b] o null
  misura(K, dt, boma) {
    const B = K.d.bones, U = this.vuole, piu = (k, d, q) => U[k].addScaledVector(nn, d * q); for (const k of PARTI) U[k].set(0, 0, 0);
    for (const n of ['L', 'R']) {
      const g = K.knees[n], c = pp.copy(B['foot' + n][0]).applyMatrix4(K.M('foot' + n)).clone(), t = pp.copy(B['toe' + n][0]).applyMatrix4(K.M('toe' + n)).clone(), a = pp.copy(B['thigh' + n][0]).applyMatrix4(K.M('thigh' + n)).clone(), su = BD.mare.sopra(a), dentro = (p, r) => { let d = dentroScafo(p, r, nn); if (d && su && nn.y < .3) { nn.set(0, 1, 0); d = deckY(p.x, Math.min(Math.abs(p.z), BD.mare.salta.zd)) + r - p.y; } return d; }; let m = 0, d; // su: il corpo e' dalla parte della coperta, e la gamba ne esce di li', mai dal fondo
      for (const u of [0, .55, 1.25]) if ((d = dentro(pp.copy(c).lerp(t, u), .036)) > m) { m = d; U['f' + n].copy(nn).multiplyScalar(d); } for (const u of [.12, .32, .52, .72, .90]) if ((d = dentro(pp.copy(g).lerp(c, u), .046)) > .004) { if (d * u > m) { m = d * u; U['f' + n].copy(nn).multiplyScalar(d); } if (d * (1 - u) > U['k' + n].length()) U['k' + n].copy(nn).multiplyScalar(d); }
      for (const u of [.45, .72, .95]) if ((d = dentro(pp.copy(a).lerp(g, u), .062)) > U['k' + n].length()) U['k' + n].copy(nn).multiplyScalar(d); const h = K.hands[n], e = K.elbows[n]; if ((d = Math.max(dentroScafo(h, .03, nn))) > .012) piu('h' + n, d, 1); else if ((d = dentroScafo(pp.copy(e).lerp(h, .55), .034, nn)) > .012) piu('h' + n, d, 1);
    }
    let d = dentroScafo(pp.copy(K.hc).applyMatrix4(K.M('hips')), .10, nn); if (d) piu('hip', d, 1); const testa = pp.copy(B.head[0]).add(CAPO).applyMatrix4(K.M('head')).clone(), petto = pp.copy(B.neck[0]).applyMatrix4(K.M('neck')).clone(), bacino = pp.copy(K.hc).applyMatrix4(K.M('hips')).clone(); if ((d = dentroScafo(testa, .12, nn))) piu('capo', d, 1); else if ((d = dentroScafo(petto, .13, nn))) piu('capo', d, 1);
    if (boma) for (const [p, q, r, k] of [[testa, testa, .15, 'capo'], [petto, bacino, .15, 'capo'], [bacino, bacino, .13, 'hip']]) { vicini(p, q, boma[0], boma[1]); const l = P.distanceTo(Q); if (l < r + .04) { nn.subVectors(P, Q).divideScalar(l || 1); piu(k, r + .04 - l, k === 'hip' ? 1 : .8); } }
    for (const k of PARTI) { const o = this.o[k], v = U[k], l = v.length(); if (l > .006) o.addScaledVector(v, Math.min(1, dt * 24) * Math.min(1, 2.6 * dt / Math.max(1e-4, l * Math.min(1, dt * 24)))); else o.multiplyScalar(Math.exp(-dt * 2.2)); o.clampLength(0, .30); }
  }
}
