// Tastiere che non sentono tutto. Le tastiere economiche e quelle dei portatili sono griglie di righe e colonne senza diodi: se tre tasti stanno su tre angoli di un rettangolo,
// il quarto sembrerebbe premuto anche lui, e la scheda preferisce non annunciare l'ultimo arrivato. Le maiuscole di solito si sentono anche insieme agli altri tasti (en.wikipedia.org/wiki/Key_rollover), e qui passano sempre.
// node test/duo_matrici.mjs stampa quanto spesso si perde un tasto, per la divisione scelta e per le altre che avevamo pensato.
const MOD = /^(Shift|Control|Alt|Meta)/;
// modello 1: righe e colonne della griglia come le file e le colonne che si vedono sulla tastiera
const FILE = [['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'], ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'], ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Backslash'], ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'], ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight']];
export const TUTTI = FILE.flat();
export const visibile = (() => { const m = {}; FILE.forEach((f, r) => f.forEach((c, i) => { m[c] = [r, r === 4 ? 12 + i : i]; })); return m; })();
// modello 2: griglia 8 x 16 a caso (di quella vera di un MacBook non c'e' lo schema)
export function aCaso(seme) { let s = seme * 48271 % 2147483647 || 1; const r = () => (s = s * 16807 % 2147483647) / 2147483647, P = []; for (let a = 0; a < 8; a++) for (let b = 0; b < 16; b++) P.push([a, b]); for (let i = P.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [P[i], P[j]] = [P[j], P[i]]; } const m = {}; TUTTI.forEach((c, i) => { m[c] = P[i]; }); return m; }
// tasti annunciati, in ordine di pressione: chi completerebbe un rettangolo di tre angoli resta muto
export function sente(giu, M) { const A = []; for (const c of giu) { if (MOD.test(c)) { A.push(c); continue; } const q = M[c]; if (!q) { A.push(c); continue; } const N = [...A.filter(x => M[x]).map(x => M[x]), q], R = new Map(); let muto = false; for (const [r, k] of N) { if (!R.has(r)) R.set(r, new Set()); R.get(r).add(k); } const L = [...R.values()]; for (let i = 0; i < L.length && !muto; i++) for (let j = i + 1; j < L.length; j++) { const com = [...L[i]].filter(k => L[j].has(k)).length; if (com && (L[i].size > 1 || L[j].size > 1)) { muto = true; break; } } if (!muto) A.push(c); } return new Set(A); }
export const filtroMatrice = M => (giu, prima) => { const ord = [...prima].filter(c => giu.has(c)); for (const c of giu) if (!ord.includes(c)) ord.push(c); return sente(ord, M); };
export const filtroDue = (giu, prima) => { const o = new Set(); let n = 0; for (const c of [...prima].filter(c => giu.has(c)).concat([...giu].filter(c => !prima.has(c)))) { if (MOD.test(c)) o.add(c); else if (n < 2) { o.add(c); n++; } } return o; }; // la peggiore: mai piu' di due tasti insieme

// divisioni della tastiera messe a confronto: per ogni persona gli assi che si tengono premuti e il tasto per passare la randa
export const DIVISIONI = {
  'scelta: QWE ASD ⇧ / OPÈ LÒÀ ⇧': { sx: [['KeyA', 'KeyD'], ['KeyW', 'KeyS']], dx: [['KeyL', 'Quote'], ['KeyP', 'Semicolon'], ['KeyO', 'BracketLeft']], randa: ['ShiftLeft', 'ShiftRight'] },
  'WASD / frecce, randa su F e /': { sx: [['KeyA', 'KeyD'], ['KeyW', 'KeyS']], dx: [['ArrowLeft', 'ArrowRight'], ['ArrowUp', 'ArrowDown'], ['Period', 'Slash']], randa: ['KeyF', 'Slash'] },
  'scelta, timone con le frecce': { sx: [['KeyA', 'KeyD'], ['KeyW', 'KeyS']], dx: [['ArrowLeft', 'ArrowRight'], ['ArrowUp', 'ArrowDown'], ['KeyO', 'BracketLeft']], randa: ['ShiftLeft', 'ShiftRight'] },
  'WASD / IJKL, randa su F e H': { sx: [['KeyA', 'KeyD'], ['KeyW', 'KeyS']], dx: [['KeyJ', 'KeyL'], ['KeyI', 'KeyK'], ['KeyU', 'KeyO']], randa: ['KeyF', 'KeyH'] },
};
// situazioni che capitano davvero, coi tasti dalla parte giusta: v = verso (0 sinistra, 1 destra). In virata il timoniere accosta da una parte e si sposta dall'altra, in strambata tutto va dalla stessa
const CASI = [['di bolina: timone + peso del prodiere', D => [0, 1].flatMap(v => [0, 1].map(u => [D.dx[0][v], D.sx[0][u]]))], ['raffica: timone + peso e scotta', D => [0, 1].flatMap(v => [0, 1].flatMap(u => [0, 1].map(k => [D.dx[0][v], D.sx[0][u], D.sx[1][k]])))], ['virata: timone, i due pesi', D => [0, 1].map(v => [D.dx[0][v], D.dx[2][1 - v], D.sx[0][1 - v]])], ['virata con la scotta', D => [0, 1].flatMap(v => [0, 1].map(k => [D.dx[0][v], D.dx[2][1 - v], D.sx[0][1 - v], D.sx[1][k]]))], ['strambata: timone, i due pesi', D => [0, 1].map(v => [D.dx[0][v], D.dx[2][v], D.sx[0][v]])], ['randa mentre si timona e ci si sposta', D => [0, 1].flatMap(v => [0, 1].flatMap(u => D.randa.map(r => [D.dx[0][v], D.sx[0][u], r])))], ['randa mentre si timona, ci si sposta e si lasca', D => [0, 1].flatMap(v => [0, 1].flatMap(u => D.randa.map(r => [D.dx[0][v], D.sx[0][u], D.sx[1][1], r])))]];
export function rischio(D, M, [, f]) { const L = f(D); return L.filter(x => sente(x, M).size < x.length).length / L.length; }
if (process.argv[1].endsWith('duo_matrici.mjs')) {
  const N = 1500, pc = v => (v * 100).toFixed(v > 0 && v < .1 ? 1 : 0).padStart(5) + '%'; for (const [nome, D] of Object.entries(DIVISIONI)) { console.log(nome); for (const C of CASI) { let s = 0; for (let i = 1; i <= N; i++) s += rischio(D, aCaso(i), C); console.log('   ', C[0].padEnd(42), 'griglia a caso', pc(s / N), '  file e colonne visibili', pc(rischio(D, visibile, C))); } }
  console.log('home row di un MacBook Pro 2010 (discussions.apple.com/thread/2561394): L ; \' insieme si sentono, J L ; no');
}
