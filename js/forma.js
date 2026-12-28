// La forma delle vele di questo istante, letta dalla fisica: a ogni altezza da che parte e quanto e' gonfia, dove sta il grasso, che angolo ha, quanto l'inferitura si sgonfia, quanto sventola, quali pieghe si vedono.
// Nessuna grafica e nessun numero a caso: sails.js chiede e disegna, i test in Node guardano gli stessi valori (test/forma.test.mjs). Non tocca la barca: la legge soltanto.
// Le regole:
//  - la pancia sta dalla parte verso cui preme l'aria di QUELLA striscia, cioe' il segno di sin(vento - vela). Non il segno della forza di lato: in poppa piena la vela spinge in avanti e di lato non resta quasi niente
//  - con poca aria conta anche il peso della tela: la pancia cade dalla parte bassa
//  - una striscia sventola solo quando il vento le arriva di taglio, dall'inferitura o dalla balumina. Presa di piatto dal lato sbagliato si gonfia al contrario, non sbatte
//  - se le altre strisce tirano, quella che non tira si sgonfia dietro l'albero e trema appena: stecche e balumina la tengono. Sbatte davvero solo quando la vela e' scarica quasi tutta
//  - angoli, svergolamento e grasso sono quelli della fisica, senza altri conti
//  - nel replay la barca e' una marionetta (registro.js): ha i comandi e, per ogni striscia, la «lama» qui sotto. Bastano a rifare la stessa forma
import { S29 } from './barche/29er.js';
import { ricava } from './scheda.js';
import { disegno } from './disegni.js';
import { clamp, lerp, smooth, wrap } from './wind.js';
const RA = 1.225, D = Math.PI / 180;
// Le misure che servono, una volta per classe di barca: quote delle strisce e aree dalla fisica (b.scheda), quote di base e penna dal disegno (js/disegni.js): randa BASE e CIMA, fiocco JB e JC, gennaker GB e GC
const fatte = new WeakMap(), di = S => { let M = fatte.get(S); if (!M) { const Z = disegno(S.id), q = k => S[k].map(s => s.z), a = k => S[k].map(s => s.a); fatte.set(S, M = { K: ricava(S), S, Z, BASE: Z.BOOM + .02, CIMA: Z.SAILTOP, JB: Z.fiocco.y0, JC: Z.fiocco.y1, GB: Z.gen.y0, GC: Z.HEADGEN, ZM: q('main'), ZJ: q('jib'), ZG: q('gen'), AREE: { main: a('main'), jib: a('jib'), gen: a('gen') } }); } return M; };
export const { BASE, CIMA } = di(S29); // del 29er, per le prove
export const PESO = { main: 5.4, jib: 1.8, gen: .5 }, GONFIA = 3; // newton per metro quadro di tela (randa steccata 4,9 kg su 8,9 m2); pascal che bastano a gonfiarla per tre quarti
export const spessa = g => .045 + .085 * g; // da «grasso» (0..1,25) a parti di corda: la stessa misura per la vela in tre dimensioni e per la finestra delle regolazioni
const MOLLA = { w: 16, z: .35, k: .75, mx: .10 }; // la cima dell'albero: due oscillazioni e mezza al secondo, smorzate; al massimo dieci centimetri
// quanto il vento e' di taglio: gradi dal bordo piu' vicino, inferitura o balumina
export const taglio = a => { const A = Math.abs(a); return Math.min(A, 180 - A); };
// la lama di una striscia: da che parte preme l'aria (il segno, + dritta) e di quanti gradi non arriva di taglio
export const lama = T => { if (T.vento === undefined) return T.lama || 0; const a = wrap(T.vento - T.ang); return (Math.sin(a) >= 0 ? 1 : -1) * taglio(a / D); };
// quanto una striscia e' piu' aperta del boma, del fiocco o del gennaker in basso: i conti di physics.js rifatti dai comandi (test/forma.test.mjs li confronta). f: a che punto sta, 0 in basso e 1 in alto
const aperta = (k, b, qA, f) => { const S = b.scheda; if (k !== 'main') return (k === 'jib' ? S.fiocco.sv[0] + S.fiocco.sv[1] * (1 - b.sJib) : S.gennaker.a + S.gennaker.b * (1 - b.sGen)) * D * f; const c = Math.min(b.twist, b.K.svergC(b.cun, qA)); return (b.twist - c) * f + c * f * f; };
// quote delle strisce, e il valore di una lista di strisce a una quota qualsiasi: passa per i valori della fisica, senza spigoli; oltre l'ultima striscia segue la pendenza, ma poco
const fra = (Z, L, z, oltre = 0) => { const n = Z.length; if (z <= Z[0]) return L[0]; if (z >= Z[n - 1]) return L[n - 1] + (L[n - 1] - L[n - 2]) * oltre * clamp((z - Z[n - 1]) / (Z[n - 1] - Z[n - 2]), 0, 1); let i = 0; while (i < n - 2 && Z[i + 1] < z) i++; const h = Z[i + 1] - Z[i], t = (z - Z[i]) / h, d = k => (k <= 0 ? (L[1] - L[0]) / (Z[1] - Z[0]) : k >= n - 1 ? (L[n - 1] - L[n - 2]) / (Z[n - 1] - Z[n - 2]) : (L[k + 1] - L[k - 1]) / (Z[k + 1] - Z[k - 1])), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * L[i] + (t3 - 2 * t2 + t) * h * d(i) + (3 * t2 - 2 * t3) * L[i + 1] + (t3 - t2) * h * d(i + 1); };
// a che striscia della randa corrisponde un'altezza della vela disegnata: [sotto, sopra, quanto verso sopra]. Serve ai filetti, in tre dimensioni e nella finestra: devono dire quello che fa la tela li' dove sono
export const striscia = (v, b) => { const { BASE, CIMA, ZM } = di(b?.scheda || S29), z = lerp(BASE, CIMA, v); let i = 0; while (i < ZM.length - 2 && ZM[i + 1] < z) i++; return [i, i + 1, clamp((z - ZM[i]) / (ZM[i + 1] - ZM[i]), 0, 1)]; };
const nuova = n => ({ m: new Float64Array(n), sv: new Float64Array(n), bo: new Float64Array(n), ang: new Float64Array(n), p: new Float64Array(n), pm: new Float64Array(n), sc: 0, floscia: 0, rumore: 0, fase: 0, f: 1, segno: 1, ok: false });

export class Forma {
  constructor() { this.main = nuova(4); this.jib = nuova(2); this.gen = Object.assign(nuova(3), { c: new Float64Array(3), pf: 0, d: .24, orlo: 0, att: 0, resp: 0 }); this.bagn = 0; this.mis = di(S29); this.tip = { x: 0, vx: 0, z: 0, vz: 0, a: 0, b: 0, c: 0, ok: false }; this.scossa = 0; }
  // una striscia: a gradi col segno, s da che parte preme l'aria (+1 dritta), e quanto e' di taglio, p pressione (Pa). Nel replay si parte dalla lama. v, w: angolo e vento quando non c'e' nemmeno quella (prima del primo passo, o un replay salvato prima che ci fosse); V: aria se la striscia non la dice
  uno(T, o, v, w, V = 0) { const a = T.vento !== undefined ? wrap(T.vento - T.ang) / D : T.lama ?? wrap(w - v) / D; o.a = a; o.s = Math.sin(a * D) >= 0 ? 1 : -1; o.e = taglio(a); o.p = .5 * RA * (T.V || V) ** 2 * 1.3 * smooth(0, 14, o.e); return o; }
  classe(S) { this.mis = di(S); return this; } // per chi vuole la forma di una vela senza una barca (js/telo.js)
  // tutte le vele, una volta per fotogramma
  passo(b, dt) {
    const M = this.mis = di(b.scheda), { AREE } = M, vela = b.mode === 'sail' && !b.dn.albero, o = this.o || (this.o = {}), giu = Math.sin(b.phi), qA = .5 * RA * b.AWS * b.AWS; this.vento = smooth(18, 95, qA); this.vivo = vela; const secco = 1 - .92 * smooth(46, 72, Math.abs(b.phi) / D); this.secco = secco; // in acqua non sbatte piu'
    this.bagn += ((vela ? 0 : M.K.immersa(b.sb, b.boom)) - this.bagn) * Math.min(1, dt * 8); // coricata: quanta randa e' in acqua. Li' ci si posa sopra, distesa
    this.albero(b, dt, vela);
    for (const k of ['main', 'jib']) {
      const F = this[k], T = b.tt[k], E = b.dn.eff[k], n = T.length, A = AREE[k], v0 = k === 'main' ? b.boom : b.jibA, bs = Math.sign(v0) || 1; let sc = 0, tot = 0, Vm = 0, r = 0; F.segno = F.ok ? F.segno + (bs - F.segno) * Math.min(1, dt * 14) : bs; // quando la vela passa in mezzo la penna la segue subito dopo, non in un fotogramma
      for (let i = 0; i < n; i++) {
        const q = this.uno(T[i], o, v0, -b.AWA);
        // quanto non tira perche' il vento e' di taglio. Il fiocco ha i filetti piu' severi della vela (finestra stretta per cercare la bolina): per lui conta quando la tela si sgonfia davvero
        let lu = k === 'main' ? T[i].lu : q.s === bs ? 1 - smooth(1.2, 7.2, Math.abs(q.a)) : 1; lu *= 1 - smooth(12, 24, q.e); if (k === 'jib' && b.copJ > .1) lu = Math.max(lu, b.copJ * .8); if (k === 'jib' && b.farf > .3) lu *= 1 - b.farf; if (!vela) lu = .25; lu = Math.max(lu, .95 * (1 - E[i]));
        const N = vela ? q.s * q.p + PESO[k] * giu : PESO[k] * giu, m = Math.tanh(N / GONFIA) * (1 - .80 * smooth(.35, 1, lu)), e = F.ok ? Math.min(1, dt * lerp(4, 10, smooth(2, 9, T[i].V || 0))) : 1;
        F.lu ||= new Float64Array(n); F.lu[i] += (lu - F.lu[i]) * (F.ok ? Math.min(1, dt * 14) : 1); F.m[i] += (m - F.m[i]) * e; F.ang[i] = v0 + F.segno * aperta(k, b, qA, b.scheda[k][i].f) * (k === 'main' ? 1 - this.bagn : 1); F.p[i] = q.p; F.pm[i] += (q.p - F.pm[i]) * (F.ok ? Math.min(1, dt / 2.2) : 1); sc += F.lu[i] * A[i]; tot += A[i]; Vm += (T[i].V || 0) * A[i]; }
      F.sc = sc / tot; F.V = Vm / tot; F.floscia = smooth(.42, .90, F.sc);
      for (let i = 0; i < n; i++) { const l = F.lu[i]; F.sv[i] = smooth(.55, 1, l) * lerp(.11, 1, F.floscia); r += F.sv[i] * A[i] / tot; F.bo[i] = smooth(.06, .55, l) * (1 - .75 * F.sv[i]); if (k === 'jib' && vela) F.bo[i] = Math.max(F.bo[i], .65 * smooth(.30, 1, T[i].lu) * (1 - F.sv[i])); }
      // la frequenza cambia col vento, percio' la fase si accumula: moltiplicarla per il tempo passato la farebbe saltare a ogni soffio
      F.f = k === 'jib' ? lerp(1.1 + .34 * F.V, .55 + .16 * F.V, b.copJ || 0) : .9 + .30 * F.V; F.fase = (F.fase + dt * F.f) % 1e4; F.amp = clamp(F.V / 8, .25, 1.5) * secco; F.rumore = r; F.ok = true; } // rumore: quanto si vede sbattere tutta la vela, 0..1. E' anche quanto si sente (audio.js)
    this.gonfiaG(b, dt, vela, o, giu); return this;
  }
  // la cima dell'albero ha un peso: quando la barca picchia, rolla o ricade l'aria e l'inerzia la piegano, e lei torna. x avanti, z a dritta, metri. scossa: il colpo che fa tremare la balumina
  albero(b, dt, vela) {
    const t = this.tip, z = this.mis.CIMA - .2, va = -b.pitchV * z + b.u * .5, vl = b.p * z, vv = b.heaveV; if (!t.ok || !vela || dt <= 0) { t.a = va; t.b = vl; t.c = vv; t.ok = vela; if (!vela) { const k = Math.exp(-dt * 8); t.x *= k; t.z *= k; t.vx = t.vz = 0; } this.scossa *= Math.exp(-dt / .3); return; }
    const l = Math.max(.35, 30 * dt), dx = clamp(va - t.a, -l, l), dz = clamp(vl - t.b, -l, l), dv = Math.abs(vv - t.c); t.a = va; t.b = vl; t.c = vv; t.vx -= dx * MOLLA.k; t.vz -= dz * MOLLA.k; const n = Math.max(1, Math.ceil(dt / .01)), h = dt / n; for (let i = 0; i < n; i++) { t.vx += (-MOLLA.w * MOLLA.w * t.x - 2 * MOLLA.z * MOLLA.w * t.vx) * h; t.x += t.vx * h; t.vz += (-MOLLA.w * MOLLA.w * t.z - 2 * MOLLA.z * MOLLA.w * t.vz) * h; t.z += t.vz * h; } t.x = clamp(t.x, -MOLLA.mx, MOLLA.mx); t.z = clamp(t.z, -MOLLA.mx, MOLLA.mx);
    this.scossa = Math.max(this.scossa * Math.exp(-dt / .30), clamp((dv / Math.max(dt, .008) - 9) / 40, 0, 1)); // oltre un g di colpo
  }
  // --- randa a una quota v (0 boma, 1 penna) ---
  randa(b, v, o = {}) {
    const F = this.main, { K, Z, ZM, BASE, CIMA } = this.mis, z = lerp(BASE, CIMA, v), qA = .5 * RA * b.AWS * b.AWS, W = this.vento, giu = K.grasso(0, b.out, b.vang, b.cun, qA), su = K.grasso(3, b.out, b.vang, b.cun, qA), al = smooth(...Z.randa.sale, z), t = clamp((v - .03) / .18, 0, 1);
    // colpo di vento, o testa d'albero che picchia: la balumina si apre finche' dura, poi torna. Mai piu' di tre gradi e mezzo
    const p = fra(ZM, F.p, z), pm = fra(ZM, F.pm, z), col = clamp((p - pm) / (pm + 30), -1, 1); o.colpo = col; o.ang = fra(ZM, F.ang, z, .25) + F.segno * clamp(col * 11, -3.5, 3.5) * D * smooth(.2, .75, v) * (1 - .6 * b.vang); o.angFis = fra(ZM, F.ang, z, .25);
    o.d = lerp(lerp(.095, .030, b.out), spessa(lerp(giu, su, al)), t * t * (3 - 2 * t)) * (1 - .45 * smooth(Z.randa.fine, 1, v)) * (1 + .10 * col) * (1 - .8 * this.bagn); const w = (Z, k) => { let i = 0; while (i < Z.length - 2 && Z[i + 1] < z) i++; const f = smooth(Z[i], Z[i + 1], z); return lerp(k[i], k[i + 1], f); };
    // le strisce vicine si tengono: una sola che si sgonfia non fa un buco nella vela
    const m = F.m, n = m.length, M = this.mm || (this.mm = new Float64Array(4)); for (let i = 0; i < n; i++) M[i] = .5 * m[i] + .25 * (m[Math.max(0, i - 1)] + m[Math.min(n - 1, i + 1)]); o.m = w(ZM, M); o.bolla = .060 * w(ZM, F.bo); o.sv = .092 * w(ZM, F.sv) * F.amp;
    o.pos = clamp(.41 + .08 * W * (1 - b.cun) - .09 * b.cun + .03 * b.vang, .28, .52); // il vento spinge il grasso indietro, il cunningham lo tiene avanti
    o.tremo = (.004 * smooth(0, 40, p) * (1 - .8 * b.vang) + .030 * this.scossa) * smooth(.2, .5, v) * this.secco; return o;
  }
  // Pieghe del tessuto, 0..1: dicono che una regolazione non va col vento che c'e', e spariscono quando va. Le stesse occasioni in cui la finestra dice «Ancora» o «Troppo» (test/forma.test.mjs)
  // mura: cunningham molle col vento, righe corte dall'inferitura. canale: troppo tirato con poca aria, un solco lungo l'albero. base: tesabase troppo tirata con poca aria, una riga lungo il boma; sotto zero, molle col vento, righe che salgono dal boma (di bolina: piu' larghi la base tira poco). bugna: vang troppo tirato con poca aria, raggi dall'albero alla bugna. molle: tela che non lavora
  pieghe(b, o = {}) {
    const F = this.main, pm = (F.p[1] + F.p[2]) / 2, W = this.vento, q = this.vivo ? this.secco : 0, poca = q * (1 - .92 * smooth(10, 45, .5 * RA * b.AWS * b.AWS)), c = b.cun; o.mura = q * smooth(.12, .70, W) * (1 - smooth(.05, .60, c)); o.canale = q * smooth(.60, 1, c) * (1 - smooth(.05, .35, W)); o.base = smooth(.55, 1, b.out) * poca - q * smooth(.30, .80, W) * (1 - smooth(.10, .55, b.out)) * smooth(62, 45, Math.abs(b.AWA) / D); o.bugna = smooth(.72, 1, b.vang) * poca; o.molle = clamp(1.1 * F.sc + .5 * (1 - Math.tanh(pm / GONFIA)), 0, 1); return o;
  }
  // --- fiocco ---
  fiocco(b, v, o = {}) {
    const F = this.jib, { JB, JC, ZJ } = this.mis, z = lerp(JB, JC, v), js = Math.sign(b.jibA) || 1, f = clamp((z - ZJ[0]) / (ZJ[1] - ZJ[0]), -.6, 1.25), i = clamp(f, 0, 1), s = i * i * (3 - 2 * i), la = 1 - b.sJib; o.ang = F.ang[0] + (F.ang[1] - F.ang[0]) * f; o.m = lerp(F.m[0], F.m[1], s); o.sv = .10 * lerp(F.sv[0], F.sv[1], s) * F.amp; o.bolla = .085 * lerp(F.bo[0], F.bo[1], s);
    o.d = spessa(.5) * lerp(1.08, .95, v) * (.95 + .40 * la * (1 - (b.copJ || 0))) ; o.pos = .37; o.freccia = clamp(F.p[0] / 160, 0, 1) * (.055) + .015; o.js = js; return o;
  }
  // --- gennaker ---
  // d: profondita' in parti di corda. Misure al vero su uno spinnaker (Deparday e altri, Ocean Engineering 2016): 15-27% stretti, 18-31% larghi, e la parte alta sempre piu' aperta. Troppo cazzato e' piu' piatto, lascato e' piu' tondo
  gonfiaG(b, dt, vela, o, giu) {
    const F = this.gen, T = b.tt.gen, su = b.hoist > .004, e = F.ok ? 1 : 99; if (!su) { F.ok = false; F.pf = 0; return; } let p = 0, at = 0, V = 0; const A = this.mis.AREE.gen, tot = A[0] + A[1] + A[2];
    for (let i = 0; i < 3; i++) { const an = b.genSide * (b.genA + aperta('gen', b, 0, b.scheda.gen[i].f)), Va = b.AWS * (1 - b.shade), q = this.uno(T[i], o, an, -b.AWA, Va); F.p[i] = q.p; p += q.p * A[i] / tot; V += (T[i].V || Va) * A[i] / tot; at += clamp(q.a * b.genSide, 0, 60) * A[i] / tot; F.c[i] += (b.curl[i] - F.c[i]) * Math.min(1, dt * 10 * e); F.ang[i] = an; } F.V = V; const c = (F.c[0] * A[0] + F.c[1] * A[1] + F.c[2] * A[2]) / tot, tg = Math.tanh((vela ? p + .5 * RA * b.AWS * b.AWS * .5 : 0) / 2.2) * (1 - .60 * c) * (1 - .85 * smooth(.08, .28, b.shade) * smooth(138, 160, Math.abs(b.AWA) / D)) * (.30 + .70 * b.dn.intera('gen')); // in poppa, coperto dalla randa, pende: e' quello che dice «Orza un po’: il gennaker non si gonfia». Troppo cazzato invece l'aria la trova, ma sporca: resta pieno e piatto
    F.pf += (tg - F.pf) * Math.min(1, dt * 5 * e); F.chiuso = c;
    const awa = Math.abs(b.AWA) / D, d = lerp(.205, .285, smooth(60, 125, awa)) * lerp(1.10, .66, smooth(15, 34, at)) * (1 + .12 * smooth(12, 7, at) * (1 - c)); F.d += (d - F.d) * Math.min(1, dt * 5 * e); F.att = at; F.orlo += (b.ear - F.orlo) * Math.min(1, dt * 8 * e); F.floscia = smooth(.55, 1, c); F.f = .9 + .30 * V; F.fase = (F.fase + dt * F.f) % 1e4; F.resp = (F.resp + dt * (.22 + .10 * V)) % 1e4; F.ok = true;
  }
  // v: 0 mura-bugna, 1 penna. mura: in basso l'inferitura e' legata al bompresso e non si sposta
  spi(b, v, o = {}) { const F = this.gen, { GB, GC, ZG } = this.mis, z = lerp(GB, GC, v), w = L => { let i = z < ZG[1] ? 0 : 1; return lerp(L[i], L[i + 1], smooth(ZG[i], ZG[i + 1], z)); }; o.ang = fra(ZG, F.ang, z, .4); o.c = w(F.c); o.d = F.d * (1 + .10 * Math.sin(Math.PI * v)) * (1 - .50 * o.c); o.mura = smooth(0, .16, v); o.orlo = clamp(Math.max(.95 * o.c, .30 * smooth(.35, 1, F.orlo) * smooth(.45, .75, v)), 0, 1) * o.mura; o.sv = .11 * smooth(.6, 1, o.c) * lerp(.2, 1, F.floscia) * clamp(F.V / 8, .2, 1.3); return o; }
}
