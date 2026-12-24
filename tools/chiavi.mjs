// Raccoglie tutti i testi che passano da T(), dagli elenchi noti e dalla pagina: servono ai dizionari in lingue/. Uso: node tools/chiavi.mjs [lingua]  (con la lingua: solo quelli che mancano)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), K = new Map(), add = (t, da) => { t = t.trim(); if (!t || !/\p{L}{2}/u.test(t.replace(/\{\d\}/g, ''))) return; if (!K.has(t)) K.set(t, new Set()); K.get(t).add(da); };
const lit = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\$]|\\.|\$(?!\{))*)`/g, puli = s => s.replace(/\\(['"`\\])/g, '$1').replace(/\\n/g, '\n');
// da dove comincia una parentesi, dove finisce
const chiude = (s, i) => { let n = 0, q = null; for (; i < s.length; i++) { const c = s[i]; if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; } if (c === "'" || c === '"' || c === '`') { q = c; continue; } if (c === '(' || c === '[' || c === '{') n++; else if (c === ')' || c === ']' || c === '}') { if (--n === 0) return i; } } return s.length; };
const files = [...fs.readdirSync(R + '/js').filter(f => f.endsWith('.js')).map(f => 'js/' + f), ...(fs.existsSync(R + '/js/rete') ? fs.readdirSync(R + '/js/rete').filter(f => f.endsWith('.js')).map(f => 'js/rete/' + f) : [])];
export function chiavi() {
  for (const f of files) {
    const s = fs.readFileSync(path.join(R, f), 'utf8'); if (f === 'js/lingua.js') continue;
    // T(...): tutte le stringhe del primo argomento
    for (const m of s.matchAll(/\bT\(/g)) { const a = m.index + 1, z = chiude(s, a), arg = s.slice(a + 1, z); let n = 0, q = null, e = arg.length; for (let i = 0; i < arg.length; i++) { const c = arg[i]; if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; } if (c === "'" || c === '"' || c === '`') { q = c; continue; } if ('([{'.includes(c)) n++; else if (')]}'.includes(c)) n--; else if (c === ',' && n === 0) { e = i; break; } } const p = arg.slice(0, e); for (const l of p.matchAll(lit)) { const t = puli(l[1] ?? l[2] ?? l[3]); const dopo = p.slice(l.index + l[0].length).trimStart(), prima = p.slice(0, l.index).trimEnd(); if (/^\s*(===|!==|:)/.test(dopo) && !/\?[^:]*$/.test(prima)) continue; if (/(===|!==|\[)$/.test(prima)) continue; add(t, f); } }
    // funzioni che traducono da sole
    for (const m of s.matchAll(/\b(?:say|guida|dillo|avviso)\(/g)) { const a = m.index + m[0].length - 1, z = chiude(s, a), p = s.slice(a + 1, z); const l = p.match(/^\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")/); if (l) add(puli(l[1].slice(1, -1)), f); }
  }
  const h = fs.readFileSync(R + '/index.html', 'utf8'); for (const m of h.matchAll(/data-t[^>]*>([^<]+)</g)) add(m[1].replace(/&nbsp;/g, ' '), 'index.html'); for (const m of h.matchAll(/(?:aria-label|title)="([^"]+)"/g)) add(m[1], 'index.html'); return K;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const k = chiavi(), l = process.argv[2]; let d = {}; if (l) d = (await import(R + '/lingue/' + l + '.js')).default; let n = 0; for (const [t, f] of k) if (!l || !(t in d)) { n++; console.log(JSON.stringify(t) + (process.env.DOVE ? '  <- ' + [...f].join(' ') : '')); } console.error(n + ' testi'); }
