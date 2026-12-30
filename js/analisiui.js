// La schermata dell'analisi, una sola: a sinistra il campo visto dall'alto col vento in alto, la mia rotta e quella del primo degli altri, e sulla mia i punti dove si e' perso di piu'; a destra le stesse voci, dalla piu' cara. Toccando una riga si rivede quel momento, e chiuso il replay si torna qui.
// I conti stanno in js/analisi.js. Tutto il DOM nasce qui, lo stile in analisi.css: in main.js ci sono solo i ganci.
import { Diario, analizza, raccogli, dove, perche, SALTO } from './analisi.js';
import { T } from './lingua.js';
import { clamp } from './wind.js';
import { trattini } from './maree.js';
const $ = i => document.getElementById(i), E = (tag, cl, testo) => { const e = document.createElement(tag); if (cl) e.className = cl; if (testo != null) e.textContent = testo; return e; }, mmss = s => { const q = Math.round(s); return Math.floor(q / 60) + ':' + String(q % 60).padStart(2, '0'); };
const grande = s => (s ? s[0].toLocaleUpperCase() + s.slice(1) : s); // maiuscola in testa: le frasi della fisica ce l'hanno gia'
const PRIMA = 3; // secondi di rincorsa prima del momento da rivedere
let aperta = null; addEventListener('keydown', e => aperta?.tasto(e), true); // il primo ad ascoltare: sotto c'e' il foglio dei risultati, con i suoi tasti

export class Analisi {
  // a: { S(), folla(), replay(), stato(), fantasma() } fantasma: { nome, R (Registro) } quando ci si misura con una barca che non c'e' (la regata del giorno)
  constructor(a) { this.a = a; this.G = new Diario(); this.el = null; this.A = null; if (!$('analisicss')) { const l = E('link'); l.id = 'analisicss'; l.rel = 'stylesheet'; l.href = new URL('../analisi.css', import.meta.url); document.head.append(l); } addEventListener('resize', () => { if (this.visibile) this.disegna(); }); }
  get visibile() { return !!this.el && !this.el.hidden; }
  // comincia una partita: si chiude quello che c'era e, se e' una regata, si comincia a segnare
  nuovo(S) { this.via(); this.A = null; this.G.nuovo(S); }
  // c'e' qualcosa da dire? Una regata di questa pagina, partita da almeno mezzo minuto
  get pronta() { return !!this.G.S && this.G.S === this.a.S() && this.G.n > 200; }
  // il pulsante nel foglio dei risultati che c'e' adesso, qualunque sia: da soli, in due, in rete, regata del giorno
  offri(dove = [...document.querySelectorAll('#end:not([hidden]) #ebtn, #due-pagella:not([hidden]) .btns')][0]) { if (!dove || !this.pronta || dove.querySelector('.banalisi')) return null; const b = E('button', 'banalisi', T('Analisi')); b.type = 'button'; b.onclick = () => this.apri(b); const r = [...dove.children].find(q => q.textContent === T('Rivedi')) || dove.lastElementChild; r ? r.before(b) : dove.append(b); return b; }

  // ---------- aprire e chiudere ----------
  apri(da) {
    if (!this.pronta) return false; const X = raccogli(this.G), f = this.a.fantasma?.(); if (f && X.paragone < 0) fantasma(X, f); const A = this.A = analizza(X); if (!A) return false; this.da = da; this.X = X; this.nomi = new Map([...X.altri.map(q => [q.id, q.nome]), ...(f ? [['fantasma', f.nome]] : [])]); this.el?.remove(); this.monta(); document.body.append(this.el); document.body.classList.add('analisi'); aperta = this; this.disegna(); this.el.focus({ preventScroll: true }); return true;
  }
  chiudi() { if (!this.visibile) return; this.via(); this.da?.isConnected && this.da.focus(); }
  via() { if (this.el) { this.el.remove(); this.el = null; } if (aperta === this) aperta = null; document.body.classList.remove('analisi'); }
  // Esc torna al foglio. Gli altri tasti restano qui: sotto, Invio farebbe ricominciare la regata
  tasto(e) { if (!this.visibile || this.a.stato() === 'replay') return; e.stopImmediatePropagation(); if (e.key === 'Escape') { e.preventDefault(); this.chiudi(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const L = this.righe, i = L.indexOf(document.activeElement); if (L.length) L[(i + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length].focus(); } }

  // ---------- il foglio ----------
  monta() {
    const { A, X } = this, el = this.el = E('div', 'sheet'), F = E('div'), V = A.voci, L = this.classifica(); el.id = 'analisi'; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', T('Analisi')); const testa = E('header'); testa.append(E('h2', null, L.titolo), this.riga = E('p', null, this.conto(L, A))); if (L.chi && L.t === null) this.aspetta();
    const m = E('div', 'campo'), c = this.c = E('canvas'); c.setAttribute('aria-hidden', 'true'); m.append(c); const ol = E('ol'); this.righe = V.map((v, i) => { const si = this.rivedibile(v), li = E('li'), b = E('button'), t = E('span'); b.type = 'button'; b.disabled = !si; b.append(E('i', null, String(i + 1)), E('b', null, T('{0} s', Math.round(v.s))), t); t.append(E('em', null, dove(v, X.gara.laps)), E('span', null, grande(perche(v, id => this.nomi.get(id))))); if (si) b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12z"/></svg>'); b.onclick = () => this.rivedi(v); b.onfocus = b.onpointerenter = () => { this.scelta = i; this.disegna(); }; li.append(b); ol.append(li); return b; }); ol.onpointerleave = e => { if (e.pointerType === 'touch') return; this.scelta = -1; this.disegna(); }; this.scelta = -1;
    const p = E('div', 'btns'), x = E('button', 'indietro', T('Indietro')); x.type = 'button'; x.onclick = () => this.chiudi(); p.append(x); const lista = E('div', 'lista'); if (V.length) lista.append(ol); lista.append(p); F.append(testa, m, lista); el.append(F); this.righe = this.righe.filter(b => !b.disabled);
  }
  // come e' finita, e contro chi ci si misura: il primo degli altri. Se ha gia' finito lui si sa di quanto; se e' ancora in acqua lo dice la classifica, appena l'ha calcolata (js/flottaui.js)
  classifica() {
    const { X } = this, S = this.G.S, f = this.a.folla?.(), R = f && [f.fatto, f.resto].find(r => r && r.C.o === S.o), io = X.tempo, k = X.paragone, q = X.altri.find(q => q.id === X.chi[k]) || (k >= 0 && X.chi[k] === 'fantasma' ? { nome: this.nomi.get('fantasma'), t: X.tFantasma } : null); let t = q?.t ?? null; if (q && t === null && R) t = R.ordine().find(r => r.nome === q.nome)?.t ?? null;
    return { io, chi: q?.nome || '', t, d: io !== null && t !== null ? io - t : null, titolo: io !== null ? mmss(io) : T('Non arrivati') };
  }
  // chi arriva primo non sa ancora il tempo degli altri: la fine della loro regata si calcola intanto che si legge (js/flottaui.js), e la riga si completa da sola
  aspetta() { const el = this.el; setTimeout(() => { if (this.el !== el || !el) return; const L = this.classifica(); if (L.t === null) return this.aspetta(); this.riga.textContent = this.conto(L, this.A); }, 700); }
  // una riga sola: quanto ci ha messo il primo degli altri, e quanti secondi persi ci sono qui sotto
  conto(L, A) {
    const p = A.persi, r = Math.round(A.totale - p), d = L.d === null ? null : Math.round(L.d), m = Math.ceil(A.soglia), chi = d === null ? '' : (d >= 0 ? T('{0} {1}, {2} s prima.', grande(L.chi), mmss(L.t), d) : T('{0} {1}, {2} s dopo.', grande(L.chi), mmss(L.t), -d)) + ' ';
    return chi + (p ? (r >= Math.max(8, .15 * p) ? T('Qui sotto {0} s persi, altri {1} un po’ alla volta', p, r) : T('Qui sotto {0} s persi', p)) : r > 2.5 * m ? T('Nessun errore sopra i {0} s: {1} s persi un po’ alla volta', m, r) : T('Navigata bene: nessun errore costa più di {0} s', m));
  }

  // ---------- la mappa ----------
  disegna() {
    const { A, X, c } = this; if (!A || !c?.isConnected) return; const r = c.parentElement.getBoundingClientRect(), q = Math.min(2, devicePixelRatio || 1), W = Math.max(10, r.width), H = Math.max(10, r.height); if (c.width !== Math.round(W * q) || c.height !== Math.round(H * q)) { c.width = Math.round(W * q); c.height = Math.round(H * q); } const g = c.getContext('2d'), R = X.race, n = A.z, altra = X.paragone >= 0 ? X.A[X.paragone] : null; g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, W, H);
    // quanto campo si vede: le due rotte, le boe, la linea
    let x0 = -R.w - 8, x1 = R.w + 8, y0 = -R.low - 14, y1 = R.len + 14; const giri = !!R.gambe, dentro = (a, r) => { x0 = Math.min(x0, r - 6); x1 = Math.max(x1, r + 6); y0 = Math.min(y0, a - 6); y1 = Math.max(y1, a + 6); }; if (giri) { x0 = y0 = 1e9; x1 = y1 = -1e9; for (const p of [...R.boe.map(b => b.p), ...R.linee.flatMap(l => [l.pin, l.com])]) dentro(...R.ar(...p)); } for (let i = A.via; i <= n; i += 4) dentro(A.a[i], A.rl[i]); const punti = []; if (altra) for (let k = Math.ceil(A.via / 2); k < X.na; k++) { const s = altra[k * 4 + 3]; if (!s) continue; const [a, r] = R.ar(altra[k * 4], altra[k * 4 + 1]); if ((altra[k * 4 + 2] & 7) === 4) break; punti.push([a, r]); if (k % 2 === 0) dentro(a, r); }
    const M = 16, k = Math.min((W - 2 * M) / (x1 - x0), (H - 2 * M - 14) / (y1 - y0)), ox = (W - k * (x0 + x1)) / 2, oy = (H + 14 + k * (y0 + y1)) / 2, P = (a, r) => [ox + r * k, oy - a * k];
    g.lineJoin = g.lineCap = 'round'; const linea = (L, cl, w) => { g.strokeStyle = cl; g.lineWidth = w; g.beginPath(); L.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); };
    if (R.corrente) trattini(g, R.corrente, R.luogo, 120, W, H, Math.max(34, W / 9), (x, y) => R.pt((oy - y) / k, (x - ox) / k), (vx, vy) => [(vx * R.rt[0] + vy * R.rt[1]) * k, -(vx * R.up[0] + vy * R.up[1]) * k], 1.4); // dove l'acqua corre
    // il vento, la linea di partenza e le boe, coi colori che hanno in acqua
    { const [x, y] = [W / 2, 15]; g.fillStyle = 'rgba(242,247,246,.8)'; g.beginPath(); g.moveTo(x, y + 11); g.lineTo(x + 7, y - 9); g.lineTo(x, y - 5); g.lineTo(x - 7, y - 9); g.fill(); } g.setLineDash([5, 5]); for (const l of R.linee) linea([P(...R.ar(...l.pin)), P(...R.ar(...l.com))], 'rgba(242,247,246,.6)', 1.5); g.setLineDash([]); const boa = (p, cl) => { g.fillStyle = cl; g.beginPath(); g.arc(...P(...R.ar(...p)), 5.5, 0, 7); g.fill(); }; for (const b of R.boe) boa(b.p, '#' + b.c.toString(16).padStart(6, '0'));
    if (punti.length) for (let i = 1, da = 0; i <= punti.length; i++) if (i === punti.length || Math.hypot(punti[i][0] - punti[i - 1][0], punti[i][1] - punti[i - 1][1]) > SALTO) { if (i - da > 1) linea(punti.slice(da, i).map(p => P(...p)), 'rgba(3,30,38,.78)', 3.4); da = i; } /* l'altra sempre scura e sottile: col colore della sua barca, rosso o arancio, si confonderebbe coi tratti persi */ const mia = (i0, i1, s = 1) => { const L = []; for (let i = i0; i <= i1; i += s) L.push(P(A.a[i], A.rl[i])); L.push(P(A.a[i1], A.rl[i1])); return L; }; linea(mia(A.via, n, 2), 'rgba(4,28,34,.6)', 6); linea(mia(A.via, n, 2), '#fff', 2.6);
    // dove si e' perso: il tratto in corallo, e il numero della riga. Il momento piu' caro col numero, gli altri con un punto
    const V = A.voci, forte = this.scelta; V.forEach((v, i) => { if (forte >= 0 && forte !== i) return; for (const m of v.momenti) if (m.i1 > m.i0 + 3) linea(mia(Math.max(A.via, m.i0), Math.min(n, m.i1)), forte === i ? '#ff6a4d' : 'rgba(255,106,77,.8)', forte === i ? 5 : 3.4); });
    const presi = []; const ordine = V.map((v, i) => i).sort((p, q) => (p === forte ? 1 : 0) - (q === forte ? 1 : 0) || q - p); for (const i of ordine) V[i].momenti.forEach((m, j) => { const p = P(A.a[m.i], A.rl[m.i]); if (j) { g.fillStyle = '#ff6a4d'; g.strokeStyle = '#041c22'; g.lineWidth = 1.5; g.beginPath(); g.arc(...p, 4.5, 0, 7); g.fill(); g.stroke(); } });
    for (const i of [...ordine].reverse()) { const m = V[i].momenti[0], [x, y] = P(A.a[m.i], A.rl[m.i]); let bx = x, by = y, best = -1; for (let t = 0; t < 17; t++) { const d = t ? 17 + 12 * Math.floor((t - 1) / 8) : 0, w = (t - 1) * Math.PI / 4 + .3, X1 = clamp(x + Math.sin(w) * d, 13, W - 13), Y1 = clamp(y - Math.cos(w) * d, 13, H - 13), libero = Math.min(99, ...presi.map(p => Math.hypot(p[0] - X1, p[1] - Y1))); if (libero > 25) { bx = X1; by = Y1; break; } if (libero > best) { best = libero; bx = X1; by = Y1; } } presi.push([bx, by, i, x, y]); }
    for (const [bx, by, i, x, y] of presi.sort((p, q) => (p[2] === forte ? 1 : 0) - (q[2] === forte ? 1 : 0))) { const si = forte < 0 || forte === i; g.globalAlpha = si ? 1 : .45; if (Math.hypot(bx - x, by - y) > 3) linea([[x, y], [bx, by]], '#ff6a4d', 2); g.fillStyle = '#ff6a4d'; g.strokeStyle = '#041c22'; g.lineWidth = 2; g.beginPath(); g.arc(bx, by, 11.5, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#2b0a04'; g.font = '700 15px "Titillium Web",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), bx, by + 1); g.globalAlpha = 1; }
    // di chi e' l'altra rotta: il nome accanto, dove le due rotte sono piu' lontane
    if (punti.length > 20) { let d = -1, w = punti[0]; for (let j = 8; j < punti.length - 8; j += 3) { const p = P(...punti[j]); let s = 1e9; for (let i = A.via; i <= n; i += 12) { const z = P(A.a[i], A.rl[i]); s = Math.min(s, Math.hypot(z[0] - p[0], z[1] - p[1])); } for (const z of presi) s = Math.min(s, Math.hypot(z[0] - p[0], z[1] - p[1])); if (s > d) { d = s; w = punti[j]; } } const [x, y] = P(...w), nome = this.nomi.get(X.chi[X.paragone]) || ''; g.font = '600 14px "Titillium Web",sans-serif'; g.textBaseline = 'middle'; const l = g.measureText(nome).width, sx = x + 10 + l > W - 4 || x > W / 2 && x - 10 - l > 4 && w[1] < 0 ? -1 : 1; g.textAlign = sx > 0 ? 'left' : 'right'; g.lineWidth = 4; g.strokeStyle = 'rgba(4,28,34,.7)'; g.strokeText(nome, x + sx * 10, y); g.fillStyle = '#fff'; g.fillText(nome, x + sx * 10, y); }
  }

  // ---------- il replay ----------
  // l'ora del momento sul nastro; null se il nastro non arriva piu' fin li'
  ora(v) { const m = v.momenti[0], t = this.X.C.t[m.da ?? m.i0] - this.X.scarto, R = this.a.replay().R; return t < R.da - .5 || t > R.a ? null : t; }
  rivedibile(v) { return this.a.replay().pronto && this.ora(v) !== null; }
  rivedi(v) { const r = this.a.replay(), t = this.ora(v), b = document.activeElement; if (t === null || !r.apri(true)) return; r.poi = () => { if (!this.visibile) return; this.disegna(); b?.focus?.({ preventScroll: true }); }; r.corre = true; r.salta(t - PRIMA); r.mostra(); }
}
// una barca che non c'era: il fantasma della regata del giorno, letto dal suo nastro come se fosse stata in acqua. Il giro non sta nella gamba: si conta, ogni volta che dalla poppa si torna di bolina
function fantasma(X, { nome, R, t }) {
  const Z = new Float32Array(X.na * 4), o = {}; let prima = 0, giro = 1; for (let k = 0; k < X.na; k++) { const q = X.C.t[Math.min(X.n - 1, k * 2)] - X.scarto; if (q < R.da || q > R.a || !R.posa(0, q, o)) continue; const leg = Math.max(0, ['via', 'bolina', 'poppa', 'arrivo', 'fine'].indexOf(R.gamba(0, q))); if (leg === 1 && prima === 2) giro++; prima = leg; Z[k * 4] = o.x; Z[k * 4 + 1] = o.y; Z[k * 4 + 2] = leg + 8 * giro; Z[k * 4 + 3] = 1; }
  X.A = [...X.A, Z]; X.chi = [...X.chi, 'fantasma']; X.paragone = X.A.length - 1; X.tFantasma = t ?? null;
}
