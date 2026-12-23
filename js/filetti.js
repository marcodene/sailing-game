// Che cosa dicono i filetti della randa, in una parola e un perche'. Legge la fisica, non la cambia.
import { clamp, smooth } from './wind.js';
const D = Math.PI / 180, AR = [2.75, 2.55, 2.15, 1.45], TOT = 8.9;
export function readTells(b) {
  const T = b.tt.main, a = Math.abs(b.TWA) / D, heel = b.heelLee / D; let lu = 0, st = 0; T.forEach((t, i) => { lu += t.lu * AR[i] / TOT; st += t.st * AR[i] / TOT; }); const top = T[3], lo = (T[0].lu + T[1].lu) / 2, sIn = b.sMain; const R = (id, parola, perche) => ({ id, parola, perche, lu, st });
  if (b.mode !== 'sail') return R('no', '', ''); if (a < 27) return R('prua', 'Poggia', 'Prua al vento: la vela sbatte e non spinge'); if (a > 158) return R('poppa', 'Poppa piena', 'Qui i filetti non dicono niente: orza un po’ e tornano a correre');
  if (lu > .42) { if (heel > 11) return R('scarica', 'Così, scarica', 'Ballano sopravvento: stai buttando via la raffica'); if (a < 50 && sIn > .80) return R('poggia', 'Poggia un filo', 'Ballano sopravvento: prua troppo vicina al vento'); 
    // la randa e' lasca perche' la barca non regge di piu': prima il peso, poi la scotta
    if (a < 115 && b.q.sb > 650 && b.q.sb > b.q.ra - 260) return b.q.ra < b.rm * .86 ? R('peso', 'Fuori il peso', 'Ballano sopravvento: più peso fuori, poi puoi cazzare') : R('forte', 'Tieni così', 'Vento forte e peso già tutto fuori: un po’ di ballo è giusto');
    return R('cazza', 'Cazza', 'Ballano sopravvento: randa troppo lasca'); }
  if (st > .55 && a > 92 && sIn < .21) return R('piena', 'Randa già aperta', 'Più fuori non va: a questa andatura la vela spinge e basta');
  if (st > .55) { if (a < 62 && sIn > .90 && a > 47) return R('orza', 'Orza o lasca', 'Ballano sottovento: aria staccata, sei troppo poggiato'); return R('lasca', 'Lasca', 'Ballano sottovento: randa troppo cazzata'); }
  if (top.lu > .55 && lo < .25) return R('alto-lu', 'Più vang', 'Balla solo quello in alto: la penna è troppo aperta'); if (top.st > .6 && st < .45) return R('alto-st', 'Lasca un dito', 'Stalla solo in alto: penna troppo chiusa'); return R('bene', 'A posto', 'Corrono tutti dritti: vela regolata bene');
}
// una parola alla volta, senza sfarfallare
export class TellReader { constructor() { this.cur = null; this.t = 0; } step(b, dt) { const r = readTells(b); if (!this.cur || r.id === this.cur.id) { this.cur = r; this.t = 0; } else if ((this.t += dt) > (r.id === 'no' ? 0 : .55)) { this.cur = r; this.t = 0; } return this.cur; } }
// disegno: la randa vista da sopravvento, tre coppie di filetti e i nastrini in balumina
export function drawTells(g, W, H, b, t) {
  const w = b.windSide, X = x => (w > 0 ? W - x : x), T = b.tt.main; g.clearRect(0, 0, W, H); const x0 = 22, top = 10, bot = H - 14, foot = W * .74, ch = v => foot * (1 - .42 * v - .30 * v ** 4) - x0 * .2;
  g.fillStyle = 'rgba(214,228,236,.20)'; g.strokeStyle = 'rgba(242,247,246,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(x0), bot); g.lineTo(X(x0), top); for (let i = 0; i <= 12; i++) { const v = 1 - i / 12; g.lineTo(X(x0 + ch(v) * (v > .9 ? 1 - (v - .9) * 6 : 1)), bot + (top - bot) * v); } g.closePath(); g.fill(); g.stroke(); g.lineWidth = 6; g.strokeStyle = '#0d1417'; g.beginPath(); g.moveTo(X(x0), bot + 6); g.lineTo(X(x0), top - 4); g.stroke();
  const thr = (x, y, L, k, col, ph, lw, a) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(X(x), y); let px = x, py = y; const n = 9; for (let j = 1; j <= n; j++) { const u = j / n, an = (.07 + 1.25 * k) * (Math.sin(t * 11 - u * 5 + ph) * .6 + Math.sin(t * 17.3 - u * 7 + ph * 2) * .4) * (.3 + u) - k * .5 * Math.sin(t * 2.1 + ph); px += Math.cos(an) * L / n * (1 - .35 * k); py += Math.sin(an) * L / n; g.lineTo(X(px), py); } g.stroke(); g.globalAlpha = 1; };
  const zi = v => { const q = clamp(v * 3.2, 0, 2.999), i = q | 0, f = q - i, m = k => T[i][k] * (1 - f) + T[i + 1][k] * f; return { lu: m('lu'), st: m('st') }; }, cW = w > 0 ? '#2ee07c' : '#ff4257', cL = w > 0 ? '#ff4257' : '#2ee07c';
  [.16, .46, .74].forEach((v, r) => { const y = bot + (top - bot) * v, q = zi(v), x = x0 + 12 + ch(v) * .10, L = 46; thr(x, y + 7, L, q.st, cL, r * 2 + 1, 4, .55); thr(x, y - 5, L, q.lu, cW, r * 2, 5, 1); }); [.30, .60, .88].forEach((v, r) => { const q = zi(Math.min(v, .93)); thr(x0 + ch(v), bot + (top - bot) * v, 26, clamp(q.st + q.lu * .3, 0, 1), '#f4ff2e', r + 7, 4, 1); });
}
