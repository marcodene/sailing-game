// La carriera: cinque campionati, dal circolo di Torbole al Mondiale. Qui le regole e basta: chi c'e', che vento fa e su che percorso, i punti, chi sale, chi e' il rivale, che cosa si mette da parte. Niente pagina e niente orologio: si prova con node (test/carriera.test.mjs). A schermo: js/carrieraui.js
// Una carriera per barca e per modo di giocare (da soli, in due): quattro, mai di piu'. Tutto quello che si puo' ricavare si ricava, e si scrive solo il resto: l'ordine d'arrivo di ogni prova, e per i campionati gia' chiusi quello che ne resta.
import { classifica, SCARTI } from './punti.js';
import { PERSONE } from './personaggi.js';

// prove: quante; giorni: quante prove al giorno, che lo stesso giorno il vento e' quello, piu' o meno; vento: nodi medi, il giorno piu' calmo e il piu' forte; fascia: gli stessi per una barca che col mare di quel posto ne regge meno; altri: chi si iscrive, i primi di piu' (sul telefono ne bastano meno); forza: il livello degli avversari, 0 principiante, 1 buono, 2 esperto, sotto zero chi ha cominciato quest'anno (js/personaggi.js)
// titolo: come si chiama chi lo vince. sale: fino a che posto si apre il campionato dopo. pubblico: quanta gente guarda (js/pubblico.js). finale: per quali barche le ultime prove, quelle dell'ultimo giorno, sono la finale: piu' corte, non si scartano, e i punti di prima contano meno (js/punti.js). I numeri veri e da dove vengono: docs/FONTI.md; quanto e' difficile ognuno: test/carriera_tara.mjs
export const CAMPIONATI = [
  { id: 'circolo', breve: 'Circolo', nome: 'Circolo di Torbole', titolo: 'Campione del circolo', giorni: [3], vento: [7, 12], percorsi: ['bastone'], luogo: 'garda', altri: ['greta', 'elia', 'tommaso', 'bianca', 'matteo'], forza: -.7, sale: 3, pubblico: 1 },
  { id: 'zonale', breve: 'Zonale', nome: 'Campionato Zonale', titolo: 'Campione zonale', giorni: [2, 2], vento: [8, 15], percorsi: ['bastone'], luogo: 'garda', altri: ['greta', 'tommaso', 'bianca', 'sofie', 'matteo', 'luca'], forza: .2, sale: 3, pubblico: 1 },
  { id: 'italiano', breve: 'Italiano', nome: 'Campionato Italiano', titolo: 'Campione italiano', giorni: [2, 2, 1], vento: [10, 18], percorsi: ['bastone', 'trapezio'], luogo: 'garda', altri: ['greta', 'tommaso', 'bianca', 'jonas', 'luca', 'matteo', 'nina', 'elia'], forza: .8, sale: 3, pubblico: 2 },
  { id: 'europeo', breve: 'Europeo', nome: 'Campionato Europeo', titolo: 'Campione europeo', giorni: [2, 2, 2], vento: [8, 18], fascia: { '49er': [8, 14] }, percorsi: ['bastone', 'trapezio'], luogo: 'nazare', altri: ['jonas', 'freya', 'greta', 'nina', 'luca', 'sofie', 'tommaso', 'matteo', 'bianca'], forza: 1.3, sale: 5, pubblico: 2 },
  { id: 'mondiale', breve: 'Mondiale', nome: 'Campionato del Mondo', titolo: 'Campione del mondo', giorni: [2, 2, 2, 2], vento: [12, 19], fascia: { '49er': [11, 16] }, percorsi: ['bastone', 'trapezio'], luogo: 'sanfrancisco', altri: ['jonas', 'freya', 'greta', 'nina', 'luca', 'sofie', 'tommaso', 'matteo', 'bianca', 'elia'], forza: 1.8, sale: 0, pubblico: 3, finale: ['49er'] },
];
// Quali posti e quali percorsi il gioco sa gia' fare. Un campionato che ne vuole uno che manca si corre intanto sul Garda, a bastone, coi suoi venti di sempre, e a schermo c'e' scritto quello che si corre davvero; quando arriva basta aggiungerlo qui, e chi e' a meta' continua li'
export const CI_SONO = { luoghi: ['garda', 'sanfrancisco', 'nazare'], percorsi: ['bastone', 'trapezio'] };
export const quante = k => CAMPIONATI[k].giorni.reduce((a, b) => a + b, 0), CHIAVI = ['29er:solo', '29er:due', '49er:solo', '49er:due'], DIVISO = 2.25;
// dopo quante prove comincia la finale, 0 se non c'e'
export const finale = (k, barca) => (CAMPIONATI[k].finale?.includes(barca) ? quante(k) - CAMPIONATI[k].giorni.at(-1) : 0);
const TELEFONO = [4, 4, 5, 6, 7]; // quanti avversari su uno schermo a tocco: il processore e' piu' piccolo
// Fino a che vento si corre: la classe 29er non parte sopra i 25 nodi di media o i 30 di raffica, 22 col mare grosso (docs/FONTI.md). Qui si resta sotto
export const MASSIMO = 25, RAFFICA = 30;

// numeri a caso sempre uguali per lo stesso seme
export const dado = seme => { let a = seme >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const mischia = (...L) => L.reduce((h, x) => Math.imul(h ^ (x + 0x9E3779B9 + (h << 6) + (h >>> 2)), 0x5BD1E995) >>> 0, 0x1F2E3D4C);
const tondo = (v, p) => Math.round(Math.round(v / p) * p * 100) / 100, fra = (T, v) => { let i = 0; while (i < T.length - 2 && T[i + 1][0] < v) i++; const [a, p] = T[i], [b, q] = T[i + 1]; return p + (q - p) * Math.min(1, Math.max(0, (v - a) / (b - a))); };
// La marea dove c'e' corrente: due prove di fila la trovano quasi uguale, un altro giorno e' un'altra. Un giro intero dura dodici ore e mezza: otto passi da un'ora e mezza, cala, sta ferma, cresce, sta ferma
const MAREA = ['calante', 'calante', 'calante', 'stanca', 'crescente', 'crescente', 'crescente', 'stanca'], CORRENTE = ['sanfrancisco'], CORTA = .62; // CORTA: le prove di finale, una dozzina di minuti dal vero invece di venticinque
// Metri fino alla boa di bolina: piu' vento, piu' lontana, che e' quello che fa il comitato. Con questi un bravo ci mette quattro minuti, o cinque con poca aria (misurati: test/carriera_tara.mjs)
const LUNGO = { '29er': [[7, 140], [9, 160], [11, 200], [14, 250], [17, 280], [21, 300]], '49er': [[7, 160], [9, 200], [11, 250], [14, 300], [17, 330], [21, 360]] };

// ---------- il calendario ----------
// Le prove di un campionato, dalla prima: ognuna col suo vento, il suo percorso e il suo seme. Lo stesso seme da' sempre le stesse; un'altra edizione, un altro tempo.
// Il giorno ha il suo vento: la prima prova si corre mentre entra, le altre con un nodo o due in piu', come fa l'Ora. Un campionato non e' mai tutto di poco vento: il primo giorno e l'ultimo stanno in parti diverse della fascia
export function calendario(k, seme, barca = '29er') {
  const Z = CAMPIONATI[k], c = dado(mischia(seme, k)), G = Z.giorni, [a, b] = Z.fascia?.[barca] || Z.vento, parte = G.map((_, i) => (i + .15 + .7 * c()) / G.length); for (let i = parte.length - 1; i > 0; i--) { const j = Math.floor(c() * (i + 1)); [parte[i], parte[j]] = [parte[j], parte[i]]; }
  const L = [], F = finale(k, barca), luogo = CI_SONO.luoghi.includes(Z.luogo) ? Z.luogo : 'garda'; G.forEach((n, g) => { const onda = Math.floor(c() * 8), base = a + (b - a) * parte[g], cresce = .6 + 1.4 * c(), raffiche = c(), salti = c(); for (let i = 0; i < n; i++) {
    const kn = Math.round(Math.min(b, Math.max(a, base + cresce * (i - (n - 1) / 2) + (c() - .5) * 1.2))), gust = Math.min(tondo(.15 + .17 * raffiche + .05 * c(), .05), Math.floor((RAFFICA / kn - 1) * 20) / 20), P = Z.percorsi, corta = F && L.length >= F, percorso = P[P.length > 1 && !corta && (L.length + (seme & 1)) % 3 === 2 ? 1 : 0];
    L.push({ giorno: g, percorso: CI_SONO.percorsi.includes(percorso) ? percorso : 'bastone', luogo, ...(CORRENTE.includes(luogo) ? { marea: MAREA[(onda + i) % 8] } : null), pubblico: Z.pubblico, ...(corta ? { finale: L.length - F + 1 } : null), len: tondo(fra(LUNGO[barca] || LUNGO['29er'], kn) * (corta ? CORTA : 1), 10), laps: 1, seed: 1 + Math.floor(c() * 99998), wind: { mean: kn, gust, gustFreq: tondo(.35 + .2 * raffiche, .05), lull: tondo(.15 + .15 * c(), .05), lullFreq: tondo(.25 + .15 * c(), .05), shift: Math.round(3 + 5 * salti), waves: tondo(Math.min(.7, .12 + kn * .03), .05) } }); } });
  return L;
}

// ---------- una prova scritta in poche lettere ----------
// '30142' l'ordine d'arrivo: 0 sono io, 1, 2... gli avversari nell'ordine in cui si sono iscritti; dopo il trattino chi un posto non ce l'ha: '3142-0R' io ritirato. R ritirato, D non arrivato, S mai partito, O partito prima e mai rientrato
const SIGLE = { R: 'RET', D: 'DNF', S: 'DNS', O: 'OCS' }, C36 = '0123456789abcdefghijklmnopqrstuvwxyz', LETTERA = Object.fromEntries(Object.entries(SIGLE).map(([k, v]) => [v, k]));
export const scriviProva = ({ arrivi, sigle = {} }) => arrivi.map(i => C36[i]).join('') + (Object.keys(sigle).length ? '-' + Object.entries(sigle).map(([i, s]) => C36[i] + (LETTERA[s] || 'R')).join('') : '');
export function leggiProva(t) { const [a, b = ''] = t.split('-'), sigle = {}; for (let i = 0; i < b.length; i += 2) sigle[C36.indexOf(b[i])] = SIGLE[b[i + 1]]; return { arrivi: [...a].map(x => C36.indexOf(x)), sigle }; }
// una prova buona ha dentro tutte le barche, una volta sola ognuna
const provaBuona = (t, n) => { if (typeof t !== 'string' || !/^[0-9a-z]*(-([0-9a-z][RDSO])+)?$/.test(t)) return false; const { arrivi, sigle } = leggiProva(t), L = [...arrivi, ...Object.keys(sigle).map(Number)]; return L.length === n && new Set(L).size === n && L.every(i => i >= 0 && i < n); };

// ---------- il cassetto ----------
// Una carriera: { seme, sel: il campionato scelto, riv: il rivale, v: com'e' andata con ognuno nei campionati gia' chiusi, { greta: [volte davanti io, volte davanti lei] }, c: i cinque campionati }
// Un campionato: { e: quante volte lo si e' cominciato, a: chi e' iscritto (nessuno: il prossimo e' un'edizione nuova), p: le prove corse, r: il rivale che c'era quando e' finito, m: il miglior posto delle edizioni di prima, q: se una di quelle apriva il campionato dopo }
const vuoto = () => ({ e: 0, a: [], p: [], r: '', m: 0, q: false }), intero = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d), chi = id => typeof id === 'string' && PERSONE.some(p => p.id === id);
export const nuova = seme => ({ seme: seme >>> 0 || 1, sel: 0, riv: '', v: {}, c: CAMPIONATI.map(vuoto) });
// Quello che si rilegge puo' essere vecchio, a meta' o rotto: si tiene quello che ha senso, il resto torna come nuovo. Non si ferma mai
export function pulita(x, barca = '29er', seme = 1) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return nuova(seme); const s = nuova(intero(x.seme, 1, 0xffffffff, seme)); s.riv = chi(x.riv) ? x.riv : ''; for (const id in x.v || {}) if (chi(id) && Array.isArray(x.v[id])) { const [a, b] = x.v[id].map(n => intero(n, 0, 1e6, 0)); if (a || b) s.v[id] = [a || 0, b || 0]; }
  CAMPIONATI.forEach((_, k) => { const c = Array.isArray(x.c) ? x.c[k] : null, o = s.c[k]; if (!c || typeof c !== 'object') return; o.m = intero(c.m, 0, 99, 0); o.q = c.q === true; o.r = chi(c.r) ? c.r : ''; const a = Array.isArray(c.a) ? c.a.filter((id, i, L) => chi(id) && L.indexOf(id) === i) : [];
    if (!(o.e = intero(c.e, 0, 1e6, 0)) || a.length < 2 || a.length !== c.a.length) return; o.a = a; for (const t of Array.isArray(c.p) ? c.p.slice(0, quante(k)) : []) { if (!provaBuona(t, a.length + 1)) break; o.p.push(t); } });
  s.sel = Math.min(intero(x.sel, 0, CAMPIONATI.length - 1, 0), aperti(s, barca) - 1); return s;
}

// ---------- le regole ----------
export const finito = (s, k) => s.c[k].a.length > 0 && s.c[k].p.length >= quante(k);
// la classifica del campionato k com'e' adesso, come la vuole js/tabellone.js: n 0 sono io
export function tabella(s, k, barca, noi) { const c = s.c[k], F = finale(k, barca); return { finito: finito(s, k), ...(F ? { finale: { dopo: F, per: DIVISO } } : null), eq: [{ n: 0, nomi: [noi], l: -1 }, ...c.a.map((id, i) => ({ n: i + 1, nomi: [PERSONE.find(p => p.id === id).nome], l: 6 + PERSONE.findIndex(p => p.id === id), id }))], prove: c.p.map(leggiProva) }; }
const righe = (s, k, barca) => { const t = tabella(s, k, barca, ''); return classifica(t.eq.map(e => e.n), t.prove, { scarti: SCARTI, finale: t.finale }); };
export const posto = (s, k, barca) => righe(s, k, barca).find(r => r.id === 0).posto;
// col posto di questa edizione, se e' finita, si apre il prossimo?
const passa = (s, k, barca) => finito(s, k) && posto(s, k, barca) <= soglia(k, s.c[k].a.length + 1);
// con meno barche il posto che serve sale con loro: meta' della flotta resta meta' della flotta
export const soglia = (k, barche) => { const Z = CAMPIONATI[k]; return Z.sale ? Math.max(1, Math.round(Z.sale * barche / (Z.altri.length + 1))) : 0; };
export const superato = (s, k, barca) => s.c[k].q || passa(s, k, barca);
export function aperti(s, barca) { let n = 1; while (n < CAMPIONATI.length && superato(s, n - 1, barca)) n++; return n; }
// il miglior piazzamento finora, 0 se non ne ha mai finito uno
export const migliore = (s, k, barca) => { const ora = finito(s, k) ? posto(s, k, barca) : 0, m = s.c[k].m; return m && ora ? Math.min(m, ora) : m || ora; };

// com'e' andata con ognuno in queste prove: davanti io, davanti lui. Chi non ha un posto sta dietro a chi ce l'ha
const conto = (c, v = {}) => { for (const t of c.p) { const { arrivi } = leggiProva(t), io = arrivi.indexOf(0); c.a.forEach((id, i) => { const lui = arrivi.indexOf(i + 1); if (io < 0 && lui < 0) return; const w = v[id] ||= [0, 0]; w[lui < 0 || io >= 0 && io < lui ? 0 : 1]++; }); } return v; };
export function bilancio(s, id) { const v = [...(s.v[id] || [0, 0])]; for (const c of s.c) { const w = conto(c)[id]; if (w) { v[0] += w[0]; v[1] += w[1]; } } return v; }
// chi e' arrivato piu' vicino a me, prova dopo prova. A pari distanza quello con cui e' finita piu' in bilico, poi chi sta davanti in classifica
export function vicino(s, k, barca) {
  const c = s.c[k], n = c.a.length + 1, P = c.p.map(t => { const { arrivi } = leggiProva(t); return i => { const j = arrivi.indexOf(i); return j < 0 ? n : j; }; }), v = conto(c), R = righe(s, k, barca), dove = i => R.findIndex(r => r.id === i);
  return c.a.map((id, i) => ({ id, d: P.reduce((a, f) => a + Math.abs(f(0) - f(i + 1)), 0), b: Math.abs((v[id]?.[0] || 0) - (v[id]?.[1] || 0)), q: dove(i + 1) })).sort((p, q) => p.d - q.d || p.b - q.b || p.q - q.q)[0]?.id || '';
}
// Il rivale della stagione si trova alla fine del primo campionato e resta fino al Mondiale; finito quello se ne trova un altro, e puo' essere lo stesso
const rivale = (s, k, barca) => (s.c[k].r && k < CAMPIONATI.length - 1 ? s.c[k].r : vicino(s, k, barca));

// chi si iscrive: quelli di sempre, piu' il rivale. Se i posti sono finiti lascia il suo l'ultimo
export const iscritti = (k, riv, telefono) => { const L = CAMPIONATI[k].altri.slice(0, telefono ? TELEFONO[k] : 99); if (riv && !L.includes(riv)) L[L.length - 1] = riv; return L; };

// La prossima prova del campionato k: { k, j, n, gara: la voce del calendario, avversari }. Se il campionato e' finito, o mai cominciato, la prima di un'edizione nuova; di qui non si scrive niente
export function prossima(s, k, barca, telefono) { const c = s.c[k], da = !c.a.length || finito(s, k), e = c.e + (da ? 1 : 0), G = calendario(k, mischia(s.seme, e), barca), j = da ? 0 : c.p.length; return { k, j, n: G.length, nuova: da, gara: G[j], avversari: da ? iscritti(k, s.riv, telefono) : c.a }; }
// si parte: un'edizione nuova chiude quella di prima, e di quella resta solo il riassunto
export function parti(s, k, barca, telefono) { const P = prossima(s, k, barca, telefono), c = s.c[k]; if (P.nuova) { chiudi(s, k, barca); c.e++; c.a = [...P.avversari]; } s.sel = k; return P; }
function chiudi(s, k, barca) { const c = s.c[k]; if (!c.a.length) return; if (finito(s, k)) { c.m = migliore(s, k, barca); c.q ||= passa(s, k, barca); } for (const [id, [a, b]] of Object.entries(conto(c))) { const w = s.v[id] ||= [0, 0]; w[0] += a; w[1] += b; } c.p = []; c.a = []; }
// si lascia un campionato a meta': il prossimo e' un'edizione nuova. Con chi si e' corso si ricorda lo stesso
export const ricomincia = (s, k, barca) => chiudi(s, k, barca);
// Com'e' finita la prova j. Si puo' dire piu' volte: appena si taglia l'arrivo gli altri sono ancora in acqua, e il loro posto cambia finche' non arrivano. L'ultima volta e' quella che vale
// Torna { fine: il campionato e' finito, posto, sale: ha aperto il prossimo adesso, rivale: trovato adesso, primo: vinto per la prima volta }
export function segna(s, k, j, prova, barca) {
  const c = s.c[k], prima = aperti({ ...s, c: s.c.map((x, i) => (i === k ? { ...x, p: [] } : x)) }, barca); if (c.p.length <= j) c.r = s.riv; c.p.length = Math.min(c.p.length, j); c.p[j] = scriviProva(prova); const fine = finito(s, k); if (fine) s.riv = rivale(s, k, barca);
  const p = posto(s, k, barca); return { fine, posto: p, sale: fine && aperti(s, barca) > prima, rivale: fine && s.riv !== c.r ? s.riv : '', primo: fine && p === 1 && c.m !== 1 };
}
// gli id dei campionati vinti almeno una volta, con una barca qualsiasi, da soli o in due: danno il segno dei campioni sulla randa (js/aspetto.js). Qui si guarda e basta, non si tocca niente
export function vinti(cfg) { const T = cfg.carriera, L = new Set(); if (T && typeof T === 'object') for (const q of CHIAVI) if (T[q]) { const b = q.split(':')[0], s = pulita(T[q], b); CAMPIONATI.forEach((Z, k) => { if (migliore(s, k, b) === 1) L.add(Z.id); }); } return [...L]; }
// le quattro carriere, tenute con le altre impostazioni: cfg.carriera. Quello che c'era si pulisce una volta sola, quando lo si apre
export function apri(cfg, barca, due, seme) { const k = `${barca}:${due ? 'due' : 'solo'}`, T = cfg.carriera && typeof cfg.carriera === 'object' && !Array.isArray(cfg.carriera) ? cfg.carriera : (cfg.carriera = {}); for (const q in T) if (!CHIAVI.includes(q)) delete T[q]; return (T[k] = pulita(T[k], barca, seme)); }
