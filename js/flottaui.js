// La flotta a schermo, fuori dalla rete: chi c'e' (menu), i nomi sopra le barche vicine, la classifica nel foglio di fine regata.
// Il DOM nasce qui; in main.js ci sono solo i ganci. Le regole stanno in flotta.js, le persone in personaggi.js.
import * as THREE from '../vendor/three.module.min.js';
import { clamp } from './wind.js';
import { T } from './lingua.js';
import { PERSONE } from './personaggi.js';
import { Resto } from './flotta.js';
const $ = i => document.getElementById(i), E = (tag, cl, testo) => { const e = document.createElement(tag); if (cl) e.className = cl; if (testo != null) e.textContent = testo; return e; };
const mmss = s => { const q = Math.round(s); return Math.floor(q / 60) + ':' + String(q % 60).padStart(2, '0'); };
export const AVVERSARI = [1, 3, 5, 10];
const QUANTI = 5, MS = 7; // nomi a schermo tutti insieme, al massimo; millisecondi di calcolo a fotogramma per finire la regata degli altri

export class FlottaUI {
  constructor(a) { // a: { cam(), stato() }
    this.a = a; this.et = new Map(); this.v = new THREE.Vector3(); this.n = 0; this.nomi = E('div', 'fnomi'); $('hud').append(this.nomi); this.resto = null;
    $('avvb').onclick = () => { const l = $('avvl'), apre = l.hidden; if (apre) this.elenco(); l.hidden = !apre; $('avvb').setAttribute('aria-expanded', String(apre)); };
  }
  // chi sono: una riga a testa, solo per chi la va a cercare
  elenco() { $('avvl').replaceChildren(...PERSONE.map(p => { const r = E('li'), t = E('p'); r.style.setProperty('--c', p.segno); t.append(E('b', null, p.nome), E('span', null, p.naz + ' ' + p.num), E('em', null, T(p.riga))); r.append(E('i'), t); return r; })); }
  menu(si) { $('avv').hidden = !si; if (!$('avvl').hidden) this.elenco(); }

  // --- nomi sopra le barche: prima del via per sapere chi c'e', poi solo da vicino. Mai uno sull'altro, mai sopra gli strumenti
  disegna(S, dt) {
    const on = S.altri.length > 0 && !S.flotta.rete && !S.demo && S.o.mode === 'regata' && this.a.stato() !== 'end'; if (this.nomi.hidden === on) this.nomi.hidden = !on; if (this.resto) this.avanti(); if (!on) return;
    const b = S.b, cam = this.a.cam(), v = this.v, W = innerWidth, H = innerHeight, largo = S.clock < 0 ? 75 : 42; if (this.n++ % 30 === 0) { this.zone = ['nav', 'right', 'race', 'top', 'mid', 'trim', 'act', 'msg', 'aiuto', 'rosa', 'due-hud', 'touch'].map($).filter(e => e && !e.hidden).flatMap(e => (/^(due-hud|touch)$/.test(e.id) ? [...e.children] : [e])).filter(e => e.offsetWidth && getComputedStyle(e).opacity !== '0').map(e => e.getBoundingClientRect()); if (S !== this.S0) { this.S0 = S; this.nomi.replaceChildren(); this.et.clear(); } }
    const L = S.altri.map(q => [Math.hypot(q.b.x - b.x, q.b.y - b.y), q]).sort((p, q) => p[0] - q[0]), presi = []; let messi = 0;
    for (const [d, q] of L) {
      let e = this.et.get(q.id); if (d > largo + 3 && !e?.k) continue; if (!e) { const n = E('span', null, q.nome); n.style.setProperty('--c', q.colori.segno); n.style.opacity = 0; this.nomi.append(n); this.et.set(q.id, e = { n, k: 0, w: 0, alto: 1 }); } e.w ||= n0(e.n);
      // in testa d'albero; sotto lo scafo se lassu' non c'e' posto
      let su = false, X = 0, Y = 0; if (d < largo && messi < QUANTI) for (const alto of e.alto ? [1, 0] : [0, 1]) { v.set(q.b.x, alto ? 7.5 * Math.max(.25, Math.cos(q.b.phi)) + q.b.heave : q.b.heave - .5, -q.b.y).project(cam); X = (v.x + 1) / 2 * W; Y = (1 - v.y) / 2 * H; const x0 = X - e.w / 2 - 5, x1 = X + e.w / 2 + 5, y0 = alto ? Y - 24 : Y, y1 = y0 + 24, libero = r => x1 < r[0] || x0 > r[1] || y1 < r[2] || y0 > r[3]; if (v.z < 1 && x0 > 0 && x1 < W && y0 > 2 && y1 < H - 2 && presi.every(libero) && !this.zone?.some(z => !libero([z.left, z.right, z.top, z.bottom]))) { su = true; e.alto = alto; presi.push([x0, x1, y0, y1]); messi++; break; } }
      // non compare e non sparisce per un istante: ci mette due decimi, e chi non ha posto se ne va piano da dov'era
      e.k = clamp(e.k + (su ? dt : -dt) * 4, 0, 1); if (!su && e.k > 0) { v.set(q.b.x, e.alto ? 7.5 * Math.max(.25, Math.cos(q.b.phi)) + q.b.heave : q.b.heave - .5, -q.b.y).project(cam); X = (v.x + 1) / 2 * W; Y = (1 - v.y) / 2 * H; if (v.z >= 1) e.k = 0; }
      const o = (e.k * clamp((largo - d) / 6 + .4, 0, 1)).toFixed(2); if (e.o !== o) { e.o = o; e.n.style.opacity = o; } if (e.k > 0) e.n.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,${e.alto ? '-100%' : '0'})`;
    }
  }

  // --- fine regata: tutti, con posto, nome, colore e distacco. Chi e' ancora in acqua si calcola in fretta, a pezzetti, su una copia della regata che nessuno vede
  // dove: l'elenco da riempire; noi: come si chiama la mia barca
  classifica(S, dove, noi) { this.resto = S.altri.some(q => !q.e.done && !q.ritirata) ? new Resto(S) : null; this.foglio = { S, dove, noi }; this.scrivi(); }
  avanti() { const R = this.resto; if (this.a.stato() !== 'end') { this.resto = null; return; } const n = R.arrivati; R.corri(MS); if (R.finita) { this.resto = null; this.fatto = R; this.scrivi(R); } else if (R.arrivati !== n) this.scrivi(R); }
  scrivi(R = this.resto) {
    const { S, dove, noi } = this.foglio, L = (R || S.flotta).ordine(S), primo = L[0]?.t ?? null, aperta = !!this.resto; dove.replaceChildren(...L.map((q, i) => { const r = E('li', q.io ? 'io' : ''); r.style.setProperty('--c', q.io ? '#fff' : q.colore); r.append(E('span', null, q.t !== null || !q.via ? String(i + 1) : '–'), E('i'), E('b', null, q.io ? noi : q.nome), E('em', null, q.t !== null ? (i && primo !== null ? '+' + mmss(q.t - primo) : mmss(q.t)) : q.via ? T('ritirato') : aperta ? '…' : T('non arrivato'))); return r; }));
  }
}
const n0 = e => Math.max(24, e.offsetWidth);
