// Dizionari completi e coerenti: ogni testo del gioco in ogni lingua, stessi segnaposto, stessi tasti
import { chiavi } from '../tools/chiavi.mjs'; import { PRONTE } from '../js/lingua.js';
const K = [...(await chiavi()).keys()]; let bene = 0, male = 0; const va = (c, t) => { if (c) bene++; else { male++; console.log('NO  ' + t); } };
const seg = t => (t.match(/\{\d\}/g) || []).sort().join(), tasti = t => (t.match(/\((?:[A-Z]|[A-Z] [A-Z]|[←→])\)|\bcon [A-Z]\b/g) || []).map(x => x.replace(/[^A-Z←→ ]|con /g, '').trim()).filter(Boolean);
for (const l of PRONTE) { if (l === 'it') continue; const D = (await import(`../lingue/${l}.js`)).default; const manca = K.filter(k => !(k in D)); va(!manca.length, `${l}: mancano ${manca.length} testi: ${manca.slice(0, 4).join(' | ')}`);
  const diversi = K.filter(k => D[k] && seg(k) !== seg(D[k])); va(!diversi.length, `${l}: segnaposto diversi in ${diversi.slice(0, 3).join(' | ')}`); const senza = K.filter(k => D[k] && tasti(k).some(t => t.split(' ').some(q => !D[k].includes(q)))); va(!senza.length, `${l}: tasto dimenticato in ${senza.slice(0, 3).join(' | ')}`);
  const uguali = K.filter(k => D[k] === k && k.length > 12 && !/MakeHuman|three\.js|^San Francisco$/.test(k)); va(!uguali.length, `${l}: rimasti in italiano: ${uguali.slice(0, 4).join(' | ')}`); const vecchi = Object.keys(D).filter(k => !K.includes(k)); if (vecchi.length) console.log(`    ${l}: ${vecchi.length} testi non piu' usati`); }
console.log(`\n${bene} superati, ${male} falliti`); process.exit(male ? 1 : 0);
