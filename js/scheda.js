// Dalla scheda di una barca (js/barche/) ai numeri che servono a ogni passo. Si calcolano una volta per scheda, non una volta per barca: undici barche uguali li hanno in comune.
// Nessun codice grafico, nessun numero di una barca in particolare.
import { clamp, lerp, smooth } from './wind.js';
import { formaRanda } from './vele.js';
const RA = 1.225, RW = 1000, G9 = 9.81, D = Math.PI / 180, fatte = new WeakMap();

export function ricava(S) {
  const c = fatte.get(S); if (c) return c; const R = S.randa, main = S.main, jib = S.jib || [], gen = S.gen || [], K = { S, nm: main.length, nj: jib.length, ng: gen.length, due: S.persone > 1, ...formaRanda(R) };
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
  const F = S.scafo.fette, n = K.nf = F.n; K.im = n >> 1; K.xf = F.k.map((_, i) => F.x0 + i * F.d); K.af = F.l.map(l => 2 * l * F.d); K.bf = F.l.map((l, i) => 2.6 * (F.w[i] - l) * F.d); K.dp = F.g.map((g, i) => g - F.k[i]); K.mf = F.l.map(l => RW * Math.PI / 2 * l * l * F.d); K.l3 = F.l.map(l => l ** 3); K.sl = F.l.reduce((a, l) => a + l, 0); K.sl3 = K.l3.reduce((a, l) => a + l, 0);
  // mezza larghezza della coperta, e quota della falchetta, in un punto qualsiasi: a prua si stringe
  const dove = x => clamp((x - F.x0) / F.d, 0, n - 1.001); K.bordoY = x => { const q = dove(x), i = Math.floor(q); return lerp(F.w[i], F.w[i + 1], q - i); }; K.falchetta = x => { const q = dove(x), i = Math.floor(q); return lerp(F.g[i], F.g[i + 1], q - i); };

  // quanto tiene lo scafo da solo a pt radianti, come lo sente chi lo tiene dritto coi pesi (js/ai.js, js/recupero.js)
  { const R = S.rollio, [m, z] = R.sente; K.tiene = pt => -Math.sign(pt) * m * G9 * R.yB * Math.tanh(Math.abs(pt) / D / R.aB) + z * Math.sin(pt); }
  K.bordo = S.beam / 2; // mezza larghezza massima

  // la scheda in uso non si tocca piu': chi copia le barche la lascia in comune (copia, js/flotta.js)
  fatte.set(S, Object.freeze(K)); Object.freeze(S); return K;
}
