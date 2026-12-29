// La registrazione della partita, sempre accesa: gli stati di tutte le barche, non i comandi, cosi' si salta avanti e indietro. Nessun codice grafico: si prova anche senza browser (test/registro.test.mjs).
// Trenta campioni al secondo per la mia barca e per quelle vicine, quindici per le lontane, in un nastro ad anello di numeri interi preparato all'inizio: mentre si gioca non nasce niente in memoria.
// Fra due campioni posizione e angoli si ricostruiscono dalle loro velocita' (curva di Hermite), il resto in linea retta. Acqua e vento non si registrano: si rifanno dal tempo.
// Lo stesso nastro serve al replay (replay.js), e domani al fantasma del migliore, all'analisi dopo la regata e alla regata del giorno.
import { Boat, DT } from './physics.js';
import { scheda } from './barche/tutte.js';
import { Waves, clamp, wrap } from './wind.js';
import { fotoGente, mettiGente, traGente } from './corpi.js';
import { lama } from './forma.js';
import { ventoDi } from './percorsi.js';

export const VERSIONE = 1, OGNI = 4, RADE = 2, VICINO = 60; // un campione ogni quattro passi di fisica (30 al secondo); le barche lontane un campione su due; metri dalla mia barca entro cui una barca e' vicina
const PI2 = 2 * Math.PI, GIRO = 65536 / PI2;

// ---------- che cosa si registra: l'elenco sta solo qui ----------
// Lo ha trovato un Proxy attorno alla barca, col disegno vero acceso (modello, vele, persone, mare, schizzi, occhi, suono) in tutte le situazioni.
// Un campo: [dove sta nella barca, come si scrive, scala, legame]
//   come: 'm' 32 bit, 'n' 16 bit (numero per scala, arrotondato), 'a' angolo su 16 bit (un giro intero, si torna a capo da solo), 'b' un byte da 0 a scala, 's' un byte da -scala a scala,
//         'si' vero o falso, 'lato' -1 o 1, 'nome' una parola (anche nuova, anche null), 'punti' fino a scala punti [x, y] in centimetri (o null)
//   legame: il nome di un altro campo: se fra due campioni quello cambia, questo resta com'era fino al campione dopo; '+' un conto alla rovescia, che quando riparte non si percorre al contrario
// Un gruppo: se = quando serve (altrimenti non occupa niente), nuovo e vuoto = come si prepara e come si toglie dalla marionetta, tiene: se cambia una parola del gruppo niente mezze misure. da: 'e' = il concorrente invece della barca
// Per aggiungere un campo basta una riga; un file scritto prima si legge ancora, perche' porta con se' il suo elenco.
const persona = k => ({ id: k, tiene: true, se: b => !!b.mob, nuovo: b => { (b.mob ||= {})[k] ||= { st: '', t: 0, d: 0, a: [0, 0], b: [0, 0], s: 0, len: 0, path: null, cat: false, q: 0, side: 0 }; }, vuoto: b => { b.mob = null; },
  campi: [['st', 'nome'], ['t', 'n', 500], ['d', 'n', 1000], ['q', 'b', 1], ['s', 'n', 1000], ['len', 'n', 1000], ['a.0', 'n', 1000], ['a.1', 'n', 1000], ['b.0', 'n', 1000], ['b.1', 'n', 1000], ['side', 's', 1], ['cat', 'si'], ['path', 'punti', 6]].map(c => ['mob.' + k + '.' + c[0], ...c.slice(1)]) });
const fila = (p, n, f) => Array.from({ length: n }, (_, i) => f(p.replace('#', i)));
export const CAMPI = [
  { id: 'barca', campi: [
    ['x', 'm', 1000], ['y', 'm', 1000], ['heave', 'n', 1000], ['psi', 'a'], ['phi', 'a'], ['pitch', 'a'], ['u', 'n', 1000], ['v', 'n', 1000], ['r', 'n', 5000], ['p', 'n', 5000], ['heaveV', 'n', 1000], ['pitchV', 'n', 5000], ['boom', 'a'], ['boomV', 'n', 2000], ['mode', 'nome'],
    ['w.tws', 'n', 500], ['w.twd', 'a'], ['w.g', 's', 1], ['AWS', 'n', 500], ['AWA', 'a'], ['speedKn', 'n', 500],
    ['jibA', 'a'], ['rud', 'n', 20000], ['helmY', 'n', 10000], ['crewY', 'n', 10000], ['aftH', 'n', 10000], ['aftC', 'n', 10000], ['trap', 'b', 1], ['sv', 'b', 1], ['farf', 'b', 1], ['copJ', 'b', 1],
    ['sMain', 'b', 1], ['sJib', 'b', 1], ['sGen', 'b', 1], ['out', 'b', 1], ['vang', 'b', 1], ['cun', 'b', 1], ['der', 'b', 1], ['hoist', 'b', 1], ['tela', 'b', 1], ['twist', 'b', .9], ['alzo', 'b', .5], ['f.main.1', 'n', 4], ['f.jib.1', 'n', 4], ['load.main', 'n', 8], ['fill.main', 'b', 1], ['fill.jib', 'b', 1],
    ...fila('tt.main.#.lu', 4, p => [p, 'b', 1]), ...fila('tt.main.#.st', 4, p => [p, 'b', 1]), ...fila('tt.main.#.V', 4, p => [p, 'b', 45]), ...fila('tt.jib.#.lu', 2, p => [p, 'b', 1]), ...fila('tt.jib.#.st', 2, p => [p, 'b', 1]), ...fila('tt.jib.#.V', 2, p => [p, 'b', 45]), ...fila('tt.main.#.lama', 4, p => [p, 's', 30]), ...fila('tt.jib.#.lama', 2, p => [p, 's', 30]),
    ['plane', 'b', 1], ['surf', 'b', 1], ['volo', 'b', 1], ['prua', 'n', 5000], ['varea', 'b', 1.3], ['fr', 'b', 1], ['aria', 'b', 4], ['vCad', 'b', 9], ['acc', 's', 9], ['passT', 'b', 1.1, 'passTo'], ['pumpT', 'b', .8, '+'], ['abH', 'b', 1], ['abC', 'b', 1],
    ['holder', 'nome'], ['passTo', 'nome'], ['trapPhase', 'nome'], ['righting', 'nome'], ['cmd.gen_up', 'si'], ['cmd.trap', 'si'], ['pulling', 'si'], ['noRud', 'si'], ['onPlane', 'si'], ['genSide', 'lato'], ['capSide', 'lato'] ] },
  { id: 'gennaker', se: b => b.hoist > .004, vuoto: b => { b.genA = 1; b.genSwap = 1; b.ear = b.load.gen = b.shade = 0; b.curl.fill(1); }, campi: [['genA', 'n', 10000], ['genSwap', 'b', 1, 'genSide'], ['curl.0', 'b', 1], ['curl.1', 'b', 1], ['curl.2', 'b', 1], ['ear', 'b', 1], ['load.gen', 'n', 8], ['shade', 'b', 1], ...fila('tt.gen.#.lama', 3, p => [p, 's', 60])] },
  { id: 'gatto', se: b => !!b.gat, nuovo: b => { b.gat ||= { t: 0, d: 1, y0: 0, tr0: 0 }; }, vuoto: b => { b.gat = null; }, campi: [['gat.t', 'n', 1000], ['gat.d', 'n', 1000]] },
  persona('helm'), persona('crew'),
  { id: 'filoH', se: b => b.trapH > 0 || b.trapPhaseH !== 'in', vuoto: b => { b.trapH = 0; b.trapPhaseH = 'in'; b.cmd.trapH = false; }, campi: [['trapH', 'b', 1], ['trapPhaseH', 'nome'], ['cmd.trapH', 'si']] }, // il timoniere al trapezio, dove ce ne sono due
  { id: 'gara', da: 'e', se: (b, e) => !!e, campi: [['leg', 'nome'], ['lap', 'b', 255], ['pen', 'b', 255], ['ocs', 'si'], ['done', 'si']] },
  { id: 'tappa', da: 'e', se: (b, e) => e?.k !== undefined, campi: [['k', 'b', 255]] }, // a che gamba e', nei percorsi che non sono il bastone (js/percorsi.js)
];
// Quello che cambia di rado e non e' un numero solo: si fotografa quando cambia. firma: un numero che cambia con lui
const ELENCHI = ['main', 'jib', 'gen'];
export const COPIE = {
  dn: { firma: b => { const d = b.dn, s = d.str; let v = d.ver * 4096 + (d.palo ? 1 : 0) + (d.timone ? 2 : 0) + (d.albero ? 4 : 0) + Math.round(d.acqua / 3) * 8, p = 7; for (const k of ELENCHI) for (let i = 0; i < s[k].length; i++) v += Math.round(s[k][i] * 60) * (p += 1299709); return v; },
    copia: b => { const d = b.dn, L = o => Object.fromEntries(ELENCHI.map(k => [k, o[k].slice()])); return { acqua: d.acqua, palo: d.palo, timone: d.timone, albero: d.albero, latoA: d.latoA, str: L(d.str), eff: L(d.eff), tagli: Object.fromEntries(ELENCHI.map(k => [k, d.tagli[k] && { ...d.tagli[k] }])), segni: d.segni.map(s => ({ ...s })) }; },
    rimetti: (b, c, n) => { if (!c) { b.dn.ripara(); b.dn.ver = 1e6; } else Object.assign(b.dn, c, { ver: 1e6 + n }); } },
};
const SANO = 4096; // firma di una barca appena nata: niente da fotografare
// Chi striscia nell'acqua, chi e' appeso al cavo, chi nuota lontano dalla barca: lo sa js/corpi.js, che da' un oggetto semplice (o null quando i due sono al loro posto, cioe' quasi sempre) e sa rimetterlo e fare le vie di mezzo.
// Sul nastro e' un pezzo in piu', lungo quanto serve, in coda al campione: solo i numeri in fila, il primo dice la forma. Le forme (nomi, parole, null, vero e falso) sono poche e stanno in un elenco.
const GENTE = { foto: fotoGente, metti: mettiGente, tra: traGente }, QUANTI = 64, F1 = new Float32Array(1), S1 = new Int16Array(F1.buffer);
export const conGente = o => { Object.assign(GENTE, o || { foto: fotoGente, metti: mettiGente, tra: traGente }); }; // le prove ne mettono uno finto

const smonta = (o, N) => (typeof o === 'number' ? (N.push(o), 0) : Array.isArray(o) ? o.map(q => smonta(q, N)) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, q]) => [k, smonta(q, N)])) : o ?? null);
const rimonta = (f, N, i) => (f === 0 ? N[i.n++] : Array.isArray(f) ? f.map(q => rimonta(q, N, i)) : f && typeof f === 'object' ? Object.fromEntries(Object.entries(f).map(([k, q]) => [k, rimonta(q, N, i)])) : f);

// ---------- dal campo al nastro e ritorno ----------
const chiavi = p => p.split('.').map(k => (/^\d+$/.test(k) ? +k : k));
const legge = p => { if (p.endsWith('.lama')) { const q = legge(p.slice(0, -5)); return b => lama(q(b)); } /* da che parte preme l'aria su una striscia di vela (forma.js) */ const [a, c, d, e] = chiavi(p); return e !== undefined ? b => b[a][c][d][e] : d !== undefined ? b => b[a][c][d] : c !== undefined ? b => b[a][c] : b => b[a]; };
const mette = p => { const [a, c, d, e] = chiavi(p); return e !== undefined ? (b, v) => { b[a][c][d][e] = v; } : d !== undefined ? (b, v) => { b[a][c][d] = v; } : c !== undefined ? (b, v) => { b[a][c] = v; } : (b, v) => { b[a] = v; }; };
// un elenco di gruppi diventa la disposizione dei numeri nel nastro: prima quelli da 16 bit, poi i byte, poi i vero-falso otto per byte
class Forma {
  constructor(L) {
    this.L = L; this.g = L.map(q => {
      const F = q.campi.map(([p, tipo, scala = 1, lega]) => ({ p, tipo, scala, lega, legge: legge(p), mette: p === 'speedKn' ? (b, v) => { b.nodi = v; } : mette(p), i: 0 })), ora = CAMPI.find(c => c.id === q.id); let s = 0, b = 0, t = 0;
      for (const f of F) if (f.tipo === 'm') { f.i = s; s += 2; } else if (f.tipo === 'n' || f.tipo === 'a') f.i = s++; else if (f.tipo === 'punti') { f.i = s; s += 1 + 2 * f.scala; } for (const f of F) if (/^(b|s|nome)$/.test(f.tipo)) f.i = b++; for (const f of F) if (f.tipo === 'si' || f.tipo === 'lato') f.i = t++;
      const G = { ...ora, id: q.id, da: q.da, tiene: q.tiene, F, ns: s, nb: b, nt: t, lung: s + Math.ceil((b + Math.ceil(t / 8)) / 2) }; for (const f of F) f.con = f.lega && f.lega !== '+' ? this.trova(L, F, f.lega) : null; return G; });
    this.max = this.g.reduce((a, g) => a + g.lung, 2 + QUANTI * 2); this.lung = Array.from({ length: 1 << this.g.length }, (_, m) => this.g.reduce((a, g, i) => a + (m >> i & 1 ? g.lung : 0), 1)); // tutti i pezzi di un campione, l'intestazione compresa
    const B = this.g[0].F, ix = n => B.findIndex(f => f.p === n); this.M = Object.fromEntries(['x', 'y', 'heave', 'psi', 'phi', 'pitch', 'u', 'v', 'r', 'p', 'heaveV', 'pitchV', 'boom', 'boomV', 'mode', 'speedKn'].map(n => [n, ix(n)])); this.nm = 1 + Math.max(...Object.values(this.M).filter(i => i < 15)); this.vuoti = this.g.map(g => g.F.map(() => 0));
  }
  trova(L, F, n) { const i = F.findIndex(f => f.p === n); return i >= 0 ? [-1, i] : [0, L[0].campi.findIndex(c => c[0] === n)]; }
  // quanto e' lungo il campione che comincia in o
  passo(D, o) { const q = D[o], l = this.lung[(q & 0x7fff) >> 4]; return q < 0 ? l + 1 + D[o + l] * 2 : l; }
  // la stessa disposizione scritta in un file
  get carta() { return this.L.map(q => [q.id, q.da || 0, q.tiene ? 1 : 0, q.campi]); }
  static da(c) { return new Forma(c.map(([id, da, tiene, campi]) => ({ id, da: da || undefined, tiene: !!tiene, campi }))); }
}
const ORA = new Forma(CAMPI), i16 = v => (v > 32767 ? 32767 : v < -32768 ? -32768 : v), u8 = v => (v > 255 ? 255 : v < 0 ? 0 : v);
const curva = (d, va, vb, h, s) => { const q = 1 - s; return d * s + s * q * ((va * h - d) * q - (vb * h - d) * s); }; // Hermite: da zero a d, con le velocita' ai due capi

const VA = {}, VB = {};
export class Registro {
  // mega: quanta memoria al massimo; minuti: quanto indietro si torna al massimo
  constructor(o = {}) { this.o = o; this.F = ORA; this.fermo = false; this.S = null; this.veri = new Float64Array(40); this.svuota(0); }
  svuota(barche) {
    if (barche) { const N = Math.round((this.o.mega ? this.o.mega : Math.min(26, 3.2 + 2.1 * barche)) * 5e5); if (!this.D || this.D.length < N) { this.D = new Int16Array(N); this.U = new Uint8Array(this.D.buffer); } const C = Math.round((this.o.minuti || 20) * 60 * 120 / OGNI); if (!this.T || this.T.length < C) { this.T = new Float64Array(C); this.P = new Float64Array(C); } } // due mega e mezzo a barca bastano per dieci minuti; T e P: quando e dove comincia ogni blocco
    this.cap = this.T?.length || 0; this.testa = 0; this.nb = this.primo = 0; this.nomi = ['']; this.di = new Map([['', 0]]); this.tracce = []; this.ev = []; this.copie = []; this.ost = []; this.forme = []; this.aperte = []; this.numeri = [0]; this.n = 0; this.tU = -1e9; this.evU = null; this.memo = []; this.com = null; this.tagli = [];
  }
  // comincia una partita: da qui in poi ogni suo passo finisce sul nastro. La partita non se ne accorge
  nuovo(S) {
    this.stacca(); if (!S || S.demo) { this.S = null; return; } this.svuota(S.flotta.rete ? 6 : 1 + S.altri.length); this.S = S; this.campo = S.field; this.onde = S.waves; this.race = S.race; this.o0 = { ...S.o }; delete this.o0.flotta; delete this.o0.field; this.scarto0 = S.clock - S.b.t; this.fermo = false; this.testo = this.descrivi(S); this.comandi(S);
    const passo = S.step; S.step = (dt, i) => { this.dentro = true; this.prima(i); try { return passo.call(S, dt, i); } finally { this.dentro = false; this.passo(S); } }; this.via = () => { delete S.step; for (const f of this.sciogli) f(); };
  }
  stacca() { this.via?.(); this.via = null; }
  descrivi(S) { const o = this.o0; return { wind: { ...S.field.cfg }, seed: o.seed, dir: S.field.dir, corsia: [S.field.dx, S.field.dy], fasi: S.waves.c.map(c => c.p), mode: o.mode, len: o.len, laps: o.laps, role: o.role, due: !!S.duo, orologio: this.scarto0, barca: S.b.scheda.id, ...(o.percorso && o.percorso !== 'bastone' ? { percorso: o.percorso } : {}) }; }
  passo(S) {
    if (this.fermo) return; this.eventi(S); if (this.n++ % OGNI) return; const t = S.b.t; if (t <= this.tU) return; // il tempo torna indietro solo in rete, quando si riprende una regata: si aspetta che ripassi da qui
    this.tU = t; this.campiona(S, t);
  }
  // si sta per rivedere: un ultimo campione di tutte le barche, cosi' anche le lontane arrivano fino a questo istante
  chiudi() { const S = this.S; if (!S || !this.D || this.fermo) return; this.eventi(S); this.tutte = true; this.tU = Math.max(S.b.t, this.tU + 1e-4); this.campiona(S, this.tU); this.tutte = false; }
  // gli eventi della partita con la loro ora: quelli nuovi stanno dopo l'ultimo gia' visto
  eventi(S) { const E = S.ev; if (!E.length) return; let i = this.evU ? E.lastIndexOf(this.evU) + 1 : 0; for (; i < E.length; i++) { const e = E[i]; if (NIENTE.has(e[0])) continue; this.ev.push([S.b.t, 0, ...e.map(x => (typeof x === 'object' && x ? x.id ?? 0 : x))]); } this.evU = E[E.length - 1]; if (this.ev.length > 6000) this.ev.splice(0, 1000); }

  // ---------- scrivere ----------
  campiona(S, t) {
    const { D, F, T, P, cap } = this, A = S.altri, N = D.length, spazio = 2 + (A.length + 1) * F.max; let h = this.testa; if (N - h % N < spazio) h += N - h % N; // un blocco non si spezza a meta' del nastro
    const io = S.b, i = this.nb, c = i % cap, z = h % N; let o = z + 1, n = 1; o = this.barca(o, 0, S.io, io, S.io.fantasma, t); for (let k = 0; k < A.length; k++) { const q = A[k], b = q.b, dx = b.x - io.x, dy = b.y - io.y; if (dx * dx + dy * dy > VICINO * VICINO && (i + k) % RADE && !this.tutte) continue; o = this.barca(o, q.k + 1, q, b, q.fantasma, t); n++; }
    D[z] = n; T[c] = t; P[c] = h; this.testa = h + o - z; this.nb++; this.boe(S, t);
    // quello che il nastro sta per coprire non c'e' piu'
    while (this.primo < this.nb && (this.testa + spazio * 2 - P[this.primo % cap] > N || this.nb - this.primo >= cap)) this.primo++; if (this.primo && !(this.nb & 255)) this.sfoltisci();
  }
  barca(o, k, q, b, fan, t) {
    const { D, F } = this, g = F.g, tr = this.tracce[k]; let m = 0; if (!tr || tr.q !== q) this.chi(k, q, t); else { const f = COPIE.dn.firma(b); if (f !== tr.f) this.foto(tr, k, b, f, t); }
    const s = fan?.scarto, l = fan?.lisci, v = this.veri; if (s) { v[0] = b.x; v[1] = b.y; v[2] = b.psi; v[3] = b.phi; b.x += s.x; b.y += s.y; b.psi += s.psi; b.phi += s.phi; if (l) { let i = 4; for (const n in l) { v[i++] = b[n]; b[n] += l[n]; } } } // in rete si registra la barca come si vede, con la correzione che si sta sciogliendo
    const o0 = o++; for (let j = 0; j < g.length; j++) { const G = g[j]; if (G.se && !G.se(b, q.e)) continue; m |= 1 << j; this.gruppo(o, G, G.da ? q[G.da] : b); o += G.lung; } if (s) { b.x = v[0]; b.y = v[1]; b.psi = v[2]; b.phi = v[3]; if (l) { let i = 4; for (const n in l) b[n] = v[i++]; } } D[o0] = k | m << 4; const g0 = GENTE.foto(b); if (g0) { const p = this.numeri; p.length = 1; const z = JSON.stringify(smonta(g0, p)); let e = this.forme.indexOf(z); if (e < 0) e = this.forme.push(z) - 1; p[0] = e; const n = Math.min(QUANTI, p.length); D[o0] |= 0x8000; D[o++] = n; for (let i = 0; i < n; i++) { F1[0] = p[i]; D[o++] = S1[0]; D[o++] = S1[1]; } } return o;
  }
  gruppo(o, G, b) {
    const { D, U } = this, F = G.F, y = (o + G.ns) * 2, w = y + G.nb; for (let i = Math.ceil(G.nt / 8); i > 0; i--) U[w + i - 1] = 0;
    for (let i = 0; i < F.length; i++) {
      const f = F[i], v = f.legge(b); switch (f.tipo) {
        case 'n': D[o + f.i] = i16(Math.round((v || 0) * f.scala)); break;
        case 'b': U[y + f.i] = u8(Math.round((v || 0) / f.scala * 255)); break;
        case 'a': D[o + f.i] = Math.round((v || 0) * GIRO); break;
        case 'm': { const q = Math.round((v || 0) * f.scala); D[o + f.i] = q; D[o + f.i + 1] = q >> 16; break; }
        case 's': U[y + f.i] = u8(Math.round((v || 0) / f.scala * 127) + 128); break;
        case 'si': if (v) U[w + (f.i >> 3)] |= 1 << (f.i & 7); break;
        case 'lato': if (v > 0) U[w + (f.i >> 3)] |= 1 << (f.i & 7); break;
        case 'nome': U[y + f.i] = v ? this.di.get(v) ?? this.parola(v) : 0; break;
        case 'punti': { const p = Array.isArray(v) ? v : null, n = p ? Math.min(f.scala, p.length) : 0, q = o + f.i; D[q] = p ? n : -1; for (let j = 0; j < n; j++) { D[q + 1 + j * 2] = i16(Math.round(p[j][0] * 100)); D[q + 2 + j * 2] = i16(Math.round(p[j][1] * 100)); } }
      } }
  }
  parola(v) { const n = this.nomi.length; if (n > 254) return 0; this.nomi.push(v); this.di.set(v, n); return n; }
  chi(k, q, t) { const tr = this.tracce[k] = { q, f: SANO, nd: 0 }, a = q.aspetto || (k ? '' : this.o0?.aspetto); (this.tagli[k] ||= []).push({ t, id: q.id, nome: q.nome || '', livrea: q.livrea ?? null, ...(a ? { aspetto: a } : null) }); const f = COPIE.dn.firma(q.b); this.foto(tr, k, q.b, f, t); }
  foto(tr, k, b, f, t) { tr.f = f; if (f === SANO && !this.copie.some(c => c.k === k)) return; this.copie.push({ t, k, c: COPIE.dn.copia(b) }); }
  // una boa toccata si sposta e si corica: si segna solo mentre si muove
  boe(S, t) { const O = S.race?.ost; if (!O) return; let v = 0; for (const k in O) { const o = O[k]; if ('x' in o) v += Math.abs(o.x) + Math.abs(o.y) + .2 * (Math.abs(o.vx) + Math.abs(o.vy)); } const q = v > .012; if (q || this.mosse) this.ost.push([t, q ? Object.fromEntries(Object.entries(O).filter(e => 'x' in e[1]).map(([k, o]) => [k, [o.x, o.y, o.vx, o.vy].map(x => Math.round(x * 1e3) / 1e3)])) : null]); this.mosse = q; if (this.ost.length > 3000) this.ost.splice(0, 600); }
  sfoltisci() { const t = this.da - 1; for (const L of [this.ev, this.ost]) { let n = 0; while (n < L.length && L[n][0] < t) n++; if (n > 64) L.splice(0, n); } if (this.copie.length > 400) { const ul = {}; this.copie.forEach((c, i) => { if (c.t < t) ul[c.k] = i; }); this.copie = this.copie.filter((c, i) => c.t >= t || ul[c.k] === i); } }

  // ---------- i comandi di chi gioca, passo per passo ----------
  // Con lo stesso seme e gli stessi comandi la partita viene identica: serve a controllare i tempi di una classifica. Si segna solo quello che cambia: [passo * 64 + tasto, valore], e i gesti con il loro passo
  comandi(S) {
    const M = this.com = { n: 0, k: 0, L: new Float64Array(4096), v: new Float64Array(64), gesti: [], pieno: false }, avvolgi = (o, n, chi) => { if (!o || typeof o[n] !== 'function') return; const f = o[n], suo = Object.hasOwn(o, n); o[n] = (...a) => { if (!this.dentro && !this.gesto) { if (M.gesti.length < 20000) M.gesti.push([M.n, chi + n, ...a.filter(x => typeof x !== 'object')]); this.gesto = true; try { return f.apply(o, a); } finally { this.gesto = false; } } return f.apply(o, a); }; this.sciogli.push(() => { if (suo) o[n] = f; else delete o[n]; }); };
    this.sciogli = []; for (const n of GESTI) avvolgi(S, n, ''); avvolgi(S.duo, 'azione', 'duo.'); avvolgi(S.dati, 'cambia', 'dati.');
  }
  prima(i) { const M = this.com; if (!M || this.fermo) return; if (i && (i.timoniere || i.prodiere)) { this.uno(M, i.timoniere, 0); this.uno(M, i.prodiere, 32); } else this.uno(M, i, 0); M.n++; }
  uno(M, i, da) { const v = M.v; for (let k = 0; k < TASTI.length; k++) { let x = i ? i[TASTI[k]] : 0; x = x === true ? 1 : x === null || x === undefined || x === false ? (ASSOLUTI.has(k) ? 99 : 0) : x; if (v[da + k] === x || (!M.n && !x)) continue; v[da + k] = x; if (M.k + 2 > M.L.length) { if (M.L.length >= 5e5) { M.pieno = true; return; } const L = new Float64Array(M.L.length * 2); L.set(M.L); M.L = L; } M.L[M.k++] = M.n * 64 + da + k; M.L[M.k++] = x; } }

  // ---------- leggere ----------
  get da() { return this.nb > this.primo ? this.T[this.primo % this.cap] : 0; }
  get a() { return this.nb > this.primo ? this.T[(this.nb - 1) % this.cap] : 0; }
  get dura() { return this.a - this.da; }
  get byte() { return (this.D?.byteLength || 0) + (this.T ? this.T.byteLength * 2 : 0) + (this.com ? this.com.L.byteLength : 0); }
  // l'ultimo blocco che non viene dopo t
  blocco(t) { const { T, cap } = this; let a = this.primo, b = this.nb - 1; if (b < a) return -1; if (t <= T[a % cap]) return a; if (t >= T[b % cap]) return b; const g = this.qui; if (g >= a && g < b && T[g % cap] <= t) { if (T[(g + 1) % cap] > t) return g; if (g + 2 <= b && T[(g + 2) % cap] > t) return this.qui = g + 1; } while (b - a > 1) { const m = (a + b) >> 1; if (T[m % cap] <= t) a = m; else b = m; } return this.qui = a; }
  // dove sta il campione della barca k nel blocco i, o -1
  dove(i, k) { const { D, F, P, cap } = this, z = P[i % cap] % D.length; let o = z + 1; for (let n = D[z]; n > 0; n--) { if ((D[o] & 15) === k) return o; o += F.passo(D, o); } return -1; }
  // i numeri delle persone fuori posto in un campione, o null
  gente(o) { const { D, F } = this; if (o < 0 || D[o] >= 0) return null; let z = o + F.lung[(D[o] & 0x7fff) >> 4]; const n = D[z++], p = new Array(n); for (let i = 0; i < n; i++) { S1[0] = D[z++]; S1[1] = D[z++]; p[i] = F1[0]; } return p; }
  persone(o) { const p = this.gente(o); return p && rimonta((this.aperte[p[0]] ||= JSON.parse(this.forme[p[0]])), p, { n: 1 }); }
  // i due campioni attorno a t
  coppia(k, t) {
    const { T, cap } = this, m = this.memo[k] ||= { a: -1, b: -1, ta: 1, tb: 0, nb: 0, A: this.F.g.map(g => new Float64Array(g.F.length)), B: this.F.g.map(g => new Float64Array(g.F.length)), pA: this.F.g.map(() => []), pB: this.F.g.map(() => []), mA: 0, mB: 0, pa: -1, pb: -1 }; if (m.ta <= t && t < m.tb && m.a >= this.primo) return m;
    let i = this.blocco(t); if (i < 0) return null; const giu = Math.max(this.primo, i - RADE - 1); let a = -1, ia = i; for (; ia >= giu; ia--) if ((a = this.dove(ia, k)) >= 0) break; if (a < 0) { for (ia = i + 1; ia <= Math.min(this.nb - 1, i + RADE); ia++) if ((a = this.dove(ia, k)) >= 0) break; if (a < 0) return null; }
    let b = -1, ib = Math.max(ia, i) + 1; if (ia > i) ib = ia + 1; for (const z = Math.min(this.nb - 1, ib + RADE); ib <= z; ib++) if ((b = this.dove(ib, k)) >= 0) break; if (b < 0) { b = a; ib = ia; }
    m.a = ia; m.b = ib; m.ta = T[ia % cap]; m.tb = T[ib % cap]; m.pa = a; m.pb = b; m.tutto = false; this.apri(a, m.A, m, 'mA', 'pA', 1); this.apri(b, m.B, m, 'mB', 'pB', 1);
    { const M = this.F.M, A = m.A[0], B = m.B[0], dt = m.tb - m.ta, v = Math.abs(A[M.u]) + Math.abs(A[M.v]) + Math.abs(B[M.u]) + Math.abs(B[M.v]); m.salto = dt > .5 || Math.hypot(B[M.x] - A[M.x], B[M.y] - A[M.y]) > v * dt + 1.2; } return m; // un salto vero (a riva si riparte dal largo): non si scivola attraverso il lago
  }
  apri(o, V, m, km, kp, solo) { // i numeri di un campione. solo: soltanto il moto della barca, per chi deve sapere dov'e' e basta
    const { D, U, F } = this, q = m[km] = (D[o] & 0x7fff) >> 4; let z = o + 1; const R = m[kp]; for (let j = 0; j < F.g.length; j++) { if (!(q >> j & 1)) continue; const G = F.g[j], y = (z + G.ns) * 2, w = y + G.nb, X = V[j], Rj = R[j], L = solo && !j ? F.nm : G.F.length; if (solo && j) break;
      for (let i = 0; i < L; i++) { const f = G.F[i]; switch (f.tipo) { case 'n': X[i] = D[z + f.i] / f.scala; break; case 'b': X[i] = U[y + f.i] * f.scala / 255; break; case 'a': X[i] = D[z + f.i] / GIRO; break; case 'm': X[i] = (D[z + f.i] & 0xffff | D[z + f.i + 1] << 16) / f.scala; break; case 's': X[i] = (U[y + f.i] - 128) * f.scala / 127; break; case 'si': X[i] = U[w + (f.i >> 3)] >> (f.i & 7) & 1; break; case 'lato': X[i] = U[w + (f.i >> 3)] >> (f.i & 7) & 1 ? 1 : -1; break; case 'nome': X[i] = U[y + f.i]; break; case 'punti': { const p = z + f.i, n = D[p]; X[i] = n; Rj[i] = n < 0 ? null : Array.from({ length: n }, (_, e) => [D[p + 1 + e * 2] / 100, D[p + 2 + e * 2] / 100]); } } }
      z += G.lung; } return q;
  }
  // dove l'acqua corre le velocita' scritte sul nastro sono quelle nell'acqua: per andare da un punto all'altro ci vuole anche la corrente
  sulFondo(X, t, sx, cx, cf, o) { const M = this.F.M, C = this.campo?.corrente, w = C ? C.in(X[M.x], X[M.y], t, o) : o; o.vx = X[M.u] * sx + X[M.v] * cx * cf + (C ? w.cx : 0); o.vy = X[M.u] * cx - X[M.v] * sx * cf + (C ? w.cy : 0); return o; }
  // il moto al tempo t: posizione, quota, angoli. Basta questo alla regia per sapere dove sara' la barca
  posa(k, t, o) {
    const m = this.coppia(k, t); if (!m) return null; const M = this.F.M, A = m.A[0], B = m.B[0], h = m.tb - m.ta, s = h > 0 && !m.salto ? clamp((t - m.ta) / h, 0, 1) : 0, L = i => A[i] + (B[i] - A[i]) * s, ca = Math.cos(A[M.phi]), cb = Math.cos(B[M.phi]), sa = Math.sin(A[M.psi]), xa = Math.cos(A[M.psi]), sb = Math.sin(B[M.psi]), xb = Math.cos(B[M.psi]), va = this.sulFondo(A, m.ta, sa, xa, ca, VA), vb = this.sulFondo(B, m.tb, sb, xb, cb, VB);
    o.x = A[M.x] + curva(B[M.x] - A[M.x], va.vx, vb.vx, h, s); o.y = A[M.y] + curva(B[M.y] - A[M.y], va.vy, vb.vy, h, s); o.heave = A[M.heave] + curva(B[M.heave] - A[M.heave], A[M.heaveV], B[M.heaveV], h, s);
    o.psi = wrap(A[M.psi] + curva(wrap(B[M.psi] - A[M.psi]), A[M.r] * Math.max(.15, ca), B[M.r] * Math.max(.15, cb), h, s)); o.phi = wrap(A[M.phi] + curva(wrap(B[M.phi] - A[M.phi]), A[M.p], B[M.p], h, s)); o.pitch = A[M.pitch] + curva(B[M.pitch] - A[M.pitch], A[M.pitchV], B[M.pitchV], h, s); { const d = wrap(B[M.boom] - A[M.boom]), va = A[M.boomV] * h, vb = B[M.boomV] * h, k = Math.abs(d) * .5 + .002; o.boom = A[M.boom] + (Math.abs(va - d) < k && Math.abs(vb - d) < k ? curva(d, A[M.boomV], B[M.boomV], h, s) : d * s); } // tirato o filato dalla scotta il boma non segue la sua velocita': allora in linea retta
    { const lo = Math.min(A[M.boom], B[M.boom]), hi = Math.max(A[M.boom], B[M.boom]); o.boom = clamp(o.boom, lo - .02, hi + .02); } // il boma si ferma di colpo contro la scotta: la curva non deve passare oltre
    o.u = L(M.u); o.v = L(M.v); o.r = L(M.r); o.p = L(M.p); o.heaveV = L(M.heaveV); o.pitchV = L(M.pitchV); o.boomV = L(M.boomV); o.vela = this.nomi[A[M.mode]] !== 'capsized'; o.t = t; o.salto = m.salto; return o;
  }
  // tutta la partita di una barca, una colonna per campo, a passo costante: per chi deve guardarla dall'alto (la regia, domani l'analisi). I campi del moto si leggono con posa()
  colonne(k, nomi, passo = .1) {
    const { D, U, F } = this, n = Math.max(1, Math.floor(this.dura / passo) + 1), G = F.g[0], C = nomi.map(p => G.F.find(f => f.p === p)), o = Object.fromEntries(nomi.map(p => [p, new Float32Array(n)])), P = { x: new Float32Array(n), y: new Float32Array(n), heave: new Float32Array(n), psi: new Float32Array(n), phi: new Float32Array(n), pitch: new Float32Array(n), boom: new Float32Array(n), u: new Float32Array(n) }, vede = new Uint8Array(n), q = {};
    for (let i = 0; i < n; i++) { const t = Math.min(this.a, this.da + i * passo), m = this.coppia(k, t); if (!m) continue; vede[i] = 1; this.posa(k, t, q); for (const p in P) P[p][i] = q[p]; const z = m.pa + 1, y = (z + G.ns) * 2, w = y + G.nb; C.forEach((f, j) => { o[nomi[j]][i] = f.tipo === 'n' ? D[z + f.i] / f.scala : f.tipo === 'b' ? U[y + f.i] * f.scala / 255 : f.tipo === 'a' ? D[z + f.i] / GIRO : f.tipo === 's' ? (U[y + f.i] - 128) * f.scala / 127 : f.tipo === 'nome' ? U[y + f.i] : U[w + (f.i >> 3)] >> (f.i & 7) & 1; }); }
    return { ...P, ...o, vede, n, passo, da: this.da };
  }
  // il numero della gamba, dove il percorso ce l'ha (js/percorsi.js); se no null
  tappa(k, t) { const m = this.coppia(k, t), { D, U, F } = this, j = F.g.findIndex(g => g.id === 'tappa'); if (!m || j < 0) return null; const q = (D[m.pa] & 0x7fff) >> 4; if (!(q >> j & 1)) return null; let z = m.pa + 1; for (let i = 0; i < j; i++) if (q >> i & 1) z += F.g[i].lung; return U[(z + F.g[j].ns) * 2]; }
  // a che punto del percorso era: 'via', 'bolina', 'poppa', 'arrivo', 'fine'; null fuori dalla regata
  gamba(k, t) { const m = this.coppia(k, t), { D, U, F } = this, j = F.g.findIndex(g => g.id === 'gara'); if (!m || j < 0) return null; const q = (D[m.pa] & 0x7fff) >> 4; if (!(q >> j & 1)) return null; let z = m.pa + 1; for (let i = 0; i < j; i++) if (q >> i & 1) z += F.g[i].lung; const G = F.g[j]; return this.nomi[U[(z + G.ns) * 2 + G.F.find(f => f.p === 'leg').i]]; }
  // la barca intera al tempo t dentro una marionetta (nuova()): dopo, chi disegna non vede differenze
  metti(k, t, b, e) {
    const m = this.coppia(k, t); if (!m) return false; if (!m.tutto) { this.apri(m.pa, m.A, m, 'mA', 'pA', 0); this.apri(m.pb, m.B, m, 'mB', 'pB', 0); m.gA = this.persone(m.pa); m.gB = this.persone(m.pb); m.pari = !!m.gA && !!m.gB && this.gente(m.pa)[0] === this.gente(m.pb)[0]; m.tutto = true; } const { F } = this, h = m.tb - m.ta, s = h > 0 && !m.salto ? clamp((t - m.ta) / h, 0, 1) : 0, C = m.C ||= F.g.map(g => new Float64Array(g.F.length));
    for (let j = 0; j < F.g.length; j++) {
      const G = F.g[j], O = G.da ? e : b; if (!O) continue; if (!(m.mA >> j & 1)) { if (G.vuoto && b['_' + G.id] !== 0) { b['_' + G.id] = 0; G.vuoto(O); } continue; } b['_' + G.id] = 1; G.nuovo?.(O); const A = m.A[j], B = m.B[j], due = m.mB >> j & 1; let q = due ? s : 0; if (G.tiene && due) for (let i = 0; i < G.F.length; i++) if (G.F[i].tipo === 'nome' && A[i] !== B[i]) { q = 0; break; }
      for (let i = 0; i < G.F.length; i++) { const f = G.F[i], a = A[i], z = B[i]; let v = a; switch (f.tipo) {
        case 'si': f.mette(O, a > 0); continue; case 'lato': f.mette(O, a); continue; case 'nome': f.mette(O, a ? this.nomi[a] : null); continue; case 'punti': f.mette(O, m.pA[j][i]); continue;
        case 'a': if (q) v = a + wrap(z - a) * q; break; default: if (q) v = a + (z - a) * q; }
        if (q && f.lega) { if (f.lega === '+') { if (z > a) v = a; } else { const [g, n] = f.con, X = g < 0 ? j : g; if (m.A[X][n] !== m.B[X][n]) v = a; } } C[j][i] = v; f.mette(O, v); } }
    this.posa(k, t, b); b.t = t; if (m.gA || b._gente) { b._gente = !!m.gA; GENTE.metti(b, m.pari && s > 0 ? GENTE.tra(m.gA, m.gB, s) : m.gA); } this.resto(k, t, b); return true;
  }
  // quello che si ricava: vento apparente, acqua sotto la barca, danni
  resto(k, t, b) {
    this.campo?.corrente?.in(b.x, b.y, t, b.w); b.TWA = wrap(b.w.twd - b.psi); b.aw.x = -b.AWS * Math.cos(b.AWA); b.aw.y = -b.AWS * Math.sin(b.AWA); const W = this.onde; if (W) { const FETTE = b.K.fette, NS = b.K.nf, i8 = b.K.im * 8, s = Math.sin(b.psi), c = Math.cos(b.psi), A = b.A, E = b.mo, w = b.wave, wl = b.wl = W.lungo || 0; W.fila(b.x + s * FETTE.x0, b.y + c * FETTE.x0, t, s, c, FETTE.d, NS, A, E); w.h = A[i8]; w.sx = A[i8 + 1] * s + A[i8 + 2] * c; w.sy = A[i8 + 1] * c - A[i8 + 2] * s; let l = 0, p = 0; if (wl > 0) for (let i = 0; i < NS; i++) { l += E[i * 4] / NS; p += A[i * 8 + 1] / NS; } b.pende = wl * Math.atan(l); b.monte = wl * Math.atan(p); b.mare = W; if (wl > 0) W.lunga(b.x, b.y, t, b.w0); }
    let c = null, n = 0; const L = this.copie; for (let i = 0; i < L.length && L[i].t <= t + 1e-6; i++) if (L[i].k === k) { c = L[i].c; n = i + 1; } if (b._dn !== n) { b._dn = n; COPIE.dn.rimetti(b, c, n + k * 1000); }
  }
  // chi e' a bordo della traccia k al tempo t: { id, nome, livrea, aspetto se ne ha scelto uno }
  nome(k, t = this.a) { const L = this.tagli[k]; if (!L) return null; let r = L[0]; for (const q of L) if (q.t <= t + 1e-6) r = q; return r; }
  // boe spostate al tempo t
  boa(t) { const L = this.ost; let a = 0, b = L.length; while (a < b) { const m = (a + b) >> 1; if (L[m][0] <= t) a = m + 1; else b = m; } return a && t - L[a - 1][0] < .2 ? L[a - 1][1] : null; }
  // di che classe sono le barche del nastro; quelli di prima non lo dicono: erano tutte 29er
  get classe() { return scheda(this.testo?.barca).id; }
  // una barca senza fisica: la riempie metti(). barca: il nome della classe
  static nuova(barca) { const b = new Boat({ scheda: scheda(barca) }); b.nodi = 0; b._dn = -1; Object.defineProperty(b, 'speedKn', { get() { return this.nodi; } }); b.w0 = { alta: 0, fase: 0 }; return b; }

  // ---------- su disco ----------
  // Una colonna per campo, ogni numero come differenza da quello che ci si aspetta: quasi tutti zeri, che la compressione del browser riduce a niente. k: quali barche (di solito la mia: il fantasma); da, a: da quando a quando
  async scrivi({ barche = null, da = -1e9, a = 1e9, comandi = true } = {}) {
    const V = new Scrittore(), { D, U, F, T, P, cap } = this, K = (barche || this.tagli.map((_, k) => k)).filter(k => this.tagli[k]); let i0 = this.primo, i1 = this.nb; while (i0 < i1 && T[i0 % cap] < da) i0++; while (i1 > i0 && T[(i1 - 1) % cap] > a) i1--; const nb = i1 - i0; let p = 0; for (let i = i0; i < i1; i++) { const q = Math.round(T[i % cap] / DT); V.intero(q - p); p = q; }
    for (const k of K) { const dove = []; for (let i = i0; i < i1; i++) { const o = this.dove(i, k); V.byte(o < 0 ? 0 : 1); if (o >= 0) dove.push(o); } for (const o of dove) V.intero((D[o] & 0xffff) >> 4); { let v = []; for (const o of dove) { const p = this.gente(o); if (!p) continue; V.intero(p.length); if (v.length !== p.length) v = p.map(() => 0); p.forEach((x, i) => { const q = Math.round(x * 1e4) | 0; V.intero(q - v[i] | 0); v[i] = q; }); } }
      for (let j = 0; j < F.g.length; j++) { const G = F.g[j], L = []; for (const o of dove) { const q = (D[o] & 0x7fff) >> 4; if (!(q >> j & 1)) continue; let z = o + 1; for (let e = 0; e < j; e++) if (q >> e & 1) z += F.g[e].lung; L.push(z); }
        const co = new Set(G.F.filter(f => f.tipo === 'm').map(f => f.i)), alt = new Set([...co].map(i => i + 1)); for (let s = 0; s < G.ns; s++) { if (alt.has(s)) continue; let v1 = 0, v2 = 0; const lungo = co.has(s); for (const z of L) { const v = lungo ? D[z + s] & 0xffff | D[z + s + 1] << 16 : D[z + s], d = v - 2 * v1 + v2; V.intero(lungo ? d | 0 : d << 16 >> 16); v2 = v1; v1 = v; } } for (let s = 0; s < (G.lung - G.ns) * 2; s++) { let v1 = 0; for (const z of L) { const v = U[(z + G.ns) * 2 + s]; V.byte(v - v1); v1 = v; } } } }
    const t0 = nb ? T[i0 % cap] : 0, t1 = nb ? T[(i1 - 1) % cap] : 0, M = this.com, testa = { v: VERSIONE, testo: this.testo, carta: F.carta, nomi: this.nomi, forme: this.forme, K, nb, tagli: K.map(k => this.tagli[k]), ev: this.ev.filter(e => e[0] >= t0 && e[0] <= t1 && (!barche || K.includes(e[1]))), copie: this.copie.filter(c => K.includes(c.k) && c.t <= t1), ost: this.ost.filter(o => o[0] >= t0 && o[0] <= t1), com: comandi && M && !M.pieno ? { n: M.n, L: [...M.L.subarray(0, M.k)], g: M.gesti, o: this.o0 } : null };
    const J = new TextEncoder().encode(JSON.stringify(testa)), B = V.fine(), tutto = new Uint8Array(4 + J.length + B.length); new DataView(tutto.buffer).setUint32(0, J.length, true); tutto.set(J, 4); tutto.set(B, 4 + J.length); const c = await strizza(tutto, true), u = new Uint8Array(6 + (c || tutto).length); u.set([86, 69, 76, 65, VERSIONE, c ? 1 : 0]); u.set(c || tutto, 6); return u; // VELA, versione, compresso
  }
  static async leggi(u) {
    u = u instanceof Uint8Array ? u : new Uint8Array(u); if (u[0] !== 86 || u[1] !== 69 || u[2] !== 76 || u[3] !== 65) throw new Error('non e\' una registrazione'); if (u[4] > VERSIONE) throw new Error('registrazione di una versione piu\' nuova'); let q = u.subarray(6); if (u[5]) q = await strizza(q, false); const n = new DataView(q.buffer, q.byteOffset).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(q.subarray(4, 4 + n))), V = new Lettore(q.subarray(4 + n)), R = new Registro(), F = R.F = Forma.da(H.carta), nb = H.nb;
    R.T = new Float64Array(Math.max(1, nb)); R.P = new Float64Array(Math.max(1, nb)); let p = 0; for (let i = 0; i < nb; i++) { p += V.intero(); R.T[i] = p * DT; }
    // prima si sa quanto e' lungo ogni campione, poi si riempiono le colonne
    const tr = H.K.map(k => { const c = new Uint8Array(nb); let n = 0; for (let i = 0; i < nb; i++) n += c[i] = V.byte(); const m = new Int32Array(n); for (let i = 0; i < n; i++) m[i] = V.intero(); const g = []; { let v = []; for (let i = 0; i < n; i++) { if (!(m[i] & 0x800)) continue; const l = V.intero(); if (v.length !== l) v = new Array(l).fill(0); for (let e = 0; e < l; e++) v[e] = v[e] + V.intero() | 0; g.push(v.map(x => x / 1e4)); } } const G = F.g.map((g, j) => { const L = m.reduce((a, q) => a + (q >> j & 1), 0), nb2 = (g.lung - g.ns) * 2, co = new Set(g.F.filter(f => f.tipo === 'm').map(f => f.i)), S = new Int16Array(L * g.ns), X = new Uint8Array(L * nb2); for (let s = 0; s < g.ns; s++) { let v1 = 0, v2 = 0; const lungo = co.has(s); for (let i = 0; i < L; i++) { let v = V.intero() + 2 * v1 - v2; v = lungo ? v | 0 : v << 16 >> 16; S[i * g.ns + s] = v; if (lungo) S[i * g.ns + s + 1] = v >> 16; v2 = v1; v1 = v; } if (lungo) s++; } for (let s = 0; s < nb2; s++) { let v = 0; for (let i = 0; i < L; i++) { v = v + V.byte() & 255; X[i * nb2 + s] = v; } } return { g, S, X, nb2, i: 0 }; }); return { k, c, m, G, g, i: 0, ig: 0 }; });
    let N = 2; for (let i = 0; i < nb; i++) { N++; for (const q of tr) if (q.c[i]) { const m = q.m[q.i++]; N += F.lung[m & 0x7ff] + (m & 0x800 ? 1 + 2 * q.g[q.ig++].length : 0); } } for (const q of tr) q.i = q.ig = 0; R.D = new Int16Array(N); R.U = new Uint8Array(R.D.buffer); let o = 0; for (let i = 0; i < nb; i++) { const z = o++; let n = 0; R.P[i] = z; for (const q of tr) { if (!q.c[i]) continue; n++; const m = q.m[q.i++]; R.D[o++] = q.k | (m & 0x7ff) << 4 | (m & 0x800 ? 0x8000 : 0); for (let j = 0; j < F.g.length; j++) { if (!(m >> j & 1)) continue; const G = q.G[j], ns = G.g.ns; R.D.set(G.S.subarray(G.i * ns, (G.i + 1) * ns), o); R.U.set(G.X.subarray(G.i * G.nb2, (G.i + 1) * G.nb2), (o + ns) * 2); G.i++; o += G.g.lung; } if (m & 0x800) { const p = q.g[q.ig++]; R.D[o++] = p.length; for (const x of p) { F1[0] = x; R.D[o++] = S1[0]; R.D[o++] = S1[1]; } } } R.D[z] = n; }
    R.cap = Math.max(1, nb); R.nb = nb; R.primo = 0; R.testa = o; R.nomi = H.nomi; R.forme = H.forme || []; R.aperte = []; R.di = new Map(H.nomi.map((n, i) => [n, i])); R.tagli = []; H.K.forEach((k, i) => { R.tagli[k] = H.tagli[i]; }); R.ev = H.ev; R.copie = H.copie; R.ost = H.ost; R.testo = H.testo; R.fermo = true; if (H.com) R.com = { n: H.com.n, k: H.com.L.length, L: Float64Array.from(H.com.L), gesti: H.com.g, o: H.com.o };
    const W = H.testo; R.campo = ventoDi(W.percorso, W.wind, W.seed, W.dir); [R.campo.dx, R.campo.dy] = W.corsia || [0, 0]; R.onde = new Waves(W.wind, W.seed, W.dir); W.fasi.forEach((f, i) => { R.onde.c[i].p = f; }); return R;
  }
  // rifa' la partita dai comandi: crea(o) costruisce la partita vuota com'era, dopo(S, passo) si chiama a ogni passo. Per chi deve controllare un tempo
  rigioca(crea, dopo) {
    const M = this.com, S = crea(M.o || this.o0), v = new Float64Array(64), G = M.gesti; let k = 0, g = 0; const due = !!S.duo, I = da => { const o = {}; TASTI.forEach((n, i) => { const x = v[da + i]; o[n] = ASSOLUTI.has(i) ? (x === 99 ? null : x) : n === 'fine' ? !!x : x; }); return o; };
    if (!M.n) return S; for (let n = 0; n < M.n; n++) { while (g < G.length && G[g][0] <= n) { const [, che, ...a] = G[g++], [q, f] = che.includes('.') ? [S[che.split('.')[0]], che.split('.')[1]] : [S, che]; q[f](...a); } while (k < M.k && Math.floor(M.L[k] / 64) <= n) { v[M.L[k] % 64] = M.L[k + 1]; k += 2; } S.step(DT, due ? { timoniere: I(0), prodiere: I(32) } : I(0)); S.ev.length = 0; if (dopo && dopo(S, n) === false) break; } return S;
  }
}
// eventi che riguardano solo lo schermo o la voce, non la barca
const NIENTE = new Set(['role', 'call', 'aicall', 'tec', 'blocked']);
const TASTI = ['rud', 'rudAbs', 'sheet', 'sheetD', 'body', 'bodyAbs', 'fore', 'cun', 'der', 'out', 'vang', 'jib', 'course', 'fine', 'peso', 'lungo'], ASSOLUTI = new Set([1, 5]), GESTI = ['pesoKey', 'ripara', 'tecKey', 'farfKey', 'pass', 'trapKey', 'hoistKey', 'turnKey', 'switchRole', 'righting', 'allAuto', 'consigliKey', 'gattoKey', 'touch'];

class Scrittore { constructor() { this.u = new Uint8Array(1 << 16); this.n = 0; } posto(k) { if (this.n + k > this.u.length) { const v = new Uint8Array(this.u.length * 2); v.set(this.u); this.u = v; } } byte(v) { this.posto(1); this.u[this.n++] = v; } intero(d) { this.posto(5); let z = (d << 1 ^ d >> 31) >>> 0; while (z > 127) { this.u[this.n++] = z & 127 | 128; z >>>= 7; } this.u[this.n++] = z; } fine() { return this.u.subarray(0, this.n); } }
class Lettore { constructor(u) { this.u = u; this.n = 0; } byte() { return this.u[this.n++]; } intero() { let z = 0, s = 0, c; do { c = this.u[this.n++]; z += (c & 127) * 2 ** s; s += 7; } while (c & 128); z = z >>> 0; return z >>> 1 ^ -(z & 1); } }
async function strizza(u, su) { const C = su ? globalThis.CompressionStream : globalThis.DecompressionStream; if (!C) { if (su) return null; throw new Error('questo browser non sa aprire una registrazione compressa'); } return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new C('deflate-raw'))).arrayBuffer()); }
