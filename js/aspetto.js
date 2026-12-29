// Come e' vestita la barca di chi gioca: numero e nazione, disegni e colori di vele e scafo, che cosa hanno addosso i due. Solo estetica: la fisica non sa nemmeno che esiste, e una prova lo controlla (test/aspetto.test.mjs).
// Viaggia come una riga corta, sempre la stessa nel salvataggio, sul nastro, nel pacco della regata del giorno e in rete: 'ITA2947-2a4'. Prima la nazione e il numero, poi una cifra a testa (base 36) per ogni scelta, nell'ordine di CAMPI; zero vuol dire «come sempre», e gli zeri in fondo non si scrivono. La barca di sempre e' la riga vuota.
// Niente pagina e niente three.js: lo importa anche il servitore. Come si disegna: js/tele.js (vele), js/hull3d.js, js/sailor3d.js, js/leggera.js; dove si sceglie: js/barcaui.js; quando si aprono le scelte: qui, «da» e' il livello (js/livelli.js)
export const SERIE = { naz: 'ITA', num: '2947' };
// le lettere delle nazioni, come le vuole la regola sulle vele (Regole di Regata, Appendice G)
export const NAZIONI = 'ALG AND ANG ANT ARG ARM ARU ASA AUS AUT AZE BAH BAR BEL BER BIZ BLR BOT BRA BRN BUL CAM CAN CAY CHI CHN COK COL CRO CUB CYP CZE DEN DJI DOM ECU EGY ESA ESP EST FIJ FIN FRA GBR GEO GER GRE GRN GUA GUM HKG HUN INA IND IRI IRL IRQ ISL ISR ISV ITA IVB JAM JPN KAZ KEN KGZ KOR KOS KUW LAT LBA LCA LIB LTU LUX MAC MAD MAR MAS MDA MEX MKD MLT MNE MON MOZ MRI MYA NAM NCA NED NGR NOR NZL OMA PAK PAN PAR PER PHI PLE PNG POL POR PUR QAT ROU RSA RUS SAM SEN SEY SGP SLO SMR SRB SRI SUD SUI SVK SWE TAH TAN THA TKS TLS TPE TTO TUN TUR UAE UGA UKR URU USA VEN VIE VIN ZIM'.split(' ');

// I colori: sono uguali per tutto, una volta aperti si mettono dove si vuole. da: il livello che li apre, 1 subito
export const COLORI = [
  { id: 'bianco', nome: 'Bianco', hex: '#f3f5f4', da: 1 }, { id: 'nero', nome: 'Nero', hex: '#17191c', da: 3 }, { id: 'grigio', nome: 'Grigio', hex: '#87919a', da: 27 }, { id: 'rosso', nome: 'Rosso', hex: '#d3221b', da: 1 },
  { id: 'arancio', nome: 'Arancio', hex: '#ff6a13', da: 1 }, { id: 'giallo', nome: 'Giallo', hex: '#ffd01c', da: 1 }, { id: 'verde', nome: 'Verde', hex: '#1c9150', da: 1 }, { id: 'turchese', nome: 'Turchese', hex: '#10a79e', da: 6 },
  { id: 'azzurro', nome: 'Azzurro', hex: '#45aef2', da: 1 }, { id: 'blu', nome: 'Blu', hex: '#1c4cd0', da: 1 }, { id: 'notte', nome: 'Blu notte', hex: '#132649', da: 16 }, { id: 'viola', nome: 'Viola', hex: '#7238c6', da: 9 },
  { id: 'rosa', nome: 'Rosa', hex: '#ff86b6', da: 12 }, { id: 'fucsia', nome: 'Fucsia', hex: '#dc1c89', da: 22 }, { id: 'lime', nome: 'Lime', hex: '#c3ee1c', da: 19 }, { id: 'bordeaux', nome: 'Bordeaux', hex: '#7a1033', da: 25 },
];
// I disegni di ogni parte. c: quanti colori usa, e quali ha se non si sceglie niente
export const DISEGNI = {
  gen: [ // il gennaker
    { id: 'raggi', nome: 'Raggi', da: 1, c: ['#1f55e0', '#0f3bb8'] }, { id: 'spicchi', nome: 'Spicchi', da: 2, c: ['#d3221b', '#f3f5f4'] }, { id: 'fasce', nome: 'Fasce', da: 5, c: ['#1c4cd0', '#f3f5f4', '#d3221b'] }, { id: 'testa', nome: 'Testa', da: 10, c: ['#ffd01c', '#1c9150'] },
    { id: 'onda', nome: 'Onda', da: 14, c: ['#45aef2', '#f3f5f4', '#132649'] }, { id: 'frecce', nome: 'Frecce', da: 20, c: ['#17191c', '#ff6a13'] }, { id: 'sole', nome: 'Sole', da: 24, c: ['#ffd01c', '#d3221b'] }, { id: 'bandiera', nome: 'Bandiera', da: 30, c: [] },
  ],
  vele: [ // randa e fiocco: nel 29er i nastri sulla pellicola, nel 49er quello che si stampa sulla fibra scura
    { id: 'nastri', nome: 'Nastri', da: 1, c: ['#ff4a26'] }, { id: 'penna', nome: 'Penna', da: 8, c: ['#ff4a26', '#1c4cd0'] }, { id: 'banda', nome: 'Banda', da: 18, c: ['#ff4a26', '#45aef2'] }, { id: 'fumo', nome: 'Fumo', da: 23, c: ['#ff4a26'] }, { id: 'righe', nome: 'Righe', da: 28, c: ['#ff4a26', '#132649'] },
  ],
  scafo: [
    { id: 'filo', nome: 'Filetto', da: 1, c: ['#426f94'] }, { id: 'nudo', nome: 'Senza', da: 1, c: [] }, { id: 'doppio', nome: 'Doppio filetto', da: 4, c: ['#d3221b', '#132649'] }, { id: 'fascia', nome: 'Fascia', da: 11, c: ['#1c4cd0'] }, { id: 'prua', nome: 'Prua', da: 17, c: ['#d3221b', '#f3f5f4'] },
    { id: 'onda', nome: 'Onda', da: 21, c: ['#10a79e', '#132649'] }, { id: 'lampo', nome: 'Lampo', da: 26, c: ['#ffd01c', '#17191c'] }, { id: 'fianco', nome: 'Fiancata', da: 29, c: ['#132649', '#f3f5f4'] },
  ],
};
// che cosa hanno addosso i due. da: il livello che apre quel capo, poi valgono i colori aperti
export const CAPI = [{ id: 'giub', nome: 'Giubbino', da: 1 }, { id: 'capp', nome: 'Cappellino', da: 1 }, { id: 'maglia', nome: 'Maglia', da: 7 }, { id: 'muta', nome: 'Muta', da: 13 }];
// la bandiera della nazione sulla randa, come ai Mondiali
export const BANDIERA = { da: 15, nome: 'Bandiera sulla randa' };
// Il segno di chi ha vinto un campionato della carriera, in alto sulla randa. Le stelle le porta cosi' la classe Star: oro il campione del mondo, argento e blu per i campionati piu' piccoli; lo scudetto e' quello dei campioni italiani (docs/FONTI.md). di: quale campionato lo da' (js/carriera.js)
export const SEGNI = [null, { id: 'guidone', nome: 'Guidone', di: 'circolo' }, { id: 'blu', nome: 'Stella blu', di: 'zonale' }, { id: 'scudetto', nome: 'Scudetto', di: 'italiano' }, { id: 'argento', nome: 'Stella d’argento', di: 'europeo' }, { id: 'oro', nome: 'Stella d’oro', di: 'mondiale' }];

// ---------- la riga ----------
const N = COLORI.length, C = COLORI.length, V2 = { timoniere: 'helm', prodiere: 'crew' };
// l'ordine delle cifre non cambia mai: le righe gia' scritte devono restare vere. Quello che si aggiunge va in fondo
const CAMPI = [['gen', DISEGNI.gen.length - 1], ['g1', C], ['g2', C], ['g3', C], ['vele', DISEGNI.vele.length - 1], ['v1', C], ['v2', C], ['scafo', DISEGNI.scafo.length - 1], ['s1', C], ['s2', C], ...['t', 'p'].flatMap(q => CAPI.map(k => [q + k.id, C])), ['segno', SEGNI.length - 1], ['band', 1]];
const C36 = '0123456789abcdefghijklmnopqrstuvwxyz';
export const numeroBuono = n => (/^\d{1,4}$/.test(String(n ?? '').trim()) && +n > 0 ? String(+n) : ''), nazioneBuona = n => (NAZIONI.includes(String(n ?? '').trim().toUpperCase()) ? String(n).trim().toUpperCase() : '');
// la riga letta: { naz, num, gen: 0, g1: 0, ... }. Quello che non si capisce torna com'era; non si ferma mai
export function leggi(s) { const m = typeof s === 'string' && s.length < 48 ? /^([A-Z]{3})(\d{1,4})(?:-([0-9a-z]*))?$/.exec(s.trim()) : null, o = { naz: nazioneBuona(m?.[1]) || SERIE.naz, num: numeroBuono(m?.[2]) || SERIE.num }; CAMPI.forEach(([k, max], i) => { const v = C36.indexOf(m?.[3]?.[i] ?? '0'); o[k] = v >= 0 && v <= max ? v : 0; }); return o; }
export function scrivi(o) { const c = CAMPI.map(([k, max]) => C36[Number.isInteger(o[k]) && o[k] > 0 && o[k] <= max ? o[k] : 0]).join('').replace(/0+$/, ''), t = (nazioneBuona(o.naz) || SERIE.naz) + (numeroBuono(o.num) || SERIE.num) + (c ? '-' + c : ''); return t === SERIE.naz + SERIE.num ? '' : t; }
// Qualunque cosa arrivi, da un salvataggio o dalla rete: la riga giusta, o quella vuota. Rileggerla da' la stessa
export const aspettoPulito = s => scrivi(leggi(s));
// Due persone sulla stessa barca da due computer: numero, vele e scafo sono di chi la barca l'ha portata, e ognuno dei due ha addosso le sue cose
export function equipaggio(barca, timoniere, prodiere) { const o = leggi(barca), t = leggi(timoniere), p = leggi(prodiere); for (const c of CAPI) { o['t' + c.id] = t['t' + c.id]; o['p' + c.id] = p['p' + c.id]; } return scrivi(o); }

// ---------- i colori per chi disegna ----------
const tinta = (i, d) => (i ? COLORI[i - 1].hex : d), scuro = (h, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
// quello che serve ai modelli (boat3d.js, leggera.js). Dove non si e' scelto niente manca la voce, e resta il disegno di sempre
export function stile(s) {
  const o = typeof s === 'string' ? leggi(s) : s, parte = (k, q) => { const D = DISEGNI[k][o[k]]; return { d: o[k], c: D.c.map((h, i) => tinta(o[q + (i + 1)], h)) }; }, chi = q => { const giub = tinta(o[q + 'giub']), maglia = tinta(o[q + 'maglia']); return { giub, acc: maglia || (giub && scuro(giub, .68)), maglia, muta: tinta(o[q + 'muta']), capp: tinta(o[q + 'capp']) }; };
  return { naz: o.naz, num: o.num, gen: { ...parte('gen', 'g'), scelto: !!(o.g1 || o.g2) }, vele: { ...parte('vele', 'v'), scelto: !!o.v1, bandiera: !!o.band, segno: o.segno }, scafo: parte('scafo', 's'), helm: chi('t'), crew: chi('p') };
}

// ---------- che cosa e' aperto ----------
// tutto quello che si apre coi livelli, una cosa per livello: [{ da, che, i }]. che: colore, gen, vele, scafo, capo, bandiera
export const APERTURE = [...COLORI.map((q, i) => ({ da: q.da, che: 'colore', i, q })), ...Object.entries(DISEGNI).flatMap(([k, L]) => L.map((q, i) => ({ da: q.da, che: k, i, q }))), ...CAPI.map((q, i) => ({ da: q.da, che: 'capo', i, q })), { da: BANDIERA.da, che: 'bandiera', i: 0, q: BANDIERA }].filter(q => q.da > 1).sort((a, b) => a.da - b.da);
export const coloriAperti = l => COLORI.map((q, i) => (q.da <= l ? i + 1 : 0)).filter(Boolean);
// Una riga con dentro solo quello che questo livello e queste vittorie permettono: chi apre un salvataggio di un altro, o la prova, non resta a meta'. vinti: gli id dei campionati vinti
export function permesso(s, livello, vinti = []) {
  const o = leggi(s), col = i => (i && COLORI[i - 1].da > livello ? 0 : i); for (const [k, q, n] of [['gen', 'g', 3], ['vele', 'v', 2], ['scafo', 's', 2]]) { if (DISEGNI[k][o[k]].da > livello) o[k] = 0; for (let i = 1; i <= n; i++) o[q + i] = col(o[q + i]); }
  for (const q of ['t', 'p']) for (const c of CAPI) o[q + c.id] = c.da > livello ? 0 : col(o[q + c.id]); if (BANDIERA.da > livello) o.band = 0; if (o.segno && !vinti.includes(SEGNI[o.segno].di)) o.segno = 0; return scrivi(o);
}
