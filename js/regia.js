// La regia del replay: quale telecamera, quando si taglia, quando si rallenta. Nessun disegno: legge il nastro (registro.js) e muove la telecamera che le si da'.
// Nel replay il futuro si conosce. Ogni inquadratura si prepara prima per intero: strada della telecamera, punto guardato e campo a dieci istanti al secondo, lisciati guardando anche avanti (percio' senza ritardo), e in mezzo una curva. Cosi' i movimenti sono morbidi e un salto indietro ridà la stessa immagine.
// La scaletta: prima i momenti (scuffie, salti, onde, boe, contatti), poi virate e strambate, poi il resto con varieta'. Per ogni pezzo si provano diverse camere sul tempo che durera': la barca deve starci dentro ed essere grande, niente onde o vele davanti, mai sott'acqua, mai addosso a una barca o dentro una montagna.
import { clamp, lerp, smooth, wrap, KN } from './wind.js';
import { height } from './terra.js';
import { Registro } from './registro.js';
const D = Math.PI / 180, PA = .1, SOLE = 238 * D;
// le camere che si scelgono a mano, nell'ordine del tasto V
export const CAMERE = [['regia', 'Regia'], ['drone', 'Drone'], ['acqua', 'Pelo d’acqua'], ['prua', 'Prua'], ['timoniere', 'Timoniere'], ['prodiere', 'Prodiere'], ['costa', 'Costa'], ['giro', 'Giro']];
export const NOMI = { scuffia: 'Scuffia', albero: 'Albero rotto', salto: 'Salto', ingavonata: 'Prua sotto', onda: 'Onda presa', velocita: 'Velocità massima', boa: 'Boa', contatto: 'Contatto', mare: 'In acqua', via: 'Partenza', arrivo: 'Arrivo', vela: 'Vela strappata' };
// quanto prima di un momento si comincia a guardare, e quanto dopo si finisce (secondi di partita)
const ATTORNO = { scuffia: [4.2, 6], albero: [3, 6], salto: [2.8, 3], ingavonata: [3, 4], onda: [2, 6.5], velocita: [4, 5], boa: [4, 5], contatto: [3.2, 4.5], mare: [3, 6.5], via: [5, 6], arrivo: [5, 3.5], vela: [2.5, 5] };

// ---------- numeri lungo il tempo ----------
// media pesata con una campana larga s secondi; oltre i bordi si continua dritti, cosi' in cima e in fondo non c'e' ritardo
function liscia(a, s, i0 = 0, i1 = a.length) { const o = a.slice(), r = Math.ceil(s * 2.6 / PA), w = []; let W = 0; for (let k = -r; k <= r; k++) W += w[k + r] = Math.exp(-.5 * (k * PA / s) ** 2); const n = i1 - i0; if (n < 3) return o; const v = i => (i < 0 ? 2 * a[i0] - a[i0 + Math.min(n - 1, -i)] : i >= n ? 2 * a[i1 - 1] - a[i0 + Math.max(0, 2 * n - 2 - i)] : a[i0 + i]); for (let i = 0; i < n; i++) { let q = 0; for (let k = -r; k <= r; k++) q += v(i + k) * w[k + r]; o[i0 + i] = q / W; } return o; }
const massimo = (a, r) => a.map((_, i) => { let m = -1e9; for (let k = Math.max(0, i - r); k <= Math.min(a.length - 1, i + r); k++) m = Math.max(m, a[k]); return m; });
// curva di Catmull-Rom fra i campioni: x in campioni
function fra(a, x) { const n = a.length - 1, i = clamp(Math.floor(x), 0, Math.max(0, n - 1)), f = clamp(x - i, 0, 1), p = a[Math.max(0, i - 1)], q = a[i], r = a[Math.min(n, i + 1)], s = a[Math.min(n, i + 2)]; return q + .5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p))); }
const caso = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

// Una barca lungo tutta la partita. X Y H: dov'e' (metri, lisciati), dir: verso dove va, senza scatti
class Traccia {
  constructor(R, k, tutto) {
    const c = this.c = R.colonne(k, tutto ? ['speedKn', 'plane', 'surf', 'hoist', 'w.twd', 'mode', 'crewY', 'trap', 'boom'] : ['mode']), n = this.n = c.n; this.da = c.da; this.k = k; this.vela = R.nomi.indexOf('capsized'); { const p = c.psi; for (let i = 1; i < n; i++) p[i] = p[i - 1] + wrap(p[i] - p[i - 1]); } this.tratti = []; let a = 0; for (let i = 1; i <= n; i++) if (i === n || (c.vede[i] && Math.hypot(c.x[i] - c.x[i - 1], c.y[i] - c.y[i - 1]) > 6)) { this.tratti.push([a, i]); a = i; } // un salto a riva spezza la strada in due
    if (!tutto) return; const L = (v, s) => { let o = v; for (const [i, j] of this.tratti) o = liscia(o, s, i, j); return o; }, X = this.X = L(c.x, .9), Y = this.Y = L(c.y, .9); this.x = L(c.x, .28); this.y = L(c.y, .28); this.H = L(c.heave, .75); this.h = L(c.heave, .28); const P = L(c.psi, .8), dir = new Float32Array(n);
    for (const [i0, i1] of this.tratti) for (let i = i0; i < i1; i++) { const p = Math.max(i0, i - 1), q = Math.min(i1 - 1, i + 1), dx = (X[q] - X[p]) / (PA * (q - p || 1)), dy = (Y[q] - Y[p]) / (PA * (q - p || 1)); dir[i] = P[i] + wrap(Math.atan2(dx, dy) - P[i]) * smooth(.9, 2.4, Math.hypot(dx, dy)); } this.dir = L(dir, 1.1); this.kn = L(c.speedKn, .4);
  }
  i(t) { return (t - this.da) / PA; }
  n0(t) { return clamp(Math.round(this.i(t)), 0, this.n - 1); }
  coricata(t) { return this.c.mode[this.n0(t)] === this.vela && this.vela > 0; }
  // lato del vento: 1 da dritta
  su(t) { const i = this.n0(t); return wrap(this.c['w.twd'][i] - this.c.psi[i]) >= 0 ? 1 : -1; }
  twa(t) { const i = this.n0(t); return Math.abs(wrap(this.c['w.twd'][i] - this.c.psi[i])) / D; }
}
// un punto della barca (avanti, su, a dritta) nel lago: x est, y nord, z quota. q: posa della barca
function punto(q, a, h, l, o = []) { const cf = Math.cos(q.phi), sf = Math.sin(q.phi), t = q.pitch * cf, ct = Math.cos(t), st = Math.sin(t), h1 = h * cf - l * sf, l1 = h * sf + l * cf, a1 = a * ct - h1 * st, s = Math.sin(q.psi), c = Math.cos(q.psi); o[0] = q.x + s * a1 + c * l1; o[1] = q.y + c * a1 - s * l1; o[2] = q.heave + a * st + h1 * ct; return o; }

export class Regia {
  // G: la pagina (telecamera, acqua, schizzi); R: il nastro; P: il replay
  constructor(G, R, P) {
    this.G = G; this.R = R; this.P = P; this.modo = 'regia'; this.W = R.onde; this.alte = R.onde.H; this.grande = R.onde.lungo > .3; this.T = new Traccia(R, 0, true); this.altri = []; R.tagli.forEach((q, k) => { if (k && q) this.altri.push(new Traccia(R, k, false)); }); this.B = Registro.nuova(); this.q = {}; this.libera = { az: 0, el: .2, r: 12 }; this.trovaMomenti(); this.piani = {}; this.aspetto = 16 / 9; this.ora = null; this.bagna = false; this.numero = 0;
  }
  get auto() { return this.modo === 'regia'; }

  // ---------- i momenti: pochi e veri ----------
  trovaMomenti() {
    const R = this.R, T = this.T, M = [], E = R.ev, da = R.da, a = R.a, metti = (tipo, t, peso, x = {}) => { if (t >= da && t <= a) M.push({ tipo, t, peso, ...x }); }; let onda = null, su = null; const onde = [], salti = [];
    for (const [t, , k, v] of E) {
      if (k === 'capsize') metti('scuffia', t, 10); else if (k === 'albero') metti('albero', t, 10); else if (k === 'strappata') metti('vela', t, 5); else if (k === 'mare') metti('mare', t, 9); else if (k === 'piedi') metti('mare', t, 7); else if (k === 'ingavonata') metti('ingavonata', t, 5.5); else if (k === 'salto' && v > .30) salti.push([t, v]); else if (k === 'urto' && v > 22) metti('contatto', t, 5 + Math.min(3, v / 150)); else if (k === 'tocco') metti('contatto', t, 5); else if (k === 'onda') { if (v === 'presa') onda = t; else if (onda !== null) { onde.push([onda, t - onda]); onda = null; } } }
    if (onda !== null) onde.push([onda, a - onda]); salti.sort((p, q) => q[1] - p[1]).slice(0, 4).forEach(([t, v]) => metti('salto', t, 4.5 + Math.min(3, v * 2.5), { aria: v })); onde.filter(q => q[1] > (this.grande ? 2.5 : 5)).sort((p, q) => q[1] - p[1]).slice(0, 3).forEach(([t, v]) => metti('onda', t + Math.min(1.5, v * .3), this.grande ? 6.5 : 4, { dura: v }));
    { let m = 0, j = -1; for (let i = 0; i < T.n; i++) if (T.kn[i] > m && T.c.mode[i] !== T.vela) { m = T.kn[i]; j = i; } if (j >= 0 && m > 8.5) metti('velocita', da + j * PA, 5, { kn: m }); }
    // regata: partenza, boe, arrivo si leggono dalla gamba del percorso
    { let g = null; for (let i = 0; i < T.n; i++) { const t = da + i * PA, q = R.gara(0, t); if (!q) break; if (g !== null && q !== g) { if (g === 'via') metti('via', t, 5); else if (q === 'fine') metti('arrivo', t, 6); else if (g === 'bolina' || g === 'poppa') metti('boa', t, 4.6, { boa: g }); } g = q; } }
    // le altre barche che scuffiano li' accanto
    for (const o of this.altri) { let era = false; for (let i = 0; i < o.n; i++) { const c = !!o.c.vede[i] && o.c.mode[i] === o.vela && o.vela > 0; if (c && !era && Math.hypot(o.c.x[i] - T.c.x[i], o.c.y[i] - T.c.y[i]) < 40) metti('scuffia', da + i * PA, 4.2, { altra: o.k }); era = c; } }
    // uno alla volta: vicino a uno importante gli altri non contano
    M.sort((p, q) => q.peso - p.peso); const V = []; for (const m of M) { const [p, d] = ATTORNO[m.tipo]; m.prima = p; m.dopo = d; if (V.length < 16 && !V.some(v => Math.abs(v.t - m.t) < (v.peso >= 9 ? 5.5 : 3.2))) V.push(m); } this.momenti = V.sort((p, q) => p.t - q.t);
    // al rallentatore: da quando la barca parte a quando l'albero e' in acqua e i due sono caduti; il tempo di un salto; un colpo
    this.lenti = []; for (const m of this.momenti) { if (m.altra) continue; let a = 0, b = 0, f = 1; if (m.tipo === 'scuffia') { let i = T.n0(m.t); const lim = T.n0(m.t - 1.5); while (i > lim && Math.abs(T.c.phi[i]) > 34 * D) i--; a = da + i * PA; b = m.t + 1.35; f = .36; } else if (m.tipo === 'salto') { a = m.t - m.aria - .1; b = m.t + .4; f = .42; } else if (m.tipo === 'albero') { a = m.t - .2; b = m.t + 1.6; f = .4; } else if (m.tipo === 'ingavonata') { a = m.t - .3; b = m.t + .9; f = .5; } else if (m.tipo === 'contatto') { a = m.t - .3; b = m.t + .9; f = .45; } else if (m.tipo === 'mare') { a = m.t - .4; b = m.t + 1.1; f = .42; } if (f < 1) this.lenti.push([a, b, f]); }
  }
  ritmo(t) { let r = 1; if (!this.auto) return 1; for (const [a, b, f] of this.lenti) r = Math.min(r, lerp(1, f, smooth(a - .30, a + .05, t) * smooth(b + .55, b, t))); return r; }
  // quanti secondi di video fra due istanti della partita
  durata(a, b) { let s = 0; for (let t = a; t < b; t += .02) s += Math.min(.02, b - t) / this.ritmo(t); return s; }
  // da dove si apre: se e' appena successo qualcosa, da li'. A partita finita, dal momento piu' bello
  inizio(fine) {
    const R = this.R, M = this.momenti.filter(m => !m.altra); let m = null; for (const q of M) if (R.a - q.t < (q.peso >= 9 ? 45 : 14) && (!m || q.peso >= 9 || m.peso < 9)) m = q; if (fine && !m) m = M.reduce((a, q) => (!a || q.peso > a.peso ? q : a), null); return Math.max(R.da, m ? m.t - m.prima : R.a - 12);
  }
  // il pezzo da mettere in un video: attorno al momento che si sta guardando
  pezzo(t) { const { da, a } = this.R; let m = null; for (const q of this.momenti) if (t > q.t - q.prima - 2 && t < q.t + q.dopo + 1 && (!m || q.peso > m.peso)) m = q; let p = m ? m.t - m.prima : t - 3, d = m ? m.t + m.dopo : t + 8; p = clamp(p, da, Math.max(da, a - 3)); d = clamp(d, p + 2, a); return [p, d]; }

  // ---------- la scaletta ----------
  // I pezzi: [da, a, ruolo, dati]. Prima quelli che contano, poi si riempie
  pezzi() {
    const { T, R } = this, da = R.da, a = R.a, L = [], posa = (p, d, ruolo, x = {}, min = 2.2) => { p = Math.max(da, p); d = Math.min(a, d); for (const q of L) { if (q.da >= d || q.a <= p) continue; if (q.da <= p && q.a >= d) return; if (q.da <= p) p = q.a; else d = Math.min(d, q.da); } if (d - p >= min) L.push({ da: p, a: d, ruolo, ...x }); };
    for (const m of [...this.momenti].sort((p, q) => q.peso - p.peso)) { const t = m.t; if (m.altra) { posa(t - 3, t + 4, 'altra', { m }); continue; }
      if (m.tipo === 'scuffia') { const fine = this.su(t); posa(t - 1.7, t + 2.7, 'cade', { m }); posa(t - 5, t - 1.7, 'prima', { m }); posa(t + 2.7, Math.min(fine, t + 8.4), 'nuoto', { m }); for (let x = t + 8.4; x < fine; x += 6.5) posa(x, fine - x < 9.5 ? fine + 1.2 : x + 6.5, 'risale', { m }); }
      else if (m.tipo === 'albero') { posa(t - 3.2, t + 3.8, 'albero', { m }); posa(t + 3.8, t + 9, 'risale', { m }); } else if (m.tipo === 'salto') posa(t - m.aria - 2, t + 2.4, 'salto', { m }); else if (m.tipo === 'ingavonata') posa(t - 2.6, t + 3, 'salto', { m }); else if (m.tipo === 'boa') posa(t - 4, t + 4, 'boa', { m }); else if (m.tipo === 'contatto') posa(t - 3.4, t + 3.8, 'insieme', { m }); else if (m.tipo === 'via') posa(t - 5, t + 3, 'linea', { m }); else if (m.tipo === 'arrivo') posa(t - 5, t + 3, 'linea', { m }); else if (m.tipo === 'mare') { posa(t - 2.2, t + 3, 'cade', { m, corto: true }); posa(t + 3, t + 9, 'nuoto', { m }); } else if (m.tipo === 'onda' && this.grande) posa(t - 1.5, t + 6.5, 'muro', { m }); else if (m.tipo === 'velocita') posa(t - 2.6, t + 3.4, 'veloce', { m }); else if (m.tipo === 'vela') posa(t - 2.5, t + 3.5, 'veloce', { m }); }
    // virate e strambate: il vento passa dall'altra parte
    for (let i = 6; i < T.n - 6; i++) { const t = da + i * PA; if (T.su(t) !== T.su(t - PA) && !T.coricata(t) && !T.coricata(t + 2) && T.c.u[i] > .4) posa(t - 2.6, t + 3.4, 'manovra', { t, virata: T.twa(t) < 90 }, 4); }
    // quello che resta
    L.sort((p, q) => p.da - q.da); const O = []; let x = da; const riempi = (p, d) => { while (d - p > .05) { let l = 5 + 2.6 * caso(p * 3.1); if (d - p < l + 3.4) l = d - p; if (l < 2.2 && O.length) { O.at(-1).a = d; O.at(-1).lungo = true; return; } O.push({ da: p, a: p + l, ruolo: '' }); p += l; } }; for (const q of L) { if (q.da - x > .05) { if (q.da - x < 2.2) q.da = x; else riempi(x, q.da); } O.push(q); x = q.a; } if (a - x > .05) { if (a - x < 2.2 && O.length) O.at(-1).a = a; else riempi(x, a); }
    for (const q of O) if (!q.ruolo) { const t = (q.da + q.a) / 2, i = T.n0(t); q.ruolo = T.coricata(t) ? 'risale' : this.grande ? 'gigante' : T.c.u[i] < 1 && Math.max(...[-2, 0, 2].map(e => T.c.u[T.n0(t + e)])) < 1.6 ? 'fermi' : T.c.hoist[i] > .5 ? 'planata' : T.twa(t) < 66 ? 'bolina' : 'largo'; } return O;
  }
  // quando i due sono di nuovo a bordo
  su(t) { const T = this.T; let i = T.n0(t + .3); while (i < T.n - 1 && T.c.mode[i] === T.vela) i++; return this.R.da + i * PA; }
  // modo: 'regia' o una camera fissa. Le camere fisse tagliano solo quando si cambia bordo o si scuffia
  piano(modo = this.modo) {
    const k = modo + '|' + this.aspetto.toFixed(2); if (this.piani[k]) return this.piani[k]; const L = modo === 'regia' ? this.pezzi() : this.tratti(modo), O = []; let ult = null, pen = null;
    for (const q of L) { const C = this.idee(q, O.length, modo), P = C.map(c => this.prova(c, q, ult, pen)).filter(Boolean); P.sort((a, b) => b.voto - a.voto); const s = P[0] || this.prova(this.scorta(q), q, null, null, true); if (!s) continue; O.push(s); pen = ult; ult = s; } return this.piani[k] = O;
  }
  tratti(modo) { const { T, R } = this, O = []; let a = R.da, su = T.su(a), c = T.coricata(a); const max = modo === 'costa' ? 26 : 1e9; for (let i = 1; i <= T.n; i++) { const t = R.da + i * PA, s = i < T.n ? T.su(t) : su, k = i < T.n ? T.coricata(t) : c; if (i === T.n || ((s !== su && !k || k !== c) && t - a > 1.2) || t - a > max) { O.push({ da: a, a: Math.min(t, R.a), ruolo: k && c || c ? 'risale' : 'mano' }); a = t; su = s; c = k; } } return O; }
  scorta(q) { return { nome: 'giro', tipo: 'segue', az: 60, dist: 13, alt: 3, gaz: 5, lato: 1, set: 'tutta', fov: [30, 56] }; }

  // ---------- le idee: per ogni ruolo le camere che ci stanno bene ----------
  // segue: gira con la barca (az dalla prua, verso lato; gaz e gd: quanto gira e si avvicina al secondo). ferma: un punto del lago. bordo: attaccata alla barca (avanti, su, verso sopravvento), orizzonte dritto. occhi: dentro la testa di uno dei due
  idee(q, n, modo) {
    const { T, W } = this, tm = (q.da + q.a) / 2, su = T.su(tm), giu = -su, r = i => caso(n * 7.3 + i * 1.9), v = (a, b, i) => lerp(a, b, r(i)), S = (nome, az, dist, alt, lato, x = {}) => ({ nome, tipo: 'segue', az, dist, alt, lato, gaz: 0, gd: 0, set: 'tutta', fov: [28, 60], peso: 0, ...x }), B = (nome, da, a, fov, x = {}) => ({ nome, tipo: 'bordo', p: da, g: a, campo: fov, lato: su, peso: 0, ...x }), F = (nome, x, y, alt, o = {}) => ({ nome, tipo: 'ferma', x, y, alt, set: 'tutta', fov: [24, 64], peso: 0, ...o }), O = (chi, x = {}) => ({ nome: 'occhi', tipo: 'occhi', chi, peso: 0, ...x });
    const acqua = (lato, x) => S('acqua', v(46, 62, 1), v(7.6, 9, 2), .55, lato, { gaz: v(-5, 5, 3), fov: [36, 66], bagna: true, mosso: .30, ...x }), drone = (x) => S('drone', v(38, 78, 4), v(14, 17.5, 5), v(3.6, 6, 6), su, { gaz: v(-6, 6, 7), fov: [22, 46], mosso: .04, ...x }), passa = (lato, dist = 5.4) => { const t = lerp(q.da, q.a, v(.52, .68, 8)), i = T.i(t), d = fra(T.dir, i); return F('passa', fra(T.X, i) + Math.cos(d) * lato * dist, fra(T.Y, i) - Math.sin(d) * lato * dist, .6, { fov: [26, 74], bagna: true, mosso: .3 }); };
    const prua = T.c.hoist[T.n0(tm)] > .5 ? B('prua', [2.8, 1.12, 1.25], [-1, .98, .55], 42) : B('prua', [2.1, 1.12, 1.95], [-.6, 1, 1.05], 43), palo = B('palo', [4.6, .72, T.c.hoist[T.n0(tm)] > .5 ? 1.5 : .3], [-.4, 1.55, .25], 54, { bagna: true }), testa = B('albero', [-.9, 6.8, .5], [0, .3, .3], 60), sartia = B('sartia', [.95, 1.5, 2.95], [-.5, .95, 1.2], 44), barra = B('barra', [-3.3, 1.35, .9], [.2, 1.2, .5], 52), spalla = B('spalla', [-2.6, 1.6, 1.45], [1.2, 1.2, -.2], 58);
    if (modo === 'drone') return [S('drone', 58, 15, 4.6, su, { gaz: 0, fov: [24, 48], mosso: .04 })]; if (modo === 'acqua') return q.ruolo === 'risale' ? this.attorno(q, 7.5, .6) : [acqua(giu, { az: 54, dist: 8.2, gaz: 0 })]; if (modo === 'prua') return q.ruolo === 'risale' ? this.attorno(q, 6.5, .8) : [{ ...prua, peso: 9 }]; if (modo === 'giro') return [S('giro', 0, 12.5, 2.4, 1, { gaz: 9, fissa: true, fov: [30, 56] })]; if (modo === 'timoniere' || modo === 'prodiere') return [O(modo)];
    if (modo === 'costa') return this.coste(q, tm);
    switch (q.ruolo) {
      case 'cade': return this.cadute(q); case 'nuoto': return this.attorno(q, q.m && q.m.tipo === 'mare' ? 7 : 5.8, .6, 'gente'); case 'risale': return this.attorno(q, 8, 1.1);
      case 'prima': return [{ ...prua, peso: .5 }, { ...barra, peso: .25 }, O(r(9) < .5 ? 'timoniere' : 'prodiere', { peso: .2 }), acqua(su, { peso: .2 }), drone({ peso: .1 })];
      case 'albero': return [40, 75, 120].flatMap(az => [S('acqua', az, 11, 1, giu, { fissa: true, fov: [40, 64], mosso: .25 }), S('acqua', az, 11, 1, su, { fissa: true, fov: [40, 64], mosso: .25 })]);
      case 'salto': return [S('fianco', 82, 9.5, .55, giu, { bagna: true, fov: [40, 64], mosso: .3, peso: .4 }), S('fianco', 70, 9.5, .6, su, { bagna: true, fov: [40, 64], mosso: .3, peso: .45 }), passa(su), passa(giu), { ...palo, peso: .15 }];
      case 'veloce': return [acqua(giu, { peso: .5 }), acqua(su, { peso: .35 }), S('poppa', 170, 7.6, .75, su, { bagna: true, fov: [40, 62], mosso: .3, peso: .3 }), drone({ peso: .25 }), passa(giu), passa(su)];
      case 'manovra': return this.giri(q);
      case 'boa': return this.boe(q); case 'linea': return this.linee(q); case 'insieme': case 'altra': return this.due(q);
      case 'muro': case 'gigante': return this.montagne(q, tm, [prua, spalla, palo, O(r(9) < .5 ? 'timoniere' : 'prodiere')], q.ruolo === 'muro');
      case 'fermi': return [drone({ dist: 13, alt: 2.6 }), S('giro', 40, 9.5, 1.3, su, { gaz: 8, fov: [34, 58] }), { ...barra, peso: .1 }, { ...prua, peso: .25 }, S('alto', 140, 15, 13, giu, { fov: [28, 46], gaz: 5 })];
      case 'bolina': return [{ ...prua, peso: .35 }, { ...sartia, peso: .32 }, { ...barra, peso: .15 }, { ...testa, peso: .05 }, acqua(giu, { peso: .2 }), acqua(su, { az: v(30, 48, 1), peso: .3 }), passa(su), { ...passa(giu), peso: .15 }, drone({ peso: .25 }), S('davanti', v(4, 12, 1), 15, .9, su, { fov: [18, 40], mosso: .25, peso: .1 }), { ...palo, peso: .15 }, O(r(9) < .5 ? 'timoniere' : 'prodiere', { peso: -.05 }), S('alto', 150, 13, 16, giu, { fov: [28, 46], gaz: 4, peso: -.05 })];
      default: return [acqua(giu, { peso: .4 }), acqua(su, { az: v(60, 95, 1), dist: v(9, 11, 2), alt: 1.1, peso: .25 }), { ...prua, peso: .25 }, { ...palo, peso: .35 }, { ...spalla, peso: .1 }, { ...testa, peso: .1 }, { ...passa(giu), peso: .3 }, passa(su), drone({ peso: .3 }), S('poppa', v(158, 176, 1), 7.6, .75, su, { bagna: true, fov: [40, 62], mosso: .3, peso: .25 }), S('davanti', v(4, 14, 1), 17, 1, giu, { fov: [16, 38], mosso: .25, peso: .15 }), S('alto', 150, 13, 17, giu, { fov: [28, 46], gaz: 5 }), O(r(9) < .5 ? 'timoniere' : 'prodiere', { peso: -.05 })];
    }
  }
  // La scuffia: una camera bassa e ferma dove la barca andra' a coricarsi, dalla parte dove cade l'albero. La barca le arriva addosso
  cadute(q) { const { T } = this, t = q.m.t, i = T.i(t + (q.corto ? 0 : .8)), x = fra(T.X, i), y = fra(T.Y, i), p = this.R.posa(0, t, this.q).psi, L = Math.sign(this.q.phi) || 1; const M = (az, d, l, peso) => ({ nome: 'cade', tipo: 'ferma', x: x + Math.sin(p + l * az * D) * d, y: y + Math.cos(p + l * az * D) * d, alt: .62, set: 'tutta', fov: [38, 72], bagna: true, mosso: .28, spinta: .22, meta: [x, y], morbida: .32, peso }); return [M(38, 9.2, L, .5), M(56, 9.6, L, .5), M(74, 10, L, .35), M(118, 9.6, L, .35), M(140, 9.4, L, .4), M(50, 8.6, -L, 0), M(125, 8.6, -L, 0)]; }
  // attorno a una barca ferma o coricata: si provano otto parti, si tiene quella da cui si vedono le persone
  attorno(q, dist, alt, set = 'tutta') { const s = caso(q.da) < .5 ? 1 : -1; return [20, 65, 110, 155, 200, 245, 290, 335].map(az => ({ nome: 'attorno', tipo: 'segue', az, dist, alt, lato: 1, gaz: 4.5 * s, gd: -.06, fissa: true, set, fov: [30, 58], mosso: .22, peso: 0 })); }
  // virata: la barca viene addosso, gira davanti alla camera e se ne va dall'altra parte. La camera sta dove punta la prua a meta' giro
  giri(q) { const { T } = this, i = T.i(q.t), x = fra(T.X, i), y = fra(T.Y, i), w = T.c['w.twd'][T.n0(q.t)], d = q.virata ? w : w + Math.PI, M = (a, r, alt, peso) => ({ nome: 'giro', tipo: 'ferma', x: x + Math.sin(d + a) * r, y: y + Math.cos(d + a) * r, alt, set: 'tutta', fov: [26, 66], mosso: .22, bagna: alt < 1, peso }), su = T.su(q.da + .5); return [M(0, 11.5, 1.1, .35), M(.35, 11, .8, .3), M(-.35, 11, .8, .3), { nome: 'barra', tipo: 'bordo', p: [-3.35, 1.45, 0], g: [.4, 1.05, 0], campo: 62, lato: su, dritto: true, peso: .32 }, { nome: 'drone', tipo: 'segue', az: 0, dist: 15, alt: 6, lato: 1, gaz: 7, fissa: d, set: 'tutta', fov: [26, 50], mosso: .04, peso: .2 }]; }
  // la boa: camera a pelo d'acqua appena dietro la boa, con la boa da una parte dell'immagine
  boe(q) { const { T, R } = this, c = R.race, b = c ? (q.m.boa === 'bolina' ? c.windMark : c.leeMark) : null; if (!b) return this.idee({ ...q, ruolo: 'largo' }, 1, 'regia'); const i = T.i(q.m.t), dx = fra(T.X, i) - b[0], dy = fra(T.Y, i) - b[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, M = (r, s, alt, peso) => ({ nome: 'boa', tipo: 'ferma', x: b[0] - ux * r - uy * s, y: b[1] - uy * r + ux * s, alt, set: 'tutta', fov: [30, 72], mosso: .22, bagna: alt < 1, peso, boa: b }); return [M(3.6, 1.7, 1.15, .6), M(3.6, -1.7, 1.15, .6), M(1.2, 1.5, 1.9, .4), M(1.2, -1.5, 1.9, .4), { nome: 'alto', tipo: 'ferma', x: b[0] - ux * 13, y: b[1] - uy * 13, alt: 11, set: 'tutta', fov: [24, 50], mosso: .05, peso: .2 }]; }
  // partenza e arrivo: lungo la linea, dal comitato o dalla boa di partenza
  linee(q) { const { T, R } = this, c = R.race, out = q.m.tipo === 'via' ? [] : []; if (!c) return this.idee({ ...q, ruolo: 'largo' }, 1, 'regia'); const [px, py] = c.pin, [cx, cy] = c.com, i = T.i(q.m.t), x = fra(T.X, i), y = fra(T.Y, i), ux = c.up[0], uy = c.up[1]; for (const [a, b, n] of [[px, py, .3], [cx, cy, .35]]) { const l = Math.hypot(x - a, y - b) || 1, ex = (a - x) / l, ey = (b - y) / l; out.push({ nome: 'linea', tipo: 'ferma', x: a + ex * 3.2, y: b + ey * 3.2, alt: 3, set: 'tutta', fov: [14, 56], mosso: .2, peso: n }); } for (const s of [-1, 1]) out.push({ nome: 'linea', tipo: 'ferma', x: x + ux * 11 + c.rt[0] * s * 4, y: y + uy * 11 + c.rt[1] * s * 4, alt: 1, set: 'tutta', fov: [26, 64], bagna: true, mosso: .25, peso: .4 }); out.push({ nome: 'alto', tipo: 'segue', az: 160, dist: 16, alt: 15, lato: 1, gaz: 5, gd: 0, fissa: true, set: 'vicine', fov: [30, 58], mosso: .05, peso: q.m.tipo === 'via' ? .45 : .1 }); return out; }
  // due barche vicine: di traverso alla linea che le unisce, tutte e due dentro
  due(q) {
    const { T } = this, t = q.m.t, i = T.n0(t); let o = null, m = 1e9; for (const k of this.altri) { if (q.m.altra ? k.k !== q.m.altra : !k.c.vede[i]) continue; const d = Math.hypot(k.c.x[i] - T.c.x[i], k.c.y[i] - T.c.y[i]); if (d < m) { m = d; o = k; } } if (!o || m > 45) return this.idee({ ...q, ruolo: 'largo' }, 1, 'regia'); const x = (o.c.x[i] + T.c.x[i]) / 2, y = (o.c.y[i] + T.c.y[i]) / 2, a = Math.atan2(o.c.x[i] - T.c.x[i], o.c.y[i] - T.c.y[i]);
    return [90, -90, 60, -60, 120, -120].flatMap(az => [{ nome: 'insieme', tipo: 'segue', az, dist: 11 + m * .7, alt: 1.1, lato: 1, gaz: 0, fissa: a, meta: o.k, set: 'due', due: o.k, fov: [30, 66], mosso: .25, peso: .3 }, { nome: 'insieme', tipo: 'segue', az, dist: 13 + m * .8, alt: 7, lato: 1, gaz: 4, fissa: a, set: 'due', due: o.k, fov: [28, 60], mosso: .05, peso: .1 }]);
  }
  // onde piu' grandi della barca: dalla costa col teleobiettivo, come dal faro; da davanti con l'onda che si alza dietro; di lato alla cresta
  montagne(q, tm, bordo, muro) { const w = Math.atan2(this.W.dx, this.W.dy), H = this.alte, M = (nome, a, dist, alt, x) => ({ nome, tipo: 'segue', az: a, dist, alt, lato: 1, gaz: 0, gd: 0, fissa: w, set: 'onda', fov: [34, 68], mosso: .12, onda: true, peso: 0, ...x }); return [...this.coste(q, tm, muro ? .55 : .3), M('fronte', 14, 15 + H * .25, 1.6, { bagna: true, peso: .45 }), M('fronte', -14, 15 + H * .25, 1.6, { bagna: true, peso: .45 }), M('fronte', 38, 20 + H * .3, 2.4, { peso: .35 }), M('fronte', -38, 20 + H * .3, 2.4, { peso: .35 }), M('lato', 84, 22 + H * .5, 4 + H * .1, { peso: .3 }), M('lato', -84, 22 + H * .5, 4 + H * .1, { peso: .3 }), M('alto', 160, 22, 11, { peso: .05, set: 'tutta' }), ...bordo.map(b => ({ ...b, peso: muro ? -.1 : .12 }))]; }
  coste(q, tm, peso = 0) { const { T } = this, i = T.i(tm), x = fra(T.X, i), y = fra(T.Y, i), w = this.grande ? Math.atan2(this.W.dx, this.W.dy) : fra(T.dir, i), O = []; for (const az of [35, -35, 55, -55, 75, -75]) for (const d of [240, 340]) O.push({ nome: 'costa', tipo: 'ferma', x: x + Math.sin(w + az * D) * d, y: y + Math.cos(w + az * D) * d, alt: this.grande ? 18 + this.alte * .8 : 9, set: this.grande ? 'onda' : 'tutta', fov: this.grande ? [4.5, 14] : [2.2, 6], mosso: .035, tele: true, onda: this.grande, peso }); return O; }

  // ---------- da un'idea a un'inquadratura ----------
  // i punti che devono stare nell'immagine al tempo t. Torna quanti sono; stanno in this.pt
  punti(set, t, s) {
    const T = this.T, P = this.pt ||= Array.from({ length: 40 }, () => [0, 0, 0]), i = T.n0(t), q = this.R.posa(0, t, this.qp ||= {}); let n = 0; if (!q) return 0; const su = T.su(t), via = T.coricata(t), gen = !via && T.c.hoist[i] > .5, p = (a, h, l) => { punto(q, a, h, l, P[n++]); };
    if (set !== 'gente') { p(2.3, .45, 0); p(-2.35, .3, 0); if (!via) { const y = Math.abs(T.c.crewY[i]) + T.c.trap[i] * 1.5; p(-.5, 1.35, su * (y + .3)); } p(-.05, 6.5, 0); if (gen) { p(3.85, .5, 0); p(2.6, 3.4, -su * 2.4); p(.3, 1.5, -su * 2.5); } else p(.25 - 2.2 * Math.cos(T.c.boom[i]), 1.4, 2.2 * Math.sin(T.c.boom[i])); }
    if (via || set === 'gente') { const b = this.B; this.R.metti(0, t, b, null); for (const k of ['helm', 'crew']) { const o = this.persona(b, k); if (o) { P[n][0] = o[0]; P[n][1] = o[1]; P[n++][2] = o[2]; } } if (set === 'gente') { punto(q, .9, .3, 0, P[n++]); punto(q, -1.6, .3, 0, P[n++]); } }
    if (set === 'due' || set === 'vicine') { for (const o of this.altri) { if (set === 'due' ? o.k !== s.due : Math.hypot(o.c.x[i] - q.x, o.c.y[i] - q.y) > 26) continue; if (!o.c.vede[i] || n > 34) continue; const g = this.R.posa(o.k, t, this.qo ||= {}); if (!g) continue; punto(g, 2.3, .4, 0, P[n++]); punto(g, -2.3, .4, 0, P[n++]); if (set === 'due') punto(g, 0, 6.3, 0, P[n++]); } }
    if (set === 'onda') { const W = this.W, L = W.L0; for (const [d, l] of [[-.20, 0], [.12, 0]]) { const o = P[n++]; o[0] = q.x + W.dx * L * d; o[1] = q.y + W.dy * L * d; o[2] = W.at(o[0], o[1], t, this.w ||= {}).h; } } return n;
  }
  // dove sta una persona: in acqua lontano (corpi.js), in acqua vicino alla barca, o a bordo
  persona(b, k) { const u = b.uomo?.[k]; if (u && Number.isFinite(u.x)) return [u.x, u.y, this.W.at(u.x, u.y, b.t, this.w ||= {}).h + .1]; const m = b.mob?.[k]; if (!m) return null; let f, s; if (m.st === 'cade') { const e = clamp(m.t / (m.d || .7), 0, 1); f = lerp(m.a[0], m.b[0], e); s = lerp(m.a[1], m.b[1], e); } else if (m.path && (m.st === 'nuota' || m.st === 'tiene')) { let l = m.st === 'tiene' ? 1e9 : m.s, i = 1; for (; i < m.path.length - 1; i++) { const g = Math.hypot(m.path[i][0] - m.path[i - 1][0], m.path[i][1] - m.path[i - 1][1]); if (l <= g) break; l -= g; } const a = m.path[i - 1], z = m.path[i], g = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, e = clamp(l / g, 0, 1); f = lerp(a[0], z[0], e); s = lerp(a[1], z[1], e); } else { f = k === 'helm' ? -1 : -.2; s = 0; const o = punto(b, f, .9, 0); return o; } const c = Math.cos(b.psi), n = Math.sin(b.psi); return [b.x + n * f + c * s, b.y + c * f - n * s, b.wave.h + .15]; }
  // quota dell'acqua per una telecamera: sulle onde lunghe ci sta sopra come una barca appoggio, su quelle corte resta alla stessa altezza, sopra le creste
  acqua(x, y, t, lunga) { const w = this.w ||= {}; if (!lunga) return Math.min(.75, this.alte * .5); let s = 0; for (const [d, p] of [[-.9, .2], [-.45, .2], [0, .2], [.45, .2], [.9, .2]]) s += this.W.at(x, y, t + d, w).h * p; return s; }
  prova(c, q, ult, pen, comunque) {
    const { T, R } = this, da = Math.max(R.da, q.da - .8), a = Math.min(R.a, q.a + 1.2), i0 = Math.floor(T.i(da)), n = Math.max(2, Math.ceil((a - da) / PA) + 1), s = { ...c, da: q.da, a: q.a, t0: T.da + i0 * PA, ruolo: q.ruolo, numero: ++this.numero }, tm = (q.da + q.a) / 2; let voto = (c.peso || 0) - (ult && ult.nome === c.nome ? .75 : 0) - (pen && pen.nome === c.nome ? .3 : 0);
    if (c.tipo === 'occhi') { if (T.coricata(tm) && q.ruolo !== 'mano' && q.ruolo !== 'risale') return null; s.voto = voto; return s; }
    if (c.tipo === 'bordo') { // attaccata alla barca: solo finche' sta in piedi
      let m = 0; for (let t = q.da; t < q.a; t += .25) { const i = T.n0(t); if (T.coricata(t)) return comunque ? s : null; const f = Math.abs(T.c.phi[i]) / D; m = Math.max(m, f); } if (m > (q.ruolo === 'prima' ? 52 : 40) && !this.grande && !comunque) return null; if (this.manovre(q.da + .4, q.a - .4) && !c.dritto && q.ruolo !== 'mano') return null; s.voto = voto + .05 - this.contro(s, tm) * .12; return s; }
    const X = s.X = new Float32Array(n), Y = s.Y = new Float32Array(n), Z = s.Z = new Float32Array(n), dir0 = typeof c.fissa === 'number' ? c.fissa : fra(T.dir, T.i(tm)), big = this.grande;
    for (let i = 0; i < n; i++) {
      const t = s.t0 + i * PA, j = T.i(t); let x, y; if (c.tipo === 'segue') { const g = c.lato * (c.az + c.gaz * (t - tm)) * D + (c.fissa !== undefined && c.fissa !== false ? dir0 : fra(T.dir, j)), r = c.dist + (c.gd || 0) * (t - q.da); let bx = fra(T.X, j), by = fra(T.Y, j); if (c.set === 'gente' || c.set === 'due') { const m = this.centro(c, t); if (m) { bx = m[0]; by = m[1]; } } x = bx + Math.sin(g) * r; y = by + Math.cos(g) * r; } else { x = c.x; y = c.y; if (c.spinta) { const r = c.spinta * Math.max(0, t - q.da), l = Math.hypot(c.meta[0] - x, c.meta[1] - y) || 1; x += (c.meta[0] - x) / l * r; y += (c.meta[1] - y) / l * r; } }
      X[i] = x; Y[i] = y; const w = c.tele ? 0 : this.acqua(x, y, t, big); Z[i] = c.tele ? Math.max(c.alt, height(x, y) + 9) : big && c.alt > 2.5 && !c.onda ? Math.max(w + 1.5, fra(T.H, j) + c.alt) : w + c.alt; }
    if (c.set === 'gente' || c.set === 'due') { s.X = liscia(X, .7); s.Y = liscia(Y, .7); } if (big && !c.tele) s.Z = liscia(Z, .5);
    this.mira(s, n); const v = this.giudica(s, q, ult); if (v === null && !comunque) return null; s.voto = voto + (v || 0); return s;
  }
  // il centro di quello che si guarda, quando non e' la barca
  centro(c, t) { const n = this.punti(c.set, t, c), P = this.pt; if (!n) return null; let x = 0, y = 0, m = 0; for (let i = 0; i < n; i++) { x += P[i][0]; y += P[i][1]; m++; } return [x / m, y / m]; }
  // punto guardato e campo: tutto dentro, col respiro giusto, un po' d'aria davanti
  mira(s, n) {
    const { T } = this, A = this.aspetto, dx = new Float32Array(n), dy = new Float32Array(n), dz = new Float32Array(n), C = new Float32Array(n), vert = A < 1; for (let i = 0; i < n; i++) {
      const t = s.t0 + i * PA, j = T.i(t), m = this.punti(s.set, t, s), P = this.pt, X = s.X[i], Y = s.Y[i], Z = s.Z[i], bx = fra(T.x, j), by = fra(T.y, j), bz = fra(T.h, j); let cx = bx - X, cy = by - Y, cz = bz + 1.6 - Z, r = Math.hypot(cx, cy, cz) || 1, yaw = Math.atan2(cx, cy), pit = Math.asin(clamp(cz / r, -1, 1)), H = 0, V = 0;
      for (let g = 0; g < 2; g++) { let a0 = 9, a1 = -9, e0 = 9, e1 = -9; const sy = Math.sin(yaw), ky = Math.cos(yaw), sp = Math.sin(pit), kp = Math.cos(pit); for (let k = 0; k < m; k++) { const px = P[k][0] - X, py = P[k][1] - Y, pz = P[k][2] - Z, av = (px * sy + py * ky) * kp + pz * sp; if (av < .4) continue; const h = (px * ky - py * sy) / av, u = (pz * kp - (px * sy + py * ky) * sp) / av; if (h < a0) a0 = h; if (h > a1) a1 = h; if (u < e0) e0 = u; if (u > e1) e1 = u; } if (a0 > a1) { H = V = .5; break; } yaw += Math.atan((a0 + a1) / 2); pit += Math.atan((e0 + e1) / 2); H = (a1 - a0) / 2; V = (e1 - e0) / 2; }
      const ry = Math.sin(fra(T.dir, j) - yaw), aria = s.set === 'tutta' && !T.coricata(t) ? .10 * ry * smooth(1, 4, T.c.u[T.n0(t)]) : 0; yaw += Math.atan(aria * Math.max(H, V * A)); // un po' di spazio davanti alla prua
      const q = r * Math.cos(pit); dx[i] = X + Math.sin(yaw) * q - bx; dy[i] = Y + Math.cos(yaw) * q - by; dz[i] = Z + Math.sin(pit) * r - bz; C[i] = Math.max(V / (vert ? .80 : .84), H / ((vert ? .86 : .80) * A)); }
    const k = s.morbida || .6; s.dx = liscia(dx, k); s.dy = liscia(dy, k); s.dz = liscia(dz, k); const [f0, f1] = s.fov, lim = s.tele ? 0 : vert ? 8 : 0, F = liscia(massimo([...C], 3), k).map(c => clamp(2 * Math.atan(c) / D, f0, f1 + lim)); s.F = Float32Array.from(F);
  }
  // ci si vede bene? null: no
  giudica(s, q, ult) {
    const { T, W, R } = this, w = this.w ||= {}; let v = 0, n = 0, piccola = 0, fuori = 0, coperta = 0; const tele = s.tele, passo = Math.max(.35, (q.a - q.da) / 9);
    for (let t = q.da + .05; t <= q.a; t += passo) {
      const c = this.leggi(s, t), [X, Y, Z, x, y, z, fov] = c; n++; if (!tele && Z < W.at(X, Y, t, w).h + .32) return null; const terra = height(X, Y); if (terra > 0 && !tele) return null; if (tele && Z < terra + 5) return null;
      const m = this.punti(s.set === 'onda' ? 'tutta' : s.set, t, s), P = this.pt, yaw = Math.atan2(x - X, y - Y), pit = Math.atan2(z - Z, Math.hypot(x - X, y - Y)), sy = Math.sin(yaw), ky = Math.cos(yaw), sp = Math.sin(pit), kp = Math.cos(pit), th = Math.tan(fov * D / 2), tw = th * this.aspetto; let a0 = 9, a1 = -9, e0 = 9, e1 = -9, dentro = 0, vic = 1e9; for (let k = 0; k < m; k++) { const px = P[k][0] - X, py = P[k][1] - Y, pz = P[k][2] - Z, av = (px * sy + py * ky) * kp + pz * sp, h = (px * ky - py * sy) / av / tw, u = (pz * kp - (px * sy + py * ky) * sp) / av / th; vic = Math.min(vic, Math.hypot(px, py, pz)); if (av > .3 && Math.abs(h) < 1.02 && Math.abs(u) < 1.02) dentro++; if (av > .3) { a0 = Math.min(a0, h); a1 = Math.max(a1, h); e0 = Math.min(e0, u); e1 = Math.max(e1, u); } } if (vic < 2) return null; fuori += 1 - dentro / m; const grande = Math.max((a1 - a0) / 2, (e1 - e0) / 2); piccola += Math.max(0, (s.set === 'onda' ? .20 : .5) - grande);
      // l'acqua davanti
      const p = R.posa(0, t, this.qg ||= {}), hb = p.heave; for (const [h, peso] of [[.7, .6], [3, .4]]) { const bx = p.x, by = p.y, bz = hb + h; let blocca = false; for (let e = .08; e < .95; e += tele ? .06 : .12) { const ex = lerp(X, bx, e), ey = lerp(Y, by, e), ez = lerp(Z, bz, e); if (W.at(ex, ey, t, w).h > ez - .05) { blocca = true; break; } if (tele && height(ex, ey) > ez) { blocca = true; break; } } if (blocca) coperta += peso; }
      if (s.set === 'gente' && this.muroScafo(p, X, Y, Z, P, m)) coperta += .5;
      for (const o of this.altri) { const i = T.n0(t); if (!o.c.vede[i]) continue; const d = Math.hypot(o.c.x[i] - X, o.c.y[i] - Y); if (d < 4.2 && Z < 8) return null; if (s.due !== o.k) { const l = Math.hypot(p.x - X, p.y - Y); if (d < l - 3) { const g = Math.abs(wrap(Math.atan2(o.c.x[i] - X, o.c.y[i] - Y) - yaw)); if (g < Math.atan(3 / d)) coperta += .4; } } } }
    if (fuori / n > .30 || coperta / n > .45) return null; v -= 1.6 * fuori / n + 1.5 * coperta / n + 1.4 * piccola / n; const tm = (q.da + q.a) / 2, c = this.leggi(s, tm), yaw = Math.atan2(c[3] - c[0], c[4] - c[1]); v -= .20 * Math.cos(yaw - SOLE) + (Math.cos(yaw - SOLE) > .93 ? .15 : 0); // il sole alle spalle o di lato: colori, montagne verdi; contro sole l'acqua brilla ma la barca e' scura
    if (s.set === 'tutta' && !T.coricata(tm)) { const az = wrap(yaw + Math.PI - fra(T.dir, T.i(tm))) * T.su(tm) / D; if (az > 12 && az < 125) v += .16; } // da sopravvento si vedono i due
    if (ult?.yaw !== undefined && Math.abs(wrap(ult.yaw - yaw)) < 28 * D) v -= .25; s.yaw = yaw; return v;
  }
  // lo scafo coricato fra la camera e chi nuota
  muroScafo(p, X, Y, Z, P, m) { const s = Math.sin(p.psi), c = Math.cos(p.psi), ax = p.x - s * 2.2, ay = p.y - c * 2.2, bx = p.x + s * 2.2, by = p.y + c * 2.2; let n = 0; for (let k = 0; k < m - 2; k++) { const [qx, qy] = P[k], d = (qx - X) * (by - ay) - (qy - Y) * (bx - ax); if (Math.abs(d) < 1e-6) continue; const u = ((ax - X) * (by - ay) - (ay - Y) * (bx - ax)) / d, v = ((ax - X) * (qy - Y) - (ay - Y) * (qx - X)) / d; if (u > .02 && u < .92 && v > 0 && v < 1) n++; } return n > 0; }
  contro(s, t) { return Math.cos(fra(this.T.dir, this.T.i(t)) + Math.PI - SOLE); }
  manovre(a, b) { for (let t = a; t < b; t += .3) if (this.T.su(t) !== this.T.su(t + .3)) return true; return false; }
  // telecamera, punto guardato e campo di un'inquadratura preparata
  leggi(s, t) { const i = (t - s.t0) / PA, j = this.T.i(t), o = this.o ||= []; o[0] = fra(s.X, i); o[1] = fra(s.Y, i); o[2] = fra(s.Z, i); o[3] = fra(this.T.x, j) + fra(s.dx, i); o[4] = fra(this.T.y, j) + fra(s.dy, i); o[5] = fra(this.T.h, j) + fra(s.dz, i); o[6] = fra(s.F, i); return o; }

  // ---------- a ogni fotogramma ----------
  scena(t) { const P = this.piano(); let s = P[0]; for (const q of P) { if (q.da > t + 1e-6) break; s = q; } return s; }
  scegli(m) { this.modo = m; this.taglio(); }
  taglio() { this.ora = null; }
  // per uscire: una camera qualsiasi, vicina
  fissa(t) { this.modo = 'drone'; this.ora = null; }
  // si e' cominciato a trascinare: da qui la telecamera gira attorno alla barca come nel gioco, partendo da dov'era
  prendi(b) { const c = this.G.cam.position, dx = c.x - b.x, dy = -c.z - b.y, dz = c.y - (b.heave + 1.6), r = Math.hypot(dx, dy, dz); this.libera = { az: wrap(Math.atan2(dx, dy) - fra(this.T.dir, this.T.i(b.t))), el: Math.asin(clamp(dz / r, -1, 1)), r: clamp(r, 5, 60), vaz: 0, vel: 0 }; this.modo = 'libera'; this.ora = null; }
  muovi(dx, dy, zoom) { const l = this.libera; l.az += dx * .006; l.el = clamp(l.el + dy * .004, -.05, 1.35); l.r = clamp(l.r * (1 + zoom), 4.5, 120); }
  camera(t, dt, b) {
    const G = this.G, cam = G.cam, L = G.input().look, z = G.input().zoom; G.input().zoom = 0; this.aspetto = cam.aspect;
    const mano = Math.abs(L.x) + Math.abs(L.y) > 2 || z; if (this.modo === 'libera') { this.muovi(L.x, L.y, z); L.x = L.y = 0; this.gira(t, b); return; }
    const s = this.scena(t); if (!s) return; if (s !== this.ora) { this.ora = s; G.gocce.svuota(); G.C.init = false; G.fp = s.tipo === 'occhi'; if (G.fp) { this.P.finta.role = s.chi; G.prua = false; } } // un taglio
    this.bagna = !!s.bagna; if (s.tipo === 'occhi') { G.fp = true; return; } if (mano) { L.x = L.y = 0; this.prendi(b); this.P.stato(); this.gira(t, b); return; } L.x = L.y = 0;
    if (s.tipo === 'bordo') { this.bordo(s, t, b, cam); return; } const [X, Y, Z, x, y, zz, fov] = this.leggi(s, t); this.metti(cam, X, Y, Math.max(Z, this.W.at(X, Y, t, this.w ||= {}).h + .30), x, y, zz, fov, s.mosso || 0, t, s.tele ? 3 : .25);
  }
  gira(t, b) { const { G, T, libera: l } = this, i = T.i(t), a = fra(T.dir, i) + l.az, ce = Math.cos(l.el), x = fra(T.X, i), y = fra(T.Y, i), h = fra(T.H, i) + (T.coricata(t) ? .6 : 1.7), X = x + Math.sin(a) * ce * l.r, Y = y + Math.cos(a) * ce * l.r; this.bagna = false; this.metti(G.cam, X, Y, Math.max(h + Math.sin(l.el) * l.r, this.W.at(X, Y, t, this.w ||= {}).h + .5), x, y, h, 48, 0, t, .1); }
  metti(cam, X, Y, Z, x, y, z, fov, mosso, t, near) { cam.near = near; cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(X, Z, -Y); cam.up.set(0, 1, 0); cam.lookAt(x, z, -y); if (mosso) { const k = mosso * D * Math.min(1, fov / 45 + .15); cam.rotateY(k * (.6 * Math.sin(t * 2.3 + 1) + .4 * Math.sin(t * 5.1 + 2.2) + .22 * Math.sin(t * 9.7))); cam.rotateX(k * (.6 * Math.sin(t * 2.9 + .4) + .4 * Math.sin(t * 6.3 + 1.1) + .22 * Math.sin(t * 11.3 + 2))); } }
  // attaccata alla barca: la segue, ma tiene l'orizzonte dritto e smorza i colpi
  bordo(s, t, b, cam) { const l = s.lato, q = this.q, T = this.T, k = [0, 0, 0], g = [0, 0, 0]; q.x = b.x; q.y = b.y; q.heave = b.heave; q.psi = b.psi; q.phi = b.phi * .9; q.pitch = b.pitch * .8; punto(q, s.p[0], s.p[1], s.p[2] * l, k); q.phi = b.phi * .55; punto(q, s.g[0], s.g[1], s.g[2] * l, g); const w = this.W.at(k[0], k[1], t, this.w ||= {}).h + .28; this.metti(cam, k[0], k[1], Math.max(k[2], w), g[0], g[1], g[2], s.campo + (this.aspetto < 1 ? 16 : 0), .05, t, .06); }
}
