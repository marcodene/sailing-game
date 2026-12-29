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
// limiti: il rettangolo dove si puo' navigare. costa: la riva vera dentro il rettangolo, tenendo l'acqua a sinistra di chi la percorre; margine: a quanti metri dalla riva ci si ferma. isole: poligoni chiusi, stessa regola; o una torre in acqua: dove sta, mezzi lati di un ovale, verso del lato lungo in assi di gioco, e a quanti metri ci si passa
// usuale: vento e mare di quel posto, i valori che il menu propone; mosso: da dove viene l'onda lunga dell'oceano, gradi veri; fetch: metri d'acqua libera per il mare del vento; secca: la spiaggia davanti a cui le onde si alzano e si rompono, una curva (nx x + ny y + d + k y^2: metri di distanza da lei), da quanti metri cominciano a crescere e dove finiscono, quanto crescono, quanto scende il fondo per metro, e fra che y di gioco smette (dietro la punta del faro, dove comincia il canyon, l'acqua e' profonda)
// corrente: c'e' marea (js/corrente.js). sole: gradi veri e altezza. rive: dove puo' stare la gente che guarda (js/pubblico.js), [lat, lon]
const SCHEDE = {
  garda: {
    nome: 'Garda', paese: 'IT', origine: [45.864653, 10.850671], giro: 15.32, campo: [0, 0], limiti: { w: -790, e: 900, n: 1180, s: -2600 }, costa: null, isole: [], margine: 0,
    usuale: null, corrente: false, sole: { azimut: 253.32, alto: 31 }, // nel gioco il sole e' a 238
    punti: {}, rive: [],
  },
  sanfrancisco: {
    nome: 'San Francisco', paese: 'US', origine: [37.8170, -122.4480], giro: 75, campo: [430, -150], limiti: { w: -1900, e: 1500, n: 1950, s: -2760 }, margine: 45, // a sud si passa sotto il ponte e ci si ferma un paio di centinaia di metri dopo; a nord Alcatraz resta fuori
    // la riva vera, dal rilievo USGS 3DEP a due metri (tools/luoghi.py): da dietro il ponte lungo la citta' fino ad Aquatic Park: Fort Point, il molo di Torpedo Wharf, la spiaggia di Crissy Field, il circolo St. Francis, il molo del Wave Organ, Marina Green, i moli di Fort Mason, il molo curvo di Aquatic Park. Porti e buchi piu' stretti di sessanta metri sono chiusi
    costa: [[37.80704, -122.47849], [37.80776, -122.47842], [37.80842, -122.47794], [37.8089, -122.47782], [37.81058, -122.47771], [37.81096, -122.47779], [37.81105, -122.47728], [37.81078, -122.47643], [37.8097, -122.47609], [37.80938, -122.47556], [37.80913, -122.47456], [37.80903, -122.47262], [37.80864, -122.47068], [37.80807, -122.46959], [37.80743, -122.46886], [37.80702, -122.46733], [37.8059, -122.46571], [37.80542, -122.46444], [37.80515, -122.46325], [37.80547, -122.45999], [37.80597, -122.4564], [37.80655, -122.45394], [37.80675, -122.45344], [37.80656, -122.45276], [37.80653, -122.45139], [37.80681, -122.44927], [37.80677, -122.44869], [37.80692, -122.44823], [37.80749, -122.44724], [37.80768, -122.44404], [37.80804, -122.44254], [37.80824, -122.44089], [37.80883, -122.44008], [37.80757, -122.43582], [37.80715, -122.43561], [37.80694, -122.43525], [37.80698, -122.43421], [37.80632, -122.43222], [37.80851, -122.43261], [37.80868, -122.43196], [37.80903, -122.43173], [37.80903, -122.43102], [37.80923, -122.43017], [37.80827, -122.42989], [37.80801, -122.4295], [37.80805, -122.42879], [37.8084, -122.42822], [37.80823, -122.42786], [37.80827, -122.42724], [37.80861, -122.42686], [37.80945, -122.42677], [37.8102, -122.42632], [37.81064, -122.42566], [37.81081, -122.42487]],
    // Lime Point, sotto la torre nord del ponte; e la torre sud, che sta in acqua: un anello di cemento di 47 metri per 91
    isole: [[[37.82954, -122.47891], [37.82934, -122.47856], [37.82915, -122.47805], [37.82892, -122.47857], [37.82859, -122.47876], [37.82819, -122.47867], [37.82789, -122.47878], [37.82694, -122.47877], [37.8264, -122.47851], [37.82542, -122.4783], [37.82557, -122.4787], [37.82553, -122.47925], [37.82573, -122.47972], [37.82569, -122.48027], [37.82611, -122.48086], [37.82626, -122.48154], [37.82611, -122.48206], [37.82577, -122.48237], [37.82578, -122.48291], [37.8259, -122.48307], [37.8266, -122.48335], [37.82693, -122.48401], [37.82689, -122.48446], [37.8267, -122.48473], [37.82648, -122.48541]], { torre: [37.81402, -122.47786], mezzi: [23.5, 45.5], verso: [.163, .987], margine: 6 }],
    usuale: { mean: 17, gust: .18, gustFreq: .40, lull: .15, lullFreq: .25, shift: 4, waves: .55 }, corrente: true, sole: { azimut: 232, alto: 42 }, // una meta' di settembre, le tre e mezza del pomeriggio
    punti: { ponteSud: [37.81402, -122.47786, 227], ponteNord: [37.82550, -122.47928, 227], fortPoint: [37.8106, -122.4771, 14], alcatraz: [37.8267, -122.4230, 41], faroAlcatraz: [37.8262, -122.4222, 65], angelIsland: [37.8608, -122.4326, 240], yellowBluff: [37.8364, -122.4712, 30], coit: [37.8024, -122.4058, 148], transamerica: [37.7952, -122.4028, 260], bayBridge: [37.7983, -122.3778, 160], stFrancis: [37.8076, -122.4462, 8], marinaGreen: [37.8069, -122.4368, 3] },
    rive: [[37.80588, -122.45593], [37.80739, -122.44617], [37.80837, -122.44045], [37.8072, -122.4368]], // spiaggia di Crissy Field, prato del circolo St. Francis, molo del Wave Organ, Marina Green
  },
  nazare: {
    nome: 'Nazaré', paese: 'PT', origine: [39.6020, -9.1000], giro: 160, campo: [-350, 100], limiti: { w: -1650, e: 1500, n: 1500, s: -2200 }, margine: 160,
    // da sud a nord, letta sull'ortofoto DGT del 2018 (tools/luoghi.py, RIVA_NZ): il porto coi moli, la spiaggia del paese, la rupe, la punta col forte e il faro, Praia do Norte
    costa: [[39.5840, -9.0804], [39.5870, -9.0774], [39.5890, -9.0781], [39.5900, -9.0778], [39.5900, -9.0774], [39.5915, -9.0755], [39.5940, -9.0745], [39.5962, -9.0739], [39.5982, -9.0739], [39.6000, -9.0745], [39.6024, -9.0760], [39.6034, -9.0769], [39.6036, -9.0789], [39.6046, -9.0833], [39.6042, -9.0854], [39.6044, -9.0856], [39.6048, -9.0854], [39.6068, -9.0855], [39.6084, -9.0853], [39.6155, -9.0863], [39.6169, -9.0860], [39.6198, -9.0852], [39.6234, -9.0837], [39.6258, -9.0822], [39.6291, -9.0809], [39.6304, -9.0806], [39.6320, -9.0807], [39.6334, -9.0797]], isole: [],
    usuale: { mean: 14, gust: .14, gustFreq: .35, lull: .14, lullFreq: .25, shift: 4, waves: .5, onda: 2.5, ogni: 12 }, corrente: false, mosso: 300, fetch: 60000, secca: { nx: .93, ny: -.18898, d: 1242, k: 1.3057e-4, da: 520, a: 140, alza: .75, pende: .022, fine: [300, -150] }, sole: { azimut: 238, alto: 38 }, // una giornata di settembre, le quattro e mezza
    punti: { faro: [39.60439, -9.08518, 50], forte: [39.60440, -9.08533, 38], sitio: [39.6040, -9.0762, 110], praiaDoNorte: [39.6165, -9.0862, 0], paese: [39.6010, -9.0725, 5], porto: [39.5870, -9.0750, 5] },
    rive: [[39.60443, -9.08516], [39.60460, -9.08440], [39.60461, -9.08159], [39.60064, -9.07421]], // terrazza del forte, spiazzo dietro il forte, ciglio della strada del faro, spiaggia del paese
  },
};
const ovale = (L, { torre, mezzi: [a, b], verso: [x, y] }) => { const [cx, cy] = versoGioco(L, ...torre); return Array.from({ length: 16 }, (_, i) => { const t = -i * Math.PI / 8, p = Math.sin(t) * b, q = Math.cos(t) * a; return [cx + x * p + y * q, cy + y * p - x * q]; }); };
export const LUOGHI = Object.keys(SCHEDE);
for (const id of LUOGHI) { const L = SCHEDE[id]; L.id = id; L.vento = (L.giro + 180) % 360; L.riva = L.costa ? L.costa.map(p => versoGioco(L, ...p)) : null; L.isoleXY = L.isole.map(q => (q.torre ? ovale(L, q) : q.map(p => versoGioco(L, ...p)))); L.gente = L.rive.map(p => versoGioco(L, ...p)); L.dove = Object.fromEntries(Object.entries(L.punti).map(([k, [a, o, h]]) => [k, [...versoGioco(L, a, o), h]])); }
// un luogo che nessuno conosce e' il Garda
export const luogo = id => SCHEDE[id] || SCHEDE.garda;

// --- dove finisce l'acqua ---
// Quanti metri mancano al limite piu' vicino, sopra zero se si e' dentro: o.d; e da che parte sta, un verso lungo uno: o.nx, o.ny (verso fuori). o.riva: e' una riva vera, non il bordo del campo
// nodi: per ogni tratto di riva la normale verso l'acqua (a sinistra di chi va), poi verso e lunghezza; V: le normali ai vertici
const nodi = L => L._nodi ||= [...(L.riva ? [[L.riva, false, L.margine]] : []), ...L.isoleXY.map((q, i) => [[...q, q[0]], true, L.isole[i].margine ?? L.margine])].map(([P, chiusa, largo]) => { const n = P.length, N = P.slice(1).map((q, i) => { const dx = q[0] - P[i][0], dy = q[1] - P[i][1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l, dx / l, dy / l, l]; }); return { largo, P, N, V: P.map((_, i) => { const a = N[i - 1] || (chiusa ? N[n - 2] : N[0]), b = N[i] || (chiusa ? N[0] : N[n - 2]), x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }) }; });
export function bordo(L, x, y, o = {}) {
  const Q = L.limiti; let d = x - Q.w; o.nx = -1; o.ny = 0; o.riva = false; if (Q.e - x < d) { d = Q.e - x; o.nx = 1; o.ny = 0; } if (Q.n - y < d) { d = Q.n - y; o.nx = 0; o.ny = 1; } if (y - Q.s < d) { d = y - Q.s; o.nx = 0; o.ny = -1; }
  for (const { largo, P, N, V } of nodi(L)) {
    let m = 1e18, bx = 0, by = 0, si = 0, sq = 0; for (let i = 0; i < N.length; i++) { const p = P[i], n = N[i], ax = x - p[0], ay = y - p[1], q = ax * n[2] + ay * n[3], t = q < 0 ? 0 : q > n[4] ? n[4] : q, ex = ax - n[2] * t, ey = ay - n[3] * t, d2 = ex * ex + ey * ey; if (d2 < m) { m = d2; bx = ex; by = ey; si = i; sq = q < 0 ? -1 : q > n[4] ? 1 : 0; } }
    const v = sq ? V[si + (sq > 0 ? 1 : 0)] : N[si], dentro = bx * v[0] + by * v[1] >= 0, l = Math.sqrt(m), k = (dentro ? l : -l) - largo; if (k < d) { d = k; o.riva = true; if (l > 1e-3) { const s = dentro ? -1 / l : 1 / l; o.nx = bx * s; o.ny = by * s; } else { o.nx = -v[0]; o.ny = -v[1]; } }
  }
  o.d = d; return o;
}
// il vento di una partita con dentro il posto e la marea: cosi' vento, onde, registrazione, stanza e servizio trovano tutti la stessa acqua. Sul Garda resta quello di sempre
export const colPosto = (w, id, m) => { const L = luogo(id); if (L.id === 'garda') return w; const { marea: _, ...v } = w || {}, u = L.usuale; return { ...v, ...(L.mosso != null && { onda: v.onda ?? u.onda, ogni: v.ogni ?? u.ogni }), luogo: L.id, ...(L.corrente && { marea: marea(m) }) }; }; // sull'oceano l'onda lunga c'e' con qualunque vento
export const MAREE = ['calante', 'stanca', 'crescente'];
export const marea = m => (MAREE.includes(m) ? m : 'calante');
