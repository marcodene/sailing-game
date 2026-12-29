// Una regata in rete vista da questa pagina: la mia barca e, se tocca a me (guida), quelle dei computer si muovono qui; le altre sono fantasmi (fantasma.js).
// Tutto cammina sul passo comune (1/120 s contati dal via). Nessun codice grafico: si prova anche senza browser.
import { Boat, DT, DEG as D } from '../physics.js';
import { Computer, schiera, mezza } from '../ai.js';
import { Session } from '../session.js';
import { Flotta, Altra } from '../flotta.js'; import { aSquadre, COLORI, VELE } from '../staffetta.js'; import { tracciato } from '../percorsi.js'; import { leggi as vestito, scrivi as veste } from '../aspetto.js';
import { urto, ostacoli } from '../urti.js';
import { T } from '../lingua.js';
import { COMPUTER, spedizione, scrivi, leggi, quante } from './messaggi.js';
import { Fantasma, foto, differenza, metti } from './fantasma.js';
import { Compagno, Specchio } from './insieme.js';
import { scheda } from '../barche/tutte.js'; import { sfida, corsia, opzioni, viaggia, scrivi as inParole } from '../sfide.js'; import { WindField } from '../wind.js';
// vela libera: da dove si comincia, tutti vicini e gia' in rotta. In regata i posti sotto la linea sono quelli di sempre (schiera, js/ai.js); chi li prende lo tira a sorte il servitore
export const LARGO = [[60, -20], [46, -4], [48, -38], [74, -40], [32, -22], [76, -4]];
const OGNI = 12, PRESTO = 3, RECUPERO = 1200, FERMO = 180; // passi fra due stati; il minimo fra due stati quando un comando cambia di colpo; quanto si recupera al massimo dopo un blocco; oltre quanto ritardo la barca la porta il computer
const AI = { principiante: -3, buono: -1, esperto: .5 }, P0 = new Float64Array(7), P1 = new Float64Array(7);

// la barca su cui sta la persona n, e se a bordo sono due persone su due computer
// la sfida della stanza, se se ne fa una; e il vento che c'e' nella corsia k
export const giocoDi = c => (c.tipo === 'sfida' ? (g => (g?.corsia ? g : sfida('slalom')))(sfida(c.sfida)) : null);
const ventoIn = (g, k, wind, seed) => { const W = new WindField(wind, seed); [W.dx, W.dy] = corsia(g, k); return W; };
// Sotto la linea, nei percorsi che non sono il bastone: dove comincia la barca d di quelle in regata. Nella staffetta chi fa la seconda frazione aspetta una sessantina di metri piu' indietro
const postoSotto = (R, d, barche, vento, P) => { const n = d.turno === undefined ? barche.length : barche.length >> 1; return R.posto(d.posto % n, vento?.mean ?? 12, n, P, d.turno ? -62 : 0); };
// la barca vestita come vuole chi la porta; nella staffetta il gennaker dice la squadra
const divisa = d => (d.sq ? veste({ ...vestito(d.aspetto || ''), gen: 0, ...VELE[d.sq] }) : d.sq === 0 ? veste({ ...vestito(d.aspetto || ''), gen: 0, g1: 10, g2: 9 }) : d.aspetto || '');
export const miaBarca = (barche, n) => barche.find(b => b.eq?.includes(n)), inDue = b => b.eq[0] !== null && b.eq[1] !== null && b.eq[0] !== b.eq[1];

export class FlottaRete extends aSquadre(Flotta) {
  // R: { filo, S: stanza (messaggio 'dentro' o 'stanza') }
  constructor(S, R, a) {
    super(S); this.rete = true; this.filo = R.filo; this.a = a; this.barche = R.S.barche; this.io = miaBarca(this.barche, R.filo.io); this.porto = this.io.porta === R.filo.io; this.guido = R.S.guida === R.filo.io; this.libera = R.S.conf.tipo === 'libera'; this.gioco = giocoDi(R.S.conf); this.senzaBoe = this.libera || !!this.gioco; this.punti = {}; this.esiti = {}; this.via = R.S.via; this.seme = R.S.seme; this.conf = R.S.conf; this.inviato = -1e9; this.ultimi = null; this.arrivi = []; this.ritiri = []; this.multe = new Set(); this.da = -1e9; this.passo = this.gioco ? Math.max(0, this.ora()) : this.ora(); S.io.id = this.io.n; S.io.nome = this.io.nome; S.io.posto = this.io.posto; if (this.io.turno !== undefined) { this.nSq = this.barche.length >> 1; this.iscrivi(S.io, this.io.sq, this.io.turno); S.io.livrea = COLORI[this.io.sq]; } this.prepara(S.b, this.io.n, this.passo); S.b.dn.nome = this.io.n; S.comp = this.comp = inDue(this.io) ? new Compagno(this, S) : null; this.comp?.aggiorna(this.io, R.S.gente); if (!this.porto) this.specchia();
    for (const b of this.barche) if (b.n !== this.io.n && !b.via) this.aggiungi(b);
  }
  ora() { return this.filo.passo(this.via) ?? 0; }
  // quello che si dice di questa regata porta il suo via: se il filo era fermo e arriva quando e' gia' partita la prova dopo, il servitore lo butta
  dico(m) { return this.filo.manda({ ...m, via: this.via }); }
  // --- le sfide: tutti la stessa, nello stesso momento, ognuno nella sua corsia (js/sfide.js) ---
  // lo stesso vento, raffica per raffica, spostato fino alla corsia k. Il mare invece e' uno solo
  vento(k) { const { wind, seed } = this.S.o; return ventoIn(this.gioco, k, wind, seed); }
  // al via le altre barche sono messe come la mia, ognuna al suo posto; e quello che ha preparato la sfida non e' un gesto di chi gioca
  allinea() { const S = this.S, u = spedizione(1), [ox, oy] = corsia(this.gioco, this.io.posto); scrivi(u, 0, S.b, S.me, 0, this.passo); const s = leggi(u, 0); for (const q of this.altri) { const [x, y] = corsia(this.gioco, q.k); metti(q.b, { ...s, x: s.x + x - ox, y: s.y + y - oy }, []); if (q.fantasma) q.fantasma.salda = true; } this.comp?.segna(); S.clock = this.ora() * DT; }
  // le corsie degli altri, viste dalla mia: servono a disegnare le loro boe
  get corsie() { if (!this.gioco) return []; const [ox, oy] = corsia(this.gioco, this.io.posto); return this.altri.map(q => { const [x, y] = corsia(this.gioco, q.k); return [x - ox, y - oy]; }); }
  // prima del via si aspetta gia' in assetto, ognuno al suo posto, sull'acqua che si muove: tre, due, uno
  aspetto(x) { const S = this.S, s = Math.ceil(-x * DT); S.clock = x * DT; for (const q of this.tutti) { q.b.t = x * DT; q.b.posa(S.waves); } if (s !== this.conta && s < 4) { this.conta = s; S.ev.push(['tick', s]); } }
  // La mia sfida e' finita. Il risultato lo da' la pagina che porta la barca; l'altra aspetta il suo, o lo da' lei se la prende in mano
  esito(Z) { if (!this.porto) return; const S = this.S, e = this.esiti[S.io.id] = viaggia(Z.esito); Z.prendi(e); this.dico({ t: 'arrivo', n: S.io.id, esito: e }); this.chiusa(); Z.mostra(); }
  chiusa() { const e = this.S.me; e.done = true; e.leg = 'fine'; }
  // di un altro, o della mia barca se la porta il compagno. Vale quello che ha sentito il servitore: se avevo finito senza linea e intanto il risultato l'ha dato il compagno, il numero a bordo e' il suo
  ricevuto(n, e) { const S = this.S, q = this.trova(n), gia = this.esiti[n], nuovo = !gia; if (!e || gia && q === S.io && gia.v === e.v) return; this.esiti[n] = e; if (!q) return; q.e.done = true; q.e.leg = 'fine'; if (q === S.io) { if (gia || !S.over && !S.ended) S.sfida.arriva(e); } else if (nuovo && !S.me.done) S.say(q.nome + ': ' + (e.v === null ? T('non riuscita') : inParole(this.gioco.id, e.v)), 2, 2.5); }
  // una volta al secondo, se e' cambiato: a che punto sono. Gli altri lo leggono nell'elenco in alto
  dicoPunto() { const S = this.S; if (!this.porto || S.me.done || this.passo < (this.prossimo || 0)) return; this.prossimo = this.passo + 120; const v = Math.round(S.sfida.punto * 10) / 10; if (v !== this.detto) { this.detto = v; this.dico({ t: 'punto', n: S.io.id, v }); } }
  puntoDi(q) { return q === this.S.io ? this.S.sfida.punto : this.punti[q.id] || 0; }
  // stessa barca di partenza su tutte le pagine. In una sfida e' quella di quando la si fa da soli, danni compresi e uguale per tutti: se no medaglie e record non direbbero la stessa cosa
  prepara(b, n, passo) { const g = this.gioco; b.t = b.t0 = passo * DT; b.dn.on = !!g || this.conf.danni; b.dn.nome = n; b.dn.forza = .94 + .12 * ((g ? g.o.seed * 7919 % 97 : (this.seme * 7919 + n * 131) % 97) / 97); }
  aggiungi(d) {
    const S = this.S, a = this.a, qui = d.dove || this.libera || !S.race.metti ? null : postoSotto(S.race, d, this.barche, S.o.wind, S.b.scheda), [x, y] = d.dove || qui?.p || S.race.pt(...(this.libera ? LARGO[d.posto] : schiera(d.posto, S.o.wind?.mean ?? 12, 1, S.b.scheda))), g = qui?.gradi ?? 58, r = new Boat({ scheda: S.b.scheda, x, y, psi: (180 - g) * D, u: .8 }); r.TWA = g * D; r.cmd.main = r.sMain = 0; r.cmd.jib = r.sJib = .1; r.holder = 'crew'; r.scie = this.scie; r.cmd.out = r.out = a.out; r.cmd.vang = r.vang = a.vang; r.cmd.cun = r.cun = a.cun; r.inAttesa(S.b.w.tws); this.prepara(r, d.n, this.passo);
    const q = new Altra({ id: d.n, nome: d.nome, b: r, e: S.race.entrant(r), k: d.posto, livrea: d.livrea ?? (d.sq === undefined ? undefined : COLORI[d.sq]), aspetto: divisa(d) }); if (d.turno !== undefined) { this.iscrivi(q, d.sq, d.turno); q.livrea = COLORI[d.sq]; } if (qui) q.e.rv = qui.rv ?? undefined; q.computer = d.n >= COMPUTER; this.altri.push(q); if (q.computer && this.guido) this.prendi(q); else q.fantasma = new Fantasma(r, this.gioco ? this.vento(d.posto) : S.field, S.waves, this.passo); return q;
  }
  // questa pagina prende il timone di una barca al computer: all'inizio, o quando chi comandava se n'e' andato
  prendi(q) { const S = this.S, k = q.id - COMPUTER, b = q.b, riprende = !!q.fantasma; this.dopo(q.e, q.fantasma); q.fantasma = null; b.dn.ospite = false; b.t0 = b.t = this.passo * DT; q.ai = new Computer(b, S.field, { skill: this.conf.livello, seed: this.seme * 29 + 11 + k * 1009, solo: true }); q.ai.lateStart = AI[this.conf.livello] + [0, .9, -.6][k % 3]; if (riprende) { q.ai.goal.side = b.windSide; q.ai.hoistWant = b.hoist > .3 || b.cmd.gen_up; q.ai.manT = q.ai.upT = 2; } }
  // nei secondi di silenzio prima di un passaggio di mano la barca va avanti e nessuno guarda boe e linee: si riparte dall'ultima posizione che si e' ricevuta, cosi' quello che ha girato o tagliato intanto conta
  dopo(e, f) { const u = f?.ult; e.pa = u ? this.S.race.ar(u.x, u.y) : null; if (u) e.ripresa = this.passo; }
  lascia(q) { q.ai = null; q.fantasma = new Fantasma(q.b, this.S.field, this.S.waves, this.passo); }
  get mie() { return this.altri.filter(q => q.ai); }
  mia(q) { return q === this.S.io ? this.porto : !!q.ai; }
  trova(n) { return n === this.S.io.id ? this.S.io : this.altri.find(q => q.id === n); }
  // chi non da' notizie non e' un ostacolo: la sua barca sta ferma in un posto dove forse non c'e' piu'
  vicini(x) { return this.tutti.filter(q => q !== x && (this.mia(q) || q.fantasma.fresco(this.passo))).map(q => q.b); }

  // e non sporca nemmeno l'aria
  sporca(q) { return !this.gioco && (!!q.ai || q.fantasma.fresco(this.passo)); } // nelle sfide ognuno ha la sua, pulita

  // --- in due sulla stessa barca: chi la porta e chi la specchia (insieme.js) ---
  specchia() { const S = this.S; this.liscia = S.io.fantasma = new Specchio(S.b, S.field, S.waves, this.passo, this.comp); }
  // e' salito, o sceso, un compagno: vela libera, a barca gia' in acqua
  equipaggio(d, gente) { const S = this.S, io = this.filo.io, r = d.eq[0] === io ? 'timoniere' : 'prodiere'; if (!this.comp) { if (!inDue(d)) return; if (S.role !== r) S.switchRole(); this.comp = S.comp = new Compagno(this, S); if (this.porto) S.sync(); } this.comp.aggiorna(d, gente); if (S.role !== r && inDue(d)) { S.comp = null; S.switchRole(); S.comp = this.comp; } }
  // da adesso la porta l'altra pagina
  cedo() { this.porto = false; this.S.pilota(false); this.specchia(); if (this.S.role === 'prodiere' && this.comp.detto) { this.comp.detto = false; this.comp.torna(); } }
  // da adesso la porto io, da dov'e' in questo momento. Se manca il timoniere il computer prende il suo posto
  riprendo() {
    const S = this.S, b = S.b, e = S.me; this.porto = true; this.dopo(e, S.io.fantasma); S.io.fantasma = null; b.dn.ospite = false; this.inviato = -1e9; if (e.pen > 0 && !e.gira) e.gira = { S: 0, lo: 0, hi: 0, psi: b.psi, t: 0 }; S.riparti(); if (S.role === 'prodiere') { this.comp.detto = true; this.comp.manca(); } this.guida(); if (S.sfida?.finita && !S.over && !S.ended) this.esito(S.sfida);
  }
  // la porta il computer tutto intero? Solo se a bordo non c'e' nessuno, o a regata finita. Chi apre il menu e ha un compagno gliela lascia: finche' la stanza non lo dice, mezzo secondo
  guida() { if (!this.porto) { this.S.pilota(false); return; } this.cede = this.comp?.su && this.assente && !this.S.me.done ? this.passo : null; if (this.cede === null) this.S.pilota(this.daSola); }
  mano(u) { this.comp?.mano(u); }
  // per il disegno: quando la mia barca la porta l'altro le correzioni si sciolgono invece di saltare
  trucca(dt) { return this.liscia ? this.liscia.trucca(dt) : null; }

  // --- il tempo ------------------------------------------------------------------
  // Porta la regata fino a adesso. t: istante del fotogramma (performance.now o quello di requestAnimationFrame). Dopo un blocco i passi persi si rifanno, e intanto la barca la porta il computer
  corri(input, t) {
    if (this.chiedo && this.filo.su) { this.chiedo = false; this.dico({ t: 'assente', si: false }); } // ero rimasto muto e la barca l'ha presa il compagno: ci sono di nuovo
    const S = this.S, x = this.filo.esatto(this.via, t); if (x === null) return 0; if (this.gioco && this.passo === 0) { if (x < 0) { this.aspetto(x); return 0; } if (this.conta) { this.conta = 0; S.ev.push(['horn']); S.say(T('Via!'), 8, 1); } } let n = Math.floor(x - this.passo + .3); if (n <= 0) return 0; if (n > RECUPERO) { this.passo += n - RECUPERO; n = RECUPERO; } const indietro = n > FERMO && this.porto; if (indietro) S.pilota(true); const m = n;
    while (n-- > 0) { if (indietro && n < 2) this.guida(); this.unPasso(input); if (input.sheetD) input.sheetD = 0; } this.spedisci(); if (this.gioco) this.dicoPunto(); return m;
  }
  unPasso(input) { const S = this.S; S.clock = this.passo * DT; S.b.t = this.passo * DT; for (const q of this.altri) if (q.ai) q.b.t = this.passo * DT; this.passo++; if (this.cede !== null && this.cede !== undefined && this.passo - this.cede > 60) { this.cede = null; S.pilota(this.daSola); } S.step(DT, input); }
  // il giocatore ha aperto il menu o cambiato pagina
  assenza(si) { if (this.comp && !!si !== !!this.assente) this.dico({ t: 'assente', si: !!si }); this.assente = si; this.guida(); }
  get daSola() { return !!this.assente || this.S.me.done; }
  muovi(dt) { const io = this.S.io.fantasma; if (io?.ev.length) { this.S.b.ev.push(...io.ev); io.ev.length = 0; } for (const q of this.altri) if (q.ai) q.muovi(dt, this.S); else { q.fantasma.avanti(this.passo); if (q.fantasma.ev.length) { q.b.ev.push(...q.fantasma.ev); q.fantasma.ev.length = 0; } } }

  // --- quello che si spedisce --------------------------------------------------------
  // Dieci stati al secondo, e uno subito quando un comando cambia di colpo: e' quello che gli altri non possono prevedere
  spedisci() {
    if (!this.filo.su || this.finita) return; const S = this.S, d = this.passo - this.inviato; if (d < PRESTO || (d < OGNI && !this.scatto())) return; const L = [...(this.porto ? [S.io] : []), ...this.mie]; if (!L.length) return; const u = spedizione(L.length); L.forEach((q, k) => scrivi(u, k, q.b, q.e, q.id, this.passo, q === S.io && !!S.auto)); if (this.filo.manda(u)) { this.inviato = d < OGNI * 2 && d >= OGNI ? this.inviato + OGNI : this.passo; const c = S.b.cmd; this.ultimi = { rud: c.rud, main: c.main, k: this.chiave(S.b) }; }
  }
  chiave(b) { const c = b.cmd; return (c.gen_up ? 1 : 0) | (c.trap ? 2 : 0) | (b.mode === 'sail' ? 4 : 0) | (b.passT > 0 ? 8 : 0) | (b.gat ? 16 : 0) | (b.pumpT > 0 ? 32 : 0) | (c.farf ? 64 : 0); }
  scatto() { const u = this.ultimi, b = this.S.b, c = b.cmd; return !u || Math.abs(c.rud - u.rud) > .14 || Math.abs(c.main - u.main) > .22 || this.chiave(b) !== u.k; }

  // --- quello che arriva -------------------------------------------------------------
  stati(u) { for (let k = 0; k < quante(u); k++) { const s = leggi(u, k); if (s.n === this.S.io.id) { if (!this.porto) { this.S.io.fantasma.ricevi(s, this.passo); this.segui(s); } continue; } const q = this.altri.find(q => q.id === s.n); if (!q?.fantasma) continue; q.fantasma.ricevi(s, this.passo); const e = q.e; this.tappa(e, s); e.ocs = s.ocs; e.pen = s.pen; if (s.leg === 'fine') e.done = true; } }
  // a che punto e' una barca, da quello che dice chi la porta. Nei percorsi oltre al bastone al posto del giro viaggia il numero della gamba
  tappa(e, s) { const R = this.S.race; if (!R.metti) { e.leg = s.leg; e.lap = s.lap; return; } const k = s.leg === 'via' ? 0 : s.leg === 'fine' ? R.gambe.length - 1 : s.lap; if (e.k !== k) R.metti(e, k); }
  // la mia barca la porta l'altro: boe, giri e penalita' li conta lui, qui si dice che cosa e' successo
  segui(s) {
    if (s.passo <= (this.seguito ?? -1e9)) return; const prima = this.seguito === undefined, S = this.S, e = S.me, { leg, lap, k, pen, ocs } = e; this.seguito = s.passo; this.tappa(e, s); e.ocs = s.ocs; e.pen = s.pen; if (!s.pen) e.gira = null; else if (!e.gira || s.pen < pen) e.gira = { S: 0, lo: 0, hi: 0, psi: S.b.psi, t: 0 }; if (prima || s.leg === 'fine') return;
    if (leg === 'via' && s.leg !== 'via') S.raceEv('partito'); else if (leg !== e.leg || lap !== e.lap || k !== e.k) S.raceEv('boa'); if (s.pen > pen) { if (S.msgIdle('pen', 1) && this.passo - (this.colpo ?? -1e9) > 240) S.dice(T('Penalità da fare: 360'), 5, 2.6); } else if (!s.pen && pen) { if (ocs && !s.ocs && s.leg === 'via') S.raceEv('ripulita'); else { S.dice(T('Penalità fatta'), 5, 2.4); S.ev.push(['mark']); } }
  }
  // si rientra a regata iniziata: i danni di tutti che questa pagina non ha ancora visto (fatti: quanti ne ha), poi la mia barca dall'ultimo stato che gli altri hanno visto. I secondi persi li rifa' `corri`
  riprendi(m) { for (const n in m.danni || {}) { const q = this.trova(+n); if (q) { q.b.dn.applica(m.danni[n].slice(q.fatti || 0), []); q.fatti = m.danni[n].length; } } for (const n in m.multe || {}) for (const p of m.multe[n]) this.multa(+n, p); this.arrivi = m.arrivi || []; this.ritiri = m.ritiri || []; for (const n of this.ritiri) if (!m.esiti?.[n]) this.togli(n); if (this.gioco) for (const n in m.esiti || {}) this.ricevuto(+n, m.esiti[n]); else { this.tempi(); this.arrivata(); } this.ridici(m); }
  // arrivi e ritiri successi qui mentre il filo era giu': il servitore non li ha sentiti. Della mia barca lo si dice sempre, anche se intanto la portava il compagno: appena torno il servitore la rida' a me, e se non e' cosi' lo butta lui
  ridici(m) { if (this.gioco) { const n = this.S.io.id, e = this.esiti[n]; if (e && this.porto && !m.esiti?.[n]) this.dico({ t: 'arrivo', n, esito: e }); return; } for (const q of this.tutti) { const d = m.barche?.find(b => b.n === q.id); if (!d || !this.mia(q) || d.ai && m.guida !== this.filo.io || this.arrivi.some(a => a.n === q.id) || this.ritiri.includes(q.id)) continue; if (q.e.done && q.e.time) this.dico({ t: 'arrivo', n: q.id, tempo: q.e.time }); else if (q.ritirata) this.dico({ t: 'ritiro', n: q.id }); } }
  // una penalita' data mentre questa pagina non c'era vale lo stesso; quelle di prima di `da` sono gia' nello stato ripreso
  multa(n, p) { const k = n + ':' + p, q = this.trova(n); if (this.multe.has(k)) return; this.multe.add(k); if (q && this.mia(q) && p > this.da) this.S.penalita(q.e, 'urto'); }
  miaDa(u) { if (!this.porto) return false; for (let k = 0; k < quante(u); k++) { const s = leggi(u, k); if (s.n !== this.S.io.id) continue; const S = this.S, b = S.b, e = S.me; metti(b, s, []); this.passo = this.da = s.passo; b.t0 = b.t; this.tappa(e, s); e.ocs = s.ocs; e.pen = s.pen; e.pa = null; e.gira = s.pen ? { S: 0, lo: 0, hi: 0, psi: b.psi } : null; e.done = s.leg === 'fine'; for (const q of this.altri) if (q.fantasma) { q.fantasma.passo = Math.min(q.fantasma.passo, s.passo); } S.pilota(true); this.guida(); return true; } return false; }
  stanza(m) { // qualcuno e' uscito, o il comando e' passato di mano
    this.barche = m.barche; { const d = m.barche.find(b => b.n === this.S.io.id); if (d && !d.via && d.eq) this.equipaggio(d, m.gente); if (d && this.comp) { const porto = d.porta === this.filo.io; if (porto !== this.porto) porto ? this.riprendo() : this.cedo(); this.chiedo = !porto && this.S.role === 'timoniere' && !this.assente; } } this.guido = m.guida === this.filo.io; for (const d of m.barche) if (d.via) this.togli(d.n); else if (this.libera && d.n !== this.S.io.id) { const q = this.altri.find(q => q.id === d.n); if (q) q.nome = d.nome; else { this.aggiungi(d); this.S.say(T('{0} è entrato', d.nome), 2, 2.2); } } for (const q of this.altri) if (q.computer) { if (this.guido && q.fantasma) this.prendi(q); else if (!this.guido && q.ai) this.lascia(q); }
  }
  togli(n) { const i = this.altri.findIndex(q => q.id === n); if (i < 0) return; const [q] = this.altri.splice(i, 1); for (const k of this.coppie.keys()) if (k.split('-').includes(String(n))) this.coppie.delete(k); if (this.libera) this.S.say(T('{0} è uscito', q.nome), 2, 2.2); else if (!q.e.done && !this.S.me.done) this.S.say(T('{0} si ritira', q.nome), 2, 2.4); }
  // vela libera: una barca e' stata rimessa a posto
  riparata(n) { const q = this.trova(n); if (!q) return; q.fatti = 0; if (this.mia(q)) return; q.b.dn.ripara(); q.b.noRud = false; if (q === this.S.io) { this.S.sync(); this.S.say(T('Barca riparata'), 5, 2.6); this.S.ev.push(['mark']); } }
  arrivo(m) { this.arrivi = m.arrivi; if (this.gioco) { this.ritiri = m.ritiri || []; this.ricevuto(m.n, m.esito); return; } const q = this.trova(m.n); this.tempi(); if (q === this.S.io) this.arrivata(); else if (q && !this.S.me.done) this.S.say(T('{0}: arrivo', q.nome), 2, 2.5); }
  tempi() { const S = this.S; for (const a of this.arrivi) { const q = this.trova(a.n); if (q) { q.e.done = true; if (S.race.metti) S.race.metti(q.e, 1e3); else q.e.leg = 'fine'; q.e.time = a.tempo; } } }
  // al traguardo c'e' passata la mia, ma la portava l'altro
  arrivata() { const S = this.S, i = this.arrivi.findIndex(a => a.n === S.io.id); if (i < 0 || this.porto || S.over || S.ended) return; S.ev.push(['horn']); if (this.squadre) { this.cambi(S.clock); const n = this.arrivati.filter(q => q.e.time < S.me.time).length; S.over = { time: S.race.ora(S.me, S.me.time), posto: n + 1, win: !n, rival: null, caps: S.stats.caps }; return; } S.over = { time: this.arrivi[i].tempo, posto: i + 1, win: !i, rival: i ? this.arrivi[0].tempo : null, caps: S.stats.caps }; }
  // qualcuno si e' ritirato. Se e' la mia barca, con l'albero rotto, la portava l'altro: il foglio finale lo vedo anch'io
  ritiro(n) { this.ritiri.push(n); this.togli(n); const S = this.S; if (n === S.io.id && S.b.dn.albero && !S.over && !S.ended) S.over = { albero: true, time: null, caps: S.stats.caps }; }
  // un computer senza timone, senza albero o pieno d'acqua, o la mia barca senza albero: lo dice il servitore a tutti, e allora la barca esce dal lago
  ritira(q) { if (q.ritirata || q.e.done) return; q.ritirata = true; this.dico({ t: 'ritiro', n: q.id }); }
  // la linea si guarda dieci volte al secondo, e due barche vicine arriverebbero insieme: da quanto si e' gia' andati oltre si risale al momento, al centesimo. Appena presa da un altro puo' averla passata da qualche secondo
  arriva(q) { const b = q.b, largo = this.passo - (q.e.ripresa ?? -1e9) < 30 ? 4 : .1, R = this.S.race, L = R.arrivo, P = R.ar(b.x, b.y), s = Math.sin(b.psi), c = Math.cos(b.psi), v = b.v * Math.cos(b.phi), vx = b.u * s + v * c, vy = b.u * c - v * s, va = vx * R.up[0] + vy * R.up[1], a = L ? (P[0] - L.c[0]) * L.n[0] + (P[1] - L.c[1]) * L.n[1] : P[0], su = L ? va * L.n[0] + (vx * R.rt[0] + vy * R.rt[1]) * L.n[1] : va; q.e.time = Math.round((q.e.time - (su > .1 ? Math.min(largo, Math.max(0, a / su)) : 0)) * 100) / 100; this.dico({ t: 'arrivo', n: q.id, tempo: q.e.time }); }
  // chi sta dietro a chi: gli arrivati nell'ordine del servitore, gli altri per strada fatta
  classifica() { if (this.gioco) return this.inTesta(); const o = q => { const i = this.arrivi.findIndex(a => a.n === q.id); return i < 0 ? -1 : 1e6 - i; }; return this.tutti.map(q => [Math.max(o(q), -1), this.strada(q.e), q]).sort((p, q) => q[0] - p[0] || q[1] - p[1]).map(p => p[2]); }

  // --- la staffetta ---
  // quelli della mia frazione, nelle altre squadre: con loro ci si confronta quando si arriva
  get arrivati() { return this.squadre ? this.altri.filter(q => q.turno === this.S.io.turno && q.sq !== this.S.io.sq && q.e.done) : super.arrivati; }
  get posto() { return this.squadre ? this.classificaSquadre().indexOf(this.S.io.sq) + 1 : super.posto; }
  // in una sfida: chi ha finito col suo risultato, gli altri per quello che hanno fatto finora. In una gara di tempo chi e' ancora in acqua viene dopo
  inTesta() { const g = this.gioco, v = q => { const e = this.esiti[q.id]; return e ? (e.v === null ? -1e9 : g.meno ? 1e6 - e.k : -e.k) : this.puntoDi(q); }; return this.tutti.map(q => [v(q), q]).sort((p, q) => q[0] - p[0]).map(p => p[1]); }

  // --- contatti ----------------------------------------------------------------------
  // Si calcolano solo quelli che toccano una barca mossa qui. Le spinte si danno subito, i danni e le colpe si propongono e li decide l'arbitro
  contatti(dt) {
    const S = this.S, L = this.tutti, n = L.length; if (!this.senzaBoe) for (const q of L) {
      if (q.b.mode !== 'sail') continue; const mia = this.mia(q); if (!mia && !q.fantasma.fresco(this.passo)) continue; const D0 = q.boe ||= [], b = q.b; b.dn.fuori = mia ? D0 : []; if (!mia) foto(b, P0); const out = ostacoli(b, S.race, dt, this.ost, q.ost ||= {}, 2 / n); b.dn.fuori = null; if (!mia) { const d = differenza(b, P0); if (d) q.fantasma.spinta(d); if (q !== S.io) b.ev.length = 0; continue; }
      for (const id of out) S.toccaBoa(q.e, id, q === S.io); if (D0.length && !q.boeP) q.boeP = this.passo; if (D0.length && this.passo - q.boeP > 12) { this.dico({ t: 'urto', a: q.id, b: -1, p: q.boeP, E: 0, D: [D0, []] }); this.aspetta(b, D0); q.boe = []; q.boeP = 0; }
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (this.mia(L[i]) || this.mia(L[j])) this.fra(L[i], L[j], dt); if (!this.porto && S.b.mode === 'sail') for (const q of this.altri) if (q.fantasma?.fresco(this.passo)) this.sfiora(S.io, q, dt);
  }
  // la mia barca la porta l'altro: l'urto lo giudica la sua pagina, qui si sente la spinta, subito
  sfiora(A, B, dt) {
    const a = A.b, r = B.b, C = this.coppia(A, B).cp; a.dn.fuori = []; r.dn.fuori = []; foto(a, P0); foto(r, P1); urto(a, r, dt, C); a.dn.fuori = r.dn.fuori = null; for (const [q, P] of [[A, P0], [B, P1]]) { const d = differenza(q.b, P); if (d) q.fantasma.spinta(d); } r.ev.length = 0; if (C.t === 0) C.E = 0; C.t += dt;
  }
  // i danni spediti e non ancora giudicati: contano per non proporre due volte lo stesso strappo
  aspetta(b, L) { (b.dn.attesa ||= []).push(...L); b.dn.attesaP = this.passo; }
  fra(A, B, dt) {
    for (const q of [A, B]) if (q.fantasma && !q.fantasma.fresco(this.passo)) return; const a = A.b, r = B.b, Q = this.coppia(A, B), C = Q.cp; this.guarda(A, B, Q, dt); const G = A.fantasma ? A : B.fantasma ? B : null; Q.D ||= [[], []]; a.dn.fuori = Q.D[0]; r.dn.fuori = Q.D[1]; if (G) foto(G.b, P0);
    urto(a, r, dt, C); a.dn.fuori = r.dn.fuori = null; if (G) { const d = differenza(G.b, P0); if (d) G.fantasma.spinta(d); if (G !== this.S.io) G.b.ev.length = 0; }
    for (const b of [a, r]) if (b.dn.attesa && this.passo - b.dn.attesaP > 240) b.dn.attesa = null; // nessuna risposta: l'arbitro non ha accettato
    if (C.t === 0) { Q.E = Math.max(Q.E || 0, C.E); if (!Q.p0) Q.p0 = this.passo; Q.vivo = this.passo; if (A === this.S.io || B === this.S.io) this.S.noCrash = this.S.t; C.E = 0; } C.t += dt;
    const pieno = Q.D[0].length + Q.D[1].length > 0; if (Q.p0 && this.passo - Q.p0 >= (Q.detto ? 36 : 10) && (pieno || !Q.detto)) { this.dico({ t: 'urto', a: A.id, b: B.id, p: Q.p0, E: Math.round(Q.E), D: Q.D }); this.aspetta(a, Q.D[0]); this.aspetta(r, Q.D[1]); Q.D = [[], []]; Q.p0 = 0; Q.E = 0; Q.detto = this.passo; }
    if (Q.detto && this.passo - Math.max(Q.vivo, Q.detto) > 240) Q.detto = 0; // contatto finito da due secondi: il prossimo e' un altro
  }
  // --- il verdetto: e' lo stesso per tutti e arriva a tutti nello stesso ordine ---------------------
  verdetto(v) {
    const S = this.S, A = this.trova(v.a), B = v.b < 0 ? null : this.trova(v.b); for (const [q, L] of [[A, v.D[0]], [B, v.D[1]]]) if (q) { q.b.dn.attesa = null; q.b.dn.applica(L, q.fantasma ? q.fantasma.ev : q.b.ev); q.fatti = (q.fatti || 0) + L.length; }
    if (v.contatto && (A === S.io || B === S.io)) { S.noCrash = S.t; S.stats.urti = (S.stats.urti || 0) + 1; S.say(T('Contatto!'), 5, 2); } if (v.paga === undefined || !A || !B) return; this.multa(v.paga, v.p); const io = A === S.io ? 1 : B === S.io ? -1 : 0; if (!io) return; this.colpo = this.passo; S.noCrash = S.t; S.stats.urti = (S.stats.urti || 0) + 1; const mia = v.chi * io > 0; S.say(this.perche({ id: v.id, chi: v.chi * io }) + '. ' + T(mia ? 'Fai un 360' : 'Il 360 lo fa lui'), 5, 3.6);
  }
}
// la partita: come una regata normale, con vento, percorso e seme decisi dalla stanza. o: ruolo, aiuti e preferenze di chi gioca
export function garaRete(filo, m, o) {
  const io = miaBarca(m.barche, filo.io); o = { ...o, aspetto: divisa(io) }; if (inDue(io)) o = { ...o, umani: null, role: io.eq[0] === filo.io ? 'timoniere' : 'prodiere', compagno: true }; const gioco = giocoDi(m.conf); if (gioco) { const q = opzioni(gioco.id, { ...o, corsia: io.posto }), S = new Session({ ...q, rival: null, field: ventoIn(gioco, io.posto, q.wind, q.seed), flotta: (S, a) => new FlottaRete(S, { filo, S: m }, a) }); S.flotta.allinea(); return S; } const libera = m.conf.tipo === 'libera', P = scheda(m.conf.barca), R = libera ? null : tracciato({ percorso: m.conf.percorso, len: m.conf.len, laps: m.conf.laps, halfWidth: mezza(1, P), scheda: P }), qui = R?.metti ? postoSotto(R, io, m.barche, m.conf.vento, P) : null; return new Session({ ...o, mode: libera ? 'libera' : 'regata', rival: null, barca: m.conf.barca, seed: m.seme, wind: m.conf.vento, len: m.conf.len, laps: m.conf.laps, percorso: m.conf.percorso, danni: m.conf.danni, count: -(filo.passo(m.via) ?? 0) * DT, griglia: qui ? undefined : libera ? LARGO[io.posto] : schiera(io.posto, m.conf.vento?.mean ?? 12, 1, P), dove: io.dove || qui?.p, flotta: (S, a) => new FlottaRete(S, { filo, S: m }, a) });
}
