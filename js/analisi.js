// L'analisi dopo la regata: dove si sono persi i secondi, e perche'. Nessun codice grafico: si prova in node (test/analisi.test.mjs, e contro le regate rifatte togliendo un errore solo: test/analisi_giudice.mjs).
// Mentre si gioca il Diario segna quattro volte al secondo dov'e' la barca, che vento sente, come sono messe vele e pesi, e quanto costa ogni regolazione secondo js/regola.js, che sta gia' lavorando. Non serve il nastro del replay, che dopo una ventina di minuti si copre: cosi' valgono anche le regate lunghe.
import { clamp, lerp, smooth, wrap, KN } from './wind.js';
import { DEG as D } from './physics.js';
import { upTWA } from './ai.js';
import { T, num } from './lingua.js';

// ---------- il diario di bordo ----------
export const PASSO = .25, ALTRE = 2; // secondi fra due righe; le altre barche una riga su due
// la mia barca: nome della colonna e come si legge. sb: gradi sottovento; y: metri sopravvento
const GAMBE = ['via', 'bolina', 'poppa', 'arrivo', 'fine'], w = b => b.windSide, k = kn => kn / KN;
export const COLONNE = {
  t: S => S.clock, x: S => S.b.x, y: S => S.b.y, psi: S => S.b.psi, u: S => S.b.u, v: S => S.b.vl * Math.cos(S.b.sb), r: S => S.b.r, sb: S => S.b.heelLee / D, twa: S => S.b.TWA / D, kn: S => k(S.b.w.tws), twd: S => S.b.w.twd,
  kn0: S => k(S.b.ar?.tws || S.b.w.tws), twd0: S => (S.b.ar?.tws ? S.b.ar.twd : S.b.w.twd), // il vento pulito, senza le altre barche
  leg: S => GAMBE.indexOf(S.me.leg), lap: S => S.me.lap, pen: S => S.me.pen, ocs: S => (S.me.ocs ? 1 : 0), su: S => (S.b.mode === 'sail' ? 1 : 0), acqua: S => (S.b.uomo?.helm ? 1 : 0) + (S.b.uomo?.crew || S.b.cavo ? 2 : 0),
  main: S => S.b.sMain, jib: S => S.b.sJib, gen: S => S.b.sGen, out: S => S.b.out, vang: S => S.b.vang, cun: S => S.b.cun, der: S => S.b.der, issa: S => S.b.hoist, pieno: S => S.b.fill.gen, boma: S => S.b.boom / D,
  sm: S => S.b.dn.intera('main'), sj: S => S.b.dn.intera('jib'), sg: S => S.b.dn.intera('gen'), rotto: S => (S.b.dn.timone ? 1 : 0) + (S.b.dn.palo ? 2 : 0) + (S.b.dn.albero ? 4 : 0), litri: S => S.b.dn.acqua, // danni: quanto resta di ogni vela, che cosa e' rotto, acqua a bordo
  rud: S => S.b.rud / D,
  trap: S => S.b.trap, trapH: S => S.b.trapH || 0, tim: S => (S.b.helmPos ?? S.b.helmY) * w(S.b), pro: S => S.b.crewPos * w(S.b), aft: S => S.b.aft, plana: S => S.b.plane, randa: S => (S.b.holder === 'helm' ? 1 : 0),
  pm: S => S.meglio.o.perde.main, pj: S => S.meglio.o.perde.jib, pv: S => S.meglio.o.perde.vang, po: S => S.meglio.o.perde.out, pc: S => S.meglio.o.perde.cun, pd: S => S.meglio.o.perde.der, resa: S => S.meglio.o.resa, troppo: S => (S.meglio.o.troppo ? 1 : 0), mm: S => S.meglio.o.main,
  serve: S => (S.auto || S.ai).need || 0, mg: S => (S.auto || S.ai).adv?.gen || 0, pl: S => { const q = S.b.pl; return (q.vel ? 1 : 0) + (q.piatta ? 2 : 0) + (q.pesi ? 4 : 0) + (q.vele ? 8 : 0); }, // peso che serve sopravvento (metri), scotta del gennaker consigliata, che cosa c'e' per planare
};
const NOMI = Object.keys(COLONNE), LEGGE = Object.values(COLONNE), NA = 4; // delle altre: x, y, gamba e giro, tenuta (a vela, mure)
export class Diario {
  constructor() { this.S = null; }
  // comincia una regata: da qui in poi ogni suo passo passa di qui. La partita non se ne accorge
  nuovo(S) {
    this.stacca(); this.S = null; if (!S || S.demo || S.o.mode !== 'regata' || S.sfida) return; this.S = S; this.n = 0; this.na = 0; this.u = -1e9; this.C = Object.fromEntries(NOMI.map(q => [q, new Float32Array(2048)])); this.A = S.altri.map(() => new Float32Array(1024 * NA)); this.chi = S.altri.map(q => q.id); this.fatti = []; this.scarto = S.clock - S.b.t; this.finita = false;
    const passo = S.step, suo = Object.hasOwn(S, 'step'); S.step = (dt, i) => { const q = passo.call(S, dt, i); this.passo(S); return q; }; this.via = () => { if (suo) S.step = passo; else delete S.step; };
  }
  stacca() { this.via?.(); this.via = null; }
  passo(S) {
    const t = S.clock; if (t < this.u + PASSO - 1e-6 || this.finita) return; if (t < -3) { this.u = t; return; } this.u = t; const n = this.n, C = this.C; if (n >= C.t.length) for (const q of NOMI) C[q] = cresce(C[q]); for (let i = 0; i < NOMI.length; i++) C[NOMI[i]][n] = LEGGE[i](S); this.n++;
    if (S.b.mode !== 'sail' && this.giu !== S.b.capsizes) { this.giu = S.b.capsizes; this.fatti.push([t, 'scuffia', S.b.cause?.id || 'altro', S.b.cause?.txt || '']); } if (S.me.pen && !this.pen) this.fatti.push([t, 'penalita', S.me.penId || '']); this.pen = S.me.pen;
    if (n % ALTRE === 0) { const L = S.altri; for (const q of L) { let j = this.chi.indexOf(q.id); if (j < 0) { j = this.chi.push(q.id) - 1; this.A.push(new Float32Array(Math.max(1024, this.na + 1) * NA)); } let a = this.A[j]; if ((this.na + 1) * NA > a.length) a = this.A[j] = cresce(a); const o = this.na * NA; a[o] = q.b.x; a[o + 1] = q.b.y; a[o + 2] = GAMBE.indexOf(q.e.leg) + 8 * q.e.lap; a[o + 3] = (q.b.mode === 'sail' ? 1 : 2) * (q.b.windSide || 1); } this.na++; }
    if (S.me.done) this.finita = true;
  }
}
export const SALTO = 14; // metri fra due posti segnati di un'altra barca, mezzo secondo: di piu' non li fa nessuno, e' un buco (la pagina ricaricata in rete)
const cresce = a => { const b = new Float32Array(a.length * 2); b.set(a); return b; };
// ---------- quanto si puo' andare con quel vento ----------
// SCARR: gradi di scarroccio di una barca portata bene. TIENE: quanto della polare tiene davvero un buon marinaio fra raffiche, buchi e onde (misurato sulle regate pulite: test/analisi_giudice.mjs)
const SCARR = 3.5, TIENE = { su: .95, giu: .95 }, GN = 24, mete = new WeakMap(); // GN: oltre questi nodi nessuno deve issare per forza
// di bolina non si chiede di stringere piu' di quanto dicono l'assistente e il marinaio al computer (js/ai.js): con poco vento la polare renderebbe un filo di piu' ancora piu' stretti, ma nessuno in barca lo farebbe
const stringe = (P, kn) => Math.round(upTWA(kn, P) / D);
// per ogni mezzo nodo di vento: la velocita' piu' alta verso il vento, e via dal vento col gennaker e senza (nodi), e a che angolo
function meta(P) {
  let M = mete.get(P); if (M) return M; const cerca = (gen, giu) => { const v = [], a = []; for (let kn = 0; kn <= 40; kn += .5) { let b = 0, x = giu ? 140 : 44; for (let q = giu ? (gen ? 100 : 120) : stringe(P, kn); q <= (giu ? (gen ? 155 : 170) : 72); q++) { const s = P.possibile(kn, q, gen) * verso(q, giu); if (s > b) { b = s; x = q; } } v.push(b); a.push(x); } return { v, a }; };
  M = { su: cerca(false, false), g0: cerca(false, true) }; M.giu = P.gennaker ? cerca(true, true) : M.g0; mete.set(P, M); return M;
}
const verso = (q, giu) => (giu ? -Math.cos(q * D) : Math.cos((q + SCARR) * D)), da = (L, kn) => { const i = clamp(kn * 2, 0, 79.999), j = Math.floor(i); return lerp(L[j], L[j + 1], i - j); };

// ---------- i conti ----------
// Ogni secondo di regata e' strada fatta verso la prossima boa al passo di un buon marinaio, oppure un secondo perso; e ogni secondo perso va a una causa sola. La somma torna per costruzione: tempo = strada / passo + secondi persi - regalo dei salti di vento.
// Il passo e' quello che il vento pulito di quel momento permette, preso dalla velocita' possibile della barca. Prima si ritagliano i fatti (partenza, boe, virate, strambate, scuffie, penalita'): quelli costano anche a farli bene (GIUSTI) e si conta solo il di piu'.
// Nei tratti dritti quello che manca si divide: aria sporca, gennaker che non c'e', angolo; e quello che resta, cioe' la barca piu' lenta di quanto potrebbe a quell'andatura, fra le regolazioni e i pesi secondo quanto ognuno costa per la fisica.
export const CAUSE = ['partenza', 'scuffia', 'acqua', 'penalita', 'virata', 'strambata', 'boa', 'issata', 'ammainata', 'senzagen', 'prua', 'largo', 'stretto', 'alto', 'basso', 'layline', 'randa', 'fiocco', 'gennaker', 'vang', 'base', 'cunn', 'deriva', 'peso', 'sbandata', 'pesi', 'planata', 'aria', 'danni', 'lato', 'altro'];
const K = Object.fromEntries(CAUSE.map((c, i) => [c, i])), DURANO = ['randa', 'fiocco', 'gennaker', 'vang', 'base', 'cunn', 'deriva', 'peso', 'sbandata', 'pesi', 'danni']; // DURANO: chi le sbaglia le sbaglia anche mentre vira o gira una boa
const fra = (T, kn) => { let i = 0; while (i < T.length - 2 && T[i + 1][0] < kn) i++; const a = T[i], b = T[i + 1]; return lerp(a[1], b[1], clamp((kn - a[0]) / (b[0] - a[0]), 0, 1)); };
// quanto costa, in secondi, farli bene: [nodi, secondi]
export const GIUSTI = { partenza: [[6, 2.5], [9, 2], [16, 2.2], [20, 2.8]], virata: [[6, 2.8], [9, 1.5], [12, 1.4], [16, 1.8], [20, 2]], strambata: [[6, .7], [9, 3], [12, 2], [16, 1.5], [20, 1]], boa: [[6, 15], [9, 11.5], [12, 10.5], [16, 7], [20, 5]], ammaina: [[6, 10], [9, 12.5], [12, 11.7], [14, 7], [16, 3.4], [20, 3.1]], boa2: [[6, 8.3], [9, 8.3], [12, 7.4], [16, 4.6], [20, 5]] };
const POCO = .015; // un angolo che costa meno di cosi' e' buono: la polare non e' piu' precisa
const BASTANO = 3, ASSESTA = .8, ISSA = 5, GIU = u => 24 + 3.6 * u; // secondi dopo la boa entro cui il gennaker sale; metri prima della boa di poppa a cui si ammaina (la stessa regola del prodiere al computer, js/session.js)

export function analizza(X, spia) {
  const { C, n, race: R } = X, P = X.scheda, M = meta(P), F = () => new Float32Array(n), giu = i => C.leg[i] === 2, z = n - 1; let via = 0; while (via < n && C.t[via] < 0) via++; if (z - via < 40) return null;
  const a = F(), rl = F(), V = F(), an = F(), lam = F(), lato = new Int8Array(n), vm = F(), p = F(), q = F(), dt = F(), gen = i => C.issa[i] > .5;
  for (let i = 0; i < n; i++) { [a[i], rl[i]] = R.ar(C.x[i], C.y[i]); V[i] = Math.hypot(C.u[i], C.v[i]) * (Math.sign(C.u[i]) || 1); an[i] = Math.abs(C.twa[i]); lato[i] = Math.sign(C.twa[i]) || 1; lam[i] = clamp(Math.atan2(-C.v[i] * lato[i], Math.max(.6, Math.abs(C.u[i]))) / D, -5, 40); const w = wrap(C.twd0[i] - C.psi[i]); vm[i] = (giu(i) ? -1 : 1) * (C.u[i] * Math.cos(w) + C.v[i] * Math.sin(w)); dt[i] = i < z ? C.t[i + 1] - C.t[i] : 0; if (dt[i] > 1.5) dt[i] = 0; }
  // il passo: metri al secondo. g: gradi di quanto l'aria degli altri e' piu' da prua
  const passo = (kn, g, down, su) => { const L = down ? (su ? M.giu : M.g0) : M.su, x = da(L.a, kn); return (down ? TIENE.giu : TIENE.su) * KN * da(L.v, kn) * (g ? Math.max(0, verso(x + g, down)) / verso(x, down) : 1); }, conGen = i => M.giu !== M.g0 && (C.kn0[i] < GN || gen(i)), senza = i => C.sg[i] < .4 || !!(C.rotto[i] & 2); // senza: il gennaker non c'e' piu', strappato o col palo rotto
  for (let i = 0; i < n; i++) p[i] = passo((C.kn0[Math.max(0, i - 1)] + C.kn0[i] + C.kn0[Math.min(z, i + 1)]) / 3, 0, giu(i), conGen(i)); for (let i = 0; i < n; i++) { let s = 0, m = 0; for (let j = Math.max(0, i - 2); j <= Math.min(z, i + 2); j++) { s += vm[j]; m += p[j]; } q[i] = s / m; } // q: quanto del passo si sta tenendo, media su un secondo
  const cambi = []; for (let i = via + 1; i < n; i++) if (C.leg[i] !== C.leg[i - 1] || C.lap[i] !== C.lap[i - 1]) cambi.push(i);

  // --- i fatti: da quando la barca esce dal suo passo a quando ci torna. suo: il passo che questa barca tiene di solito nei tratti dritti, di bolina e in poppa: chi ha la randa lasca non ritrova mai quello buono, e la finestra non finirebbe piu'
  // e' uscita dal fatto quando ha ripreso il passo, oppure quando va dritta da due secondi e ha finito di accelerare: se poi l'andatura e' sbagliata, o e' lenta, non e' piu' colpa della virata
  const dritta = new Uint8Array(n); for (let i = 8; i < n; i++) { let m = 999, x = 0, v = 0; for (let j = i - 8; j <= i; j++) { m = Math.min(m, an[j]); x = Math.max(x, an[j]); } for (let j = i; j <= Math.min(z, i + 12); j++) v = Math.max(v, V[j]); if (x - m < 8 && m > 38 && lato[i] === lato[i - 8] && V[i] > 2.5 * KN && V[i] > .93 * v) dritta[i] = 1; }
  const ritaglia = suo => {
    const W = [], N = new Uint16Array(n), ok = (i, k, sec) => { for (let j = i; j < Math.min(n, i + sec * 4); j++) { const g = giu(j) ? 1 : 0; if (!C.su[j] || q[j] < k * suo[g] && !dritta[j]) return false; } return true; };
    const avanti = (i, max, k = .85) => { const e = Math.min(z, i + max * 4); while (i < e && !ok(i, k, 1.5)) i++; return i; }, dietro = (i, max, k = .85) => { const e = Math.max(via, i - max * 4); while (i > e && !ok(i - 3, k, .75)) i--; return i; };
    const mette = (tipo, i0, i1, o = {}) => { i0 = Math.max(via, i0); i1 = Math.min(z, i1); while (i0 <= i1 && N[i0]) i0++; while (i1 >= i0 && N[i1]) i1--; if (i1 <= i0) return null; const w = { tipo, i0, i1, s: 0, ...o }, id = W.push(w); for (let i = i0; i <= i1; i++) if (!N[i]) N[i] = id; return w; };
    for (let i = via; i < n; i++) if (!C.su[i] && (i === via || C.su[i - 1])) { let j = i; while (j < z && !C.su[j]) j++; let k = i; while (k > via && i - k < 16 && Math.abs(C.sb[k]) > 25) k--; mette('scuffia', k, avanti(j, 45, .8), { i, su: C.t[j] - C.t[i] }); i = j; }
    for (let i = via; i < n; i++) if (C.acqua[i] && !N[i] && !(i && C.acqua[i - 1])) { let j = i; while (j < z && C.acqua[j]) j++; if (C.t[j] - C.t[i] > .8) mette('acqua', dietro(i, 2), avanti(j, 40, .8), { i, chi: C.acqua[i] }); i = j; }
    for (let i = via + 1; i < n; i++) if (C.pen[i] < C.pen[i - 1]) { let k = i; while (k > via && i - k < 160 && !ok(k - 8, .85, 2)) k--; mette('penalita', k, avanti(i, 40), { i }); }
    // la boa mancata: ci si passa dalla parte sbagliata, sotto quella di bolina o a destra di quella di poppa, e si deve tornare a prenderla. Da quando si e' passati
    const mancata = (i, leg) => { let m = 0; for (let k = i - 1; k > via + 1 && C.leg[k] === leg && C.lap[k] === C.lap[i - 1]; k--) if (leg === 1 ? rl[k - 1] > 0 && rl[k] <= 0 && a[k] < R.len && a[k] > R.len - 12 : a[k - 1] > -R.low && a[k] <= -R.low && rl[k] > 12 && rl[k] < 60) m = k; return m; };
    for (const i of cambi) { const x = C.leg[i - 1];
      if (x === 0) mette('partenza', via, avanti(i, 15), { i, t: C.t[i], v: V[i] / KN });
      else if (x === 1) { let j = i - 1; const B = R.windMark; while (j > via && C.leg[j] === 1 && (a[j] > R.len + 1 || Math.hypot(C.x[j] - B[0], C.y[j] - B[1]) < 11)) j--; let far = 0; for (let k = j; k < Math.min(n, i + 24); k++) if (a[k] > R.len - 6) far = Math.max(far, Math.hypot(C.x[k] - B[0], C.y[k] - B[1])); const m = mancata(i, 1); let e = avanti(i, 30); while (e < Math.min(z, i + (ISSA + 3) * 4) && C.issa[e] < .5 && conGen(e)) e++; /* i secondi per issare sono della boa: dopo, il gennaker e' in ritardo */ mette('boa', m ? Math.min(j, m) : j, e, { i, far, mancata: m ? C.t[i] - C.t[m] : 0 }); }
      else if (x === 2) { const B = R.leeMark, dist = k => Math.hypot(C.x[k] - B[0], C.y[k] - B[1]); let j = i - 1; while (j > via && C.leg[j] === 2 && (dist(j) < GIU(6) && C.issa[j] < .97 || dist(j) < 12 || a[j] < -R.low)) j--; let far = 0; for (let k = j; k < Math.min(n, i + 24); k++) if (a[k] < -R.low + 6) far = Math.max(far, dist(k)); const m = mancata(i, 2); mette('ammaina', m ? Math.min(j, m) : j, i, { i, far, mancata: m ? C.t[i] - C.t[m] : 0 }); mette('boa2', i, avanti(i, 20), { i, far }); } }
    let ult = -99; for (let i = via + 2; i < n - 2; i++) { const v = an[i] < 90, gira = v ? lato[i] !== lato[i - 1] : Math.sign(C.boma[i]) !== Math.sign(C.boma[i - 1]) && an[i] > 100; if (!gira || !C.su[i] || N[i] || i - ult < 8) continue; ult = i; mette(v ? 'virata' : 'strambata', dietro(i - 3, v ? 4 : 5), avanti(i + 2, 16), { i }); }
    // fermi con la prua al vento senza avere virato
    for (let i = via; i < n; i++) if (!N[i] && C.leg[i] !== 0 && an[i] < 34 && V[i] < 1.3) { let j = i; while (j < z && !N[j] && (an[j] < 36 || V[j] < 1.3)) j++; if (C.t[j] - C.t[i] > 2.5) mette('prua', dietro(i, 4), avanti(j, 14), { i }); i = j; }
    W.sort((x, y) => x.i0 - y.i0); N.fill(0); W.forEach((w, k) => { for (let i = w.i0; i <= w.i1; i++) if (!N[i]) N[i] = k + 1; }); return { W, N };
  };
  const mediana = L => (L.length ? L.sort((x, y) => x - y)[L.length >> 1] : 1); let { W, N } = ritaglia([1, 1]); const suo = [0, 1].map(h => { const L = []; for (let i = via; i < n; i++) if (!N[i] && C.leg[i] && giu(i) === !!h) L.push(q[i]); return L.length > 24 ? clamp(mediana(L), .4, 1) : 1; }); if (suo.some(x => x < .93)) ({ W, N } = ritaglia(suo));

  // --- i secondi, gamba per gamba: pm e' il passo medio della gamba, il cambio fra metri e secondi
  const S = CAUSE.map(F), pm = F(), G = []; let salti = 0; { let i0 = C.leg[via] ? via : cambi.find(i => C.leg[i - 1] === 0) ?? z; const E = [...cambi.filter(i => i > i0), z]; for (let i = via; i < i0; i++) S[K.partenza][i] = dt[i]; for (const e of E) { if (e <= i0) continue; let m = 0, st = 0; for (let i = i0; i < e; i++) m += p[i]; m /= e - i0; const g = giu(i0) ? -1 : 1; for (let i = i0; i < e; i++) { pm[i] = m; if (dt[i]) st += (g * (a[i + 1] - a[i]) - vm[i] * dt[i]) / m; } salti += st; const l = C.leg[i0], qui = cambi.includes(e), A0 = l === 1 && C.lap[i0] < 2 || !G.length ? a[i0] : l === 2 ? R.len : -R.low, A1 = !qui ? a[e] : l === 1 ? R.len : l === 2 ? -R.low : a[e]; G.push({ i0, i1: e, leg: l, lap: C.lap[i0], pm: m, salti: st, strada: g * (A1 - A0), prima: g * (A0 - a[i0]) / m, oltre: g * (a[e] - A1) / m, T: C.t[e] - C.t[i0] }); i0 = e; } } // prima, oltre: i secondi spesi fra la boa e il punto dove la si e' girata davvero, piu' su o piu' giu'
  const partito = G[0]?.i0 ?? z, dove = i => { for (let k = 0; k < G.length; k++) if (i < G[k].i1) return k; return G.length - 1; };
  // il gennaker che non c'e'. Quando: prima di essere issato la prima volta dopo la boa, dopo l'ultima ammainata, o in mezzo (o mai: senza)
  const manca = new Uint8Array(n); for (const g of G) if (g.leg === 2) { let su = g.i0, ul = -1, primo = -1; for (let i = g.i0; i < g.i1; i++) if (C.issa[i] > .03 && primo < 0 && (i === g.i0 || C.issa[i] >= C.issa[i - 1])) primo = i; for (let i = g.i1 - 1; i >= g.i0; i--) if (gen(i)) { ul = i; break; } g.primo = primo; g.ul = ul; const B = R.leeMark, dopoScuffia = ul >= 0 && W.some(w => w.tipo === 'scuffia' && ul >= w.i0 - 12 && ul <= w.i1); let giuste = false; for (let i = g.i0; i < g.i1; i++) { const d = Math.hypot(C.x[i] - B[0], C.y[i] - B[1]); if (i > ul && ul >= 0 && (d < GIU(Math.max(3, V[ul])) || a[i] < -R.low)) giuste = true; /* da li' in poi il gennaker doveva essere giu': il resto e' della boa */ if (gen(i) || giuste || !conGen(i) || C.kn0[i] >= GN || C.t[i] - C.t[g.i0] < ISSA + 3 || d < 30) continue; manca[i] = senza(i) ? K.danni : ul < 0 || i > ul && dopoScuffia ? K.senzagen : i > ul ? K.ammainata : i <= primo + 14 ? K.issata : K.senzagen; } }

  // --- i tratti dritti, cinque secondi alla volta
  const mio = w => { const k = W.indexOf(w) + 1, L = []; for (let i = w.i0; i <= Math.min(w.i1, z - 1); i++) if (N[i] === k) L.push(i); return L; };
  const media = (A, i, e) => { let s = 0; for (let j = i; j < e; j++) s += A[j]; return s / (e - i); }, FR = h => .55 * (h / 20) ** 2 * smooth(4, 14, h), due = P.persone > 1, fili = P.trapezi > 1, sedH = fili ? P.dentroH : P.yCinghie, Lx = (fili ? P.yTrapH : P.yCinghie) + (due ? P.yTrap : 0), sed = sedH + (due ? P.dentro : 0), POSTI = due ? (fili ? [sed, sedH + P.yTrap] : [sed]) : [], fermi = v => POSTI.some(p => v > .93 * p && v < p + .15 * (Lx - p)), // Lx: quanto peso si puo' mettere sopravvento, in metri, tutti fuori; sed: tutti seduti sul bordo; fermi: qualcuno e' seduto dove potrebbe andare al trapezio
     tempo = [F(), F()], B = [];
  // quanto frena ogni danno: vele, timone, acqua a bordo
  const GUASTI = [['main', i => (C.sm[i] < .97 ? 1.2 * (1 - C.sm[i]) : 0)], ['jib', i => (C.sj[i] < .97 ? .8 * (1 - C.sj[i]) : 0)], ['gen', (i, gen) => (gen && C.sg[i] < .97 ? 1.2 * (1 - C.sg[i]) : 0)], ['timone', i => (C.rotto[i] & 1 ? .4 : 0)], ['acqua', i => (C.litri[i] > 8 ? .5 * Math.min(1, C.litri[i] / 220) : 0)]];
  const pezzo = (i, e) => {
    const g = giu(i), kn = media(C.kn, i, e), kn0 = media(C.kn0, i, e), T = C.t[e] - C.t[i], k = T / pm[i], pp = media(p, i, e), s = lato[i]; let gm = 0; for (let j = i; j < e; j++) gm += wrap(C.twd0[j] - C.twd[j]) * s / D / (e - i); const Q = new Float64Array(CAUSE.length), su = media(C.issa, i, e) > .5, cg = conGen(i); let x = pp;
    if (kn0 - kn > .06 || Math.abs(gm) > .4) { const y = passo(kn, gm, g, cg); Q[K.aria] += (passo(kn0, 0, g, cg) - y) * k; x -= passo(kn0, 0, g, cg) - y; }
    if (g && cg && !su) { const y = passo(kn, gm, g, false) * x / Math.max(.1, passo(kn, gm, g, true)); Q[manca[i] || manca[e - 1] || K.altro] += (x - y) * k; x = y; }
    // angolo: quello medio del pezzo, cosi' il serpeggiare non sembra una rotta sbagliata
    const A = media(an, i, e), L = g ? (su ? M.giu : M.g0) : M.su, best = da(L.v, kn), ab = da(L.a, kn), ra = clamp(P.possibile(kn, A, g && su) * verso(A, g) / Math.max(.1, best), -1, 1), y = x * Math.min(1, ra + POCO); Q[g ? (A < ab ? K.alto : K.basso) : A > ab ? K.largo : K.stretto] += (x - y) * k; x = y;
    // quello che resta: velocita' che manca a quell'andatura, scarroccio compreso. Diviso secondo quanto costa ogni cosa
    const resto = (x - media(vm, i, e)) * k, W = new Float64Array(CAUSE.length), h = media(C.sb, i, e), leva = media(C.tim, i, e) + media(C.pro, i, e), serve = Math.min(media(C.serve, i, e), Lx), aft = media(C.aft, i, e), pl = media(C.plana, i, e), vp = P.possibile(kn, A, g && su), tr = media(C.trap, i, e), trH = media(C.trapH, i, e), corto = g ? 0 : fermi(leva) && (tr < .15 || fili && trH < .15) && serve > leva - .25 ? Lx - leva : serve > leva + .3 ? serve - leva : 0, kv = g && su ? 1.2 : .6; let m = media(C.pm, i, e);
    W[K.randa] = kv * Math.min(.8, Math.abs(m)); if (corto > .15 && m > 0) W[K.randa] = 0; W[K.fiocco] = (g ? .2 : .6) * Math.abs(media(C.pj, i, e)); W[K.vang] = kv * Math.abs(media(C.pv, i, e)); W[K.base] = kv * Math.abs(media(C.po, i, e)); W[K.cunn] = kv * Math.abs(media(C.pc, i, e)); { const pd = Math.abs(media(C.pd, i, e)); W[K.deriva] = .35 * pd + (pd > .03 && !g ? Math.max(0, 1 - Math.cos((A + media(lam, i, e)) * D) / Math.cos((A + SCARR) * D)) : 0); }
    if (corto > .15) W[K.peso] = (vp > 7.8 ? 1 : .5) * corto / Lx; else if (!g && m > 0 && leva < Lx - .4) { const q = W[K.randa] * smooth(4, 9, h); W[K.randa] -= q; W[K.sbandata] += q; } /* sbandata, coi pesi dentro, la randa non si puo' cazzare: manca il peso */ const f = .5 * FR(Math.abs(h)) + (h < -6 ? .03 : 0); W[h > 9 && m < -.03 ? K.randa : corto > .15 ? K.peso : K.sbandata] += f;
    let piatta = 0; if (!pl) W[K.pesi] = kn < 8 ? .08 * clamp(aft + (g ? .6 : .8), 0, 2) * smooth(8, 6.5, kn) : g && su ? 0 : .09 * Math.max(0, aft); if (vp > 7.8 && pl < .5) piatta = .4;
    if (g && su) { const e0 = media(C.gen, i, e) - media(C.mg, i, e), v = 1 - media(C.pieno, i, e); W[K.gennaker] = (e0 < -.06 ? .8 : .1) * Math.max(0, v - .2) + (e0 > .16 ? .5 * (e0 - .1) : 0); } W[K.danni] = GUASTI.reduce((s, [, f]) => s + f(i, g && su), 0);
    // dove potrebbe planare e non plana: la fisica segna che cosa le manca (velocita', piatta, pesi, vele). Se manca la spinta, la planata l'ha tolta chi la spinta la toglie; se no i pesi, la barca sbandata, o non si e' cercata
    if (piatta) { let f = 0, si = 0, pe = 0, sb = 0; const L = [K.randa, K.fiocco, K.vang, K.base, K.cunn, K.gennaker, K.peso, K.deriva, K.danni]; for (const c of L) f += W[c]; for (let j = i; j < e; j++) { const b = C.pl[j]; if ((b & 9) !== 9 && f > .09) si++; else if (!(b & 4)) pe++; else if (!(b & 2)) sb++; } const q = piatta / (e - i); if (f) for (const c of L) W[c] *= 1 + q * si / f; W[K.pesi] += q * pe; W[K.sbandata] += q * sb; W[K.planata] += q * (e - i - si - pe - sb); }
    let tot = 0; for (const c of W) tot += c; const d = resto / (Math.max(.1, x) * k); if (resto > 0) for (let c = 0; c < W.length; c++) if (W[c]) Q[c] += resto * W[c] / Math.max(tot, d); if (resto <= 0) Q[K.altro] += resto; else Q[K.altro] += resto * (1 - tot / Math.max(tot, d));
    for (let c = 0; c < Q.length; c++) if (Q[c]) for (let j = i; j < e; j++) S[c][j] += Q[c] / (e - i); for (let j = i; j < e; j++) tempo[g ? 1 : 0][j] = 1; B.push({ i, e, g, kn, A, ab, h, aft, leva, corto, tr, trH, pl, m, su, g, Q });
  };
  const bordi = []; { let i = partito; while (i < z) { if (N[i]) { i++; continue; } let e = i; while (e < z && !N[e] && C.leg[e] === C.leg[i] && C.lap[e] === C.lap[i]) e++; if (e - i > 1) { bordi.push({ i0: i, i1: e, g: dove(i) }); const k = Math.max(1, Math.round((e - i) / 20)); for (let j = 0; j < k; j++) pezzo(i + Math.floor((e - i) * j / k), i + Math.floor((e - i) * (j + 1) / k)); } else for (let j = i; j < e; j++) S[K.altro][j] += (p[j] - vm[j]) * dt[j] / pm[j]; i = e; } }
  // la prova dell'angolo: se a quell'andatura la barca e' andata piu' forte della polare, tanto da fare lo stesso cammino, l'angolo non era sbagliato. Gamba per gamba, sui soli tratti a cui si da' la colpa
  for (const g of G) for (const c of [K.largo, K.stretto, K.alto, K.basso]) { let s = 0, r = 0; const L = B.filter(b => b.i >= g.i0 && b.e <= g.i1 && b.Q[c] > 0); for (const b of L) { s += b.Q[c]; r += b.Q[K.altro]; } if (r >= 0) continue; const f = clamp(-r / s, 0, 1); for (const b of L) { const d = b.Q[c] * f; b.Q[c] -= d; b.Q[K.altro] += d; for (let j = b.i; j < b.e; j++) { S[c][j] -= d / (b.e - b.i); S[K.altro][j] += d / (b.e - b.i); } } }
  // l'ultimo tratto verso la boa, se ci si va piu' larghi del solito e puntandola: non e' una rotta sbagliata, si e' virato (o strambato) dopo la layline. Di quanti metri: quelli che la separano da dove si passava con l'angolo di sempre
  const mete2 = W.filter(w => /^(boa|ammaina)$/.test(w.tipo)).map(w => ({ i: w.i0, su: w.tipo === 'boa', B0: w.tipo === 'boa' ? R.pt(R.len + 4, 4) : R.pt(-R.low - 2, 8) })); if (C.leg[z] >= 3) mete2.push({ i: z, su: true, B0: [C.x[z], C.y[z]] }); // anche la linea d'arrivo
  for (const w of mete2) {
    const b = bordi.filter(b => b.i1 <= w.i + 1 && b.i1 > w.i - 12).pop(), { su, B0 } = w; if (!b) continue; const c = su ? K.largo : K.alto, altri = B.filter(q => q.g === !su && (q.e <= b.i0 || q.i >= b.i1)).map(q => q.A), solito = altri.length > 2 ? mediana(altri) : null, dist = k => Math.hypot(B0[0] - C.x[k], B0[1] - C.y[k]); let j = b.i1 - 1; for (; j >= b.i0; j--) { const x = C.x[Math.min(z, j + 4)] - C.x[Math.max(0, j - 4)], y = C.y[Math.min(z, j + 4)] - C.y[Math.max(0, j - 4)]; if (dist(j) > 35 && Math.abs(wrap(Math.atan2(B0[0] - C.x[j], B0[1] - C.y[j]) - Math.atan2(x, y))) > 16 * D) break; } j++; if (b.i1 - j < 12) continue; const A = media(an, j, b.i1), tip = solito ?? da((su ? M.su : M.giu).a, media(C.kn, j, b.i1)), piu = (su ? 1 : -1) * (A - tip); if (piu < 4) continue; let s = 0; for (let k = j; k < b.i1; k++) { s += S[c][k]; S[K.layline][k] += S[c][k]; S[c][k] = 0; } b.lay = s; b.oltre = dist(j) * Math.sin(piu * D);
  }

  // --- dentro i fatti: prima quello che durava anche fuori (regolazioni, pesi), poi il gennaker che manca, e il resto e' del fatto
  // i metri in piu' oltre la boa, su e giu', li ha fatti chi l'ha girata larga: vanno alla sua finestra, o a quella che le sta sopra (una penalita', una scuffia)
  G.forEach((g, k) => { if (!cambi.includes(g.i1)) return; const q = [g.oltre, G[k + 1]?.prima || 0], di = t => W.find(w => w.i === g.i1 && w.tipo === t), sopra = W[N[g.i1] - 1], b = g.leg === 1 ? [di('boa') || sopra, di('boa') || sopra] : g.leg === 2 ? [di('ammaina') || di('boa2') || sopra, di('boa2') || di('ammaina') || sopra] : null; if (b) q.forEach((s, j) => { if (b[j]) b[j].metri = (b[j].metri || 0) + s; else S[K.altro][g.i1] += s; }); });
  const ritmo = [0, 1].map(g => DURANO.map(c => { let s = 0, t = 0; const A = S[K[c]]; for (let i = partito; i < z; i++) if (tempo[g][i]) { s += A[i]; t += dt[i]; } return t > 8 && s / t > .012 ? s / t : 0; }));
  for (const w of W) {
    let s = 0, d = 0; const righe = mio(w).filter(i => i >= partito); if (w.tipo === 'partenza') for (let i = via; i < partito; i++) s += dt[i]; for (const i of righe) s += (p[i] - vm[i]) * dt[i] / pm[i]; w.tot = s; const forte = /^(scuffia|acqua|penalita)$/.test(w.tipo);
    if (!forte) for (const i of righe) { if (manca[i]) { const y = (passo(C.kn0[i], 0, true, true) - passo(C.kn0[i], 0, true, false)) * dt[i] / pm[i]; S[manca[i]][i] += y; d += y; } else if (w.tipo !== 'ammaina') ritmo[giu(i) ? 1 : 0].forEach((r, c) => { if (r) { S[K[DURANO[c]]][i] += r * dt[i]; d += r * dt[i]; } }); }
    s += w.metri || 0; w.kn = media(C.kn0, w.i0, w.i1 + 1); w.s = s - d; w.giusto = GIUSTI[w.tipo] ? fra(GIUSTI[w.tipo], w.kn) : 0; w.piu = w.s - w.giusto;
  }
  // virate e strambate di troppo: anche fatte bene costano, e chi ne fa molte piu' del necessario le paga per intero, col tempo che ci vuole dopo per rimettersi in assetto (ASSESTA: chi vira di continuo non va mai quel filo piu' forte che va chi tira dritto). BASTANO: quante ne servono in una gamba, contando un salto di vento o un incrocio
  for (const g of G) for (const c of ['virata', 'strambata']) { const L = W.filter(w => w.tipo === c && w.i >= g.i0 && w.i < g.i1), m = g.leg === 3 ? 2 : BASTANO; if (L.length > m) L.sort((x, y) => x.piu - y.piu).slice(0, L.length - m).forEach(w => { w.piu += w.giusto + ASSESTA; S[K.altro][w.i] -= ASSESTA; w.troppa = w.giusto + ASSESTA; w.giusto = 0; }); }
  // la virata (o la strambata) da cui si esce larghi per puntare la boa, perche' la layline era passata: il di piu' e' della layline
  for (const w of W) if (/^(virata|strambata)$/.test(w.tipo) && w.piu > 0) { const b = bordi.find(b => b.lay > 0 && b.i0 >= w.i1 && b.i0 < w.i1 + 12); if (b) { S[K.layline][w.i] += w.piu; b.lay += w.piu; w.s -= w.piu; w.piu = 0; } }
  // con la deriva alzata si vira e si gira la boa scivolando di lato: il di piu' e' suo
  for (const w of W) if (/^(virata|strambata|boa|ammaina|boa2)$/.test(w.tipo) && w.piu > 0 && media(C.pd, w.i0, w.i1 + 1) > .12) { S[K.deriva][w.i] += w.piu; w.s -= w.piu; w.piu = 0; }
  const E = { X, C, R, P, M, n, z, a, Lx, GUASTI, senza, rl, V, an, p, vm, q, pm, dt, N, S, W, G, B, bordi, partito, via, salti, suo, passo, conGen, dove, media, gen, T: X.tempo ?? C.t[z] }; if (spia) Object.assign(spia, E);
  E.lato = campo(E); E.voci = racconta(E); return E;
}

// ---------- le voci ----------
// Dai secondi alle poche righe che si leggono: una per causa, dalla piu' cara. Ogni voce dice quanti secondi, dove (gamba), perche' (i numeri per la frase), e i momenti: dove sta sulla mappa e da che istante rivederla
const RIGHE = 5, GUARDA = 40; // righe al massimo; righe del diario (dieci secondi) del momento peggiore da rivedere
export const soglia = T => Math.max(3, .008 * T); // secondi sotto i quali non si dice: non sarebbe piu' vero di quanto e' precisa la misura
// com'e' andata una boa: mancata, virata sopra, girata larga, girata piano
const comeBoa = (c, x) => (x.mancata ? 'mancata' : x.sopra > 8 ? 'sopra' : x.metri > (c === 'boa' ? 14 : 18) ? 'larga' : 'piano');
function racconta(E) {
  const { C, R, P, n, z, a, rl, V, an, dt, S, W, G, B, bordi, partito, p, vm, q, X, media, gen } = E, V0 = [], ms = E.soglia = soglia(E.T), nodi = i => Math.abs(V[Math.max(0, Math.min(z, i))]) / KN, gamba = i => G[E.dove(i)];
  const voce = (c, s, momenti, x = {}, g) => { if (!(s >= ms && momenti.length)) return; if (g === undefined) g = gamba(momenti[0].i); V0.push({ c, s, x, g, giro: x.volte > 1 && c !== 'layline' ? 0 : c === 'boa' || c === 'boa2' ? C.lap[Math.max(0, momenti[0].i - 1)] : g && (g.leg === 1 || g.leg === 2) ? g.lap : 0, momenti }); }, momento = (i, i0, i1, s) => ({ i, i0, i1, s });
  // quello che si perde nei tratti dritti
  // una regolazione si sbaglia in due modi, troppo lasca e troppo cazzata: sono due voci. Le righe dentro le manovre vanno al modo che pesa di piu'
  const MODI = { randa: b => b.m, fiocco: b => media(C.pj, b.i, b.e), vang: b => media(C.pv, b.i, b.e), base: b => media(C.po, b.i, b.e), cunn: b => media(C.pc, b.i, b.e), deriva: b => media(C.pd, b.i, b.e), gennaker: b => media(C.mg, b.i, b.e) - media(C.gen, b.i, b.e) }, segno = v => (v < 0 ? -1 : 1), due = c => { const k = K[c], f = MODI[c]; let q = 0; for (const b of B) q += b.Q[k] * segno(f(b)); const v = segno(q), L = [v, -v].map(v => ({ c, verso: v, A: new Float32Array(n) })), di = new Int8Array(n).fill(0); for (const b of B) if (b.Q[k] > 0 && segno(f(b)) !== v) di.fill(1, b.i, b.e); for (let i = 0; i < n; i++) L[di[i]].A[i] = S[k][i]; return L; };
  for (const { c, A, verso } of ['largo', 'stretto', 'alto', 'basso', 'layline', 'randa', 'fiocco', 'gennaker', 'vang', 'base', 'cunn', 'deriva', 'peso', 'sbandata', 'pesi', 'planata', 'aria', 'danni', 'issata', 'ammainata', 'senzagen'].flatMap(c => (MODI[c] ? due(c) : [{ c, A: S[K[c]] }]))) {
    const k = K[c]; let s = 0; for (let i = E.via; i < z; i++) s += A[i]; if (s < ms) continue; const M = [];
    if (/issata|ammainata|senzagen/.test(c)) { for (const g of G) if (g.leg === 2) { let t = 0, i0 = -1, i1 = 0; for (let i = g.i0; i < g.i1; i++) if (A[i] > 0) { t += A[i]; if (i0 < 0) i0 = i; i1 = i; } if (t > .8) M.push({ ...momento((i0 + i1) >> 1, i0, i1, t), g }); } }
    else for (const b of bordi) { let t = 0; for (let i = b.i0; i < b.i1; i++) t += A[i]; if (t < .5) continue; let m = 0, x = b.i0, y = 0; for (let i = b.i0; i < b.i1; i++) { m += A[i]; if (i - b.i0 >= GUARDA) m -= A[i - GUARDA]; if (m > y) { y = m; x = Math.max(b.i0, i - GUARDA + 1); } } const l = c === 'layline'; M.push(momento(l ? b.i0 : Math.min(b.i1 - 1, x + (Math.min(GUARDA, b.i1 - b.i0) >> 1)), b.i0, b.i1, l ? b.lay : t)); M[M.length - 1].da = l ? Math.max(0, b.i0 - 24) : x; } // la layline si guarda da quando si vira
    M.sort((x, y) => y.s - x.s); if (!M.length) continue; const pezzi = B.filter(b => b.Q[k] > 0), w = pezzi.reduce((t, b) => t + b.Q[k], 0) || 1, medio = f => pezzi.reduce((t, b) => t + f(b) * b.Q[k], 0) / w, x = {};
    if (/largo|stretto|alto|basso/.test(c)) x.gradi = Math.round(Math.abs(medio(b => b.A - b.ab))); if (verso) x.verso = verso; if (c === 'sbandata') { x.gradi = Math.round(medio(b => Math.abs(b.h))); x.dentro = medio(b => (!b.g && b.h > 0 && b.leva < E.Lx - .4 ? 1 : 0)) > .5; x.sopra = medio(b => b.h) < 0; } if (c === 'peso') { x.pro = medio(b => b.tr) > .3; x.tim = medio(b => b.trH) > .3 || !(P.trapezi > 1); x.trap = P.persone > 1; } if (c === 'pesi') x.verso = medio(b => (b.pl < .5 && b.su || b.aft < .1 ? -1 : 1)) > 0 ? 1 : -1;
    if (c === 'issata') { const g = M[0].g; let i = g.i0; while (i < g.i1 && !gen(i)) i++; x.sec = Math.round(C.t[i] - C.t[g.i0]); } if (c === 'ammainata') { const i = M[0].g.ul; x.metri = Math.round(Math.hypot(C.x[i] - R.leeMark[0], C.y[i] - R.leeMark[1])); } if (c === 'danni') { const L = {}; for (let i = E.via; i < z; i++) if (A[i] > 0) { const su = gen(i); for (const [q, f] of E.GUASTI) L[q] = (L[q] || 0) + f(i, su) * A[i]; if (C.leg[i] === 2 && !su && E.senza(i)) L[C.rotto[i] & 2 ? 'palo' : 'gen'] = (L[C.rotto[i] & 2 ? 'palo' : 'gen'] || 0) + A[i]; if (C.litri[i] > (x.litri || 0)) x.litri = C.litri[i]; } x.cosa = Object.entries(L).sort((p, q) => q[1] - p[1])[0]?.[0]; } if (c === 'aria') x.chi = sporca(E, A); if (c === 'layline') { const L = bordi.filter(b => b.lay >= 2).sort((p, q) => q.lay - p.lay); x.metri = Math.round((L[0] || bordi.find(b => b.lay > 0))?.oltre || 0); x.volte = L.length; }
    voce(c, s, M.filter((m, i) => i < 3 && m.s >= Math.max(1, .3 * M[0].s)), x, insieme(M, s, G, E.dove));
  }
  // i fatti: solo il di piu' rispetto a uno fatto bene
  { const L = W.filter(w => w.tipo === 'scuffia' && w.piu > 0).sort((x, y) => y.piu - x.piu), qui = w => momento(w.i, w.i0, w.i1, w.piu), testo = w => X.fatti.filter(f => f[1] === 'scuffia').sort((x, y) => Math.abs(x[0] - C.t[w.i]) - Math.abs(y[0] - C.t[w.i]))[0]?.[3] || ''; if (L.length < 3) for (const w of L) voce('scuffia', w.piu, [qui(w)], { testo: testo(w) }); else { const s = L.reduce((t, w) => t + w.piu, 0); voce('scuffia', s, L.slice(0, 4).map(qui), { testo: testo(L[0]), n: L.length }, insieme(L.map(w => ({ i: w.i, s: w.piu })), s, G, E.dove)); } } // da tre in su in una riga sola, se no riempiono la lista: si dice la causa della piu' cara
  for (const w of W) { w.i ??= w.i0; if (w.tipo === 'acqua') voce('acqua', w.piu, [momento(w.i, w.i0, w.i1, w.piu)], { chi: w.chi }); if (w.tipo === 'penalita') { const f = X.fatti.filter(f => f[1] === 'penalita' && f[0] <= C.t[w.i]).pop(); voce('penalita', w.piu, [momento(w.i, w.i0, w.i1, w.piu)], { id: f?.[2] || '' }); } if (w.tipo === 'prua') voce('prua', w.piu, [momento(w.i, w.i0, w.i1, w.piu)], {}); if (w.tipo === 'partenza') { const P0 = X.fatti.filter(f => f[1] === 'penalita' && f[0] <= C.t[w.i]).pop(); let prima = P0?.[2] === 'partenza' ? 1 : 0; for (let i = E.via; i < w.i; i++) if (C.ocs[i]) prima = 1; voce('partenza', w.piu, [momento(w.i, w.i0, w.i1, w.piu)], { sec: Math.round(w.t), nodi: w.v, prima, id: P0?.[2] }, { leg: 0, lap: 1 }); } }
  for (const [c, tipi] of [['boa', ['boa']], ['boa2', ['ammaina', 'boa2']]]) { const L = []; for (const w of W) if (tipi.includes(w.tipo)) { const u = L.find(l => l.w.i === w.i); if (u) { u.s += w.piu; u.i0 = Math.min(u.i0, w.i0); u.i1 = Math.max(u.i1, w.i1); } else L.push({ ...momento(w.i, w.i0, w.i1, w.piu), w }); } const T0 = new Map(); for (const m of L) { let lento = 99; for (let i = m.i0; i <= Math.min(m.i1, m.i + 24); i++) lento = Math.min(lento, nodi(i)); let sopra = 0; if (c === 'boa') for (let i = m.i; i > Math.max(m.i0, m.i - 28); i--) if (an[i] < 70 && Math.sign(C.twa[i]) !== Math.sign(C.twa[i - 1])) { sopra = Math.round(a[i] - R.len); break; } const x = { metri: Math.round(m.w.far), nodi: lento, sopra, mancata: Math.round(m.w.mancata || 0) }, come = comeBoa(c, x); if (m.s > 1.5) T0.set(come, [...(T0.get(come) || []), { m, x }]); }
    for (const q of T0.values()) { q.sort((a, b) => b.m.s - a.m.s); voce(c, q.reduce((t, r) => t + r.m.s, 0), q.slice(0, 4).map(r => r.m), { ...q[0].x, volte: q.length }, q.length > 1 ? null : undefined); } } // in piu' giri lo stesso errore alla stessa boa e' una voce sola
  for (const c of ['virata', 'strambata']) {
    const L = W.filter(w => w.tipo === c && w.piu > .8).sort((x, y) => y.piu - x.piu); if (!L.length) continue; const s = L.reduce((t, w) => t + w.piu, 0), pesa = f => L.reduce((t, w) => t + f(w) * w.piu, 0) / s; for (const w of L) { let f = 0, x = 0; for (let i = w.i0; i <= w.i1; i++) { if (an[i] < 32 && V[i] < 1.5) f += dt[i]; if (i > w.i + 2 && i < w.i + 20) x = Math.max(x, an[i]); } w.fermo = f; w.esce = x; w.nodi = nodi(w.i + 12); w.ab = B.find(b => b.i >= w.i)?.ab ?? 44; }
    const troppe = L.filter(w => w.troppa), fermo = pesa(w => w.fermo), esce = pesa(w => w.esce - w.ab), x = { n: L.length, su: W.filter(w => w.tipo === c).length, nodi: pesa(w => w.nodi) }; if (troppe.reduce((t, w) => t + w.troppa, 0) > .5 * s) { const g = E.dove(troppe[0].i); x.bastano = G[g].leg === 3 ? 2 : BASTANO; x.fatte = W.filter(w => w.tipo === c && E.dove(w.i) === g).length; } else if (c === 'virata' && fermo > 2.5) x.fermi = Math.round(L[0].fermo); else if (c === 'virata' && esce > 17) x.gradi = Math.round(pesa(w => w.esce)); voce(c, s, L.slice(0, 3).filter(w => w.piu > .3 * L[0].piu).map(w => momento(w.i, w.i0, w.i1, w.piu)), x, insieme(L.map(w => ({ ...w, s: w.piu })), s, G, E.dove));
  }
  // il lato del campo: quanto vento e quali salti ha trovato chi e' il termine di paragone, sulla stessa gamba
  if (E.lato) { const L = E.lato.gambe.filter(l => l.s >= Math.max(5, 1.5 * ms)).sort((x, y) => y.s - x.s), l = L[0]; /* sotto i cinque secondi il vento delle due rotte non si distingue bene */ if (l) voce('lato', l.s, [momento(l.i, l.g.i0, l.g.i1, l.s)], { chi: E.lato.chi, forza: l.forza, salti: l.salti, nodi: l.nodi, verso: l.verso }, l.g); }
  V0.sort((x, y) => y.s - x.s); const L = V0.slice(0, RIGHE); E.persi = L.reduce((t, v) => t + Math.round(v.s), 0); E.totale = (E.lato?.gambe.reduce((t, g) => Math.max(t, g.s), 0) || 0) + W.reduce((t, w) => t + w.piu, 0) + S.reduce((t, A, c) => (c === K.partenza ? t : t + A.reduce((x, y) => x + y, 0)), 0); return L; // persi: la somma di quello che si legge, non un secondo di piu'. totale: anche le briciole, e quello che resta senza una causa
}
// Il lato del campo. Il vento non e' uguale dappertutto: per ogni gamba si guarda quello che ha trovato lungo la sua rotta l'altra barca (X.paragone, il primo arrivato), con lo stesso passo di un buon marinaio, e si confronta col mio. s: secondi che il vento ha regalato a lei; forza: per i nodi, salti: per la direzione
function campo(E) {
  const { X, C, R, G, passo, rl } = E, j = X.paragone, Z = X.A[j]; if (!Z || !X.field?.sample) return null; const o = {}, gambe = [], t = k => C.t[Math.min(E.z, k * ALTRE)] - X.scarto, na = Math.min(X.na, Math.floor(E.z / ALTRE) + 1);
  for (const g of G) {
    if (g.leg !== 1 && g.leg !== 2 || g.i1 - g.i0 < 60 || g === G[0] && C.leg[E.via]) continue; let buco = false; const cod = g.leg + 8 * g.lap, giu = g.leg === 2; let k0 = -1, k1 = -1; for (let k = 0; k < na; k++) if (Z[k * NA + 2] === cod) { if (k0 < 0) k0 = k; k1 = k; } if (k0 < 0 || k1 - k0 < 30 || k1 >= na - 1) continue; // la gamba deve esserci tutta
    let m = 0, st = 0, kn = 0, lat = 0, n = 0; for (let k = k0; k <= k1; k++) { const x = Z[k * NA], y = Z[k * NA + 1]; X.field.sample(x, y, t(k), o); const v = passo(o.tws / KN, 0, giu, true); m += v; kn += o.tws / KN; lat += R.ar(x, y)[1]; n++; if (k < k1) { const dx = Z[(k + 1) * NA] - x, dy = Z[(k + 1) * NA + 1] - y, s = giu ? -1 : 1; if (Math.hypot(dx, dy) > SALTO) buco = true; st += s * (dx * R.up[0] + dy * R.up[1] - dx * Math.sin(o.twd) - dy * Math.cos(o.twd)); } } if (buco) continue; m /= n; st /= m; kn /= n; lat /= n;
    const S = giu || g.lap > 1 ? R.len + R.low : R.len, mio = S / g.pm - g.salti, suo = S / m - st; let kn0 = 0, l0 = 0; for (let i = g.i0; i < g.i1; i++) { kn0 += C.kn0[i]; l0 += rl[i]; } kn0 /= g.i1 - g.i0; l0 /= g.i1 - g.i0; let i = g.i0, d = -1; for (let q = g.i0; q < g.i1; q++) if (Math.abs(rl[q] - lat) > d) { d = Math.abs(rl[q] - lat); i = q; }
    gambe.push({ g, i, s: mio - suo, forza: S / g.pm - S / m, salti: st - g.salti, nodi: kn - kn0, verso: Math.abs(lat - l0) > 25 ? Math.sign(lat - l0) : 0 });
  }
  return { chi: X.chi[j], gambe };
}
// in che gamba: quella sola se quasi tutto e' li', altrimenti tutte le boline o tutte le poppe (lap 0), o niente
function insieme(M, s, G, dove) { const L = new Map(); let t = 0; for (const m of M) { const g = m.g || G[dove(m.i)]; L.set(g, (L.get(g) || 0) + m.s); t += m.s; } const [g, x] = [...L].sort((a, b) => b[1] - a[1])[0]; if (x > .75 * t) return g; const giu = [...L.keys()].map(g => g.leg === 2); return giu.every(Boolean) ? { leg: 2, lap: 0 } : giu.some(Boolean) ? null : { leg: 1, lap: 0 }; }
// di chi era l'aria sporca: quello che le stava piu' vicino sopravvento, contato riga per riga
function sporca({ X, C, S, z }, A) { const v = new Map(); for (let i = 0; i < z; i += 2) { if (!(A[i] > 0)) continue; let d = 60, k = -1; X.A.forEach((Z, j) => { const o = i * 2; if (!(o + 3 < X.na * 4) || !Z[o + 3]) return; const dx = Z[o] - C.x[i], dy = Z[o + 1] - C.y[i], q = Math.hypot(dx, dy); if (q < d && dx * Math.sin(C.twd0[i]) + dy * Math.cos(C.twd0[i]) > -2) { d = q; k = j; } }); if (k >= 0) v.set(k, (v.get(k) || 0) + A[i]); } const [k] = [...v].sort((a, b) => b[1] - a[1])[0] || []; return k === undefined ? null : X.chi[k]; }

// ---------- le frasi ----------
// dove: in che parte della regata. perche': che cosa e' successo, con parole da barca e i numeri che servono a non rifarlo. nome(id): come si chiama l'altra barca
export function dove(v, giri = 1) { const g = v.g, d = v.c === 'boa' ? T('Boa di bolina') : v.c === 'boa2' ? T('Boa di poppa') : !g ? T('Tutta la regata') : g.leg === 0 ? T('Partenza') : g.leg === 3 ? T('Ultima bolina') : g.leg === 2 ? T('In poppa') : T('Di bolina'); return giri > 1 && v.giro ? T('{0}, giro {1}', d, v.giro) : d; }
const giro360 = id => (id === 'urto' ? T('360 per un contatto') : id === 'partenza' ? T('360 per la partenza anticipata') : id === 'comitato' ? T('360 per il comitato toccato') : T('360 per una boa toccata'));
export function perche(v, nome = () => null) {
  const x = v.x, su = x.verso > 0, kn = q => num(q), chi = x.chi != null ? nome(x.chi) : null; switch (v.c) {
    case 'partenza': return x.prima ? T('partenza anticipata, ripartiti dopo {0} s', x.sec) : x.id ? T('{0}, sulla linea dopo {1} s', giro360(x.id), x.sec) : T('sulla linea {0} s dopo il via, a {1} nodi', x.sec, kn(x.nodi));
    case 'scuffia': return (x.n ? T('{0} scuffie', x.n) + ' · ' : '') + (x.testo || T('Scuffia'));
    case 'acqua': return x.chi === 1 ? T('timoniere in acqua') : x.chi === 2 ? T('prodiere in acqua') : T('tutti e due in acqua');
    case 'penalita': return giro360(x.id);
    case 'prua': return T('fermi con la prua al vento');
    case 'virata': return x.bastano ? T('{0} virate, ne bastavano {1}', x.fatte, x.bastano) : x.n > 1 ? (x.fermi ? T('{0} virate, fermi con la prua al vento', x.n) : x.gradi ? T('{0} virate, uscite larghe a {1}°', x.n, x.gradi) : T('{0} virate, uscite a {1} nodi', x.n, kn(x.nodi))) : x.fermi ? T('virata: {0} s con la prua al vento', x.fermi) : x.gradi ? T('virata, uscita larga a {0}°', x.gradi) : T('virata, uscita a {0} nodi', kn(x.nodi));
    case 'strambata': return x.bastano ? T('{0} strambate, ne bastavano {1}', x.fatte, x.bastano) : x.n > 1 ? T('{0} strambate, uscite a {1} nodi', x.n, kn(x.nodi)) : T('strambata, uscita a {0} nodi', kn(x.nodi));
    case 'boa': case 'boa2': { const f = { mancata: () => (v.c === 'boa' ? T('passati sotto, girata {0} s dopo', x.mancata) : T('mancata, ripresa {0} s dopo', x.mancata)), sopra: () => T('virata {0} m sopra la boa', x.sopra), larga: () => T('girata larga, a {0} m', x.metri), piano: () => T('girata piano, scesi a {0} nodi', kn(x.nodi)) }[comeBoa(v.c, x)](); return x.volte > 1 ? T('{0}, {1} volte', f, x.volte) : f; }
    case 'issata': return T('gennaker su {0} s dopo la boa', x.sec);
    case 'ammainata': return T('gennaker giù {0} m prima della boa', x.metri);
    case 'senzagen': return T('senza gennaker');
    case 'largo': return T('{0}° troppo larghi', x.gradi);
    case 'stretto': return T('{0}° troppo stretti', x.gradi);
    case 'alto': return T('{0}° troppo orzati', x.gradi);
    case 'basso': return T('{0}° troppo poggiati', x.gradi);
    case 'layline': return x.volte > 1 ? T('{0}, {1} volte', T('layline passata di {0} m', x.metri), x.volte) : T('layline passata di {0} m', x.metri);
    case 'randa': return su ? T('randa troppo lasca') : T('randa troppo cazzata');
    case 'fiocco': return su ? T('fiocco troppo lasco') : T('fiocco troppo cazzato');
    case 'gennaker': return su ? T('gennaker troppo lasco, si sgonfia') : T('gennaker troppo cazzato');
    case 'vang': return su ? T('vang troppo lasco') : T('vang troppo cazzato');
    case 'base': return su ? T('tesabase troppo lasco') : T('tesabase troppo cazzato');
    case 'cunn': return su ? T('cunningham troppo lasco') : T('cunningham troppo cazzato');
    case 'deriva': return su ? T('deriva alzata') : T('deriva troppo giù');
    case 'peso': return !x.trap || x.pro && x.tim ? T('poco peso fuori') : !x.pro && !x.tim ? T('seduti tutti e due, serviva il trapezio') : x.pro ? T('timoniere seduto, serviva al trapezio') : T('prodiere seduto, serviva al trapezio');
    case 'sbandata': return x.sopra ? T('barca sbandata sopravvento di {0}°', x.gradi) : x.dentro ? T('barca sbandata di {0}°, pesi dentro', x.gradi) : T('barca sbandata di {0}°', x.gradi);
    case 'pesi': return su ? T('pesi troppo a poppa') : T('pesi troppo avanti, niente planata');
    case 'planata': return T('fuori dalla planata');
    case 'aria': return chi ? T('aria sporca di {0}', chi) : T('aria sporca');
    case 'danni': return x.cosa === 'acqua' ? T('Acqua: {0} litri', Math.round(x.litri)) : T({ main: 'Randa strappata', jib: 'Fiocco strappato', gen: 'Gennaker strappato', timone: 'Timone rotto', palo: 'Palo spezzato' }[x.cosa] || 'Randa strappata');
    case 'lato': return x.forza >= x.salti ? (x.verso ? T(x.verso > 0 ? 'più vento a destra, dov’era {0}' : 'più vento a sinistra, dov’era {0}', chi || '') : T('{0} ha trovato più vento', chi || '')) : T('{0} ha preso meglio i salti di vento', chi || '');
  } return '';
}

// quello che serve per i conti, staccato dalla partita: cosi' si puo' anche mettere da parte. paragone: il primo degli altri, quello arrivato o quello piu' avanti
export function raccogli(G, S = G.S) {
  const A = S.altri, t = q => (q.e.done && q.e.time ? q.e.time : 1e6 - S.flotta.strada(q.e)), primo = A.filter(q => !q.ritirata).sort((p, q) => t(p) - t(q))[0]; return { C: G.C, n: G.n, A: G.A, na: G.na, chi: G.chi, fatti: G.fatti, race: S.race, field: S.field, scarto: G.scarto, scheda: S.b.scheda, seme: S.o.seed, vento: S.field.cfg, gara: { len: S.race.len, laps: S.race.laps, w: S.race.w }, tempo: S.me.done ? S.me.time : null, paragone: primo ? G.chi.indexOf(primo.id) : -1, altri: A.map(q => ({ id: q.id, nome: q.nome, livrea: q.livrea, t: q.e.done ? q.e.time : null, via: !!q.ritirata })) };
}
