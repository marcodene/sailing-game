// Chi regata dove l'acqua corre. La testa del computer (Race, js/ai.js e js/percorsi.js) ragiona nell'acqua ferma, ed e' giusto cosi': la barca e il vento che sente sono quelli dell'acqua. Quello che si muove, visto da li', sono boe, linea e riva.
// Percio' non si tocca la testa: le si fa vedere la barca dove la corrente l'avra' portata quando arriva alla boa (deriva). Le layline, l'ultima virata, il via e il giro di boa vengono giusti da soli, e man mano che la boa si avvicina lo spostamento va a zero.
// Il resto e' mestiere del posto: da che parte del campo si passa (corsia), boe che vengono incontro (scoglio), non finire a riva (staLargo). Nessun codice grafico, niente a caso.
import { clamp, lerp, wrap, KN } from './wind.js';
import { upTWA, dnTWA } from './ai.js';
import { bordo } from './luoghi.js';
const D = Math.PI / 180, C0 = {}, V0 = [0, 0], V1 = [0, 0], B0 = {}, B1 = {};

// velocita' nell'acqua a quell'andatura, m/s: quello che il marinaio al computer tiene davvero
const passo = (P, kn, twa, gen) => Math.max(.5, P.possibile(kn, twa / D, gen) * KN * .93), portante = (P, kn, gen) => { const s = P.marinaio?.senza; return gen ? dnTWA(kn, P) : (typeof s === 'function' ? s(kn) : s ?? 138) * D; };
// quanti secondi per fare dx, dy metri nell'acqua ferma: dritti se si puo', se no a bordi
function tempo(P, kn, twd, dx, dy, gen) {
  const d = Math.hypot(dx, dy); if (d < .5) return 0; const T = Math.abs(wrap(Math.atan2(dx, dy) - twd)), up = upTWA(kn, P), dn = portante(P, kn, gen);
  return T < up ? d * Math.cos(T) / (passo(P, kn, up) * Math.cos(up)) + 1.5 : T > dn ? d * Math.cos(T) / (passo(P, kn, dn, gen) * Math.cos(dn)) : d / passo(P, kn, T, gen && T > 104 * D);
}
// La corrente media fra due punti, m/s: qui, a meta' strada e la'
const media = (C, x0, y0, x1, y1, t, o) => { let a = 0, c = 0; for (const [q, w] of [[0, .3], [.5, .45], [1, .25]]) { C.in(lerp(x0, x1, q), lerp(y0, y1, q), t, C0); a += C0.cx * w; c += C0.cy * w; } o[0] = a; o[1] = c; return o; };

// Di quanti metri la corrente porta la barca da qui a quando arriva alla sua meta: est, nord. Prima del via la meta e' essere al proprio posto quando suona
export function deriva(R, e, ai, clock) {
  const b = e.b, C = R.corrente, o = e.corso ||= { gamba: '', t: 0, x: 0, y: 0 }, g = e.leg + e.lap + '.' + (e.k || 0); if (e.leg === 'fine') { o.x = o.y = 0; return o; }
  const [mx, my] = R.target(e), u = media(C, b.x, b.y, mx, my, b.t, V1); let t;
  if (e.leg === 'via' && clock < 0) t = -clock;
  else {
    const kn = (ai.twsS || b.w.tws) / KN, twd = ai.twdS ?? b.w.twd, dx = mx - b.x, dy = my - b.y, gen = !!b.scheda.gennaker && !ai.noGen, T = (x, y) => tempo(b.scheda, kn, twd, x, y, gen); if (o.gamba !== g || !(o.t > 0)) o.t = T(dx, dy); t = o.t;
    for (let i = 0; i < 3; i++) t = lerp(t, clamp(T(dx - u[0] * t, dy - u[1] * t), 0, 260), .6);
  }
  const salta = o.gamba !== g || e.leg === 'via' && clock < 0, k = salta ? 1 : .35; o.gamba = g; o.t = t; o.x += (u[0] * t - o.x) * k; o.y += (u[1] * t - o.y) * k; return o;
}
// La testa di sempre, con tutte le barche spostate di quel tanto. Le distanze fra una barca e l'altra restano quelle
export function nellAcqua(R, e, ai, clock, L, fai) { const o = deriva(R, e, ai, clock), Q = [e.b, ...L], P = Q.map(q => [q.x, q.y]); R.sposta = o; for (const q of Q) { q.x += o.x; q.y += o.y; } try { fai(); } finally { Q.forEach((q, i) => { [q.x, q.y] = P[i]; }); R.sposta = null; } }

// Una boa ferma sul fondo, vista da chi va con l'acqua, si muove: dove sara' a ogni passo dei prossimi dieci secondi, o null se le si passa lontano. V, s, c: quanto va la barca nell'acqua e dove
export function scoglio(R, b, x, y, q, V, s, c, n, h) { const o = R.sposta, cx = b.w.cx || 0, cy = b.w.cy || 0, dx = x + (o ? o.x : 0) - b.x, dy = y + (o ? o.y : 0) - b.y, vx = V * s + cx, vy = V * c + cy, k = clamp((dx * vx + dy * vy) / (vx * vx + vy * vy + .01), 0, 9), r = q + .8 * Math.hypot(cx, cy); if (k > 7 || Math.hypot(dx - vx * k, dy - vy * k) > r) return null; const X = [], Y = []; for (let i = 0; i < n; i++) { X.push(dx - cx * i * h); Y.push(dy - cy * i * h); } return { x: X, y: Y, q: r }; }

// Da che parte passare. Si prova a fare la gamba in sette corsie, da una layline all'altra, e si guarda quanto ci si mette con la corrente che c'e' in ognuna: fuori nel fiume quando porta, sotto riva quando e' contro.
// Torna le abitudini di chi naviga (ai.modo) con le corsie che convengono oggi; se fra una parte e l'altra non cambia quasi niente ognuno resta alle sue. SA: quanto ci crede chi e' alle prime armi, chi e' buono, chi e' esperto
const CORSIE = [-.9, -.6, -.3, 0, .3, .6, .9], OGNI = 5, VALE = 2.5;
export function corsia(R, e, ai) {
  const M = ai.modo, b = e.b, fine = e.leg === 'arrivo', su = fine || e.leg === 'bolina', giu = e.leg === 'poppa'; if (!su && !giu || !(b.mode === 'sail')) return M; const S = e.lato ||= { quando: -99, gamba: '', x: null, M: null }, g = e.leg + e.lap; if (S.gamba === g && b.t - S.quando < OGNI) return S.M || M; S.quando = b.t; S.gamba = g;
  const o = R.sposta, X = b.x - (o ? o.x : 0), Y = b.y - (o ? o.y : 0), [a0, r0] = R.ar(X, Y), [mx, my] = R.target(e), [aM, rM] = R.ar(mx, my), m = su ? aM - a0 : a0 - aM; if (m < 45) return S.M || M;
  const P = b.scheda, kn = (ai.twsS || b.w.tws) / KN, gen = !!P.gennaker && giu, ang = su ? upTWA(kn, P) + 3 * D : portante(P, kn, gen), v = passo(P, kn, ang, gen), av = v * Math.abs(Math.cos(ang)), la = v * Math.sin(ang), n = 12, h = m / n, T = CORSIE.map(x => {
    let r = r0, a = a0, t = 0; for (let i = 0; i < n; i++) { a += (su ? h : -h) * .5; const [px, py] = R.pt(a, r); R.corrente.in(px, py, b.t, C0); const va = Math.max(.25, av + (su ? 1 : -1) * (C0.cx * R.up[0] + C0.cy * R.up[1])), k = la / va, dt = h / va, resta = Math.abs(aM - a), W = k * resta, dove = clamp(rM + x * W, rM - W, rM + W); r += clamp(dove - r, -k * h, k * h) + (C0.cx * R.rt[0] + C0.cy * R.rt[1]) * dt * .5; t += dt; a += (su ? h : -h) * .5; if (R.luogo?.riva) { const q = bordo(R.luogo, ...R.pt(a, r), B0); if (q.d < 12) t += (12 - q.d) * .12; } } return t; });
  let j = 0; for (let i = 1; i < T.length; i++) if (T[i] < T[j]) j = i; const suo = M?.[su ? 'corsia' : 'poppa'], centro = suo ? clamp((suo[0] + suo[1]) / 2, -.9, .9) : 0, qui = T[clamp(Math.round((centro + .9) / .3), 0, 6)], sa = { principiante: .35, buono: .85, esperto: 1 }[ai.liv] ?? .85; S.T = T; S.x = CORSIE[j]; S.vale = qui - T[j];
  if (S.vale < VALE) { S.M = null; return M; } const x = lerp(centro, CORSIE[j], sa), z = fine ? (aM - a0) / Math.max(1, R.len - a0) : 1, L = [Math.max(-1.05, x - .2) * z, Math.min(1.05, x + .2) * z]; // z: la testa misura le corsie dalla boa di bolina anche quando si va all'arrivo
  S.M = { ...M, [su ? 'corsia' : 'poppa']: L, salto: Math.max(9, M?.salto ?? 9), pausa: Math.max(18, M?.pausa ?? 18) }; return S.M; // un salto di vento non vale piu' della corrente
}

// Vicino a riva, o al limite del campo: se fra pochi secondi non c'e' piu' acqua si gira, sempre che di la' ci si allontani
export function staLargo(R, e, ai) {
  const L = R.luogo, b = e.b, g = ai.goal; if (!L || !L.riva || b.mode !== 'sail' || ai.man) return; const o = bordo(L, b.x, b.y, B1), v = b.sulFondo(V0), fuori = v[0] * o.nx + v[1] * o.ny, su = Math.abs(b.TWA) < 95 * D, ci = su ? 4.2 : b.hoist > .5 ? 6.5 : 5; if (!(fuori > .25) || o.d > fuori * ci + 5) return;
  const w = b.windSide, a = Math.abs(b.TWA), V = Math.hypot(b.u, b.v), h = b.w.twd + w * a, x = Math.sin(h) * V + (b.w.cx || 0), y = Math.cos(h) * V + (b.w.cy || 0); g.hold = g.frena = false; if (x * o.nx + y * o.ny < fuori - .3) { if (ai.manT > 2.5) { g.side = -w; g.mode = su ? 'bolina' : 'lasco'; g.twa = null; } } else { g.mode = 'libero'; g.side = w; g.twa = clamp(a + (su ? 1 : -1) * 35 * D, 45 * D, 165 * D); } // di la' e' uguale: si gira la prua lungo la riva
}

// Da dove si parte perche' fra s secondi, andando come nell'acqua ferma, si sia dove si sarebbe la': tanto piu' su o piu' giu' quanto la corrente porta. E se la corrente e' di traverso il vento sull'acqua gira di qualche grado (R.storto): gira anche la strada, attorno al punto della linea dove si va. Mai oltre la linea, mai a riva.
// q: un posto della griglia (Race.posto): p, est e nord, e taglio, dove si passa la linea
export function aMonte(R, q, s, t = 0) { const C = R.corrente; let p = q.p; if (!C) return p; if (R.storto && q.taglio) { const [a, b] = q.taglio, dx = p[0] - a, dy = p[1] - b, c = Math.cos(R.storto), n = Math.sin(R.storto); p = [a + dx * c + dy * n, b - dx * n + dy * c]; } let [x, y] = p; for (let i = 0; i < 2; i++) { C.in((x + p[0]) / 2, (y + p[1]) / 2, t, C0); x = p[0] - C0.cx * s; y = p[1] - C0.cy * s; } [x, y] = R.indietro(x, y, 9); if (R.luogo?.riva) { const o = bordo(R.luogo, x, y, B0); if (o.d < 15) { x -= o.nx * (15 - o.d); y -= o.ny * (15 - o.d); } } return [x, y]; }
// quanto in fretta ci si avvicina a un punto fermo sul fondo, m/s
export function versoLa(b, x, y) { const v = b.sulFondo(V0), dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy) || 1; return (v[0] * dx + v[1] * dy) / d; }
