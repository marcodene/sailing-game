// Danni veri: vele che si strappano, scafo che si ammacca, si crepa e fa acqua, palo del gennaker, timone e albero che si rompono.
// Nessun codice grafico: qui c'e' solo lo stato e quello che cambia nella fisica. Chi disegna guarda `segni`, `tagli` e `ver`.
import { clamp, lerp, smooth } from './wind.js';
const G = 9.81;
// carico (V^2 per forza normale, m^2/s^2) oltre il quale la vela comincia a cedere. Misurato nelle regate del computer:
// una randa regolata bene lavora fra 30 e 80, con punte di 100-125 a 19 nodi; cazzata a fondo in una raffica da 24 nodi supera 200.
export const RESISTE = { main: 118, jib: 330, gen: 130, albero: 2700 };
// albero: quanta forza regge (N), vele e strattoni insieme. Nelle regate del computer fino a 22 nodi non passa mai 1950; una prua piantata col gennaker su, o una raffica di burrasca, arriva a 3000-10000
const NOMI = { main: 'randa', jib: 'fiocco', gen: 'gennaker' };
// uno strappo toglie tutto alla sua striscia, quasi tutto a cio' che sta sopra e buona parte di cio' che sta sotto: senza tensione in balumina la vela sventola
const resa = T => T.map((_, i) => T.reduce((a, t, k) => a * (1 - t * (k === i ? 1 : i > k ? .92 : .60)), 1));
// In rete chi vede un urto non rompe niente da solo: `fuori` raccoglie quello che l'urto farebbe, l'arbitro decide, e `applica` lo esegue uguale su tutti i computer.
// ospite: barca di un altro vista da qui, le vele non si strappano da sole perche' lo decide chi la porta. nome: numero uguale per tutti, da cui viene la forma degli strappi
export class Danni {
  constructor(o = {}) { this.on = o.on !== false; this.forza = o.forza || 1; this.ver = 0; this.fuori = this.attesa = null; this.ospite = false; this.nome = null; this.ripara(); }
  ripara() {
    this.acqua = 0; this.segni = []; this.palo = false; this.timone = false; this.albero = false; this.latoA = 0; this.latoV = this.latoV || 1; this.ver++; this.avv = 0;
    this.str = { main: [0, 0, 0, 0], jib: [0, 0], gen: [0, 0, 0] }; this.eff = { main: [1, 1, 1, 1], jib: [1, 1], gen: [1, 1, 1] };
    this.fat = { main: 0, jib: 0, gen: 0, albero: 0 }; this.tagli = { main: null, jib: null, gen: null }; this.teso = { main: false, jib: false, gen: false }; this.car = { main: 0, jib: 0, gen: 0, albero: 0 };
  }
  get rotto() { return this.acqua > 4 || this.palo || this.timone || this.albero || this.segni.length > 0 || Object.values(this.str).some(T => T.some(t => t > 0)); }
  intera(k) { const e = this.eff[k]; return e.reduce((a, b) => a + b, 0) / e.length; } // 1 = vela sana
  // una vela al lavoro per un passo di fisica. C: carico di ogni striscia; tesa: 0..1 quanto e' cazzata; piena: 0 sbatte, 1 porta
  vela(dt, k, C, V, tesa, piena, ev) {
    const T = this.str[k], R = RESISTE[k] * this.forza; let im = 0; for (let i = 1; i < C.length; i++) if (C[i] > C[im]) im = i; const c = C[im] * (.6 + .4 * tesa); this.car[k] = c;
    if (!this.on || this.ospite) return; let f = this.fat[k];
    if (c > R) f += Math.min(.5, ((c / R) ** 2 - 1) * 1.1) * dt; else if (c < R * .85) f -= .20 * dt; if (piena < .3 && V > 13) f += .010 * (V / 13) ** 2 * dt; // sbattere a lungo nel vento forte consuma la vela. Anche nella raffica peggiore passano un paio di secondi fra l'avviso e lo strappo
    this.fat[k] = clamp(f, 0, 1.2); if (f > .35 && !this.teso[k]) { this.teso[k] = true; ev.push(['tende', k]); } else if (f < .12) this.teso[k] = false;
    if (f >= 1 && T[im] === 0) { this.fat[k] = 0; this.rompi('strappa', [k, im, .28, 'carico'], ev); }
    // il film di poliestere resiste bene finche' e' sano, ma uno strappo iniziato corre in fretta se la vela tira; lascando si ferma
    for (let i = 0; i < T.length; i++) if (T[i] > 0 && T[i] < 1) { const q = C[i] * (.6 + .4 * tesa); if (q > 26) this.rompi('strappa', [k, i, Math.min(1.6, (q - 26) / R) * .50 * dt, null], ev); }
  }
  // Tutto quello che tirano le vele passa dall'albero: F e' la loro forza piu' gli strattoni (N). Una punta breve la regge, qualche decimo di secondo oltre il limite no.
  // piega: 0..1, quanto l'hanno gia' piegato vang e cunningham: un albero gia' curvo cede prima
  regge(dt, F, piega, ev) { const c = this.car.albero = F / (RESISTE.albero * this.forza * (1 - .16 * piega)); if (!this.on || this.ospite || this.albero) return; const f = this.fat.albero = clamp(this.fat.albero + (c > 1 ? Math.min(14, (c * c - 1) * 5) : -1.2) * dt, 0, 1.2); if (f >= 1) this.rompi('spezza', ['albero'], ev); }
  // la barca si corica di colpo e l'albero sbatte sull'acqua. v: quanto in fretta girava, radianti al secondo
  schianto(v, piega, ev) { if (this.on && !this.ospite && !this.albero && v > 2.3 * this.forza * (1 - .16 * piega)) this.rompi('spezza', ['albero'], ev); }
  // quanto e' gia' strappata quella striscia, contando anche quello che l'arbitro non ha ancora deciso (attesa: gia' spedito)
  strappo(k, i) { let q = this.str[k][i]; for (const L of [this.fuori, this.attesa]) if (L) for (const e of L) if (e[0] === 'strappa' && e[1] === k && e[2] === i) q += e[3]; return q; }
  strappa(k, i, q, causa, ev) { if (!this.on) return; if (!this.fuori) return this.rompi('strappa', [k, i, q, causa], ev); const e = this.fuori.find(e => e[0] === 'strappa' && e[1] === k && e[2] === i); if (e) e[3] = Math.min(1, e[3] + q); else this.fuori.push(['strappa', k, i, Math.min(1, q), causa]); }
  colpo(x, y, nx, ny, E, punta, ev) { if (!this.on) return null; if (!this.fuori) return this.rompi('colpo', [x, y, nx, ny, E, punta], ev); const e = this.fuori.find(e => e[0] === 'colpo' && e[6] === !!punta && Math.hypot(e[1] - x, e[2] - y) < .30); if (e) e[5] += E; else this.fuori.push(['colpo', x, y, nx, ny, E, !!punta]); return null; }
  // k: 'palo', 'timone' o 'albero'
  spezza(k, ev) { if (!this.on || this[k]) return; if (!this.fuori) return this.rompi('spezza', [k], ev); if (!this.fuori.some(e => e[0] === 'spezza' && e[1] === k)) this.fuori.push(['spezza', k]); }
  // esegue davvero: qui e solo qui i danni cambiano
  rompi(che, a, ev) { return this['_' + che](...a, ev); }
  applica(L, ev) { for (const [che, ...a] of L) if (/^(strappa|colpo|spezza)$/.test(che)) this.rompi(che, a, ev); }
  // una barca vista da qui prende vele, acqua, palo e timone dallo stato che manda chi la porta. Uno strappo non torna mai indietro
  prendi(s, ev) { if (!this.on) return; for (const k in this.str) for (let i = 0; i < this.str[k].length; i++) { const d = s.str[k][i] - this.str[k][i]; if (d > .003) this._strappa(k, i, d, 'carico', ev); } this.acqua = s.acqua; if (s.palo) this._spezza('palo', ev); if (s.timone) this._spezza('timone', ev); if (s.albero && !this.albero) { this.latoV = s.latoA; this._spezza('albero', ev); } }
  _spezza(k, ev) { if (this[k]) return; this[k] = true; if (k !== 'timone') this.ver++; if (k === 'albero') { this.latoA = this.latoV; for (const v in this.eff) this.eff[v] = this.eff[v].map(() => 0); } ev.push([k]); } // senza albero non c'e' piu' niente che tira: cade sottovento con le vele
  _strappa(k, i, q, causa, ev) {
    const T = this.str[k], prima = T[i]; T[i] = clamp(prima + q, 0, 1); if (prima === 0) { ev.push(['strappo', k, i, causa || 'carico']); this.ver++; }
    if (prima < 1 && T[i] >= 1) ev.push(['strappata', k]); this.eff[k] = this.albero ? T.map(() => 0) : resa(T); const g = this.tagli[k]; if (!g || T[i] > g.u) this.tagli[k] = { i, u: T[i], seme: g && g.i === i ? g.seme : (i * 7.3 + T.length * 3.1 + ((this.nome ?? this.ver) % 17)) % 10 };
  }
  // colpo allo scafo. x avanti, y a dritta (assi barca), E energia dissipata in joule, punta: palo o prua che entra in un punto solo
  _colpo(x, y, nx, ny, E, punta, ev) {
    const Q = E * (punta ? 3 : 1); if (Q < 9) return null; let s = this.segni.find(q => Math.hypot(q.x - x, q.y - y) < .30); if (s) s.Q += Q; else { s = { x, y, nx, ny, z: punta ? .40 : .30, Q, seme: (Math.abs(x * 37 + y * 91) % 1) * 10, area: 0, tipo: 'striscio' }; this.segni.push(s); if (this.segni.length > 6) this.segni.splice(this.segni.indexOf(this.segni.reduce((a, b) => (b.Q < a.Q ? b : a))), 1); }
    const t = s.tipo; s.tipo = s.Q < 40 ? 'striscio' : s.Q < 150 ? 'ammaccatura' : s.Q < 420 ? 'crepa' : 'falla'; s.r = punta && s.Q > 150 ? .085 : clamp(.11 + s.Q / 5200, .11, .30); s.prof = clamp(.006 + s.Q / 7500, 0, .15);
    s.area = s.tipo === 'crepa' ? lerp(1.2e-4, 6e-4, (s.Q - 150) / 270) : s.tipo === 'falla' ? clamp(1.1e-3 + (s.Q - 420) * 6e-6, 0, punta ? .0028 : .011) : 0; this.ver++; if (t !== s.tipo && s.tipo !== 'striscio') ev.push(['scafo', s.tipo, s.y > 0 ? 'dritta' : 'sinistra', s]); return s;
  }
  // acqua che entra dalle crepe sotto il galleggiamento. Sbandare dall'altra parte porta la falla fuori dall'acqua
  allaga(dt, phi, u, ev) {
    if (!this.segni.length) return; const c = Math.cos(phi), s = Math.sin(phi), imm = this.acqua / 4300; let q = 0;
    for (const f of this.segni) { if (!f.area) { f.sotto = 0; continue; } const H = f.z * c - f.y * s - imm - .16, h = -H; f.sotto = smooth(-.10, .02, h); if (h > 0) q += .6 * f.area * Math.sqrt(2 * G * h) * 1000; else if (h > -.18) q += f.area * 1000 * (.10 + .10 * Math.abs(u)) * smooth(-.18, 0, h); }
    this.flusso = q; if (q > 0) { this.acqua = Math.min(260, this.acqua + q * dt); const g = this.acqua > 190 ? 3 : this.acqua > 90 ? 2 : this.acqua > 25 ? 1 : 0; if (g > this.avv) { this.avv = g; ev.push(['acqua', g]); } }
  }
  // riassunto per lo strumento
  elenco() { const o = []; if (this.albero) o.push({ id: 'albero', grave: true }); else for (const k of ['main', 'jib', 'gen']) { const e = this.intera(k); if (e < .995) o.push({ id: k, nome: NOMI[k], q: 1 - e, grave: e < .5 }); } const p = this.segni.reduce((a, s) => (!a || s.Q > a.Q ? s : a), null); if (p && p.tipo !== 'striscio') o.push({ id: 'scafo', tipo: p.tipo, lato: p.y > 0 ? 'dritta' : 'sinistra', sotto: p.sotto || 0, grave: p.tipo === 'falla' }); if (this.acqua > 4) o.push({ id: 'acqua', q: this.acqua, grave: this.acqua > 90 }); if (this.palo) o.push({ id: 'palo', grave: true }); if (this.timone) o.push({ id: 'timone', grave: true }); return o; }
}
