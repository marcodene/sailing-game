// La classifica di un torneo com'e' sul foglio appeso in bacheca: posto, equipaggio, punti di ogni prova con lo scarto fra parentesi, totale. In fondo il podio, e un testo pulito da incollare in un messaggio.
// Niente rete: riceve una tabella { finito, eq: [{ n, nomi: ['Anna', 'Bruno'], l: livrea }], prove: [{ arrivi, sigle }] }, la stessa che fanno js/rete/torneo.js e js/punti.js. Lo stile sta in tabellone.css, che si carica da solo
import { T, num } from './lingua.js';
import { classifica } from './punti.js';
const E = (tag, cl, testo, ...figli) => { const e = document.createElement(tag); if (cl) e.className = cl; if (testo != null) e.textContent = testo; e.append(...figli); return e; };
const cifra = p => (Number.isInteger(p) ? String(p) : num(p)), fra = (c, t) => (c.via ? `(${t})` : t);
export const righe = t => classifica(t.eq.map(e => e.n), t.prove, { finale: t.finale }).map(r => ({ ...r, ...t.eq.find(e => e.n === r.id) }));
const scarto = R => R.some(r => r.celle.some(c => c.via));
export const titolo = t => T(t.finito ? 'Classifica finale' : t.prove.length === 1 ? 'Classifica dopo una prova' : 'Classifica dopo {0} prove', t.prove.length);
const conti = (t, R) => [...(t.finito ? [t.prove.length === 1 ? T('una prova') : T('{0} prove', t.prove.length)] : []), ...(scarto(R) ? [T('uno scarto')] : [])].join(', ');

// io: il numero del mio equipaggio; colore: livrea -> il colore che ha sulla mappa; nota: che cosa scrivere accanto a un nome, se c'e' qualcosa da dire (nella carriera il bilancio col rivale)
export function tabellone(t, { io, colore, nota }) {
  if (!document.getElementById('tabcss')) { const l = E('link'); l.id = 'tabcss'; l.rel = 'stylesheet'; l.href = new URL('../tabellone.css', import.meta.url); document.head.append(l); }
  const R = righe(t), n = t.prove.length, th = (s, cl) => { const e = E('th', cl, s); e.scope = 'col'; return e; }, F = t.finale && n > t.finale.dopo ? t.finale : null, segno = r => { const i = E('i'); i.style.setProperty('--c', r.id === io ? '#fff' : colore(r.l)); return i; }, S = E('section', 'tab');
  S.append(E('header', null, null, E('div', null, null, E('h2', null, titolo(t)), E('p', null, conti(t, R))))); if (t.finito && t.prove.length && R.length > 1) S.append(podio(R));
  const corpo = R.map(r => E('tr', r.id === io ? 'io' : '', null, E('td', 'posto', r.posto), E('td', 'chi', null, E('div', null, null, segno(r), E('span', null, null, ...r.nomi.map(n => E('b', null, n)), ...(nota?.(r) ? [E('em', null, nota(r))] : [])))), ...r.celle.flatMap((c, i) => [...(F && i === F.dopo ? [E('td', 'rip', cifra(r.riporto))] : []), E('td', c.via ? 'via' : F && i < F.dopo ? 'era' : '', fra(c, cifra(c.p)), ...(c.sigla ? [E('small', null, c.sigla)] : []))]), E('td', 'tot', cifra(r.netto))));
  S.append(E('table', null, null, E('thead', null, null, E('tr', null, null, th('', 'posto'), th(T('Equipaggio'), 'chi'), ...t.prove.flatMap((p, i) => (F && i === F.dopo ? [riporta(th('→', 'rip'), F), th('F1')] : [th(F && i > F.dopo ? 'F' + (i - F.dopo + 1) : i + 1)])), th(T('Totale'), 'tot'))), E('tbody', null, null, ...corpo)));
  // quanto stringere le colonne lo dice lo spazio che c'e' davvero, non lo schermo: largo, medio (m), stretto (s)
  let visto = false; const o = new ResizeObserver(([e]) => { if (!S.isConnected) { if (visto) o.disconnect(); return; } visto = true; const w = e.contentRect.width; const q = n + (F ? 1 : 0); S.dataset.m = w > 210 + 36 * q ? '' : w > 192 + 27 * q ? 'm' : 's'; }); o.observe(S); return S; // guarda una volta anche prima che il foglio sia nella pagina: si smette solo quando se n'e' andato
}
// in finale: la colonna dei punti portati dalle prove di prima
const riporta = (e, F) => { e.title = T('Punti di prima divisi per {0}', num(F.per)); return e; };
// I primi tre: il primo in mezzo e piu' in alto. Chi e' pari fino in fondo sta sullo stesso gradino
const podio = R => { const g = p => R.filter(r => r.posto === p), D = E('div', 'podio'); for (const p of [2, 1, 3]) { const L = g(p); if (L.length) D.append(E('div', 'g' + p, null, E('p', null, null, ...L.map(r => E('span', null, null, ...r.nomi.map(n => E('b', null, n))))), E('u', null, p))); } return D; };

// una riga a equipaggio: «1. Anna + Bruno, 7 punti: 1-2-(4)-2-2». In un messaggio le colonne non restano in fila
export function testo(t) { const R = righe(t), c = conti(t, R); return [titolo(t) + (c ? ': ' + c : ''), '', ...R.map(r => `${r.posto}. ${r.nomi.join(' + ')}, ${r.netto === 1 ? T('1 punto') : T('{0} punti', cifra(r.netto))}: ${r.celle.map(c => fra(c, cifra(c.p) + (c.sigla ? ' ' + c.sigla : ''))).join('-')}`)].join('\n'); }
