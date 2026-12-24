// Quanto costa una regata sul piano gratuito: pagine finte ma con il filo, la fisica e la cadenza di spedizione veri, contro un servitore vero.
// node test/rete/costo.mjs http://127.0.0.1:8152 [secondi] [persone,persone,...]. Conta i messaggi che entrano nella stanza: 20 fanno una richiesta.
import { Filo } from '../../js/rete/filo.js'; import { garaRete } from '../../js/rete/gara.js';
const B = process.argv[2] || 'http://127.0.0.1:8152', SEC = +process.argv[3] || 60, GRUPPI = (process.argv[4] || '2,4,6').split(',').map(Number), dorme = ms => new Promise(r => setTimeout(r, ms));
let s0 = 11; const caso = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
// una persona alla tastiera: colpetti di timone, cazza e lasca, ogni tanto si sposta
const mano = () => { let t = 0, i = {}; return dt => { t -= dt; if (t > 0) return i; const fa = i.rud || i.sheet || i.body; i = {}; if (fa) t = .25 + 1.2 * caso(); else { t = .08 + .35 * caso(); const q = caso(); if (q < .6) i.rud = caso() < .5 ? -1 : 1; else if (q < .85) i.sheet = caso() < .5 ? -1 : 1; else i.body = caso() < .5 ? -1 : 1; } return i; }; };
for (const n of GRUPPI) {
  const P = []; let codice = null; for (let k = 0; k < n; k++) { const F = new Filo(B), p = { F, G: null, man: mano(), g: 0 }; F.on('stanza', m => { if (m.stato === 'regata' && !p.G) p.G = garaRete(F, m, { role: k % 2 ? 'prodiere' : 'timoniere', holder: 'crew', help: 'normale', mate: 'buono' }); }).on('stati', u => p.G?.flotta.stati(u)).on('urto', v => p.G?.flotta.verdetto(v)); codice ||= await F.crea({ pubblica: false, conf: { conto: 5, barche: 6 } }); F.on('fuori', m => { console.log('fuori: ' + m); process.exit(1); }); const q = new Promise(r => F.on('dentro', r)); F.entra(codice, { nome: 'P' + k }); await q; P.push(p); }
  P[0].F.manda({ t: 'via', forza: 1 }); await dorme(300); const c0 = P.map(p => p.F.conta.outM), t0 = performance.now(), i0 = P.map(p => p.F.conta.inB); let prima = t0; while (performance.now() - t0 < SEC * 1000) { await dorme(12); const t = performance.now(), dt = (t - prima) / 1000; prima = t; for (const p of P) if (p.G) p.G.flotta.corri(p.man(dt), t); }
  const s = (performance.now() - t0) / 1000, m = P.map((p, k) => (p.F.conta.outM - c0[k]) / s), giu = P.map((p, k) => (p.F.conta.inB - i0[k]) / s / 1000), tot = m.reduce((a, b) => a + b, 0) * 510; // otto minuti di regata e mezzo minuto di conto
  console.log(`${n} persone: ${m.map(x => x.toFixed(1)).join(' ')} messaggi al secondo a testa, ${giu[0].toFixed(1)} kB/s in arrivo. Otto minuti: ${Math.round(tot)} messaggi = ${Math.round(tot / 20) + n + 1} richieste, ${(510 * .128).toFixed(0)} GB-s. In un giorno gratis: ${Math.floor(100000 / (tot / 20 + n + 1))} regate`); for (const p of P) p.F.esci(); await dorme(500);
}
process.exit(0);
