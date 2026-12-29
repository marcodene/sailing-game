// Chi ha perso i piedi al trapezio ed e' ancora agganciato. Tre punti nel mondo, anche spalle e piedi, legati fra loro come un corpo e al filo che parte dall'albero: volano, picchiano sullo scafo, strisciano nell'acqua.
// Che cosa succede non e' scritto: il filo tira la barca dalla cima dell'albero, l'acqua tira lui, e quando la barca si raddrizza il filo lo ripesca. Nessun codice grafico, niente a caso.
import { clamp, lerp, smooth, KN } from './wind.js';
import { PEZZI, NP, spinge, LEVA } from './corpi.js';
const G = 9.81, S0 = { h: 0, sx: 0, sy: 0 }, R3 = [.16, .19, .08]; // raggio di anche, spalle con testa e braccia, gambe. I chili di ognuno: b.K.corpo (js/scheda.js)
const BUSTO = .50, GAMBE = .80, PIEGA = .72, MANIGLIA = .50, BRACCIO = .60; // anche-spalle, anche-piedi, quanto poco possono stare vicine le spalle ai piedi; la maniglia sul filo e quanto ci arriva il braccio
// dove sta ogni pezzo del corpo fra i tre punti: quanto pesano anche, spalle, piedi
const LEGA = [[.28, 0, .72], [.72, 0, .28], [.80, .20, 0], [.24, .76, 0], [-.72, 1.72, 0]];
// Quanto regge chi e' trascinato (stima, attorno alle prove di docs/FONTI.md). F: newton che mettono le braccia: se l'acqua tira di piu' non si risale, con mezzo corpo dentro succede attorno ai 4 nodi; vTesta: sopra questa velocita' la faccia va sotto; fiato: secondi con la faccia sotto prima di sganciarsi; molle: secondi di filo in bando nell'acqua prima che l'anello scappi dal gancio
export const TRAINO = { vTesta: 2.0, fiato: 4.5, molle: 1.1, F: 260, filo: 12000, smorza: 500 };
const _F = new Float64Array(9), _f = [0, 0, 0], _x0 = new Float64Array(9), _b = [0, 0, 0];

// dalla barca al mondo e ritorno: a avanti e l a dritta in orizzontale, h sopra l'origine della barca; y e z sono quelli della barca sbandata
export const alMondo = (b, x, y, z, o = [0, 0, 0]) => { const c = Math.cos(b.phi), s = Math.sin(b.phi), l = y * c + z * s, h = z * c - y * s, a = x - h * b.pitch, sp = Math.sin(b.psi), cp = Math.cos(b.psi); o[0] = b.x + a * sp + l * cp; o[1] = b.y + a * cp - l * sp; o[2] = b.heave + h + x * b.pitch; return o; };
export const allaBarca = (b, X, Y, Z, o = [0, 0, 0]) => { const dx = X - b.x, dy = Y - b.y, sp = Math.sin(b.psi), cp = Math.cos(b.psi), a = dx * sp + dy * cp, l = dx * cp - dy * sp, h = Z - b.heave - a * b.pitch, c = Math.cos(b.phi), s = Math.sin(b.phi); o[0] = a + h * b.pitch; o[1] = l * c - h * s; o[2] = l * s + h * c; return o; };
// una forza (assi barca orizzontali, in su) data alla barca in un punto a, l, h
const daiBarca = (Q, a, l, h, X, Y, Z) => { Q.X += X; Q.Y += Y; Q.Z += Z; Q.N += a * Y - l * X; Q.K += Y * h - Z * l; Q.M += Z * a - X * h; Q.si = true; };

// si perdono i piedi. x, y, z: anche nella barca; posa: quella di corpi.js (angoli di gambe, bacino, petto); s: lato; N: chi e' (FILO, js/corpi.js)
export function perdePiedi(b, x, posa, s, N) {
  const D = Math.PI / 180, cd = clamp(b[N.cede], -LEVA * .95, LEVA * .95), fuori = Math.sqrt(LEVA * LEVA - cd * cd) * Math.cos(posa.al * D), g = posa.z - LEVA * Math.sin(posa.al * D), y = posa.WB + fuori, z = posa.z, ap = posa.ap * D, ac = posa.ac * D, k = clamp(cd / LEVA, -1, 1), q = Math.sqrt(1 - k * k), ys = y + (.18 * Math.cos(ap) + .32 * Math.cos(ac)) * q, xs = x - cd - (.18 * Math.cos(ap) + .32 * Math.cos(ac)) * k, zs = z + .18 * Math.sin(ap) + .32 * Math.sin(ac);
  const p = new Float64Array(9), v = new Float64Array(9), L = [[x - cd, y, z], [xs, ys, zs], [x, posa.WB + .04, g + .06]], sp = Math.sin(b.psi), cp = Math.cos(b.psi), w = [0, 0, 0];
  L.forEach(([bx, by, bz], i) => { alMondo(b, bx, s * by, bz, w); for (let e = 0; e < 3; e++) p[i * 3 + e] = w[e]; const l = (w[0] - b.x) * cp - (w[1] - b.y) * sp, a = (w[0] - b.x) * sp + (w[1] - b.y) * cp, h = w[2] - b.heave, u = b.u - b.r * l - (i < 2 ? b[N.cedeV] * (i ? 1.4 : 1) : 0), t = b.v * Math.cos(b.phi) + b.r * a + b.p * h; v[i * 3] = u * sp + t * cp; v[i * 3 + 1] = u * cp - t * sp; v[i * 3 + 2] = b.heaveV + b.pitchV * a - b.p * l; });
  const c = b[N.cavo] = { st: 'vola', t: 0, q: 0, s, p, v, L: 0, giu: 0, molle: 0, bag: 0, vw: 0, T: 0, tira: 0, avanti: b[N.cede] < 0 }; { const SARTIA = b.scheda.albero.sartia, H = alMondo(b, SARTIA.x, 0, SARTIA.z), h = gancio(p); c.L = Math.hypot(H[0] - h[0], H[1] - h[1], H[2] - h[2]); }
  b[N.ab] = 0; b[N.trap] = 0; b[N.fase] = 'in'; b[N.y] = s * b.scheda.seduto[0]; b.cmd[N.trap] = false; b[N.cede] = b[N.cedeV] = 0; b.bagno[N.k] = 0; b.ev.push([N.piedi, c.avanti ? 'avanti' : 'indietro']); return c;
}
const _g = [0, 0, 0], gancio = p => { for (let e = 0; e < 3; e++) _g[e] = .8 * p[e] + .2 * p[3 + e]; return _g; };

// Dalla rete i posti arrivano a passi di tre centimetri, e un filo che si allunga di tre centimetri tira gia' 360 N: la lunghezza si ricava dal tiro, che arriva anche lui, cosi' la barca vista da un altro computer sente lo stesso tiro
export function misura(b, c, T) { const SARTIA = b.scheda.albero.sartia, H = alMondo(b, SARTIA.x, 0, SARTIA.z, _b), h = gancio(c.p), L = Math.hypot(H[0] - h[0], H[1] - h[1], H[2] - h[2]); c.L = T > 9 ? L - T / TRAINO.filo : Math.max(c.L, L); }
// le velocita' dei tre punti, passo per passo: quando arriva uno stato di un attimo fa si riparte da quelle di allora
export function ricorda(c, passo) { const S = c.storia ||= new Map(); S.set(passo, c.v.slice()); if (S.size > 120) S.delete(S.keys().next().value); }

// Un passo. Q: dove si sommano le forze sulla barca (assi barca). Torna 'su' quando e' di nuovo a bordo, 'via' quando si e' sganciato
export function passoCavo(b, dt, waves, Q, N) {
  const c = b[N.cavo], M3 = b.K.corpo, p = c.p, v = c.v, F = _F.fill(0), { sp, cp, cph, sph } = Q, SARTIA = b.scheda.albero.sartia, FETTE = b.K.fette, I0 = b.scheda.ingombro, n = FETTE.n; c.t += dt; for (let i = 0; i < 3; i++) F[i * 3 + 2] -= M3[i] * G;
  // --- acqua, pezzo per pezzo. lungo: quanto il pezzo e' girato per il lungo rispetto alla corrente
  let bag = 0, At = 0, vw = 0, testa = 0, tx = 0, ty = 0; const eb = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], eg = [p[6] - p[0], p[7] - p[1], p[8] - p[2]];
  for (let i = 0; i < NP; i++) {
    const L = LEGA[i], X = L[0] * p[0] + L[1] * p[3] + L[2] * p[6], Y = L[0] * p[1] + L[1] * p[4] + L[2] * p[7], Z = L[0] * p[2] + L[1] * p[5] + L[2] * p[8]; At += PEZZI[i].A; const a = (X - b.x) * sp + (Y - b.y) * cp, j = clamp(Math.round((a - FETTE.x0) / FETTE.d), 0, n - 1), k = j * 8, fr = waves ? b.mo[j * 4 + 1] : 0, w = waves ? waves.at(X, Y, b.t, S0).h : 0, d = w + .5 * fr - Z + PEZZI[i].r; if (d <= 0) continue;
    // velocita' dell'acqua vista dal pezzo, assi barca
    const vx = L[0] * v[0] + L[1] * v[3] + L[2] * v[6], vy = L[0] * v[1] + L[1] * v[4] + L[2] * v[7], vz = L[0] * v[2] + L[1] * v[5] + L[2] * v[8], wx = b.A[k + 3] - (vx * sp + vy * cp), wy = b.A[k + 4] - (vx * cp - vy * sp), wz = b.A[k + 5] - vz, V = Math.sqrt(wx * wx + wy * wy + wz * wz) + 1e-6, e = i < 2 ? eg : eb, le = Math.sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]) + 1e-6, cs = ((e[0] * sp + e[1] * cp) * wx + (e[0] * cp - e[1] * sp) * wy + e[2] * wz) / le / V;
    const q = spinge(i, d, wx, wy, wz, _f, cs * cs), fa = _f[0], fl = _f[1], fx = fa * sp + fl * cp, fy = fa * cp - fl * sp; bag += q * PEZZI[i].A; tx += fa; ty += fl; if (i === 2 || i === 3) vw = Math.max(vw, Math.sqrt(wx * wx + wy * wy)); if (i === 4) testa = q;
    const I = i === 4 ? [0, 1, 0] : L; for (let h = 0; h < 3; h++) { F[h * 3] += I[h] * fx; F[h * 3 + 1] += I[h] * fy; F[h * 3 + 2] += I[h] * _f[2]; } }
  c.bag = bag / At; c.vw = vw; c.testa = testa; c.tira += (Math.sqrt(tx * tx + ty * ty) - c.tira) * Math.min(1, dt / .25);
  // --- il filo: molto rigido, tira solo quando e' teso. La barca sente lo stesso tiro in cima all'albero
  const H = alMondo(b, SARTIA.x, 0, SARTIA.z, _b), hk = gancio(p), dx = H[0] - hk[0], dy = H[1] - hk[1], dz = H[2] - hk[2], L = Math.sqrt(dx * dx + dy * dy + dz * dz), ux = dx / L, uy = dy / L, uz = dz / L, lh = SARTIA.z * sph, hh = SARTIA.z * cph, ah = SARTIA.x - hh * b.pitch; let T = 0;
  if (L > c.L) { const ub = b.u - b.r * lh - b.pitchV * hh, vb = b.v * cph + b.r * ah + b.p * hh, V = [ub * sp + vb * cp, ub * cp - vb * sp, b.heaveV - b.p * lh], g = [0, 1, 2].map(e => .8 * v[e] + .2 * v[3 + e]), va = (V[0] - g[0]) * ux + (V[1] - g[1]) * uy + (V[2] - g[2]) * uz; T = clamp(TRAINO.filo * (L - c.L) + TRAINO.smorza * va, 0, 4500); for (const [i, k] of [[0, .8], [1, .2]]) { F[i * 3] += T * ux * k; F[i * 3 + 1] += T * uy * k; F[i * 3 + 2] += T * uz * k; } daiBarca(Q, ah, lh, hh, -T * (ux * sp + uy * cp), -T * (ux * cp - uy * sp), -T * uz); } c.T = T;
  // una mano alla maniglia, mezzo metro sopra il gancio: tiene su le spalle, e quel che prende la mano lo toglie al gancio
  if (c.t > .2) { const ex = hk[0] + ux * MANIGLIA - p[3], ey = hk[1] + uy * MANIGLIA - p[4], ez = hk[2] + uz * MANIGLIA - p[5], l = Math.sqrt(ex * ex + ey * ey + ez * ez) + 1e-6; if (l > BRACCIO) { const vr = ((v[3] - v[0]) * ex + (v[4] - v[1]) * ey + (v[5] - v[2]) * ez) / l, f = clamp(2500 * (l - BRACCIO) - 160 * vr, 0, 350), g = [ex / l * f, ey / l * f, ez / l * f]; for (let e = 0; e < 3; e++) { F[3 + e] += .8 * g[e]; F[e] -= .8 * g[e]; } } }
  // --- le braccia: chi e' vicino al bordo, e non corre troppo, si tira su. Da asciutto, quando il filo lo ha ripescato, basta un attimo
  const o = allaBarca(b, p[0], p[1], p[2], _b), s = c.s, xg = clamp(o[0], I0.sale[0], I0.sale[1]), gz = I0.bordo, lato = o[1] * s, lontano = Math.hypot(o[0] - xg, Math.max(0, lato - I0.presa), Math.max(0, .15 - o[2]) * .5), vicino = c.t > .35 && lontano < .85 && lato > -.2 && Math.abs(b.sb) < .75, vr = Math.hypot(v[0] - b.u * sp - b.v * cp, v[1] - b.u * cp + b.v * sp, v[2] - b.heaveV), su = !vicino || vr > 2 ? -.5 : Math.max(-.5, lerp(.75, 0, c.tira / TRAINO.F)); // vr: quanto sta ancora volando rispetto alla barca. Le braccia lo riportano su solo finche' vincono l'acqua che lo tira via
  c.q = clamp(c.q + su * dt, 0, 1);
  if (c.t > .35 && c.tira < TRAINO.F && lontano < 4) { const t = alMondo(b, xg, s * I0.mani, gz + .12, [0, 0, 0]), d = [t[0] - p[0], t[1] - p[1], t[2] - p[2]], l = Math.hypot(...d) + 1e-6, f = (TRAINO.F - .5 * c.tira) * Math.min(1, l * 3), q = [0, 1, 2].map(e => f * d[e] / l - 60 * (v[e] - [b.u * sp + b.v * cp, b.u * cp - b.v * sp, b.heaveV][e]) * (l < .8 ? 1 : .3)); for (let e = 0; e < 3; e++) F[e] += q[e]; daiBarca(Q, xg, s * b.scheda.dentro, gz, -(q[0] * sp + q[1] * cp), -(q[0] * cp - q[1] * sp), -q[2]); }
  // --- il passo: velocita', posizioni, poi le misure del corpo e lo scafo che non si attraversa
  const ali = !!b.scheda.ali; if (ali) { _v0.set(v); _J.fill(0); } _x0.set(p); for (let i = 0; i < 3; i++) for (let e = 0; e < 3; e++) { v[i * 3 + e] += F[i * 3 + e] / M3[i] * dt; p[i * 3 + e] += v[i * 3 + e] * dt; }
  const Vb = [b.u * sp + b.v * cph * cp, b.u * cp - b.v * cph * sp, b.heaveV]; b.x += Vb[0] * dt; b.y += Vb[1] * dt; b.heave += Vb[2] * dt; // lo scafo com'e' alla fine del passo
  for (let g = 0; g < 6; g++) { tiene(M3, p, 0, 1, BUSTO, 0); tiene(M3, p, 0, 2, GAMBE, 0); tiene(M3, p, 1, 2, PIEGA, 1); for (let i = 0; i < 3; i++) scafo(b, p, i, g === 5 ? Q : null, dt); }
  b.x -= Vb[0] * dt; b.y -= Vb[1] * dt; b.heave -= Vb[2] * dt; for (let e = 0; e < 9; e++) v[e] = clamp((p[e] - _x0[e]) / dt, -25, 25) * (1 - .12 * dt); if (ali) appoggia(M3, v, Vb, dt); if (b.corrente) for (let i = 0; i < 3; i++) { p[i * 3] += b.w.cx * dt; p[i * 3 + 1] += b.w.cy * dt; } // l'acqua che corre porta via la barca e chi le e' appeso insieme
  // --- come va a finire
  c.giu = vw > TRAINO.vTesta && c.bag > .45 || testa > .8 && vw > 1 ? c.giu + dt : Math.max(0, c.giu - dt * .7); c.molle = T < 15 && c.bag > .3 && su <= 0 ? c.molle + dt : 0; c.st = c.q > .3 ? 'risale' : c.bag > .12 ? 'traino' : c.st === 'traino' && c.bag > .02 ? 'traino' : 'vola';
  if (c.q >= 1) return 'su'; if (c.giu > TRAINO.fiato || c.molle > TRAINO.molle) return 'via'; return null;
}
// Le ali sono sottili: un corpo puo' trovarcisi a cavallo, coi piedi sotto e le anche sopra, e ogni passo lo scafo lo spinge fuori. Una spinta che toglie una sovrapposizione ferma chi arriva, non lo lancia: _J e' tutta la spinta avuta in questo passo (kg m), e di velocita' ne puo' lasciare solo quella che serve a fermarsi, piu' un passo lento verso fuori
const _v0 = new Float64Array(9), _J = [0, 0, 0];
function appoggia(M3, v, Vb, dt) {
  const M = M3[0] + M3[1] + M3[2], j = Math.hypot(_J[0], _J[1], _J[2]) / dt / M; if (j < 1e-6) return; const n = _J.map(x => x / dt / M / j); let prima = 0; for (let i = 0; i < 3; i++) for (let e = 0; e < 3; e++) prima += M3[i] / M * (_v0[i * 3 + e] - Vb[e]) * n[e];
  const troppo = j - Math.max(0, .6 - prima); if (troppo > 0) for (let i = 0; i < 3; i++) for (let e = 0; e < 3; e++) v[i * 3 + e] -= n[e] * troppo;
  for (let e = 0; e < 3; e++) { const m = (M3[0] * v[e] + M3[1] * v[3 + e] + M3[2] * v[6 + e]) / M; for (let i = 0; i < 3; i++) v[i * 3 + e] = m + clamp(v[i * 3 + e] - m, -3, 3); }
}
// due punti a distanza fissa, o almeno a quella distanza (min)
function tiene(M3, p, i, j, L, min) { const a = i * 3, b = j * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9; if (min && d >= L) return; const k = (d - L) / d / (1 / M3[i] + 1 / M3[j]), ka = k / M3[i], kb = k / M3[j]; p[a] += dx * ka; p[a + 1] += dy * ka; p[a + 2] += dz * ka; p[b] -= dx * kb; p[b + 1] -= dy * kb; p[b + 2] -= dz * kb; }
// lo scafo e' pieno: chi ci va contro resta fuori, di fianco, dietro lo specchio o sopra il bordo. Q: la barca si prende la spinta
const _s = [0, 0, 0], _t = [0, 0, 0];
function scafo(b, p, i, Q, dt) {
  const I = b.scheda.ingombro, M3 = b.K.corpo, k = i * 3, r = R3[i], o = allaBarca(b, p[k], p[k + 1], p[k + 2], _s), [x, y, z] = o; if (x < I.poppa - r || x > I.prua + r || z > I.alto + r || z < I.basso) return; const w = b.K.bordoY(clamp(x, b.K.fette.x0, I.stretto)) * (x > I.stretto ? clamp((I.prua - x) / I.punta, 0, 1) : 1), W0 = lerp(w * .62, w, smooth(-.10, .34, z)), ala = b.K.ala(x, z), W = Math.max(W0, ala) + r, a = Math.abs(y); if (a >= W) return;
  const fuori = W - a, dietro = x - I.poppa + r, su = I.alto + r - z, s = Math.sign(y) || 1, m1 = ala > W0 && a > W0 ? .006 : 9; if (su < fuori && su < dietro) o[2] += Math.min(su, m1); else if (dietro < fuori) o[0] -= Math.min(dietro, m1); else o[1] += s * Math.min(fuori, m1); // m1: l'ala e' sottile e ci si finisce dentro di colpo, passando dal suo bordo di dietro o da sotto. Se ne esce a pochi millimetri per volta: tutta insieme sarebbe una molla che spara il corpo a dieci metri
  const q = alMondo(b, o[0], o[1], o[2], _t), m = M3[i] / dt / dt, X = (q[0] - p[k]) * m, Y = (q[1] - p[k + 1]) * m, Z = (q[2] - p[k + 2]) * m; if (b.scheda.ali) for (let e = 0; e < 3; e++) _J[e] += (q[e] - p[k + e]) * M3[i]; p[k] = q[0]; p[k + 1] = q[1]; p[k + 2] = q[2];
  if (Q) { const f = Math.min(1, 900 / (Math.hypot(X, Y, Z) + 1e-6)), dx = q[0] - b.x, dy = q[1] - b.y; daiBarca(Q, dx * Q.sp + dy * Q.cp, dx * Q.cp - dy * Q.sp, q[2] - b.heave, -f * (X * Q.sp + Y * Q.cp), -f * (X * Q.cp - Y * Q.sp), -f * Z); }
}
