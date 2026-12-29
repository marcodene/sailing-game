// Il posto dove si naviga, visto dal menu: la riga «Luogo», la marea dove c'e', il vento e il mare che quel posto ha di solito, la riva sulla mappa. Le schede stanno in js/luoghi.js, il paesaggio in js/world.js.
import { LUOGHI, luogo, marea, MAREE } from './luoghi.js';
import { PRESETS } from './wind.js';
const NOMI = { calante: 'Calante', stanca: 'Stanca', crescente: 'Crescente' };
// APERTI: quelli che si possono scegliere; con uno solo la riga non c'e'
export const APERTI = LUOGHI.filter(id => id === 'garda');
export const nomiLuoghi = () => APERTI.map(id => [id, luogo(id).nome]), nomiMaree = () => MAREE.map(m => [m, NOMI[m]]);
// scelte salvate: un nome che nessuno conosce diventa quello di serie, e il vento «del posto» e' sempre quello di adesso
export function ripulisci(cfg) { cfg.luogo = luogo(APERTI.includes(cfg.luogo) ? cfg.luogo : 'garda').id; cfg.marea = marea(cfg.marea); const u = luogo(cfg.luogo).usuale; if (cfg.preset === 'posto') { if (u) cfg.wind = { ...u }; else { cfg.preset = 'medio'; cfg.wind = { ...PRESETS.medio }; } } }
// cambiato posto: il menu propone il suo vento e il suo mare. Tornando sul Garda si ritrova quello che si era scelto li'
export function cambiato(cfg) { const u = luogo(cfg.luogo).usuale; if (u) { if (cfg.preset !== 'posto') cfg.presetGarda = cfg.preset; cfg.preset = 'posto'; cfg.wind = { ...u }; } else if (cfg.preset === 'posto') { const p = PRESETS[cfg.presetGarda] ? cfg.presetGarda : cfg.mio && cfg.presetGarda === 'mio' ? 'mio' : 'medio'; cfg.preset = p; cfg.wind = { ...(PRESETS[p] || cfg.mio) }; } }
// la riva di quel posto per la mappa: l'acqua e' tutto quello che sta alla sua sinistra, fin dove la mappa arriva
export function rivaMappa(id) { const L = luogo(id); if (!L.riva) return null; const p = new Path2D(), Q = L.limiti, F = 4000, P = L.riva, a = P[0], b = P[P.length - 1], est = P.reduce((s, q) => s + q[0], 0) / P.length > (Q.w + Q.e) / 2 ? 1 : -1; p.moveTo(...a); for (const q of P) p.lineTo(...q); const lato = est > 0 ? Q.w - F : Q.e + F; p.lineTo(b[0], b[1] + (b[1] > a[1] ? F : -F)); p.lineTo(lato, b[1] + (b[1] > a[1] ? F : -F)); p.lineTo(lato, a[1] + (a[1] > b[1] ? F : -F)); p.lineTo(a[0], a[1] + (a[1] > b[1] ? F : -F)); p.closePath(); return p; }
