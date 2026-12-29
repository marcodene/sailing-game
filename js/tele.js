// Che cosa c'e' disegnato sulle vele di chi se le e' scelte (js/aspetto.js): i ferzi colorati del gennaker, i pannelli su randa e fiocco, la bandiera e il segno dei campioni. Le vele di sempre restano in js/sails.js e js/vele49.js: qui c'e' solo quello che si aggiunge.
// Si disegna in metri sulla vela vera: x dall'inferitura, y dalla base. L'immagine e' larga quanto la corda a quell'altezza, quindi verso la penna un metro diventa piu' largo: P lo sa, e un cerchio sulla vela resta un cerchio
import { clamp, lerp } from './wind.js';
import { bandiera, conBandiera, stella, strisce } from './bandiere.js';
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const canali = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), luce = h => { const [r, g, b] = canali(h).map(v => (v / 255) ** 2.2); return .21 * r + .72 * g + .07 * b; };
export const misto = (a, b, t) => { const p = canali(a), q = canali(b); return '#' + p.map((v, i) => Math.round(clamp(lerp(v, q[i], t), 0, 255)).toString(16).padStart(2, '0')).join(''); }, velato = (h, a) => `rgba(${canali(h).join(',')},${a})`;
// scritto sopra questo colore: scuro o chiaro
const sopra = h => (luce(h) > .30 ? '#14181d' : '#f4f6f5');
// una vela piana: corda a ogni altezza e altezza in metri; centro: x si conta da mezza corda invece che dall'inferitura
const piana = (w, h, corda, H, centro) => (x, y) => { const v = clamp(y / H, 0, 1); return [(centro ? .5 + x / corda(v) : x / corda(v)) * w, h * (1 - y / H)]; };
const giro = (g, P, L) => { g.beginPath(); L.forEach((p, i) => (i ? g.lineTo(...P(...p)) : g.moveTo(...P(...p)))); g.closePath(); };

// ---------- il gennaker ----------
// quanto e' largo a ogni altezza e quanto e' alto, in metri, misurati sulla vela gonfia
const GEN = { '29er': { H: 6.53, L: [[0, 4.37], [.14, 4.28], [.29, 4.08], [.43, 3.72], [.57, 3.17], [.71, 2.40], [.86, 1.38], [1, .04]] }, '49er': { H: 9.67, L: [[0, 6.57], [.14, 6.43], [.29, 6.11], [.43, 5.56], [.57, 4.71], [.71, 3.52], [.86, 1.99], [1, .06]] } };
const tratti = (T, v) => { let i = 0; while (i < T.length - 2 && T[i + 1][0] < v) i++; const [a, p] = T[i], [b, q] = T[i + 1]; return lerp(p, q, clamp((v - a) / (b - a), 0, 1)); };
// g, w, h: il foglio; d: quale disegno (DISEGNI.gen); c: i colori; barca, naz, num
export function gennaker(g, w, h, { d, c, barca, naz, num }) {
  const Z = GEN[barca] || GEN['29er'], corda = v => Math.max(.12, tratti(Z.L, v)), P = piana(w, h, corda, Z.H, true), k = w / 1024, H = Z.H, L0 = corda(0), [a, b, e = '#f3f5f4'] = c, R = rng(31 + d); let scritte = null; g.lineJoin = 'round';
  const tutto = q => { g.fillStyle = q; g.fillRect(0, 0, w, h); }, curva = (f, q) => { g.fillStyle = q; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 40; i++) g.lineTo(w * i / 40, h * (1 - f(i / 40))); g.lineTo(w, h); g.closePath(); g.fill(); }; // curva: tutto quello che sta sotto f(u)
  if (d === 1) { // spicchi: due colori che si alternano a raggiera dai tre angoli
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(w * i / 8 - .5, 0, w / 8 + 1, h * .62); } const ventaglio = (x, y, a0, a1, n) => { for (let i = 0; i < n; i++) { const p = lerp(a0, a1, i / n), q = lerp(a0, a1, (i + 1) / n); g.fillStyle = i % 2 ? b : a; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(p) * w * 1.5, y + Math.sin(p) * w * 1.5); g.lineTo(x + Math.cos(q) * w * 1.5, y + Math.sin(q) * w * 1.5); g.closePath(); g.fill(); } };
    g.save(); g.beginPath(); g.moveTo(0, h * .55); g.lineTo(w * .5, h * .64); g.lineTo(w * .5, h); g.lineTo(0, h); g.closePath(); g.clip(); ventaglio(0, h, -Math.PI / 2, 0, 8); g.restore(); g.save(); g.beginPath(); g.moveTo(w, h * .55); g.lineTo(w * .5, h * .64); g.lineTo(w * .5, h); g.lineTo(w, h); g.closePath(); g.clip(); ventaglio(w, h, -Math.PI / 2, -Math.PI, 8); g.restore();
  } else if (d === 2) { tutto(a); curva(u => .66 + .05 * Math.sin(Math.PI * u), b); curva(u => .36 + .05 * Math.sin(Math.PI * u), e); scritte = [b, .50]; }
  else if (d === 3) { tutto(a); curva(u => .54 + .20 * u, b); scritte = [b, .40]; }
  else if (d === 4) { tutto(a); const f = u => .30 + .36 * u + .13 * Math.sin(u * 5.6 - .5); curva(f, e); curva(u => f(u) - .085, b); scritte = [b, .22]; }
  else if (d === 5) { tutto(a); for (let i = 0; i < 3; i++) { const y = H * (.18 + .20 * i), l = L0 * .62, s = H * .085; giro(g, P, [[-l, y + H * .17], [0, y], [l, y + H * .17], [l, y + H * .17 + s], [0, y + s], [-l, y + H * .17 + s]]); g.fillStyle = b; g.fill(); } scritte = [a, .80, .8]; }
  else if (d === 6) { // il sole: un disco a meta' vela, tagliato da tre fessure che si allargano verso il basso
    tutto(a); const r = L0 * .235, y0 = H * .44; g.save(); g.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60 * 2 * Math.PI, p = P(Math.cos(t) * r, y0 + Math.sin(t) * r); if (i) g.lineTo(...p); else g.moveTo(...p); } g.closePath(); g.clip(); g.fillStyle = b; g.fillRect(0, 0, w, h); g.fillStyle = a; for (const [q, s] of [[-.24, .055], [-.47, .085], [-.72, .12]]) { const [, u] = P(0, y0 + q * r + s * r / 2); g.fillRect(0, u, w, s * r / H * h); } g.restore(); scritte = [a, .13, .8];
  } else if (d === 7) { patria(g, w, h, P, naz, L0, H); scritte = null; }
  ferzi(g, w, h, k, R); if (scritte) targa(g, P, corda, naz, num, scritte[0], H * scritte[1], L0 * .105 * (scritte[2] || 1), H); rinforzi(g, w, h, k, d === 7 ? '#14181d' : misto(luce(a) < luce(b || a) ? a : b || a, '#0b1220', .55));
}
// la bandiera su tutta la vela, come alle Olimpiadi: le strisce diventano pannelli, le croci si allungano, le altre stanno intere su un pannello in mezzo
function patria(g, w, h, P, naz, L0, H) {
  const S = strisce(naz) || {}, T = S.h || S.v, q = S.q || T?.map(() => 1), t = q?.reduce((a, b) => a + b, 0); g.fillStyle = S.campo || '#f3f5f4'; g.fillRect(0, 0, w, h); if (T && !S.piu) { let s = 0; T.forEach((c, i) => { g.fillStyle = c; const p = s / t, d = q[i] / t; if (S.h) g.fillRect(0, h * p * .92 + (i ? h * .04 : 0), w, h * d * .92 + h * .08); else g.fillRect(w * p, 0, w * d + 1, h); s += q[i]; }); return; }
  if (S.nord || S.tutta) { bandiera(g, naz, 0, h * .02, w, h * .98); return; } if (!conBandiera(naz)) return; const l = L0 * (S.campo ? .92 : .60), c = document.createElement('canvas'); c.width = 768; c.height = Math.round(768 / S.r); bandiera(c.getContext('2d'), naz, 0, 0, 768); const a = l / S.r, y0 = H * .40 - a / 2, n = Math.max(24, Math.round(a / H * h / 3)); for (let i = 0; i < n; i++) { const y = y0 + a * (1 - i / n), [x0, u0] = P(-l / 2, y - a / n / 2), [x1] = P(l / 2, y - a / n / 2); g.drawImage(c, 0, c.height * i / n, c.width, c.height / n, x0, u0 - a / n / H * h / 2 - .5, x1 - x0, a / n / H * h + 1); }
}
// i ferzi: lo stesso taglio a raggiera della vela di sempre. Ogni pezzo di tela cambia il colore di pochissimo, e la cucitura e' un filo piu' scuro
function ferzi(g, w, h, k, R) {
  const seam = () => { g.strokeStyle = 'rgba(6,14,40,.34)'; g.lineWidth = 2.4 * k; g.stroke(); }, tela = () => { g.fillStyle = R() < .5 ? `rgba(0,0,0,${.02 + .07 * R()})` : `rgba(255,255,255,${.02 + .07 * R()})`; g.fill(); seam(); }, fan = (x, y, r, a0, a1, n) => { for (let i = 0; i < n; i++) { const a = lerp(a0, a1, i / n), b = lerp(a0, a1, (i + 1) / n); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); g.closePath(); tela(); } }, dentro = (L, f) => { g.save(); g.beginPath(); L.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h))); g.closePath(); g.clip(); f(); g.restore(); };
  for (let i = 3; i < 6; i++) { g.beginPath(); g.moveTo(0, h * i / 9); g.quadraticCurveTo(w / 2, h * (i / 9 + .02), w, h * i / 9); g.lineTo(w, h * (i + 1) / 9); g.quadraticCurveTo(w / 2, h * ((i + 1) / 9 + .02), 0, h * (i + 1) / 9); g.closePath(); tela(); }
  dentro([[0, .60], [.44, .60], [.50, 1], [0, 1]], () => fan(0, h, w * 1.1, -Math.PI / 2, 0, 9)); dentro([[1, 1], [1, .52], [.44, .60], [.50, 1]], () => fan(w, h, w * 1.1, Math.PI, Math.PI * 1.5, 9)); dentro([[0, 0], [1, 0], [1, .38], [0, .38]], () => { for (let i = 0; i < 10; i++) { g.beginPath(); g.rect(w * i / 10, 0, w / 10, h * .38); tela(); } });
}
// angoli rinforzati, l'occhiello in mezzo dove tira il recupero, i bordi
function rinforzi(g, w, h, k, c) { g.fillStyle = velato(c, .62); for (const [x, y, r] of [[0, h, 118], [w, h, 118]]) { g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill(); } g.fillRect(0, 0, w, 60 * k); g.beginPath(); g.arc(w * .5, h * .60, 26 * k, 0, 7); g.fill(); g.fillRect(0, 0, 9 * k, h); g.fillRect(w - 9 * k, 0, 9 * k, h); g.fillRect(0, h - 9 * k, w, 9 * k); }
// nazione e numero, una sopra l'altro, alti 'a' metri: la regola li vuole anche sul gennaker (Appendice G)
function targa(g, P, corda, naz, num, fondo, y, a, H) { g.fillStyle = sopra(fondo); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 100px "Titillium Web",sans-serif'; for (const [t, q] of [[naz, y + a * .62], [num, y - a * .62]]) { const [x, u] = P(0, q), [x1] = P(1, q), [, u1] = P(0, q - 1); g.save(); g.translate(x, u); g.scale((x1 - x) * a / 72, (u1 - u) * a / 72); g.fillText(t, 0, 0); g.restore(); } }

// ---------- randa e fiocco ----------
// Sotto i nastri (29er) o sopra la fibra (49er): i pannelli colorati. Q: { corda, H, chi: 'randa' o 'fiocco', nera }; s: lo stile delle vele. Le strisce salgono dalla mura alla balumina con la stessa pendenza su tutte e due, e a vele cazzate continuano da una all'altra
export function pannelli(g, w, h, s, { corda, H, chi, nera }) {
  if (!s?.d) return; const P = piana(w, h, corda, H), c = s.c[1], al = nera ? .90 : .80, randa = chi === 'randa', B = corda(0), su = (x, y) => [x, y + x * .62];
  if (s.d === 1) { const y0 = H * (randa ? .752 : .66); g.fillStyle = velato(c, al); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h * (1 - y0 / H)); g.lineTo(0, h * (1 - y0 / H)); g.closePath(); g.fill(); } // la penna, fino alla stecca
  else if (s.d === 2) { const y = randa ? H * .10 : H * .20, l = nera ? .62 : .46; g.fillStyle = velato(c, al); giro(g, P, [su(-.1, y), su(B * .5, y), su(B * 1.1, y), su(B * 1.1, y + l), su(B * .5, y + l), su(-.1, y + l)]); g.fill(); }
  else if (s.d === 4) { const n = 5, y = randa ? H * .09 : H * .19, l = nera ? .075 : .055, p = nera ? .165 : .125; g.fillStyle = velato(c, al); for (let i = 0; i < n; i++) { const q = y + i * p; giro(g, P, [su(-.1, q), su(B * .5, q), su(B * 1.1, q), su(B * 1.1, q + l), su(B * .5, q + l), su(-.1, q + l)]); g.fill(); } }
}
// La bandiera e il segno dei campioni sulla randa, in alto dove li si vede. DOVE: a che punto stanno, [metri dall'inferitura, altezza da 0 a 1, larghezza o raggio in metri]
const DOVE = { '29er': { band: [.46, .820, .56], segno: [.30, .926, .135] }, '49er': { band: [1.02, .637, .47], segno: [1.18, .897, .15] } };
// Sono due adesivi, uno per faccia, e tutti e due si leggono dritti: guardando la randa da dritta il foglio e' allo specchio, e li' lo shader li gira (js/sails.js, GIRA). Torna i due rettangoli: [da che altezza, a che altezza, dove sta il mezzo sotto e sopra (frazione della corda)], e quanto sono larghi rispetto a quel mezzo. Niente da girare: null
export function adesivi(id, s, naz, corda, H) { if (!s || !(s.bandiera && conBandiera(naz)) && !s.segno) return null; const Z = DOVE[id], r = ([x, v, l], a) => { const v0 = v - a / 2 / H, v1 = v + a / 2 / H; return [v0, v1, x / corda(v0), x / corda(v1), l / 2 / x]; }, no = [0, 0, 0, 0, 0]; return [s.bandiera && conBandiera(naz) ? r(Z.band, Z.band[2] / strisce(naz).r) : no, s.segno ? r([Z.segno[0], Z.segno[1], Z.segno[2] * 2.4], Z.segno[2] * 2.4) : no]; }
export function insegne(g, w, h, s, naz, { corda, H, id }) {
  if (!s) return; const P = piana(w, h, corda, H), dove = DOVE[id], [bx, bv, bl] = dove.band, [sx, sv, sr] = dove.segno;
  if (s.bandiera && conBandiera(naz)) { const S = strisce(naz), a = bl / S.r, y = bv * H, c = document.createElement('canvas'); c.width = 384; c.height = Math.round(384 / S.r); bandiera(c.getContext('2d'), naz, 0, 0, 384); const n = 24; for (let i = 0; i < n; i++) { const q = y + a / 2 - a * (i + .5) / n, [x0, u] = P(bx - bl / 2, q), [x1] = P(bx + bl / 2, q), t = a / n / H * h; g.drawImage(c, 0, c.height * i / n, c.width, c.height / n, x0, u - t / 2 - .5, x1 - x0, t + 1); } }
  if (s.segno) { const [x, y] = P(sx, sv * H), [x1] = P(sx + 1, sv * H), [, y1] = P(sx, sv * H - 1); g.save(); g.translate(x, y); g.scale((x1 - x) * sr, (y1 - y) * sr); segno(g, s.segno); g.restore(); }
}
// il segno dentro un cerchio di raggio uno. 1 guidone, 2 stella blu, 3 scudetto, 4 stella d'argento, 5 stella d'oro. Attorno un filo bianco, che si legge anche sulla fibra nera
export function segno(g, i) {
  g.lineJoin = 'round'; if (i === 1) { const f = k => { g.beginPath(); g.moveTo(-.95 * k, -.62 * k); g.lineTo(1.05 * k, 0); g.lineTo(-.95 * k, .62 * k); g.closePath(); }; g.fillStyle = '#f4f6f5'; f(1.1); g.fill(); g.fillStyle = '#1c4cd0'; f(.94); g.fill(); g.save(); f(.94); g.clip(); g.fillStyle = '#f4f6f5'; g.fillRect(-1, -.16, 2.2, .32); g.fillRect(-.62, -1, .26, 2); g.restore(); return; }
  if (i === 3) { const f = k => { g.beginPath(); g.moveTo(-.74 * k, -.88 * k); g.quadraticCurveTo(0, -.72 * k, .74 * k, -.88 * k); g.lineTo(.74 * k, .12 * k); g.quadraticCurveTo(.70 * k, .72 * k, 0, 1.02 * k); g.quadraticCurveTo(-.70 * k, .72 * k, -.74 * k, .12 * k); g.closePath(); }; g.fillStyle = '#c9a227'; f(1.06); g.fill(); g.save(); f(.95); g.clip(); ['#008c45', '#f4f9ff', '#cd212a'].forEach((c, j) => { g.fillStyle = c; g.fillRect(-.75 + j * .5, -1, .51, 2.2); }); g.restore(); return; }
  const c = { 2: ['#1c4cd0', '#f4f6f5'], 4: ['#c4cbd1', '#59636b'], 5: ['#e9b61f', '#8a5f06'] }[i]; stella(g, 0, .06, 1.12, 5, c[1], .43); stella(g, 0, .06, .96, 5, c[0], .41); g.fillStyle = 'rgba(255,255,255,.30)'; for (let j = 0; j < 5; j++) { const q = -Math.PI / 2 + j * 1.25664, r = q - .62832; g.beginPath(); g.moveTo(0, .06); g.lineTo(Math.cos(q) * .96, .06 + Math.sin(q) * .96); g.lineTo(Math.cos(r) * .39, .06 + Math.sin(r) * .39); g.closePath(); g.fill(); }
}
