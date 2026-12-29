// I luoghi dove si naviga: una scheda per ognuno. Nessuna pagina e nessun three.js qui dentro: la legge anche il servizio in rete.
// Coordinate di gioco: x est, y nord, metri, origine nel punto `origine`. Il vento di regata nel gioco viene sempre da sud (180): percio' ogni luogo e' girato, e `giro` dice a quanti gradi veri guarda il nord del gioco. Rotta di gioco = rotta vera - giro.
// Le coste sono scritte in gradi veri (latitudine, longitudine), cosi' si controllano su una carta; `punti` sono le cose da riconoscere.
const D = Math.PI / 180;

// metri per grado di latitudine e di longitudine, sull'ellissoide WGS84
export const metriGrado = lat => { const f = lat * D; return [111132.954 - 559.822 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f), 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f) + .118 * Math.cos(5 * f)]; };
// da gradi veri a metri di gioco e ritorno: piano tangente nell'origine, giusto al metro entro una decina di chilometri
export const versoGioco = (L, lat, lon) => { const [a, b] = metriGrado(L.origine[0]), n = (lat - L.origine[0]) * a, e = (lon - L.origine[1]) * b, s = Math.sin(L.giro * D), c = Math.cos(L.giro * D); return [e * c - n * s, e * s + n * c]; };
export const versoMondo = (L, x, y) => { const [a, b] = metriGrado(L.origine[0]), s = Math.sin(L.giro * D), c = Math.cos(L.giro * D); return [L.origine[0] + (y * c - x * s) / a, L.origine[1] + (x * c + y * s) / b]; };
// da rotta vera a rotta di gioco, gradi
export const rottaGioco = (L, gradi) => ((gradi - L.giro) % 360 + 360) % 360;
// verso del sole in assi di gioco: est, nord, alto
export const sole = L => { const a = rottaGioco(L, L.sole.azimut) * D, e = L.sole.alto * D; return [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)]; };

// nome: quello del menu, si traduce. origine: gradi. giro: a quanti gradi veri guarda il nord del gioco. vento: da dove soffia di solito, gradi veri (giro + 180)
// campo: dove sta il centro della linea di partenza, in metri di gioco: la regata, la partenza in navigazione libera e quello che si guarda di piu' stanno li' attorno
// limiti: il rettangolo dove si puo' navigare. costa: la riva vera dentro il rettangolo, tenendo l'acqua a sinistra di chi la percorre; margine: a quanti metri dalla riva ci si ferma. isole: poligoni chiusi, stessa regola
// usuale: vento e mare di quel posto, i valori che il menu propone; mosso: da dove viene l'onda lunga dell'oceano, gradi veri; fetch: metri d'acqua libera per il mare del vento; secca: la spiaggia davanti a cui le onde si alzano e si rompono, una linea (nx, ny, d: metri di distanza da lei), da quanti metri cominciano a crescere e dove finiscono, quanto crescono, quanto scende il fondo per metro, e fra che y di gioco smette (dietro la punta del faro, dove comincia il canyon, l'acqua e' profonda)
// corrente: c'e' marea (js/corrente.js). sole: gradi veri e altezza. rive: dove puo' stare la gente che guarda (js/pubblico.js), [lat, lon]
const SCHEDE = {
  garda: {
    nome: 'Garda', paese: 'IT', origine: [45.864653, 10.850671], giro: 15.32, campo: [0, 0], limiti: { w: -790, e: 900, n: 1180, s: -2600 }, costa: null, isole: [], margine: 0,
    usuale: null, corrente: false, sole: { azimut: 253.32, alto: 31 }, // nel gioco il sole e' a 238
    punti: {}, rive: [],
  },
  sanfrancisco: {
    nome: 'San Francisco', paese: 'US', origine: [37.8170, -122.4480], giro: 75, campo: [430, -150], limiti: { w: -1900, e: 1500, n: 1950, s: -2760 }, margine: 45, // a sud si passa sotto il ponte e ci si ferma un paio di centinaia di metri dopo; a nord Alcatraz resta fuori
    // da dietro il ponte lungo la citta', fino ad Aquatic Park: Fort Point, il molo di Torpedo Wharf, la spiaggia di Crissy Field, il circolo St. Francis, il molo del Wave Organ, Marina Green, Fort Mason, il molo curvo di Aquatic Park
    costa: [[37.8060, -122.4800], [37.8095, -122.4786], [37.8112, -122.4773], [37.8095, -122.4745], [37.8083, -122.4716], [37.8092, -122.4708], [37.8078, -122.4700], [37.8063, -122.4650], [37.8061, -122.4600], [37.8059, -122.4550], [37.8063, -122.4500], [37.8078, -122.4465], [37.8087, -122.4402], [37.8074, -122.4370], [37.8073, -122.4330], [37.8087, -122.4300], [37.8088, -122.4275], [37.8106, -122.4240]], isole: [],
    usuale: { mean: 17, gust: .18, gustFreq: .40, lull: .15, lullFreq: .25, shift: 4, waves: .55 }, corrente: true, sole: { azimut: 232, alto: 42 }, // una meta' di settembre, le tre e mezza del pomeriggio
    punti: { ponteSud: [37.8140, -122.4774, 227], ponteNord: [37.8255, -122.4792, 227], fortPoint: [37.8106, -122.4771, 14], alcatraz: [37.8267, -122.4230, 41], faroAlcatraz: [37.8262, -122.4222, 65], angelIsland: [37.8608, -122.4326, 240], yellowBluff: [37.8364, -122.4712, 30], coit: [37.8024, -122.4058, 148], transamerica: [37.7952, -122.4028, 260], bayBridge: [37.7983, -122.3778, 160], stFrancis: [37.8076, -122.4462, 8], marinaGreen: [37.8069, -122.4368, 3] },
    rive: [[37.8061, -122.4560], [37.8076, -122.4462], [37.8085, -122.4405], [37.8072, -122.4368]],
  },
  nazare: {
    nome: 'Nazaré', paese: 'PT', origine: [39.6020, -9.1000], giro: 160, campo: [-350, 100], limiti: { w: -1650, e: 1500, n: 1500, s: -2200 }, margine: 160,
    // da sud a nord: il porto, la spiaggia del paese, la punta col forte e il faro, Praia do Norte
    costa: [[39.5880, -9.0790], [39.5930, -9.0742], [39.5990, -9.0738], [39.6035, -9.0762], [39.6040, -9.0800], [39.6043, -9.0850], [39.6050, -9.0862], [39.6056, -9.0830], [39.6075, -9.0808], [39.6150, -9.0800], [39.6240, -9.0785], [39.6330, -9.0760]], isole: [],
    usuale: { mean: 14, gust: .14, gustFreq: .35, lull: .14, lullFreq: .25, shift: 4, waves: .5, onda: 2.5, ogni: 12 }, corrente: false, mosso: 300, fetch: 60000, secca: { nx: .897, ny: -.441, d: 1572, da: 520, a: 140, alza: .75, pende: .022, fine: [300, -150] }, sole: { azimut: 238, alto: 38 }, // una giornata di settembre, le quattro e mezza
    punti: { faro: [39.6047, -9.0853, 50], forte: [39.6049, -9.0858, 32], sitio: [39.6052, -9.0770, 110], praiaDoNorte: [39.6120, -9.0803, 0], paese: [39.6010, -9.0725, 5], porto: [39.5870, -9.0750, 5] },
    rive: [[39.6048, -9.0856], [39.6054, -9.0812], [39.6010, -9.0742]],
  },
};
export const LUOGHI = Object.keys(SCHEDE);
for (const id of LUOGHI) { const L = SCHEDE[id]; L.id = id; L.vento = (L.giro + 180) % 360; L.riva = L.costa ? L.costa.map(p => versoGioco(L, ...p)) : null; L.isoleXY = L.isole.map(q => q.map(p => versoGioco(L, ...p))); L.gente = L.rive.map(p => versoGioco(L, ...p)); L.dove = Object.fromEntries(Object.entries(L.punti).map(([k, [a, o, h]]) => [k, [...versoGioco(L, a, o), h]])); }
// un luogo che nessuno conosce e' il Garda
export const luogo = id => SCHEDE[id] || SCHEDE.garda;

// --- dove finisce l'acqua ---
// Quanti metri mancano al limite piu' vicino, sopra zero se si e' dentro: o.d; e da che parte sta, un verso lungo uno: o.nx, o.ny (verso fuori). o.riva: e' una riva vera, non il bordo del campo
// nodi: per ogni tratto di riva la normale verso l'acqua (a sinistra di chi va), poi verso e lunghezza; V: le normali ai vertici
const nodi = L => L._nodi ||= [...(L.riva ? [[L.riva, false]] : []), ...L.isoleXY.map(q => [[...q, q[0]], true])].map(([P, chiusa]) => { const n = P.length, N = P.slice(1).map((q, i) => { const dx = q[0] - P[i][0], dy = q[1] - P[i][1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l, dx / l, dy / l, l]; }); return { P, N, V: P.map((_, i) => { const a = N[i - 1] || (chiusa ? N[n - 2] : N[0]), b = N[i] || (chiusa ? N[0] : N[n - 2]), x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }) }; });
export function bordo(L, x, y, o = {}) {
  const Q = L.limiti; let d = x - Q.w; o.nx = -1; o.ny = 0; o.riva = false; if (Q.e - x < d) { d = Q.e - x; o.nx = 1; o.ny = 0; } if (Q.n - y < d) { d = Q.n - y; o.nx = 0; o.ny = 1; } if (y - Q.s < d) { d = y - Q.s; o.nx = 0; o.ny = -1; }
  for (const { P, N, V } of nodi(L)) {
    let m = 1e18, bx = 0, by = 0, si = 0, sq = 0; for (let i = 0; i < N.length; i++) { const p = P[i], n = N[i], ax = x - p[0], ay = y - p[1], q = ax * n[2] + ay * n[3], t = q < 0 ? 0 : q > n[4] ? n[4] : q, ex = ax - n[2] * t, ey = ay - n[3] * t, d2 = ex * ex + ey * ey; if (d2 < m) { m = d2; bx = ex; by = ey; si = i; sq = q < 0 ? -1 : q > n[4] ? 1 : 0; } }
    const v = sq ? V[si + (sq > 0 ? 1 : 0)] : N[si], dentro = bx * v[0] + by * v[1] >= 0, l = Math.sqrt(m), k = (dentro ? l : -l) - L.margine; if (k < d) { d = k; o.riva = true; if (l > 1e-3) { const s = dentro ? -1 / l : 1 / l; o.nx = bx * s; o.ny = by * s; } else { o.nx = -v[0]; o.ny = -v[1]; } }
  }
  o.d = d; return o;
}
// il vento di una partita con dentro il posto e la marea: cosi' vento, onde, registrazione, stanza e servizio trovano tutti la stessa acqua. Sul Garda resta quello di sempre
export const colPosto = (w, id, m) => { const L = luogo(id); if (L.id === 'garda') return w; const { marea: _, ...v } = w || {}, u = L.usuale; return { ...v, ...(L.mosso != null && { onda: v.onda ?? u.onda, ogni: v.ogni ?? u.ogni }), luogo: L.id, ...(L.corrente && { marea: marea(m) }) }; }; // sull'oceano l'onda lunga c'e' con qualunque vento
export const MAREE = ['calante', 'stanca', 'crescente'];
export const marea = m => (MAREE.includes(m) ? m : 'calante');
