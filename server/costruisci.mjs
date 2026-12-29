// npm run build: copia in dist/ solo quello che serve al gioco e accende la voce "Online". Niente prove, attrezzi, note.
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
export const ELENCO = /^(index\.html|favicon\.ico|[\w-]+\.css|js\/([\w-]+\/)*[\w-]+\.js|lingue\/[\w-]+\.js|data\/(luoghi\/[\w-]+\/)?[\w-]+\.(json|webp)|data\/suoni\/[\w-]+\.mp3|fonts\/[\w-]+\.(woff2|txt)|vendor\/[\w.-]+\.(js|txt))$/;
export const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webp: 'image/webp', mp3: 'audio/mpeg', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8', ico: 'image/x-icon' };
// il gioco mostra la voce "Online" solo se trova questo segno: la copia che sta dentro Claude non ce l'ha e non prova nemmeno
export const segna = t => { if (!t.includes('<meta charset="utf-8">')) throw new Error('index.html: manca il punto dove mettere il segno'); return t.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="rete" content="1">'); };

function costruisci(da, a) {
  fs.rmSync(a, { recursive: true, force: true }); const presi = new Set(); let byte = 0;
  const giro = d => { for (const e of fs.readdirSync(path.join(da, d), { withFileTypes: true })) { const f = path.posix.join(d, e.name); if (e.isDirectory()) { if (/^(js|lingue|data|fonts|vendor)(\/|$)/.test(f)) giro(f); } else if (ELENCO.test(f)) { presi.add(f); const D = path.join(a, f); fs.mkdirSync(path.dirname(D), { recursive: true }); if (f === 'index.html') fs.writeFileSync(D, segna(fs.readFileSync(path.join(da, f), 'utf8'))); else fs.copyFileSync(path.join(da, f), D); byte += fs.statSync(D).size; } } }; giro('');
  // ogni file nominato da un altro deve esserci: meglio fermarsi qui che pubblicare una pagina bianca
  const manca = []; for (const f of presi) { if (!/\.(js|css|html)$/.test(f)) continue; const t = fs.readFileSync(path.join(a, f), 'utf8'), q = f.startsWith('vendor/') ? /from\s*"(\.[^"]+)"/g : f.endsWith('.js') ? /(?:from|import)\s*\(?\s*'(\.[^'$]+\.js)'/g : f.endsWith('.css') ? /url\(["']?(?!data:|#)([^"')]+)/g : /(?:src|href)="(?!data:|https?:|#|mailto:)([^"]+)"/g; for (const m of t.matchAll(q)) { const g = path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])); if (!presi.has(g)) manca.push(f + ' -> ' + g); } }
  if (manca.length) { console.error('Mancano:\n  ' + manca.join('\n  ')); process.exit(1); }
  fs.writeFileSync(path.join(a, '_headers'), '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n'); console.log(`dist/: ${presi.size} file, ${(byte / 1e6).toFixed(1)} MB`);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) { const R = path.resolve(import.meta.dirname, '..'); costruisci(R, path.join(R, 'dist')); }
