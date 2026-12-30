// Stare in mezzo a una flotta: chi deve dare acqua la da' per tempo, e chi ha ragione all'ultimo si scansa lo stesso. Vale per chi va forte (due trapezi) e per tutti fuori dal Garda; sul Garda il 29er tiene la testa di sempre (Race.evita, js/ai.js): le regate di prima devono venire uguali
// Due 49er che si incrociano si vengono addosso a venticinque nodi: da novanta metri sono sette secondi. Percio' si guarda avanti dieci secondi, e di ogni barca si immagina quello che fara' davvero, non quello che sta facendo: chi gira la boa di bolina subito dopo poggia, chi ha il gennaker in raffica non va dove punta ma piu' giu'.
// Lo spazio si misura fra gli scafi, non fra i centri: due barche che corrono affiancate stanno bene a due metri, due che si incrociano no
import { clamp, lerp, smooth, wrap, KN } from './wind.js';
import { precedenza, incrocio } from './urti.js';
import { scoglio } from './stratega.js';
import { upTWA, dnTWA } from './ai.js';
const D = Math.PI / 180, H = .45, N = 23, VISTA = 95; // H: secondi di un passo; VISTA: metri
const POGGIA = .38, ORZA = .24; // radianti al secondo. Misurati sul 49er a 13 e a 18 nodi: per mezzo secondo non succede niente, poi si poggia a ventidue gradi al secondo e si orza a tredici; a vele lasche dopo due secondi si va ancora a tre quarti, dopo quattro a un terzo; virando si resta a meta' velocita' per cinque secondi
// Virata e strambata come vengono davvero, ogni passo: quanta parte della curva e' fatta, quanta velocita' resta. Misurate su 29er e 49er a 13 e a 18 nodi, 48 volte: per un secondo si va ancora dritti, poi per quattro si sta li' a meta' velocita'
const VIRA = { gradi: 98, f: [0, 0, .06, .25, .45, .61, .75, .85, .92, .96, .98, 1], v: [1, 1, .92, .72, .59, .48, .41, .43, .47, .51, .57, .64, .71, .77, .82, .86, .88, .9, .91, .93, .95] }, STRA = { gradi: 74, f: [0, .05, .14, .26, .38, .52, .65, .77, .89, 1, 1.07, 1.1, 1.1, 1.1, 1.08, 1.06, 1.04, 1.02, 1], v: [1, .99, .96, .91, .84, .76, .69, .63, .6, .62, .66, .71, .75, .79, .83, .86, .88, .9, .92, .93, .94] }, da = (L, k) => L[Math.min(k, L.length - 1)];
const COMITATO = [4.2, 1.4]; // la barca del comitato: mezza lunghezza e mezza larghezza, prua al vento (js/urti.js)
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
// le boe dove si smette di scendere e si riparte di bolina
const basse = R => (R.basse_ ||= R.gambe ? R.gambe.flatMap(g => (g.giri && g.tipo !== 'su' && g.poi?.tipo === 'su' ? g.giri.map(q => R.B[q.id].p) : [])) : [R.leeMark]);
// piano: la stessa barca che gira meno di quello che sembra, o riparte piu' piano; se e' alla boa di poppa, che orza e se ne va di bolina. Chi le passa vicino deve stare fuori da tutte e due le strade
// cede: chi ci deve acqua, e all'ultimo poggia per darcela. Se poggiamo anche noi ci finiamo contro
function futuro(R, o, b, M, piano = false, cede = false) {
  const lO = o.v * Math.cos(o.sb), r1 = clamp(o.r || 0, -.7, .7), r = Math.sign(r1) * Math.max(0, Math.abs(r1) - .1), z = wrap(o.TWA + Math.PI), su = Math.abs(o.TWA) < 95 * D, annunciata = o.annuncio != null && o.t - o.annuncio < (su ? 1.7 : 6) && Math.abs(r) < .22, gg = o.mode !== 'sail' ? null : annunciata ? (su ? VIRA : STRA) : Math.abs(r) < .22 ? null : Math.abs(o.TWA) < 47 * D ? VIRA : Math.abs(z) < 30 * D ? STRA : null, verso = annunciata ? Math.sign(o.TWA) * (su ? 1 : -1) : Math.sign(r), fatta = gg && !annunciata ? .5 - (gg === VIRA ? o.TWA : z) * verso / D / gg.gradi : 0, G = piano && (cede || fatta < .35) ? null : gg, cala = piano ? .75 : 1; let j = annunciata ? Math.min(2, Math.round((o.t - o.annuncio) / H)) : 0; if (G && !annunciata) while (j < G.f.length - 1 && G.f[j] < fatta) j++; // G: sta virando o strambando, ed e' al passo j; annunciata: l'ha detto (annuncia) e non ha ancora cominciato
  const X = [o.x - b.x], Y = [o.y - b.y], S = [Math.sin(o.psi)], C = [Math.cos(o.psi)], gira = M && o.mode === 'sail' && o.windSide > 0 && Math.abs(o.TWA) < 100 * D && Math.hypot(o.x - M[0], o.y - M[1]) < 45, orza = !gira && o.mode === 'sail' && Math.abs(o.TWA) > 62 * D && basse(R).some(p => Math.hypot(o.x - p[0], o.y - p[1]) < 34), dopo = o.w.twd - o.windSide * (G && fatta < .5 ? -1 : 1) * 48 * D; let h = o.psi, giu = false, u = o.u; const va = o.mode === 'sail' ? passo(o.scheda, o.w.tws / KN, clamp(Math.abs(o.TWA), 46 * D, 165 * D), o.hoist > .95) : 0, attesa = Math.abs(o.TWA) < 40 * D ? 3 : 0;
  for (let k = 1; k < N; k++) { if (G) u = Math.min(Math.max(va, o.u, 1), Math.max(o.u, 1) * da(G.v, j + k) / da(G.v, j)) * cala; else if (va > u && k > attesa) u += (va - u) * H / 2.4; const x = X[k - 1], y = Y[k - 1]; if (gira && !giu && passata(R, M, b.x + x + (b.w.cx || 0) * k * H, b.y + y + (b.w.cy || 0) * k * H)) giu = true; const p = piano ? .15 : POGGIA; if (giu) h -= clamp(wrap(h - (o.w.twd - 138 * D)), -p, p) * H; else if (cede) h = o.psi - o.windSide * Math.min(.34 * Math.max(0, k - 1) * H, 1); else if (orza && piano && (!G || j + k > 8)) h -= clamp(wrap(h - dopo), -.3, .3) * (k > 1 ? H : 0); else h = o.psi + (G ? (da(G.f, j + k) - da(G.f, j)) * G.gradi * D * verso : piano ? 0 : r * Math.min(k * H, 1.6) * .8); const s = Math.sin(h), c = Math.cos(h); X.push(x + (u * s + lO * c) * H); Y.push(y + (u * c - lO * s) * H); S.push(s); C.push(c); }
  return { x: X, y: Y, s: S, c: C, q: 2, f: scafo(o), curva: gira || orza || !!gg || Math.abs(r) > .12 };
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
    P.q = mio ? (chi > 0 || forza ? 2.6 * spazio : 1.8) * (zona ? .75 : 1) + clamp(.28 * (vr - 4), 0, 2.6) + (giro ? 3 : 0) : 1.2; P.dub = .7 * clamp((vr - 1.5) / 2.5, 0, 1); Q.push(P); if (P.curva && mio) { const P2 = futuro(R, o, b, M, true); P2.q = P.q; P2.dub = P.dub; Q.push(P2); } if (!mio && o.mode === 'sail' && Math.abs(o.TWA) < 95 * D && o.windSide !== w) { const P2 = futuro(R, o, b, M, true, true); P2.q = P.q; P2.dub = 0; Q.push(P2); } io ||= mio;
  }
  for (const [x, y, q0] of R.scogli(e)) { const com = (R.comitati || [R.com]).some(p => Math.abs(p[0] - x) + Math.abs(p[1] - y) < .1), q = com ? 8.5 : q0, metti = p => { if (com) Object.assign(p, { s: Array(N).fill(R.up[0]), c: Array(N).fill(R.up[1]), f: COMITATO, q: 1.7 }); Q.push(p); io = true; }; if (R.corrente) { const p = scoglio(R, b, x, y, q, V0, sb, cb, N, H); if (p) metti(p); continue; } const dx = x - b.x, dy = y - b.y, k = clamp((dx * sb + dy * cb) / V0, 0, 9); if (k < 7 && Math.hypot(dx - sb * V0 * k, dy - cb * V0 * k) < q) metti(fermo(dx, dy, q)); }
  // scafo contro scafo da piu' di un secondo, tutti e due in corsa: girare non serve, l'altro gira insieme. Si lascano le vele e lo si lascia scorrere avanti
  { const o = L.find(o => o.mode === 'sail' && Math.hypot(o.x - b.x, o.y - b.y) < 2.4); if (!o) e.tocca = null; else if (e.tocca == null) e.tocca = b.t; else if (b.t - e.tocca > 1.2 && !gen && Math.hypot(o.u, o.v) > 1.2) { const a = (o.x - b.x) * sb + (o.y - b.y) * cb; if (a > -1.2) { e.dev = 0; e.fr = g.frena = true; g.mode = 'libero'; g.side = w; g.twa = clamp(Math.abs(b.TWA), upTWA((ai.twsF || b.w.tws) / KN, b.scheda), 95 * D); g.hold = false; return true; } } }
  if (!Q.length) { e.dev = e.rotta = 0; e.fr = false; return false; }
  const kv = (ai.twsS || b.w.tws) / KN, up = upTWA((ai.twsF || b.w.tws) / KN, b.scheda), want = clamp(g.twa || (g.mode === 'bolina' ? up : gen ? dnTWA(kv, b.scheda) : 138 * D), up - 4 * D, 165 * D), svelto = gen ? .12 : b.K.dueFili && kv > 9 ? ORZA : .45, piano = gen ? .18 : POGGIA; // col gennaker su si gira a dieci gradi al secondo: chi se lo dimentica si scansa tardi
 
  // x: di quanto la barca, con le correzioni di chi timona, va piu' giu' (sopra zero) o piu' su di dove punta: in raffica col gennaker anche venti gradi
  const x = b.hoist > .95 ? clamp(ai.extra || 0, -15 * D, 25 * D) : 0, vera = t => (x > 2 * D ? Math.max(t, Math.min(t, want) + x) : x < -2 * D ? Math.min(t, Math.max(t, want) + x) : t);
  // quanto manca all'acqua che serve, andando a t gradi dal vento con una parte f della velocita' piena. Quello che si prevede fra otto secondi si sbaglia di tre metri: piu' e' lontano piu' acqua si vuole (dub), cosi' ci si muove presto e di poco. di: metri in piu', per chi si sta gia' scansando e vorrebbe smettere. gia: chi e' gia' addosso conta fra due secondi, cosi' vince la rotta che apre prima
  const manca = (t, f, di = 0) => {
    let a = b.psi, v = V0, x = 0, y = 0, c = 0, gira = false; const t1 = vera(t), h0 = b.w.twd - w * t1, vf = f * passo(b.scheda, kv, clamp(t1, 44 * D, 165 * D), gen) * (t1 < 36 * D ? .4 : t1 < up - 5 * D ? .75 : 1); for (const o of Q) { o.m = 1e9; o.t = 0; o.gia = acqua(F, o, 0, 0, 0, sb, cb) < o.q * .35 ? 4 : 0; }
    for (let k = 1; k < N; k++) { if (M && w > 0 && !gira && passata(R, M, b.x + x, b.y + y)) gira = true; const d = wrap((gira ? b.w.twd - 138 * D : h0) - a), r = -d * w > 0 ? piano : svelto; if (k > 1) a += clamp(d, -r, r) * (gira ? .8 : 1) * H; v += (vf - v) * (f < .5 ? k < 3 ? .1 : H / 2 : H / (vf > v ? 2.4 : 3)); const s = Math.sin(a), q = Math.cos(a); x += s * v * H; y += q * v * H; for (const o of Q) if (k > o.gia) { const m = acqua(F, o, k, x, y, s, q) - (o.dub ? clamp(o.dub * (k * H - 1.8), 0, 4) : 0); if (m < o.m) { o.m = m; o.t = k * H; } } }
    for (const o of Q) if (o.m < o.q + di) c += (o.q + di - o.m) * lerp(60, 18, clamp((o.t - 4) / 5, 0, 1)); return c;
  };
  // chi ha scelto da che parte passare, dietro o davanti, ci resta per tre secondi e mezzo: a cambiare idea a ogni istante si finisce in mezzo
  const sce = e.scelta && b.t - e.scelta[1] < 3.5 ? e.scelta[0] : 0, cambia = s => (!sce || !s || s === sce ? 0 : 90);
  // quello che si prevede balla da un istante all'altro: un'onda, una raffica, uno che raddrizza il timone. Ogni rotta si giudica su mezzo secondo
  const J = e.giudizi && b.t - e.giudizi.t < .35 && e.giudizi.w === w && e.giudizi.gen === gen ? e.giudizi : (e.giudizi = { w, gen, c: {} }), pesa = (q, c) => (J.c[q] = J.c[q] === undefined ? c : lerp(J.c[q], c, .22)), svolta = t => (e.fr ? 16 : e.rotta ? Math.min(36, Math.abs(t - e.rotta) / D * .78) : 0); J.t = b.t;
  let best = null; const pr = (c, t, k, f) => { c += cambia(f ? 2 : Math.sign(k)); if (!best || c < best.c) best = { c, t, k, f }; }, alto = gen && b.K.dueFili ? dnTWA(kv, b.scheda) - lerp(30, 7, smooth(10, 18, kv)) * D : 27 * D;
  pr(svolta(want) + pesa('w', manca(want, 1, e.dev || e.fr ? 1.5 : 0)), want, 0, false); for (let i = 0; i < 17; i++) { const t = Math.min(27 + 9 * i, 168) * D, d = (t - want) / D; if (t < alto || Math.abs(d) < 4) continue; pr(Math.abs(d) + svolta(t) + (t < up - 5 * D ? 14 : 0) + pesa(i, manca(t, 1)), t, Math.round(d / 9) || Math.sign(d), false); }
  if (!e.fr) e.freno = b.t; if (io && Math.abs(b.TWA) < 95 * D && (V0 > 2.3 || e.fr && V0 > 1.5)) [want, Math.max(up, Math.abs(b.TWA))].forEach((t, i) => pr(34 - (e.fr ? 22 : 0) + 7 * Math.max(0, b.t - e.freno - 2.5) + pesa('f' + i, manca(t, .3)), t, 1, true)); // oppure si lascano le vele e si lascia passare: dal traverso in giu' non serve, la barca non rallenta
  if (io && best.c > 40 && g.mode !== 'lasco' && Math.abs(b.TWA) < 62 * D && ai.manT > 6 && b.u > 1.8 && e.leg !== 'via' && L.every(o => posto(R, e, ai, o, -w, 6.5))) { e.dev = 0; e.fr = g.frena = false; g.side = -w; g.mode = 'bolina'; g.twa = null; return true; } // scansarsi costerebbe piu' di una virata, e per virare c'e' posto
  if (io && best.c > 32 + 50 * smooth(13, 20, kv) && Math.abs(b.TWA) > 112 * D && ai.manT > 6 && !b.genBusy && !(e.pen > 0) && L.every(o => posto(R, e, ai, o, -w, 6.5))) { e.dev = 0; e.fr = g.frena = false; g.side = -w; g.mode = 'lasco'; g.twa = null; return true; } // in poppa lo stesso: si stramba, e si va insieme agli altri
  e.fr = best.f; g.frena = best.f; e.dev = best.k; e.rotta = best.k ? best.t : 0; if (best.k) e.scelta = [best.f ? 2 : Math.sign(best.k), b.t]; if (!best.k) return false; g.mode = 'libero'; g.side = w; g.twa = best.t; g.hold = false; return true;
}
// Chi ha deciso di virare o strambare lo dice: due barche vicine che ci pensano nello stesso istante si finiscono addosso. b.annuncio: da quando
export function annuncia(R, b, ai) { if (!inFlotta(R, b)) return; if (ai.goal.side === b.windSide) { if (!ai.man) b.annuncio = null; } else if (b.annuncio == null) b.annuncio = b.t; }
// Una strambata con tanto vento si prepara per due o tre secondi: se intanto la strada si chiude si lascia perdere, che la poppa non e' ancora passata
export function ripensa(R, e, ai, L) { const m = ai.man; if (!m || m.ph || m.type === 'giro' || ai.gG || e.pen > 0 || !inFlotta(R, e.b) || L.every(o => posto(R, e, ai, o, -m.from, 5.5))) return; ai.man = null; ai.manT = 3; ai.goal.side = m.from; e.b.annuncio = null; }
// Si puo' virare o strambare adesso senza finire davanti a qualcuno? Dieci secondi avanti, e i primi due contano anche loro: mentre si gira non ci si puo' scansare. E se qualcuno ci sta passando vicino si aspetta che sia passato: magari sta poggiando per darci acqua, e gli si girerebbe davanti. metri: fra i centri, come sempre
export function posto(R, e, ai, o, lato, metri = 8.5) {
  return passaggio(R, e, ai, o, lato, metri, Math.abs(e.b.TWA) < 95 * D);
}
// su: si vira; se no si stramba. Chi non e' ancora all'andatura giusta prima ci va: e' il giro di penalita', che dura il doppio
function passaggio(R, e, ai, o, lato, metri, su) {
  const b = e.b, d0 = Math.hypot(o.x - b.x, o.y - b.y); if (d0 > VISTA) return true; if (metri > 6 && o.mode === 'sail' && d0 < 45) { const I = incrocio(b, o); if (I.t > .3 && I.t < 6.5 && I.d < 11) return false; } const kn = (ai.twsF || b.w.tws) / KN, t = su ? upTWA(kn, b.scheda) : 140 * D, V = Math.max(2, Math.hypot(b.u, b.v)), a = Math.abs(b.TWA), da0 = su ? Math.max(0, a - 58 * D) : Math.max(0, 118 * D - a), P0 = Math.ceil(da0 / POGGIA / H), psi0 = b.psi + lato * (su ? -1 : 1) * da0, gira = wrap(b.w.twd - lato * t - psi0), G = su ? VIRA : STRA, M = boaAlta(R, e), F = scafo(b);
  for (const piano of [false, true]) { const P = futuro(R, o, b, M, piano); let x = 0, y = 0; for (let k = 1; k < N; k++) { const h = k <= P0 ? lerp(b.psi, psi0, k / P0) : psi0 + gira * da(G.f, k - P0), v = V * da(G.v, Math.max(0, k - P0)), s = Math.sin(h), c = Math.cos(h); x += s * v * H; y += c * v * H; const vr = Math.hypot(s * v - (P.x[k] - P.x[k - 1]) / H, c * v - (P.y[k] - P.y[k - 1]) / H), q = (metri - 4.2) * .8 + .25 * vr; if (acqua(F, P, k, x, y, s, c) < (k * H > 2 ? q : Math.min(q, 1.8))) return false; } if (!P.curva) break; }
  return true;
}
// Il giro di penalita' in due pezzi: fra la virata e la strambata si riguarda, e se passa qualcuno si aspetta. Chi e' in penalita' deve stare alla larga da tutti
export function tieni(R, e, ai, L) { const G = ai.gG; if (G && !ai.man && G.cose.length && inFlotta(R, e.b)) G.aspetta = G.t < 40 && chiuso(R, e, ai, L, G.cose[0]); }
// che: 'virata' o 'strambata'. Se adesso non c'e' posto si va avanti cosi', scansandosi, e si torna true
export function chiuso(R, e, ai, L, che) {
  const b = e.b, g = ai.goal; if (!inFlotta(R, b) || lista(L).every(o => passaggio(R, e, ai, o, -b.windSide, 5.5, che === 'virata'))) return false; g.hold = g.frena = false; g.side = b.windSide; g.mode = 'libero'; g.twa = clamp(Math.abs(b.TWA), 50 * D, 110 * D); scansa(R, e, ai, L, 1); return true;
}
// C'e' posto per il giro di penalita'? Dura una ventina di secondi e intanto non si guarda nessuno: ci si allontana prima
export const sgombro = (b, altri) => lista(altri).every(o => { const I = incrocio(b, o); return I.dist > 26 && !(I.t < 15 && I.d < 22); });
// Alla boa di bolina c'e' gente? Allora non le si arriva sopra da sinistra, mure a sinistra, contro chi l'ha girata e poggia: si passa sotto e si va a virare dietro alla fila di chi arriva da destra
export const affollata = (R, M, altri) => { let n = 0; for (const o of lista(altri)) if (o.mode === 'sail' && Math.hypot(o.x - M[0], o.y - M[1]) < 90 && Math.abs(o.TWA) < 110 * D && ++n > 1) return true; return false; };
