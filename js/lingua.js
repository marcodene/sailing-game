// Lingue: la chiave e' il testo italiano, il dizionario della lingua scelta lo sostituisce. {0}, {1}… sono i valori.
export const LINGUE = { it: 'Italiano', en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', zh: '中文', ja: '日本語', ko: '한국어' };
let L = 'it', DIZ = null; const manca = new Set();
export const lang = () => L;
export const T = (s, ...a) => { let t = s; if (DIZ) { const d = DIZ[s]; if (d === undefined) manca.add(s); else t = d; } return a.length ? t.replace(/\{(\d)\}/g, (m, i) => (a[i] === undefined ? m : a[i])) : t; };
export const setLang = (l, diz) => { L = LINGUE[l] ? l : 'en'; DIZ = L === 'it' ? null : diz || {}; };
export const mancanti = () => [...manca];
