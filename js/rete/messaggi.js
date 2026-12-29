// Quello che viaggia fra pagina e servitore. Lo stato di una barca sta in 118 byte: 1 mm, 0,01 gradi, 1 mm/s. Nessuna dipendenza dal browser.
// Il tempo e' in passi di fisica (1/120 s) contati dal via: negativi prima della partenza, uguali per tutti.
// Una spedizione binaria: [tipo][quante barche][barca][barca]... Tipo 1: stati. Tipo 2: la mano del prodiere, quando le due persone di una barca stanno su due computer.
// PROTOCOLLO si alza quando cambia quello che viaggia, e anche quando cambia una sfida o se ne aggiunge una (js/sfide.js): chi ha ancora la pagina vecchia ne farebbe un'altra, e i risultati finirebbero nella stessa classifica
export const PROTOCOLLO = 16, BYTE = 118, TIPO_STATO = 1, TIPO_MANO = 2, TESTA = 2;
export const COMPUTER = 200; // da qui in su i numeri delle barche portate dal computer di chi comanda la stanza
const PI = Math.PI, FASI = ['in', 'hook', 'out', 'unhook'], GAMBE = ['via', 'bolina', 'poppa', 'arrivo', 'fine', 'lasco'], GENTE = ['cade', 'nuota', 'tiene', 'sale', 'deriva', 'scavalca', 'bordo', 'dentro', 'appeso', 'gatto', 'posto'], VELE = [['main', 4], ['jib', 2], ['gen', 3]], LAGO = ['', 'tuffo', 'galla', 'nuota', 'tiene', 'sale'], CAVO = ['vola', 'traino', 'risale'];
const lim = (v, a, b) => (v < a ? a : v > b ? b : v), i16 = v => lim(Math.round(v), -32767, 32767), i8 = v => lim(Math.round(v), -127, 127), u8 = v => lim(Math.round(v), 0, 255);
export const giro = a => { a = (a + PI) % (2 * PI); if (a < 0) a += 2 * PI; return a - PI; };
export const spedizione = quante => { const u = new Uint8Array(TESTA + quante * BYTE); u[0] = TIPO_STATO; u[1] = quante; return u; };
export const quante = u => (u.byteLength > TESTA && u[0] === TIPO_STATO && u.byteLength === TESTA + u[1] * BYTE ? u[1] : 0);

// b: Boat di js/physics.js, e: il suo posto in regata (gamba, giri, penalita'), n: numero della barca, via: chi la porta e' altrove e guida il computer
export function scrivi(u, k, b, e, n, passo, via) {
  const v = new DataView(u.buffer, u.byteOffset + TESTA + k * BYTE, BYTE), c = b.cmd, dn = b.dn, m = b.mob; let o = 0; const B = x => v.setUint8(o++, x & 255), H = x => { v.setInt16(o, x, true); o += 2; }, W = x => { v.setInt32(o, x, true); o += 4; };
  B(n); B(GAMBE.indexOf(e.leg) | (e.ocs ? 32 : 0) | (Math.min(2, e.pen) << 6)); W(passo); W(Math.round(b.x * 1000)); W(Math.round(b.y * 1000)); H(i16(giro(b.psi) * 1e4)); H(i16(giro(b.phi) * 1e4)); H(i16(b.u * 1000)); H(i16(b.v * 1000)); H(i16(b.r * 5000)); H(i16(b.p * 5000)); H(i16(b.boom * 1e4)); H(i16(b.boomV * 1000));
  B(i8(b.rud * 170)); B(u8(b.sMain * 255)); B(u8(b.sJib * 255)); B(u8(b.sGen * 255)); B(u8(b.out * 255)); B(u8(b.vang * 255)); B(i8(b.helmY * 65)); B(i8(b.crewY * 65)); B(u8(b.trap * 255)); B(u8((dn.albero ? b.tela : b.hoist) * 255)); B(i8(b.aftH * 75)); B(u8(b.plane * 255)); B(u8(b.res * 255)); B(i8(b.push / 10));
  B(u8(b.genA * 160)); B(u8(b.genSwap * 255)); B(u8(b.shade * 255)); for (let i = 0; i < 3; i++) B(u8(b.curl[i] * 255)); for (let i = 0; i < 3; i++) B(u8(b.gmem[i] * 2.5));
  B(i8(c.rud * 170)); B(u8(c.main * 255)); B(u8(c.jib * 255)); B(u8(c.gen * 255)); B(i8(c.helmY * 65)); B(i8(c.crewY * 65)); B(u8(c.trapExt * 255)); B(i8(c.aftH * 75)); B(u8(b.pumpT * 255));
  B((b.holder === 'helm' ? 1 : 0) | (b.onPlane ? 2 : 0) | (b.genSide > 0 ? 4 : 0) | (c.gen_up ? 8 : 0) | (c.trap ? 16 : 0) | (FASI.indexOf(b.trapPhase) << 5) | (b.mode === 'sail' ? 0 : 128));
  B((b.passT > 0 ? 1 : 0) | (b.wantR ? 2 : 0) | (c.boomPull > 0 ? 4 : c.boomPull < 0 ? 8 : 0) | (b.gat ? 16 : 0) | (dn.palo ? 32 : 0) | (dn.timone ? 64 : 0) | (via ? 128 : 0));
  for (const [q, N] of VELE) for (let i = 0; i < N; i++) B(u8(dn.str[q][i] * 255)); B(u8(dn.acqua / 1.1)); B(m ? GENTE.indexOf(m.helm.st) | (GENTE.indexOf(m.crew.st) << 4) : 0);
  H(i16(b.heave * 1000)); H(i16(b.pitch * 1e4)); B(i8(b.heaveV * 12)); B(i8(b.pitchV * 50)); B(i8(b.aftC * 48)); B(i8(c.aftC * 48)); B(u8(b.cun * 255)); B(u8(b.der * 255)); B((c.farf ? 1 : 0) | (dn.albero ? 2 : 0) | (dn.latoA > 0 ? 4 : 0)); B(u8(e.k ?? e.lap)); // il giro; nei percorsi oltre al bastone a che gamba e' (js/percorsi.js)
  // chi e' appeso al filo o in acqua mentre la barca naviga (js/corpi.js): posti in centimetri dalla barca
  { const w = b.cavo, W = b.cavoH, C = b.uomo.crew, T = b.uomo.helm, filo = w => { for (let i = 0; i < 9; i++) B(i8((w.p[i] - (i % 3 === 0 ? b.x : i % 3 === 1 ? b.y : 0)) * 32)); B(u8(w.t * 20)); B(u8(w.q * 255)); B(u8((w.T || 0) / 18)); }, uno = z => { H(i16((z.x - b.x) * 100)); H(i16((z.y - b.y) * 100)); B(i8(giro(z.psi) / PI * 127)); B(u8(z.t * 20)); B(u8(z.q * 255)); B(i8(z.gx * 50)); B(i8(z.gy * 50)); B(u8(z.v * 100)); B(u8(z.fuori)); }, vuoto = k => { for (let i = 0; i < k; i++) B(0); };
    B((w ? 6 : C ? LAGO.indexOf(C.st) : 0) | ((W ? 6 : T ? LAGO.indexOf(T.st) : 0) << 3) | (b.timona === 'crew' ? 64 : 0)); B((w ? Math.max(0, CAVO.indexOf(w.st)) : 0) | ((C ? C.lato + 1 : 1) << 2) | ((T ? T.lato + 1 : 1) << 4) | (w && w.s > 0 ? 64 : 0)); B(i8(b.cede * 150));
    if (w) filo(w); else if (C) { uno(C); B(0); } else vuoto(12); if (W) filo(W); else if (T) { uno(T); B(0); } else vuoto(12);
    // il timoniere al suo trapezio, dove ce ne sono due: quanto e' fuori, in che gesto, che cosa vuole
    B((W ? Math.max(0, CAVO.indexOf(W.st)) : 0) | (W && W.s > 0 ? 4 : 0) | (FASI.indexOf(b.trapPhaseH) << 3) | (c.trapH ? 32 : 0)); B(u8(b.trapH * 255)); B(u8(c.trapExtH * 255)); B(i8(b.cedeH * 150)); }
  if (o !== BYTE) throw new Error('lunghezza ' + o); return u;
}
export function leggi(u, k) {
  const v = new DataView(u.buffer, u.byteOffset + TESTA + k * BYTE, BYTE); let o = 0; const B = () => v.getUint8(o++), Bs = () => v.getInt8(o++), H = () => { const x = v.getInt16(o, true); o += 2; return x; }, W = () => { const x = v.getInt32(o, true); o += 4; return x; }, F = () => B() / 255;
  const n = B(), q = B(), s = { n, leg: GAMBE[q & 7] || 'via', lap: 1, ocs: !!(q & 32), pen: q >> 6, passo: W(), x: W() / 1000, y: W() / 1000, psi: H() / 1e4, phi: H() / 1e4, u: H() / 1000, v: H() / 1000, r: H() / 5000, p: H() / 5000, boom: H() / 1e4, boomV: H() / 1000, rud: Bs() / 170, sMain: F(), sJib: F(), sGen: F(), out: F(), vang: F(), helmY: Bs() / 65, crewY: Bs() / 65, trap: F(), hoist: F(), aftH: Bs() / 75, plane: F(), res: F(), push: Bs() * 10, genA: B() / 160, genSwap: F(), shade: F(), curl: [F(), F(), F()], gmem: [B() / 2.5, B() / 2.5, B() / 2.5] };
  s.cmd = { rud: Bs() / 170, main: F(), jib: F(), gen: F(), helmY: Bs() / 65, crewY: Bs() / 65, trapExt: F(), aftH: Bs() / 75 }; s.pumpT = F(); const f = B(), g = B();
  s.holder = f & 1 ? 'helm' : 'crew'; s.onPlane = !!(f & 2); s.genSide = f & 4 ? 1 : -1; s.cmd.gen_up = !!(f & 8); s.cmd.trap = !!(f & 16); s.trapPhase = FASI[(f >> 5) & 3]; s.scuffia = !!(f & 128);
  s.passa = !!(g & 1); s.wantR = !!(g & 2); s.cmd.boomPull = g & 4 ? 1 : g & 8 ? -1 : 0; s.gatto = !!(g & 16); s.palo = !!(g & 32); s.timone = !!(g & 64); s.via = !!(g & 128);
  s.str = {}; for (const [q, N] of VELE) s.str[q] = Array.from({ length: N }, F); s.acqua = B() * 1.1; const m = B(); s.gente = s.scuffia ? [GENTE[m & 15], GENTE[m >> 4]] : null; s.heave = H() / 1000; s.pitch = H() / 1e4; s.heaveV = Bs() / 12; s.pitchV = Bs() / 50; s.aftC = Bs() / 48; s.cmd.aftC = Bs() / 48; s.cun = F(); s.der = F(); { const z = B(); s.cmd.farf = !!(z & 1); s.albero = !!(z & 2); s.latoA = z & 4 ? 1 : -1; s.tela = s.hoist; if (s.albero) s.hoist = 0; } s.lap = Math.max(1, B());
  { const a = B(), z = B(), ce = Bs() / 150, C = a & 7, T = (a >> 3) & 7, uno = (st, lato) => ({ st, lato, x: s.x + H() / 100, y: s.y + H() / 100, psi: Bs() / 127 * PI, t: B() / 20, q: F(), gx: Bs() / 50, gy: Bs() / 50, v: B() / 100, fuori: B() }), salta = k => { o += k; }, filo = () => { const p = []; for (let i = 0; i < 9; i++) p.push(Bs() / 32 + (i % 3 === 0 ? s.x : i % 3 === 1 ? s.y : 0)); return { st: 'traino', s: 1, p, t: B() / 20, q: F(), T: B() * 18 }; }; let cavo = null, cavoH = null, crew = null, helm = null;
    if (C === 6) { cavo = filo(); cavo.st = CAVO[z & 3] || 'traino'; cavo.s = z & 64 ? 1 : -1; } else if (LAGO[C]) { crew = uno(LAGO[C], ((z >> 2) & 3) - 1); salta(1); } else salta(12); if (T === 6) cavoH = filo(); else if (LAGO[T]) { helm = uno(LAGO[T], ((z >> 4) & 3) - 1); salta(1); } else salta(12);
    const h = B(); if (cavoH) { cavoH.st = CAVO[h & 3] || 'traino'; cavoH.s = h & 4 ? 1 : -1; } s.trapPhaseH = FASI[(h >> 3) & 3]; s.cmd.trapH = !!(h & 32); s.trapH = F(); s.cmd.trapExtH = F(); const ceH = Bs() / 150; s.persone = cavo || cavoH || crew || helm || a & 64 || ce || ceH ? { cavo, cavoH, crew, helm, timona: a & 64 ? 'crew' : 'helm', cede: ce, cedeH: ceH } : null; } return s;
}
// il servitore guarda solo questi pochi campi, senza conoscere la fisica
export function testata(u, k) { const v = new DataView(u.buffer, u.byteOffset + TESTA + k * BYTE, BYTE), q = v.getUint8(1), g = v.getUint8(63); return { n: v.getUint8(0), leg: GAMBE[q & 7], ocs: !!(q & 32), pen: q >> 6, lap: Math.max(1, v.getUint8(86)), passo: v.getInt32(2, true), x: v.getInt32(6, true) / 1000, y: v.getInt32(10, true) / 1000, psi: v.getInt16(14, true) / 1e4, phi: v.getInt16(16, true) / 1e4, u: v.getInt16(18, true) / 1000, v: v.getInt16(20, true) / 1000, r: v.getInt16(22, true) / 5000, scuffia: !!(v.getUint8(62) & 128), timone: !!(g & 64) }; }
// --- la mano del prodiere: che cosa comanda adesso chi sta sulla stessa barca da un altro computer. 16 byte, piu' due per ogni colpo ---
// M: { n barca, passo, vita: numero a caso di questa pagina, mie: quali comandi muove la persona e non il computer, issa: la drizza l'ha toccata lui da poco, c: comandi, az: [[numero, colpo]...] }
export const MIE = ['corpo', 'fiocco', 'gennaker', 'randa', 'lungo', 'cun', 'deriva'], COLPI = ['', 'dai', 'pompa', 'gatto', 'raddrizza', 'ripara'], MANO = 18;
export function scriviMano(M) {
  const L = M.az || [], u = new Uint8Array(MANO + 2 * L.length), v = new DataView(u.buffer), c = M.c; u[0] = TIPO_MANO; u[1] = M.n; v.setInt32(2, M.passo, true); u[6] = M.vita; MIE.forEach((k, i) => { if (M.mie[k]) u[7] |= 1 << i; }); u[8] = (c.trap ? 1 : 0) | (c.gen_up ? 2 : 0) | (M.issa ? 4 : 0) | (c.farf ? 8 : 0) | (M.apre ? 16 : 0); const largo = Math.abs(c.crewY) > .97; if (largo) u[8] |= 32; // largo: seduto piu' fuori di quanto ci sta in un byte a passi di otto millimetri (le ali del 49er): passi doppi
  v.setInt8(9, i8(c.crewY * (largo ? 65 : 130))); u[10] = u8(c.trapExt * 255); v.setInt8(11, i8(c.aftC * 48)); u[12] = u8(c.jib * 255); u[13] = u8(c.gen * 255); u[14] = u8(c.main * 255); u[15] = L.length; u[16] = u8(c.cun * 255); u[17] = u8(c.der * 255); L.forEach(([n, q], i) => { u[MANO + 2 * i] = n; u[MANO + 1 + 2 * i] = COLPI.indexOf(q); }); return u;
}
export const manoBuona = u => u.byteLength >= MANO && u[0] === TIPO_MANO && u[15] <= 6 && u.byteLength === MANO + 2 * u[15];
export function leggiMano(u) {
  if (!manoBuona(u)) return null; const v = new DataView(u.buffer, u.byteOffset, u.byteLength), mie = {}; MIE.forEach((k, i) => { mie[k] = !!(u[7] & (1 << i)); }); const az = []; for (let i = 0; i < u[15]; i++) { const q = COLPI[u[MANO + 1 + 2 * i]]; if (q) az.push([u[MANO + 2 * i], q]); }
  return { n: u[1], passo: v.getInt32(2, true), vita: u[6], mie, issa: !!(u[8] & 4), apre: !!(u[8] & 16), c: { farf: !!(u[8] & 8), cun: u[16] / 255, der: u[17] / 255, trap: !!(u[8] & 1), gen_up: !!(u[8] & 2), crewY: u[8] & 32 ? lim(v.getInt8(9) / 65, -1.6, 1.6) : lim(v.getInt8(9) / 130, -.97, .97), trapExt: u[10] / 255, aftC: lim(v.getInt8(11) / 48, -2.6, 1.5), jib: u[12] / 255, gen: u[13] / 255, main: u[14] / 255 }, az };
}
export const numero = (u, k) => u[TESTA + k * BYTE], pezzo = (u, k) => u.slice(TESTA + k * BYTE, TESTA + (k + 1) * BYTE);
export const unisci = L => { const u = spedizione(L.length); L.forEach((p, k) => u.set(p, TESTA + k * BYTE)); return u; };

// il risultato di una sfida (viaggia, js/sfide.js), ripulito: v il valore, k la chiave con cui si mette in ordine, p il perche', q i voti della coppia. Senza v non e' riuscita
export function esitoPulito(e) { e = e && typeof e === 'object' ? e : {}; const z = (x, m) => (Number.isFinite(x) ? lim(x, -m, m) : null), v = z(e.v, 1e4), k = z(e.k, 1e4); return { v: k === null ? null : v, k: v === null ? null : k, p: lim(Math.trunc(z(e.p, 20) ?? 0), 0, 20), ...(Array.isArray(e.q) && e.q.length === 5 ? { q: e.q.map(x => z(x, 99) ?? 0) } : null) }; }

// i danni che un urto puo' fare, in poche cifre: ['colpo', x, y, nx, ny, E, punta] ['strappa', vela, striscia, quanto, causa] ['spezza', cosa]. Chi riceve controlla sempre: da qui passa quello che arriva dalla rete
const N = (v, a, b) => (Number.isFinite(+v) ? lim(+v, a, b) : 0), T = (v, k) => Math.round(v * k) / k;
export function danniPuliti(L, max = 40) {
  const o = []; if (!Array.isArray(L)) return o; for (const e of L.slice(0, max)) { if (!Array.isArray(e)) continue; const [q, a, b, c, d, E, P] = e;
    if (q === 'colpo') { const nx = N(c, -1, 1), ny = N(d, -1, 1); o.push(['colpo', T(N(a, -2.6, 2.6), 1000), T(N(b, -1.6, 1.6), 1000), T(nx, 1000), T(ny, 1000), T(N(E, 0, 4000), 10), !!P]); }
    else if (q === 'strappa') { const V = VELE.find(v => v[0] === a), i = b | 0; if (V && i >= 0 && i < V[1]) o.push(['strappa', a, i, T(N(c, 0, 1), 1000), d === 'prua' ? 'prua' : 'albero']); }
    else if (q === 'spezza' && (a === 'palo' || a === 'timone' || a === 'albero')) o.push(['spezza', a]); } return o; }
