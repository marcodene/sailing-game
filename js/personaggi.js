// Gli avversari: dieci persone, sempre le stesse da una regata all'altra. Chi sono (nome, nazione, numero, colori), una riga su di loro, e i numeri che cambiano come navigano.
// Il carattere non tocca la fisica: dice al marinaio al computer (js/ai.js) che cosa preferisce e dove sbaglia. Quanto costa ogni sbaglio e' misurato (docs/FONTI.md). Nessun codice grafico, niente a caso.
import { clamp, lerp } from './wind.js';
import { SKILL } from './ai.js';
// via: secondi di anticipo (sopra zero rischia, sotto e' prudente); posto: dove vuole partire, -1 boa, 0 in mezzo, 1 comitato; avanti: metri piu' su o piu' giu' della fila
// corsia, poppa: fra quali bordi del campo resta, di bolina e in poppa: -1 la layline di sinistra, 1 quella di destra guardando il vento. salto: gradi di scarso che lo fanno virare; pausa: secondi fra una virata e l'altra
// vele, piatta: quanto sbaglia la randa e quanto si lascia sbandare con 7, 12 e 18 nodi: 0 niente, 1 perde il cinque o sei per cento; mani: manovre, 1 lente (sei per cento), sotto zero svelte
// stringe: gradi piu' largo o piu' stretto di bolina; scende: gradi piu' largo o piu' stretto col gennaker; issa, giu: secondi prima di issare, quanto prima della boa ammaina (1 come tutti); spinge: con tanto vento non molla
// spazio: quanto sta alla larga quando non ha la precedenza (1 come tutti); aria: quanto gli pesa l'aria sporca (m, s: moltiplicano) e quanto cerca di coprire chi ha davanti in poppa (uso)
export const PERSONE = [
  { id: 'greta', nome: 'Greta', naz: 'ITA', num: '3106', gen: ['#ffd02e', '#f3a712'], helm: '#f2c51c', crew: '#2b2f36', helmA: '#2b2f36', crewA: '#d9ac12', segno: '#ffd21f', riga: 'Sulla linea allo zero, dal lato della boa. Poi tutto a sinistra.',
    c: { via: 1.45, avanti: 4, posto: -1, corsia: [-1.3, -.45], poppa: [-1.3, -.2], salto: 10, vele: [.35, .25, .35], piatta: [0, .1, .3], mani: .1, issa: 1.4, spazio: .95 } },
  { id: 'jonas', nome: 'Jonas', naz: 'GER', num: '2571', gen: ['#2fb673', '#157a4b'], helm: '#2aa860', crew: '#e8ecec', helmA: '#12633a', crewA: '#2aa860', segno: '#22b04c', riga: 'Non ha fretta: vira sui salti di vento e sbaglia poco.',
    c: { via: -.8, posto: .15, corsia: [-.8, .8], poppa: [-.8, .8], salto: 5.5, pausa: 14, vele: [.05, 0, .05], piatta: [0, 0, 0], mani: -.1, spazio: 1.15 } },
  { id: 'bianca', nome: 'Bianca', naz: 'ITA', num: '1207', gen: ['#ff8fb8', '#d9558a'], helm: '#f585b4', crew: '#f4f2f3', helmA: '#a43c68', crewA: '#f585b4', segno: '#ff8cc4', riga: 'Con poca aria vola. Quando rinforza soffre.',
    c: { via: -.4, posto: .5, corsia: [-.35, .9], salto: 5, pausa: 15, vele: [0, .45, 1.1], piatta: [0, .5, 1.15], mani: 0, scende: 0 } },
  { id: 'tommaso', nome: 'Tommaso', naz: 'ITA', num: '1884', gen: ['#e8472b', '#b52a1a'], helm: '#d93a22', crew: '#8f1d10', helmA: '#6e140a', crewA: '#e2e5e6', segno: '#ee2419', riga: 'Più vento c’è, più va forte. Finché sta in piedi.',
    c: { via: .8, avanti: 2, posto: -.4, corsia: [-.95, .1], salto: 8, vele: [1.2, .45, 0], piatta: [.9, .3, 0], mani: .35, stringe: 1.5, scende: -4, spinge: 1, issa: 1, giu: .82, spazio: .85 } },
  { id: 'freya', nome: 'Freya', naz: 'DEN', num: '3320', gen: ['#9a5be0', '#6a34ab'], helm: '#8a4fd6', crew: '#d9d2ea', helmA: '#4c2585', crewA: '#8a4fd6', segno: '#7d3fe0', riga: 'Parte dal comitato, va a destra, manovra in un lampo.',
    c: { via: .3, posto: .85, corsia: [.12, .75], poppa: [.05, .8], salto: 5, pausa: 11, vele: [.3, .2, .3], piatta: [.1, .1, .15], mani: -1, issa: .7, giu: .88 } },
  { id: 'elia', nome: 'Elia', naz: 'ITA', num: '2045', gen: ['#6cc4ff', '#2f8fdc'], helm: '#5fb8f5', crew: '#1f3f66', helmA: '#1f5f96', crewA: '#5fb8f5', segno: '#74c8ff', riga: 'Prudente: parte dopo gli altri e sta alla larga da tutti.',
    c: { via: -5, avanti: -8, posto: .1, corsia: [-.8, .8], salto: 9, pausa: 20, vele: [.8, .8, .5], piatta: [.6, .5, .2], mani: .9, stringe: 2, scende: 4, issa: 5, giu: 1.3, spazio: 1.5, aria: { m: 3, s: 2, uso: 0 } } },
  { id: 'luca', nome: 'Luca', naz: 'SUI', num: '2718', gen: ['#ff8c1a', '#e06400'], helm: '#ff8a1c', crew: '#2e3338', helmA: '#8a4300', crewA: '#ff8a1c', segno: '#ff8410', riga: 'Ti sta addosso: copre e non cede un metro.',
    c: { via: 1, avanti: 1.5, posto: .3, corsia: [-.75, .45], salto: 7, pausa: 14, vele: [.45, .4, .5], piatta: [.2, .2, .35], mani: -.2, spazio: .72, aria: { m: 1, s: 1, uso: 1 } } },
  { id: 'nina', nome: 'Nina', naz: 'SLO', num: '1963', gen: ['#f03cb4', '#a8127a'], helm: '#e01fa0', crew: '#3a1230', helmA: '#74104f', crewA: '#ff8ad6', segno: '#e01fa0', riga: 'Stringe più di tutti e scappa dall’aria sporca.',
    c: { via: -1.6, posto: .65, corsia: [-.5, 1], salto: 6, pausa: 11, vele: [.15, .3, .5], piatta: [0, .1, .25], mani: .2, stringe: -3, spazio: 1.3, aria: { m: .35, s: .4, uso: 0 } } },
  { id: 'matteo', nome: 'Matteo', naz: 'ITA', num: '2902', gen: ['#2c3138', '#101317'], helm: '#22262c', crew: '#c9ced2', helmA: '#5a636c', crewA: '#22262c', segno: '#1a1d22', riga: 'Tutto a destra fino in fondo, qualunque vento faccia.',
    c: { via: .4, posto: 1, corsia: [.9, 1.3], poppa: [.55, 1.3], salto: 40, vele: [.5, .3, .25], piatta: [.2, .2, .2], mani: .2, spazio: 1 } },
  { id: 'sofie', nome: 'Sofie', naz: 'AUT', num: '1450', gen: ['#a51d47', '#5f0c27'], helm: '#8a1538', crew: '#e9d9c0', helmA: '#3f0817', crewA: '#8a1538', segno: '#8a1538', riga: 'Poggia e corre. Il gennaker è su prima di quello di tutti.',
    c: { via: -.2, posto: -.75, corsia: [-.85, -.05], salto: 8, vele: [.75, .2, .1], piatta: [.5, .15, .1], mani: 0, stringe: 4, scende: -3, issa: .3, giu: .9 } },
];
export const persona = id => PERSONE.find(p => p.id === id);
// Chi c'e' oggi. Con meno di dieci avversari il gruppo gira col seme del vento: lo stesso vento ritrova le stesse persone, un vento nuovo ne porta altre, e in poche regate si sono conosciuti tutti.
// Un campionato, dove i rivali devono restare gli stessi, li chiama per nome (Session: o.avversari)
export function scelti(seme, n) { const N = PERSONE.length, i = Math.abs(Math.imul((seme | 0) + 77, 2654435761) >>> 16) % N; return Array.from({ length: Math.min(n, N) }, (_, k) => GIRO[(i + k) % N]).map(persona); }
// l'ordine del giro: vicini fra loro caratteri diversi, cosi' anche in tre se ne incontrano tre
const GIRO = ['greta', 'jonas', 'tommaso', 'nina', 'elia', 'freya', 'luca', 'bianca', 'matteo', 'sofie'];
// quanto si vede uno sbaglio: randa piu' molla del giusto (frazione della corsa) e gradi di sbandamento che si lascia, perche' a uno costi il cinque o sei per cento con 7, 12 e 18 nodi
const MOLLA = [.080, .068, .033], SBANDA = [9.5, 7.7, 7.2], NODI = [7, 12, 18], fra = (v, kn) => (kn < NODI[1] ? lerp(v[0], v[1], clamp((kn - NODI[0]) / 5, 0, 1)) : lerp(v[1], v[2], clamp((kn - NODI[1]) / 6, 0, 1)));
// il livello scelto nel menu sposta tutti insieme: piu: sbagli in piu' per tutti, per: quanto contano quelli di ognuno, via: secondi alla partenza
const LIVELLO = { principiante: { piu: .55, per: 1.15, mani: .5, via: -3 }, buono: { piu: 0, per: 1, mani: 0, via: -1 }, esperto: { piu: 0, per: .45, mani: -.4, via: .2 } };
// Nei campionati (js/carriera.js) il livello e' un numero, non una delle tre parole: 0 principiante, 1 buono, 2 esperto, e in mezzo quello che sta in mezzo. Sotto zero, fino a -1, chi ha cominciato quest'anno: vele piu' molle, barca meno piatta, manovre lente, via in ritardo. parola: la piu' vicina, per chi conosce solo quelle. Zero preciso no: vorrebbe dire nessun avversario (Session)
const GRADI = ['principiante', 'buono', 'esperto'], fuso = (a, b, q) => (typeof a === 'number' ? lerp(a, b, q) : Array.isArray(a) ? a.map((x, i) => fuso(x, b[i], q)) : Object.fromEntries(Object.keys(a).map(k => [k, fuso(a[k], b[k], q)])));
export const parola = l => (typeof l === 'number' ? GRADI[clamp(Math.round(l), 0, 2)] : l);
const grado = (T, l) => { if (typeof l !== 'number') return T[l] || T.buono; const x = clamp(l, 0, 2), i = Math.floor(x); return x === i ? T[GRADI[i]] : fuso(T[GRADI[i]], T[GRADI[i + 1]], x - i); };
const acerbo = (L, l) => (l < 0 ? { ...L, piu: L.piu - .45 * Math.max(-1, l), mani: L.mani - .5 * Math.max(-1, l), via: L.via + 3 * Math.max(-1, l) } : L);
// quanto tardi si rientra dal trapezio: l'esperto non aspetta nessuno sbandamento (30 gradi), e fra il suo numero e quello degli altri non c'e' niente in mezzo
const mestiere = l => { const S = grado(SKILL, l); return typeof l === 'number' && l > 1 ? { ...S, tardi: SKILL[l > 1.5 ? 'esperto' : 'buono'].tardi } : S; };
// veste il marinaio al computer: ai (Computer), p la persona, livello, kn il vento della regata
export function indossa(ai, p, livello, kn) {
  const c = p.c, L = acerbo(grado(LIVELLO, livello), livello), S = mestiere(livello), v = clamp(fra(c.vele, kn) * L.per + L.piu, 0, 1.6), q = clamp(fra(c.piatta, kn) * L.per + L.piu, 0, 1.6), m = clamp((c.mani || 0) + L.mani, -1, 1.5), forte = clamp((kn - 12) / 5, 0, 1) * (c.spinge || 0);
  ai.k = { ...S, delay: S.delay * (ai.uso?.pronti ?? 1), noise: S.noise * lerp(.8, 1.5, clamp((v + q) / 2, 0, 1)), hmax: S.hmax + 5 * forte, aria: c.aria ? { m: S.aria.m * c.aria.m, s: S.aria.s * c.aria.s, uso: Math.max(S.aria.uso * (c.aria.uso ? 1 : 0), c.aria.uso) } : S.aria };
  ai.cazza = -v * fra(MOLLA, kn) + .07 * forte; ai.sbT = q > .02 ? lerp(5, fra(SBANDA, kn), q) : null; ai.up0 = c.stringe || 0; ai.dn0 = (c.scende || 0) * (forte > 0 ? 1 + .5 * forte : 1); ai.osa = 2 * forte;
  // con tanto vento si manovra meno: i bordi si allungano e i salti piccoli si lasciano andare
  { const V = clamp((kn - 12) / 6, 0, 1), piu = q => { if (!q || q[1] - q[0] >= 1.5) return q; const d = (1.5 - q[1] + q[0]) * V; return q[0] + q[1] > 0 ? [q[0] - d, q[1]] : [q[0], q[1] + d]; }; ai.modo = { ...c, corsia: piu(c.corsia), poppa: piu(c.poppa), salto: (c.salto ?? 7) * (1 + .6 * V), pausa: (c.pausa ?? 18) * (1 + .5 * V) }; }
  ai.voce = m > 0 ? lerp(.5, 1.6, m) : lerp(.5, .25, -m); ai.tk = m > 0 ? lerp(.64, .42, m) : lerp(.64, .74, -m); ai.issaT = (c.issa ?? 1.6) + Math.max(0, L.mani) * 3; ai.lateStart = L.via + c.via; return ai;
}
