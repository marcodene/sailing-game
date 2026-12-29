// Il punteggio di una serie di prove: punteggio minimo, come nell'Appendice A delle Regole di Regata 2025-2028. Niente rete e niente pagina: lo usano i tornei in rete (servitore e pagine fanno gli stessi conti) e potra' usarlo la carriera.
// Una prova: { arrivi, sigle, punti }
//   arrivi  chi ha un posto, in ordine: [7, 3, [1, 4], 2]. Due o piu' fra parentesi quadre sono arrivati insieme
//   sigle   chi un posto non ce l'ha, con la sua sigla (A10): { 5: 'DNF' }. Chi manca da tutte e due le parti non e' venuto: DNC
//   punti   solo quando li ha decisi la giuria, con la loro sigla (RDG, SCP, DPI): { 3: 2.5 }. Gli altri tengono i loro (A6.2)
//   vale, resta   la Medal Race: vale 2, i punti doppi; resta: non si puo' scartare, e chi e' pari in classifica si divide li'
// Chi e' iscritto puo' essere qualsiasi cosa che si confronta con ===: numeri, nomi.

// Quanti scarti con n prove concluse. A2.1 toglie sempre la peggiore, se bando o istruzioni non dicono altro; e dicono quasi tutti lo stesso: Norme FIV 2026, B.5.2, nessuno scarto fino a tre prove e uno da quattro in su; uguale nelle linee guida della classe 29er
export const SCARTI = n => (n < 4 ? 0 : 1);
// senza un posto: un punto piu' degli iscritti (A5.2). DNE e' la squalifica che non si scarta (90.3 b)
export const SENZA = ['DNC', 'DNS', 'OCS', 'UFD', 'BFD', 'NSC', 'DNF', 'RET', 'DSQ', 'DNE'];

// Torna le righe della classifica, dalla prima: { id, posto, celle: [{ p: punti, sigla, via: e' lo scarto }], tot, netto }. Chi resta pari anche dopo A8 ha lo stesso posto
export function classifica(iscritti, prove, { scarti = SCARTI } = {}) {
  const fuori = iscritti.length + 1, n = prove.length, quanti = Math.max(0, Math.min(n - 1, scarti(n))), R = iscritti.map(id => ({ id, posto: 0, celle: [], tot: 0, netto: 0 })), di = new Map(R.map(r => [r.id, r]));
  prove.forEach(({ arrivi, sigle = {}, punti = {}, vale = 1, resta = false }, k) => {
    let posto = 1; for (const g of arrivi) { const L = (Array.isArray(g) ? g : [g]).filter(id => di.has(id) && !SENZA.includes(sigle[id])); for (const id of L) di.get(id).celle[k] = { p: posto + (L.length - 1) / 2 }; posto += L.length; } // A4; A7: chi arriva insieme si divide i punti; A6.1: chi e' squalificato dopo l'arrivo lascia salire gli altri
    for (const r of R) { const c = r.celle[k] ||= { p: fuori, sigla: 'DNC' }; if (sigle[r.id]) c.sigla = sigle[r.id]; if (punti[r.id] !== undefined) c.p = punti[r.id]; if (vale !== 1) c.p *= vale; if (resta) c.resta = true; }
  });
  for (const r of R) {
    const L = r.celle.filter(c => c.sigla !== 'DNE' && !c.resta).sort((a, b) => b.p - a.p); for (const c of L.slice(0, quanti)) c.via = true; // A2.1: fra due peggiori uguali si scarta la prima corsa (sort tiene l'ordine)
    r.tot = somma(r.celle); r.netto = somma(r.celle.filter(c => !c.via)); r.buoni = r.celle.filter(c => !c.via).map(c => c.p).sort((a, b) => a - b);
  }
  R.sort(confronta); R.forEach((r, i) => { r.posto = i && !confronta(R[i - 1], r) ? R[i - 1].posto : i + 1; }); for (const r of R) delete r.buoni; return R;
}
const somma = L => Math.round(L.reduce((s, c) => s + c.p, 0) * 100) / 100, primo = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
// meno punti; se c'e' stata, chi e' arrivato davanti nella Medal Race; poi A8.1: i piazzamenti buoni dal migliore al peggiore, senza gli scarti; poi A8.2: l'ultima prova, la penultima e cosi' via, scarti compresi
const finale = r => { const c = r.celle[r.celle.length - 1]; return c?.resta ? c.p : 0; }, confronta = (a, b) => a.netto - b.netto || finale(a) - finale(b) || primo(a.buoni, b.buoni) || primo(a.celle.map(c => c.p).reverse(), b.celle.map(c => c.p).reverse());
