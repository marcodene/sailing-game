// Un marinaio di prova, semplice, per qualunque scheda: tiene l'angolo al vento, sta fuori quanto serve per tenerla allo sbandamento che vuole, apre la randa quando non basta. Le regolazioni che non cambiano da un secondo all'altro (angolo d'attacco, vang, tesabase, cunningham, pesi, deriva) le trova `meglio`, provandole una per una in acqua piatta e vento fermo.
// Serve a misurare quanto va una barca, non a giocarci: il marinaio del gioco e' js/ai.js
import { Boat, DT, DEG as D, advice } from '../js/physics.js'; import { ScriptWind, KN, clamp, wrap } from '../js/wind.js';
export { Boat, DT, D, ScriptWind, KN, clamp };

export const DI_SERIE = { alfa: 15, vang: .5, out: .3, cun: 0, aft: 0, der: 1, sb: 2, jib: 1, boma: 90 }; // alfa: gradi d'attacco medi della randa; vola: si parte gia' sui foil; gennaker: vero se e' su, lo regola come il gioco consiglia; sb: gradi sottovento a cui la tiene; boma: non piu' aperto di cosi'
export class Marinaio {
  constructor(b, twa, o = {}) { this.b = b; this.twa = twa * D; this.o = { ...DI_SERIE, ...o }; this.i = 0; this.molla = 0; this.y = 0; this.fuori = false; }
  passo(dt = DT) {
    const b = this.b, P = b.scheda, K = b.K, o = this.o, c = b.cmd, w = b.windSide, lee = b.heelLee, v = -b.vsb * w, e = wrap(b.TWA - this.twa); if (b.mode !== 'sail') { if (!b.wantR && b.capT > 1) b.startRighting(); c.main = .1; this.molla = 20; return; }
    this.iv = clamp((this.iv || 0) + e * dt * .25, -.25, .25); c.rud = clamp(1.5 * e + this.iv - .55 * b.r, -.6, .6); // la prua
    // il peso: su una deriva sbandare un grado di troppo costa poco, dondolare costa molto
    const max = K.fuoriH * (o.fuori ?? 1), s = lee - o.sb * D; this.i = clamp(this.i + s * dt * 1.2, -.3, 1.2 * max); let y = this.i + 3.2 * s + 1.1 * v; const avanza = y - max; y = clamp(y, -.45, max); c.helmY = w * y;
    if (K.dueFili) { const T = P.dentroH; c.trapH = y > (c.trapH ? T - .2 : T + .05); if (c.trapH) { c.helmY = w * T; c.trapExtH = clamp((y - T) / (P.yTrapH - T), .12, 1); } } // due trapezi: finche' basta sta seduto sull'ala, poi esce anche lui
    if (K.due) { const q = clamp(y / max, -.3, 1); c.crewY = w * clamp(q * 2, -.5, 1) * P.dentro; c.trap = q > (c.trap ? .40 : .55); c.trapExt = clamp((q - .45) / .55, .15, 1); if (o.gennaker) { c.gen_up = true; c.gen = advice(b, this.a || (this.a = {})).gen; } }
    // la scotta: quando fuori del tutto non basta si apre, piano; e subito, in su e in giu', dietro a ogni sbandata
    this.molla = clamp(this.molla + (avanza > 0 ? 20 * avanza : 8 * avanza) * dt, 0, 30); const boma = b.giusto.main - o.alfa + clamp(this.molla + (s * 1.2 + v * .35) / D * (this.molla > .5 || s > 0 ? 1 : 0), 0, 38); c.main = K.limScotta(clamp(boma, 0, o.boma)); c.vang = o.vang; c.out = o.out; c.cun = o.cun; c.aft = o.aft; c.der = o.der;
    if (K.nj) c.jib = clamp(1 - (b.giusto.jib - 16 - P.fiocco.chiuso + this.molla * .5) / P.fiocco.corsa, 0, 1) * o.jib;
  }
}
// quanto va. S: scheda; kn, twa: vento e angolo. Restituisce medie degli ultimi secondi: nodi, VMG, sbandamento, scarroccio...
export function prova(S, kn, twa, o = {}, t1 = 55, t2 = 15) {
  const b = new Boat({ scheda: S, psi: (180 - twa) * D, u: Math.min(kn, 8) * .22 }); b.dn.on = false; const w = new ScriptWind(() => kn), M = new Marinaio(b, twa, o); b.TWA = twa * D; b.helmY = b.cmd.helmY = b.windSide * .3; b.boom = -b.windSide * clamp((twa - 25) * .65, 5, 85) * D; b.sMain = b.cmd.main = b.K.limScotta(Math.abs(b.boom) / D); if (o.gennaker) { b.holder = 'helm'; b.hoist = 1; b.cmd.gen_up = true; b.curl.fill(0); b.u = Math.min(kn, 14) * .4; if (kn > 12) { b.trap = 1; b.trapPhase = 'out'; b.cmd.trap = true; b.crewY = S.dentro * b.windSide; b.helmY = b.cmd.helmY = S.yCinghie * b.windSide; M.i = b.K.fuoriH; if (b.K.dueFili) { b.trapH = 1; b.trapPhaseH = 'out'; b.cmd.trapH = true; } } } if (o.vola) { b.u = 5.5; b.heave = .55; } o.prima?.(b, M); const n1 = Math.round(t1 / DT), n2 = Math.round(t2 / DT), R = { kn: 0, vmg: 0, sb: 0, sc: 0, molla: 0, y: 0, pitch: 0, twa: 0, awa: 0, plane: 0, rud: 0, h: 0, X: 0, R: 0, giu: 0 }; b.capsizes = 0;
  for (let i = 0; i < n1 + n2; i++) { M.passo(); b.step(DT, w, o.onde); if (b.capsizes) { R.giu = i * DT; R.kn = R.vmg = 0; return Object.assign(R, { b, M }); } if (i >= n1) { R.kn += Math.hypot(b.u, b.v) / KN / n2; R.vmg += b.vmg / n2; R.sb += b.heelLee / D / n2; R.sc += b.scarroccio / n2; R.molla += M.molla / n2; R.y += Math.abs(b.helmY) / n2; R.pitch += b.pitch / D / n2; R.twa += Math.abs(b.TWA) / D / n2; R.awa += Math.abs(b.AWA) / D / n2; R.plane += b.plane / n2; R.rud += b.rud * b.windSide / D / n2; R.h += b.heave / n2; R.R += b.f.drag / n2; } }
  return Object.assign(R, { b, M });
}
// le regolazioni migliori per quel vento: una alla volta, avanti e indietro, finche' non si guadagna piu'. voto(R): che cosa si cerca
const PASSO = { alfa: 3, vang: .2, out: .2, cun: .25, aft: .35, sb: 3, der: .25, twa: 3, boma: 8 }, FRA = { boma: [60, 100], alfa: [6, 24], vang: [0, 1], out: [0, 1], cun: [0, 1], aft: [-1, 1.2], sb: [-22, 14], der: [0, 1], twa: [30, 179] };
export function meglio(S, kn, twa, voto, o = {}, che = ['alfa', 'vang', 'out', 'cun', 'aft', 'sb'], giri = 3, t = [45, 12]) {
  let x = { twa, ...DI_SERIE, ...o }, best = prova(S, kn, x.twa, x, ...t), v = voto(best); const passi = { ...PASSO };
  for (let g = 0; g < giri; g++) { let mosso = false; for (const k of che) for (const q of [1, -1]) for (;;) { const y = { ...x, [k]: clamp(x[k] + q * passi[k], ...FRA[k]) }; if (y[k] === x[k]) break; const r = prova(S, kn, y.twa, y, ...t), w = voto(r); if (w > v + 1e-4) { v = w; x = y; best = r; mosso = true; } else break; } if (!mosso) for (const k of che) passi[k] /= 2; }
  return { ...best, x };
}
