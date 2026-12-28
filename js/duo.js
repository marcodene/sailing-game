// In due sulla stessa barca: timoniere e prodiere sono due persone vere. Qui non c'e' grafica e non c'e' browser: si prova anche in node.
// Duo riceve comandi per ruolo e non gli importa da dove arrivano (mezza tastiera, gamepad, un giorno la rete):
//   ingressi = { timoniere: { rud, rudAbs, sheet, peso, lungo, out, vang }, prodiere: { sheet, peso, lungo, cun, der } }   finche' il tasto e' giu'
//   azione(ruolo, 'randa' | 'gennaker')                                                            un colpo solo
import { DEG as D, versoPrua, lasciato } from './physics.js';
import { S29 } from './barche/29er.js';
import { clamp, lerp, KN } from './wind.js';
import { T, num } from './lingua.js';

export const RUOLI = ['timoniere', 'prodiere'], ALTRO = { timoniere: 'prodiere', prodiere: 'timoniere' }, LATI = ['sx', 'dx'];

// --- tastiera divisa -----------------------------------------------------------------------------------------------------------
// Tasti fisici (KeyboardEvent.code): uguali su ogni disposizione, cambiano solo le lettere stampate. Le due meta' sono speculari e ogni posto fa la stessa
// cosa nei due ruoli, cosi' scambiarsi costa poco: croce = lavoro principale e scotta, angoli in alto, riga sotto = verso poppa e verso prua, maiuscola esterna = randa.
export const META = {
  sx: { KeyA: 'sin', KeyD: 'des', KeyW: 'su', KeyS: 'giu', KeyQ: 'asin', KeyE: 'ades', KeyZ: 'pop', KeyX: 'pru', ShiftLeft: 'randa', Digit1: 'n1', Digit2: 'n2', Digit3: 'n3', Digit4: 'n4' },
  dx: { KeyL: 'sin', Quote: 'des', KeyP: 'su', Semicolon: 'giu', KeyO: 'asin', BracketLeft: 'ades', Comma: 'pop', Period: 'pru', ShiftRight: 'randa', ArrowLeft: 'sin', ArrowRight: 'des', ArrowUp: 'su', ArrowDown: 'giu', Digit9: 'n1', Digit0: 'n2', Minus: 'n3', Equal: 'n4' },
};
const MAIUSC = /^Shift/;
export class Tastiera {
  constructor(ruolo) { this.ruolo = { sx: 'prodiere', dx: 'timoniere', ...ruolo }; this.t = { sx: new Map(), dx: new Map() }; this.n = 0; this.colpi = []; }
  scambia() { const r = this.ruolo; this.ruolo = { sx: r.dx, dx: r.sx }; this.libera(); }
  libera() { this.t.sx.clear(); this.t.dx.clear(); this.colpi.length = 0; }
  dove(code) { for (const l of LATI) if (META[l][code]) return [l, META[l][code]]; return null; }
  // restituisce il lato se il tasto e' di qualcuno, altrimenti null: i tasti in mezzo non fanno niente
  premi(code, ripetuto) {
    const q = this.dove(code); if (!q) return null; const [l, c] = q, M = this.t[l]; if (ripetuto) return l;
    if (M.has(code)) { if (MAIUSC.test(code)) { this.lascia(code); return l; } M.delete(code); } // certi browser, con le due maiuscole giu', annunciano il rilascio di una come una nuova pressione
    M.set(code, { c, n: ++this.n, nuovo: true, via: false }); const r = this.ruolo[l]; if (c === 'randa') this.colpi.push([r, c, l]); else if ((c === 'asin' || c === 'ades') && r === 'prodiere') this.colpi.push([r, 'gennaker', l]); return l;
  }
  lascia(code) {
    if (MAIUSC.test(code)) { this.t.sx.delete('ShiftLeft'); this.t.dx.delete('ShiftRight'); return; } // Windows, con tutte e due giu', tace sul primo rilascio: si liberano insieme
    const q = this.dove(code); if (!q) return; const k = this.t[q[0]].get(code); if (!k) return; if (k.nuovo) k.via = true; else this.t[q[0]].delete(code); // un colpetto piu' corto di un fotogramma conta lo stesso
  }
  asse(l, a, z) { let v = 0, m = 0; for (const k of this.t[l].values()) if ((k.c === a || k.c === z) && k.n > m) { m = k.n; v = k.c === z ? 1 : -1; } return v; } // tasti opposti: vince l'ultimo premuto
  leggi() {
    const o = {}; for (const l of LATI) { const A = (a, z) => this.asse(l, a, z), h = this.ruolo[l] === 'timoniere'; o[this.ruolo[l]] = h ? { rud: A('sin', 'des'), sheet: A('giu', 'su'), peso: A('asin', 'ades'), lungo: A('pop', 'pru'), out: A('n1', 'n2'), vang: A('n3', 'n4') } : { peso: A('sin', 'des'), sheet: A('giu', 'su'), lungo: A('pop', 'pru'), cun: A('n1', 'n2'), der: A('n3', 'n4') }; for (const [c, k] of this.t[l]) { k.nuovo = false; if (k.via) this.t[l].delete(c); } } return o;
  }
}

// --- gamepad: uno per persona ------------------------------------------------------------------------------------------------------
// Croce o levetta sinistra = lavoro principale (timone / peso), grilletti = scotta, levetta destra o dorsali = peso del timoniere, levetta destra su e giu' = verso prua e verso poppa, A = randa, X = gennaker
export function leggiPad(g, ruolo, st, colpo) {
  const dz = v => (Math.abs(v || 0) < .16 ? 0 : (Math.abs(v) - .16) / .84 * Math.sign(v)), B = i => g.buttons[i]?.value || 0, x = dz(g.axes[0]), x2 = dz(g.axes[2]), dp = (B(15) > .5) - (B(14) > .5), seg = v => (Math.abs(v) > .45 ? Math.sign(v) : 0), o = { sheet: Math.abs(B(7) - B(6)) > .08 ? B(7) - B(6) : 0 };
  if (ruolo === 'timoniere') { if (x) o.rudAbs = Math.sign(x) * Math.abs(x) ** 1.5; o.peso = seg(x2) || dp || (B(5) > .5) - (B(4) > .5); } else o.peso = seg(x) || dp; const y2 = seg(dz(g.axes[3])); if (y2) o.lungo = -y2;
  for (const [i, a] of [[0, 'randa'], [2, 'gennaker'], [9, 'pausa']]) { const d = B(i) > .5; if (d && !st[i] && (a !== 'gennaker' || ruolo === 'prodiere')) colpo(ruolo, a); st[i] = d; } return o;
}
export const unisci = (a, b) => { if (!b) return a; const o = { ...a }; for (const k in b) if (b[k]) o[k] = b[k]; return o; };

// --- che cosa si fa in due: le stesse cose che si fanno da soli -------------------------------------------------------------------
export const GIOCHI = { regata: 'Regata', libera: 'Vela libera' };
export const opzioniDuo = (id, base, chi) => ({ ...base, mode: id === 'libera' ? 'libera' : 'regata', role: 'timoniere', umani: { timoniere: true, prodiere: true }, remind: false, duo: { chi } });

// posti dove ci si ferma, metri dal centro (scheda.tasti). Gli ultimi due sono al trapezio, per il prodiere e, dove ce ne sono due, anche per il timoniere: ginocchia piegate, tutto fuori
export const postiDi = P => P.tasti, POSTI = postiDi(S29);
const posto = (L, i) => Math.sign(i) * L[Math.abs(i)], vicino = (L, y) => { let m = 9, k = 0; L.forEach((v, i) => { const d = Math.abs(Math.abs(y) - v); if (d < m) { m = d; k = i; } }); return k * (Math.sign(y) || 1); };
export const VOLO = .45, INSIEME = .5, PERFETTI = .15, OFFERTA = 3.2; // secondi: presa al volo, corpi che passano insieme, cosi' insieme da farlo notare, quanto resta tesa la mano con la scotta

export const GA = { kp: .9, kd: 2.5 }, IST = { c: 9, cl: 16, s: 18, sl: 20 }; // gambe e busto attorno al posto scelto; l'istinto: da quanti gradi di sbandamento e in quanti gradi, sopravvento e sottovento
export class Duo {
  constructor(s, o = {}) {
    this.s = s; this.chi = { timoniere: 'dx', prodiere: 'sx', ...o.chi }; this.t = 0; this.n = 0; this.ev = []; this.lampo = null; this.off = null; this.coda = null; this.intesa = .35; this.pronti = {}; this.tocco = {}; this.vuota = -9; const A = { principiante: 1.4, normale: 1, esperto: .5 }[s.o.help] ?? 1; this.gambe = o.gambe ?? A; this.mano = o.mano ?? A;
    this.posti = postiDi(s.b.scheda); this.peso = {}; for (const r of RUOLI) this.peso[r] = { i: 0, da: 0, d: 0, fermo: 0, lato: 0, passa: null, suo: false, l: 0 }; this.siedi(); this.w0 = s.b.windSide; this.M = null; this.hv = []; this.sg = {};
    const p = () => ({ ritardo: 0, manovre: 0, vuoti: 0, mosse: 0, timonate: 0, colpe: 0, tuffi: 0, prese: 0 }); this.st = { sx: p(), dx: p(), manovre: [], passaggi: [], scuffie: [], piatta: [0, 0], gen: [0, 0], issate: [], insieme: 0, testate: 0, plan: 0, tim: 0 };
    s.ai.muto = true; s.ai.noPump = true;
  }
  siedi() { const b = this.s.b; for (const r of RUOLI) { const q = this.peso[r]; q.i = vicino(this.posti[r], r === 'timoniere' ? b.helmPos : b.crewPos); q.d = 0; } } // si riparte da dove sono i corpi
  persona(r) { return this.st[this.chi[r]]; }
  // al computer resta solo cio' che nessuno dei due comanda: fiocco, tesabase, vang e i pesi avanti e indietro finche' non li tocca qualcuno
  sync() { const c = this.s.ai.ctl, m = this.s.manual; if (this.s.b.manca) { for (const k in c) c[k] = k !== 'rud'; this.s.ai.suoi = this.s.ai.rete = null; this.s.ai.umanoPro = false; return; } // uno e' in acqua: chi e' a bordo ha la barra, il resto lo fa il computer
    for (const k in c) c[k] = false; c.jib = !m.jib; c.out = !m.out; c.vang = !m.vang; c.cun = !m.cun; c.der = !m.der; c.aft = true; { const A = this.s.dati, F = r => A.fisso('scotta', r); c.main = F(this.s.b.holder === 'helm' ? 'timoniere' : 'prodiere'); c.gen = F('prodiere'); if (F('prodiere')) c.jib = true; c.helmY = A.fisso('peso', 'timoniere'); c.crewY = A.fisso('peso', 'prodiere'); for (const r of RUOLI) if (A.fisso('aft', r) && this.peso) this.peso[r].suo = false; } this.s.ai.suoi = [this.peso?.timoniere.suo, this.peso?.prodiere.suo]; this.s.ai.rete = null; this.s.ai.umanoPro = true; }

  // --- comandi tenuti premuti ---
  comandi(dt, I) {
    const s = this.s, b = s.b, k = b.cmd; if (b.mode !== 'sail') { s.rk = 0; s.steerHold = null; for (const r of RUOLI) this.peso[r].d = 0; this.vivo = 0; return; }
    const A = s.dati; k.main -= this.vivo || 0; // la regolazione scelta dalla persona, senza il gioco della mano
    if (b.manca) { this.vivo = this.vv = 0; for (const r of RUOLI) { const i = I[r] || {}, h = r === 'timoniere'; this.peso[r].d = 0; s.controls(dt, { rud: h ? i.rud : 0, rudAbs: h ? i.rudAbs : null, course: h ? 0 : i.peso || 0, sheet: i.sheet }, r); } return; } // con gli stessi tasti: chi e' in acqua nuota, chi e' rimasto timona
    for (const r of RUOLI) {
      const i = I[r]; if (!i) { s.controls(dt, {}, r); continue; } const mia = (b.holder === 'helm') === (r === 'timoniere'), gen = r === 'prodiere' && b.hoist > .5, q = this.sg[r] || (this.sg[r] = { s: 0, r: 0 }), v = b.passT > 0 && !gen ? 0 : i.sheet || 0; if (i.sheet || i.sheetD) { if (mia || r === 'prodiere') this.tocco[r] = this.t; else this.vuota = this.t; }
      if (i.sheet > 0 && !(q.s > 0)) this.pompa(r, mia, gen); q.s = i.sheet || 0; if (r === 'timoniere') { const d = Math.sign(i.rud || (Math.abs(i.rudAbs || 0) > .3 ? i.rudAbs : 0)); if (d && d !== q.r) this.persona(r).timonate++; q.r = d; }
      const c = this.in || (this.in = {}); c.rud = b.noRud ? 0 : i.rud; c.rudAbs = b.noRud ? undefined : i.rudAbs; c.out = i.out; c.vang = i.vang; c.cun = i.cun; c.der = i.der; c.sheet = v < 0 ? v * 1.5 : v; c.sheetD = b.passT > 0 && !gen ? 0 : i.sheetD || 0; i.sheetD = 0; c.jib = 0; if (r === 'prodiere' && !gen && !mia) { c.jib = c.sheet; c.sheet = 0; } s.controls(dt, c, r); // lascare e' piu' svelto che cazzare; a mani libere il prodiere regola il fiocco
      if (r === 'prodiere' && (mia || gen) && s.manual.jib) { delete s.manual.jib; s.sync(); } // appena ha un'altra scotta in mano il fiocco torna da solo
    }
    this.pesi(dt, I); if (A.fisso('scotta', b.holder === 'helm' ? 'timoniere' : 'prodiere')) this.vivo = this.vv = 0; else this.manoViva(dt);
  }
  // chi tiene la randa la sente tirare: la mano cede e riprende da sola di pochi centimetri, il resto lo decide lui
  manoViva(dt) {
    const b = this.s.b, k = b.cmd, h = b.heelLee / D, hr = -b.vsb * b.windSide / D, su = this.mano && Math.abs(b.TWA) < 100 * D && b.hoist < .02 && b.passT <= 0 && !(this.M && this.M.t < 2), v = su ? clamp(-(clamp(h - 13, 0, 20) * .008 + clamp(h + 2, -20, 0) * .008 + hr * .0045) * this.mano, -.14, .10) : 0; this.vv = (this.vv || 0) + (v - (this.vv || 0)) * Math.min(1, dt / .16);
    this.vivo = clamp(k.main + this.vv, 0, 1) - k.main; k.main += this.vivo;
  }
  // una tirata secca di scotta coi pesi gia' indietro: e' la pompata che fa partire la planata
  pompa(r, mia, gen) { const b = this.s.b, a = this.s.ai; if ((gen || (mia && b.hoist < .02)) && a.plan && !b.onPlane && b.aft > .5 && b.u > 3.2) b.pump(); }
  // peso: tenere premuto = ci si sposta, lasciare = ci si ferma al primo posto; un colpetto = un posto. Oltre il bordo, il prodiere va al trapezio da solo.
  // In manovra un colpetto basta: si passa dall'altra parte e ci si rimette dov'era, cosi' le dita restano poche e conta solo il momento
  pesi(dt, I) {
    const b = this.s.b, c = b.cmd, w = b.windSide, a = Math.abs(b.TWA) / D; this.attraversa = (this.M && this.M.t < 2) || ((a < 34 || a > 150) && Math.abs(b.r) > .12); const giro = this.M && this.M.t < 2.5 || Math.abs(b.r) > .3;
    for (const r of RUOLI) {
      const au = this.s.dati, fL = au.fisso('aft', r), fP = au.fisso('peso', r); if (fL && I[r]?.lungo) au.avvisa('aft', r); if (fP && I[r]?.peso) au.avvisa('peso', r);
      if (!fL) { const q = this.peso[r], l = I[r]?.lungo || 0, k = r === 'timoniere' ? 'aftH' : 'aftC'; if (l) { q.suo = true; c[k] = k === 'aftC' ? versoPrua(b, c, l, !q.l, dt, q) : clamp(b[k] - l * .3, b.scheda.lungo.H[0], b.scheda.lungo.H[1]); } else if (q.l) c[k] = k === 'aftC' ? lasciato(b, c) : b[k]; q.l = l; } // verso prua o verso poppa: ci si ferma dove si lascia il tasto
      if (fP) continue; const q = this.peso[r], PO = this.posti[r], P = b.scheda, n = PO.length - 1, helm = r === 'timoniere', y = helm ? b.helmPos : b.crewPos, filo = P.tasti.filo[helm ? 0 : 1], bordo = helm ? P.yCinghie : P.dentro; q.fermo = Math.max(0, q.fermo - dt); const d = q.fermo > 0 ? 0 : Math.sign(I[r]?.peso || 0);
      if (d && d !== q.d) { q.da = q.i; this.persona(r).mosse++; } if (d) q.i = d * n; else if (q.d && q.da * q.d < 0 && this.attraversa) q.i = -q.da; else if (q.d) { let i = q.da + q.d; while (i * q.d < n && posto(PO, i) * q.d < y * q.d - .06) i += q.d; q.i = clamp(i, -n, n); } q.d = d; if (d) q.sua = q.prova = true; const solo = !!this.s.lez && !q.sua; if (solo) { const h = b.heelLee / D; q.alto = !helm && q.prova && (h > 9 || q.alto && h > 1); q.i = (q.alto ? n : 2) * w; } // nella lezione, finche' uno non prova a spostarsi, il suo corpo tiene in piedi la barca da solo; e dopo aver provato torna a farlo
      // gambe e busto lavorano da soli attorno al posto scelto: poco, quanto basta a non inseguire ogni onda
      // e quando la barca gli cade addosso nessuno resta appeso fuori, quando scappa sottovento nessuno resta seduto in mezzo: il corpo ci va d'istinto, tanto piu' quanto piu' cade, e poi torna dov'era
      const m0 = posto(PO, q.i) * w, hr = -b.vsb * w / D, ist = solo || d || this.M && this.M.t < 2.5 ? 0 : Math.min(1, this.gambe), cade = ist * clamp((-b.heelLee / D - IST.c - hr * .35) / IST.cl, 0, 1), scappa = ist * clamp((b.heelLee / D - IST.s + hr * .35) / IST.sl, 0, 1), fuga = (scappa * Math.max(0, bordo - m0) - cade * Math.max(0, m0 - .2)) * w;
      const W = b.K.largo, A = (solo ? 1.5 : this.gambe * (helm ? .14 : .30)) * W, g = d || giro && !solo ? fuga : fuga + clamp(-(GA.kp * (b.sb + w * 3 * D) + GA.kd * b.vsb) * (solo ? 1.6 : helm ? .4 : 1) * W, -A, A), m = solo ? clamp(posto(PO, q.i) + g, -P.dentro, q.alto ? P.yTrap : P.dentro) : posto(PO, q.i) + g, f = Math.abs(q.i) > filo;
      if (helm) { c.helmY = b.K.dueFili ? clamp(m, -P.dentroH, P.dentroH) : m; c.vH = 0; if (b.K.dueFili) { c.trapH = f && Math.sign(b.helmY || m) === Math.sign(m) && Math.abs(b.helmY) > b.K.agganciaH; if (f) c.trapExtH = clamp((Math.abs(m) - P.dentroH) / (P.yTrapH - P.dentroH), .12, 1); } } // al trapezio ci va da solo, come il prodiere
      else { c.trap = f && Math.sign(b.crewY || m) === Math.sign(m) && Math.abs(b.crewY) > b.K.aggancia - .02 && !b.genBusy; c.crewY = clamp(m, -P.dentro, P.dentro); if (f) c.trapExt = clamp((Math.abs(m) - P.dentro) / (P.yTrap - P.dentro), .12, 1); }
    }
  }

  // --- colpi ---
  azione(r, a) { if (this.s.over) return; if (a === 'randa') this.randa(r); else if (a === 'gennaker') this.gennaker(r); }
  // La randa passa solo se lo vogliono tutti e due: uno la offre (o la chiede), l'altro la prende (o la da')
  randa(r) {
    const s = this.s, b = s.b, O = this.off; if (b.mode === 'capsized') { this.issa(r); return; } if (b.mode !== 'sail' || b.passT > 0) return;
    if (O && O.r !== r) { const d = this.t - O.t, volo = d <= VOLO; this.off = null; if (!b.passMain()) return; b.passT = volo ? .45 : lerp(1.05, .7, this.intesa); s.rem.hide(); this.st.passaggi.push({ t: this.t, volo, d, a: b.passTo }); this.persona(r).prese++; this.ev.push(['passa', r, volo]); if (volo) this.insieme('randa', 'Al volo!'); else this.sente(.03); return; }
    if (O) { this.off = null; return; } if (b.hoist > .02 && b.holder === 'helm') { s.say(T('Prima ammaina: il prodiere ha il gennaker in mano'), 3, 2.4); return; }
    this.off = { r, t: this.t, da: (b.holder === 'helm') === (r === 'timoniere') }; this.ev.push(['offre', r]);
  }
  gennaker(r) {
    if (r !== 'prodiere') return; const s = this.s, b = s.b; if (s.gattoOra) { s.gattoKey(); return; } if (b.mode !== 'sail') return; const su = b.cmd.gen_up || b.hoist > .02;
    if (!su && b.holder === 'crew' && Math.abs(b.TWA) > 75 * D) { this.coda = this.t; if (!this.off || this.off.r !== r) this.randa(r); return; } // per issare servono due mani: prima la randa al timoniere, poi si tira
    s.hoistKey(r); if (Math.abs(this.peso.prodiere.i) > 2) this.peso.prodiere.i = 2 * Math.sign(this.peso.prodiere.i); if (b.cmd.gen_up && !su) this.issaT = this.t;
  }
  // scuffia: si raddrizza quando sono pronti tutti e due
  issa(r) { const b = this.s.b; if (b.wantR || this.pronti[r]) return; this.pronti[r] = this.t || .001; this.ev.push(['pronto', r]); const o = this.pronti[ALTRO[r]]; if (o !== undefined) { this.s.righting(); this.pronti = {}; if (this.t - o <= VOLO) this.insieme('issa', 'Oh, issa!'); } }

  // --- quello che i due fanno insieme ---
  sente(v) { this.intesa = clamp(this.intesa + v, 0, 1); this.mossa = { v, t: this.t }; } // intesa: cresce con le manovre riuscite, e chi ne ha si passa la scotta piu' in fretta
  insieme(tipo, txt = 'Insieme!') { this.sente(txt === 'Perfetti!' ? .16 : .10); this.st.insieme++; this.lampo = { txt: T(txt), t: this.t, tipo }; this.ev.push(['insieme', tipo]); }
  step(dt, ev) {
    const s = this.s, b = s.b; this.t += dt; this.n++; for (const e of ev) this.evento(e); if (this.off && this.t - this.off.t > OFFERTA) { const a = ALTRO[this.off.r]; if (this.off.da) { this.persona(a).vuoti++; this.sente(-.04); } this.off = null; } if (this.lampo && this.t - this.lampo.t > 1.6) this.lampo = null;
    if (this.coda !== null && b.holder === 'helm' && b.passT <= 0) { if (this.t - this.coda < 6) { this.coda = null; this.gennaker('prodiere'); } else this.coda = null; }
    if (b.mode !== 'sail') { if (this.vela) { this.vela = false; this.caduta(); } } else if (!this.vela) { if (this.vela === false) { this.siedi(); this.pronti = {}; } this.vela = true; this.w0 = b.windSide; this.hv.length = 0; }
    if (b.mode === 'sail') { this.corpi(dt); this.manovra(dt); this.spinta(dt); } if (this.n % 12 === 0) this.conta(.1);
  }
  evento(e) { if (e[0] === 'hoisted') { if (this.issaT !== undefined) this.st.issate.push(this.t - this.issaT); this.issaT = undefined; } }
  // quando ciascuno attraversa la barca, e se i due si scontrano a meta' strada
  corpi(dt) {
    const b = this.s.b, y = { timoniere: b.helmPos, prodiere: b.crewPos }, v = {}; for (const r of RUOLI) { const q = this.peso[r], l = y[r] > .06 ? 1 : y[r] < -.06 ? -1 : q.lato; v[r] = (y[r] - (q.y ?? y[r])) / dt; q.y = y[r]; if (l !== q.lato) { if (q.lato) q.passa = { t: this.t, a: l }; q.lato = l; } }
    if (b.trap < .02 && this.peso.timoniere.d * this.peso.prodiere.d < 0 && v.timoniere * v.prodiere < -.8 && Math.abs(y.timoniere - y.prodiere) < .13 && Math.abs(y.prodiere) < .5 && this.t - (this.tt ?? -9) > 8) { this.tt = this.t; this.st.testate++; for (const r of RUOLI) { const q = this.peso[r]; q.fermo = .55; q.d = 0; q.i = vicino(this.posti[r], y[r]); } this.lampo = { txt: T('Testata!'), t: this.t, tipo: 'testata' }; this.ev.push(['testata']); }
  }
  // virate e strambate: i due pesi devono passare insieme. Si misura chi e' arrivato dopo e quanti metri sono costate
  manovra(dt) {
    const b = this.s.b, w = b.windSide, su = Math.abs(b.TWA) < 90 * D; if (w !== this.w0) { if (this.M) this.chiudi(); this.w0 = w; const h = this.hv, rif = h.length > 20 ? h.slice(0, -22) : h, m = rif.length ? rif.reduce((a, x) => a + x, 0) / rif.length : 0; this.M = { tipo: su ? 'virata' : 'strambata', t: 0, t0: this.t, w, rif: Math.max(.4, m), min: 99, persi: h.slice(-22).reduce((a, x) => a + (m - x) * .1, 0) }; }
    const M = this.M; if (!M) return; M.t += dt; M.min = Math.min(M.min, b.speedKn); M.persi += (M.rif - this.vmg()) * dt; const p = r => { const q = this.peso[r].passa; return q && q.a === w && q.t > M.t0 - 4 ? q.t - M.t0 : null; }, h = p('timoniere'), c = p('prodiere');
    if (!M.detta && h !== null && c !== null) { M.detta = true; M.h = h; M.c = c; const d = Math.abs(h - c), chi = h > c ? 'timoniere' : 'prodiere'; M.d = d; for (const r of RUOLI) this.persona(r).manovre++; if (d <= INSIEME && M.t < 6) { M.insieme = true; this.insieme(M.tipo, d <= PERFETTI ? 'Perfetti!' : 'Insieme!'); } else { this.persona(chi).ritardo += d; M.chi = chi; if (d > 1) this.sente(-.05); this.ev.push(['tardi', chi, d]); this.tardi = { chi, d, t: this.t }; } }
    if (M.t > 9) this.chiudi();
  }
  vmg() { const b = this.s.b, v = b.vmg * KN; return Math.abs(b.TWA) < 90 * D ? v : -v; }
  chiudi() { const M = this.M; this.M = null; if (!M.detta) { const q = this.peso, w = M.w; for (const r of RUOLI) if ((q[r].lato || w) !== w) { this.persona(r).manovre++; this.persona(r).ritardo += 3; M.chi = r; } } M.persi = Math.max(0, M.persi); if (M.t > 2.5) this.st.manovre.push(M); }
  // prodiere fuori e randa cazzata nello stesso momento, con la barca che resta piatta
  spinta(dt) {
    const b = this.s.b, f = b.trap; if (f > .05 && !this.Z && (this.fu ?? 0) <= .05) this.Z = { t: 0, m: b.sMain, h: 0 }; this.fu = f; const Z = this.Z; if (!Z) return; Z.t += dt; Z.h = Math.max(Z.h, Math.abs(b.heelLee / D - 3)); if (f < .05 || Z.t > 3.2) { this.Z = null; return; }
    if (f > .85 && b.holder === 'helm' && b.sMain > Z.m + .07 && Z.h < 13 && this.t - (this.zt ?? -99) > 25) { this.zt = this.t; this.Z = null; this.insieme('trapezio'); }
  }
  conta(dt) {
    const s = this.s, b = s.b, S = this.st; if (b.mode !== 'sail') return; const a = Math.abs(b.TWA) / D, h = b.heelLee / D, giro = this.M && this.M.t < 5; S.tim += dt; this.hv.push(this.vmg()); if (this.hv.length > 60) this.hv.shift();
    if (!giro && a > 33) { S.piatta[1] += dt; if (Math.abs(h) < 10) S.piatta[0] += dt; } if (b.hoist > .98 && !giro) { S.gen[1] += dt; if (b.fill.gen > .72 && b.ear < .7) S.gen[0] += dt; } if (b.onPlane) S.plan += dt;
    this.dp = b.dip > .3 || b.cavo || b.uomo.crew ? (this.dp || 0) + dt : 0; if (this.dp > .25 && this.t - (this.dt ?? -99) > 6) { this.dt = this.t; this.persona('prodiere').tuffi++; this.ev.push(['tuffo']); }
  }
  // di chi e' la colpa: la causa la dice la fisica, qui si dice il nome
  caduta() {
    const b = this.s.b, h = b.hist, m = h[Math.max(0, h.length - 9)] || {}, g = Math.sign(b.sb) || 1, id = b.cause?.id || 'altro', scotta = b.holder === 'helm' ? 'timoniere' : 'prodiere', giu = RUOLI.filter(r => (r === 'timoniere' ? m.helm : m.crew) * g > .5);
    const chi = /^(virata-peso|strambata-peso|peso)$/.test(id) ? giu : { strambata: ['timoniere'], 'virata-trapezio': ['prodiere'], virata: [m.main > .45 ? scotta : 'timoniere'], buco: ['prodiere'], 'trapezio-presto': ['prodiere'], 'lasca-fuori': [scotta], sopravvento: ['prodiere'], 'trapezio-sotto': ['prodiere'], 'gennaker-orza': ['timoniere'], 'raffica-gennaker': ['timoniere'], raffica: [m.main > .5 ? scotta : 'prodiere'], 'cazza-presto': [scotta], randa: [scotta], sottovento: ['prodiere'] }[id] || [];
    for (const r of chi) this.persona(r).colpe++; this.st.scuffie.push({ t: this.t, id, chi: chi.map(r => this.chi[r]), ruoli: chi }); this.sente(-.12); this.M = null; this.Z = null; this.off = null; this.coda = null; this.pronti = {};
  }

  // --- pagella: cinque materie, un premio a testa, di chi sono le scuffie. Solo dati: il disegno sta altrove ---
  pagella() {
    if (this.M) this.chiudi(); const S = this.st, min = Math.max(.5, S.tim / 60), fatte = S.manovre.filter(m => m.d !== undefined), tutte = S.manovre.length, ins = S.manovre.filter(m => m.insieme).length, persi = S.manovre.reduce((a, m) => a + m.persi, 0), V = S.manovre.filter(m => m.tipo === 'virata' && m.d !== undefined && m.min > 1 && m.rif > 1.5 && m.t > 6), best = V.reduce((a, m) => (!a || m.persi < a.persi ? m : a), null), vuoti = S.sx.vuoti + S.dx.vuoti, volo = S.passaggi.filter(p => p.volo).length, pct = a => (a[1] > 4 ? a[0] / a[1] : null), pi = pct(S.piatta), ge = pct(S.gen), nS = S.scuffie.length, voto = v => clamp(Math.round(v * 2) / 2, 2, 10), R = [];
    const md = tutte ? fatte.reduce((a, m) => a + Math.min(3, m.d), 0) / tutte + (tutte - fatte.length) / tutte * 3 : 0; R.push(tutte ? ['Virate e strambate', voto(10 - md * 2.6 + (ins === tutte ? .5 : 0)), T('insieme {0} su {1}, persi {2} m', ins, tutte, Math.round(persi))] : ['Virate e strambate', null, T('non pervenute')]);
    const np = S.passaggi.length; R.push(np + vuoti ? ['Passamano', voto(6.5 + 3.5 * (np ? volo / np : 0) - 1.5 * vuoti), vuoti ? T('{0} al volo su {1}, {2} a vuoto', volo, np, vuoti) : T('{0} al volo su {1}', volo, np)] : ['Passamano', null, T('la randa non si è mai mossa')]);
    if (pi !== null) R.push(['Barca piatta', voto(pi * 11 - .5), T('{0}% del tempo', Math.round(pi * 100))]); if (ge !== null) R.push(['Gennaker', voto(ge * 10.5 - (S.issate.length && Math.min(...S.issate) > 5 ? 1 : 0)), S.issate.length ? T('pieno il {0}% del tempo, su in {1} s', Math.round(ge * 100), num(Math.min(...S.issate))) : T('pieno il {0}% del tempo', Math.round(ge * 100))]);
    R.push(['Condotta', voto(10 - 2 * nS - .5 * S.testate), nS + S.testate ? [nS && (nS > 1 ? T('{0} scuffie', nS) : T('una scuffia')), S.testate && (S.testate > 1 ? T('{0} testate', S.testate) : T('una testata'))].filter(Boolean).join(', ') : T('asciutti e senza lividi')]);
    const vv = R.concat([R[R.length - 1]]).map(r => r[1]).filter(v => v !== null), media = vv.reduce((a, v) => a + v, 0) / vv.length, giudizio = media >= 9 ? 'Promossi con lode' : media >= 6.8 ? 'Promossi' : media >= 5.2 ? 'Rimandati a settembre' : 'Bocciati';
    const chi = {}; for (const l of LATI) { const r = this.chi.timoniere === l ? 'timoniere' : 'prodiere'; chi[l] = { ruolo: r, premio: this.premio(r, S[l], S[l === 'sx' ? 'dx' : 'sx'], { min, pi, S }, chi.sx?.premio.id), colpe: S[l].colpe, ritardo: S[l].manovre ? S[l].ritardo / S[l].manovre : null }; }
    return { materie: R.map(([m, v, n]) => ({ nome: T(m), voto: v, nota: n })), media, giudizio: T(giudizio), chi, migliore: best && { n: V.indexOf(best) + 1, persi: Math.round(best.persi), insieme: !!best.insieme }, persi: Math.round(persi) };
  }
  premio(r, q, altro, { min, pi, S }, preso) { // il piu' calzante, non il primo della lista
    const rit = q.manovre ? q.ritardo / q.manovre : 0, L = [], P = (v, t, ...n) => { if (v > 0) L.push([v, t, T(...n)]); }, mm = q.mosse / min, tm = q.timonate / min; P(q.colpe > 1 && q.colpe > altro.colpe ? 2 + q.colpe : 0, 'Ufficio scuffie', '{0} portano la sua firma', q.colpe); P(q.vuoti > 1 ? 1.6 + q.vuoti * .6 : 0, 'Mani di burro', 'la randa arriva, {0} volte guarda altrove', q.vuoti); P(q.manovre > 1 && rit > .8 ? 1.4 + rit * .8 : 0, 'Sempre in ritardo', 'in manovra arriva {0} secondi dopo', num(rit)); P(q.manovre > 2 && rit < .12 ? 2.3 : 0, 'Orologio svizzero', 'in manovra non fa mai aspettare');
    if (r === 'timoniere') { P(tm > 42 ? 1.2 + tm / 60 : 0, 'Tergicristallo', 'colpi di timone al minuto: {0}', Math.round(tm)); P(tm < 16 && min > 1 ? 1.6 : 0, 'Mano ferma', 'colpi di timone al minuto: {0}', Math.round(tm)); P(altro.tuffi > 1 ? 1.6 + altro.tuffi * .5 : 0, 'Lavatrice', 'ha messo a mollo il prodiere {0} volte', altro.tuffi); P(q.mosse < 3 && min > 2 ? 1.3 : 0, 'Zavorra di lusso', 'spostamenti in tutto: {0}', q.mosse); }
    else { P(q.tuffi > 1 ? 1.5 + q.tuffi * .4 : 0, 'Acciuga', '{0} bagni dal trapezio', q.tuffi); P(pi > .86 ? 1.9 : 0, 'Equilibrista', 'barca piatta il {0}% del tempo', Math.round((pi || 0) * 100)); P(mm > 34 ? 1.2 + mm / 60 : 0, 'Tip tap', '{0} passi al minuto', Math.round(mm)); P(mm < 4 && min > 1 ? 1.5 : 0, 'Statua di sale', 'si muove come una bitta'); P(S.issate.length && Math.min(...S.issate) < 3.4 ? 1.7 : 0, 'Drizza d’oro', 'gennaker su in {0} secondi', num(Math.min(...S.issate, 99))); }
    L.sort((a, b) => b[0] - a[0]); const m = L.find(x => x[1] !== preso) || [0, 'Una garanzia', T('niente da segnalare, ed è un complimento')]; return { id: m[1], titolo: T(m[1]), motivo: m[2], scuffie: m[1] === 'Ufficio scuffie' };
  }
}
