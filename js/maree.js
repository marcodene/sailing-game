// I trattini della corrente sulle mappe viste dall'alto, come sulla carta delle maree: verso e lunghezza sono quelli dell'acqua in quel momento. Da una parte il fiume, dall'altra l'acqua ferma: si vede senza leggere niente. Tenui e radi: barche, boe e raffiche vengono prima
import { bordo } from './luoghi.js';
const SEC = 26, o = {}, q = {}; // SEC: quanta strada fa l'acqua in tanti secondi, tanto e' lungo il trattino
// g: il disegno, W per H punti; C: la corrente; L: il luogo (sulla terra niente); t: secondi di partita; passo: ogni quanti punti; mondo(px, py): dove cade quel punto, metri; schermo(vx, vy): da metri a punti, spess: quanto sono spessi
export function trattini(g, C, L, t, W, H, passo, mondo, schermo, spess = 2.2) {
  g.save(); g.lineCap = g.lineJoin = 'round'; g.lineWidth = spess; g.strokeStyle = 'rgba(206,236,242,.42)'; g.beginPath();
  for (let j = 0, py = passo * .62; py < H; j++, py += passo * .87) for (let px = passo * (j & 1 ? .75 : .25); px < W; px += passo) {
    const [x, y] = mondo(px, py); if (L?.riva && bordo(L, x, y, o).d < 15) continue; C.in(x, y, t, q); const [u, v] = schermo(q.cx * SEC, q.cy * SEC), l = Math.hypot(u, v); if (l < 2) continue;
    const ex = u / l, ey = v / l, X = px + u / 2, Y = py + v / 2, a = Math.min(2.1 * spess, .5 * l); g.moveTo(px - u / 2, py - v / 2); g.lineTo(X, Y); g.moveTo(X - (ex + ey) * a, Y - (ey - ex) * a); g.lineTo(X, Y); g.lineTo(X - (ex - ey) * a, Y - (ey + ex) * a); }
  g.stroke(); g.restore();
}
