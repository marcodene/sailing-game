// Toglie dai dizionari i testi che il gioco non usa piu', e aggiunge quelli nuovi. Uso: node tools/pota.mjs [nuovi.json]   nuovi.json: { "testo italiano": { "en": "…", "es": "…" }, … }
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chiavi } from './chiavi.mjs'; import { PRONTE } from '../js/lingua.js';
const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'lingue'), K = await chiavi(), N = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : {};
for (const l of PRONTE) { if (l === 'it') continue; const f = path.join(R, l + '.js'), T = fs.readFileSync(f, 'utf8').split('\n'), visti = new Set(); let via = 0, piu = 0;
  const O = T.filter(r => { const m = r.match(/^("(?:[^"\\]|\\.)*"):/); if (!m) return true; const k = JSON.parse(m[1]); if (!K.has(k) || visti.has(k)) { via++; return false; } visti.add(k); return true; }).map(r => { const m = r.match(/^("(?:[^"\\]|\\.)*"):/), k = m && JSON.parse(m[1]); return k && N[k]?.[l] ? `${m[1]}: ${JSON.stringify(N[k][l])},` : r; });
  const fine = O.findLastIndex(r => /^\};?/.test(r)); for (const k in N) if (!visti.has(k) && N[k][l]) { O.splice(fine + piu, 0, `${JSON.stringify(k)}: ${JSON.stringify(N[k][l])},`); piu++; }
  fs.writeFileSync(f, O.join('\n')); console.log(`${l}: tolti ${via}, aggiunti ${piu}`); }
