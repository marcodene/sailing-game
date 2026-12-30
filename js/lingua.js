// Lingue: la chiave e' il testo italiano, il dizionario della lingua scelta lo sostituisce. {0}, {1}… sono i valori.
export const LINGUE = { it: 'Italiano', en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', zh: '中文', ja: '日本語', ko: '한국어' };
export const PRONTE = ['it', 'en', 'es', 'fr', 'de', 'zh', 'ja', 'ko']; // si possono scegliere solo le lingue col dizionario completo
let L = 'it', DIZ = null, tocco = false; const manca = new Set();
// col tocco non ci sono tasti: i testi parlano dei cursori e dei pulsanti. La sostituzione si fa sull'italiano, cosi' ogni variante e' una chiave a se'
const TT = [[/\s*\([A-Z]\)/g, ''], [/Tieni premuta la freccia a destra/, 'Tieni il timone a destra'], [/Tieni la freccia a sinistra/, 'Tieni il timone a sinistra'], [/Freccia a destra/, 'Timone a destra'], [/freccia a sinistra/, 'timone a sinistra'], [/Quando lasci i tasti/, 'Quando lasci il cursore'],
  [/A e D spostano il corpo/, 'Il cursore «Peso» sposta il corpo'], [/vai fuori con D/, 'vai fuori'], [/^S lasca la randa/, 'Il cursore «Scotta» in basso lasca la randa'], [/^W cazza/, 'In alto cazza'], [/con G o col pulsante grande/, 'col pulsante grande'], [/ con (G|T|W|S|D)\b/g, ''], [/Con B torna/, 'Col pulsante «Peso» torna'], [/Premi Spazio/, 'Premi «Issa»'],
  [/Ora W a piccoli colpi/, 'Ora cazza a piccoli colpi'], [/^Premi P\b/, 'Premi «Planata!»'], [/premi P\b/g, 'premi «Planata!»'], [/Premi R per/, 'Premi il pulsante per'], [/ \((W|S) (cazza|lasca)\)/g, ''], [/ \(B: automatico\)/, ''], [/^R per raddrizzare/, 'Tocca «Raddrizza»'], [/^Tieni premuto: fuori/, 'Trascinati fuori'], [/^Clicca un comando/, 'Tocca un comando'], [/Riclicca per riprenderlo/, 'Ritoccalo per riprenderlo']];
export const touchy = t => TT.reduce((a, [r, b]) => a.replace(r, b), t);
export const setTocco = v => { tocco = v; };
export const lang = () => L;
const uno = s => { const d = DIZ[s]; if (d === undefined) { manca.add(s); return s; } return d; };
// lettere stampate sui tasti: le dice il browser, oppure si imparano dal primo tasto premuto. Conta solo dove differiscono (AZERTY)
const scritte = new Map(); let sicure = false, avvisa = null, RT = null; const rifai = () => { const d = [...'WASDQEZ'].filter(k => scritte.has('Key' + k) && scritte.get('Key' + k) !== k); RT = d.length ? new RegExp(`(^|[\\s(«“„"「])([${d.join('')}])(?=$|[\\s),.:;!»”"」])`, 'g') : null; avvisa?.(); };
export const impara = (code, k) => { const v = k.toUpperCase(); if (sicure || !/^[A-Z]$/.test(v) || scritte.get(code) === v || (!scritte.has(code) && code === 'Key' + v)) return; scritte.set(code, v); rifai(); };
export const tasti = f => { avvisa = f; try { navigator.keyboard?.getLayoutMap?.().then(m => { for (const [k, v] of m) if (/^Key/.test(k)) scritte.set(k, v.toUpperCase()); sicure = true; rifai(); }).catch(() => { }); } catch { } };
export const T = (s, ...a) => { let t = tocco ? touchy(s) : s; if (DIZ) t = uno(t); if (RT) t = t.replace(RT, (m, p, k) => p + scritte.get('Key' + k)); return a.length ? t.replace(/\{(\d)\}/g, (m, i) => (a[i] === undefined ? m : a[i])) : t; };
export const setLang = (l, diz) => { L = LINGUE[l] ? l : 'en'; DIZ = L === 'it' ? null : diz || {}; };
export const mancanti = () => [...manca];
// numeri: virgola o punto secondo la lingua
export const num = (v, d = 1) => { const t = v.toFixed(d); return L === 'it' || L === 'es' || L === 'fr' || L === 'de' ? t.replace('.', ',') : t; };
// lingua del browser, se e' fra quelle che sappiamo
export const linguaBrowser = () => { try { for (const q of navigator.languages || [navigator.language]) { const l = String(q).slice(0, 2).toLowerCase(); if (PRONTE.includes(l)) return l; } } catch { } return PRONTE.includes('en') ? 'en' : 'it'; };
export async function caricaLingua(l) { if (l === 'it' || !PRONTE.includes(l)) { setLang('it'); return true; } try { const m = await import(`../lingue/${l}.js`); setLang(l, m.default); return true; } catch (e) { console.error(e); return false; } }

// testi fissi della pagina: gli elementi con data-t tengono la chiave italiana e si ritraducono quando cambia la lingua
export function traduci(root = document) {
  for (const e of root.querySelectorAll('[data-t]')) { e._t ??= e.textContent.trim(); e.textContent = T(e._t); }
  for (const e of root.querySelectorAll('[aria-label],[title]')) for (const a of ['aria-label', 'title']) if (e.hasAttribute(a)) { const k = '_' + a; e[k] ??= e.getAttribute(a); e.setAttribute(a, T(e[k])); }
  document.documentElement.lang = L;
}
