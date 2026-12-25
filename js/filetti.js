// Che cosa dicono i filetti, in una parola e un perche'. Legge la fisica, non la cambia.
// Di bolina stretta comandano quelli del fiocco: fiocco cazzato al massimo e fermo, si cerca la rotta coi due filetti paralleli. Altrove si guarda la randa.
import { clamp, lerp } from './wind.js';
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
export const inBolina = b => b.mode === 'sail' && !b.dn.albero && b.hoist < .05 && Math.abs(b.TWA) < 63 * D;
export function readJib(b) {
  const J = b.tt.jib, a = Math.abs(b.TWA) / D, heel = b.heelLee / D, lu = (J[0].lu + J[1].lu) / 2, st = (J[0].st + J[1].st) / 2, R = (id, parola, perche) => ({ id: 'j' + id, parola, perche, lu, st, jib: true });
  if (a < 27) return R('prua', 'Poggia', 'Prua al vento: il fiocco sbatte'); if (b.sJib < .88 && a < 54) return R('cazza', 'Cazza il fiocco', 'Di bolina va cazzato al massimo, poi non si tocca più');
  if (lu > .34) return heel > 13 ? R('raf', 'Bene in raffica', 'Orzando il filetto sopravvento si alza: così scarichi') : R('poggia', 'Poggia un filo', 'Balla il filetto sopravvento: sei troppo stretto');
  if (st > .34) return R('orza', 'Orza un filo', 'Balla il filetto sottovento: sei troppo largo'); return R('bene', 'Bolina giusta', 'I due filetti del fiocco corrono paralleli: tieni questa rotta');
}
// una parola alla volta, senza sfarfallare
export class TellReader { constructor(f = readTells) { this.f = f; this.cur = null; this.t = 0; } step(b, dt) { const r = this.f(b); if (!this.cur || r.id === this.cur.id) { this.cur = r; this.t = 0; } else if ((this.t += dt) > (r.id === 'no' ? 0 : .5)) { this.cur = r; this.t = 0; } return this.cur; } }
const filo = (g, X, x, y, L, k, col, ph, lw, a, t, vel = 1) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(X(x), y); let px = x, py = y; const n = 9; for (let j = 1; j <= n; j++) { const u = j / n, an = (.05 + 1.25 * k) * (Math.sin(t * 11 * vel - u * 5 + ph) * .6 + Math.sin(t * 17.3 * vel - u * 7 + ph * 2) * .4) * (.3 + u) - k * .5 * Math.sin(t * 2.1 + ph); px += Math.cos(an) * L / n * (1 - .35 * k); py += Math.sin(an) * L / n; g.lineTo(X(px), py); } g.stroke(); g.globalAlpha = 1; };
// disegno: la randa vista da sopravvento, tre coppie di filetti e i nastrini in balumina
export function drawTells(g, W, H, b, t) {
  const w = b.windSide, X = x => (w > 0 ? W - x : x), T = b.tt.main; g.clearRect(0, 0, W, H); const x0 = 22, top = 10, bot = H - 14, foot = W * .74, ch = v => foot * (1 - .42 * v - .30 * v ** 4) - x0 * .2;
  g.fillStyle = 'rgba(214,228,236,.20)'; g.strokeStyle = 'rgba(242,247,246,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(x0), bot); g.lineTo(X(x0), top); for (let i = 0; i <= 12; i++) { const v = 1 - i / 12; g.lineTo(X(x0 + ch(v) * (v > .9 ? 1 - (v - .9) * 6 : 1)), bot + (top - bot) * v); } g.closePath(); g.fill(); g.stroke(); g.lineWidth = 6; g.strokeStyle = '#0d1417'; g.beginPath(); g.moveTo(X(x0), bot + 6); g.lineTo(X(x0), top - 4); g.stroke();
  const zi = v => { const q = clamp(v * 3.2, 0, 2.999), i = q | 0, f = q - i, m = k => T[i][k] * (1 - f) + T[i + 1][k] * f; return { lu: m('lu'), st: m('st') }; }, cW = w > 0 ? '#2ee07c' : '#ff4257', cL = w > 0 ? '#ff4257' : '#2ee07c';
  [.16, .46, .74].forEach((v, r) => { const y = bot + (top - bot) * v, q = zi(v), x = x0 + 12 + ch(v) * .10, L = 46; filo(g, X, x, y + 7, L, q.st, cL, r * 2 + 1, 4, .55, t); filo(g, X, x, y - 5, L, q.lu, cW, r * 2, 5, 1, t); }); [.30, .60, .88].forEach((v, r) => { const q = zi(Math.min(v, .93)); filo(g, X, x0 + ch(v), bot + (top - bot) * v, 26, clamp(q.st + q.lu * .3, 0, 1), '#f4ff2e', r + 7, 4, 1, t); });
}
// il fiocco da vicino: le due coppie che decidono la bolina. Pieno = sopravvento, trasparente = sottovento, visto attraverso il film
export function drawJib(g, W, H, b, t) {
  const w = b.windSide, X = x => (w > 0 ? W - x : x), J = b.tt.jib, cW = w > 0 ? '#2ee07c' : '#ff4257', cL = w > 0 ? '#ff4257' : '#2ee07c'; g.clearRect(0, 0, W, H); const luff = v => lerp(24, 78, v), y = v => lerp(H - 10, 10, v), leech = v => lerp(W * .98, W * .60, v);
  g.fillStyle = 'rgba(214,228,236,.22)'; g.beginPath(); g.moveTo(X(luff(0)), y(0)); g.lineTo(X(luff(1)), y(1)); g.lineTo(X(leech(1)), y(1)); g.lineTo(X(leech(0)), y(0)); g.closePath(); g.fill(); g.strokeStyle = '#ff5a34'; g.lineWidth = 5; g.beginPath(); g.moveTo(X(luff(0)), y(0)); g.lineTo(X(luff(1)), y(1)); g.stroke();
  [.27, .71].forEach((v, r) => { const q = J[r], Y = y(v), x = luff(v) + 24, L = 104, ok = q.lu < .34 && q.st < .34; if (ok) { g.fillStyle = 'rgba(143,240,189,.20)'; g.beginPath(); const x1 = X(x - 10), x2 = X(x + L + 12); g.roundRect(Math.min(x1, x2), Y - 24, Math.abs(x2 - x1), 48, 10); g.fill(); } g.fillStyle = 'rgba(16,26,36,.9)'; g.beginPath(); g.arc(X(x), Y - 9, 5, 0, 7); g.fill(); g.beginPath(); g.arc(X(x), Y + 9, 5, 0, 7); g.fill(); filo(g, X, x, Y + 9, L, q.st, cL, r * 2 + 1, 6, .62, t, .9); filo(g, X, x, Y - 9, L, q.lu, cW, r * 2, 8, 1, t, .9); });
}
// La finestra delle regolazioni. Quattro altezze della randa viste dall'alto, prua a sinistra e vento sempre da sopra: la freccia e' il vento che arriva davvero a quell'altezza, la curva e' la vela, l'arco verde e' dove dovrebbe stare la balumina adesso (regola.js).
// La scotta sposta tutte le lancette insieme, il vang chiude quelle in alto, il cunningham le apre, la tesabase smagrisce quelle in basso
export const TOLL = [3.5, 3.5, 4, 5].map(x => x * D); // quanto e' largo il verde, dal basso in alto
export const fuori = (m, i) => { const e = m.ora[i] - m.ang[i]; return Math.abs(e) < TOLL[i] ? 0 : Math.sign(e); }; // 1 troppo aperta, -1 troppo chiusa
// quanto la parte alta e' piu' aperta (gradi, positivi) o piu' chiusa del dovuto, rispetto a quella bassa: e' lo svergolamento, quello che si governa con vang e cunningham
export const svergola = m => { const e = i => (m.ora[i] - m.ang[i]) / D; return (e(3) + e(2) - e(1) - e(0)) / 2; };
// di piu', di meno o a posto, per la regolazione appena toccata: dice quello che si vede nel disegno
export const COSTA = [.018, .011]; // quanta spinta deve costare una regolazione sbagliata perche' lo si dica, e quando si smette
export function leggiRegola(k, b, m, prima = '') {
  if (b.mode !== 'sail') return { id: '', parola: '', perche: '' }; const t = svergola(m), F = [0, 1, 2, 3].map(i => fuori(m, i)), p = m.perde[k], R = (id, parola, perche) => ({ id, parola, perche }), piu = c => R('piu', 'Ancora', c), meno = c => R('meno', 'Troppo', c);
  if (Math.abs(p) > (prima === (p > 0 ? 'piu' : 'meno') ? COSTA[1] : COSTA[0])) {
    if (k === 'vang') return p > 0 ? piu(t > 2.2 ? 'In alto la vela è troppo aperta' : 'Appena laschi la randa, in alto si apre tutta') : meno('In alto la vela è troppo chiusa');
    if (k === 'cun') return p > 0 ? piu('In alto la vela è troppo grassa') : meno('In alto la vela è troppo aperta');
    return p > 0 ? piu('In basso la vela è troppo grassa') : meno('In basso la vela è troppo piatta'); }
  return R('bene', 'A posto', F[0] && F[0] === F[1] ? (F[0] > 0 ? 'Adesso cazza la randa' : 'Adesso lasca la randa') : ''); // questa va bene: se tutta la vela e' fuori dal verde, il resto lo fa la scotta
}
export function drawForma(g, W, H, b, m, t, k) {
  g.clearRect(0, 0, W, H); const K = W * .245, x0 = W * .31, T = b.tt.main, bs = Math.sign(b.boom) || 1, gira = a => { while (a < -Math.PI / 2) a += 2 * Math.PI; while (a > Math.PI * 1.5) a -= 2 * Math.PI; return a; }; g.lineCap = g.lineJoin = 'round';
  const passo = (H - 160) / 3; for (let r = 0; r < 4; r++) { const i = 3 - r, c = [2.25, 1.95, 1.55, 1.05][i] * K, y0 = 62 + r * passo, q = m.vista, dir = a => [Math.cos(a - q), Math.sin(a - q)], w = gira(T[i].vento * bs), e = fuori(m, i);
    // mezzeria della barca: di qui si contano gli angoli
    { const [ux, uy] = dir(0); g.strokeStyle = 'rgba(242,247,246,.26)'; g.lineWidth = 2; g.setLineDash([6, 8]); g.beginPath(); g.moveTo(x0 - ux * 22, y0 - uy * 22); g.lineTo(x0 + ux * c * 1.05, y0 + uy * c * 1.05); g.stroke(); g.setLineDash([]); }
    // il verde
    { const a = m.ang[i] - q; g.strokeStyle = e ? 'rgba(143,240,189,.55)' : '#8ff0bd'; g.lineWidth = 9; g.beginPath(); g.arc(x0, y0, c + 9, a - TOLL[i], a + TOLL[i]); g.stroke(); }
    // il vento di questa altezza
    { const [ux, uy] = dir(w), L = clamp(W * .09 + T[i].V * W * .009, W * .11, W * .22), x1 = x0 - ux * 13, y1 = y0 - uy * 13; g.strokeStyle = g.fillStyle = '#ffd24a'; g.lineWidth = 5; g.beginPath(); g.moveTo(x1 - ux * L, y1 - uy * L); g.lineTo(x1 - ux * 12, y1 - uy * 12); g.stroke(); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - ux * 17 - uy * 8, y1 - uy * 17 + ux * 8); g.lineTo(x1 - ux * 17 + uy * 8, y1 - uy * 17 - ux * 8); g.fill(); }
    // tesabase e cunningham decidono anche quanto la vela e' grassa, una in basso e l'altro in alto: in verde, a puntini, la pancia giusta
    if (k === 'out' && i < 2 || k === 'cun' && i > 1) { const [ux, uy] = dir(m.ora[i]), fr = (.045 + .085 * m.grassoV[i]) * c; g.strokeStyle = 'rgba(143,240,189,.75)'; g.lineWidth = 3; g.setLineDash([3, 8]); g.beginPath(); g.moveTo(x0, y0); for (let j = 1; j <= 14; j++) { const u = j / 14, h = fr * (u < .42 ? 1 - ((.42 - u) / .42) ** 2 : 1 - ((u - .42) / .58) ** 2); g.lineTo(x0 + ux * c * u - uy * h, y0 + uy * c * u + ux * h); } g.stroke(); g.setLineDash([]); }
    // la vela: corda vera, grasso vero, e l'inferitura che sbatte quando prende aria dall'altra parte
    { const [ux, uy] = dir(m.ora[i]), fr = (.045 + .085 * m.grasso[i]) * c, lu = clamp(T[i].lu, 0, 1); g.strokeStyle = e ? '#ffb04a' : '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, y0); for (let j = 1; j <= 14; j++) { const u = j / 14, av = Math.exp(-(((u - .16) / .16) ** 2)) * lu, h = fr * (u < .42 ? 1 - ((.42 - u) / .42) ** 2 : 1 - ((u - .42) / .58) ** 2) * (1 - .5 * lu) - av * fr * (1.1 + .7 * Math.sin(t * 13 + i * 2)); g.lineTo(x0 + ux * c * u - uy * h, y0 + uy * c * u + ux * h); } g.stroke(); }
    g.fillStyle = '#0d1417'; g.beginPath(); g.arc(x0, y0, 7, 0, 7); g.fill(); g.strokeStyle = '#f2f7f6'; g.lineWidth = 2; g.stroke(); }
}
