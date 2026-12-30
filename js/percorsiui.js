// I percorsi a schermo: la riga del menu, e accanto a ogni nome il percorso disegnato in piccolo, col vento dall'alto. Lo stesso disegno sta nelle stanze online. Le misure sono quelle vere (js/percorsi.js); i ganci in main.js e in rete/schermi.js
import { PERCORSI, percorsoBuono, tracciato } from './percorsi.js';
import { T } from './lingua.js';
const HEX = c => '#' + c.toString(16).padStart(6, '0'), N = x => x.toFixed(1), W = 64, H = 54; // il disegno, in pixel
const fatti = new Map();
// il percorso visto dall'alto: la strada, le boe, le linee. Di bolina la strada fa zigzag
export function disegno(id, len = 260) {
  const k = id + len; if (fatti.has(k)) return fatti.get(k); const R = tracciato({ percorso: id, len, laps: 1, halfWidth: 20 }), q = p => { const [a, r] = R.ar(...p); return [r, -a]; }, G = R.disegno?.() || { via: [[0, 0], [R.len, 0], [-R.low, 0], [0, 0]].map(([a, r]) => R.pt(a, r)), su: [1, 0, 1] }, P = G.via.map(q), B = R.boe.map(b => [q(b.p), HEX(b.c)]), L = R.linee.map(l => [q(l.pin), q(l.com)]), riva = R.riva && id === 'lunga' ? R.riva.map(q) : null;
  const tutti = [...P, ...B.map(b => b[0]), ...L.flat()], x0 = Math.min(...tutti.map(p => p[0])), x1 = Math.max(...tutti.map(p => p[0])), y0 = Math.min(...tutti.map(p => p[1])), y1 = Math.max(...tutti.map(p => p[1])), z = Math.min((W - 10) / Math.max(1, x1 - x0), (H - 10) / Math.max(1, y1 - y0)), X = ([x, y]) => [W / 2 + (x - (x0 + x1) / 2) * z, H / 2 + (y - (y0 + y1) / 2) * z], pt = p => X(p).map(N).join(' ');
  let d = 'M' + pt(P[0]); for (let i = 1; i < P.length; i++) { if (G.su[i - 1]) { const [ax, ay] = P[i - 1], [bx, by] = P[i], l = Math.hypot(bx - ax, by - ay) * .16, m = f => [ax + (bx - ax) * f, ay + (by - ay) * f]; const p = m(.25), s = m(.75); d += 'L' + pt([p[0] - l, p[1]]) + 'L' + pt([s[0] + l, s[1]]); } d += 'L' + pt(P[i]); }
  const s = `<svg class="dper" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">` + (riva ? `<path class="acqua" d="M${riva.map(pt).join('L')}Z"/>` : '') + `<path class="strada" d="${d}"/>` + L.map(([a, b]) => `<path class="linea" d="M${pt(a)}L${pt(b)}"/>`).join('') + B.map(([p, c]) => { const [x, y] = X(p); return `<circle cx="${N(x)}" cy="${N(y)}" r="3.4" fill="${c}"/>`; }).join('') + '</svg>'; fatti.set(k, s); return s;
}
// i nomi coi disegni, dentro un gruppo di bottoni gia' fatto (uno per percorso, dataset.v dice quale)
export const decora = el => { el.classList.add('per'); for (const b of el.children) if (PERCORSI[b.dataset.v]) b.insertAdjacentHTML('afterbegin', disegno(b.dataset.v)); };
const PRONTI = ['bastone', 'trapezio', 'slalom', 'lunga', 'staffetta']; // quelli che si possono scegliere
export const scelto = (p, luogo) => percorsoBuono(PRONTI.includes(p) ? p : 'bastone', luogo);
export const nomi = () => Object.entries(PERCORSI).filter(([k]) => PRONTI.includes(k));
const RETE = ['bastone', 'trapezio', 'slalom', 'lunga', 'staffetta']; // e quelli che si possono scegliere in una stanza
export const inStanza = (p, luogo) => (RETE.includes(p) ? scelto(p, luogo) : 'bastone');
// la mappa della regata: dove sta il centro, metri est e nord, e quanti pixel fa un metro. Ci sta tutto il percorso, e se chi gioca ne esce la mappa gli va dietro. W, H: la mappa
export function quadro(R, b, W, H) {
  const Q = R.quadro_ ||= (() => { const P = [...R.boe.map(m => m.p), ...R.linee.flatMap(l => [l.pin, l.com])].map(p => R.ar(...p)), v = (i, f) => f(...P.map(p => p[i])); return { a: [v(0, Math.min), v(0, Math.max)], r: [v(1, Math.min), v(1, Math.max)] }; })();
  const Z = Math.min(.98, (W - 64) / (Q.r[1] - Q.r[0]), (H - 96) / (Q.a[1] - Q.a[0])), [a, r] = R.ar(b.x, b.y), segui = (c, x, m) => c + Math.sign(x - c) * Math.max(0, Math.abs(x - c) - m); return { Z, c: R.pt(segui((Q.a[0] + Q.a[1]) / 2, a, (H / 2 - 34) / Z), segui((Q.r[0] + Q.r[1]) / 2, r, (W / 2 - 24) / Z)) };
}
// i giri si scelgono solo dove hanno senso
export const conGiri = p => p === 'bastone' || p === 'trapezio' || !PERCORSI[p];
// una riga sola, e solo dove serve: dove si va, e quanto ci vuole col vento medio
const GIRI = ['Una bolina sotto le Busatte, poi la foce del Sarca e Torbole: circa 6 minuti.', 'Una bolina sotto le Busatte, poi San Nicolò ai piedi del Brione e ritorno: circa 9 minuti.', 'Dal Corno di Bo’ alla strada del Ponale, poi Torbole: circa 10 minuti.'];
export const spiega = (p, len, rete) => T({ staffetta: rete ? 'Squadre da due barche, una frazione a testa. I posti vuoti li prende il computer.' : 'Tre squadre da due barche, una frazione a testa. Tu fai la seconda.', lunga: GIRI[len <= 200 ? 0 : len <= 300 ? 1 : 2] }[p] || '');
