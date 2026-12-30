// Il ponte visto dall'alto, per chi gioca col dito: la barca con la prua in su, i due dove stanno davvero, e chi gioca che si trascina dove vuole andare. Di lato e' il peso dentro e fuori, trapezio compreso; in su verso prua, in giu' verso poppa.
// Il dito dice un posto, la partita riceve gli stessi comandi dei tasti (body come A e D, fore come le frecce su e giu'): quanto premere lo si ricava ogni volta da quanto manca. Percio' nastro, regata del giorno e rete non sanno se uno gioca col dito o coi tasti.
// Qui i conti e il disegno, senza pagina: si prova anche in node (test/ponte.test.mjs). Dita e pulsanti stanno in js/tocco.js.
import { clamp, lerp, smooth, KN } from './wind.js';
import { T } from './lingua.js';
const D = Math.PI / 180;
// di quanto un tasto premuto mette il comando davanti al corpo (js/session.js, controls): di lato in metri, al filo, avanti e indietro
const PASSO = .34, FILO = .30, LUNGO = .30, VERDE = '#35cdb8', GIALLO = '#ffc43a', BENE = '#8ff0bd';
// metri. PRESA: fin qui il dito ha preso il puntino; sotto MUOVE e' solo appoggiato; oltre TANTO un asse si prende comunque, anche se l'altro va di piu'. Un colpetto (il dito si e' mosso meno di FERMO) accanto al puntino, da ACCANTO in la', ci manda li'
const PRESA = .75, MUOVE = .26, TANTO = .80, FERMO = .16, ACCANTO = .40, RESTA = 4;

export const mio = S => (S.role === 'timoniere' ? 'helm' : 'crew');
// dove sta uno dei due, metri dalla mezzeria della barca: x verso prua, y verso dritta. null se non e' a bordo
export const corpo = (b, chi) => { const P = b.scheda; if (b.mode !== 'sail' || b.uomo[chi]) return null; return chi === 'helm' ? { x: P.xTim(b.aftH), y: b.helmPos } : { x: P.xPro(b.aftC, b.trap, b.sv), y: b.crewPos }; };
// quale valore dei pesi avanti e indietro porta a x metri: f scende da prua (da) a poppa (a)
const quanto = (f, da, a, x) => { for (let i = 0; i < 20; i++) { const m = (da + a) / 2; if (f(m) > x) da = m; else a = m; } return (da + a) / 2; };
// si puo' mandare il prodiere davanti all'albero? Dove la barca lo permette, e se il suo peso lo muove chi gioca
export const puoPrua = S => S.b.scheda.lungo.C[0] < -1.5 && (!S.insieme || S.role === 'prodiere') && !S.b.noRud;
export function versoX(S, x) {
  const b = S.b, P = b.scheda, L = P.lungo, pro = f => P.xPro(f, b.trap, b.sv), davanti = () => Math.min(-2, quanto(pro, L.C[0], -2, x));
  if (S.role === 'timoniere') return puoPrua(S) && x > .55 ? davanti() : quanto(P.xTim, L.H[0], L.H[1], x); // piu' avanti di cosi' il timoniere non va: continua il prodiere
  return puoPrua(S) && x > (pro(-1) + pro(-2)) / 2 ? davanti() : quanto(pro, -1, L.C[1], x);
}

export class Ponte {
  constructor() { this.via(); }
  via() { this.y = this.a = null; this.giu = this.vuole = false; this.t = 0; this.lato = this.lungo = false; } // nessuna meta: i corpi restano dove sono
  get va() { return this.y !== null || this.a !== null; }
  // il dito si appoggia a (x, y) metri. Su di se' si prende il puntino e lo si trascina; altrove ci si va
  prende(S, x, y) { const io = corpo(S.b, mio(S)); this.via(); if (!io) { this.vuole = true; return; } this.giu = true; const su = Math.hypot(x - io.x, y - io.y) < PRESA; this.dx = su ? io.x - x : 0; this.dy = su ? io.y - y : 0; this.x0 = io.x; this.y0 = io.y; this.px = x; this.py = y; this.mosso = 0; this.muove(S, x, y); }
  // Quello che si tocca e' di chi gioca, il resto continua a farlo il computer, come coi tasti: trascinando in giu' si prende solo il lungo, di lato solo il lato, di traverso tutti e due
  muove(S, x, y) {
    if (!this.giu) { if (this.vuole && corpo(S.b, mio(S))) this.prende(S, x, y); return; } this.mosso = Math.max(this.mosso, Math.hypot(x - this.px, y - this.py)); x += this.dx; y += this.dy; this.fx = x; this.fy = y; const ex = Math.abs(x - this.x0), ey = Math.abs(y - this.y0), si = (p, q) => p > MUOVE && p > .5 * q || p > TANTO;
    this.lungo ||= si(ex, ey) || ex > MUOVE && !!S.manual.aft; this.lato ||= si(ey, ex) || ey > MUOVE && S.pesoLato; if (this.lato) this.y = y; if (this.lungo) this.a = versoX(S, x);
  }
  // il dito si alza: chi era in cammino arriva dov'era stato mandato. E un colpetto accanto a se' vuol dire «vieni qui»
  lascia(S) { if (this.giu && S && this.mosso < FERMO && Math.hypot(this.dx, this.dy) > ACCANTO) { this.dx = this.dy = 0; this.muove(S, this.px, this.py); } this.giu = false; this.t = 0; }
  // i comandi di questo fotogramma. n: quanti passi di fisica dura, cosi' si arriva giusti e non si trema attorno al posto
  comandi(S, o, dt) {
    if (!this.va) return o; const b = S.b, n = clamp(Math.round(dt * 120), 1, 14), helm = S.role === 'timoniere'; if (b.mode !== 'sail' || b.uomo[helm ? 'helm' : 'crew'] || (helm ? b.cavoH : b.cavo)) { if (!this.giu || b.mode !== 'sail') this.via(); return o; } // appeso al filo senza piedi: finche' il dito resta giu' si riprende da li'
    if (b.noRud && !S.insieme) { if (this.giu && this.y !== null) o.bodyAbs = clamp(this.y / 1.6, -1, 1); else this.via(); return o; } // senza pala il dito dice quanto tenerla sbandata, e i due si muovono insieme
    let fatto = true; if (this.y !== null) { const [v, ok] = this.diLato(b, helm, n); if (v) o.body = v; fatto &&= ok; } if (this.a !== null) { const [v, ok] = this.perLungo(S, helm, n); if (v) o.fore = v; fatto &&= ok; }
    if (!this.giu && (fatto || (this.t += dt) > RESTA)) this.via(); return o;
  }
  // [quanto premere, arrivato]. Oltre il bordo, dalla parte del vento, si esce al filo: lo fa la partita, tenendo premuto in fondo
  diLato(b, helm, n) {
    const P = b.scheda, filo = !helm || b.K.dueFili, y0 = helm ? b.helmY : b.crewY, t = helm ? b.trapH : b.trap, fase = helm ? b.trapPhaseH : b.trapPhase, B = helm ? (filo ? P.dentroH : P.yCinghie) : P.dentro, T = helm ? P.yTrapH : P.yTrap, s = Math.sign(y0) || 1, y = this.y, l = Math.sign(y) || s, w = b.windSide, fuori = filo && l === w && Math.abs(y) > B + .10;
    if (filo && fase !== 'in') { if (!fuori || l !== s) return [-s, false]; const q = clamp((Math.abs(y) - Math.abs(y0)) / (T - Math.abs(y0)), .2, 1) - t; return [s * clamp(q / (FILO * n), -1, 1), Math.abs(q) < .02]; }
    if (fuori) return [l, false]; const m = filo && l === w ? B - .105 : B, q = clamp(y, -m, m) - y0; return [Math.abs(q) < .004 ? 0 : clamp(q / (PASSO * n), -1, 1), Math.abs(q) < .02]; // seduti ci si ferma un palmo prima del bordo, dove comincerebbe ad agganciarsi
  }
  perLungo(S, helm, n) {
    const b = S.b, a = this.a; if (a < -1.7) { if (b.aftC > -1.97) return [1, false]; const q = b.aftC - a; return Math.abs(q) < .07 ? [0, true] : [Math.sign(q), false]; } if (!helm && b.aftC < -1.03) return [-1, false];
    const q = (helm ? b.aftH : b.aftC) - a; return [Math.abs(q) < .004 ? 0 : clamp(q / (LUNGO * n), -1, 1), Math.abs(q) < .02];
  }
}

// ---------- dove si starebbe meglio ----------
// Per chi tiene accesi i consigli: di lato quello che manca a tenere la barca, contando dove sta l'altro; avanti e indietro la regola di sempre (js/ai.js, lungo): avanti con poca aria, a poppa per planare o se la prua va sotto. Cammina piano: un posto che trema non si puo' seguire
export class Meta {
  constructor() { this.S = null; }
  passo(S, dt) {
    const b = S.b, ai = S.ai, P = b.scheda, chi = mio(S), helm = chi === 'helm', w = b.windSide, kn = b.w.tws / KN, x = Math.abs(b.TWA) / D, gen = b.hoist > .5; if (S !== this.S || this.w !== w || this.chi !== chi) { this.S = S; this.w = w; this.chi = chi; this.y = null; this.t = 0; } this.t += dt; this.ok = b.mode === 'sail' && !b.manca && !b.noRud && !ai.man && Math.abs(b.r) < .35 && x > 33 && this.t > 1.2; if (!this.ok) return this;
    const altro = (helm ? b.crewPos : b.helmPos) * w, fuori = helm ? (b.K.dueFili ? P.yTrapH : P.yCinghie) : P.yTrap, y = clamp(ai.need - altro, -.5 * P.dentro, fuori), Z = ai.uso.plana, corre = (gen ? kn > Z.gen && x > 95 : x > 70 ? kn > Z.largo : kn > Z.bolina && x < 66) && b.u > 2.6;
    let a = b.onPlane || corre ? (gen ? ai.uso.poppa?.(kn) ?? 1 : .85) : lerp(-.9, 0, smooth(5, 7.5, kn)); if (!(b.K.dueFili && !gen && x < 72)) a = Math.max(a, clamp((b.prua + .24) / .16, -1, 1)); const k = this.y === null ? 1 : Math.min(1, dt / 1.6); this.y = (this.y ?? y) + (y - (this.y ?? y)) * k; this.a = this.y === y && k === 1 ? a : this.a + (a - this.a) * k; return this;
  }
}

// ---------- il disegno ----------
const LARGO = { '29er': [-2.42, 2.42, 2.24], '49er': [-2.72, 2.60, 2.78] };
// quanti pixel fa un metro, e dove cade la mezzeria: la barca intera, e chi e' tutto fuori al trapezio
export function scala(P, W, H) { const [x0, x1, y] = LARGO[P.id] || LARGO['29er'], k = Math.min(H / (x1 - x0), W / (2 * y)); return { k, cx: W / 2, cy: H / 2 + k * (x0 + x1) / 2, X: y => W / 2 + y * k, Y: x => H / 2 + k * ((x0 + x1) / 2 - x), x: py => (x0 + x1) / 2 - (py - H / 2) / k, y: px => (px - W / 2) / k }; }
// lo spazio della barca nel riquadro: con l'interfaccia dettagliata in fondo restano due righe per i momenti
const conti = S => !!S.det && !!S.help?.gauges && !S.demo, riga = W => 15 * Math.min(1.35, W / 170);
export const area = (S, W, H) => scala(S.b.scheda, W, H - (conti(S) ? 2 * riga(W) + 6 : 0));
// chi vince fra il vento che la sbanda e i pesi che la raddrizzano: la tacca e' quanto possono dare i pesi tutti fuori (js/ui.js, gauge)
function momenti(g, W, H, S, o) {
  const b = S.b, Z = b.scheda, mx = 2600 * (Z.id === '29er' ? 1 : Z.mMan * (Z.yTrap + (Z.yTrapH || Z.yCinghie)) / 185), h = riga(W), k = h / 15; o.sb = (o.sb || 0) + (b.q.sb - (o.sb || 0)) * .3; o.ra = (o.ra || 0) + (b.q.ra - (o.ra || 0)) * .3; const vince = b.mode === 'sail' && o.sb > o.ra + 330, y0 = H - 2 * h - 3 * k; g.font = `600 ${11.5 * k}px "Titillium Web",sans-serif`; g.textBaseline = 'middle'; const N = [T('Sbandante'), T('Raddrizzante')], x0 = 10 * k + Math.min(W * .46, Math.max(...N.map(t => g.measureText(t).width))) + 7 * k, L = W - x0 - 10 * k;
  [[o.sb, vince && o.t % .4 < .24 ? '#fff' : '#ff6a4d'], [o.ra, '#bfe3dd']].forEach(([v, c], i) => { const y = y0 + (i + .5) * h; g.fillStyle = '#e4f0ef'; g.textAlign = 'right'; g.fillText(N[i], x0 - 7 * k, y, x0 - 14 * k); for (const [l, q] of [[L, 'rgba(242,247,246,.16)'], [Math.max(4, clamp(v / mx, 0, 1) * L), c]]) { g.fillStyle = q; g.beginPath(); g.roundRect(x0, y - 4.5 * k, l, 9 * k, 4.5 * k); g.fill(); } }); g.fillStyle = '#fff'; g.fillRect(x0 + clamp(b.rm + 250, 0, mx) / mx * L - k, y0, 2 * k, 2 * h); g.textBaseline = 'alphabetic';
}
const giro = Math.PI * 2, tondo = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, giro); };
// lo scafo dal suo bordo vero (urti.contorno, prua per prima); su una barca con le ali prima le ali e poi lo scafo in mezzo
function scafo(g, Z, b) {
  const P = b.scheda, C = P.urti.contorno, giroBordo = f => { g.beginPath(); C.forEach(([x], i) => g[i ? 'lineTo' : 'moveTo'](Z.X(f(x, i)), Z.Y(x))); for (let i = C.length - 1; i >= 0; i--) g.lineTo(Z.X(-f(C[i][0], i)), Z.Y(C[i][0])); g.closePath(); };
  g.lineJoin = 'round'; if (P.ali) { giroBordo((x, i) => C[i][1]); g.fillStyle = '#b9cacd'; g.fill(); giroBordo(x => b.K.bordoY(x)); g.fillStyle = '#f6fafa'; g.fill(); } else { giroBordo((x, i) => C[i][1]); g.fillStyle = '#f6fafa'; g.fill(); }
  const f = P.ali ? .50 : .52, da = P.sternX + .12, a = P.ali ? -.35 : -.02; g.fillStyle = '#d3dfe1'; g.beginPath(); g.roundRect(Z.X(-f), Z.Y(a), 2 * f * Z.k, (a - da) * Z.k, .16 * Z.k); g.fill(); // il pozzetto
}
// una persona vista dall'alto: spalle e testa; appesa al filo si vede distesa, coi piedi sul bordo
function persona(g, Z, b, chi, io, k) {
  const c = corpo(b, chi); if (!c) return null; const P = b.scheda, col = chi === 'helm' ? VERDE : GIALLO, t = chi === 'helm' ? b.trapH : b.trap, s = Math.sign(c.y) || 1, X = Z.X(c.y), Y = Z.Y(c.x), r = (io ? 9 : 7) * k;
  if (t > .05) { const bordo = P.ali ? P.ali.y : b.K.bordoY(c.x), A = P.alb(1); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.2 * k; g.beginPath(); g.moveTo(Z.X(0), Z.Y(A)); g.lineTo(X, Y); g.stroke(); g.lineCap = 'round'; g.strokeStyle = '#06262d'; g.lineWidth = 7.5 * k; g.beginPath(); g.moveTo(Z.X(s * bordo), Y); g.lineTo(X, Y); g.stroke(); g.strokeStyle = '#5c7177'; g.lineWidth = 5 * k; g.stroke(); }
  if (io) { g.strokeStyle = '#06262d'; g.lineWidth = 6 * k; tondo(g, X, Y, r + 3.2 * k); g.stroke(); g.strokeStyle = io === 2 ? BENE : '#fff'; g.lineWidth = 3.4 * k; tondo(g, X, Y, r + 3.2 * k); g.stroke(); } g.fillStyle = col; g.strokeStyle = '#06262d'; g.lineWidth = 1.6 * k; tondo(g, X, Y, r); g.fill(); if (!io) g.stroke(); g.fillStyle = '#fbfdfd'; tondo(g, X, Y, r * .42); g.fill(); return [X, Y, r];
}
const punta = (g, X, Y, dx, dy, q) => { g.beginPath(); g.moveTo(X + dx * q, Y + dy * q); g.lineTo(X - dy * q * .95 - dx * q * .25, Y + dx * q * .95 - dy * q * .25); g.lineTo(X + dy * q * .95 - dx * q * .25, Y - dx * q * .95 - dy * q * .25); g.fill(); };
// o: { ponte, meta (dove si starebbe meglio, o null), dice (il gesto che chiede adesso l'assistente), guida: { x, y } dove trascinare chi impara, t }
export function disegna(g, W, H, S, o) {
  const b = S.b, P = b.scheda, Z = area(S, W, H), k = Math.min(1.35, W / 170), dati = S.help?.gauges !== false, chi = mio(S), altro = chi === 'helm' ? 'crew' : 'helm', vela = b.mode === 'sail', Q = o.ponte, t = o.t; g.clearRect(0, 0, W, H); g.save(); g.globalAlpha = vela ? 1 : .35;
  // la parte del vento, dove ci si appende: una luce appena, fino a dove arriva chi e' tutto fuori
  if (vela && (chi === 'crew' || b.K.dueFili)) { const w = b.windSide, B = P.ali ? P.ali.y : P.dentro, F = chi === 'helm' ? P.yTrapH : P.yTrap; g.fillStyle = 'rgba(242,247,246,.10)'; g.beginPath(); g.roundRect(Math.min(Z.X(w * (B - .1)), Z.X(w * (F + .28))), Z.Y(.25), (F + .38 - B) * Z.k, 2.6 * Z.k, 10 * k); g.fill(); }
  scafo(g, Z, b); if (vela && dati) { const giu = smooth(-.16, -.02, b.prua); if (giu > .02) { g.save(); g.beginPath(); g.rect(0, 0, W, Z.Y(1.05)); g.clip(); g.globalAlpha = giu; g.fillStyle = '#ff5a3c'; g.beginPath(); P.urti.contorno.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](Z.X(y), Z.Y(x))); [...P.urti.contorno].reverse().forEach(([x, y]) => g.lineTo(Z.X(-y), Z.Y(x))); g.fill(); g.restore(); } } // la prua che sta per entrare
  const A = P.alb(1); if (vela && !b.dn.albero) { const linea = (x, a, l, c, q) => { g.strokeStyle = c; g.lineWidth = q * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(Z.X(0), Z.Y(x)); g.lineTo(Z.X(Math.sin(a) * l), Z.Y(x - Math.cos(a) * l)); g.stroke(); }; linea(A, b.boom, P.boma.L, 'rgba(255,90,54,.70)', 2.8); linea(P.str(.7), b.jibA, 1.45, 'rgba(255,90,54,.70)', 2.4); }
  g.fillStyle = '#06262d'; tondo(g, Z.X(0), Z.Y(A), 2.8 * k); g.fill();
  if (vela) {
    persona(g, Z, b, altro, 0, k); const io = corpo(b, chi), M = o.meta, suoi = S.pesoLato || S.manual.aft; let bene = false;
    if (io && M?.ok && suoi) { const w = b.windSide, a0 = chi === 'helm' ? b.aftH : b.aftC, T = chi === 'helm' ? (b.K.dueFili ? P.yTrapH : P.yCinghie) : P.yTrap, v = o.dice, a = v === 'poppa' ? Math.max(M.a, Math.min(1.5, a0 + .6)) : v === 'prua' ? Math.min(M.a, a0 - .6) : M.a, y = v === 'fuori' ? Math.min(T, Math.max(M.y, io.y * w + .45)) : v === 'dentro' ? Math.min(M.y, io.y * w - .45) : M.y; /* il segno e la frase che si legge dicono sempre la stessa cosa */ const mx = S.manual.aft ? (chi === 'helm' ? P.xTim(a) : P.xPro(a, b.trap, b.sv)) : io.x, my = S.pesoLato ? y * w : io.y, d = Math.hypot(mx - io.x, my - io.y); bene = d < (o.era ? .36 : .24); if (!bene) { g.setLineDash([4 * k, 4 * k]); g.lineDashOffset = -t * 9; g.strokeStyle = '#06262d'; g.lineWidth = 5 * k; tondo(g, Z.X(my), Z.Y(mx), 12 * k); g.stroke(); g.strokeStyle = BENE; g.lineWidth = 2.6 * k; g.stroke(); g.setLineDash([]); } } o.era = bene;
    if (Q?.va && Q.giu && io) { const fx = Q.lungo ? Q.fx : io.x, fy = Q.lato ? Q.fy : io.y; g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2 * k; g.beginPath(); g.moveTo(Z.X(io.y), Z.Y(io.x)); g.lineTo(clamp(Z.X(fy), 10, W - 10), clamp(Z.Y(fx), 10, H - 10)); g.stroke(); tondo(g, clamp(Z.X(fy), 10, W - 10), clamp(Z.Y(fx), 10, H - 10), 5 * k); g.fillStyle = '#fff'; g.fill(); }
    const p = persona(g, Z, b, chi, bene ? 2 : 1, k);
    // da che parte ci si puo' trascinare: piena la direzione che comanda chi gioca, tenue quella che fa il computer
    if (p && !Q?.giu && !o.guida) { const [X, Y, r] = p, q = r + 11.5 * k, e = 6.6 * k; for (const [dx, dy, suo] of [[0, -1, S.manual.aft], [0, 1, S.manual.aft], [-1, 0, S.pesoLato], [1, 0, S.pesoLato]]) { g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = 'rgba(6,38,45,.85)'; g.lineWidth = 3 * k; punta(g, X + dx * q, Y + dy * q, dx, dy, e); g.stroke(); g.fillStyle = suo ? '#fff' : '#9fb8bb'; punta(g, X + dx * q, Y + dy * q, dx, dy, e); } }
    if (p && o.guida) { const [X, Y] = p, f = (t * .75) % 1, u = smooth(.12, .72, f), al = smooth(0, .12, f) * smooth(1, .82, f), gx = lerp(X, Z.X(o.guida.y ?? Z.y(X)), u), gy = lerp(Y, Z.Y(o.guida.x ?? Z.x(Y)), u); g.globalAlpha = al; g.lineCap = 'round'; for (const [c, q] of [['#06262d', 7], ['#8ff0bd', 4]]) { g.strokeStyle = c; g.lineWidth = q * k; g.beginPath(); g.moveTo(X, Y); g.lineTo(gx, gy); g.stroke(); } g.fillStyle = 'rgba(143,240,189,.45)'; tondo(g, gx, gy, 17 * k); g.fill(); g.strokeStyle = '#06262d'; g.lineWidth = 6 * k; g.stroke(); g.strokeStyle = '#8ff0bd'; g.lineWidth = 3 * k; g.stroke(); g.globalAlpha = 1; } // il dito che fa vedere come si fa
  }
  g.restore(); if (conti(S)) momenti(g, W, H, S, o); if (!dati) return; // quanto e' sbandata: la barca vista da dietro, piccola, col numero
  const sb = vela ? b.sb : Math.sign(b.sb || 1) * 1.5, X = 19 * k, Y = 17 * k, gr = Math.abs(b.sb) / D, rosso = gr > 30; g.save(); g.translate(X, Y); g.strokeStyle = 'rgba(242,247,246,.45)'; g.lineWidth = 1.5 * k; g.beginPath(); g.moveTo(-14 * k, 5 * k); g.lineTo(14 * k, 5 * k); g.stroke(); g.rotate(sb); g.strokeStyle = g.fillStyle = rosso ? '#ff6a4d' : '#fff'; g.lineWidth = 2 * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -13 * k); g.stroke(); g.beginPath(); g.moveTo(-10 * k, 0); g.lineTo(10 * k, 0); g.quadraticCurveTo(7 * k, 8 * k, 0, 8 * k); g.quadraticCurveTo(-7 * k, 8 * k, -10 * k, 0); g.fill(); g.restore();
  g.fillStyle = rosso ? '#ff6a4d' : '#fff'; g.font = `700 ${16 * k}px "Titillium Web",sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(Math.round(gr) + '°', 38 * k, 16 * k); g.textBaseline = 'alphabetic';
}
