// Una regata in rete vista da questa pagina: la mia barca e, se tocca a me (guida), quelle dei computer si muovono qui; le altre sono fantasmi (fantasma.js).
// Tutto cammina sul passo comune (1/120 s contati dal via). Nessun codice grafico: si prova anche senza browser.
import { Boat, DT, DEG as D } from '../physics.js';
import { Computer } from '../ai.js';
import { Session } from '../session.js';
import { Flotta, Altra } from '../flotta.js';
import { urto, ostacoli } from '../urti.js';
import { T } from '../lingua.js';
import { COMPUTER, spedizione, scrivi, leggi, quante } from './messaggi.js';
import { Fantasma, foto, differenza, metti } from './fantasma.js';
// i sei posti sotto la linea: metri sotto (negativi) e metri a destra guardando il vento. Chi li prende lo tira a sorte il servitore
export const POSTI = [[-42, 14], [-46, -10], [-50, 2], [-44, 26], [-48, -22], [-61, 6]];
const OGNI = 12, PRESTO = 3, RECUPERO = 1200, FERMO = 180; // passi fra due stati; il minimo fra due stati quando un comando cambia di colpo; quanto si recupera al massimo dopo un blocco; oltre quanto ritardo la barca la porta il computer
const AI = { principiante: -3, buono: -1, esperto: .5 }, P0 = new Float64Array(7);

export class FlottaRete extends Flotta {
  // R: { filo, S: stanza (messaggio 'dentro' o 'stanza') }
  constructor(S, R, a) {
    super(S); this.rete = true; this.filo = R.filo; this.a = a; this.barche = R.S.barche; this.io = this.barche.find(b => b.n === R.filo.io); this.guido = R.S.guida === R.filo.io; this.via = R.S.via; this.seme = R.S.seme; this.conf = R.S.conf; this.inviato = -1e9; this.ultimi = null; this.arrivi = []; this.ritiri = []; this.multe = new Set(); this.da = -1e9; this.passo = this.ora(); S.io.id = this.io.n; S.io.nome = this.io.nome; S.io.posto = this.io.posto; this.prepara(S.b, this.io.n, this.passo); S.b.dn.nome = this.io.n;
    for (const b of R.S.barche) if (b.n !== this.io.n && !b.via) this.aggiungi(b);
  }
  ora() { return this.filo.passo(this.via) ?? 0; }
  // stessa barca di partenza su tutte le pagine
  prepara(b, n, passo) { b.t = b.t0 = passo * DT; b.dn.on = this.conf.danni; b.dn.nome = n; b.dn.forza = .94 + .12 * (((this.seme * 7919 + n * 131) % 97) / 97); }
  aggiungi(d) {
    const S = this.S, a = this.a, [x, y] = S.race.pt(...POSTI[d.posto]), r = new Boat({ x, y, psi: (180 - 58) * D, u: .8 }); r.TWA = 58 * D; r.cmd.main = r.sMain = 0; r.cmd.jib = r.sJib = .1; r.holder = 'crew'; r.cmd.out = r.out = a.out; r.cmd.vang = r.vang = a.vang; r.cmd.cun = r.cun = a.cun; r.inAttesa(S.b.w.tws); this.prepara(r, d.n, this.passo);
    const q = new Altra({ id: d.n, nome: d.nome, b: r, e: S.race.entrant(r), k: d.posto }); q.computer = d.n >= COMPUTER; this.altri.push(q); if (q.computer && this.guido) this.prendi(q); else q.fantasma = new Fantasma(r, S.field, S.waves, this.passo); return q;
  }
  // questa pagina prende il timone di una barca al computer: all'inizio, o quando chi comandava se n'e' andato
  prendi(q) { const S = this.S, k = q.id - COMPUTER, b = q.b, riprende = !!q.fantasma; q.fantasma = null; b.dn.ospite = false; b.t0 = b.t = this.passo * DT; q.ai = new Computer(b, S.field, { skill: this.conf.livello, seed: this.seme * 29 + 11 + k * 1009, solo: true }); q.ai.lateStart = AI[this.conf.livello] + [0, .9, -.6][k % 3]; if (riprende) { q.ai.goal.side = b.windSide; q.ai.hoistWant = b.hoist > .3 || b.cmd.gen_up; q.ai.manT = q.ai.upT = 2; } }
  lascia(q) { q.ai = null; q.fantasma = new Fantasma(q.b, this.S.field, this.S.waves, this.passo); }
  get mie() { return this.altri.filter(q => q.ai); }
  mia(q) { return q === this.S.io || !!q.ai; }
  trova(n) { return n === this.S.io.id ? this.S.io : this.altri.find(q => q.id === n); }
  // chi non da' notizie non e' un ostacolo: la sua barca sta ferma in un posto dove forse non c'e' piu'
  vicini(x) { return this.tutti.filter(q => q !== x && (this.mia(q) || q.fantasma.fresco(this.passo))).map(q => q.b); }

  // --- il tempo ------------------------------------------------------------------
  // Porta la regata fino a adesso. t: istante del fotogramma (performance.now o quello di requestAnimationFrame). Dopo un blocco i passi persi si rifanno, e intanto la barca la porta il computer
  corri(input, t) {
    const S = this.S, x = this.filo.esatto(this.via, t); if (x === null) return 0; let n = Math.floor(x - this.passo + .3); if (n <= 0) return 0; if (n > RECUPERO) { this.passo += n - RECUPERO; n = RECUPERO; } const indietro = n > FERMO; if (indietro) S.pilota(true); const m = n;
    while (n-- > 0) { if (indietro && n < 2) S.pilota(this.daSola); this.unPasso(input); if (input.sheetD) input.sheetD = 0; } this.spedisci(); return m;
  }
  unPasso(input) { const S = this.S; S.clock = this.passo * DT; S.b.t = this.passo * DT; for (const q of this.altri) if (q.ai) q.b.t = this.passo * DT; this.passo++; S.step(DT, input); }
  // il giocatore ha aperto il menu o cambiato pagina
  assenza(si) { this.assente = si; this.S.pilota(this.daSola); }
  get daSola() { return !!this.assente || this.S.me.done; }
  muovi(dt) { for (const q of this.altri) if (q.ai) q.muovi(dt, this.S); else { q.fantasma.avanti(this.passo); if (q.fantasma.ev.length) { q.b.ev.push(...q.fantasma.ev); q.fantasma.ev.length = 0; } } }

  // --- quello che si spedisce --------------------------------------------------------
  // Dieci stati al secondo, e uno subito quando un comando cambia di colpo: e' quello che gli altri non possono prevedere
  spedisci() {
    if (!this.filo.su || this.finita) return; const S = this.S, d = this.passo - this.inviato; if (d < PRESTO || (d < OGNI && !this.scatto())) return; const L = [S.io, ...this.mie], u = spedizione(L.length); L.forEach((q, k) => scrivi(u, k, q.b, q.e, q.id, this.passo, q === S.io && !!S.auto)); if (this.filo.manda(u)) { this.inviato = d < OGNI * 2 && d >= OGNI ? this.inviato + OGNI : this.passo; const c = S.b.cmd; this.ultimi = { rud: c.rud, main: c.main, k: this.chiave(S.b) }; }
  }
  chiave(b) { const c = b.cmd; return (c.gen_up ? 1 : 0) | (c.trap ? 2 : 0) | (b.mode === 'sail' ? 4 : 0) | (b.passT > 0 ? 8 : 0) | (b.gat ? 16 : 0) | (b.pumpT > 0 ? 32 : 0); }
  scatto() { const u = this.ultimi, b = this.S.b, c = b.cmd; return !u || Math.abs(c.rud - u.rud) > .14 || Math.abs(c.main - u.main) > .22 || this.chiave(b) !== u.k; }

  // --- quello che arriva -------------------------------------------------------------
  stati(u) { for (let k = 0; k < quante(u); k++) { const s = leggi(u, k), q = this.altri.find(q => q.id === s.n); if (!q?.fantasma) continue; q.fantasma.ricevi(s, this.passo); const e = q.e; e.leg = s.leg; e.lap = s.lap; e.ocs = s.ocs; e.pen = s.pen; if (s.leg === 'fine') e.done = true; } }
  // si rientra a regata iniziata: i danni di tutti che questa pagina non ha ancora visto (fatti: quanti ne ha), poi la mia barca dall'ultimo stato che gli altri hanno visto. I secondi persi li rifa' `corri`
  riprendi(m) { for (const n in m.danni || {}) { const q = this.trova(+n); if (q) { q.b.dn.applica(m.danni[n].slice(q.fatti || 0), []); q.fatti = m.danni[n].length; } } for (const n in m.multe || {}) for (const p of m.multe[n]) this.multa(+n, p); this.arrivi = m.arrivi || []; this.ritiri = m.ritiri || []; for (const n of this.ritiri) this.togli(n); this.tempi(); }
  // una penalita' data mentre questa pagina non c'era vale lo stesso; quelle di prima di `da` sono gia' nello stato ripreso
  multa(n, p) { const k = n + ':' + p, q = this.trova(n); if (this.multe.has(k)) return; this.multe.add(k); if (q && this.mia(q) && p > this.da) this.S.penalita(q.e, 'urto'); }
  miaDa(u) { for (let k = 0; k < quante(u); k++) { const s = leggi(u, k); if (s.n !== this.S.io.id) continue; const S = this.S, b = S.b, e = S.me; metti(b, s, []); this.passo = this.da = s.passo; b.t0 = b.t; e.leg = s.leg; e.lap = s.lap; e.ocs = s.ocs; e.pen = s.pen; e.pa = null; e.gira = s.pen ? { S: 0, lo: 0, hi: 0, psi: b.psi } : null; e.done = s.leg === 'fine'; for (const q of this.altri) if (q.fantasma) { q.fantasma.passo = Math.min(q.fantasma.passo, s.passo); } S.pilota(true); S.pilota(this.daSola); return true; } return false; }
  stanza(m) { // qualcuno e' uscito, o il comando e' passato di mano
    this.barche = m.barche; this.guido = m.guida === this.filo.io; for (const d of m.barche) if (d.via) this.togli(d.n); for (const q of this.altri) if (q.computer) { if (this.guido && q.fantasma) this.prendi(q); else if (!this.guido && q.ai) this.lascia(q); }
  }
  togli(n) { const i = this.altri.findIndex(q => q.id === n); if (i < 0) return; const [q] = this.altri.splice(i, 1); if (!q.e.done && !this.S.me.done) this.S.say(T('{0} si ritira', q.nome), 2, 2.4); }
  arrivo(m) { this.arrivi = m.arrivi; const q = this.trova(m.n); this.tempi(); if (q && q !== this.S.io && !this.S.me.done) this.S.say(T('{0}: arrivo', q.nome), 2, 2.5); }
  tempi() { for (const a of this.arrivi) { const q = this.trova(a.n); if (q) { q.e.done = true; q.e.leg = 'fine'; q.e.time = a.tempo; } } }
  // un computer senza timone o pieno d'acqua: lo dice il servitore a tutti, e allora la barca esce dal lago
  ritira(q) { if (q.ritirata || q.e.done) return; q.ritirata = true; this.filo.manda({ t: 'ritiro', n: q.id }); }
  arriva(q) { this.filo.manda({ t: 'arrivo', n: q.id, tempo: Math.round(q.e.time * 100) / 100 }); }
  // chi sta dietro a chi: gli arrivati nell'ordine del servitore, gli altri per strada fatta
  classifica() { const o = q => { const i = this.arrivi.findIndex(a => a.n === q.id); return i < 0 ? -1 : 1e6 - i; }; return this.tutti.map(q => [Math.max(o(q), -1), this.strada(q.e), q]).sort((p, q) => q[0] - p[0] || q[1] - p[1]).map(p => p[2]); }

  // --- contatti ----------------------------------------------------------------------
  // Si calcolano solo quelli che toccano una barca mossa qui. Le spinte si danno subito, i danni e le colpe si propongono e li decide l'arbitro
  contatti(dt) {
    const S = this.S, L = this.tutti, n = L.length; for (const q of L) {
      if (q.b.mode !== 'sail') continue; const mia = this.mia(q); if (!mia && !q.fantasma.fresco(this.passo)) continue; const D0 = q.boe ||= [], b = q.b; b.dn.fuori = mia ? D0 : []; if (!mia) foto(b, P0); const out = ostacoli(b, S.race, dt, this.ost, q.ost ||= {}, 2 / n); b.dn.fuori = null; if (!mia) { const d = differenza(b, P0); if (d) q.fantasma.spinta(d); b.ev.length = 0; continue; }
      for (const id of out) S.toccaBoa(q.e, id, q === S.io); if (D0.length && !q.boeP) q.boeP = this.passo; if (D0.length && this.passo - q.boeP > 12) { this.filo.manda({ t: 'urto', a: q.id, b: -1, p: q.boeP, E: 0, D: [D0, []] }); this.aspetta(b, D0); q.boe = []; q.boeP = 0; }
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (this.mia(L[i]) || this.mia(L[j])) this.fra(L[i], L[j], dt);
  }
  // i danni spediti e non ancora giudicati: contano per non proporre due volte lo stesso strappo
  aspetta(b, L) { (b.dn.attesa ||= []).push(...L); b.dn.attesaP = this.passo; }
  fra(A, B, dt) {
    for (const q of [A, B]) if (q.fantasma && !q.fantasma.fresco(this.passo)) return; const a = A.b, r = B.b, Q = this.coppia(A, B), C = Q.cp; this.guarda(A, B, Q, dt); const G = A.fantasma ? A : B.fantasma ? B : null; Q.D ||= [[], []]; a.dn.fuori = Q.D[0]; r.dn.fuori = Q.D[1]; if (G) foto(G.b, P0);
    urto(a, r, dt, C); a.dn.fuori = r.dn.fuori = null; if (G) { const d = differenza(G.b, P0); if (d) G.fantasma.spinta(d); G.b.ev.length = 0; }
    for (const b of [a, r]) if (b.dn.attesa && this.passo - b.dn.attesaP > 240) b.dn.attesa = null; // nessuna risposta: l'arbitro non ha accettato
    if (C.t === 0) { Q.E = Math.max(Q.E || 0, C.E); if (!Q.p0) Q.p0 = this.passo; Q.vivo = this.passo; if (A === this.S.io || B === this.S.io) this.S.noCrash = this.S.t; C.E = 0; } C.t += dt;
    const pieno = Q.D[0].length + Q.D[1].length > 0; if (Q.p0 && this.passo - Q.p0 >= (Q.detto ? 36 : 10) && (pieno || !Q.detto)) { this.filo.manda({ t: 'urto', a: A.id, b: B.id, p: Q.p0, E: Math.round(Q.E), D: Q.D }); this.aspetta(a, Q.D[0]); this.aspetta(r, Q.D[1]); Q.D = [[], []]; Q.p0 = 0; Q.E = 0; Q.detto = this.passo; }
    if (Q.detto && this.passo - Math.max(Q.vivo, Q.detto) > 240) Q.detto = 0; // contatto finito da due secondi: il prossimo e' un altro
  }
  // --- il verdetto: e' lo stesso per tutti e arriva a tutti nello stesso ordine ---------------------
  verdetto(v) {
    const S = this.S, A = this.trova(v.a), B = v.b < 0 ? null : this.trova(v.b); for (const [q, L] of [[A, v.D[0]], [B, v.D[1]]]) if (q) { q.b.dn.attesa = null; q.b.dn.applica(L, q.fantasma ? q.fantasma.ev : q.b.ev); q.fatti = (q.fatti || 0) + L.length; }
    if (v.paga === undefined || !A || !B) return; this.multa(v.paga, v.p); const io = A === S.io ? 1 : B === S.io ? -1 : 0; if (!io) return; S.noCrash = S.t; S.stats.urti = (S.stats.urti || 0) + 1; const mia = v.chi * io > 0; S.say(this.perche({ id: v.id, chi: v.chi * io }) + '. ' + T(mia ? 'Fai un 360' : 'Il 360 lo fa lui'), 5, 3.6);
  }
}
// la partita: come una regata normale, con vento, percorso e seme decisi dalla stanza. o: ruolo, aiuti e preferenze di chi gioca
export function garaRete(filo, m, o) {
  const io = m.barche.find(b => b.n === filo.io); return new Session({ ...o, mode: 'regata', rival: null, seed: m.seme, wind: m.conf.vento, len: m.conf.len, laps: m.conf.laps, danni: m.conf.danni, count: -(filo.passo(m.via) ?? 0) * DT, griglia: POSTI[io.posto], flotta: (S, a) => new FlottaRete(S, { filo, S: m }, a) });
}
