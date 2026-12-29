// La musica: quale pezzo, quando, quanto forte. Nel menu due pezzi che si danno il cambio; gli ultimi trenta secondi prima del via; l'arrivo, che finisce nel giro calmo del foglio. In regata niente: vento, acqua e gente (js/folla.js). Nel replay e nei video niente.
// I pezzi li fa tools/musica e stanno in data/suoni: si scaricano a gioco avviato, uno alla volta. Finche' non ci sono, o se non ci sono, il gioco va avanti senza.
// Mai due insieme: il nuovo comincia quando quello di prima si e' spento. Nessuna pagina qui dentro: si prova anche senza browser (test/musica.test.mjs).
const DOVE = 'data/suoni/', FR = 1152 / 44100, RIT = 1105 / 44100; // un pacchetto mp3; il ritardo che un decodificatore distratto lascia davanti
// lungo: secondi di musica; tutto: quanto e' lungo il file; n: pacchetti mp3; davanti: secondi prima dell'inizio (nei pezzi che girano e' la fine del cerchio, cosi' la giuntura non dipende dal decodificatore); fine: da che secondo gli va dietro il giro calmo; letto: la parte che si ripete se il conto e' piu' lungo
export const PEZZI = {
  ora: { lungo: 97.95918, tutto: 98.30918, davanti: .15, giro: true }, peler: { lungo: 96, tutto: 96.35, davanti: .15, giro: true }, via: { lungo: 30, tutto: 30.35, davanti: .15, letto: 8 }, molo: { lungo: 24, tutto: 24.35, davanti: .15, giro: true },
  vinta: { lungo: 15.2, tutto: 15.22, davanti: .02, fine: 12 }, piazzata: { lungo: 13, tutto: 13.02, davanti: .02, fine: 10 }, ultima: { lungo: 11, tutto: 11.02, davanti: .02, fine: 8 }, campione: { lungo: 21.6, tutto: 21.62, davanti: .02, fine: 18 },
};
export const VOL = { menu: .28, via: .19, pausa: .20, fine: .30 }; // i dischi sono a -16 LUFS (il molo a -21, la partenza a -19). Misurato sulla pagina (test/orecchio.py): una regata con 12 nodi sta a -25 LUFS, e la musica da sei a dodici sotto; il menu, da solo, a -27
const MENU = ['ora', 'peler'], FUORI = { menu: .7, via: .25, pausa: .25, fine: .5 }, DENTRO = { menu: 1.2, via: .5, pausa: .8, fine: .01 }, GIRI = 2; // GIRI: quante volte di fila gira un pezzo del menu prima di dare il cambio
const ORDINE = ['ora', 'via', 'molo', 'piazzata', 'vinta', 'ultima', 'peler', 'campione'], stringi = (v, a, b) => Math.min(b, Math.max(a, v));

// quanto silenzio c'e' davanti al file decodificato: ogni browser fa a modo suo, e lo si capisce da quanto e' lungo quello che torna
export const ritardo = (dura, tutto) => { const n = Math.ceil((tutto + RIT) / FR - 1e-6), C = [[tutto, 0], [n * FR, RIT], [(n + 1) * FR, RIT], [n * FR - RIT, 0], [(n + 1) * FR - RIT, 0], [(n + 2) * FR, RIT + FR]]; return C.reduce((m, q) => (Math.abs(q[0] - dura) < Math.abs(m[0] - dura) ? q : m))[1]; };
// com'e' andata, in una parola: vinta, piazzata o ultima. o: S.over. migliore: il tempo di oggi prima di questa regata
export function esito(S, o, migliore = null) {
  if (!o || o.ritiro) return null; if (o.campione) return 'campione'; const e = o.sfida; if (e) return e.valore === null || !e.medaglia ? 'ultima' : e.medaglia > 2 ? 'vinta' : 'piazzata';
  if (o.late || o.albero) return 'ultima'; if (S.giorno) return migliore && S.giorno.t < migliore ? 'vinta' : 'piazzata'; const n = 1 + (S.altri?.length || 0); return o.posto === 1 && n > 1 ? 'vinta' : n > 2 && o.posto >= n ? 'ultima' : 'piazzata';
}

export class Musica {
  // cfg: le scelte di chi gioca (sound, musica). pagina: document, se c'e'. leggi: come si scarica un file
  constructor({ snd, cfg, pagina = globalThis.document, leggi = async n => { const r = await fetch(DOVE + n + '.mp3', { priority: 'low' }); if (!r.ok) throw new Error(n); return r.arrayBuffer(); } }) {
    Object.assign(this, { snd, cfg, pagina, leggi, c: null, a: null, file: {}, buf: {}, apre: {}, mio: 0, libero: 0, com: new WeakMap(), sentita: new WeakSet(), nascosta: false });
    if (!pagina) return; // il browser lascia suonare solo dopo un tocco o un tasto: il primo accende tutto
    const N = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'], tocco = () => { if (cfg.sound === false) return; snd.start(); if (snd.c?.state === 'running' || !snd.c?.resume) for (const n of N) pagina.removeEventListener(n, tocco, n !== 'click'); }; for (const n of N) pagina.addEventListener(n, tocco, n !== 'click'); // il clic arriva per ultimo, dopo il bottone: chi accende il suono dal menu lo sente subito
    pagina.addEventListener('visibilitychange', () => { this.nascosta = pagina.visibilityState === 'hidden'; if (this.nascosta) this.basta(.3); });
  }
  get vuoi() { return this.cfg.musica !== false && this.cfg.sound !== false && !this.nascosta; }
  // uno alla volta, senza fretta; chi manca manca
  async carica() { for (const n of ORDINE) if (!this.file[n]) try { this.file[n] = await this.leggi(n); } catch { this.file[n] = null; } }
  nasce(c) { this.c = c; this.giu = c.createGain(); this.mare = c.createGain(); this.giu.connect(this.mare); this.mare.connect(c.destination); this.libero = c.currentTime + .05; }
  // decodificato quando serve, e buttato quando non serve piu': un pezzo del menu aperto occupa trentacinque mega
  prendi(n) {
    if (this.buf[n] || !this.file[n] || this.apre[n]) return this.buf[n] || null; const c = this.c, d = this.file[n].slice(0);
    this.apre[n] = new Promise((si, no) => { const p = c.decodeAudioData(d, si, no); p?.then?.(si, no); }).then(b => { this.buf[n] = b; b.via = PEZZI[n].davanti + ritardo(b.duration, PEZZI[n].tutto); }, () => { this.file[n] = null; }).finally(() => { delete this.apre[n]; }); return null;
  }
  lascia(...tieni) { for (const n in this.buf) if (!tieni.includes(n)) delete this.buf[n]; }

  // ---------- che cosa ci vorrebbe adesso ----------
  vuole(stato, S, rete) {
    if (!this.vuoi || !S) return null; if (stato === 'menu') return { k: 'menu' };
    if (stato === 'play' || (stato === 'pause' && rete)) { const s = -S.clock; return S.o?.mode === 'regata' && !S.lez && !S.demo && !S.ended && s > 0 ? { k: 'via', S, s } : null; }
    if (stato === 'pause') return S.demo ? null : { k: 'pausa', S }; return stato === 'end' ? { k: 'fine', S } : null;
  }
  // a ogni fotogramma, anche in pausa
  passo(stato, S, rete = false) {
    const s = this.snd; if (!this.c) { if (!s.c || s.quando !== null) return; this.nasce(s.c); } const t = this.c.currentTime, v = this.vuole(stato, S, rete), a = this.a;
    if (S?.over && !this.com.has(S)) { this.prendi(esito(S, S.over)); this.prendi('molo'); } // fra un secondo si apre il foglio
    if (a && (!v || v.k !== a.k || v.S !== a.S)) this.basta(a.k === 'via' && (!v || v.k === 'via') && !(S?.clock < 0) ? .012 : v || stato !== 'play' ? FUORI[a.k] : FUORI[a.k] * 1.4); // allo sparo si ferma di colpo
    if (v && !this.a && t >= this.libero) this.comincia(v, t); if (this.a) this.segui(v, t); else if (!v && t > this.libero + .5) this.lascia();
  }
  comincia(v, t) {
    const k = v.k; this.mare.gain.setTargetAtTime(this.aria = k === 'via' ? stringi((v.S.b?.AWS ?? 8) / 8, .5, 1.6) : 1, t, .01); let n = k === 'menu' ? MENU[this.mio % MENU.length] : k === 'via' ? 'via' : k === 'pausa' ? 'molo' : null; if (k === 'menu' && this.file[n] === null) n = MENU[++this.mio % MENU.length];
    if (k === 'fine') { n = !this.sentita.has(v.S) && this.com.get(v.S) || 'molo'; if (this.file[n] === null) n = 'molo'; } if (k === 'via' && v.s < .6) return; const b = this.prendi(n); if (!b) return; if (k === 'menu') this.lascia(n);
    const P = PEZZI[n], a = this.a = { k, S: v.S, n, t, vel: 1, e: 0, g: this.c.createGain(), src: [] }; a.g.connect(this.giu); let da = 0; if (k === 'via') { a.gira = v.s > P.lungo; da = P.lungo - v.s; if (da < 0) da = (da % P.letto + P.letto) % P.letto; a.p = da; }
    a.g.gain.setValueAtTime(0, t); a.g.gain.linearRampToValueAtTime(VOL[k], t + (n !== 'molo' && k === 'fine' ? .01 : k === 'fine' ? 1.5 : DENTRO[k])); a.vivo = this.suona(a, n, t, da, k === 'via' ? a.gira && P.letto : P.giro && P.lungo); if (k === 'fine') { if (n !== 'molo') { this.sentita.add(v.S); a.dopo = t + P.fine; this.prendi('molo'); } } if (k === 'menu') { a.cambia = t + P.lungo * GIRI - 2.6; this.mio++; }
  }
  // una sorgente: da dove comincia, e quanto e' lungo il cerchio (0: non gira)
  suona(a, n, t, da, giro) { const b = this.buf[n], s = this.c.createBufferSource(); s.buffer = b; if (giro) { s.loop = true; s.loopStart = b.via; s.loopEnd = b.via + giro; } s.connect(a.g); s.start(t, b.via + da); a.src.push(s); return s; }
  segui(v, t) {
    const a = this.a; if (a.k === 'menu' && t > a.cambia) { this.basta(2.6, .9); return; }
    if (a.dopo && !a.molo) { const b = this.prendi('molo'); if (b) { const da = Math.max(a.dopo, a.dopo + 2 * Math.ceil((t + .03 - a.dopo) / 2)); a.molo = this.suona(a, 'molo', da, 0, PEZZI.molo.lungo); } } // attaccato alla battuta: il giro calmo entra dove l'arrivo si posa
    if (a.k !== 'via') return; { const q = stringi((v.S.b?.AWS ?? 8) / 8, .5, 1.6); if (Math.abs(q - this.aria) > .04) { this.mare.gain.setTargetAtTime(this.aria = q, t, .8); } } // col vento leggero anche l'acqua tace: la musica resta sempre altrettanto sotto
    // gli ultimi secondi stanno attaccati all'orologio della regata, che puo' rallentare o fermarsi: di poco si rincorre senza che si senta, di tanto si salta
    const P = PEZZI.via, L = P.letto; a.p += (t - a.t) * a.vel; a.t = t; if (a.gira) { a.p %= L; if (v.s < P.lungo - .2) { a.gira = false; a.vivo.loop = false; } } let q = P.lungo - v.s; if (q < 0) q = (q % L + L) % L; let e = q - a.p; if (a.gira) e = ((e + L / 2) % L + L) % L - L / 2;
    if (Math.abs(e) > .18) { const g0 = a.g; g0.gain.cancelScheduledValues(t); g0.gain.setTargetAtTime(0, t, .012); a.vivo.stop(t + .08); a.g = this.c.createGain(); a.g.connect(this.giu); a.g.gain.setValueAtTime(0, t); a.g.gain.linearRampToValueAtTime(VOL.via, t + .06); a.gira = v.s > P.lungo; a.p = q; a.e = 0; a.vel = 1; a.vivo = this.suona(a, 'via', t, q, a.gira && L); a.src = [a.vivo]; this.salti = (this.salti || 0) + 1; return; }
    a.e += (e - a.e) * .12; const vel = Math.abs(a.e) < .006 ? 1 : 1 + stringi(a.e * .25, -.02, .02); if (Math.abs(vel - a.vel) > .0008) { a.vel = vel; a.vivo.playbackRate.value = vel; }
  }
  // si spegne in tanti secondi, e per un attimo resta silenzio
  basta(sec = .3, poi = .12) { const a = this.a, c = this.c; if (!a) return; const t = c.currentTime, g = a.g.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + sec); for (const s of a.src) try { s.stop(Math.max(t, s.t0 || 0) + sec + .02); } catch { } this.a = null; this.libero = t + sec + poi; }

  // ---------- chi la chiama ----------
  // la partita e' finita: come. Lo dice main.js quando apre il foglio
  arrivo(S, o = S.over, migliore = null) { if (S && !this.com.has(S)) this.com.set(S, esito(S, o, migliore)); }
  // il campionato e' vinto: lo dice chi tiene la classifica, anche a foglio gia' aperto
  campione(S = this.a?.S) { if (!S) return; this.com.set(S, 'campione'); if (this.a?.k === 'fine' && this.a.n !== 'campione') { this.sentita.delete(S); this.basta(.35); } else if (!this.a) this.sentita.delete(S); }
  // sotto alle trombe, ai segnali e alle voci la musica si abbassa e poi torna su
  sotto(q, sec) { const g = this.giu?.gain, t = this.c?.currentTime; if (!g) return; g.cancelScheduledValues(t); g.setTargetAtTime(q, t, .015); g.setTargetAtTime(1, t + sec, .30); }
  sente(e) { if (e[0] === 'tick') this.sotto(.55, .12); else if (e[0] === 'horn') this.sotto(.22, 1.1); }
  get adesso() { return this.a ? this.a.k + ':' + this.a.n : null; } // per le prove
}
