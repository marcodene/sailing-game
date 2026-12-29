// Il livello di chi gioca: uno solo per tutto il gioco, da 1 a 30. Cresce con quello che si fa in acqua e non torna mai indietro. Apre solo modi di vestire la barca (js/aspetto.js): niente che la faccia andare piu' forte.
// Qui c'e' tutta la regola: quanto vale ogni cosa e quanto serve per ogni livello. Niente pagina, niente orologio e niente caso: si prova con node (test/livelli.test.mjs). La riga sul foglio di fine partita: js/livelliui.js
import { APERTURE } from './aspetto.js';
import { SFIDE } from './sfide.js';
export const MASSIMO = 30;
// Punti che servono per arrivare al livello n. I primi vengono in fretta: cinque in una serata; l'ultimo dopo qualche settimana (le prove dicono quante regate)
export const serve = n => Math.round(30 * (Math.min(MASSIMO, Math.max(1, n)) - 1) ** 1.5);
export function livello(p) { let n = 1; while (n < MASSIMO && serve(n + 1) <= p) n++; return n; }
// a che punto si e': n il livello, k quanta strada e' fatta verso il prossimo (0..1), manca: quanti punti
export function dove(p) { const n = livello(p), a = serve(n), b = serve(n + 1); return n >= MASSIMO ? { n, k: 1, manca: 0 } : { n, k: (p - a) / (b - a), manca: b - p }; }

// ---------- quanto vale ----------
const MEDAGLIE = [0, 10, 20, 40]; // niente, bronzo, argento, oro
export const VALE = {
  // una regata finita: dieci, uno in piu' per ogni barca lasciata dietro (fino a dieci), cinque a chi vince. Chi si ritira o arriva a tempo scaduto niente
  regata: ({ arrivato, dietro = 0, primo = false }) => (arrivato ? 10 + Math.min(10, Math.max(0, dietro)) + (primo && dietro > 0 ? 5 : 0) : 0),
  // una medaglia in una sfida conta quando e' migliore di quella che c'era: si paga la differenza
  sfida: ({ prima = 0, dopo = 0 }) => Math.max(0, (MEDAGLIE[dopo] || 0) - (MEDAGLIE[prima] || 0)),
  // la regata del giorno: una volta al giorno
  giorno: ({ arrivato, gia = false }) => (arrivato && !gia ? 15 : 0),
  // un campionato finito: cinque per ogni prova che aveva. La prima volta che lo si vince, il titolo: di piu' piu' si sale
  campionato: ({ k, prove, titolo = false }) => 5 * prove + (titolo ? [30, 50, 80, 120, 200][k] || 0 : 0),
};

// ---------- il cassetto ----------
// cfg.liv = { p: i punti, g: l'ultimo giorno in cui la regata del giorno ha contato }. Quello che e' vecchio o rotto torna buono; chi gioca da prima dei livelli ritrova quello che aveva gia' fatto: le medaglie, e dieci punti per ogni percorso su cui ha un tempo
const intero = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d);
export function apriLivello(cfg) {
  const x = cfg.liv; if (x && typeof x === 'object' && intero(x.p, 0, 1e7, -1) >= 0) { x.g = typeof x.g === 'string' ? x.g : ''; return x; } let p = 0; const f = cfg.sfide?.fatte; if (f && typeof f === 'object') for (const [k, v] of Object.entries(f)) if (SFIDE.some(q => k.startsWith(q.id + ':'))) p += MEDAGLIE[Array.isArray(v) ? v[1] : 0] || 0;
  if (cfg.best && typeof cfg.best === 'object') p += 10 * Math.min(40, Object.keys(cfg.best).length); return (cfg.liv = { p, g: '' });
}
// Si aggiungono dei punti: che cosa e' cambiato. nuovi: quello che si e' aperto adesso (js/aspetto.js, APERTURE)
export function aggiungi(cfg, punti) { const x = apriLivello(cfg), prima = dove(x.p); x.p += Math.max(0, Math.round(punti) || 0); const dopo = dove(x.p); return { punti: Math.max(0, Math.round(punti) || 0), prima, dopo, nuovi: APERTURE.filter(q => q.da > prima.n && q.da <= dopo.n) }; }
