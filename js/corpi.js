// I due corpi e l'acqua. Dove stanno piedi, anche, schiena e testa di chi sta al trapezio o alle cinghie, quanta parte e' dentro l'acqua, quanto spinge e quanto frena, quanto tengono i piedi.
// Nessun codice grafico e niente a caso: la stessa posa serve a chi disegna (motion.js), cosi' quello che si vede toccare tocca davvero.
// Un corpo asciutto non aggiunge niente: la barca va numero per numero come senza questo file (test/bustine.test.mjs).
// Numeri: area di freno di un corpo vestito in acqua 0,08 m2 per il lungo e 0,42 di traverso (Universita' di Liegi, galleria del vento); 100 N a 1,7 m/s in superficie (Vennell 2006). Il resto e' stima, segnata qui accanto. Fonti in docs/FONTI.md
import { clamp, lerp, smooth, wrap } from './wind.js';
import { S29 } from './barche/29er.js';
import { ricava } from './scheda.js';
import { perdePiedi, passoCavo, allaBarca, misura } from './cavo.js';
import { cadeInMare, inMare, persona } from './inacqua.js';
const D = Math.PI / 180, G = 9.81, RW = 1000, S0 = { h: 0, sx: 0, sy: 0 }, K29 = ricava(S29);
export const LEVA = .86; // metri dalle caviglie alle anche, gambe distese: e' il corpo disegnato
// Quanto resiste chi e' al trapezio a chi lo tira indietro o avanti (stima): mu quanto del peso con cui le gambe spingono sul bordo diventa tenuta, coi piedi larghi una spanna e mezza; mani: scotta e maniglia, N; avanti: la gamba davanti tesa; via: metri di corpo portati via prima che i piedi si stacchino; cinghie: i piedi sotto le cinghie, N. BOMATA: a che velocita' (m/s) il boma sulla testa butta in acqua chi e' seduto sul bordo e non se l'aspettava (stime)
export const PIEDI = { mu: .45, mani: 50, avanti: 80, via: .62, k: 4000, c: 700, cinghie: 450 }, BOMATA = { v: 4.4 };
// i pezzi del corpo: r raggio (m), V volume (m3, muta e giubbino da 50 N compresi), A area vista di fianco, E vista dalla testa o dai piedi (m2)
export const PEZZI = [{ r: .055, V: .007, A: .045, E: .010 }, { r: .085, V: .016, A: .065, E: .015 }, { r: .135, V: .020, A: .085, E: .030 }, { r: .18, V: .028, A: .115, E: .035 }, { r: .11, V: .005, A: .035, E: .012 }], NP = PEZZI.length, ATOT = PEZZI.reduce((a, q) => a + q.A, 0);

// Di quanto, al massimo, l'acqua a due metri e mezzo di lato puo' stare fuori dal piano su cui galleggia la barca: conta solo l'onda corta, su quella lunga la barca pende con l'acqua
export const corta = W => { if (!W) return 0; if (W.corta === undefined) { let s = 0; for (const c of W.c) s += c.a * Math.min(2, .5 * 5.8 * (c.kx * c.kx + c.ky * c.ky)); W.corta = s; } return W.corta; };
// Quanto si sta bassi al trapezio, gradi delle gambe sopra l'orizzonte. Ci si abbassa finche' si sfiorano le creste (usa505.org): sul lago piatto quasi distesi, con l'onda corta un po' piu' su
export const altoTrap = b => lerp(4, 13, smooth(.03, .30, corta(b.mare)));
// la posa al trapezio. t: quanto si e' fuori; o.al: gambe, o.L: quanto sono distese, o.ap e o.ac: bacino e petto, gradi sopra l'orizzonte
export function posaTrap(t, al, o) { const k = smooth(.15, 1, t); o.al = lerp(40, al, smooth(0, .75, t)); o.L = lerp(.17, LEVA, smooth(0, .95, t)); o.ap = lerp(80, 10 + al, k); o.ac = lerp(84, 21 + al * 1.15, k); return o; }

// I nomi di ognuno nella barca: del prodiere quelli di sempre, del timoniere gli stessi con la H (js/physics.js). x: dove sta lungo la barca
export const FILO = {
  crew: { k: 'crew', ab: 'abC', y: 'crewY', trap: 'trap', fase: 'trapPhase', aft: 'aftC', cavo: 'cavo', cede: 'cede', cedeV: 'cedeV', tira: 'tira', preme: 'preme', nT: 'nT', a: '_a', piedi: 'piedi', risale: 'risale', x: b => b.scheda.xPro(b.aftC, b.trap, b.sv) },
  helm: { k: 'helm', ab: 'abH', y: 'helmY', trap: 'trapH', fase: 'trapPhaseH', aft: 'aftH', cavo: 'cavoH', cede: 'cedeH', cedeV: 'cedeVH', tira: 'tiraH', preme: 'premeH', nT: 'nTH', a: '_aH', piedi: 'piediH', risale: 'risaleH', x: b => b.scheda.xTim(b.aftH) },
};
const DUE = ['helm', 'crew'], _o = {}, _pz = new Float64Array(NP * 3); // y verso fuori, z in su, quanto conta
// i cinque pezzi di chi e' al trapezio: quanto fuori, quanto in alto. x: dove sta lungo la barca; K: i numeri di quella barca
export function pezziTrap(t, al, x, z = _pz, K = K29) {
  const WB = x > K.S.stringe ? Math.min(K.bordo, K.bordoY(x) + .035) : K.bordo, g = K.bordoAlto(x), o = posaTrap(t, al, _o), ca = Math.cos(o.al * D), sa = Math.sin(o.al * D), y = WB + o.L * ca, h = g - .01 + o.L * sa, cp = Math.cos(o.ap * D), sp = Math.sin(o.ap * D), cc = Math.cos(o.ac * D), sc = Math.sin(o.ac * D), m = (i, a, b, k) => { z[i * 3] = a; z[i * 3 + 1] = b; z[i * 3 + 2] = k; }, q = smooth(.3, .8, t);
  m(0, WB + .28 * o.L * ca, g + .03 + .28 * o.L * sa, q); m(1, WB + .72 * o.L * ca, g + .02 + .72 * o.L * sa, q); m(2, y + .10 * cp, h + .10 * sp, 1); m(3, y + .20 * cp + .18 * cc, h + .20 * sp + .18 * sc, 1); m(4, y + .20 * cp + .54 * cc, h + .20 * sp + .54 * sc + .05, 1); _o.y = y; _o.z = h; _o.WB = WB; return z;
}
// e di chi e' seduto sul bordo o alle cinghie, a mezzo metro dal centro e oltre
export function pezziSeduto(a, x, z = _pz, K = K29) {
  const Q = K.S.seduto, kH = smooth(Q[0], Q[1], a), g = K.bordoAlto(x), y = lerp(Math.min(a, Q[2]), Q[3], kH), h = g + .092, ap = lerp(88, 63, kH) * D, ac = lerp(86, 50, kH) * D, cp = Math.cos(ap), sp = Math.sin(ap), cc = Math.cos(ac), sc = Math.sin(ac), k = smooth(.55, .85, a), m = (i, a, b, k) => { z[i * 3] = a; z[i * 3 + 1] = b; z[i * 3 + 2] = k; };
  m(0, 0, 0, 0); m(1, 0, 0, 0); m(2, y + .10 * cp, h + .10 * sp, k); m(3, y + .20 * cp + .18 * cc, h + .20 * sp + .18 * sc, k); m(4, y + .20 * cp + .54 * cc, h + .20 * sp + .54 * sc + .05, k); return z;
}
const segm = q => (q <= 0 ? 0 : q >= 1 ? 1 : (Math.acos(1 - 2 * q) - (1 - 2 * q) * 2 * Math.sqrt(q - q * q)) / Math.PI); // parte di un cerchio sotto il pelo dell'acqua

// L'acqua su un pezzo. d: metri di pezzo sotto il pelo; w: velocita' dell'acqua vista dal pezzo (avanti, a dritta, in su); lungo: 0 di traverso alla corrente, 1 per il lungo. Scrive la forza in f, newton
export function spinge(k, d, wx, wy, wz, f, lungo = 0) {
  const p = PEZZI[k], q = Math.min(1, d / (2 * p.r)), V = Math.sqrt(wx * wx + wy * wy + wz * wz), sb = smooth(1.5, 4, V) * (1 - .6 * smooth(.7, 1, q)), A = lerp(p.A, p.E, lungo), c = .5 * RW * lerp(.95, .60, sb) * A * q * V; // correndo dietro al corpo si apre un vuoto d'aria: frena meno, ma sempre molto
  f[0] = c * wx; f[1] = c * wy; f[2] = c * wz + RW * G * p.V * segm(q) + .5 * RW * (.30 * p.A * Math.min(q, .3) * (1 - smooth(.5, 1, q)) * (wx * wx + wy * wy) + (wz > 0 ? 3 * p.A * 4 * q * (1 - q) * wz * wz : 0)); // galleggia; strisciando veloce rimbalza (stima .30); la cresta che arriva da sotto da' un colpo (von Karman, circa 3)
  return q;
}

const _f = [0, 0, 0];
// Chi e' al suo posto: somma in Q le forze dell'acqua sul corpo (assi barca orizzontali: avanti, a dritta, in su) coi loro momenti. s: da che parte sta; cede: metri portato indietro. Torna quanta parte e' bagnata
function posto(b, Z, bx, s, waves, Q, cede = 0) {
  const P = b.scheda, FETTE = b.K.fette, cph = Q.cph, sph = Q.sph, th = b.pitch, A = b.A, tetto = Q.tetto; let bag = 0, su = 0, suK = 0, suM = 0; const fx0 = Q.X, fy0 = Q.Y, fz0 = Q.Z; Q.vx = 0;
  for (let i = 0; i < NP; i++) {
    const kp = Z[i * 3 + 2]; if (kp <= 0) continue; const by = s * Z[i * 3], bz = Z[i * 3 + 1], r = PEZZI[i].r, l = by * cph + bz * sph, h = bz * cph - by * sph, x = bx - (i > 1 ? cede : cede * (i ? .72 : .28)), H = b.heave + h + x * th; if (H - r > tetto) continue;
    const a = x - h * th, j = clamp(Math.round((x - FETTE.x0) / FETTE.d), 0, FETTE.n - 1), k = j * 8, fr = waves ? b.mo[j * 4 + 1] : 0, w = waves ? waves.at(b.x + a * Q.sp + l * Q.cp, b.y + a * Q.cp - l * Q.sp, b.t, S0).h : 0, d = w + .5 * fr - H + r; if (d <= 0) continue; // fr: acqua bianca di un frangente, che sta piu' in alto della superficie
    const wx = A[k + 3] - (b.u - b.r * l), wy = A[k + 4] - (b.v * cph + b.r * a + b.p * h), wz = A[k + 5] - (b.heaveV + b.pitchV * a - b.p * l), q = spinge(i, d, wx, wy, wz, _f), m = kp * (1 - .35 * fr); const X = _f[0] * m, Y = _f[1] * m, F = _f[2] * m;
    Q.X += X; Q.Y += Y; su += F; suK += F * l; suM += F * a; Q.N += a * Y - l * X; Q.K += Y * h; Q.M -= X * h; bag += q * PEZZI[i].A * kp; Q.vx = Math.max(Q.vx, Math.sqrt(wx * wx + wy * wy)); }
  { const k = Math.min(1, P.mMan * G / (su + 1e-6)); Q.Z += su * k; Q.K -= suK * k; Q.M += suM * k; } // l'acqua gli puo' togliere tutto il peso, non di piu': chi galleggia non tira su la barca
  Q.fx = Q.X - fx0; Q.fy = Q.Y - fy0; Q.fz = Q.Z - fz0; if (bag > 0) Q.si = true; return bag / ATOT;
}

// Un passo. Torna null se nessuno tocca l'acqua, altrimenti le forze sulla barca: X avanti, Y a dritta, Z in su, N (sopra zero accosta a dritta), K (sopra zero dritta giu'), M (sopra zero prua su)
export function corpi(b, dt, waves) {
  const B = b.bagno, U = b.uomo, Q = b._Q ||= {}, cph = Math.cos(b.phi), sph = Math.sin(b.phi); Q.X = Q.Y = Q.Z = Q.N = Q.K = Q.M = Q.fx = Q.fy = Q.fz = Q.vx = 0; Q.si = false; Q.cph = cph; Q.sph = sph; Q.sp = Math.sin(b.psi); Q.cp = Math.cos(b.psi);
  if (b.mode !== 'sail') { B.crew = B.helm = 0; b.cede = b.cedeV = b.cedeH = b.cedeVH = 0; for (const k of DUE) if (U[k]) inMare(b, k, dt, waves, Q); return null; }
  if (b.cavo) { const r = passoCavo(b, dt, waves, Q, FILO.crew); if (r === 'su') risalito(b, FILO.crew); else if (r === 'via') sganciato(b, FILO.crew); } if (b.cavoH) { const r = passoCavo(b, dt, waves, Q, FILO.helm); if (r === 'su') risalito(b, FILO.helm); else if (r === 'via') sganciato(b, FILO.helm); } for (const k of DUE) if (U[k]) inMare(b, k, dt, waves, Q);
  const P = b.scheda, K = b.K, { xTim, xPro } = P; { let t = -1e9; const A = b.A, n = K.nf; for (let i = 0; i < n; i++) t = Math.max(t, A[i * 8] + 2.6 * Math.abs(A[i * 8 + 2]) + .5 * b.mo[i * 4 + 1]); Q.tetto = t + 1.6 * corta(waves); } // l'acqua non puo' essere piu' alta di cosi' attorno alla barca: chi sta piu' su e' asciutto, senza altri conti
  if (b.abH > .5 && b.trapH > .05) { const x = xTim(b.aftH), s = Math.sign(b.helmY) || 1; B.helm = posto(b, pezziTrap(b.trapH, altoTrap(b), x, _pz, K), x, s, waves, Q, b.cedeH); tiene(b, dt, Q, s, x, FILO.helm); } else { b.cedeH = b.cedeVH = 0;
  B.helm = b.abH > .5 && Math.abs(b.helmY) > .55 ? posto(b, pezziSeduto(Math.abs(b.helmY), 0, _pz, K), xTim(b.aftH), Math.sign(b.helmY), waves, Q) : 0; if (b.abH > .5) bordo(b, dt, Q, 'helm', b.helmY, xTim(b.aftH)); }
  if (b.abC > .5) { const c = Math.abs(b.crewY), s = Math.sign(b.crewY) || 1, x = xPro(b.aftC, b.trap, b.sv); if (b.trap > .05) { B.crew = posto(b, pezziTrap(b.trap, altoTrap(b), x, _pz, K), x, s, waves, Q, b.cede); tiene(b, dt, Q, s, x, FILO.crew); } else { B.crew = c > .55 ? posto(b, pezziSeduto(c, x, _pz, K), x, s, waves, Q) : 0; b.cede = b.cedeV = 0; bordo(b, dt, Q, 'crew', b.crewY, x); } } else { B.crew = 0; b.cede = b.cedeV = 0; }
  { const q = Math.max(B.crew, B.helm); if (q > .03 && !b.schiena) { b.schiena = true; b.ev.push(['bagno', clamp(Math.hypot(b.u, b.v) / 9 + q * .4, .1, 1)]); } else if (q < .004) b.schiena = false; } // si sente: la schiena ha preso l'acqua
  return Q.si ? Q : null;
}

// Quanti metri mancano perche' chi e' al trapezio tocchi l'acqua: il pezzo piu' basso del corpo contro l'acqua che ha sotto. T: fra quanti secondi, se la barca continua a sbandare cosi' in fretta e va avanti cosi'; fuori: quanto e' steso (da 0 a 1), di suo quello che e' adesso
const _z = new Float64Array(NP * 3);
// chi: 'crew' o 'helm'
export function franco(b, waves, T = 0, fuori = b.trap, vr = b.vsb, chi = 'crew') {
  const s = Math.sign(b[FILO[chi].y]) || 1, x = chi === 'crew' ? b.scheda.xPro(b.aftC, fuori, b.sv) : FILO.helm.x(b), Z = pezziTrap(fuori, altoTrap(b), x, _z, b.K), fi = b.phi + clamp(vr * T, -.6, .6), c = Math.cos(fi), n = Math.sin(fi), sp = Math.sin(b.psi), cp = Math.cos(b.psi), dx = (b.u * sp + b.v * cp + (b.w.cx || 0)) * T, dy = (b.u * cp - b.v * sp + (b.w.cy || 0)) * T; let dh = 0, m = 9; if (waves && T) { dh = waves.at(b.x + dx, b.y + dy, b.t + T, S0).h - b.A[b.K.im * 8]; } // la barca sale e scende con l'onda che avra' sotto
  for (let i = 1; i < NP; i++) { const y = s * Z[i * 3], z = Z[i * 3 + 1], l = y * c + z * n, h = z * c - y * n, w = waves ? waves.at(b.x + dx + x * sp + l * cp, b.y + dy + x * cp - l * sp, b.t + T, S0).h : 0; m = Math.min(m, b.heave + dh + h + x * b.pitch - PEZZI[i].r - w); } return m;
}

// Quanto tengono i piedi. Il filo parte dall'albero e tira anche verso il centro della barca: e' quello che preme le gambe sul bordo. A barca piatta preme con un quarto di quintale; quando la barca cade sopravvento il filo diventa verticale e a ventidue gradi non preme piu' niente.
// L'acqua che prende il corpo toglie peso al filo, quindi anche presa. Se tira piu' di quanto si tiene, il corpo gira indietro attorno ai piedi; il filo, inclinato, lo richiama; oltre PIEDI.via i piedi si staccano
function tiene(b, dt, Q, s, x, N) {
  const a = b[N.a] ||= { u: b.u, v: b.v, r: b.r, p: b.p, h: b.heaveV, ax: 0, ay: 0, az: 0, ar: 0, ap: 0 }, e = Math.min(1, dt / .05); { const f = (k, q, z) => { a[k] += (clamp((z - a[q]) / dt, -30, 30) - a[k]) * e; a[q] = z; }; f('ax', 'u', b.u); f('ay', 'v', b.v); f('ar', 'r', b.r); f('ap', 'p', b.p); f('az', 'h', b.heaveV); if (N.k === 'helm') a.ar *= 1 - 2 * Math.min(.4, dt / .05); } // chi ha la barra in mano sa quando la barca gira e si appoggia prima: il colpo di timone che sorprende il prodiere a lui arriva per un terzo
 
  const SARTIA = b.scheda.albero.sartia, m = b.scheda.mMan, y = s * _o.y, z = _o.z, l = y * Q.cph + z * Q.sph, h = z * Q.cph - y * Q.sph, Ex = -m * (a.ax - b.v * b.r - a.ar * l) + Q.fx, El = -m * (a.ay + b.u * b.r + a.ar * x + a.ap * h) + Q.fy, Eu = -m * (G + a.az - a.ap * l) + Q.fz, Eo = s * (El * Q.cph - Eu * Q.sph), Ez = El * Q.sph + Eu * Q.cph;
  const dx = SARTIA.x - (x - b[N.cede]), oh = _o.y - .06, dz = SARTIA.z - z - .10, L = Math.sqrt(dx * dx + oh * oh + dz * dz), wo = oh / L, wz = dz / L, ca = Math.cos(_o.al * D), sa = Math.sin(_o.al * D), T = Math.max(0, (Eo * sa - Ez * ca) / (wo * sa + wz * ca)), Nn = -(wo * Ez + wz * Eo) / (wo * sa + wz * ca); // T: tiro del filo; Nn: spinta delle gambe sul bordo
  // da fermi il filo tira gia' in avanti, e chi sta fuori ci si appoggia contro con la gamba davanti: conta quello che cambia. A chi e' tirato indietro quel tiro da' una mano
  const fuori = smooth(.25, .6, b[N.trap]), F0 = T * Math.max(0, SARTIA.x - x) / L, F = (F0 - Ex - T * dx / L) * fuori, pr = PIEDI.mu * Math.max(0, Nn) + PIEDI.mani, tn = clamp(PIEDI.k * b[N.cede] + PIEDI.c * b[N.cedeV], -pr - PIEDI.avanti, pr + F0); b[N.cedeV] += (F - tn) / m * dt; b[N.cede] += b[N.cedeV] * dt; b[N.tira] = F; b[N.preme] = Nn; b[N.nT] = Nn > 0 || fuori < 1 ? 0 : b[N.nT] + dt;
  if (!b.dn.ospite && (Math.abs(b[N.cede]) > PIEDI.via || b[N.nT] > .25 && b.bagno[N.k] > .15 || b[N.nT] > .55)) perdePiedi(b, x, _o, s, N); // nT: secondi senza peso sulle gambe, in un salto o con la barca che cade sopravvento
}
// Chi e' seduto sul bordo o alle cinghie. Lo portano via due cose: l'acqua che gli prende il busto piu' di quanto tengono i piedi sotto le cinghie (barca coricata sopravvento, frangente), e il boma in una strambata che nessuno a bordo stava facendo
function bordo(b, dt, Q, k, y, x) {
  const S = b.scivola, bx = b.scheda.boma.x, a = Math.abs(y), s = Math.sign(y) || 1; S[k] = a > .55 && b.bagno[k] > 0 && Math.hypot(Q.fx, Q.fy) > PIEDI.cinghie ? S[k] + dt : Math.max(0, S[k] - 2 * dt); let via = S[k] > .2;
  if (a > .7 && !b.cmd.boomPull && b.boomV * s > 1.5) { const r = Math.hypot(bx - x, a), e = Math.atan2(a, bx - x), g = b.boom * s; if (g >= e && g - b.boomV * s * dt < e && b.boomV * s * r > BOMATA.v) via = true; }
  if (via && !b.dn.ospite) { S[k] = 0; const l = s * 1.75 * Q.cph, vy = b.v * Q.cph + s * .9; cadeInMare(b, k, b.x + x * Q.sp + l * Q.cp, b.y + x * Q.cp - l * Q.sp, b.u * .8 * Q.sp + vy * Q.cp, b.u * .8 * Q.cp - vy * Q.sp); }
}
// il filo, o le braccia, lo hanno riportato a bordo: seduto sul bordo, dove si trovava
function risalito(b, N) { const c = b[N.cavo], o = allaBarca(b, c.p[0], c.p[1], c.p[2]), [x0, dx] = b.scheda.daX[N.k]; b[N.cavo] = null; b[N.ab] = 1; b[N.trap] = 0; b[N.fase] = 'in'; b[N.y] = c.s * b.scheda.seduto[0]; b.cmd[N.y] = b[N.y]; b[N.aft] = clamp((x0 - o[0]) / dx, -1, 1); b.ev.push([N.risale, c.t]); }
// si e' sganciato, o l'anello e' scappato dal gancio: resta nel lago
export function sganciato(b, N = FILO.crew) { if (b.dn.ospite) return; const { p, v } = b[N.cavo]; b[N.cavo] = null; cadeInMare(b, N.k, p[0], p[1], v[0], v[1]); }

// Quando a bordo ne resta uno solo. La scotta che teneva l'altro corre via finche' chi resta non la prende; senza timoniere la barra e' libera e la barca va all'orza, finche' il prodiere non rientra e la prende lui
export function daSoli(b, dt) {
  const H = b.abH > .5, C = b.abC > .5, c = b.cmd; b.tT = (b.tT || 0) + dt; if (H && C) { if (b.timona === 'helm' || b.tT > 1) { b.timona = 'helm'; b.tT = 0; } return; }
  if (!(b.holder === 'helm' ? H : C)) { b.passT = 0; b.passTo = null; b.sMain = Math.max(0, b.sMain - 1.9 * dt); b.libera = (b.libera || 0) + dt; if (b.libera > 1.3 && (H || C)) { b.holder = H ? 'helm' : 'crew'; c.main = b.sMain; b.libera = 0; b.ev.push(['passed', b.holder]); } } else b.libera = 0;
  if (!C) { b.aftC = b.aftH; c.farf = c.trapH = false; } if (H) { b.timona = 'helm'; b.tT = 0; return; } b.aftH = b.aftC; c.trap = false; if (!C) { b.timona = 'helm'; b.tT = 0; } else if (b.timona !== 'crew') { if (b.trapPhase !== 'in' || b.trap > 0) b.tT = 0; else if (b.tT > 1.4) b.timona = 'crew'; } else b.tT = 0;
}

// Le persone fuori posto in un oggetto semplice: per il replay e per la rete. null quando sono tutti e due al loro posto e asciutti
const U = ['st', 't', 'q', 'x', 'y', 'psi', 'v', 'lato', 'gx', 'gy', 'fuori'], CV = ['st', 't', 'q', 's', 'giu', 'vw', 'bag'], copia = (o, K) => { const r = {}; for (const k of K) r[k] = o[k]; return r; };
export function fotoGente(b) {
  const c = b.cavo, d = b.cavoH, h = b.uomo.helm, p = b.uomo.crew, filo = c => (c ? { ...copia(c, CV), p: Array.from(c.p) } : null); if (!c && !d && !h && !p && b.abH >= 1 && b.abC >= 1 && b.timona === 'helm' && Math.abs(b.cede) < .01 && Math.abs(b.cedeH) < .01 && !b.bagno.crew && !b.bagno.helm) return null;
  return { cede: b.cede, timona: b.timona, bagno: [b.bagno.helm, b.bagno.crew], ab: [b.abH, b.abC], cavo: filo(c), helm: h ? copia(h, U) : null, crew: p ? copia(p, U) : null, ...(b.K.dueFili ? { cedeH: b.cedeH, cavoH: filo(d) } : null) };
}
// rimette le persone di una foto su una barca che si disegna soltanto
export function mettiGente(b, a) {
  const filo = c => (c ? { v: new Float64Array(9), L: 0, molle: 0, T: 0, tira: 0, avanti: false, ...c, p: Float64Array.from(c.p) } : null); if (!a) { b.cede = b.cedeH = 0; b.timona = 'helm'; b.bagno.helm = b.bagno.crew = 0; b.cavo = b.cavoH = b.uomo.helm = b.uomo.crew = null; if (b.mode === 'sail') b.abH = b.abC = 1; return; }
  b.cede = a.cede; b.timona = a.timona; [b.bagno.helm, b.bagno.crew] = a.bagno; [b.abH, b.abC] = a.ab; b.cedeH = a.cedeH || 0; b.cavo = filo(a.cavo); b.cavoH = filo(a.cavoH); for (const k of DUE) b.uomo[k] = a[k] ? persona(a[k]) : null;
}
// una foto a meta' fra due, k da 0 a 1
export function traGente(a, c, k) {
  if (!a || !c) return k < .5 ? a : c; const n = k < .5 ? a : c, m = (x, y) => x + (y - x) * k, coppia = (x, y) => x.map((q, i) => m(q, y[i])), uomo = (x, y, z) => (x && y ? { ...z, x: m(x.x, y.x), y: m(x.y, y.y), psi: x.psi + wrap(y.psi - x.psi) * k, v: m(x.v, y.v), t: x.st === y.st ? m(x.t, y.t) : z.t, q: x.st === y.st ? m(x.q, y.q) : z.q, gx: m(x.gx, y.gx), gy: m(x.gy, y.gy) } : z);
  const filo = (x, y, z) => (x && y ? { ...z, t: m(x.t, y.t), q: m(x.q, y.q), p: coppia(x.p, y.p) } : z); return { ...n, cede: m(a.cede, c.cede), ...('cedeH' in n ? { cedeH: m(a.cedeH || 0, c.cedeH || 0), cavoH: filo(a.cavoH, c.cavoH, n.cavoH) } : null), bagno: coppia(a.bagno, c.bagno), ab: coppia(a.ab, c.ab), cavo: filo(a.cavo, c.cavo, n.cavo), helm: uomo(a.helm, c.helm, n.helm), crew: uomo(a.crew, c.crew, n.crew) };
}

// La barca di un altro computer (js/rete/fantasma.js): chi cade e quando lo decide la pagina che la porta, qui si ricevono i fatti e in mezzo la stessa fisica li muove. s: lo stato letto, con s.persone
export function riceviGente(b, s) {
  const a = s.persone, prima = [!!b.uomo.helm, !!b.uomo.crew]; if (s.scuffia) { b.cavo = b.cavoH = b.uomo.helm = b.uomo.crew = null; return; } b.timona = a ? a.timona : 'helm';
  for (const N of [FILO.crew, FILO.helm]) { const ce = a?.[N.cede] || 0; if (!a || Math.abs(ce - b[N.cede]) > .04) b[N.cede] = ce;
  const c = a?.[N.cavo], w = b[N.cavo]; if (!c) b[N.cavo] = null; else if (w) { w.s = c.s; if (w.st !== c.st) { w.st = c.st; w.t = c.t; } if (Math.abs(w.q - c.q) > .12) w.q = c.q; if (c.p.some((p, i) => Math.abs(w.p[i] - p) > .10)) { w.p.set(c.p); const v = w.storia?.get(s.passo); if (v) w.v.set(v); misura(b, w, c.T); } }
  else if (c.q < .85) { const vx = b.u * Math.sin(b.psi), vy = b.u * Math.cos(b.psi); b[N.cavo] = { L: 0, molle: 0, T: 0, tira: 0, avanti: false, giu: 0, bag: 0, vw: 0, ...c, p: Float64Array.from(c.p), v: Float64Array.from([vx, vy, 0, vx, vy, 0, vx, vy, 0]) }; misura(b, b[N.cavo], c.T); b[N.trap] = 0; b[N.fase] = 'in'; } } // chi ha quasi finito di risalire qui e' gia' su
  for (const [i, k] of DUE.entries()) { const z = a?.[k], u = b.uomo[k], ab = k === 'helm' ? 'abH' : 'abC'; if (!z) b.uomo[k] = null; else if (u) Object.assign(u, z, u.st === z.st ? { t: u.t, fuori: u.fuori, q: Math.abs(u.q - z.q) > .1 ? z.q : u.q } : null); else if (!(z.st === 'sale' && z.q > .85)) b.uomo[k] = persona(z); const su = !b.uomo[k] && !b[FILO[k].cavo]; if (su) b[ab] = 1; else if (b.uomo[k]?.st !== 'sale') b[ab] = 0; if (!!b.uomo[k] !== prima[i]) b.ev.push(b.uomo[k] ? ['mare', k] : ['ripreso', k, u.fuori]); }
}
