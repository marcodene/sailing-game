// Raccoglie tutti i testi visibili del gioco: servono ai dizionari in lingue/. Uso: node tools/chiavi.mjs [lingua]  (con la lingua: solo quelli che le mancano)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { touchy } from '../js/lingua.js';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), lit = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g, puli = s => s.replace(/\\(['"`\\])/g, '$1');
// si traduce cio' che ha una parola di almeno due lettere; nomi propri e pezzi di codice no
const PROPRI = new Set(['Ora', 'Peler', 'Ander', 'Ponale', 'Vinessa', 'Sarca', 'Tremosine', 'Limone', 'Campione', 'Torbole', 'Malcesine', 'Brenzone', 'Tignale', 'Ledro', 'Tenno', 'Altissimo', 'Stivo', 'Brione', 'Escape', 'Enter', 'Ctrl + Cmd + F', 'Tab', 'VMG', 'Arrow', 'Sailing Game', '29er', '49er', 'data/', 'BUTTON', 'SUMMARY', 'Italiano', 'English', 'Español', 'Français', 'Deutsch']);
// parole singole minuscole che sono testo e non codice
const PICCOLE = new Set(['scollegato', 'comanda', 'pronto', 'ritirato', 'timone', 'peso', 'randa', 'planata', 'trapezio', 'tesabase', 'vang', 'fiocco', 'gennaker', 'sbandamento', 'raddrizza', 'vista', 'suono', 'timoniere', 'prodiere', 'scarica', 'carica', 'lasca', 'cazza', 'cazzata', 'poggia', 'orza', 'auto', 'tu', 'compagno', 'automatico', 'automatica', 'bassa', 'media', 'alta', 'completata', 'scuffia', 'piatta', 'sottovento', 'sopravvento', 'nodi', 'voce', 'mouse', 'rotella', 'clic', 'record', 'consigli', 'tasti', 'strumento', 'nastri', 'aria', 'tutto', 'spento']);
// tasti fisici, comandi della tastiera divisa e pezzi di pagina del gioco in due
const TASTI = /^(Key[A-Z]|Digit\d|Arrow\w+|Shift\w+|Bracket\w+|Numpad\w+|Semicolon|Quote|Backslash|Comma|Period|Slash|Minus|Equal|RT LT|LB RB|sin des|su giu|asin ades|pop pru|list duo|lato ?|parola ?|tardi ?|g\.on|footer kbd\.|g\[data-c\]|\[data-\w+\])$/;
const codice = t => /[<>=;#{}\\]|^\.|rgba|var\(|\(pointer|\(prefers|https?:|\.(js|json|webp|glb|css)$|^text\/|^[a-z]+[A-Z]|_|^[a-z][\w-]*$|^[a-z]+( [a-z]+)? ?$/.test(t.replace(/\{\d\}/g, ''));
const testo = t => t.length > 1 && !PROPRI.has(t) && !TASTI.test(t) && !/Titillium Web|font-style|\$\{|^--|^\.|^on /.test(t) && (PICCOLE.has(t) || (/\p{L}{2}/u.test(t.replace(/\{\d\}/g, '')) && (!codice(t) || / /.test(t) && !/[<>=;#\\]|rgba|var\(|\(pointer|\(prefers|https?:/.test(t))));
export async function chiavi() {
  const K = new Map(), add = (t, da) => { t = t.trim(); if (!K.has(t)) K.set(t, new Set()); K.get(t).add(da); }, F = d => (fs.existsSync(path.join(R, d)) ? fs.readdirSync(path.join(R, d)).filter(f => f.endsWith('.js')).map(f => d + '/' + f) : []);
  const chiude = (s, i) => { let n = 0, q = null; for (; i < s.length; i++) { const c = s[i]; if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; } if (c === "'" || c === '"' || c === '`') { q = c; continue; } if ('([{'.includes(c)) n++; else if (')]}'.includes(c) && --n === 0) return i; } return s.length; };
  for (const f of [...F('js'), ...F('js/rete')]) {
    if (/lingua\.js$/.test(f)) continue; const s = fs.readFileSync(path.join(R, f), 'utf8').split('\n').map(l => l.replace(/^\s*\/\/.*$/, '').replace(/\s\/\/ .*$/, '')).join('\n');
    // T('…'): il primo argomento e' sempre un testo, anche se e' una parola sola
    for (const m of s.matchAll(/\bT\(/g)) { const a = m.index + 1, z = chiude(s, a), p = s.slice(a + 1, z); for (const l of p.matchAll(lit)) { const t = puli(l[1] ?? l[2]), prima = p.slice(0, l.index).trimEnd(), dopo = p.slice(l.index + l[0].length).trimStart(); if (/(===|!==|\[)$/.test(prima) || /^(===|!==)/.test(dopo) || (/^:/.test(dopo) && !/\?[^:]*$/.test(prima)) || PROPRI.has(t) || TASTI.test(t) || !/\p{L}{2}/u.test(t.replace(/\{\d\}/g, ''))) continue; if (PICCOLE.has(t) || !/^[a-z]+$/.test(t)) add(t, f); } }
    // tutto il resto: frasi negli elenchi, cause di scuffia, chiamate
    if (/\/(ai|aiuto|lezione|physics|filetti|main|ui|session|wind|flotta|danni|urti|duo\w*|schermi|rete|automatici|sfide\w*)\.js$/.test(f)) for (const l of s.matchAll(lit)) { const t = puli(l[1] ?? l[2]); if (testo(t)) add(t, f); }
  }
  for (const m of fs.readFileSync(path.join(R, 'js/personaggi.js'), 'utf8').matchAll(/\briga: '((?:[^'\\\n]|\\.)*)'/g)) add(puli(m[1]), 'js/personaggi.js'); // degli avversari si traduce la riga che li racconta: nomi e nazioni no
  for (const [q, e] of [['js/luoghi.js', /\bnome: '((?:[^'\\\n]|\\.)*)'/g], ['js/luoghiui.js', /\b(?:calante|stanca|crescente): '([^']+)'/g]]) for (const m of fs.readFileSync(path.join(R, q), 'utf8').matchAll(e)) add(puli(m[1]), q); // i luoghi e le maree
  const h = fs.readFileSync(R + '/index.html', 'utf8'); for (const m of h.matchAll(/data-t[^>]*>([^<]+)</g)) add(m[1], 'index.html'); for (const m of h.matchAll(/(?:aria-label|title)="([^"]+)"/g)) add(m[1], 'index.html');
  for (const [t, d] of [...K]) { const v = touchy(t); if (v !== t && !K.has(v)) K.set(v, new Set([...d, 'tocco'])); } return K;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const k = await chiavi(), l = process.argv[2]; let d = {}; if (l) d = (await import(R + '/lingue/' + l + '.js')).default; let n = 0; for (const [t, f] of k) if (!l || !(t in d)) { n++; console.log(JSON.stringify(t) + (process.env.DOVE ? '  <- ' + [...f].join(' ') : '')); } console.error(n + ' testi'); }
