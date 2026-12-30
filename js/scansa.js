// Stare in mezzo a una flotta: chi deve dare acqua la da' per tempo, e chi ha ragione all'ultimo si scansa lo stesso. Vale per chi va forte (due trapezi) e per tutti fuori dal Garda; sul Garda il 29er tiene la testa di sempre (Race.evita, js/ai.js): le regate di prima devono venire uguali
// Due 49er che si incrociano si vengono addosso a venticinque nodi: da novanta metri sono sette secondi. Percio' si guarda avanti dieci secondi, e di ogni barca si immagina quello che fara' davvero, non quello che sta facendo: chi gira la boa di bolina subito dopo poggia, chi ha il gennaker in raffica non va dove punta ma piu' giu'.
// Lo spazio si misura fra gli scafi, non fra i centri: due barche che corrono affiancate stanno bene a due metri, due che si incrociano no
import { clamp, lerp, smooth, wrap, KN } from './wind.js';
import { precedenza, incrocio } from './urti.js';
import { scoglio } from './stratega.js';
import { upTWA, dnTWA } from './ai.js';
const D = Math.PI / 180, H = .45, N = 23, VISTA = 95; // H: secondi di un passo; VISTA: metri
const POGGIA = .38, ORZA = .24; // radianti al secondo. Misurati sul 49er a 13 e a 18 nodi: per mezzo secondo non succede niente, poi si poggia a ventidue gradi al secondo e si orza a tredici; a vele lasche dopo due secondi si va ancora a tre quarti, dopo quattro a un terzo; virando si resta a meta' velocita' per cinque secondi
const lista = o => (!o ? [] : Array.isArray(o) ? o : [o]), MIS = new Map();
export const inFlotta = (R, b) => b.K.dueFili || !!R.luogo;
// mezza lunghezza e mezza larghezza dello scafo, ali comprese; col gennaker su il palo sporge
const scafo = b => { const P = b.scheda; let q = MIS.get(P); if (!q) MIS.set(P, q = [Math.max(...P.urti.contorno.map(p => Math.abs(p[0]))), Math.max(...P.urti.contorno.map(p => p[1]))]); return [q[0] + (b.hoist > .3 ? .9 : .15), q[1]]; };
// quanto sporge uno scafo con la prua verso (s, c) dalla parte (nx, ny)
const sporge = (q, s, c, nx, ny) => { const a = nx * s + ny * c; return Math.sqrt(q[0] * q[0] * a * a + q[1] * q[1] * (1 - a * a)); };

// La boa di bolina da lasciare a sinistra, se e' la mia prossima: [x, y], o null
const boaAlta = (R, e) => { const m = R.mira(e); return m.boa && m.lato <= 0 && R.andatura(e.e || e) === 'su' ? m.p : null; };
// passata la boa, mure a dritta, si poggia. x, y: metri; il campo e' quello di R
const passata = (R, M, x, y) => { const dx = x - M[0], dy = y - M[1], a = dx * R.up[0] + dy * R.up[1], r = dx * R.rt[0] + dy * R.rt[1]; return a > -4 && a < 26 && r < 1 && r > -26; };
// i nodi che quella barca puo' fare a quell'andatura, in m/s: chi ha appena virato va piano adesso, ma fra quattro secondi no
const passo = (P, kn, twa, gen) => Math.max(1, P.possibile(kn, twa / D, gen) * KN * .93);
// Dove sara' un'altra barca a ogni passo, vista da b, e dove guardera' la sua prua: finisce la curva che sta facendo e tira dritto. q: metri d'acqua che le si lasciano
// piano: la stessa barca che gira meno di quello che sembra. Chi le passa vicino deve stare fuori da tutte e due le strade
function futuro(R, o, b, M, piano = false) {
  const lO = o.v * Math.cos(o.sb), r = clamp(o.r || 0, -.7, .7), X = [o.x - b.x], Y = [o.y - b.y], S = [Math.sin(o.psi)], C = [Math.cos(o.psi)], gira = M && o.mode === 'sail' && o.windSide > 0 && Math.abs(o.TWA) < 100 * D && Math.hypot(o.x - M[0], o.y - M[1]) < 45; let h = o.psi, giu = false, u = o.u; const va = o.mode === 'sail' ? passo(o.scheda, o.w.tws / KN, clamp(Math.abs(o.TWA), 46 * D, 165 * D), o.hoist > .5) : 0, attesa = Math.abs(o.TWA) < 40 * D ? 3 : 0;
  for (let k = 1; k < N; k++) { if (va > u && k > attesa) u += (va - u) * H / 2.4; const x = X[k - 1], y = Y[k - 1]; if (gira && !giu && passata(R, M, b.x + x + (b.w.cx || 0) * k * H, b.y + y + (b.w.cy || 0) * k * H)) giu = true; const p = piano ? .15 : POGGIA; if (giu) h -= clamp(wrap(h - (o.w.twd - 138 * D)), -p, p) * H; else h = o.psi + (piano ? 0 : r * Math.min(k * H, 1.6) * .8); const s = Math.sin(h), c = Math.cos(h); X.push(x + (u * s + lO * c) * H); Y.push(y + (u * c - lO * s) * H); S.push(s); C.push(c); }
  return { x: X, y: Y, s: S, c: C, q: 2, f: scafo(o), curva: gira || Math.abs(r) > .12 };
}
const fermo = (dx, dy, q) => ({ x: Array(N).fill(dx), y: Array(N).fill(dy), s: null, q }), corsa = b => { const l = b.v * Math.cos(b.sb), s = Math.sin(b.psi), c = Math.cos(b.psi); return [b.u * s + l * c, b.u * c - l * s]; };
// metri d'acqua fra me, che al passo k sono in (x, y) con la prua verso (s, c), e quella barca. dietro: chi le passa davanti alla prua ne vuole di piu', che basta un filo di velocita' in meno
const acqua = (F, o, k, x, y, s, c) => { const dx = x - o.x[k], dy = y - o.y[k], d = Math.hypot(dx, dy) || 1e-3; if (!o.s) return d; const nx = dx / d, ny = dy / d, g = d - sporge(F, s, c, nx, ny) - sporge(o.f, o.s[k], o.c[k], nx, ny), storto = 1 - Math.abs(s * o.s[k] + c * o.c[k]); return storto > .18 && nx * o.s[k] + ny * o.c[k] > .35 ? g - 1.5 : g; };

export function scansa(R, e, ai, altri, forza) {
  if (ai.man) return false; const b = e.b, g = ai.goal, w = b.windSide, gen = b.hoist > .3, L = lista(altri), mi = R.mira(e), [ma, mr] = mi.p, db = Math.hypot(b.x - ma, b.y - mr), zona = mi.boa && db < 24, V0 = Math.max(1.2, Math.hypot(b.u, b.v)), sb = Math.sin(b.psi), cb = Math.cos(b.psi), M = boaAlta(R, e), Q = [], vb = corsa(b), spazio = ai.modo?.spazio ?? 1, F = scafo(b); let io = false;
  for (const o of L) {
    const I = incrocio(b, o); if (I.dist > VISTA) continue; const giro = !!o.in360; let chi = o.mode !== 'sail' || giro ? 1 : precedenza(b, o, { penA: e.pen > 0, penB: false }).chi;
    // alla boa passa prima chi ci e' piu' vicino (regola 18); di bolina, su mure opposte, no
    if (zona && !(e.pen > 0) && o.mode === 'sail' && !giro && (!M || o.windSide === w)) { const d = Math.hypot(o.x - ma, o.y - mr); if (d < 24 && Math.abs(d - db) > .6) chi = db - d; }
    const vo = Math.hypot(o.u, o.v), piantato = V0 > 2.4 && vo < 2.6 && vo < V0 * .55 || o.mode === 'sail' && (Math.abs(o.TWA) < 40 * D || Math.abs(o.TWA) > 164 * D), mio = chi > 0 || !!forza || piantato, // chi va piano, vira o stramba non si puo' scansare: gli si gira al largo anche se avrebbe torto
      va = corsa(o), vr = Math.hypot(va[0] - vb[0], va[1] - vb[1]), P = futuro(R, o, b, M); let presto = 99, stretto = 99; for (let k = 0; k < N; k++) { const q = acqua(F, P, k, vb[0] * k * H, vb[1] * k * H, sb, cb); if (q < stretto) { stretto = q; if (q < 4) presto = Math.min(presto, k * H); } }
    if (mio ? !e.dev && stretto > 9 && !M : presto > 3 + .25 * Math.max(0, V0 - 3) || stretto > 1.3) continue; // chi ha ragione tiene la rotta, e si scansa solo quando ormai l'altro non ce la fa piu'
    P.q = mio ? (chi > 0 || forza ? 2.6 * spazio : 1.8) * (zona ? .75 : 1) + clamp(.28 * (vr - 4), 0, 2.6) + (giro ? 3 : 0) : 1.2; Q.push(P); if (P.curva && mio) { const P2 = futuro(R, o, b, M, true); P2.q = P.q; Q.push(P2); } io ||= mio;
  }
  for (const [x, y, q] of R.scogli(e)) { if (R.corrente) { const p = scoglio(R, b, x, y, q, V0, sb, cb, N, H); if (p) { Q.push(p); io = true; } continue; } const dx = x - b.x, dy = y - b.y, k = clamp((dx * sb + dy * cb) / V0, 0, 9); if (k < 7 && Math.hypot(dx - sb * V0 * k, dy - cb * V0 * k) < q) { Q.push(fermo(dx, dy, q)); io = true; } }
  // scafo contro scafo da piu' di un secondo, tutti e due in corsa: girare non serve, l'altro gira insieme. Si lascano le vele e lo si lascia scorrere avanti
  { const o = L.find(o => o.mode === 'sail' && Math.hypot(o.x - b.x, o.y - b.y) < 2.4); if (!o) e.tocca = null; else if (e.tocca == null) e.tocca = b.t; else if (b.t - e.tocca > 1.2 && !gen && Math.hypot(o.u, o.v) > 1.2) { const a = (o.x - b.x) * sb + (o.y - b.y) * cb; if (a > -1.2) { e.dev = 0; e.fr = g.frena = true; g.mode = 'libero'; g.side = w; g.twa = clamp(Math.abs(b.TWA), upTWA((ai.twsF || b.w.tws) / KN, b.scheda), 95 * D); g.hold = false; return true; } } }
  if (!Q.length) { e.dev = 0; e.fr = false; return false; }
  const kv = (ai.twsS || b.w.tws) / KN, up = upTWA((ai.twsF || b.w.tws) / KN, b.scheda), want = clamp(g.twa || (g.mode === 'bolina' ? up : gen ? dnTWA(kv, b.scheda) : 138 * D), up - 4 * D, 165 * D), svelto = gen ? .12 : b.K.dueFili && kv > 9 ? ORZA : .45, piano = gen ? .18 : POGGIA; // col gennaker su si gira a dieci gradi al secondo: chi se lo dimentica si scansa tardi
 
  // x: di quanto la barca, con le correzioni di chi timona, va piu' giu' (sopra zero) o piu' su di dove punta: in raffica col gennaker anche venti gradi
  const x = clamp(ai.extra || 0, -22 * D, 28 * D), vera = t => (x > 2 * D ? Math.max(t, Math.min(t, want) + x) : x < -2 * D ? Math.min(t, Math.max(t, want) + x) : t);
  // quanto manca all'acqua che serve, andando a t gradi dal vento con una parte f della velocita' piena. gia: chi e' gia' addosso conta fra due secondi, cosi' vince la rotta che apre prima
  const manca = (t, f) => {
    let a = b.psi, v = V0, x = 0, y = 0, c = 0, gira = false; const t1 = vera(t), h0 = b.w.twd - w * t1, vf = f * passo(b.scheda, kv, clamp(t1, 44 * D, 165 * D), gen) * (t1 < 36 * D ? .4 : t1 < up - 5 * D ? .75 : 1); for (const o of Q) { o.m = 1e9; o.t = 0; o.gia = acqua(F, o, 0, 0, 0, sb, cb) < o.q * .35 ? 4 : 0; }
    for (let k = 1; k < N; k++) { if (M && w > 0 && !gira && passata(R, M, b.x + x, b.y + y)) gira = true; const d = wrap((gira ? b.w.twd - 138 * D : h0) - a), r = -d * w > 0 ? piano : svelto; if (k > 1) a += clamp(d, -r, r) * (gira ? .8 : 1) * H; v += (vf - v) * (f < .5 ? k < 3 ? .1 : H / 2 : H / (vf > v ? 2.4 : 3)); const s = Math.sin(a), q = Math.cos(a); x += s * v * H; y += q * v * H; for (const o of Q) if (k > o.gia) { const m = acqua(F, o, k, x, y, s, q); if (m < o.m) { o.m = m; o.t = k * H; } } }
    for (const o of Q) if (o.m < o.q) c += (o.q - o.m) * lerp(60, 18, clamp((o.t - 4) / 5, 0, 1)); return c;
  };
  // chi ha scelto da che parte passare, dietro o davanti, ci resta per tre secondi e mezzo: a cambiare idea a ogni istante si finisce in mezzo
  const sce = e.scelta && b.t - e.scelta[1] < 3.5 ? e.scelta[0] : 0, cambia = s => (!sce || !s || s === sce ? 0 : 90);
  let best = null; const pr = (c, t, k, f) => { c += cambia(f ? 2 : Math.sign(k)); if (!best || c < best.c) best = { c, t, k, f }; }, alto = gen && b.K.dueFili ? dnTWA(kv, b.scheda) - lerp(30, 7, smooth(10, 18, kv)) * D : 27 * D;
  for (let k = 0; k <= 13; k++) for (const s of k ? [1, -1] : [1]) { const t = want + s * k * 9 * D; if (t < alto || t > 168 * D) continue; pr(k * 9 + (e.fr ? 16 : e.dev ? Math.min(36, Math.abs(s * k - e.dev) * 7) : 0) + (t < up - 5 * D ? 14 : 0) + manca(t, 1), t, s * k, false); }
  if (io && Math.abs(b.TWA) < 95 * D) for (const t of [want, Math.max(up, Math.abs(b.TWA))]) pr(34 - (e.fr ? 24 : 0) + manca(t, .3), t, 1, true); // oppure si lascano le vele e si lascia passare: dal traverso in giu' non serve, la barca non rallenta
  if (io && best.c > 40 && g.mode !== 'lasco' && Math.abs(b.TWA) < 62 * D && ai.manT > 6 && b.u > 1.8 && e.leg !== 'via' && L.every(o => posto(R, e, ai, o, -w, 6.5))) { e.dev = 0; e.fr = g.frena = false; g.side = -w; g.mode = 'bolina'; g.twa = null; return true; } // scansarsi costerebbe piu' di una virata, e per virare c'e' posto
  e.fr = best.f; g.frena = best.f; e.dev = best.k; if (best.k) e.scelta = [best.f ? 2 : Math.sign(best.k), b.t]; if (!best.k) return false; g.mode = 'libero'; g.side = w; g.twa = best.t; g.hold = false; return true;
}
// Si puo' virare o strambare adesso senza finire davanti a qualcuno? Dieci secondi avanti, e i primi due contano anche loro: mentre si gira non ci si puo' scansare. E se qualcuno ci sta passando vicino si aspetta che sia passato: magari sta poggiando per darci acqua, e gli si girerebbe davanti. metri: fra i centri, come sempre
export function posto(R, e, ai, o, lato, metri = 8.5) {
  const b = e.b, d0 = Math.hypot(o.x - b.x, o.y - b.y); if (d0 > VISTA) return true; if (metri > 6 && o.mode === 'sail' && d0 < 45) { const I = incrocio(b, o); if (I.t > .3 && I.t < 6.5 && I.d < 11) return false; } const su = Math.abs(b.TWA) < 95 * D, kn = (ai.twsF || b.w.tws) / KN, t = su ? upTWA(kn, b.scheda) : 140 * D, V = Math.max(2, Math.hypot(b.u, b.v)), h1 = b.w.twd - lato * t, s0 = Math.sin(b.psi), c0 = Math.cos(b.psi), s1 = Math.sin(h1), c1 = Math.cos(h1), P = futuro(R, o, b, boaAlta(R, e)), F = scafo(b); let x = 0, y = 0;
  for (let k = 1; k < N; k++) { const T = k * H, f = clamp((T - .5) / 3.2, 0, 1), v = V * (su ? T < 1 ? .92 : T < 2 ? .65 : T < 4.6 ? .47 : T < 6 ? .7 : .88 : T < 4.5 ? .7 : .85) * H; let s = s0 * (1 - f) + s1 * f, c = c0 * (1 - f) + c1 * f; x += s * v; y += c * v; const l = Math.hypot(s, c) || 1; if (acqua(F, P, k, x, y, s / l, c / l) < Math.min((metri - 4.2) * .8, T > 2 ? 9 : 1.8)) return false; } return true;
}
// C'e' posto per il giro di penalita'? Dura una ventina di secondi e intanto non si guarda nessuno: ci si allontana prima
export const sgombro = (b, altri) => lista(altri).every(o => { const I = incrocio(b, o); return I.dist > 26 && !(I.t < 12 && I.d < 15); });
// Alla boa di bolina c'e' gente? Allora non le si arriva sopra da sinistra, mure a sinistra, contro chi l'ha girata e poggia: si passa sotto e si va a virare dietro alla fila di chi arriva da destra
export const affollata = (R, M, altri) => { let n = 0; for (const o of lista(altri)) if (o.mode === 'sail' && Math.hypot(o.x - M[0], o.y - M[1]) < 90 && Math.abs(o.TWA) < 110 * D && ++n > 1) return true; return false; };
