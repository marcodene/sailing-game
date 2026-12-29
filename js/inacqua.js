// Chi e' caduto in acqua ed e' libero nel lago. Sta nelle coordinate del mondo: le onde lo alzano e lo spostano, nuota verso la barca piano come si nuota con muta e giubbino, si attacca se la barca e' vicina e quasi ferma, risale e riprende il suo posto.
// Una barca che cammina non si raggiunge: bisogna tornare a prenderlo. Nessun codice grafico, niente a caso.
import { clamp, lerp, smooth, wrap } from './wind.js';
// m/s: scatto di pochi secondi e passo che si tiene (0,4-0,5 misurati in acqua fredda e vestiti, docs/FONTI.md; qui muta e pochi metri); riserva: secondi di scatto; presa: velocita' a cui si riesce ad afferrare lo scafo (3-3,5 nodi per una cima); molla: a cui le mani cedono; sale: a cui l'acqua tira giu' quanto le braccia tirano su, piu' piano si va prima si sale; tSale: secondi per salire (stima); tuffo: secondi prima di tornare a galla e capire dov'e' la barca
export const NUOTO = { scatto: 1.0, passo: .6, riserva: 16, presa: 1.6, molla: 2.1, sale: 2.0, tSale: 3.2, tuffo: 1.1 };
const _o = new Float64Array(8), _e = new Float64Array(4), _c = {}, CONTATTO = .62; // _c: la corrente dove sta chi nuota; le velocita' di tutti sono quelle nell'acqua
// l'acqua in quel punto: quota, e quanto corre verso est e verso nord. Dentro un frangente corre con l'onda
const acqua = (W, x, y, t, o) => { if (!W) { o.h = o.x = o.y = o.b = 0; return o; } W.fila(x, y, t, 0, 1, 1, 1, _o, _e); o.h = _o[0]; o.x = _o[4]; o.y = _o[3]; o.b = _e[1]; return o; }, _w = { h: 0, x: 0, y: 0, b: 0 };
export const quotaAcqua = (W, x, y, t) => acqua(W, x, y, t, _w).h;

// una persona in acqua. st: tuffo, galla, nuota, tiene (attaccato allo scafo), sale; t: secondi in quello stato; q: a che punto e' della risalita; x, y, psi: dove e' e dove guarda; v: quanto nuota; lato: da che parte dello scafo sta (0 a poppa); gx, gy: dove lo tiene; fuori: da quanti secondi e' caduto; gira, forza: come nuota chi gioca
export const persona = o => ({ st: 'tuffo', t: 0, q: 0, x: 0, y: 0, psi: 0, v: 0, vx: 0, vy: 0, lato: 0, gx: 0, gy: 0, fuori: 0, fiato: 1, molla: 0, gira: 0, forza: 0, mio: 0, h: 0, ...o });
// k: chi, 'helm' o 'crew'. x, y: dove cade; vx, vy: con che velocita'
export function cadeInMare(b, k, x, y, vx, vy) {
  const ab = k === 'helm' ? 'abH' : 'abC'; b.uomo[k] = persona({ x, y, psi: b.psi, vx, vy }); b[ab] = 0; b.cmd[k === 'helm' ? 'helmY' : 'crewY'] = 0; if (k === 'crew') { b.trap = 0; b.trapPhase = 'in'; b.cmd.trap = false; b.cede = b.cedeV = 0; } else { b.trapH = 0; b.trapPhaseH = 'in'; b.cmd.trapH = false; b.cedeH = b.cedeVH = 0; } b.ev.push(['mare', k]); return b.uomo[k];
}
// il punto dello scafo piu' vicino a (a avanti, l a dritta): fianchi dallo specchio a mezza prua, e lo specchio
const vicino = (b, a, l, o) => { const I = b.scheda.ingombro, sp = I.specchio, x = clamp(a, sp, I.fianco), w = b.K.latoY(clamp(x, b.K.fette.x0, I.stretto)), s = Math.sign(l) || 1; if (a < sp && Math.abs(l) < w) { o.x = sp; o.y = l; } else if (Math.abs(l) >= w) { o.x = x; o.y = s * w; } else { const d = w - Math.abs(l), p = a - sp; if (p < d) { o.x = sp; o.y = l; } else { o.x = x; o.y = s * w; } } o.dentro = a > sp && a < I.dentro && Math.abs(l) < w; return o; }, _v = {};

export function inMare(b, k, dt, waves, Q) {
  const u = b.uomo[k], sp = Math.sin(b.psi), cp = Math.cos(b.psi), cph = Math.cos(b.phi), w = acqua(waves, u.x, u.y, b.t, _w), ab = k === 'helm' ? 'abH' : 'abC', posto = k === 'helm' ? 'helmY' : 'crewY'; u.t += dt; u.fuori += dt; u.h = w.h;
  const bx = b.u * sp + b.v * cph * cp, by = b.u * cp - b.v * cph * sp, vento = b.w.tws * .012, ax = w.x - Math.sin(b.w.twd) * vento, ay = w.y - Math.cos(b.w.twd) * vento, corre = Math.hypot(bx - w.x, by - w.y); // corre: quanto va forte la barca sull'acqua, li'. Il vento spinge anche chi galleggia, poco
  const dx = u.x - b.x, dy = u.y - b.y, a = dx * sp + dy * cp, l = dx * cp - dy * sp, g = vicino(b, a, l, _v), da = g.x - a, dl = g.y - l, d = Math.hypot(da, dl); u.d = g.dentro ? 0 : d;
  if (u.st === 'tiene' || u.st === 'sale') { aggrappato(b, u, k, dt, waves, Q, corre, sp, cp, w); return; }
  if (u.st === 'tuffo') { const V = Math.hypot(u.vx - ax, u.vy - ay), f = 1 / (1 + 2.2 * V * dt); u.vx = ax + (u.vx - ax) * f; u.vy = ay + (u.vy - ay) * f; u.v = 0; if (u.t > NUOTO.tuffo) { u.st = 'galla'; u.t = 0; } }
  else {
    // dove sara' il punto a cui attaccarsi quando ci arriva: se la barca gli viene incontro le va incontro
    const va = NUOTO.passo + .3, T = clamp(d / va, 0, 7), Tx = b.x + g.x * sp + g.y * cp + (bx - ax) * T * .8, Ty = b.y + g.x * cp - g.y * sp + (by - ay) * T * .8, ex = Tx - u.x, ey = Ty - u.y, e = Math.hypot(ex, ey) + 1e-6, verso = Math.atan2(ex, ey), scappa = corre > 1.3 && d > 9 && ((dx * (bx - ax) + dy * (by - ay)) < 0 || d > 30), vuole = (corre < 1.6 || d < 14) && !scappa && d < 90;
    if (u.gira) { u.psi = wrap(u.psi + u.gira * 1.7 * dt); u.mio = 3; } else { u.mio = Math.max(0, u.mio - dt); if (!u.mio) u.psi = wrap(u.psi + clamp(wrap(verso - u.psi), -2.4 * dt, 2.4 * dt)); }
    const va2 = u.forza < 0 ? 0 : u.mio || u.forza > 0 || vuole, tira = va2 && (u.forza > 0 || !u.mio && d < 12) && u.fiato > 0; u.fiato = clamp(u.fiato + (tira ? -dt / NUOTO.riserva : va2 ? dt / 120 : dt / 40), 0, 1); const dritto = u.mio ? 1 : smooth(1.4, .5, Math.abs(wrap(verso - u.psi))), V = va2 ? lerp(NUOTO.passo, NUOTO.scatto, tira ? smooth(0, .15, u.fiato) : 0) * dritto * (1 - .8 * w.b) : 0; u.v += clamp(V - u.v, -1.5 * dt, .9 * dt); u.vx = ax + Math.sin(u.psi) * u.v; u.vy = ay + Math.cos(u.psi) * u.v; const st = u.v > .15 ? 'nuota' : 'galla'; if (st !== u.st) { u.st = st; u.t = 0; }
    if ((d < CONTATTO || g.dentro) && corre < NUOTO.presa && b.mode === 'sail') { u.st = 'tiene'; u.t = 0; u.v = 0; u.gx = g.x; u.gy = g.y; u.lato = g.x < b.scheda.ingombro.specchio + .06 ? 0 : Math.sign(g.y) || 1; u.molla = 0; }
  }
  u.x += u.vx * dt; u.y += u.vy * dt; if (b.corrente) { const C = b.corrente.in(u.x, u.y, b.t, _c); u.x += C.cx * dt; u.y += C.cy * dt; } if (g.dentro && u.st !== 'tiene') { const p = d + .25, q = d > 1e-3 ? p / d : 0; u.x += (da * sp + dl * cp) * q; u.y += (da * cp - dl * sp) * q; } // lo scafo gli e' passato addosso: scivola fuori
}
// attaccato allo scafo: frena la barca dalla sua parte, si sposta fino a dove si riesce a salire, e sale. Sottovento non si sale, la barca verrebbe addosso: si va allo specchio di poppa. Dal lato il prodiere sale davanti e il timoniere dietro, dove l'altro non e' seduto
function aggrappato(b, u, k, dt, waves, Q, corre, sp, cp, w) {
  const SP = b.scheda.ingombro.specchio, su = b.scheda.risale, ab = k === 'helm' ? 'abH' : 'abC', posto = k === 'helm' ? 'helmY' : 'crewY', giu = u.lato && u.lato !== b.windSide, vaX = giu || !u.lato ? SP : clamp(u.gx, ...su[k]), sx = vaX - u.gx, m = Math.min(Math.abs(sx), .7 * dt); u.gx += Math.sign(sx) * m; if (u.gx < SP + .04) { u.lato = 0; u.gy += clamp(clamp(u.gy, -.42, .42) - u.gy, -.7 * dt, .7 * dt); } else if (u.lato) u.gy = u.lato * b.K.latoY(u.gx);
  const oy = u.lato ? u.lato * .28 : 0, ox = u.lato ? 0 : -.30, a = u.gx + ox, l = (u.gy + oy) * Math.cos(b.phi); u.x = b.x + a * sp + l * cp; u.y = b.y + a * cp - l * sp; if (b.corrente) { u.x += b.w.cx * dt; u.y += b.w.cy * dt; } u.vx = b.u * sp + b.v * cp; u.vy = b.u * cp - b.v * sp; u.psi = u.lato ? wrap(b.psi - u.lato * Math.PI / 2) : b.psi;
  { const ub = b.u - (w.x * sp + w.y * cp), vb = b.v - (w.x * cp - w.y * sp), V = Math.hypot(ub, vb), f = 50 * V * (1 - .8 * u.q), X = -f * ub, Y = -f * 2 * vb; Q.X += X; Q.Y += Y; Q.N += a * Y - l * X; Q.si = true; } // mezzo corpo in acqua, per il lungo: 0,10 m2
  u.molla = corre > NUOTO.molla ? u.molla + dt : 0; if (u.molla > .8 || b.mode !== 'sail') { u.st = 'nuota'; u.t = 0; u.q = 0; b[ab] = 0; return; }
  if (u.st === 'tiene') { if (u.t > .6 && Math.abs(vaX - u.gx) < .05 && corre < NUOTO.sale && Math.abs(b.sb) < .6) { u.st = 'sale'; u.t = 0; u.q = 0; } return; }
  u.q = clamp(u.q + dt / NUOTO.tSale * (1 - (corre / NUOTO.sale) ** 2), 0, 1); if (!u.q && u.t > .5) { u.st = 'tiene'; u.t = 0; b[ab] = 0; return; } b[ab] = smooth(.30, .85, u.q); b[posto] = u.lato ? u.lato * lerp(su.y[0], su.y[1], u.q) : clamp(u.gy, -.4, .4) * lerp(1, .5, u.q); b.cmd[posto] = b[posto]; const [x0, dx] = b.scheda.daX.crew, f = u.lato ? clamp((x0 - u.gx) / dx, -1, 1) : 1; if (k === 'helm') b.aftH = u.lato ? 0 : 1; else b.aftC = f; // piu' la barca corre piu' l'acqua lo tira giu'
  if (u.q >= 1) { b[ab] = 1; b.uomo[k] = null; b.ripreso(k, u.fuori); }
}
