// Le pale: tutto cio' che sta sott'acqua e spinge di taglio. Deriva, timone, e i foil orizzontali coi flap: la stessa formula per tutte, cambia solo dove stanno, da che parte guardano e quanto sono grandi. Nessun codice grafico; i numeri di ogni barca stanno nella sua scheda (js/barche/).
// La forza viene dalla velocita' dell'acqua in quel punto: la barca che va, scarroccia, gira, sbanda, beccheggia e sussulta, e l'onda che passa
// Fonti: portanza e resistenza indotta di un'ala finita (linea portante); superficie libera, montante e giunzione dei foil a T: Day, Cocard, Troll 2019, prove in vasca su un foil di Moth; docs/BARCA.md
import { clamp, lerp, smooth } from './wind.js';
const RW = 1000, PI = Math.PI;

// Profilo di una pala corta e simmetrica. a: gradi d'attacco in radianti, col segno; tardi: pala piu' corta, stalla piu' tardi. Oltre lo stallo e' una lastra di traverso
const F = { cl: 0, cd: 0 };
export function profilo(a, slope, AR, tardi = 0) {
  const s = Math.sign(a) || 1, b = Math.min(Math.abs(a), Math.PI - Math.abs(a));
  const lin = Math.min(slope * b, 1.12), st = smooth(.27 + tardi, .46 + tardi, b);
  const plate = 1.15 * Math.sin(2 * b);
  F.cl = s * (lin * (1 - st) + plate * .85 * st);
  F.cd = .0095 + lin * lin * (1 - st) / (Math.PI * AR * .9) + 1.6 * Math.sin(b) ** 2 * st;
  return F;
}
// portanza per radiante di una pala di allungamento efficace AR
export const pendenza = AR => 2 * PI / (1 + 2.06 / AR);

// Un foil vicino alla superficie rende meno: l'acqua sopra e' poca e si gonfia invece di spingere. h: profondita', c: corda, b: apertura (Day 2019, formule 13-16). kl: quanto resta della portanza, ki: quanto cresce la resistenza indotta
const P = { kl: 1, ki: 1 };
export function pelo(h, c, b) { const AR = b / c, k = (16 * (h / c) ** 2 + 1) / (16 * (h / c) ** 2 + 2), s = 1 / (1 + 12 * h / b); P.kl = (1 + 2 / AR) / (1 + 2 * k * (1 + s) / AR); P.ki = 1 + s; return P; }

// --- una pala nella sua acqua -------------------------------------------------------------------------------------------------------
// p, dalla scheda: x dove sta il quarto di corda, y di lato, alto e basso: quote dei due capi (metri dal pelo a barca carica), c corda media, cd0 attrito e forma, sp spessore (m). ali: vero per un foil orizzontale, allora b e' l'apertura, gamma quanto e' inclinato (radianti), i0 calettamento, a0 angolo di portanza nulla, clM, st stallo
// attaccata: vero se in alto finisce contro lo scafo, che le fa da specchio; specchio falso per un timone appeso a poppa
// W: { hp quota dell'acqua li' sopra; z0 quota dell'origine della barca li'; cf, sf coseno e seno dello sbandamento; u, vy, vz velocita' della pala nell'acqua (avanti, a dritta e in su, assi della barca) al suo centro }. inc: angolo dato da timone o flap. O: forza lungo la barca, di lato e in su (assi della barca), e a che quota
export const O0 = () => ({ X: 0, Y: 0, Z: 0, z: 0, a: 0, cl: 0, A: 0, bagnata: 0 });
export function pala(p, W, inc, giu, O) {
  O.X = O.Y = O.Z = O.a = O.cl = O.A = 0; O.z = p.basso; if (p.ali) return ala(p, W, inc, O);
  // quanta ne resta in acqua: giu 0..1 quanto e' abbassata; la quota di un punto z sulla mezzeria della barca e' z0 + z cos
  const span = (p.alto - p.basso) * giu, basso = p.alto - span, cima = W.cf > .05 ? (W.hp - W.z0) / W.cf : W.hp > W.z0 ? 9 : -9, su = Math.min(p.alto, cima), b = su - basso; if (b <= .01 || p.rotta) return O; O.bagnata = b / (p.alto - p.basso);
  const fuori = smooth(p.alto + .02, p.alto - .06, cima), AR = b / p.c * lerp(p.attaccata ? 2 : 1.45, 1.15, fuori), A = b * p.c, V2 = W.u * W.u + W.vy * W.vy, q = .5 * RW * V2, in0 = Math.atan2(W.vy, Math.abs(W.u) + .02), f = profilo(inc - in0, pendenza(AR), AR, .10 * smooth(3.5, 1.5, AR)), c = Math.cos(in0), s = Math.sin(in0);
  // buca il pelo dell'acqua: fa spruzzo, e veloce e carica si tira dietro l'aria (Day 2019: cd .54 sullo spessore al quadrato)
  const vent = fuori > 0 ? 1 - .75 * fuori * smooth(.55, .95, Math.abs(f.cl)) * smooth(3, 6, Math.abs(W.u)) : 1, cl = f.cl * vent, cd = (p.cd0 - .0095) + f.cd, sp = fuori * .54 * p.sp * p.sp * q;
  O.X = (q * A * (-cl * s - cd * c) - sp) * Math.sign(W.u || 1); O.Y = q * A * (cl * c - cd * s); O.z = su - .43 * b; O.a = in0; O.cl = cl; O.A = A; return O;
}
// un foil orizzontale: spinge in su
function ala(p, W, inc, O) {
  const cg = Math.cos(p.gamma || 0), sg = Math.sin(p.gamma || 0), h = W.hp - (W.z0 + p.basso * W.cf - (p.y || 0) * W.sf), imm = smooth(0, .55 * p.c, h); if (imm <= 0 || p.rotta) return O; const k = pelo(Math.max(.02, h), p.c, p.b), AR = p.b / p.c, vn = W.vz * cg + W.vy * sg, V2 = W.u * W.u + vn * vn, q = .5 * RW * V2 * p.b * p.c * imm, in0 = Math.atan2(vn, Math.abs(W.u) + .05);
  const a = inc + (p.i0 || 0) - in0, m = 2 * PI * .95 / (1 + 2 / AR) * k.kl, lin = m * (a - p.a0), st = smooth(p.st, p.st + .16, Math.abs(a - p.a0 * .5)), cl = clamp(lin, -p.clM * .7, p.clM) * (1 - st) + .95 * Math.sin(2 * a) * st, cd = p.cd0 + .006 * cl * cl + cl * cl * k.ki / (PI * AR * .92) + 1.3 * Math.sin(a) ** 2 * st + .25 * cl * cl * Math.exp(-2 * h * 9.81 / Math.max(1, W.u * W.u)) * p.c / Math.max(.3, 12 * h) + (17 * (p.sp / p.c) ** 2 - .05) * p.sp * p.sp / (p.b * p.c); // attrito, indotta, onda e giunzione col montante
  const n = q * (cl * Math.cos(in0) - cd * Math.sin(in0)); O.X = q * (-cl * Math.sin(in0) - cd * Math.cos(in0)); O.Z = n * cg; O.Y = n * sg; O.z = p.basso; O.a = a; O.cl = cl; O.A = p.b * p.c * imm; O.bagnata = imm; return O;
}
