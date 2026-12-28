// Che cosa dicono i filetti, in una parola e un perche'. Legge la fisica, non la cambia.
// Il filetto fa vedere l'aria; se la scotta va tirata, lascata o lasciata dov'e' lo dice il giudizio unico (js/regola.js), lo stesso delle fasce verdi, della finestra e dell'assistente: cosi' nello stesso momento dicono tutti la stessa cosa.
// Di bolina stretta comandano quelli del fiocco: si cerca la rotta coi due filetti paralleli. Altrove si guarda la randa.
import { clamp, lerp, KN } from './wind.js';
import { possibile as possibile29 } from './polare.js';
import { striscia, spessa } from './forma.js';
const D = Math.PI / 180, AR = [2.75, 2.55, 2.15, 1.45], TOT = 8.9;
// i filetti sopravvento della randa che si vedono, a tre altezze, e quanto balla quello a una quota
const TRE = [.16, .46, .74], aQuota = (T, v, k) => { const [i, j, f] = striscia(v); return T[i][k] * (1 - f) + T[j][k] * f; };
// un comando rispetto al suo verde: 1 va tirato, -1 va lascato, 0 va bene. prima: che cosa si diceva un attimo fa, per non cambiare idea sul filo
export const lato = (k, v, m, prima = 0) => (!m?.lo ? 0 : v < m.lo[k] - (prima > 0 ? 0 : .02) ? 1 : v > m.hi[k] + (prima < 0 ? 0 : .02) ? -1 : 0);
export function readTells(b, m, prima) {
  const T = b.tt.main, a = Math.abs(b.TWA) / D, heel = b.heelLee / D; let lu = 0, st = 0; T.forEach((t, i) => { lu += t.lu * AR[i] / TOT; st += t.st * AR[i] / TOT; }); const top = T[3], lo = (T[0].lu + T[1].lu) / 2, sIn = b.sMain, s = lato('main', sIn, m, /^(cazza|peso|pocacazza)$/.test(prima) ? 1 : /^(lasca|orza|(troppa|aperta|piatta)B?)$/.test(prima) ? -1 : 0); const R = (id, parola, perche) => ({ id, parola, perche, lu, st });
  if (b.mode !== 'sail') return R('no', '', ''); if (a < 27) return R('prua', 'Poggia', 'Prua al vento: la vela sbatte e non spinge'); if (a > 158) return R('poppa', 'Poppa piena', 'Qui i filetti non dicono niente: orza un po’ e tornano a correre');
  // Con tanto vento la parte dietro il fiocco e la penna si scaricano anche con la vela regolata giusta: se un filetto balla non si dice che corrono tutti dritti. Le sigle con la B sono le stesse frasi senza quelle parole
  const balla = Math.max(...TRE.map(v => aQuota(T, v, 'lu'))) > (/B$|^ballo$/.test(prima) ? .35 : .5);
  if (lu > .42) {
    if (s > 0) return heel > (b.hoist > .5 ? 6 : 1) && b.q.ra < b.rm * .86 && b.q.sb > 650 && b.q.sb > b.q.ra - 260 ? R('peso', 'Fuori il peso', 'Ballano sopravvento: più peso fuori, poi puoi cazzare') : R('cazza', 'Cazza', 'Ballano sopravvento: randa troppo lasca');
    // la scotta e' giusta, o ancora troppo dentro, eppure la vela balla: c'e' piu' vento di quanto i due possono reggere, oppure la prua e' troppo vicina al vento
    if (m?.troppo || heel > 11) return heel > 11 ? R('scarica', 'Così, scarica', 'Ballano sopravvento: stai buttando via la raffica') : R('forte', 'Tieni così', 'Vento forte e peso già tutto fuori: un po’ di ballo è giusto');
    // la rotta la dicono i filetti del fiocco: se quelli corrono e i due sono fuori la prua va bene, e la randa balla perche' e' aperta per tenere la barca. A 20 nodi diceva «Poggia» per un terzo del tempo sulla rotta migliore, col fiocco che diceva di tenerla
    if (a < 60) return b.q.ra > .7 * b.rm && (b.tt.jib[0].lu + b.tt.jib[1].lu) / 2 <= (prima === 'poggia' ? .34 : .6) ? R('forte', 'Tieni così', 'Vento forte e peso già tutto fuori: un po’ di ballo è giusto') : R('poggia', 'Poggia un filo', 'Ballano sopravvento: prua troppo vicina al vento'); }
  // scotta sopra il verde: il motivo si legge nella vela. Ballano sottovento solo quando almeno un quarto della tela stalla; se corrono dritti la randa e' dentro per un'altra ragione, e si dice quella
  if (s < 0) { if (st > .55 && a < 62 && a > 47 && sIn > .90) return R('orza', 'Orza o lasca', 'Ballano sottovento: aria staccata, sei troppo poggiato'); if (st <= .55 && (m.troppo || heel > 9)) return balla ? R('troppaB', 'Lasca un filo', 'C’è più forza di quella che reggete') : R('troppa', 'Lasca un filo', 'Corrono dritti, ma c’è più forza di quella che reggete');
    return st > .25 ? R('lasca', 'Lasca', 'Ballano sottovento: randa troppo cazzata') : heel > 4 ? (balla ? R('piattaB', 'Lasca un filo', 'Aprila un filo per tenere la barca piatta') : R('piatta', 'Lasca un filo', 'Corrono dritti: aprila un filo per tenere la barca piatta')) : balla ? R('apertaB', 'Lasca un filo', 'Un filo più aperta spinge meglio') : R('aperta', 'Lasca un filo', 'Corrono dritti, ma un filo più aperta spinge meglio'); }
  if (st > .55) return a > 92 && sIn < .21 ? R('piena', 'Randa già aperta', 'Più fuori non va: a questa andatura la vela spinge e basta') : s > 0 ? R('pocacazza', 'Cazza un filo', 'C’è ancora spinta da prendere') : R('pieno', 'Tira al massimo', 'Quelli sottovento cominciano a ballare: più di così non serve');
  if (s > 0) return R('pocacazza', 'Cazza un filo', 'C’è ancora spinta da prendere');
  // Con poco vento e il gennaker su la scotta puo' essere giusta per la velocita' di adesso e la barca restare fuori dalla planata: il verde da solo non lo dice. 10 nodi di vento, boma a 38 gradi: 9 nodi invece di 13. Con la randa portata al punto giusto riparte in 7 secondi, orzando un po' in 4
  const kn = b.w.tws / KN, possibile = b.scheda?.possibile || possibile29; if (b.hoist > .95 && !b.genBusy && !b.onPlane && kn < 12 && heel < 8 && b.speedKn < .8 * possibile(kn, a, true) && possibile(kn, a, true) > 10) return m?.main !== undefined && sIn < m.main - .03 ? R('pocacazza', 'Cazza un filo', 'Non plana: randa un filo più dentro e la barca parte') : R('lenta', 'A posto', 'Vela giusta, ma non plana: orza un filo e la barca parte');
  if (top.lu > .55 && lo < .25) { const v = lato('vang', b.vang, m), c = lato('cun', b.cun, m); if (v > 0) return R('alto-lu', 'Più vang', 'Balla solo quello in alto: la penna è troppo aperta'); if (c < 0) return R('alto-cun', 'Meno cunningham', 'Balla solo quello in alto: la penna è troppo aperta'); if (m?.troppo) return R('forte', 'Tieni così', 'Vento forte e peso già tutto fuori: un po’ di ballo è giusto'); }
  if (top.st > .6 && st < .45 && lato('vang', b.vang, m) < 0) return R('alto-st', 'Meno vang', 'Stalla solo in alto: penna troppo chiusa'); return balla ? R('ballo', 'A posto', 'Balla un po’ in alto: con questo vento è giusto così') : R('bene', 'A posto', 'Corrono tutti dritti: vela regolata bene');
}
export const inBolina = b => b.mode === 'sail' && !b.dn.albero && b.hoist < .05 && Math.abs(b.TWA) < 63 * D;
export function readJib(b, m, prima) {
  const J = b.tt.jib, a = Math.abs(b.TWA) / D, heel = b.heelLee / D, lu = (J[0].lu + J[1].lu) / 2, st = (J[0].st + J[1].st) / 2, s = lato('jib', b.sJib, m, prima === 'jcazza' ? 1 : prima === 'jlasca' ? -1 : 0), R = (id, parola, perche) => ({ id: 'j' + id, parola, perche, lu, st, jib: true });
  if (a < 27) return R('prua', 'Poggia', 'Prua al vento: il fiocco sbatte'); if (s > 0) return R('cazza', 'Cazza il fiocco', 'È troppo lasco per questo vento e questa rotta'); if (s < 0) return R('lasca', 'Lasca un filo il fiocco', m.troppo ? 'C’è più forza di quella che reggete: aprilo' : 'È troppo cazzato per questa rotta');
  if (lu > .34) return heel > 13 ? R('raf', 'Bene in raffica', 'Orzando il filetto sopravvento si alza: così scarichi') : R('poggia', 'Poggia un filo', 'Balla il filetto sopravvento: sei troppo stretto');
  if (st > .34) return R('orza', 'Orza un filo', 'Balla il filetto sottovento: sei troppo largo'); return R('bene', 'Bolina giusta', 'I due filetti del fiocco corrono paralleli: tieni questa rotta');
}
// una parola alla volta, senza sfarfallare
export class TellReader { constructor(f = readTells) { this.f = f; this.cur = null; this.t = 0; } step(b, dt, m) { const r = this.f(b, m, this.cur?.id); if (!this.cur || r.id === this.cur.id) { this.cur = r; this.t = 0; } else if ((this.t += dt) > (r.id === 'no' ? 0 : .5)) { this.cur = r; this.t = 0; } return this.cur; } }
const filo = (g, X, x, y, L, k, col, ph, lw, a, t, vel = 1) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(X(x), y); let px = x, py = y; const n = 9; for (let j = 1; j <= n; j++) { const u = j / n, an = (.05 + 1.25 * k) * (Math.sin(t * 11 * vel - u * 5 + ph) * .6 + Math.sin(t * 17.3 * vel - u * 7 + ph * 2) * .4) * (.3 + u) - k * .5 * Math.sin(t * 2.1 + ph); px += Math.cos(an) * L / n * (1 - .35 * k); py += Math.sin(an) * L / n; g.lineTo(X(px), py); } g.stroke(); g.globalAlpha = 1; };
// disegno: la randa vista da sopravvento, tre coppie di filetti e i nastrini in balumina
export function drawTells(g, W, H, b, t) {
  const w = b.windSide, X = x => (w > 0 ? W - x : x), T = b.tt.main; g.clearRect(0, 0, W, H); const x0 = 22, top = 10, bot = H - 14, foot = W * .74, ch = v => foot * (1 - .42 * v - .30 * v ** 4) - x0 * .2;
  g.fillStyle = 'rgba(214,228,236,.20)'; g.strokeStyle = 'rgba(242,247,246,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(x0), bot); g.lineTo(X(x0), top); for (let i = 0; i <= 12; i++) { const v = 1 - i / 12; g.lineTo(X(x0 + ch(v) * (v > .9 ? 1 - (v - .9) * 6 : 1)), bot + (top - bot) * v); } g.closePath(); g.fill(); g.stroke(); g.lineWidth = 6; g.strokeStyle = '#0d1417'; g.beginPath(); g.moveTo(X(x0), bot + 6); g.lineTo(X(x0), top - 4); g.stroke();
  const zi = v => ({ lu: aQuota(T, v, 'lu'), st: aQuota(T, v, 'st') }), cW = w > 0 ? '#2ee07c' : '#ff4257', cL = w > 0 ? '#ff4257' : '#2ee07c';
  TRE.forEach((v, r) => { const y = bot + (top - bot) * v, q = zi(v), x = x0 + 12 + ch(v) * .10, L = 46; filo(g, X, x, y + 7, L, q.st, cL, r * 2 + 1, 4, .55, t); filo(g, X, x, y - 5, L, q.lu, cW, r * 2, 5, 1, t); }); [.30, .60, .88].forEach((v, r) => { const q = zi(Math.min(v, .93)); filo(g, X, x0 + ch(v), bot + (top - bot) * v, 26, clamp(q.st + q.lu * .3, 0, 1), '#f4ff2e', r + 7, 4, 1, t); });
}
// il fiocco da vicino: le due coppie che decidono la bolina. Pieno = sopravvento, trasparente = sottovento, visto attraverso il film
export function drawJib(g, W, H, b, t) {
  const w = b.windSide, X = x => (w > 0 ? W - x : x), J = b.tt.jib, cW = w > 0 ? '#2ee07c' : '#ff4257', cL = w > 0 ? '#ff4257' : '#2ee07c'; g.clearRect(0, 0, W, H); const luff = v => lerp(24, 78, v), y = v => lerp(H - 10, 10, v), leech = v => lerp(W * .98, W * .60, v);
  g.fillStyle = 'rgba(214,228,236,.22)'; g.beginPath(); g.moveTo(X(luff(0)), y(0)); g.lineTo(X(luff(1)), y(1)); g.lineTo(X(leech(1)), y(1)); g.lineTo(X(leech(0)), y(0)); g.closePath(); g.fill(); g.strokeStyle = '#ff5a34'; g.lineWidth = 5; g.beginPath(); g.moveTo(X(luff(0)), y(0)); g.lineTo(X(luff(1)), y(1)); g.stroke();
  [.27, .71].forEach((v, r) => { const q = J[r], Y = y(v), x = luff(v) + 24, L = 104, ok = q.lu < .34 && q.st < .34; if (ok) { g.fillStyle = 'rgba(143,240,189,.20)'; g.beginPath(); const x1 = X(x - 10), x2 = X(x + L + 12); g.roundRect(Math.min(x1, x2), Y - 24, Math.abs(x2 - x1), 48, 10); g.fill(); } g.fillStyle = 'rgba(16,26,36,.9)'; g.beginPath(); g.arc(X(x), Y - 9, 5, 0, 7); g.fill(); g.beginPath(); g.arc(X(x), Y + 9, 5, 0, 7); g.fill(); filo(g, X, x, Y + 9, L, q.st, cL, r * 2 + 1, 6, .62, t, .9); filo(g, X, x, Y - 9, L, q.lu, cW, r * 2, 8, 1, t, .9); });
}
// La finestra delle regolazioni. Quattro altezze della randa viste dall'alto, prua a sinistra e vento sempre da sopra: la freccia e' il vento che arriva davvero a quell'altezza, la curva e' la vela, l'arco verde e' fra dove e dove puo' stare la balumina adesso (regola.js): largo quando la regolazione conta poco, stretto quando conta.
// La scotta sposta tutte le lancette insieme, il vang chiude quelle in alto, il cunningham le apre, la tesabase smagrisce quelle in basso
export const fuori = (m, i) => (m.ora[i] > m.a[i] ? 1 : m.ora[i] < m.da[i] ? -1 : 0); // 1 troppo aperta, -1 troppo chiusa
// quanto la parte alta e' piu' aperta (gradi, positivi) o piu' chiusa del dovuto, rispetto a quella bassa: e' lo svergolamento, quello che si governa con vang e cunningham
export const svergola = m => { const e = i => (m.ora[i] - m.ang[i]) / D; return (e(3) + e(2) - e(1) - e(0)) / 2; };
// di piu', di meno o a posto, per la regolazione appena toccata: dentro o fuori dal suo verde, lo stesso della fascia accanto al comando
export function leggiRegola(k, b, m, prima = '') {
  if (b.mode !== 'sail') return { id: '', parola: '', perche: '' }; const t = svergola(m), F = [0, 1, 2, 3].map(i => fuori(m, i)), q = lato(k, b[k], m, prima === 'piu' ? 1 : prima === 'meno' ? -1 : 0), R = (id, parola, perche) => ({ id, parola, perche }), piu = c => R('piu', 'Ancora', c), meno = c => R('meno', 'Troppo', c);
  if (q > 0) return piu(k === 'vang' ? (t > 2.2 ? 'In alto la vela è troppo aperta' : 'Appena laschi la randa, in alto si apre tutta') : k === 'cun' ? 'In alto la vela è troppo grassa' : 'In basso la vela è troppo grassa');
  if (q < 0) return meno(k === 'vang' ? 'In alto la vela è troppo chiusa' : k === 'cun' ? 'In alto la vela è troppo aperta' : 'In basso la vela è troppo piatta');
  const s = lato('main', b.sMain, m); return R('bene', 'A posto', s && F[0] && F[0] === F[1] ? (s > 0 ? 'Adesso cazza la randa' : 'Adesso lasca la randa') : ''); // questa va bene: se tutta la vela e' fuori dal verde, il resto lo fa la scotta
}
export function drawForma(g, W, H, b, m, t, k) {
  g.clearRect(0, 0, W, H); const K = W * .245, x0 = W * .31, T = b.tt.main, bs = Math.sign(b.boom) || 1, gira = a => { while (a < -Math.PI / 2) a += 2 * Math.PI; while (a > Math.PI * 1.5) a -= 2 * Math.PI; return a; }; g.lineCap = g.lineJoin = 'round';
  const passo = (H - 160) / 3; for (let r = 0; r < 4; r++) { const i = 3 - r, c = [2.25, 1.95, 1.55, 1.05][i] * K, y0 = 62 + r * passo, q = m.vista, dir = a => [Math.cos(a - q), Math.sin(a - q)], w = gira(T[i].vento * bs), e = fuori(m, i);
    // mezzeria della barca: di qui si contano gli angoli
    { const [ux, uy] = dir(0); g.strokeStyle = 'rgba(242,247,246,.26)'; g.lineWidth = 2; g.setLineDash([6, 8]); g.beginPath(); g.moveTo(x0 - ux * 22, y0 - uy * 22); g.lineTo(x0 + ux * c * 1.05, y0 + uy * c * 1.05); g.stroke(); g.setLineDash([]); }
    // il verde
    g.strokeStyle = e ? 'rgba(143,240,189,.55)' : '#8ff0bd'; g.lineWidth = 9; g.beginPath(); g.arc(x0, y0, c + 9, m.da[i] - q, m.a[i] - q); g.stroke();
    // il vento di questa altezza
    { const [ux, uy] = dir(w), L = clamp(W * .09 + T[i].V * W * .009, W * .11, W * .22), x1 = x0 - ux * 13, y1 = y0 - uy * 13; g.strokeStyle = g.fillStyle = '#ffd24a'; g.lineWidth = 5; g.beginPath(); g.moveTo(x1 - ux * L, y1 - uy * L); g.lineTo(x1 - ux * 12, y1 - uy * 12); g.stroke(); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - ux * 17 - uy * 8, y1 - uy * 17 + ux * 8); g.lineTo(x1 - ux * 17 + uy * 8, y1 - uy * 17 - ux * 8); g.fill(); }
    // tesabase e cunningham decidono anche quanto la vela e' grassa, una in basso e l'altro in alto: in verde, a puntini, la pancia giusta
    if (k === 'out' && i < 2 || k === 'cun' && i > 1) { const [ux, uy] = dir(m.ora[i]), fr = spessa(m.grassoV[i]) * c; g.strokeStyle = 'rgba(143,240,189,.75)'; g.lineWidth = 3; g.setLineDash([3, 8]); g.beginPath(); g.moveTo(x0, y0); for (let j = 1; j <= 14; j++) { const u = j / 14, h = fr * (u < .42 ? 1 - ((.42 - u) / .42) ** 2 : 1 - ((u - .42) / .58) ** 2); g.lineTo(x0 + ux * c * u - uy * h, y0 + uy * c * u + ux * h); } g.stroke(); g.setLineDash([]); }
    // la vela: corda vera, grasso vero, e l'inferitura che sbatte quando prende aria dall'altra parte
    { const [ux, uy] = dir(m.ora[i]), fr = spessa(m.grasso[i]) * c, lu = clamp(T[i].lu, 0, 1); g.strokeStyle = e ? '#ffb04a' : '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, y0); for (let j = 1; j <= 14; j++) { const u = j / 14, av = Math.exp(-(((u - .16) / .16) ** 2)) * lu, h = fr * (u < .42 ? 1 - ((.42 - u) / .42) ** 2 : 1 - ((u - .42) / .58) ** 2) * (1 - .5 * lu) - av * fr * (1.1 + .7 * Math.sin(t * 13 + i * 2)); g.lineTo(x0 + ux * c * u - uy * h, y0 + uy * c * u + ux * h); } g.stroke(); }
    g.fillStyle = '#0d1417'; g.beginPath(); g.arc(x0, y0, 7, 0, 7); g.fill(); g.strokeStyle = '#f2f7f6'; g.lineWidth = 2; g.stroke(); }
}
