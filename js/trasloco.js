// Il gioco ha cambiato indirizzo. Chi apre quello vecchio viene portato al nuovo con quello che aveva nel browser: impostazioni, record, livello, carriera. Se era l'invito a una stanza, arriva nella stanza.
// I due indirizzi stanno nella pagina in linea (server/testa.html); dentro Claude questo file non c'e'. Il vecchio resta di riserva: se il nuovo non risponde si gioca li'.
const TUTTO = 'ventinove-1', SEMPLICI = ['ventinove-tetto', 'ventinove-piena', 'ventinove-vmax', 'rete'];
const cosa = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : null), numero = x => (Number.isFinite(x) ? x : 0);

// ---------- due salvataggi in uno: niente di quello che si e' guadagnato si perde, e rifarlo due volte non cambia niente ----------
const corse = s => (Array.isArray(s?.c) ? s.c.reduce((n, c) => n + numero(c?.e) * 100 + (Array.isArray(c?.p) ? c.p.length : 0), 0) : 0); // quanta strada ha fatto una carriera
const scegli = (a, b, meglioA) => { const r = { ...cosa(b) }; for (const [k, v] of Object.entries(cosa(a) || {})) if (!(k in r) || meglioA(v, r[k])) r[k] = v; return r; };
export function unisci(da, qui) {
  const a = cosa(da), b = cosa(qui); if (!a || !b) return a || b || {}; const pa = numero(a.liv?.p), pb = numero(b.liv?.p), r = pa > pb ? { ...b, ...a } : { ...a, ...b }; // comanda chi ha giocato di piu'; a parita', quello che c'e' qui
  if (a.best || b.best) r.best = scegli(a.best, b.best, (x, y) => numero(x) > 0 && x < y);
  if (a.sfide || b.sfide) r.sfide = { ...cosa(r.sfide), fatte: scegli(a.sfide?.fatte, b.sfide?.fatte, (x, y) => numero(x?.[1]) > numero(y?.[1])) };
  if (a.carriera || b.carriera) r.carriera = scegli(a.carriera, b.carriera, (x, y) => corse(x) > corse(y));
  if (a.giorno || b.giorno) r.giorno = { ...cosa(r.giorno), migliori: scegli(a.giorno?.migliori, b.giorno?.migliori, (x, y) => x?.giorno > y?.giorno || x?.giorno === y?.giorno && x?.t < y?.t) };
  if (a.liv && b.liv) r.liv = { ...cosa(r.liv), p: Math.max(pa, pb), g: [a.liv.g, b.liv.g].filter(x => typeof x === 'string').sort().pop() || '' }; else if (!pa && !pb) delete r.liv; return r; // un salvataggio di prima dei livelli: i punti li conta il gioco da medaglie e tempi
}

// ---------- in viaggio: tutto nella parte dell'indirizzo che non esce dal browser ----------
export const impacca = o => btoa(Array.from(new TextEncoder().encode(JSON.stringify(o)), c => String.fromCharCode(c)).join('')).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
export const spacchetta = t => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))));

export function parti(M) { const o = {}; for (const k of [TUTTO, ...SEMPLICI]) { const v = M.getItem(k); if (v !== null) o[k] = v; } return Object.keys(o).length ? impacca(o) : ''; }
export function arriva(M, t) {
  const o = cosa(spacchetta(t)) || {}, leggi = x => { try { return JSON.parse(x); } catch { return null; } }; if (typeof o[TUTTO] === 'string') M.setItem(TUTTO, JSON.stringify(unisci(leggi(o[TUTTO]), leggi(M.getItem(TUTTO)))));
  for (const k of SEMPLICI) if (typeof o[k] === 'string' && (M.getItem(k) === null || k === 'ventinove-vmax' && +o[k] > +M.getItem(k))) M.setItem(k, o[k]);
}

const W = globalThis.document?.querySelector('meta[name=trasloco]')?.content.split(' ');
if (W) {
  const [vecchio, nuovo] = W, m = location.hash.match(/^#(.*?)&?da=([\w-]*)$/);
  // si prende solo quello che arriva davvero dal vecchio indirizzo: un link fatto da un altro non deve poter toccare i salvataggi di chi lo apre
  if (m) { let da = ''; try { da = new URL(document.referrer).host; } catch { } if (da === vecchio) try { arriva(localStorage, m[2]); } catch { } history.replaceState(null, '', location.pathname + location.search + (m[1] ? '#' + m[1] : '')); }
  else if (location.host === vecchio && !location.hash.startsWith('#prova')) { const v = new Image(); v.onload = () => { let t = ''; try { t = parti(localStorage); } catch { } const r = document.createElement('meta'); r.name = 'referrer'; r.content = 'origin'; document.head.append(r); const h = [location.hash.slice(1), t && 'da=' + t].filter(Boolean).join('&'); location.replace(nuovo + location.search + (h && '#' + h)); }; v.src = nuovo + 'icone/icona.svg?' + Date.now(); }
}
