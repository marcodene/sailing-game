// Dalla scheda di una barca (js/barche/) ai numeri che servono a ogni passo. Si calcolano una volta per scheda, non una volta per barca: undici barche uguali li hanno in comune.
// Nessun codice grafico, nessun numero di una barca in particolare.
import { clamp, lerp, smooth } from './wind.js';
import { formaRanda, TIPI } from './vele.js';
import { carena, archimede, riposo } from './carena.js';
const RA = 1.225, RW = 1000, G9 = 9.81, D = Math.PI / 180, fatte = new WeakMap();

export function ricava(S) {
  const c = fatte.get(S); if (c) return c; const R = S.randa, main = S.main, jib = S.jib || [], gen = S.gen || [], K = { S, nm: main.length, nj: jib.length, ng: gen.length, due: S.persone > 1, tipo: TIPI[R.tipo || 'steccata'], ...formaRanda(R) };
  // il vento cresce con l'altezza (esponente 0,11 sul mare): quanto ne prende ogni striscia rispetto a tre metri
  const su = L => L.map(s => Math.pow(s.z / 3, .11)); K.hm = su(main); K.hj = su(jib); K.hg = su(gen);
  // e dove sta la sua inferitura
  K.xm = main.map(s => S.alb(s.z)); K.xj = jib.map(s => S.str(s.z)); K.xg = gen.map(s => S.gx(s.z));
  if (S.gennaker) K.lr2 = S.gennaker.largo2 ?? S.gennaker.largo ** 2;
  K.cime = [main, jib, gen].map(L => L.reduce((m, s) => Math.max(m, s.z), 0));

  // quanto pesa quello che gira col boma. In piu' l'aria che la vela sposta: ce n'e' piu' che vela, e quando la vela si ferma di colpo le arriva addosso.
  // g: kg per metro dall'albero, z: gli stessi per la quota, I: inerzia attorno all'albero; ag, az, aI: l'aria
  const G = K.gira = { kg: 0, g: 0, z: 0, I: S.boma.I, ag: 0, az: 0, aI: 0 }; for (const [m, r, z] of S.boma.pezzi) { G.kg += m; G.g += m * r; G.z += m * r * z; G.I += m * r * r; }
  for (const s of main) { const m = RA * Math.PI / 4 * s.c * s.a; G.ag += m * s.c / 2; G.az += m * s.c / 2 * s.z; G.aI += m * s.c * s.c * .28; }

  // La randa a barca coricata: metri quadri che l'acqua non lascia passare. Quattro pezzi di vela per ogni quota: [quota, distanza dall'albero, metri quadri]
  const T = K.tela = main.flatMap(s => [.125, .375, .625, .875].map(r => [s.z, s.c * r, s.a / 4])), atela = T.reduce((a, q) => a + q[2], 0), sotto = K.sotto = new Float64Array(T.length);
  // quanta randa sta sott'acqua (0..1), da sbandamento e angolo del boma. Coricata la barca galleggia 16 cm piu' alta
  K.immersa = (sb, boom) => { const s = Math.sign(sb) || 1, c = Math.cos(sb), f = Math.abs(Math.sin(sb)), l = Math.sin(boom * s) * f; let a = 0; for (let i = 0; i < T.length; i++) a += T[i][2] * (sotto[i] = smooth(0, .12, T[i][1] * l - .16 * f - T[i][0] * c)); return a / atela; };

  // lo scafo a fette. xf dove stanno, af e bf superficie al galleggiamento e quanto cresce affondando, dp altezza di costruzione, mf massa d'acqua di mezzo cilindro, l3 per il raddrizzamento; im: la fetta di mezzo
  const forma = S.scafo.forma, C = forma ? carena(forma.sez) : null, F = K.fette = S.scafo.fette || { n: C.n, d: C.d, x0: C.x0, k: C.k, p: C.p, l: C.l, w: C.w, g: C.g, r: C.r }, n = K.nf = F.n; K.im = n >> 1; K.xf = F.k.map((_, i) => F.x0 + i * F.d); K.af = F.l.map(l => 2 * l * F.d); K.bf = F.l.map((l, i) => 2.6 * (F.w[i] - l) * F.d); K.dp = F.g.map((g, i) => g - F.k[i]); K.mf = F.l.map(l => RW * Math.PI / 2 * l * l * F.d); K.l3 = F.l.map(l => l ** 3); K.sl = F.l.reduce((a, l) => a + l, 0); K.sl3 = K.l3.reduce((a, l) => a + l, 0);
  // mezza larghezza della coperta, e quota della falchetta, in un punto qualsiasi: a prua si stringe
  const dove = x => clamp((x - F.x0) / F.d, 0, n - 1.001); K.bordoY = x => { const q = dove(x), i = Math.floor(q); return lerp(F.w[i], F.w[i + 1], q - i); }; K.falchetta = x => { const q = dove(x), i = Math.floor(q); return lerp(F.g[i], F.g[i + 1], q - i); };

  K.bordo = S.beam / 2; // mezza larghezza massima
  // barca coricata: le strade di chi le nuota attorno e i posti da seduto sono scritti per il 29er (mezza larghezza ,885, prua a 2,30, specchio a -2,15); sulle altre si spostano di quanto sono piu' lunghe e piu' larghe
  { const l = K.largo = K.bordo / .885, dl = K.bordo - .885, dp = S.bowX - 2.30, ds = S.sternX + 2.15; K.giro = (x, y) => [x > .5 ? x + dp : x < -1.9 ? x + ds : x, Math.abs(y) > .9 ? y + Math.sign(y) * dl : y * l]; }
  K.corpo = [26, 27, 12].map(m => m * S.mMan / 65); // i chili di chi e' appeso al filo: anche, spalle con testa e braccia, gambe (js/cavo.js)
  // le ali: da dove a dove lungo la barca, quanto larghe, e fra che quote ci si sbatte contro. Chi e' in acqua si tiene al loro bordo, chi non ne ha alla falchetta
  { const A = S.ali; K.ala = A ? (x, z) => (x > A.da && x < A.a && z > A.sotto ? Math.min(A.y, A.y0 + (z - A.sotto) * A.apre) : 0) : () => 0; K.latoY = A ? x => (x > A.da && x < A.a ? A.y : K.bordoY(x)) : K.bordoY;
    K.bordoAlto = A ? x => (x > A.da && x < A.a ? S.ingombro.bordo : K.falchetta(x)) : K.falchetta; } // a che quota sta il bordo su cui ci si siede e si punta i piedi: quello dell'ala, o la falchetta
  K.dueFili = S.trapezi > 1; K.fuoriH = K.dueFili ? S.yTrapH : S.yCinghie; K.fuoriC = K.due ? S.yTrap : 0; // il timoniere va al trapezio anche lui? E fin dove arriva il peso di ognuno, tutto fuori
  K.aggancia = S.aggancia ?? .72; K.agganciaH = S.agganciaH ?? K.aggancia; K.sporge = S.sporge ?? .82; K.centro = S.centro ?? .75;
  K.quota = typeof S.zMan === 'function' ? y => S.zMan(Math.abs(y)) : () => S.zMan; // a che altezza sta il peso di chi e' seduto a y metri dalla mezzeria
  K.board = S.board || pinna(S); K.q0 = [.025, .021]; // q0: quota e assetto (metri, radianti) con cui sta sull'acqua ferma
  if (C) formule(S, K, C, forma);
  // quanto tiene lo scafo da solo a pt radianti, come lo sente chi lo tiene dritto coi pesi (js/ai.js, js/recupero.js)
  else { const R = S.rollio, [m, z] = R.sente; K.tiene = pt => -Math.sign(pt) * m * G9 * R.yB * Math.tanh(Math.abs(pt) / D / R.aB) + z * Math.sin(pt); }

  // la scheda in uso non si tocca piu': chi copia le barche la lascia in comune (copia, js/flotta.js)
  fatte.set(S, Object.freeze(K)); Object.freeze(S); return K;
}

// --- chi non ha curve messe a mano (scafo.tipo 'formule'): quello che serve a js/moto.js e js/carena.js, ricavato dalla forma dello scafo e dai pesi ---------------------
function formule(S, K, C, forma) {
  const P = S.persone, m = S.mBoat + P * S.mMan, hx = [S.xTim(0), P > 1 ? S.xPro(0) : 0], xg = (S.mBoat * S.xg + S.mMan * (hx[0] + hx[1])) / m, g = K.fette.g[C.n >> 1], q = riposo(C, m, xg); K.q0 = [q.quota, q.assetto];
  // il frangente: come sul 29er, in proporzione al fianco e alla prua che gli si mettono davanti
  K.H = Object.freeze({ C, T: forma.onda, L: forma.L, S: forma.S, m0: forma.kg, ponte: S.scafo.ponte ?? .85, tara: S.scafo.tara || null, fra: { x: 34 * S.beam * g / .83, y: 150 * S.L * g / 2.08, z: .55 * g / .468, aria: .35 } }); K.v23 = Math.pow(forma.kg / RW, 2 / 3);
  // rollio: quello che smorza oltre a pale e vele. Onda e vortici dello scafo, gambe e busto di chi e' a bordo, velocita': in proporzione al 29er (stima); e quanto frena la vela sott'acqua a barca coricata
  { const s = m * (2 * Math.max(...C.l)) ** 2 / 251, z2 = S.main.reduce((a, q) => a + q.a * q.z * q.z, 0); K.smRol = [35 * s, 80 * P * S.mMan * S.yCinghie ** 2 / 143, 8 * s, 26 * z2]; K.smFuori = 80 * S.mMan / 143; /* con due trapezi conta dove sta ognuno: tanto di piu' quanto piu' e' fuori, al quadrato; mai meno che sul 29er */ K.smImb = 50 * (forma.L / 4.23) ** 3 * m / 220; }
  // la curva dei momenti: a ogni sbandamento la barca carica galleggia dove deve, e si guarda quanto raddrizza lo scafo. Ogni due gradi, N m, sopra zero raddrizza
  const T = [], N = 60, w = {}; for (let i = 0; i <= N; i++) { riposo(C, m, xg, i * 2 * D, w); T.push(-archimede(C, w.quota, w.assetto, i * 2 * D).K); } K.raddrizza = T; const da = h => { const j = clamp(Math.abs(h) / 2, 0, N - .001), i = Math.floor(j); return lerp(T[i], T[i + 1], j - i); }, pesa = h => S.mBoat * G9 * S.rollio.zg * Math.sin(h * D);
  K.regge = h => da(h) - pesa(h); // gradi -> quanto tiene la barca vuota di persone, N m
  K.tiene = pt => -Math.sign(pt) * K.regge(Math.abs(pt) / D); // la stessa cosa, col segno di chi la sente
  // fine: da quanti gradi in poi la barca va giu' anche con tutti fuori, alle cinghie o dove ce ne sono due al trapezio: li' finisce il momento che raddrizza
  { const y = K.dueFili ? (K.fuoriH + K.fuoriC) / 2 : S.yCinghie, z = K.quota(y), tutti = h => K.regge(h) + P * S.mMan * G9 * (y * Math.cos(h * D) - z * Math.sin(h * D)); let h = 20; while (h < 118 && tutti(h) > 0) h += .5; K.fine = h; }
}
// la deriva di una scheda che ha le pale a una a una, coi nomi che usa chi fa i conti sulle regolazioni (js/regola.js)
function pinna(S) { const p = S.pale.find(q => q.che === 'deriva' && !q.ali), b = p.alto - p.basso; return Object.freeze({ A: b * p.c, x: p.x, d: -(p.alto + p.basso) / 2, AR: b / p.c * 2, su: -p.alto, corsa: b / 2, resta: p.resta }); }
