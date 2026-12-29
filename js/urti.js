// Urti fra barche, con boe e barca comitato. Solo fisica: impulsi fra corpi rigidi, energia che diventa danno, alberi contro vele.
// Vale per due barche qualsiasi: chi la chiama decide quali. In rete la calcola una sola macchina.
import { S29 } from './barche/29er.js';
import { clamp, lerp, smooth, wrap } from './wind.js';
// Contorno, masse, quote e vele di ogni barca vengono dalla sua scheda (js/barche/, scheda.urti)
const D = Math.PI / 180, K = { e: .12, mu: .28 }, corpo = b => (b.scheda || S29).urti; // l'arbitro della rete conosce solo dove sta una barca (js/rete/arbitro.js): senza scheda e' un 29er

// poligono in pianta (mondo) dello scafo come sta adesso, sbandato o coricato
export function sagoma(b, o) {
  const { contorno: SAG, zb: ZB, zf: ZF } = corpo(b), NS = SAG.length, s = Math.sin(b.psi), c = Math.cos(b.psi), cp = Math.cos(b.phi), sp = Math.sin(b.phi); o = o || new Float64Array(NS * 4);
  for (let i = 0; i < NS; i++) { const [x, h] = SAG[i], a = h * cp + ZB * sp, d = -h * cp + ZB * sp, f = ZF * sp, hi = Math.max(a, d, f), lo = Math.min(a, d, f), j = 2 * NS - 1 - i; o[i * 2] = b.x + x * s + hi * c; o[i * 2 + 1] = b.y + x * c - hi * s; o[j * 2] = b.x + x * s + lo * c; o[j * 2 + 1] = b.y + x * c - lo * s; }
  return o;
}
const lati = b => corpo(b).contorno.length * 2, PA = new Float64Array(96), PB = new Float64Array(96); // al massimo ventiquattro punti per fianco
// punto dell'attrezzatura (assi barca, quota z) nel mondo: [x, y, quota]
export function punto(b, x, y, z, o = [0, 0, 0]) { const cp = Math.cos(b.phi), sp = Math.sin(b.phi), s = Math.sin(b.psi), c = Math.cos(b.psi), l = y * cp + z * sp; o[0] = b.x + x * s + l * c; o[1] = b.y + x * c - l * s; o[2] = z * cp - y * sp; return o; }
const locale = (b, X, Y) => { const s = Math.sin(b.psi), c = Math.cos(b.psi), dx = X - b.x, dy = Y - b.y; return [dx * s + dy * c, dx * c - dy * s]; };
const CON = [1.05, 1.55]; // l'acqua che si muove insieme allo scafo, avanti e di lato, se la scheda non lo dice: in un urto conta come massa [s]
const massa = b => { const P = b.scheda, A = P.acquaCon || CON, m = P.mBoat + P.mMan * (b.abH + b.abC) + b.dn.acqua; return { mx: m * A[0], my: m * A[1], I: P.urti.I[0] + b.dn.acqua * P.urti.I[1], r: P.urti.roll }; };
// quanto cede la barca a un impulso unitario lungo n applicato in r (vettore dal baricentro). h: quota sopra il centro di rollio, 0 = niente rollio
const cede = (b, m, nx, ny, rx, ry, h = 0) => { const s = Math.sin(b.psi), c = Math.cos(b.psi), a = nx * s + ny * c, d = nx * c - ny * s, t = ry * nx - rx * ny; return a * a / m.mx + d * d / m.my + t * t / m.I + d * d * h * h / m.r; };
const spingi = (b, m, jx, jy, rx, ry, h) => { const s = Math.sin(b.psi), c = Math.cos(b.psi), d = jx * c - jy * s; b.u += (jx * s + jy * c) / m.mx; b.v += d / m.my; b.r += (ry * jx - rx * jy) / m.I; b.p += d * h / m.r; };
const vel = (b, rx, ry, h = 0) => { const s = Math.sin(b.psi), c = Math.cos(b.psi), cp = Math.cos(b.phi), l = b.v * cp + b.p * h; return [b.u * s + l * c + b.r * ry, b.u * c - l * s - b.r * rx]; };

const velFondo = (b, rx, ry) => { const v = vel(b, rx, ry); v[0] += b.w.cx || 0; v[1] += b.w.cy || 0; return v; }; // vista da chi sta fermo sul fondo, come una boa: dove l'acqua corre anche una barca ferma le va addosso

// separazione fra due poligoni convessi: asse di minima compenetrazione, normale da B verso A
const M = { d: 0, nx: 0, ny: 0, x: 0, y: 0 };
function tocca(A, na, B, nb, ax, ay, bx, by) {
  let best = 1e9, nx = 0, ny = 0; for (let p = 0; p < 2; p++) { const Q = p ? B : A, n = p ? nb : na; for (let i = 0; i < n; i++) { const k = (i + 1) % n; let ex = Q[k * 2 + 1] - Q[i * 2 + 1], ey = -(Q[k * 2] - Q[i * 2]); const l = Math.hypot(ex, ey); if (l < 1e-5) continue; ex /= l; ey /= l; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let q = 0; q < na; q++) { const v = A[q * 2] * ex + A[q * 2 + 1] * ey; if (v < a0) a0 = v; if (v > a1) a1 = v; } for (let q = 0; q < nb; q++) { const v = B[q * 2] * ex + B[q * 2 + 1] * ey; if (v < b0) b0 = v; if (v > b1) b1 = v; } const o = Math.min(a1 - b0, b1 - a0); if (o <= 0) return false; if (o < best) { best = o; const s = (ax - bx) * ex + (ay - by) * ey >= 0 ? 1 : -1; nx = ex * s; ny = ey * s; } } }
  // punto di contatto: i vertici dell'uno dentro l'altro
  let X = 0, Y = 0, n = 0; for (let p = 0; p < 2; p++) { const Q = p ? B : A, nq = p ? nb : na, R = p ? A : B, nr = p ? na : nb; for (let i = 0; i < nq; i++) if (dentro(Q[i * 2], Q[i * 2 + 1], R, nr)) { X += Q[i * 2]; Y += Q[i * 2 + 1]; n++; } }
  if (!n) { let ma = 1e9, ia = 0, mb = -1e9, ib = 0; for (let i = 0; i < na; i++) { const v = A[i * 2] * nx + A[i * 2 + 1] * ny; if (v < ma) { ma = v; ia = i; } } for (let i = 0; i < nb; i++) { const v = B[i * 2] * nx + B[i * 2 + 1] * ny; if (v > mb) { mb = v; ib = i; } } X = A[ia * 2] + B[ib * 2]; Y = A[ia * 2 + 1] + B[ib * 2 + 1]; n = 2; }
  M.d = best; M.nx = nx; M.ny = ny; M.x = X / n; M.y = Y / n; return true;
}
// quanti metri mancano perche' i due scafi si tocchino; negativo: si stanno toccando. La usa l'arbitro della rete per controllare chi dice di aver visto un urto
export function distanza(a, b) { sagoma(a, PA); sagoma(b, PB); const na = lati(a), nb = lati(b); let m = -1e9; for (const Q of [PA, PB]) for (let i = 0, n = Q === PA ? na : nb; i < n; i++) { const k = (i + 1) % n; let ex = Q[k * 2 + 1] - Q[i * 2 + 1], ey = -(Q[k * 2] - Q[i * 2]); const l = Math.hypot(ex, ey); if (l < 1e-5) continue; ex /= l; ey /= l; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let q = 0; q < na; q++) { const v = PA[q * 2] * ex + PA[q * 2 + 1] * ey; if (v < a0) a0 = v; if (v > a1) a1 = v; } for (let q = 0; q < nb; q++) { const w = PB[q * 2] * ex + PB[q * 2 + 1] * ey; if (w < b0) b0 = w; if (w > b1) b1 = w; } m = Math.max(m, b0 - a1, a0 - b1); } return m; }
export function dentro(x, y, R, n) { let s = 0; for (let i = 0; i < n; i++) { const k = (i + 1) % n, c = (R[k * 2] - R[i * 2]) * (y - R[i * 2 + 1]) - (R[k * 2 + 1] - R[i * 2 + 1]) * (x - R[i * 2]); if (Math.abs(c) < 1e-9) continue; if (!s) s = Math.sign(c); else if (Math.sign(c) !== s) return false; } return true; }

// stato di una coppia che resta fra un passo e l'altro (da che parte della vela sta l'albero dell'altro)
export const coppia = () => ({ lati: {}, t: -9, tocco: 0, E: 0 });
const ev = (b, e) => b.ev.push(e);

// Un passo di contatto fra A e B. Torna true se si toccano gli scafi o gli alberi
export function urto(A, B, dt, C) {
  const dx = A.x - B.x, dy = A.y - B.y, d2 = dx * dx + dy * dy; if (d2 > 14 * 14) { C.lati = {}; C.passa = null; return false; } let t = false; const mA = massa(A), mB = massa(B);
  if (d2 < 7.5 * 7.5) { sagoma(A, PA); sagoma(B, PB); if (tocca(PA, lati(A), PB, lati(B), A.x, A.y, B.x, B.y)) { t = true; scafi(A, B, mA, mB, M.x, M.y, M.nx, M.ny, M.d, C); } palo(A, B, mA, mB, PB, C, dt); palo(B, A, mB, mA, PA, C, dt); sopra(A, B, mA, mB, PA, dt, C, 'ab'); sopra(B, A, mB, mA, PB, dt, C, 'ba'); }
  if (A.mode === 'sail' && B.mode === 'sail') { if (alberi(A, B, mA, mB, C)) t = true; vele(A, B, mA, mB, dt, C, 'ab'); vele(B, A, mB, mA, dt, C, 'ba'); }
  if (t) { C.tocco = 0; C.lega = (C.lega || 0) + dt; } else if ((C.tocco += dt) > .9) C.lega = 0;
  if (C.lega > APPOGGIO && C.n && A.mode === 'sail' && B.mode === 'sail') viaMani(A, B, mA, mB, dt, C); return t;
}
// Appoggiati da piu' di un secondo: i due equipaggi si spingono via con le mani, finche' arrivano a toccarsi. Senza, chi preme contro l'altro ci resta attaccato anche un minuto
const APPOGGIO = 1.1;
function viaMani(A, B, mA, mB, dt, C) {
  const F = 85 * (A.abH + A.abC + B.abH + B.abC) * dt, [nx, ny] = C.n, p = punto(A, C.p[0], C.p[1], 0); spingi(A, mA, nx * F, ny * F, p[0] - A.x, p[1] - A.y, 0); spingi(B, mB, -nx * F, -ny * F, p[0] - B.x, p[1] - B.y, 0);
}
function scafi(A, B, mA, mB, X, Y, nx, ny, d, C) {
  const ax = X - A.x, ay = Y - A.y, bx = X - B.x, by = Y - B.y, h = .32, va = vel(A, ax, ay, h), vb = vel(B, bx, by, h), rx = va[0] - vb[0], ry = va[1] - vb[1], vn = rx * nx + ry * ny, ca = cede(A, mA, nx, ny, ax, ay, h), cb = cede(B, mB, nx, ny, bx, by, h), S = ca + cb;
  if (vn < 0) {
    const j = -(1 + K.e) * vn / S; spingi(A, mA, nx * j, ny * j, ax, ay, h); spingi(B, mB, -nx * j, -ny * j, bx, by, h); const tx = rx - vn * nx, ty = ry - vn * ny, vt = Math.hypot(tx, ty); // attrito fra le falchette
    if (vt > .05) { const ux = -tx / vt, uy = -ty / vt, jt = Math.min((C.lega > APPOGGIO ? .3 : 1) * K.mu * j, vt / (cede(A, mA, ux, uy, ax, ay) + cede(B, mB, ux, uy, bx, by))); spingi(A, mA, ux * jt, uy * jt, ax, ay, 0); spingi(B, mB, -ux * jt, -uy * jt, bx, by, 0); }
    const E = .5 * vn * vn / S * (1 - K.e * K.e) + .12 * Math.min(4, vt) * j * .2; if (E > 3) { const la = locale(A, X, Y), lb = locale(B, X, Y); danno(A, B, la, lb, nx, ny, E, vn); C.E = Math.max(C.E, E); C.t = 0; } }
  C.n = [nx, ny]; C.p = locale(A, X, Y); const c = Math.min(.05, d * .35) / S; A.x += nx * c * ca; A.y += ny * c * ca; B.x -= nx * c * cb; B.y -= ny * c * cb; // le due barche non possono stare una dentro l'altra
}
// chi si fa male: la prua e' spigolosa e robusta, il fianco e' un pannello largo e sottile
function danno(A, B, la, lb, nx, ny, E, vn) {
  const prua = (b, l) => l[0] > b.scheda.urti.prua, spigolo = (b, l) => l[0] < b.scheda.urti.spigolo[0] && Math.abs(l[1]) > b.scheda.urti.spigolo[1], pa = prua(A, la), pb = prua(B, lb); let ka = .22, kb = .22; if (pa && !pb) { ka = .20; kb = .80; } else if (pb && !pa) { ka = .80; kb = .20; } else if (pa && pb) ka = kb = .5; else if (spigolo(A, la)) kb = .5; else if (spigolo(B, lb)) ka = .5;
  const n = (b, s) => { const S = Math.sin(b.psi), c = Math.cos(b.psi); return [(nx * S + ny * c) * s, (nx * c - ny * S) * s]; }, na = n(A, 1), nb = n(B, -1); // normali che entrano nello scafo
  A.dn.colpo(la[0], la[1], na[0], na[1], E * ka, false, A.ev); B.dn.colpo(lb[0], lb[1], nb[0], nb[1], E * kb, false, B.ev); ev(A, ['urto', E, -vn, la[0], la[1]]); ev(B, ['urto', E, -vn, lb[0], lb[1]]);
  for (const [b, l, k, o] of [[A, la, ka, pb], [B, lb, kb, pa]]) if (b.dn.on && l[0] < b.scheda.urti.specchio[0] && Math.abs(l[1]) < b.scheda.urti.specchio[1] && E * k > 130 && o) b.dn.spezza('timone', b.ev); // prua nello specchio di poppa: la pala non regge
}
// il palo del gennaker, quando e' fuori, e' una lancia di carbonio
function palo(A, B, mA, mB, Q, C, dt) {
  const P = A.scheda; if (!P.gennaker || A.dn.palo || A.mode !== 'sail') return; const tip = P.urti.palo + (P.poleX - P.urti.palo) * smooth(0, .2, A.hoist), s = Math.sin(A.psi), c = Math.cos(A.psi), X = A.x + s * tip, Y = A.y + c * tip; if (!dentro(X, Y, Q, lati(B))) return;
  const ax = X - A.x, ay = Y - A.y, bx = X - B.x, by = Y - B.y, va = vel(A, ax, ay), vb = vel(B, bx, by), rx = va[0] - vb[0], ry = va[1] - vb[1], vn = -(rx * s + ry * c), lat = Math.abs(rx * c - ry * s), S = cede(A, mA, -s, -c, ax, ay) + cede(B, mB, -s, -c, bx, by); if (vn >= 0) return;
  const j = Math.min(-vn / S, 420), E = Math.min(.5 * vn * vn / S, 420 * -vn * .5 + 40); spingi(A, mA, -s * j, -c * j, ax, ay, 0); spingi(B, mB, s * j, c * j, bx, by, .2); if (E < 4) return; const l = locale(B, X, Y), sb = Math.sin(B.psi), cb = Math.cos(B.psi); B.dn.colpo(l[0], l[1], s * sb + c * cb, s * cb - c * sb, E, true, B.ev); ev(A, ['urto', E, -vn, 2.3, 0]); ev(B, ['urto', E, -vn, l[0], l[1]]); C.E = Math.max(C.E, E); C.t = 0;
  if (A.dn.on && (A.hoist > .3 ? E > 70 || lat > 1.4 : E > 240 || lat > 2.6)) { // ritirato sporge appena e regge di piu'
    A.dn.spezza('palo', A.ev); } }
// passare sopra l'albero e le vele di una barca coricata
function sopra(A, B, mA, mB, Q, dt, C, chi) {
  const P = B.scheda; if (Math.abs(B.phi) < 52 * D || A.mode !== 'sail' || B.dn.albero) return; const vA = Math.hypot(A.u, A.v); for (let i = 1; i <= 6; i++) { const p = punto(B, P.alb(i), 0, i); if (p[2] > .7 || !dentro(p[0], p[1], Q, lati(A))) continue; const bx = p[0] - B.x, by = p[1] - B.y, ax = p[0] - A.x, ay = p[1] - A.y, va = vel(A, ax, ay), vb = vel(B, bx, by), rx = va[0] - vb[0], ry = va[1] - vb[1], v = Math.hypot(rx, ry); if (v < .1) continue; const f = Math.min(900, 380 * v) * dt; spingi(A, mA, -rx / v * f, -ry / v * f, ax, ay, 0); spingi(B, mB, rx / v * f * .6, ry / v * f * .6, bx, by, 0); if (v > .8) { B.dn.strappa('main', clamp(Math.round((i - 1.3) / 1.25), 0, 3), v * 1.3 * dt, 'prua', B.ev); if (i < 4) B.dn.strappa('jib', i < 2 ? 0 : 1, v * .8 * dt, 'prua', B.ev); } if (C.passa !== chi) { C.passa = chi; ev(A, ['urto', 60, v, 1.5, 0]); ev(B, ['urto', 60, v, 0, 0]); } } }
// albero contro albero. Se la botta e' forte ne cede uno, se e' fortissima tutti e due
const ROMPE = 130; // joule
function alberi(A, B, mA, mB, C) {
  let hit = false; if (A.dn.albero || B.dn.albero) return hit; for (const z of A.scheda.urti.alberi) { const a = punto(A, A.scheda.alb(z), 0, z), zb = clamp(a[2] / Math.max(.3, Math.cos(B.phi)), .3, B.scheda.urti.cima), b = punto(B, B.scheda.alb(zb), 0, zb); if (Math.abs(a[2] - b[2]) > .3) continue; let nx = a[0] - b[0], ny = a[1] - b[1]; const d = Math.hypot(nx, ny); if (d > .13 || d < 1e-4) continue; nx /= d; ny /= d; const ax = a[0] - A.x, ay = a[1] - A.y, bx = b[0] - B.x, by = b[1] - B.y, h = a[2], va = vel(A, ax, ay, h), vb = vel(B, bx, by, h), vn = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * ny, S = cede(A, mA, nx, ny, ax, ay, h) + cede(B, mB, nx, ny, bx, by, h); hit = true; const c = (.13 - d) * .4 / S, k = b => { const q = nx * Math.cos(b.psi) - ny * Math.sin(b.psi); return q * h / b.scheda.urti.roll * c; }; A.phi += k(A); B.phi -= k(B); if (vn < 0) { const j = -1.2 * vn / S; spingi(A, mA, nx * j, ny * j, ax, ay, h); spingi(B, mB, -nx * j, -ny * j, bx, by, h); const E = .5 * vn * vn / S; if (E > 2) { ev(A, ['alberi', E]); ev(B, ['alberi', E]); C.t = 0; } if (E > ROMPE) for (const b of E > ROMPE * 2 ? [A, B] : [A.dn.forza < B.dn.forza ? A : B]) b.dn.spezza('albero', b.ev); } break; }
  return hit; }
// appena il film si buca il taglio e' gia' di una spanna
// l'albero di A contro le vele di B: la vela si appoggia, frena, e se si striscia forte si strappa. Vicino alle crocette e' peggio
const STR = b => { const P = b.scheda, K = b.K, o = [], sg = Math.sign(b.boom) || 1; for (let i = 0; i < K.nm; i++) { const s = P.main[i], a = b.boom + sg * b.twist * s.f; o.push(['main', i, s.z, P.alb(s.z), 0, P.alb(s.z) - s.c * Math.cos(a), s.c * Math.sin(a)]); } for (let i = 0; i < K.nj; i++) { const s = P.jib[i], a = b.jibA; o.push(['jib', i, s.z, P.str(s.z), 0, P.str(s.z) - s.c * Math.cos(a), s.c * Math.sin(a)]); } if (b.hoist > .7) for (let i = 0; i < K.ng; i++) { const s = P.gen[i], a = b.genA * b.genSide; o.push(['gen', i, s.z, P.gx(s.z), 0, P.gx(s.z) - s.c * .9 * Math.cos(a), s.c * .9 * Math.sin(a)]); } return o; };
function vele(A, B, mA, mB, dt, C, chi) {
  if (A.dn.albero || B.dn.albero) return; const P = A.scheda;
  for (const [k, i, z, x0, y0, x1, y1] of STR(B)) { const id = chi + k + i; const gia = B.dn.strappo(k, i); if (gia >= 1) { delete C.lati[id]; continue; } const p = punto(B, x0, y0, z), q = punto(B, x1, y1, z), H = (p[2] + q[2]) / 2, za = H / Math.max(.3, Math.cos(A.phi)); if (za < .4 || za > P.urti.vele) { delete C.lati[id]; continue; } const m = punto(A, P.alb(za), 0, za), ex = q[0] - p[0], ey = q[1] - p[1], L = Math.hypot(ex, ey) || 1, tx = ex / L, ty = ey / L, wx = m[0] - p[0], wy = m[1] - p[1], t = (wx * tx + wy * ty) / L, s = wx * ty - wy * tx; // s: da che lato della vela sta l'albero
    if (t < .04 || t > 1.02 || Math.abs(s) > 1.4) { delete C.lati[id]; continue; } const l = C.lati[id]; if (l === undefined) { C.lati[id] = Math.sign(s) || 1; continue; } const d = -s * l + .05; if (d <= 0) continue; // d: quanto l'albero ha spinto dentro la vela
    if (d > .75) { B.dn.strappa(k, i, 1, 'albero', B.ev); delete C.lati[id]; continue; } const nx = ty * l, ny = -tx * l, ax = m[0] - A.x, ay = m[1] - A.y, bx = m[0] - B.x, by = m[1] - B.y, f = Math.min(520, 700 * d) * dt; spingi(A, mA, nx * f, ny * f, ax, ay, H); spingi(B, mB, -nx * f, -ny * f, bx, by, H); const va = vel(A, ax, ay, H), vb = vel(B, bx, by, H), sl = Math.abs((va[0] - vb[0]) * tx + (va[1] - vb[1]) * ty), sp = 1 + 1.6 * smooth(.7, .2, Math.abs(za - 3.1)), dq = (Math.max(0, sl - .25) * .95 * smooth(0, .12, d) + Math.max(0, d - .16) * 2.6) * sp * dt; if (dq > 0) B.dn.strappa(k, i, gia === 0 ? .10 + dq : dq, 'albero', B.ev); if (!(C.vela > 0)) { ev(A, ['velacontro', k]); ev(B, ['velacontro', k]); } C.vela = .6; C.t = 0; } C.vela = Math.max(0, (C.vela || 0) - dt); }

// boe gonfiabili (cedono) e barca comitato (non cede). Torna cosa si e' toccato. S: dove stanno le boe, uno per tutti; C: da quanto tempo questa barca non le tocca; q: con tante barche ognuna fa avanzare il moto delle boe solo per la sua parte
export function ostacoli(b, race, dt, S, C = S, q0 = 1) {
  const Q = sagoma(b, PA), NP = lati(b), out = []; for (const [id, q, r] of race.segni || [['bolina', race.windMark, .78], ['poppa', race.leeMark, .78], ['pin', race.pin, .42]]) { const o = S[id] || (S[id] = { x: 0, y: 0, vx: 0, vy: 0, t: 9 }), c = C === S ? o : C[id] || (C[id] = { t: 9 }), h = dt * q0; c.t += dt; o.vx += (-o.x * 2.2 - o.vx * 1.4) * h; o.vy += (-o.y * 2.2 - o.vy * 1.4) * h; o.x += o.vx * h; o.y += o.vy * h; const X = q[0] + o.x, Y = q[1] + o.y; if (Math.hypot(b.x - X, b.y - Y) > 5) continue; let best = 1e9, px = 0, py = 0; const din = dentro(X, Y, Q, NP); for (let i = 0; i < NP; i++) { const k = (i + 1) % NP, ax = Q[i * 2], ay = Q[i * 2 + 1], ex = Q[k * 2] - ax, ey = Q[k * 2 + 1] - ay, t = clamp(((X - ax) * ex + (Y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1), cx = ax + ex * t, cy = ay + ey * t, d = Math.hypot(X - cx, Y - cy); if (d < best) { best = d; px = cx; py = cy; } } const pen = din ? r + best : r - best; if (pen <= 0) continue; let nx = X - px, ny = Y - py; const l = Math.hypot(nx, ny) || 1; nx /= din ? -l : l; ny /= din ? -l : l; o.x += nx * pen * .6; o.y += ny * pen * .6; const m = massa(b), rx = px - b.x, ry = py - b.y, v = velFondo(b, rx, ry), vn = v[0] * nx + v[1] * ny; o.vx += nx * Math.max(0, vn) * .8; o.vy += ny * Math.max(0, vn) * .8; const f = Math.min(260, 420 * pen) * dt; spingi(b, m, -nx * f, -ny * f, rx, ry, 0); if (c.t > 4) out.push(id); c.t = 0; }
  // comitato: un rettangolo fermo lungo la linea del vento. Qualche percorso ne ha due, uno alla partenza e uno all'arrivo (js/percorsi.js)
  const K = race.comitati, n = K ? K.length : 1; for (let k = 0; k < n; k++) { const che = k ? 'com2' : 'com', [cx, cy] = K ? K[k] : race.com; if (Math.hypot(b.x - cx, b.y - cy) < 8) { const ux = race.up[0], uy = race.up[1], rx = race.rt[0], ry = race.rt[1], R = []; for (const [a, h] of [[4.2, .1], [2.8, .95], [1.4, 1.25], [-3.7, 1.25], [-3.7, -1.25], [1.4, -1.25], [2.8, -.95], [4.2, -.1]]) R.push(cx + ux * a + rx * h, cy + uy * a + ry * h); if (tocca(Q, NP, R, 8, b.x, b.y, cx, cy)) { const m = massa(b), px = M.x - b.x, py = M.y - b.y, v = velFondo(b, px, py), vn = v[0] * M.nx + v[1] * M.ny, S0 = cede(b, m, M.nx, M.ny, px, py, .32); b.x += M.nx * M.d * .4; b.y += M.ny * M.d * .4; if (vn < 0) { const j = -1.12 * vn / S0; spingi(b, m, M.nx * j, M.ny * j, px, py, .32); const E = .5 * vn * vn / S0; if (E > 3) { const l = locale(b, M.x, M.y), s = Math.sin(b.psi), c = Math.cos(b.psi); b.dn.colpo(l[0], l[1], M.nx * s + M.ny * c, M.nx * c - M.ny * s, E * .7, false, b.ev); ev(b, ['urto', E, -vn, l[0], l[1]]); } } if (!((C[che] = C[che] || { t: 9 }).t < 4)) out.push('comitato'); C[che].t = 0; } } if (C[che]) C[che].t += dt; } return out; }

// --- precedenze ------------------------------------------------------------------
// chi deve stare alla larga: 1 = A, -1 = B. Regole 10-13 e 21 del regolamento di regata, in quest'ordine
export function precedenza(A, B, o = {}) {
  if (o.penA !== o.penB) return { chi: o.penA ? 1 : -1, id: 'penalita' }; const inv = b => Math.abs(b.TWA) < 34 * D && Math.abs(b.r) > .22; if (inv(A) !== inv(B)) return { chi: inv(A) ? 1 : -1, id: 'virata' };
  if (A.windSide !== B.windSide) return { chi: A.windSide < 0 ? 1 : -1, id: 'mure' }; const la = locale(B, A.x, A.y), lb = locale(A, B.x, B.y); if (la[0] < -4.3) return { chi: 1, id: 'dietro' }; if (lb[0] < -4.3) return { chi: -1, id: 'dietro' }; return { chi: la[1] * B.windSide > 0 ? 1 : -1, id: 'sopravvento' }; }
// fra quanto e a che distanza minima si passa, se nessuno cambia rotta
export function incrocio(A, B) { const w = b => { const s = Math.sin(b.psi), c = Math.cos(b.psi), l = b.v * Math.cos(b.phi); return [b.u * s + l * c, b.u * c - l * s]; }, a = w(A), b = w(B), dx = B.x - A.x, dy = B.y - A.y, vx = b[0] - a[0], vy = b[1] - a[1], v2 = vx * vx + vy * vy, t = v2 < .04 ? 0 : clamp(-(dx * vx + dy * vy) / v2, 0, 30); return { t, d: Math.hypot(dx + vx * t, dy + vy * t), dist: Math.hypot(dx, dy) }; }
