// Le sfide: da uno a tre minuti, una medaglia in fondo. Un meccanismo solo per tutte.
// Nessun codice grafico e nessuna pagina: Sfida sta accanto a Session, guarda la barca a ogni passo, tiene boe e cronometro, conta, decide quando e' finita. Si prova con node (test/sfide.test.mjs) e la puo' usare la rete: fa i conti chi porta la barca.
// Senza pagina: new Session(opzioni('slalom', { role: 'timoniere' })), poi S.step(DT, ingressi) finche' S.over; in S.over.sfida il risultato: id, modo, valore, medaglia, perche
// Le condizioni sono sempre le stesse, per tutti e a ogni tentativo: vento, raffiche, onde, posto e assetto di partenza. La fisica e' quella del resto del gioco, e gli aiuti pure.
import { DT, DEG as D } from './physics.js';
import { KN, clamp, lerp, smooth, wrap } from './wind.js';
import { T, num } from './lingua.js';
import { ostacoli } from './urti.js';

const LONTANO = [1e6, 1e6];
// da una rotta (gradi bussola) al vettore: est, nord
const verso = g => [Math.sin(g * D), Math.cos(g * D)];

// ---------- in due: quanto ci si muove insieme ----------
// Si guarda la barca, non i tasti: dove stanno i due corpi, la prua rispetto al vento, il gennaker, la scotta. Cosi' vale per due sulla stessa tastiera e per due lontani. Solo la risposta a una raffica si legge dai gesti, perche' gambe e mano lavorano un po' da sole (js/duo.js)
// Ogni mossa vale da 0 a 100. Insieme: quanto passa fra il gesto dell'uno e quello dell'altro. Momento: se e' quello giusto per la barca. Piatta: la sbandata piu' grande. Veloce: quanta velocita' resta
export const PESI = { insieme: 45, momento: 15, piatta: 22, veloce: 18 };
const scala = (v, buono, male) => clamp((male - v) / (male - buono), 0, 1), piatta = (h, buono = 12, male = 36) => scala(Math.abs(h), buono, male);
export const punteggio = q => Math.round(Object.keys(PESI).reduce((a, k) => a + PESI[k] * (q[k] || 0), 0));
const media = (L, n) => L.reduce((a, m) => a + m.punti, 0) / n, ultima = Z => (Z.mosse.length ? ' · ' + Math.round(Z.mosse[Z.mosse.length - 1].punti) : '');
export class Coppia {
  constructor(S) { this.S = S; this.t = 0; this.w = S.b.windSide; this.lato = { helm: 0, crew: 0 }; this.pass = { helm: -99, crew: -99 }; this.v = S.b.speedKn; this.M = null; this.fuori = []; this.g = { helm: -99, crew: -99 }; this.a0 = Math.abs(S.b.TWA) / D; this.tP = this.tO = this.tI = -99; this.ws = S.b.w.tws; this.R = null; this.quiete = 2; this.prec = {}; }
  pronte() { return this.fuori.splice(0); }
  // chi dei due sta facendo qualcosa adesso: dai tasti in due sulla stessa tastiera, dalla mano spedita in rete
  gesti() { const S = this.S, I = S.inp || {}, fa = (i, ...k) => !!i && k.some(n => Math.abs(i[n] || 0) > .05); if (S.duo) return [fa(I.timoniere, 'rud', 'rudAbs', 'peso', 'sheet', 'sheetD'), fa(I.prodiere, 'peso', 'sheet', 'sheetD')]; const m = S.comp?.M?.c, p = this.prec, c = m ? ['crewY', 'trapExt', 'main', 'gen', 'jib'].some(k => Math.abs((m[k] || 0) - (p[k] ?? m[k] ?? 0)) > .004) : false; if (m) Object.assign(p, m); return [fa(I, 'rud', 'rudAbs', 'body', 'sheet', 'sheetD'), c]; }
  passo(dt) {
    const S = this.S, b = S.b, w = b.windSide, a = Math.abs(b.TWA) / D, h = b.heelLee / D, vela = b.mode === 'sail'; this.t += dt; const t = this.t;
    for (const [k, y] of [['helm', b.helmY], ['crew', b.crewPos]]) { const l = y > .06 ? 1 : y < -.06 ? -1 : this.lato[k]; if (l !== this.lato[k]) { if (this.lato[k]) { this.pass[k] = t; const M = this.M; if (M && l === M.w) M.ore[k] ??= t - M.t0; } this.lato[k] = l; } } // conta la prima volta che si passa: dopo, qualche passo avanti e indietro serve a tenere piatta la barca
    // la mossa in corso: prua o poppa che passano nel vento
    if (w !== this.w) { if (this.M && this.M.t < 1.2) this.M = null; else { this.finisci(); if (vela) this.M = { tipo: a < 90 ? 'virata' : 'strambata', t: 0, t0: t, w, v0: Math.max(1, this.v), vm: 99, h: 0, ore: {} }; if (this.M) for (const k of ['helm', 'crew']) if (this.lato[k] === w && this.pass[k] > t - 4) this.M.ore[k] = this.pass[k] - t; } this.w = w; }
    const M = this.M; if (M) { M.t += dt; if (vela) { M.h = Math.max(M.h, Math.abs(h)); M.vm = Math.min(M.vm, b.speedKn); } else M.giu = true; if (M.t > 5 || M.giu) this.finisci(); } else if (vela) this.v += (b.speedKn - this.v) * Math.min(1, dt / 1.5);
    this.drizza(dt, b, a, h, t, vela); this.raffica(dt, b, a, h, t, vela); this.a0 = a;
  }
  finisci() {
    const M = this.M; this.M = null; if (!M) return; const th = M.ore.helm ?? null, tc = M.ore.crew ?? null, ok = th !== null && tc !== null && !M.giu, su = M.tipo === 'virata'; M.d = ok ? Math.max(0, Math.abs(th - tc) - (!su && tc < th ? .5 : 0)) : null; // strambando il prodiere va per primo: fino a mezzo secondo non e' un ritardo
    M.chi = ok ? (th > tc ? 'timoniere' : 'prodiere') : th === null && tc === null ? null : th === null ? 'timoniere' : 'prodiere';
    // in virata si passa con la prua nel vento o subito dopo, in strambata insieme al boma; quanta velocita' resta a chi la fa bene e' misurato (test/sfide_tara.mjs)
    const mid = ok ? (th + tc) / 2 : 9; M.voti = { insieme: ok ? scala(M.d, .20, 1.9) : 0, momento: scala(Math.max(0, mid - (su ? 1.0 : .8), (su ? -.4 : -.8) - mid), .1, 1.5), piatta: M.giu ? 0 : piatta(M.h), veloce: M.giu ? 0 : scala(-M.vm / M.v0, su ? -.52 : -.60, -.20) }; M.punti = punteggio(M.voti); this.fuori.push(M);
  }
  // issata, ammainata, orzata: due gesti che si devono incontrare
  drizza(dt, b, a, h, t, vela) {
    const c = b.cmd, G = this.G ||= { su: c.gen_up, piena: b.hoist > .95 }; if (a > 100 && this.a0 <= 100) this.tP = t; if (a < 100 && this.a0 >= 100) this.tO = t; const D1 = this.D1;
    if (c.gen_up && !G.su) { this.D1 = { tipo: 'issata', t: 0, t0: t, h: 0, v0: Math.max(1, b.speedKn), vm: 99 }; } else if (!c.gen_up && G.su && b.hoist > .3 && vela) this.D1 = { tipo: 'ammainata', t: 0, t0: t, h: 0, v0: Math.max(1, b.speedKn), vm: 99 }; G.su = c.gen_up;
    if (D1) { D1.t += dt; if (vela) { D1.h = Math.max(D1.h, Math.abs(h)); D1.vm = Math.min(D1.vm, b.speedKn); } else D1.giu = true;
      if (D1.tipo === 'issata') { if (D1.giu || b.hoist > .98 && b.fill.gen > .6 || D1.t > 14) { const d = this.tP > 0 ? D1.t0 - this.tP : 3; D1.d = Math.abs(d - .4); D1.chi = d > .4 ? 'prodiere' : 'timoniere'; D1.voti = { insieme: scala(D1.d, .8, 5), momento: scala(D1.t, 5, 11), piatta: D1.giu ? 0 : piatta(D1.h), veloce: D1.giu ? 0 : scala(-D1.vm / D1.v0, -.75, -.35) }; D1.punti = D1.giu ? 0 : punteggio(D1.voti); this.fuori.push(D1); this.D1 = null; } }
      // giu' del tutto, e subito dopo la prua che va su: chi orza col gennaker ancora in mano, o ammaina troppo presto, non sta andando insieme
      else if (D1.giu || (D1.tG ??= b.hoist <= .02 ? t : undefined) !== undefined && (this.tO > D1.t0 || t - D1.tG > 9) || D1.t > 16) { const d = this.tO > D1.t0 && D1.tG !== undefined ? this.tO - D1.tG : D1.tG === undefined ? -3 : 9; D1.d = d; D1.chi = d < 0 ? 'prodiere' : 'timoniere'; D1.voti = { insieme: d < 0 ? scala(-d, .3, 2.5) : scala(d, 2, 8), momento: scala(D1.t, 5, 12), piatta: D1.giu ? 0 : piatta(D1.h), veloce: D1.giu ? 0 : scala(-D1.vm / D1.v0, -.70, -.30) }; D1.punti = D1.giu ? 0 : punteggio(D1.voti); this.fuori.push(D1); this.D1 = null; this.O = { tipo: 'orzata', t: 0, t0: t, h: 0, v0: Math.max(1, b.speedKn), vm: 99 }; } }
    const O = this.O; if (O) { O.t += dt; if (vela) { O.h = Math.max(O.h, Math.abs(h)); O.vm = Math.min(O.vm, b.speedKn); } else O.giu = true; if (O.tb === undefined && a < 58) O.tb = O.t; if (O.tm === undefined && b.sMain > .60 && a < 75) O.tm = O.t; if (O.tc === undefined && b.trap > .6) O.tc = O.t; // randa dentro e prodiere fuori, nello stesso momento
      if (O.giu || O.tb !== undefined && O.tm !== undefined && O.tc !== undefined || O.t > 15) { const ok = O.tm !== undefined && O.tc !== undefined; O.d = ok ? Math.abs(O.tm - O.tc) : null; O.chi = !ok ? null : O.tm > O.tc ? 'timoniere' : 'prodiere'; O.voti = { insieme: ok ? scala(O.d, .8, 5) : 0, momento: scala(O.t, 6, 14), piatta: O.giu ? 0 : piatta(O.h), veloce: O.giu ? 0 : scala(-O.vm / O.v0, -.60, -.25) }; O.punti = O.giu ? 0 : punteggio(O.voti); this.fuori.push(O); this.O = null; } }
  }
  // una raffica, o un buco, che arriva mentre si va dritti: chi si muove per primo, quanto dopo si muove l'altro, quanto sbanda la barca. Se resta piatta non c'era niente da fare
  raffica(dt, b, a, h, t, vela) {
    const v = b.w.tws, R = this.R, calma = vela && !this.M && a > 33 && a < 75 && b.hoist < .02 && Math.abs(b.r) < .35; this.ws += (v - this.ws) * dt / 5; this.quiete = calma ? this.quiete + dt : 0; if (!R) { if (this.quiete > 1.5 && Math.abs(v / this.ws - 1) > .13) { this.R = { tipo: 'raffica', su: v > this.ws, t: 0, t0: t, h: 0, v0: Math.max(1, b.speedKn), vm: 99 }; this.quiete = 0; } return; }
    R.t += dt; if (!vela) R.giu = true; else { R.h = Math.max(R.h, Math.abs(h - 3)); R.vm = Math.min(R.vm, b.speedKn); } const [H, C] = this.gesti(); if (H && R.th === undefined) R.th = R.t; if (C && R.tc === undefined) R.tc = R.t; if (R.t < 5 && !R.giu) return;
    const due = R.th !== undefined && R.tc !== undefined; R.d = due ? Math.abs(R.th - R.tc) : null; R.chi = due ? (R.th > R.tc ? 'timoniere' : 'prodiere') : R.th === undefined ? 'timoniere' : 'prodiere'; const p = R.giu ? 0 : piatta(R.h, 8, 30); R.voti = { insieme: Math.max(due ? scala(R.d, .5, 4) : 0, p > .97 ? 1 : 0), momento: due ? scala(Math.max(R.th, R.tc), 1.5, 5) : p > .97 ? 1 : 0, piatta: p, veloce: R.giu ? 0 : scala(-R.vm / R.v0, -.80, -.40) }; R.punti = R.giu ? 0 : punteggio(R.voti); this.fuori.push(R); this.R = null; this.quiete = 0;
  }
}

// ---------- l'elenco ----------
// Ogni voce: id; nome; riga, che cosa si fa, otto parole al massimo; due: solo per due persone; misura: come si scrive il risultato (tempo, metri, nodi, punti); meno: vince il numero piu' piccolo; sec: quanto dura al massimo
// o: le condizioni (opzioni di Session); prepara, passo: all'inizio e a ogni passo di fisica; rotta: dove va il computer quando la barca e' sua, dieci volte al secondo; strada: anche quando chi gioca fa il prodiere; ora: l'orologio; stato: la riga a schermo
// corsia: in rete si fa tutti insieme, ognuno nel suo pezzo di lago: metri est e nord fra una barca e la vicina, di traverso alla strada che si fa. Senza corsia la sfida in rete non c'e'. punto: a che punto si e' (piu' e' meglio), quanti: su quanti
// soglie: bronzo, argento, oro, secondo come la si fa: da timoniere, da prodiere, in due. Tarate con le prove (test/sfide_tara.mjs), non a occhio
export const SFIDE = [
  { id: 'partenza', nome: 'Partenza perfetta', riga: 'Sulla linea, al via, a tutta velocità', misura: 'metri', meno: true, sec: 60,
    o: { mode: 'regata', wind: { mean: 12, gust: .14, gustFreq: .45, lull: .12, lullFreq: .35, shift: 3, waves: .35 }, seed: 11, count: 40, laps: 1, len: 260, rival: 'buono', avversari: ['jonas', 'nina', 'luca', 'greta', 'sofie'] },
    soglie: { timoniere: [15, 10, 5], prodiere: [7.3, 4.5, 2.7], due: [15, 10, 6.2] },
    dopo: 15, ideale: 34, // quanti secondi dopo il via si misura, e quanti metri verso il vento ha fatto a quel punto chi passa la linea allo zero gia' a tutta velocita': 33-34, da ogni posto della linea, col computer esperto
    prepara(Z, S) { S.ocsMsg = 1; },
    passo(Z, dt, S, b) {
      const a = S.race.ar(b.x, b.y)[0], c = S.clock, q = this; Z.dalla = -a; if (S.me.pen > 0 && !S.me.ocs) { Z.chiudi(null, 'Contatto: avevi torto'); return; } if (c < 0) return;
      if (S.me.ocs && S.me.leg === 'via') { S.dice(T('Partenza anticipata'), 6, 3); Z.oltre = Math.max(0, a); Z.chiudi(null, 'Partenza anticipata'); return; }
      Z.persi = Math.max(0, q.ideale * c / q.dopo - a); if (c >= q.dopo) Z.chiudi(Math.max(0, q.ideale - a)); },
    ora: (Z, S) => S.clock, stato: (Z, S) => (S.clock < 0 ? T('{0} m alla linea', Math.max(0, Math.round(Z.dalla))) : T('persi {0} m', Math.round(Z.persi || 0))) },

  { id: 'slalom', nome: 'Slalom', riga: 'Arancio a sinistra, gialle a dritta', misura: 'tempo', meno: true, sec: 180,
    o: { mode: 'libera', wind: { mean: 13, gust: .16, gustFreq: .45, lull: .12, lullFreq: .3, shift: 3, waves: .35 }, seed: 7, start: 'lasco' },
    soglie: { timoniere: [105, 93, 82], prodiere: [97, 84, 81], due: [115, 92, 82] }, corsia: [-8.3, 39.1], quanti: 10, punto: Z => Z.k,
    strada: true, twa: 102, boe: 10, passo_: 36, largo: 3.5, prima: 50, tocco: 5, salto: 10, // rotta della fila rispetto al vento; quante boe, ogni quanti metri, di quanto sono sfalsate; metri prima della prima; secondi per ogni boa toccata, e per ogni boa passata dalla parte sbagliata: andare dritti deve costare piu' di quel che fa guadagnare
    prepara(Z, S) {
      const q = this, g = 180 - q.twa, [ux, uy] = verso(g), [lx, ly] = verso(g - 90), x0 = Z.ox - 200, y0 = Z.oy - 150; Z.asse = [ux, uy, lx, ly, x0, y0]; // u: avanti lungo la fila; l: a sinistra
      Z.boe = Array.from({ length: q.boe }, (_, i) => { const lato = i % 2 ? 1 : -1, a = q.prima + i * q.passo_, l = lato * q.largo; return { x: x0 + ux * a + lx * l, y: y0 + uy * a + ly * l, a, l, lato, id: 'b' + i, fatta: 0 }; }); // lato: -1 si lascia a sinistra, 1 a destra
      Z.metti(x0, y0, q.twa); Z.siedi(0); S.ai.noGen = true; Z.k = 0; Z.pena = 0; }, // noGen: il prodiere non issa di testa sua. Se glielo si chiede, si'
    dove(Z, b) { const [ux, uy, lx, ly, x0, y0] = Z.asse, dx = b.x - x0, dy = b.y - y0; return [dx * ux + dy * uy, dx * lx + dy * ly]; },
    passo(Z, dt, S, b) {
      const q = this, [a, l] = q.dove(Z, b), B = Z.boe[Z.k]; Z.tocca(dt, B2 => { if (B2.toccata) return; B2.toccata = true; Z.pena += q.tocco; S.dice(T('Boa toccata: +{0} s', q.tocco), 5, 1.8); S.ev.push(['tocco']); });
      if (a > B.a && b.mode === 'sail') { const bene = (l - B.l) * B.lato > 0; B.fatta = bene ? 1 : -1; if (!bene) { Z.pena += q.salto; S.dice(T('Boa saltata: +{0} s', q.salto), 5, 1.8); S.ev.push(['blocked']); } else S.ev.push(['mark']); Z.k++; }
      if (Z.k >= q.boe) { Z.chiudi(Z.t + Z.pena); return; } if (Z.t > q.sec) Z.chiudi(null, 'Tempo scaduto'); const M = Z.boe[Z.k], [,, lx, ly] = Z.asse; Z.meta = { x: M.x + lx * M.lato * 3.4, y: M.y + ly * M.lato * 3.4, h: 1.2 }; }, // il segno sta sull'acqua dove si passa, non sulla boa
    // la strada buona: una curva morbida che passa a qualche metro da ogni boa, dalla parte giusta; un po' piu' larga dove si passa poggiando, perche' li' si taglia. a: metri lungo la fila; torna metri di lato
    traccia(Z, a, sin = 4.3, des = 3.5) { const q = this, L = Z.boe, i = clamp(Math.floor((a - q.prima) / q.passo_), -1, L.length - 1), p = k => { if (k < 0) return 0; const B = L[Math.min(k, L.length - 1)]; return B.l + B.lato * (B.lato < 0 ? sin : des); }, s = clamp((a - q.prima - i * q.passo_) / q.passo_, 0, 1); return lerp(p(i), p(i + 1), (1 - Math.cos(Math.PI * s)) / 2); },
    rotta(Z, S, ai, b) { ai.noGen = true; const [ux, uy, lx, ly] = Z.asse, [a, l] = this.dove(Z, b), da = 7 + b.u * .9, dl = this.traccia(Z, a + da) - l; Z.vaiA(ai, Math.atan2(ux * da + lx * dl, uy * da + ly * dl)); },
    ora: Z => Z.t, stato: Z => T('Boa {0} di {1}', Math.min(Z.k + 1, Z.boe.length), Z.boe.length) + (Z.pena ? ' · +' + T('{0} s', Z.pena) : '') },

  { id: 'strambate', nome: 'Dieci strambate', riga: 'Più in fretta che puoi, senza scuffiare', misura: 'tempo', meno: true, sec: 180,
    o: { mode: 'libera', wind: { mean: 14.5, gust: .20, gustFreq: .5, lull: .15, lullFreq: .3, shift: 4, waves: .4 }, seed: 3, start: 'lasco', gen: true, holder: 'helm', dove: [0, -1000] },
    soglie: { timoniere: [75, 58, 46], prodiere: [105, 85, 73], due: [100, 75, 50] }, corsia: [80, 0], quanti: 10, punto: Z => Z.fatte,
    quante: 10,
    prepara(Z, S, b) { Z.siedi(.7); Z.fatte = 0; Z.w = b.windSide; Z.p = 0; },
    // una strambata vale quando il gennaker e' pieno dalla parte nuova, e la barca e' uscita dalla poppa piena: dondolare attorno al vento non conta
    passo(Z, dt, S, b) {
      const w = b.windSide, a = Math.abs(b.TWA) / D, su = b.hoist > .95; if (b.mode !== 'sail') { Z.chiudi(null, 'Scuffia'); return; } if (Z.t > this.sec) { Z.chiudi(null, 'Tempo scaduto'); return; }
      const nuova = su && w !== Z.w && a < 160 && Math.sign(b.boom) === -w && b.genSwap >= 1 && b.fill.gen > .6; Z.p = nuova ? Z.p + dt : 0; if (Z.p < .35) return; Z.w = w; Z.p = 0; Z.fatte++; S.ev.push(['mark']); if (Z.fatte >= this.quante) Z.chiudi(Z.t); },
    rotta(Z, S, ai, b) { ai.goal.mode = 'lasco'; ai.goal.twa = null; ai.goal.hold = false; if (!ai.man && ai.goal.side === Z.w && b.windSide === Z.w && b.hoist > .95) { ai.manT = Math.max(ai.manT, 2); ai.request('strambata'); } },
    ora: Z => Z.t, stato(Z) { return T('{0} di {1}', Z.fatte, this.quante); } },

  { id: 'velocita', nome: 'Velocità massima', riga: 'I dieci secondi più veloci', misura: 'nodi', sec: 90,
    o: { mode: 'libera', wind: { mean: 20, gust: .30, gustFreq: .6, lull: .12, lullFreq: .25, shift: 4, waves: .35 }, seed: 35, holder: 'helm', dove: [-300, -1500] }, // si parte di bolina: poggiare, issare e trovare l'angolo fa parte della sfida. Con questo seme la raffica piu' grossa passa nell'ultimo mezzo minuto: bisogna vederla e andarle incontro
    soglie: { timoniere: [20, 23, 24.5], prodiere: [20, 23, 24.2], due: [18.5, 20.5, 22.5] }, corsia: [80, 0], punto: Z => Z.best,
    finestra: 10, // secondi: la media si fa sulla strada percorsa, come le classifiche col GPS
    prepara(Z, S, b) { Z.nastro = new Float64Array(Math.round(this.finestra / DT)); Z.i = Z.piene = Z.somma = 0; Z.best = 0; Z.ora10 = 0; Z.px = b.x; Z.py = b.y; },
    passo(Z, dt, S, b) {
      const N = Z.nastro, n = N.length; let d = Math.hypot(b.x - Z.px, b.y - Z.py); Z.px = b.x; Z.py = b.y; if (d > 1) { N.fill(0); Z.piene = Z.somma = 0; d = 0; } // riportati al largo: non e' strada fatta
      Z.somma += d - N[Z.i]; N[Z.i] = d; Z.i = (Z.i + 1) % n; Z.piene = Math.min(n, Z.piene + 1); if (Z.piene === n) { Z.ora10 = Z.somma / this.finestra / KN; if (Z.ora10 > Z.best) Z.best = Z.ora10; }
      if (Z.t >= this.sec) Z.chiudi(Z.best); },
    rotta(Z, S, ai, b) { ai.goal = { mode: 'lasco', side: ai.goal.side, twa: 138 * D, hold: false }; },
    ora(Z) { return this.sec - Z.t; }, stato: Z => T('{0} nodi', num(Z.best)) },

  { id: 'burrasca', nome: 'Burrasca', riga: 'Due minuti per avvicinarti al porto', misura: 'metri', sec: 120,
    o: { mode: 'libera', wind: { mean: 32, gust: .30, gustFreq: .60, lull: .20, lullFreq: .30, shift: 7, waves: .60, onda: 2.5 }, seed: 4, holder: 'crew', dove: [-650, -200] },
    soglie: { timoniere: [430, 560, 700], prodiere: [400, 560, 740], due: [450, 650, 800] }, corsia: [19.3, 67.3], punto: Z => Math.max(0, Z.fatti),
    twa: 74, lontano: 1500, // il porto: rotta rispetto al vento medio, e metri. Alla deriva ci si allontana
    prepara(Z, S, b) { const [ux, uy] = verso(180 - this.twa); Z.porto = [b.x + ux * this.lontano, b.y + uy * this.lontano]; Z.d0 = this.manca(Z, b); Z.fatti = 0; Z.meta = { x: Z.porto[0], y: Z.porto[1], testo: 'Porto', h: 6 }; S.ai.noGen = true; },
    manca: (Z, b) => Math.hypot(b.x - Z.porto[0], b.y - Z.porto[1]),
    passo(Z, dt, S, b) { Z.fatti = Z.d0 - this.manca(Z, b); if (Z.t >= this.sec) Z.chiudi(Math.max(0, Z.fatti)); },
    rotta(Z, S, ai, b) { ai.noGen = true; Z.vaiA(ai, Math.atan2(Z.porto[0] - b.x, Z.porto[1] - b.y)); },
    ora(Z) { return this.sec - Z.t; }, stato: Z => T('{0} m', Math.round(Z.fatti)) },

  { id: 'nazare', nome: 'Surf a Nazaré', riga: 'Più metri che puoi su un’onda sola', misura: 'metri', sec: 120,
    o: { mode: 'libera', wind: { mean: 15, gust: .12, gustFreq: .30, lull: .12, lullFreq: .20, shift: 3, waves: 1, onda: 12, ogni: 10 }, seed: 3, start: 'lasco', gen: true, holder: 'helm', luogo: 'nazare', da: 140, nata: [0, -1300], dove: [-578, -891] },
    soglie: { timoniere: [55, 130, 230], prodiere: [66, 95, 130], due: [66, 110, 200] }, corsia: [69, 58], punto: Z => Z.best,
    prepara(Z, S, b) { S.waves.parti(b.x - Z.ox, b.y - Z.oy, -.7); Z.siedi(1); b.posa(S.waves); Z.metri = Z.best = 0; Z.q = {}; Z.z = {}; Z.px = b.x; Z.py = b.y; Z.lato = 1; }, // una cresta e' appena passata: c'e' il tempo di guardarsi attorno prima della prossima
    passo(Z, dt, S, b) {
      const d = Math.hypot(b.x - Z.px, b.y - Z.py); Z.px = b.x; Z.py = b.y; if (b.mode !== 'sail') { Z.chiudi(Z.best > 0 ? Z.best : null, 'Scuffia'); return; }
      if (b.suOnda && d < 1) { Z.metri += d; if (Z.metri > Z.best) Z.best = Z.metri; } else Z.metri = 0; if (Z.t >= this.sec) Z.chiudi(Z.best); },
    // fra un'onda e l'altra si corre al lasco; quando la faccia arriva si punta giu' per prenderla, poi di traverso quel tanto che serve a non scapparle davanti, dalla parte dove la cresta non si rompe
    rotta(Z, S, ai, b) {
      const W = S.waves, { q, z } = Z, G = this.guida; W.lunga(b.x, b.y, b.t, q); const f = q.fase; ai.oce ||= {}; ai.oce.rotta = () => 0; if (f < -.3 || f > 2.4) { ai.goal = { mode: b.hoist > .5 ? 'lasco' : 'libero', side: b.windSide, twa: 138 * D, hold: false }; Z.lato = b.windSide; return; }
      const giu = [-1, 1].map(s => { let R = 0; for (const d of [12, 30, 55]) { W.lunga(b.x + W.dy * s * d, b.y - W.dx * s * d, b.t, z); R = Math.max(R, z.rompe * (d < 20 ? 1.3 : 1)); } return R; }); if (giu[Z.lato > 0 ? 1 : 0] > giu[Z.lato > 0 ? 0 : 1] + .2) Z.lato = -Z.lato;
      const sp = Math.sin(b.psi), cp = Math.cos(b.psi), corre = (b.u * sp + b.v * cp) * W.dx + (b.u * cp - b.v * sp) * W.dy - W.c0; Z.vaiA(ai, Math.atan2(W.dx, W.dy) + Z.lato * clamp(G[0] + (f - .9) * 35 + corre * G[1], G[2], 55) * D, G[3]); },
    guida: [18, 4, 10, 168], // gradi dalla direzione dell'onda all'inizio della faccia; quanti in piu' per ogni metro al secondo che si corre piu' dell'onda; il minimo; e mai piu' poggiati di cosi', o la randa passa da sola
    ora(Z) { return this.sec - Z.t; }, stato: Z => T('{0} m', Math.round(Z.best)) + (Z.metri > 3 && Z.metri < Z.best ? ' · ' + T('questa {0} m', Math.round(Z.metri)) : '') }, // il numero che conta, e quello dell'onda di adesso finche' non lo passa

  { id: 'virate', nome: 'Virate a tempo', riga: 'Sei virate: passate insieme, barca piatta', due: true, misura: 'punti', sec: 120,
    o: { mode: 'libera', wind: { mean: 13, gust: .14, gustFreq: .45, lull: .12, lullFreq: .30, shift: 3, waves: .35 }, seed: 9, holder: 'crew', dove: [0, 300] },
    soglie: { due: [60, 76, 90] }, corsia: [90, 0], punto(Z) { return media(Z.mosse, this.quante); },
    quante: 6,
    prepara(Z, S, b) { Z.coppia = new Coppia(S); Z.mosse = []; },
    passo(Z, dt, S, b) { const C = Z.coppia; C.passo(dt); for (const m of C.pronte()) if (m.tipo === 'virata' && Z.mosse.length < this.quante) Z.segna(m); if (Z.mosse.length >= this.quante || Z.t >= this.sec) Z.chiudi(media(Z.mosse, this.quante)); },
    ora(Z) { return this.sec - Z.t; }, stato(Z) { return T('Virata {0} di {1}', Math.min(this.quante, Z.mosse.length + 1), this.quante) + ultima(Z); } },

  { id: 'giro', nome: 'Su, strambata, giù', riga: 'Due boe: issa, stramba, ammaina, orza', due: true, misura: 'punti', sec: 150,
    o: { mode: 'libera', wind: { mean: 13, gust: .14, gustFreq: .45, lull: .12, lullFreq: .30, shift: 3, waves: .35 }, seed: 5, holder: 'crew' },
    soglie: { due: [50, 66, 88] }, corsia: [110, 0], punto(Z) { return media(Z.mosse, this.quante); },
    alto: 230, quante: 4, // metri fra le due boe, lungo il vento; le mosse che contano: issata, strambata, ammainata, orzata
    prepara(Z, S, b) {
      const x0 = Z.ox - 40, y0 = Z.oy + 60, h = this.alto; Z.boe = [{ x: x0, y: y0 - h, lato: -1, id: 'b0' }, { x: x0 + 14, y: y0, lato: -1, id: 'b1' }]; Z.metti(x0 - 62, y0 - h - 3, 72); Z.k = 0; Z.coppia = new Coppia(S); Z.mosse = []; Z.fatte = {}; Z.pa = null; },
    // le due boe si lasciano a sinistra. Una mossa conta la prima volta; quella che manca vale zero
    passo(Z, dt, S, b) {
      const C = Z.coppia, B = Z.boe[Z.k]; C.passo(dt); Z.tocca(dt, B2 => { if (B2.toccata) return; B2.toccata = true; S.dice(T('Boa toccata: −{0} punti', 5), 5, 1.8); S.ev.push(['tocco']); });
      for (const m of C.pronte()) { const k = m.tipo === 'virata' ? null : m.tipo; if (!k || Z.fatte[k] || (k === 'ammainata' || k === 'orzata') && !Z.fatte.issata) continue; Z.fatte[k] = true; Z.segna(m); }
      if (B) { const dx = b.x - B.x, dy = b.y - B.y, su = Z.k ? -1 : 1, p = Z.pa; if (p && p[0] * su < 0 && dx * su >= 0 && (Z.k ? dy > 0 : dy < 0) && Math.abs(dy) < 60) { Z.k++; Z.pa = null; S.ev.push(['mark']); } else Z.pa = [dx, dy]; const M = Z.boe[Z.k]; Z.meta = M ? { x: M.x, y: M.y, gira: true, h: 2.7 } : null; }
      if (Z.t >= this.sec || Z.k > 1 && (Z.fatte.orzata || (Z.dopo = (Z.dopo || 0) + dt) > 16)) Z.chiudi(Math.max(0, media(Z.mosse, this.quante) - 5 * Z.boe.filter(q => q.toccata).length)); },
    ora(Z) { return this.sec - Z.t; }, stato(Z) { const F = Z.fatte; return T(!F.issata ? 'Issata' : !F.strambata ? 'Strambata' : !F.ammainata ? 'Ammainata' : 'Orzata') + ultima(Z); } },

  { id: 'piatti', nome: 'Barca piatta', riga: 'Sotto raffica, piatta e veloce', due: true, misura: 'punti', sec: 90,
    o: { mode: 'libera', wind: { mean: 14, gust: .45, gustFreq: 1, lull: .30, lullFreq: .7, shift: 5, waves: .40 }, seed: 38, holder: 'crew', dove: [0, 400] },
    soglie: { due: [45, 66, 86] }, corsia: [80, 0], punto: Z => 100 * Z.pi / Math.max(.1, Z.ti),
    passoBuono: 4.3, // nodi verso il vento di una coppia brava, con questo vento: chi va piu' piano perde punti in proporzione, cosi' stare fermi con le vele al vento non rende
    prepara(Z, S, b) { Z.coppia = new Coppia(S); Z.mosse = []; Z.pi = Z.ti = 0; Z.y0 = S.race.ar(b.x, b.y)[0]; },
    passo(Z, dt, S, b) { const C = Z.coppia; C.passo(dt); for (const m of C.pronte()) if (m.tipo === 'raffica') Z.mosse.push(m); const h = b.heelLee / D; Z.ti += dt; if (b.mode === 'sail') Z.pi += dt * piatta(h - 3, 4, 16); if (Z.t >= this.sec) Z.chiudi(this.punti(Z, S, b)); },
    // la barca piatta (la guida di Bethwaite: cinque gradi, dieci appena tollerabili), per come avete risposto insieme alle raffiche, per la strada fatta verso il vento: ne manca una e il conto crolla
    punti(Z, S, b) { const nodi = (S.race.ar(b.x, b.y)[0] - Z.y0) / Math.max(1, Z.t) / KN, V = Z.voti = { insieme: Z.mosse.length ? media(Z.mosse, Z.mosse.length) / 100 : 0, piatta: Z.pi / Math.max(.1, Z.ti), veloce: clamp(nodi / this.passoBuono, 0, 1) }; return 100 * V.insieme * V.piatta * V.veloce; },
    ora(Z) { return this.sec - Z.t; }, stato(Z, S) { return T('piatta {0}%', Math.round(100 * Z.pi / Math.max(.1, Z.ti))); } },
];
export const sfida = id => SFIDE.find(q => q.id === id) || null;
export const MODI = ['timoniere', 'prodiere', 'due'];
// quali si possono fare cosi' come si e' adesso: da soli o in due
export const possibili = inDue => SFIDE.filter(q => inDue || !q.due);

// le opzioni di una partita con dentro la sfida: le condizioni sono sue, chi gioca porta il ruolo e i suoi aiuti
export const opzioni = (id, base = {}) => { const q = sfida(id), [x, y] = corsia(q, base.corsia); return { ...base, danni: true, mate: 'buono', remind: false, holder: base.role === 'timoniere' && !base.umani && !base.compagno ? 'helm' : 'crew', ...q.o, dove: q.o.dove && [q.o.dove[0] + x, q.o.dove[1] + y], wind: { ...q.o.wind }, sfida: id }; }; // la randa, dove la sfida non dice niente, parte in mano a chi gioca; in due, da una tastiera o da due computer, al prodiere
// di quanto e' spostata la corsia k: la prima e' dove si gioca da soli, le altre un po' di qua e un po' di la'
// una sfida nata sul Garda e portata altrove: il vento e le onde sono gli stessi, girati e spostati con lei, e cosi' i record restano buoni. o.luogo: dove; o.da: da dove viene il vento, gradi di gioco; o.nata: dove cominciava prima. Quanti metri est e nord si sposta tutto, dopo averlo girato
export const trasloco = q => { const { da, nata: n, dove: p } = q?.o || {}; if (!n) return [0, 0]; const t = (da - 180) * D, s = Math.sin(t), c = Math.cos(t); return [p[0] - n[0] * c - n[1] * s, p[1] + n[0] * s - n[1] * c]; };
export const corsia = (q, k = 0) => { const n = [0, 1, -1, 2, -2, 3][k] || 0, [x, y] = q.corsia || [0, 0]; return [x * n, y * n]; };
// quelle che si possono fare in rete, tutti insieme: la partenza perfetta no, li' c'e' gia' la regata
export const insieme = inDue => possibili(inDue).filter(q => q.corsia);

// ---------- il risultato ----------
// il numero come si legge a schermo: tempo e nodi al decimo, punti e metri interi (al decimo quelli persi in partenza, che sono pochi). La medaglia si giudica su questo: chi legge 1:22,0 con l'oro a 1:22 ha l'oro
export const letto = (id, v) => { const q = sfida(id), k = q.misura === 'tempo' || q.misura === 'nodi' || q.misura === 'metri' && q.meno && v < 20 ? 10 : 1; return Math.round(v * k) / k; };
// 0 niente, 1 bronzo, 2 argento, 3 oro
export function medaglia(id, modo, v) { const q = sfida(id), S = q.soglie[modo]; if (v === null || v === undefined) return 0; v = letto(id, v); let n = 0; for (const s of S) if (q.meno ? v <= s : v >= s) n++; return n; }
export const meglio = (id, a, b) => (b === null || b === undefined ? a !== null && a !== undefined : a === null || a === undefined ? false : sfida(id).meno ? a < b : a > b);
// il numero come lo direbbe un velista
export function scrivi(id, v) {
  const m = sfida(id).misura; if (v === null || v === undefined) return '–'; v = letto(id, v); if (m === 'tempo') { const d = Math.round(v * 10), s = Math.floor(d / 10); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + num(d % 10 / 10).slice(1); }
  return m === 'nodi' ? T('{0} nodi', num(v)) : m === 'metri' ? T('{0} m', v < 20 && sfida(id).meno ? num(v) : v) : String(v); }

// ---------- la sfida in corso ----------
export class Sfida {
  constructor(S, id) { this.S = S; this.id = id; this.d = sfida(id); [this.ox, this.oy] = corsia(this.d, S.o.corsia); this.t = 0; this.n = 0; this.finita = false; this.esito = null; this.boe = null; this.meta = null; this.d.prepara?.(this, S, S.b); S.b.dn.ripara(); }
  // come la si sta facendo: il record e la medaglia si tengono per ognuno dei tre modi
  get modo() { const S = this.S; return S.duo || S.comp || this.d.due ? 'due' : S.role; }
  // in rete si parte tutti allo stesso istante: prima, l'orologio e' quello del via
  get ora() { const S = this.S; return S.flotta.gioco && S.clock < 0 ? S.clock : this.d.ora(this, S); }
  get punto() { return this.d.punto?.(this, this.S) ?? 0; }
  get stato() { return this.d.stato(this, this.S); }
  // la barca in quel punto, a tanti gradi dal vento (vento da dritta), gia' in assetto e in velocita'
  metti(x, y, twa) { const S = this.S, b = S.b, ai = S.ai; for (const k in ai.ctl) ai.ctl[k] = true; ai.rete = null; ai.umanoPro = false; b.x = x; b.y = y; b.psi = wrap(S.field.sample(x, y, 0, b.w).twd - twa * D); b.TWA = twa * D; ai.goal = { mode: 'libero', side: 1, twa: twa * D, hold: false }; S.assesta(true); b.posa(S.waves); S.duo?.siedi(); S.sync(); } // ad assettarla e' sempre il computer: si parte uguali a qualunque livello
  // i pesi avanti o indietro, gia' dove li terrebbe chiunque in quel momento: 1 tutti a poppa
  siedi(f) { const b = this.S.b, c = b.cmd; b.aftH = b.aftC = c.aftH = c.aftC = f; }
  // la rotta voluta (radianti bussola) come meta del computer
  vaiA(ai, h, max = 168) { const S = this.S, b = S.b, w = wrap((ai.twdS ?? b.w.twd) - h), a = clamp(Math.abs(w), 40 * D, max * D); ai.goal.mode = b.hoist > .4 && a > 100 * D ? 'lasco' : 'libero'; ai.goal.side = Math.abs(w) > 170 * D ? b.windSide : Math.sign(w) || 1; ai.goal.twa = a; ai.goal.hold = false; }
  // le boe della sfida: cedono, si spostano e tornano a posto come quelle della regata. f: che cosa fare quando la barca ne tocca una
  tocca(dt, f) {
    const S = this.S, b = S.b, O = S.race.ost, R = { up: S.race.up, rt: S.race.rt, windMark: LONTANO, leeMark: LONTANO, pin: LONTANO, com: LONTANO };
    for (const B of this.boe) { const o = B.o || (B.o = {}), q = o.bolina, vicina = Math.hypot(b.x - B.x, b.y - B.y) < 7; if (!vicina && !(q && Math.abs(q.x) + Math.abs(q.y) + Math.abs(q.vx) + Math.abs(q.vy) > .004)) { if (q) q.t += dt; continue; } R.windMark = [B.x, B.y]; const L = ostacoli(b, R, dt, o); O[B.id] = o.bolina; if (L.length && b.mode === 'sail') f(B); } }
  passo(dt) {
    if (this.finita) return; const S = this.S, b = S.b; this.t += dt; if (S.flotta.gioco && (S.auto || S.comp && !S.comp.due)) this.altrui = (this.altrui || 0) + dt; if (this.n++ % 12 === 0) this.timona(); this.d.passo(this, dt, S, b);
    if (this.finita) return; this.senza = b.dn.albero ? (this.senza || 0) + dt : 0; if (this.senza > 3) this.chiudi(this.d.meno ? null : this.valore, 'Albero rotto'); // senza albero non c'e' piu' niente da fare: vale quello che si era fatto
  }
  get valore() { return this.best ?? (this.fatti !== undefined ? Math.max(0, this.fatti) : null); }
  // quando tutta la barca e' del computer (prove, timoniere che manca) la rotta la dice la sfida. Chi gioca da prodiere la chiama lui, come in vela libera: poggia, orza, stramba. Solo dove la strada e' una (strada: true) il timoniere la sa, finche' non gli si chiede altro
  timona() { const S = this.S, ai = S.auto || (S.ai.ctl.rud && this.d.strada ? S.ai : null); if (!ai || !this.d.rotta || S.o.mode === 'regata' || S.b.mode !== 'sail') return; if (ai === S.ai && S.tactic > 0) { S.tactic -= .1; return; } S.ask = null; if (!ai.man) this.d.rotta(this, S, ai, S.b); }
  // una mossa fatta: i suoi punti, e la voce nell'elenco che il foglio di fine sfida racconta
  segna(m) { this.mosse.push(m); this.S.ev.push(['mark']); }
  // com'e' andata in due, voce per voce (0..1), e chi dei due arrivava dopo, di quanti secondi in media: sopra zero il prodiere
  get sincronia() { const M = this.mosse; if (!M) return null; const n = this.d.quante || M.length, m = f => (n ? M.reduce((a, x) => a + f(x), 0) / n : 0), D = M.filter(x => x.d !== null && x.d !== undefined && (x.tipo === 'virata' || x.tipo === 'strambata' || x.tipo === 'raffica')), dopo = D.length ? D.reduce((a, x) => a + (x.chi === 'prodiere' ? 1 : -1) * Math.abs(x.d), 0) / D.length : 0; return { ...(this.voti || Object.fromEntries(Object.keys(PESI).map(k => [k, m(x => x.voti?.[k] || 0)]))), dopo }; }
  // valore null: non riuscita. perche: una riga, quando non e' finita da se'. In rete il risultato va a tutti, e lo da' la pagina che porta la barca (js/rete/gara.js); se per piu' di cinque secondi l'ha portata un computer non vale
  chiudi(valore, perche = null) { const S = this.S; if (this.finita) return; if (this.altrui > 5) { valore = null; perche = 'La barca l’ha portata il computer'; } this.finita = true; this.meta = null; this.esito = { id: this.id, modo: this.modo, valore, medaglia: medaglia(this.id, this.modo, valore), perche, t: this.t, caps: S.stats.caps, top: S.stats.top, pena: this.pena || 0, voti: this.sincronia, causa: perche === 'Scuffia' ? S.lastCause?.txt || null : null, oltre: this.oltre ?? null, fatte: typeof this.fatte === 'number' ? this.fatte : null, mosse: this.mosse?.map(m => ({ tipo: m.tipo, punti: m.punti, d: m.d, chi: m.chi, h: m.h, voti: m.voti })) }; if (S.flotta.gioco) S.flotta.esito(this); else this.mostra(); }
  mostra() { const S = this.S; S.over = { sfida: this.esito }; S.ev.push([this.esito.valore === null ? 'blocked' : 'horn']); }
  // in due da due computer: chi non porta la barca legge il risultato dell'altro, e basta un numero solo a bordo
  arriva(e) { if (!this.finita) this.chiudi(e.v, PERCHE[e.p]); this.prendi(e); this.mostra(); }
  // il risultato com'e' arrotondato per viaggiare: cosi' i voti si leggono uguali sulle due pagine
  prendi({ v, p, q }) { Object.assign(this.esito, { valore: v, medaglia: medaglia(this.id, this.modo, v), perche: PERCHE[p] || null }); if (q && this.esito.voti) this.esito.voti = Object.fromEntries([...Object.keys(PESI), 'dopo'].map((k, i) => [k, q[i]])); }
}
// ---------- in rete ----------
// perche' e' finita prima, coi numeri: dalla rete non arrivano parole
export const PERCHE = [null, 'Tempo scaduto', 'Scuffia', 'Albero rotto', 'La barca l’ha portata il computer'];
// il risultato come viaggia. k: la chiave con cui si mette in ordine, meno e' meglio; q: i voti della coppia
export const viaggia = e => ({ v: e.valore === null ? null : Math.round(e.valore * 1000) / 1000, k: e.valore === null ? null : Math.round((sfida(e.id).meno ? 1 : -1) * e.valore * 1000) / 1000, p: Math.max(0, PERCHE.indexOf(e.perche)), ...(e.voti ? { q: [...Object.keys(PESI), 'dopo'].map(k => Math.round((e.voti[k] || 0) * 1000) / 1000) } : null) });
// a che punto e' uno, da leggere di sfuggita mentre si naviga: boe, strambate, nodi, metri, punti
export const parziale = (q, v) => (q.quanti ? Math.round(v) + '/' + q.quanti : q.misura === 'punti' ? String(Math.round(v)) : scrivi(q.id, v));
