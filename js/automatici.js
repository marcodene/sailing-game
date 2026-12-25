// I comandi dati al computer dalla pausa. Chi gioca clicca un comando, quello prende il bordo colorato e da li' in poi lo fa il computer: il tasto non risponde piu', finche' non si torna in pausa e si riclicca.
// Non e' l'automatico di sempre (quello che il computer fa finche' non tocchi tu): questo resta finche' non lo togli, anche nelle partite dopo.
import { T } from './lingua.js';
import { DEG as D } from './physics.js';
import { KN } from './wind.js';
const DI_UNO = new Set(['scotta', 'peso', 'aft']); // in due sulla stessa tastiera ognuno ha i suoi
const TOGLIE = { scotta: ['main', 'gen'], peso: ['helmY', 'crewY'], aft: ['aft'], jib: ['jib'], out: ['out'], vang: ['vang'], cun: ['cun'], der: ['der'] }; // le voci di Session.manual che ognuno copre
const SOLO = new Set(['pass', 'trap', 'hoist', 'gatto', 'right', 'farf']); // gesti: li decide il computer solo quando a bordo c'e' una persona sola
// i comandi della pausa: tasti, nome, e la chiave se si possono dare al computer
export const TUTTI = [['A D', 'peso', 'peso'], ['↑ ↓', 'pesi avanti e indietro', 'aft'], ['G', 'passa la randa', 'pass'], ['5 6', 'cunningham', 'cun'], ['7 8', 'deriva su e giù', 'der'], ['R', 'raddrizza', 'right'], ['Spazio', 'in scuffia: passo del gatto', 'gatto'], ['Y', 'in poppa: fiocco a farfalla', 'farf']];
export const RUOLO = { timoniere: [['← →', 'timone'], ['W S', 'randa', 'scotta'], ['1 2', 'tesabase', 'out'], ['3 4', 'vang', 'vang'], ['T', 'trapezio!', 'trap'], ['Spazio', 'gennaker', 'hoist']], prodiere: [['W S', 'scotta in mano', 'scotta'], ['Q E', 'fiocco', 'jib'], ['T', 'trapezio', 'peso'], ['Spazio', 'gennaker', 'hoist'], ['← →', 'chiedi di girare'], ['X', 'vira o stramba']] };
export const nome = (k, r) => { const q = [...(RUOLO[r] || []), ...TUTTI].find(x => x[2] === k && x[1] !== 'trapezio'); return q ? T(q[1]).replace(/^.*?[:：]\s*/, '').replace(/[!！]$/, '') : k; };

export class Automatici {
  constructor(S, scelti) { this.S = S; this.F = { ...scelti }; this.detto = {}; this.tG = this.tH = this.tP = this.tR = this.tF = 0; }
  chiave(k, r) { return this.S.duo && DI_UNO.has(k) ? k + ':' + (r || this.S.role) : k; }
  fisso(k, r) { return !!this.F[this.chiave(k, r)]; }
  puo(k, r) { const S = this.S; return !!k && (S.duo ? !SOLO.has(k) && k !== 'jib' : S.insieme ? !SOLO.has(k) && (DI_UNO.has(k) || (S.role === 'timoniere' ? k === 'out' || k === 'vang' : k === 'jib' || k === 'cun' || k === 'der')) && (!r || r === S.role) : true); }
  // clic in pausa
  cambia(k, r) { const S = this.S, q = this.chiave(k, r), su = !this.F[q], b = S.b, ai = S.ai; if (!this.puo(k, r)) return false; if (su) this.F[q] = true; else delete this.F[q];
    if (k === 'trap') ai.trapCall = su ? null : b.trap > .3 ? true : null; if (!su) { if (S.duo) S.duo.siedi(); for (const m of k === 'scotta' ? [b.hoist > .5 && S.role === 'prodiere' ? 'gen' : S.meHolds ? 'main' : null] : k === 'peso' ? [S.role === 'timoniere' ? 'helmY' : 'crewY'] : k === 'aft' && S.duo ? [] : TOGLIE[k] || []) if (m && !(S.duo && DI_UNO.has(k))) S.touch(m, true); } // ripreso: resta dov'e' finche' non lo muove lui
    S.sync(); return true; }
  // prima di ogni divisione dei comandi: quello che e' del computer non e' di chi gioca
  togli() { const m = this.S.manual; for (const q in this.F) if (!q.includes(':') || !this.S.duo) for (const k of TOGLIE[q.split(':')[0]] || []) delete m[k]; }
  // il tasto di un comando dato al computer: non fa niente, e ogni tanto si dice perche'
  avvisa(k, r = this.S.role) { const S = this.S, q = this.chiave(k, r); if (S.t - (this.detto[q] ?? -9) < 4) return true; this.detto[q] = S.t; const n = nome(k, r); S.msgs = S.msgs.filter(x => x.id !== 'auto'); S.say(T('{0}: in automatico. Si cambia in pausa', n[0].toUpperCase() + n.slice(1)), 5, 2.2, null, 'auto'); return true; }
  filtra(i, r) {
    for (const _ in this.F) { const o = { ...i }, via = (k, ...c) => { if (!this.fisso(k, r)) return; let su = false; for (const x of c) { su ||= !!o[x]; o[x] = x === 'bodyAbs' ? null : 0; } if (su) this.avvisa(k, r); };
      via('scotta', 'sheet', 'sheetD', ...(this.S.duo ? ['jib'] : [])); via('jib', 'jib'); via('peso', 'body', 'bodyAbs'); via('aft', 'fore'); for (const k of ['out', 'vang', 'cun', 'der']) via(k, k); return o; }
    return i;
  }
  // i gesti: quando il computer li farebbe da solo su una barca sua
  passo(dt) {
    const F = this.F, S = this.S, b = S.b, ai = S.ai; if (S.duo || S.insieme || S.auto || S.lez || S.specchio) return;
    if (b.mode === 'capsized') { this.tR = F.right && !b.righting && !b.wantR ? this.tR + dt : 0; if (this.tR > 2) S.righting(); return; } this.tR = 0; if (b.mode !== 'sail') return;
    this.tG = F.gatto && S.gattoOra ? this.tG + dt : 0; if (this.tG > .22) { this.tG = 0; S.gattoKey(); } this.tF = F.farf && S.farfOra ? this.tF + dt : 0; if (this.tF > .5) { this.tF = 0; S.farfKey(); }
    const x = Math.abs(b.TWA) / D, calma = b.passT <= 0 && !b.genBusy && !ai.man && !ai.turning && Math.abs(b.r) < .35, su = b.cmd.gen_up || b.hoist > .02, R = S.o.mode === 'regata', e = S.me, L = S.race.leeMark, giu = Math.hypot(b.x - L[0], b.y - L[1]), boa = R && (e.leg !== 'poppa' || giu < 24 + b.u * 3.6);
    if (F.hoist) { const vuole = su ? !(x < 82 || boa) : x > 112 && x < 158 && b.u > 1.5 && Math.abs(b.heelLee / D) < 14 && !(R && (e.leg !== 'poppa' || giu < 62 + b.u * 3)); this.tH = vuole === su ? 0 : Math.max(0, this.tH + (calma ? dt : -dt * .6)); if (this.tH > (su ? .3 : 1.4)) { this.tH = 0; S.hoistKey(S.role); } }
    if (F.pass) { const c = su ? null : x > 96 ? 'helm' : x > 33 && x < 64 && b.w.tws / KN > 6.5 && b.aftC > -1.05 ? 'crew' : null; this.tP = !c || c === b.holder ? 0 : Math.max(0, this.tP + (calma ? dt : -dt * .6)); if (this.tP > 1.6) { this.tP = 0; S.pass(); } }
  }
}
