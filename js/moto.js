// Come si muove una barca qualsiasi quando le vele hanno gia' detto quanto tirano: pale (js/pale.js), scafo (js/carena.js), pesi, e il passo avanti nel tempo in sei gradi di liberta'. Vale per ogni scheda con scafo.tipo 'formule'.
// Il 29er ha al loro posto le curve messe a mano su di lui (js/physics.js): le stesse cose, confrontate in test/classe.test.mjs. Nessun codice grafico, niente a caso
import { clamp, lerp, smooth, wrap } from './wind.js';
import { corpi } from './corpi.js';
import { forze, LEGGI } from './carena.js';
import { pala, O0 } from './pale.js';
const G = 9.81, D = Math.PI / 180, RW = 1000, W = { hp: 0, z0: 0, cf: 1, sf: 0, u: 0, vy: 0, vz: 0 };

// La bacchetta dei Moth e dei Waszp: un galleggiante a prua sente quanto e' alta la barca e muove il flap del foil davanti. Bassa: tutto giu', per decollare; alta: tutto su, per non uscire dall'acqua. cmd.alto: quanti metri piu' in alto si vuole volare (chi la porta gira una manopola)
function bacchetta(b, dt) { const Z = b.scheda.bacchetta; if (!Z) return 0; const F = b.K.fette, k = clamp(Math.round((Z.x - F.x0) / F.d), 0, F.n - 1) * 8, h = b.heave + Z.x * Math.sin(b.pitch) - b.A[k], v = clamp((Z.quota + (b.cmd.alto || 0) - h) / Z.corsa, -1, 1) * (h < Z.quota ? Z.giu : Z.su) * D; b.flap = b.flap === undefined ? v : b.flap + (v - b.flap) * Math.min(1, dt / Z.tau); return b.flap; }

// freno col quadrato della velocita', k v |v|, che in un passo non puo' fare piu' che fermare la massa m
const ferma = (v, k, m, dt) => -m * v / dt * (1 - 1 / (1 + k * Math.abs(v) * dt / m));

// b.v qui e' la velocita' di lato in orizzontale, comunque sia sbandata la barca.
// V: quello che le vele e l'aria hanno gia' dato, assi orizzontali della barca: X avanti, Y a dritta, Z in su, N imbardata, K rollio (dritta giu'), M beccheggio (prua su); Kv: il momento delle sole vele, per lo strumento
export function avanza(b, dt, waves, V) {
  const P = b.scheda, K = b.K, H = K.H, F = K.fette, n = K.nf, A = b.A, E = b.mo, wl = b.wl, dn = b.dn, fi = b.sb, deg = Math.abs(fi) / D, cf = Math.cos(b.phi), sf = Math.sin(b.phi), sp = Math.sin(b.psi), cp = Math.cos(b.psi), th = Math.sin(b.pitch), vela = b.mode === 'sail'; let { X, Y, Z, N, K: Kr, M } = V, Kp = 0, mp = 0, mpx = 0, mpxx = 0;
  b.camminano(dt);
  // === pale === ognuna nella sua acqua: quella dell'onda a mezzo metro sotto, e il moto della barca in quel punto
  const flap = bacchetta(b, dt), g7 = lerp(.7, 1, wl), O = b._p || (b._p = P.pale.map(O0)); b.rudStall = false;
  for (let j = 0; j < P.pale.length; j++) {
    const p = P.pale[j], q = O[j], i = clamp(Math.round((p.x - F.x0) / F.d), 0, n - 1), k = i * 8, zc = p.ali ? p.basso : (p.alto + p.basso) / 2, timone = p.che === 'timone', vl = b.v + b.r * p.x - E[i * 4 + 3] * g7, vz = b.heaveV + b.pitchV * p.x - A[k + 5] * .6; W.hp = A[k] + A[k + 1] * (p.x - F.x0 - i * F.d); W.z0 = b.heave + p.x * th; W.cf = cf; W.sf = sf;
    W.u = (b.u - b.pitchV * zc - E[i * 4 + 2] * g7) * (p.scia || 1); W.vy = vl * cf - vz * sf + b.p * zc; W.vz = vl * sf + vz * cf - b.p * (p.y || 0) - W.u * th; let inc = 0, giu = 1;
    if (timone && !p.ali) { const f = Math.atan2(W.vy, Math.abs(W.u) + .02); if (b.abH < .3 && vela && b.timona !== 'crew') b.rud += (clamp(-f, -.6, .6) - b.rud) * Math.min(1, dt * 6); inc = -b.rud * (W.u < -.1 ? -1 : 1); } else if (p.che === 'deriva' && !p.ali) giu = p.resta + (1 - p.resta) * b.der; else if (p.flap) inc = p.flap * flap; if (p.regola) inc += p.regola * D * (b.cmd.barra || 0); // regola: girando la barra di un Moth su se stessa si cambia l'incidenza del foil del timone, gradi
    if (timone && b.noRud) { q.X = q.Y = q.Z = q.A = 0; continue; }
    pala(p, W, inc, giu, q); const y = p.y || 0, Yo = q.Y * cf + q.Z * sf, Zo = q.Z * cf - q.Y * sf, Xo = q.X - q.Z * th, h = q.z * cf - y * sf, m = RW * Math.PI / 4 * p.c * (p.ali ? 0 : q.A * cf * cf); X += Xo; Y += Yo; Z += Zo; N += p.x * Yo - (y * cf + q.z * sf) * Xo; Kp += q.Y * q.z - q.Z * y; M += Zo * p.x - Xo * h; mp += m; mpx += m * p.x; mpxx += m * p.x * p.x;
    if (p.ali) continue; { const s = q.bagnata * (p.alto - p.basso); Kp -= RW * Math.abs(W.u) * q.A * s * s * .16 * b.p; } // chi rolla muove la punta della pala piu' del centro: quello che il centro non vede (apertura al quadrato su dodici, per la portanza)
    if (p.che === 'deriva') { b.f.board = q.Y; b.lee = q.a; } else if (timone) { b.f.rud = q.Y; b.fuori = 1 - q.bagnata; if (Math.abs(inc - q.a) > .33) b.rudStall = true; } }
  Kr += Kp;

  // === pesi === dove stanno la barca e chi c'e' sopra
  dn.allaga(dt, fi, b.u, b.ev); const m = P.mMan, mh = m * b.abH, mc = m * b.abC, mt = P.mBoat + mh + mc + dn.acqua, We = mt * G, fuori = b.solo, hx = fuori ? fuori.x : P.xTim(b.aftH), cx = K.due ? P.xPro(b.aftC, b.trap, b.sv) : 0, hy = b.helmPos, cy = b.crewPos, hz = fuori ? fuori.z : K.quota(hy), cz = K.due ? K.quota(cy) : 0, zB = P.rollio.zg, R = b.O || (b.O = { X: 0, Y: 0, N: 0, D: 0, K: 0, ss: 0, uo: 0, vo: 0, ro: 0, xg: 0, tw: 0, td: 0, as: 0, at: 0, gal: 1, xs: 0 });
  const BA = corpi(b, dt, waves), xg = R.xg = (P.mBoat * P.xg + mh * hx + mc * cx - dn.acqua * .4) / mt, zg = (P.mBoat * zB + mh * hz + mc * cz) / mt; if (BA) { X += BA.X; Y += BA.Y; N += BA.N; Kr += BA.K; Z += BA.Z; M += BA.M; } b.dip = b.bagno.crew;
  R.xs = clamp((We * xg - M) / Math.max(.2 * We, We - Z), F.x0, -F.x0); // dove l'acqua deve reggere la barca

  // === scafo ===
  R.dt = dt; forze(b, H, R); R.gal += (R.B / (H.m0 * G) - R.gal) * Math.min(1, dt / .3); R.tw += ((R.td || 0) - R.tw) * Math.min(1, dt / .5); R.as += (R.at - R.as) * Math.min(1, dt / .5); const ua = b.u - R.uo, au = Math.abs(ua), pl = clamp(Math.max(R.pl, smooth(.12, .40, R.Zd / We)), 0, 1);
  X += R.X - R.R; Y += R.Y; N += R.N; Kr += R.K; Z += R.Z; M += R.M; b.f.drag = Math.abs(R.R); b.f.onda = R.X; { const g = clamp(R.S / H.S, 0, 1.3); b.bag += (g - b.bag) * Math.min(1, dt * 12); } b.frV = R.frV;
  N -= (LEGGI.orza * RW * K.v23 * H.L * clamp(fi, -.6, .6) * au * ua + K.smImb * (b.r - R.ro)) * Math.min(1, b.bag); // carena sbandata: sottovento orza, sopravvento poggia
  { const su = vela && pl * (b.bag > .06 ? 1 : 0); b.plane += clamp(su - b.plane, -dt / .8, dt / .8); if (!b.onPlane && b.plane > .62) { b.onPlane = true; b.ev.push(['plane']); } else if (b.onPlane && b.plane < .35) { b.onPlane = false; b.ev.push(['planeoff', 'vel']); } }
  if (dn.acqua > 1) Kr += Math.sign(fi) * dn.acqua * G * .20 * Math.tanh(deg / 7);
  if (!vela && b.bagn > 0) { const A = RW * P.randa.area * b.bagn, h = P.mast * .42 * cf, v = b.v - R.vo + b.p * h, Fy = ferma(v, .55 * A * (.1 + .9 * Math.abs(cf)), 1 / (1 / mt + h * h / P.rollio.I), dt); Y += Fy; Kr += Fy * h; X += ferma(ua, .05 * A, mt, dt); } // la vela sott'acqua fa da ancora: di traverso quando la barca e' capovolta, di taglio quando e' sul fianco
  // rollio. La barca pesa in alto; chi e' a bordo la tiene; gambe e busto ne assorbono una parte. Se la barca accelera di lato, barca e persone restano indietro
  const ay = clamp(b.ayf, -14, 14), nP = (b.abH + b.abC) / P.persone; let Kc = G * (mh * (hy * cf + hz * sf) + mc * (cy * cf + cz * sf)) - ay * (mh * (hz * cf - hy * sf) + mc * (cz * cf - cy * sf)); if (K.due) Kc += b.mobMoment(m * G, deg);
  // coricata: l'albero e' un tubo pieno d'aria che si appoggia sull'acqua in punta e la regge, finche' non si riempie. La vela sott'acqua frena
  let Kh = P.mBoat * (G * zB * sf - ay * zB * cf); if (cf < 0 && !dn.albero) { const z0 = b.heave - A[K.im * 8], zt = P.mast, zs = clamp(-z0 / cf, 0, zt), q = RW * G * P.albero.sezione * (1 - .9 * b.wet) * (zt * zt - zs * zs) / 2; Kh -= q * sf; Z += RW * G * P.albero.sezione * (1 - .9 * b.wet) * (zt - zs); }
  const gambe = K.dueFili ? K.smFuori * (b.abH * Math.max(1.1, hy * hy) + b.abC * Math.max(1.1, cy * cy)) : K.smRol[1] * nP; // 1,1: i metri quadri del 29er, 1,05 per 1,05
  Kr += Kc + Kh - (K.smRol[0] + gambe + K.smRol[2] * au) * b.vsb * Math.min(1, b.bag + .15) - (vela ? 0 : K.smRol[3] * lerp(.4, 1.4, smooth(60, 88, deg)) * b.vsb) + (b.extK || 0);
  b.q.heel = V.Kv + Kp; b.q.crew = Kc; b.q.hull = R.K + Kh; { const l = -b.windSide; b.q.sb = b.q.heel * l; b.q.ra = -(Kc + R.K + Kh) * l; } b.rm = m * G * (K.fuoriH + K.fuoriC) + 200;

  // === un passo avanti === massa e acqua che si muove con la barca; il peso non sta nell'origine: di lato e in rotazione si risolvono insieme
  { // su e giu', prua su e prua giu': la barca, chi ha a bordo e l'acqua che si porta dietro
    const L = xg * Math.cos(b.pitch) - zg * cf * th, Fz = Z - We, Mt = M - We * L + mt * b.acc * zg * cf, m1 = mt * L + R.a1, m0 = mt + R.a0, m2 = P.beccheggio + mh * hx * hx + mc * cx * cx + R.a2, de = m0 * m2 - m1 * m1, az = (m2 * Fz - m1 * Mt) / de, ap = (m0 * Mt - m1 * Fz) / de; b.app += (Math.max(0, 1 + (az + L * ap) / G) - b.app) * Math.min(1, dt * 40); b.peso = b.app; b.stab = Math.min(1, b.bag); R.xa = az * R.c0 + ap * R.c1 - R.ct; X += R.xa; b.heaveV += az * dt; b.pitchV += ap * dt; b.heave += b.heaveV * dt; b.pitch += b.pitchV * dt;
    if (!vela) { const e = b.pitch - b.monte, o = Math.abs(e) - .35; if (o > 0) { b.pitchV *= 1 - Math.min(1, dt * 6); b.pitch -= Math.sign(e) * o * Math.min(1, dt * 2.5); } } } // andata giu' di prua non fa la capriola: albero e vele battono sull'acqua e la fermano, poi cade sul fianco
  const mx = mt * 1.05, my = mt + R.ay + mp, mxg = mt * xg + R.ay1 + mpx, Iz = P.imbarda + mh * (hx * hx + hy * hy) + mc * (cx * cx + cy * cy) + R.ay2 + mpxx, I = P.rollio.I + mh * (hy * hy + hz * hz) + mc * (cy * cy + cz * cz) + (vela ? 0 : P.rollio.I * .7), du = (X + my * b.v * b.r + mt * xg * b.r * b.r) / mx, Yc = Y - mt * b.u * b.r, Nc = N - mt * xg * b.u * b.r, dz = my * Iz - mxg * mxg, dv = (Iz * Yc - mxg * Nc) / dz, dr = (my * Nc - mxg * Yc) / dz;
  b.u += du * dt; b.v += dv * dt; b.r += dr * dt; b.p += Kr / I * dt; b.acc = du; b.ayf += (dv + b.u * b.r - b.ayf) * Math.min(1, dt / .10); if (!vela) b.r *= 1 - .8 * dt;
  b.phi = wrap(b.phi + b.p * dt); b.psi = wrap(b.psi + b.r * dt * Math.max(.15, cf)); b.x += (b.u * sp + b.v * cp) * dt; b.y += (b.u * cp - b.v * sp) * dt; if (b.corrente) b.portata(dt, sp, cp, 1); b.dist += Math.abs(b.u) * dt; b.t += dt;
  // la prua: quanto sta sotto il pelo; i salti; il volo
  { const i = (n - 1) * 8, x = F.x0 + (n - .5) * F.d; b.prua = A[i] + A[i + 1] * F.d / 2 - (b.heave + x * Math.sin(b.pitch) + F.g[n - 1] * cf); b.volo += (smooth(.40, .06, b.bag) - b.volo) * Math.min(1, dt * 8);
    if (vela) { if (b.bag < .10 && !P.bacchetta) { b.aria += dt; b.vCad = Math.max(b.vCad, A[K.im * 8 + 5] - b.heaveV); } else if (b.aria > 0 && b.bag > .2) { if (b.aria > .07) { b.ev.push(['salto', b.aria]); b.ev.push(['atterra', b.vCad]); } b.aria = b.vCad = 0; }
      b.ingT += dt; if (b.prua > .05 && b.u > 1.5) { b.sottoT += dt; if (b.sottoT > .15 && b.ingT > 5) b.ev.push(['ingavonata']); if (b.sottoT > .15) b.ingT = 0; } else b.sottoT = Math.max(0, b.sottoT - dt * 2); } }
  if (waves) { if (Math.round(b.t * 120) % 4 === 0) b.cavalca(dt * 4, waves, sp, cp); } else b.surf = Math.max(0, b.surf - dt);
}

// === Chi va da solo ===
// La barca si rovescia dove scafo, peso e uomo tutto fuori non raddrizzano piu': l'angolo viene dalla curva dei momenti della sua carena (K.fine, js/scheda.js), non e' scritto da nessuna parte. Da li' in poi:
// cade in acqua, oppure, se la barca va giu' sottovento e lui e' sul lato alto, scavalca; va alla deriva, ci sale, e il suo peso, a quasi un metro dallo scafo, la raddrizza; risale dentro mentre viene su. Tempi: stime
const SU = { cade: .7, nuota: 6.5, scavalca: 1.8, sale: 2.2, entra: 1.5 };
export function rovescia(b, dt, perche) {
  const P = b.scheda, K = b.K, deg = Math.abs(b.sb) / D, q = b.solo;
  if (b.mode === 'sail') { if (deg < K.fine && b.pitch - b.monte > -.95) return; const s = b.capSide = Math.sign(b.sb) || 1; Object.assign(b, { mode: 'capsized', capT: 0, wet: 0, wantR: false, righting: null, onPlane: false, colpoA: Math.abs(b.p) }); b.capsizes++; b.cause = perche(b); b.ev.push(['capsize', b.cause]); const alto = b.helmY * s < -.15; b.solo = { st: alto ? 'appeso' : 'cade', t: 0, x: P.xTim(b.aftH), z: K.quota(b.helmY) }; b.cmd.aft = 0; b.aft = 0; return; }
  if (!q) return; b.capT += dt; q.t += dt; if (b.wantR) b.rightT += dt; const s = b.capSide, giu = P.pale.find(p => p.che === 'deriva' && !p.ali), fondo = Math.abs(giu.basso) * .75 + .30, va = (k, v, r) => { q[k] += clamp(v - q[k], -r * dt, r * dt); }, passa = st => { q.st = st; q.t = 0; };
  if (b.colpoA && deg > 85) { b.dn.schianto(b.colpoA, b.piega, b.ev); b.colpoA = 0; } if (deg > 84) b.wet = Math.min(1, b.wet + dt / (P.albero.riempie || 38));
  if (q.st === 'cade') { b.abH = Math.max(0, b.abH - dt / .35); if (q.t > SU.cade) passa('acqua'); }
  else if (q.st === 'appeso') { b.abH = Math.max(.5, b.abH - dt); if (deg > 110) passa('cade'); else if (b.wantR) passa('scavalca'); else if (q.t > 6) passa('cade'); } // aggrappato alla falchetta alta: e' il momento buono per passare dall'altra parte senza bagnarsi
  else if (q.st === 'scavalca') { b.abH = Math.max(.5, b.abH - dt); va('z', -.3, 1); if (q.t > SU.scavalca) passa('deriva'); }
  else if (q.st === 'acqua') { b.abH = 0; if (b.wantR && q.t > SU.nuota) { passa('sale'); q.x = giu.x; q.z = -.45; b.helmY = -s * .1; } }
  else if (q.st === 'sale') { b.abH = .75 * smooth(0, SU.sale, q.t); if (q.t > SU.sale) passa('deriva'); }
  else if (q.st === 'deriva') { b.abH = Math.min(1, b.abH + dt / .8); b.cmd.der = 1; b.der = Math.min(1, b.der + dt * .8); const t = smooth(112, 150, deg); va('x', giu.x, .8); va('z', lerp(-fondo, -.35, t), .7); b.helmY += clamp((t > 0 ? s * t * K.bordo : -s * .1) - b.helmY, -.7 * dt, .7 * dt); if (deg < 60 && b.vsb * s < 0) passa('entra'); } // rovesciata del tutto: sta in piedi sul bordo e tira la deriva
  else if (q.st === 'entra') { const e = smooth(0, SU.entra, q.t); b.abH = 1; q.z = lerp(q.z, K.quota(.5), Math.min(1, dt * 3 * e + dt)); { const su = b.sb * s < 26 * D, y = su ? clamp(-(b.sb * 3.6 + b.vsb * 1.3), -.8, .8) : -s * .55, v = (su ? 1.5 : .9) * dt; b.helmY += clamp(y - b.helmY, -v, v); if (su) b.p *= 1 - 1.2 * dt; } if (deg > 78) passa('cade'); else if (q.t > SU.entra && deg < 26 && Math.abs(b.vsb) < .4) { b.solo = null; b.mode = 'sail'; b.righting = null; b.wantR = false; b.wet = 0; b.hist.length = 0; b.abH = 1; b.ev.push(['righted', false]); return; } }
  b.righting = q.st === 'entra' ? 'board' : q.st === 'deriva' ? 'pull' : q.st === 'sale' || q.st === 'scavalca' ? 'climb' : b.wantR ? 'swim' : null; if (Math.sign(b.sb) !== s && deg > 60) b.capSide = -s; // passata di la'
}
