// Compone lingue/xx.js dalle traduzioni scritte riga per riga (stesso ordine dell'elenco): node tools/dizionari.mjs elenco.jsonl cartella lingua…  Aggiunge a quelle che ci sono gia'.
import fs from 'node:fs'; const [, , E, C, ...LL] = process.argv, K = fs.readFileSync(E, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)), R = new URL('..', import.meta.url).pathname; let male = 0;
for (const l of LL) {
  const T = fs.readFileSync(`${C}/${l}.txt`, 'utf8').split('\n'); while (T.at(-1) === '') T.pop(); if (T.length !== K.length) { console.log(l, 'righe', T.length, 'testi', K.length); male++; } const D = { ...(await import(`${R}/lingue/${l}.js?${Date.now()}`)).default };
  T.forEach((r, i) => { const m = r.match(/^(\d+)\|/); if (m && +m[1] !== i + 1) { console.log(l, 'la riga', i + 1, 'dice', m[1], r); male++; } let t = r.replace(/^\d+\|/, ''); const k = K[i]; if (l === 'fr') t = t.replace(/ ([!?:;»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0'); // in francese lo spazio prima di ! ? : ; non va a capo
    if (!k) return; const s = x => (x.match(/\{\d\}/g) || []).sort().join(); if (s(k) !== s(t) || !t.trim()) { console.log(l, i + 1, 'segnaposto o vuoto:', k, '=>', t); male++; } D[k] = t; });
  if (!male) fs.writeFileSync(`${R}/lingue/${l}.js`, 'export default {\n' + Object.entries(D).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n};\n');
}
console.log(male ? male + ' errori: niente scritto' : 'scritti ' + LL.join(' ')); process.exit(male ? 1 : 0);
