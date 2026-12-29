// I comandi, una volta sola, sull'acqua: un gesto per volta, e il prossimo arriva quando l'hai fatto. Niente spiegazioni di vela. Si salta quando si vuole e si rifa' dalla pausa.
// Ogni passo: la frase, i gesti da cui escono i tasti giusti (js/ui.js, js/duoui.js), e quando e' fatto. Il computer prepara la barca: chi impara fa solo il gesto
import { DEG as D } from './physics.js';
const tenuto = (c, k, on) => (c.st[k] = (c.st[k] || 0) + (on ? c.dt : 0)), due = (c, a, b) => { const x = tenuto(c, 'a', a), y = tenuto(c, 'b', b); return x > .25 && y > .25; };
const timone = { txt: 'Gira la barca, da una parte e dall’altra', gesti: ['sin', 'des'], fatto: c => due(c, c.i.rud < 0 || c.i.rudAbs < -.25, c.i.rud > 0 || c.i.rudAbs > .25) };
const randa = { txt: 'Tira e molla la randa', gesti: ['cazza', 'lasca'], fatto: c => due(c, c.i.sheet > 0 || c.i.sheetD > 0, c.i.sheet < 0 || c.i.sheetD < 0), dopo: c => c.rendi('main') };
const poggia = { txt: 'Poggia: il vento deve venire da dietro', gesti: ['poggia'], fatto: c => c.a > 112 };
const issa = { txt: 'Issa il gennaker', gesti: ['issa'], fatto: c => c.b.hoist > .95 };
const pesi = { txt: 'Pesi a poppa: si parte in planata', gesti: ['poppa'], tocco: false, fatto: c => c.b.onPlane && c.b.aft > .4 || tenuto(c, 'p', c.b.aft > .75) > 2.5 };
const fuori = { txt: 'Tieni premuto: fuori, fino al trapezio', gesti: ['fuori'], fatto: c => c.b.trap > .6 }, dentro = { txt: 'E adesso dentro', gesti: ['dentro'], fatto: c => c.b.trapPhase === 'in' && c.b.trap < .05 && Math.abs(c.b.crewY) < .8, dopo: c => c.rendi('crewY') };
const scottaG = { txt: 'Adesso tiri e molli il gennaker', gesti: ['cazza', 'lasca'], fatto: c => due(c, c.i.sheet > 0 || c.i.sheetD > 0, c.i.sheet < 0 || c.i.sheetD < 0), dopo: c => c.rendi('gen') };
export const LEZIONI = {
  timoniere: [timone, randa, { txt: 'Manda il prodiere al trapezio', gesti: ['trapezio'], fatto: c => tenuto(c, 't', c.b.trapPhase === 'out' && c.b.trap > .12) > .9 || tenuto(c, 'u', c.s.ai.trapCall === true) > 4 }, poggia, issa, pesi],
  prodiere: [randa, fuori, dentro, { txt: 'Chiedi al timoniere di girare, da una parte e dall’altra', gesti: ['sin', 'des'], fatto: c => tenuto(c, 'a', !!c.i.course) > .25 }, { ...issa, aspetta: c => c.a < 95 && c.b.hoist < .02 && 'Il timoniere poggia…', prima: c => c.s.setAsk(130 * D) }, scottaG, pesi],
  timoniere2: [timone, { txt: 'Sposta il tuo peso, dentro e fuori', gesti: ['dentro', 'fuori'], fatto: c => due(c, c.i.peso < 0, c.i.peso > 0), dopo: c => c.rendi('crewY') }, { txt: 'Il prodiere ti dà la randa: prendila', gesti: ['randa'], fatto: c => c.b.holder === 'helm' && c.b.passT <= 0 }, poggia, { ...randa, dopo: undefined }],
  prodiere2: [{ ...randa, dopo: undefined }, fuori, dentro, { txt: 'Dai la randa al timoniere', gesti: ['randa'], fatto: c => c.b.holder === 'helm' && c.b.passT <= 0 }, { ...issa, aspetta: c => c.a < 85 && c.b.hoist < .02 && 'Aspetta che il timoniere poggi' }, { ...scottaG, dopo: undefined }],
};
export class Lezione {
  constructor(s, ruolo, inDue = false, tocco = false) { this.s = s; this.ruolo = ruolo; this.L = LEZIONI[ruolo + (inDue ? '2' : '')].filter(p => !(tocco && p.tocco === false)); this.k = 0; this.st = {}; this.ok = 0; this.fine = false; this.c = { s, rendi: k => { if (inDue) { if (k === 'crewY') s.duo.peso[ruolo].sua = false; } else if (s.help.auto) { delete s.manual[k]; s.sync(); } } }; this.att = false; } // provato il peso, torna a farlo il computer: altrimenti chi resta seduto a leggere si trova in acqua
  // che cosa mostrare: frase, gesti, a che punto si e'; ok: appena fatto
  get cur() { const p = this.L[this.k]; return this.fine || !p ? null : { txt: this.att || p.txt, gesti: this.att ? [] : p.gesti, k: this.k, n: this.L.length, ok: this.ok > 0 }; }
  step(dt, i) {
    if (this.fine) return; if (this.ok > 0) { const giu = !!i && !!(i.sheet || i.body || i.peso); if ((this.ok -= dt) <= 0) { if (giu && (this.tiene = (this.tiene || 0) + dt) < 2) { this.ok = dt / 2; return; } this.tiene = 0; this.L[this.k].dopo?.(this.c); this.k++; this.st = {}; this.att = false; this.fine = this.k >= this.L.length; } return; } // il comando torna al computer quando chi impara ha lasciato il tasto: ridarglielo prima non serve, lo riprenderebbe
    const p = this.L[this.k], c = this.c, b = c.b = this.s.b; c.i = i || {}; c.st = this.st; c.dt = dt; c.a = Math.abs(b.TWA) / D; if (b.mode !== 'sail') { this.att = false; return; } if (!this.st.via) { this.st.via = 1; p.prima?.(c); } this.att = p.aspetta?.(c) || false; if (!this.att && p.fatto(c)) this.ok = .8;
  }
}
// la prova d'acqua: lago libero, 11 nodi regolari, onda piccola, niente danni
export const ACQUA = { mode: 'libera', luogo: 'garda', help: 'normale', mate: 'esperto', danni: false, consigli: false, seed: 5, wind: { nome: '', mean: 11.5, gust: .04, lull: .04, gustFreq: 0, lullFreq: 0, shift: 2, waves: .15 } };
