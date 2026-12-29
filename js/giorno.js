// La regata del giorno: per un giorno intero stesso vento, stesse onde e stesso percorso per tutti, una barca sola contro il tempo. Qui i conti, senza grafica e senza rete: le condizioni (dalla data), il tempo al millesimo, il pacco dei comandi, il controllo, la classifica.
// Lo stesso file gira nella pagina e nel servizio (server/). Chi arriva manda i comandi, non il tempo: il servizio rifa' la regata passo per passo con le stesse regole, e il tempo che vale e' quello che trova lui. Un tempo inventato non esiste.
import { Session, HELP } from './session.js';
import { Registro } from './registro.js';
import { DT } from './physics.js';
import { condizioni, giornoBuono } from './giorni.js';
import { aspettoPulito } from './aspetto.js';
export * from './giorni.js';

export const CLASSI = ['timoniere', 'prodiere', 'due'];
export const MASSIMO = 12 * 60; // secondi dal via: oltre, la regata del giorno e' finita (tempo limite). Serve anche al servizio, che rifa' tutto
const CONTO = 30, POCO = 10; // secondi prima del via; con meno comandi di cosi' la barca l'ha portata il computer

// ---------- la partita ----------
export const classe = s => (s.due ? 'due' : s.role);
const CHIAVI = new Set(['scotta', 'peso', 'aft', 'jib', 'out', 'vang', 'cun', 'der', 'pass', 'trap', 'hoist', 'gatto', 'right', 'farf']), LATO = { sx: 'dx', dx: 'sx' };
// delle scelte di chi gioca valgono solo queste: ruolo, chi tiene la randa, aiuti, comandi dati al computer, e com'e' vestita la barca, che resta sul nastro del fantasma e non cambia niente di quello che fa. Vento, percorso, compagno e danni sono uguali per tutti. Tutto cio' che non si riconosce si butta
export function scelte(o = {}) {
  const due = !!(o.due || o.umani?.timoniere && o.umani?.prodiere), chi = o.duo?.chi?.timoniere, s = { due, role: !due && o.role === 'prodiere' ? 'prodiere' : 'timoniere', holder: o.holder === 'helm' ? 'helm' : 'crew', help: Object.hasOwn(HELP, o.help || '') ? o.help : 'normale', consigli: !!o.consigli, remind: o.remind === false ? false : null, tocco: !!o.tocco, auto: {} };
  for (const k in o.auto || {}) if (o.auto[k] && (CHIAVI.has(k) || /^(scotta|peso|aft):(timoniere|prodiere)$/.test(k))) s.auto[k] = true; if (due) s.duo = { chi: { timoniere: LATO[chi] ? chi : 'dx', prodiere: LATO[chi] || 'sx' } }; const a = aspettoPulito(o.aspetto); if (a) s.aspetto = a; return s;
}
export function opzioni(giorno, s) { const c = condizioni(giorno); return { mode: 'regata', role: s.role, holder: s.holder, help: s.help, mate: 'buono', rival: null, laps: c.laps, len: c.len, wind: { ...c.wind }, seed: c.seed, count: CONTO, danni: true, remind: s.due ? false : s.remind, consigli: s.consigli, auto: { ...s.auto }, ...(s.aspetto ? { aspetto: s.aspetto } : null), ...(s.due ? { umani: { timoniere: true, prodiere: true }, duo: { chi: { ...s.duo.chi } } } : {}) }; }
export function partita(giorno, s, altro = {}) { const era = Session.tocco; Session.tocco = s.tocco; try { const S = new Session({ ...opzioni(giorno, s), ...altro }); S.giorno = new Prova(S, giorno, s); return S; } finally { Session.tocco = era; } }

// Il tempo si legge quando la prua passa la linea, fra un passo di fisica e l'altro: l'arbitro della partita guarda dieci volte al secondo, qui serve il millesimo.
export class Prova {
  constructor(S, giorno, s) { this.S = S; this.giorno = giorno; this.s = s; this.classe = classe(s); this.t = null; this.a = null; this.c = 0; this.scaduta = false; const passo = S.step; S.step = (dt, i) => { passo.call(S, dt, i); this.passo(dt); }; }
  passo(dt) { const S = this.S, b = S.b, [a] = S.race.ar(b.x, b.y); if (this.a !== null && this.a < 0 && a >= 0) this.c = S.clock - dt * a / (a - this.a); this.a = a; if (this.t !== null) return; if (S.me.done) this.t = Math.round(this.c * 1000) / 1000; else if (S.clock > MASSIMO && !S.over) { this.scaduta = true; S.over = { late: true, giorno: true, time: null, caps: S.stats.caps }; } }
}
// cursori, levette e mouse danno numeri con quindici cifre, diversi a ogni fotogramma: qui bastano due cifre e mezzo, e il pacco pesa dieci volte meno. Si arrotonda prima di dare i comandi alla barca, cosi' quello che si registra e' quello che lei ha sentito
export function tondi(i) { for (const k in i) { const v = i[k]; if (v && typeof v === 'object') tondi(v); else if (typeof v === 'number' && v % 1) i[k] = k === 'sheetD' ? Math.round(v * 2e3) / 2e3 : Math.round(v * 200) / 200; } return i; }

// ---------- il pacco ----------
// quello che serve per rifarla: giorno, scelte, e i comandi come li tiene il registro (js/registro.js): quando cambia un tasto, e i gesti
export const GESTI = new Set(['pesoKey', 'tecKey', 'farfKey', 'pass', 'trapKey', 'hoistKey', 'turnKey', 'righting', 'allAuto', 'consigliKey', 'gattoKey', 'touch', 'duo.azione', 'dati.cambia']);
export function pacco(R, S) { const M = R.com, G = S.giorno; return { v: 1, giorno: G.giorno, s: G.s, t: G.t, n: M.n, L: Array.from(M.L.subarray(0, M.k)), g: M.gesti }; }
const piatto = v => v === null || typeof v === 'boolean' || typeof v === 'number' && Number.isFinite(v) || typeof v === 'string' && v.length < 16;
// un pacco arriva da fuori: si guarda tutto prima di usarlo. Torna null se non sta in piedi
export function apri(p) {
  if (!p || p.v !== 1 || !giornoBuono(p.giorno) || !Number.isInteger(p.n) || p.n < CONTO / DT || p.n > (MASSIMO + CONTO + 20) / DT || !Array.isArray(p.L) || p.L.length % 2 || p.L.length > 1e6 || !Array.isArray(p.g) || p.g.length > 5000) return null;
  let da = 0; for (let i = 0; i < p.L.length; i += 2) { const k = p.L[i], v = p.L[i + 1]; if (!Number.isInteger(k) || k < 0 || typeof v !== 'number' || !(Math.abs(v) <= 1.5 || v === 99)) return null; const n = Math.floor(k / 64); if (n < da || n >= p.n) return null; da = n; }
  da = 0; for (const g of p.g) { if (!Array.isArray(g) || !Number.isInteger(g[0]) || g[0] < da || !GESTI.has(g[1]) || g.length > 5 || !g.slice(2).every(piatto)) return null; da = g[0]; }
  return { giorno: p.giorno, s: scelte(p.s), n: p.n, L: p.L, g: p.g, t: Number.isFinite(p.t) ? p.t : null };
}
// La regata rifatta dai comandi. nastro: anche la registrazione della barca, per il fantasma
export async function rifai(p, nastro = true) {
  const S = partita(p.giorno, p.s), N = nastro ? new Registro({ minuti: (MASSIMO + CONTO) / 60 }) : null, R = new Registro(), G = S.giorno; N?.nuovo(S); R.com = { n: p.n, k: p.L.length, L: Float64Array.from(p.L), gesti: p.g }; R.rigioca(() => S, () => G.t === null && !S.over); N?.chiudi(); N?.stacca();
  let mosse = 0; for (let i = 0; i < p.L.length; i += 2) if (p.L[i] / 64 > CONTO / DT) mosse++; for (const g of p.g) if (g[0] > CONTO / DT) mosse++;
  return { t: G.t, classe: G.classe, fermo: G.t !== null && mosse < POCO, caps: S.stats.caps, nastro: N && G.t !== null ? await N.scrivi({ barche: [0], comandi: false }) : null };
}
export async function strizza(p) { const t = new TextEncoder().encode(JSON.stringify(p)); return globalThis.CompressionStream ? new Uint8Array(await new Response(new Blob([t]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()) : t; }
export async function allarga(u, max = 2e7) { // compresso o no: un testo comincia con una graffa. Chi manda un file che si gonfia all'infinito viene fermato
  if (u[0] === 123) return JSON.parse(new TextDecoder().decode(u)); const L = []; let n = 0; const r = new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > max) { r.cancel(); throw new Error('troppo grande'); } L.push(value); } return JSON.parse(await new Blob(L).text());
}

// ---------- la classifica di un giorno ----------
// Tre: timoniere, prodiere, in due. Una riga a persona, la sua migliore. A parita' di millesimo sta davanti chi l'ha fatto prima
const TANTI = 2000;
export class Classifica {
  constructor(v) { this.v = v || {}; for (const c of CLASSI) this.v[c] ||= []; }
  sua(c, chi) { return this.v[c].find(r => r[1] === chi) || null; } // [tempo, chi, nome, quando]
  prendi(c, chi, nome, t, ora) {
    const L = this.v[c], v = this.sua(c, chi), primo = L[0]; if (v) { v[2] = nome; if (t >= v[0]) return { posto: L.indexOf(v) + 1, meglio: false, primo: false }; L.splice(L.indexOf(v), 1); }
    let i = 0; while (i < L.length && L[i][0] <= t) i++; L.splice(i, 0, [t, chi, nome, ora]); if (L.length > TANTI) L.pop(); return { posto: i + 1, meglio: true, primo: !i && L[0] !== primo };
  }
  // i primi, e chi guarda se sta piu' giu'. chi non esce mai di qui
  righe(c, chi, quanti = 5) { const L = this.v[c], i = L.findIndex(r => r[1] === chi), R = ([t, q, nome], k) => ({ posto: k + 1, nome, t, ...(q === chi ? { io: true } : {}) }), o = L.slice(0, quanti).map(R); if (i >= quanti) o.push(R(L[i], i)); return { di: L.length, righe: o }; }
}

// ---------- il fantasma ----------
// quanto si e' avanti o indietro in secondi: a che ora il fantasma era dove sono io adesso, contando la strada fatta lungo il percorso
export class Passo {
  constructor(strada, da, a, ogni = .2) { this.da = da; this.ogni = ogni; const n = Math.max(2, Math.ceil((a - da) / ogni) + 1); this.s = new Float64Array(n); let m = -1e9; for (let i = 0; i < n; i++) { const v = strada(Math.min(a, da + i * ogni)); m = v > m ? v : m; this.s[i] = m; } }
  // quando era arrivato fin qui: null se non ci e' mai passato
  quando(s) { const L = this.s; if (!(s >= L[0]) || s > L[L.length - 1]) return null; let a = 0, b = L.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (L[m] < s) a = m; else b = m; } const d = L[b] - L[a]; return this.da + (a + (d > 0 ? (s - L[a]) / d : 0)) * this.ogni; }
}
