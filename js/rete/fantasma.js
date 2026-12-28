// La barca di un altro, vista da qui: la stessa fisica del gioco riparte dall'ultimo stato ricevuto e arriva fino ad adesso. Cosi' si vede dov'e' ora, non dov'era quando ha spedito.
// Quando arriva uno stato nuovo la barca non salta: la differenza si scioglie in due decimi di secondo (scarto).
import { DT } from '../physics.js';
import { giro } from './messaggi.js';
import { riceviGente } from '../corpi.js';
import { ricorda } from '../cavo.js';
export const MAX_AVANTI = 90; // passi: oltre tre quarti di secondo senza notizie non va piu' avanti da sola
const CAMPI = ['x', 'y', 'psi', 'phi', 'u', 'v', 'r', 'p', 'boom', 'boomV', 'rud', 'sMain', 'sJib', 'sGen', 'out', 'vang', 'cun', 'der', 'helmY', 'crewY', 'trap', 'trapH', 'trapPhaseH', 'hoist', 'tela', 'aftH', 'aftC', 'plane', 'res', 'push', 'genA', 'genSwap', 'shade', 'holder', 'onPlane', 'genSide', 'trapPhase', 'pumpT', 'heave', 'pitch', 'heaveV', 'pitchV'], FERMI = { tiene: 1, deriva: 1, bordo: 1, dentro: 1, posto: 1 };

// mette nella barca b lo stato s: serve ai fantasmi e a chi ricarica la pagina e riprende la sua
export function metti(b, s, ev) {
  for (const k of CAMPI) b[k] = s[k]; for (let i = 0; i < 3; i++) { b.curl[i] = s.curl[i]; b.gmem[i] = s.gmem[i]; } Object.assign(b.cmd, s.cmd); b.cmd.out = s.out; b.cmd.vang = s.vang; b.cmd.cun = s.cun; b.cmd.der = s.der; b.passT = s.passa ? Math.max(.1, b.passT) : 0; b.passTo = s.passa ? (s.holder === 'helm' ? 'crew' : 'helm') : null; b.t = s.passo * DT;
  if (!s.scuffia && b.mode !== 'sail') { b.mode = 'sail'; b.abH = b.abC = 1; b.mob = null; b.wet = 0; b.gat = null; b.righting = null; b.wantR = false; b.hist.length = 0; }
  else if (s.scuffia) { if (b.mode === 'sail') { b.mode = 'capsized'; b.capSide = Math.sign(s.phi) || 1; b.capT = 0; b.wet = 0; b.righting = null; b.wantR = false; b.cause = null; b.gat = s.gatto ? b.gat || { t: 0, d: 1, y0: b.crewPos, tr0: b.trap } : null; b.overboard(); }
    b.wantR = s.wantR || b.wantR; if (s.gente) for (const [i, k] of [[0, 'helm'], [1, 'crew']]) { const q = b.mob[k], st = s.gente[i]; if (q.st !== st && FERMI[st]) { q.no = (q.no || 0) + 1; if (q.no > 6) { q.st = st; q.t = 0; q.no = 0; } } else q.no = 0; } } // chi e' in acqua si muove da solo; se dopo mezzo secondo e' altrove si segue chi lo porta
  else if (s.gatto && !b.gat) b.gat = { t: 0, d: b.gattoTime(), y0: b.crewPos, tr0: b.trap }; else if (!s.gatto) b.gat = null;
  riceviGente(b, s); b.dn.prendi(s, ev);
}
export class Fantasma {
  constructor(b, campo, onde, passo) { this.b = b; this.campo = campo; this.onde = onde; this.passo = passo; this.ult = null; this.coda = []; this.spinte = []; this.ev = []; this.scarto = { x: 0, y: 0, psi: 0, phi: 0 }; this.tau = .18; this.via = false; this.max = MAX_AVANTI; b.dn.ospite = true; b.cmd.vH = 9; }
  // a: passo di questa pagina. Uno stato del futuro (questa pagina e' in ritardo) aspetta il suo turno
  ricevi(s, a) { if (this.ult && s.passo <= this.ult.passo) return; if (s.passo > a) { if (this.coda.length > 100) this.coda.shift(); this.coda.push(s); return; } this.applica(s, a); }
  applica(s, a) {
    const b = this.b, e = this.scarto, prima = (this.ult ? a - this.ult.passo < 600 : this.salda) ? { x: b.x, y: b.y, psi: b.psi, phi: b.phi } : null; this.ult = s; this.via = s.via; this.spinte = this.spinte.filter(q => q.p > s.passo); metti(b, s, this.ev); if (this.onde?.lungo > 0) b.pendi(this.onde); this.passo = s.passo; this.messo?.(s, a); this.fino(a);
    if (!prima) { e.x = e.y = e.psi = e.phi = 0; return; } e.x += prima.x - b.x; e.y += prima.y - b.y; e.psi = giro(e.psi + prima.psi - b.psi); e.phi = giro(e.phi + prima.phi - b.phi); if (Math.hypot(e.x, e.y) > 8) e.x = e.y = e.psi = e.phi = 0; // rientro dopo un'assenza: si riappare, non si scivola attraverso il lago
  }
  // porta la barca al passo a. Gli stati arrivati in anticipo si applicano ognuno al suo passo, dopo aver portato li' la barca: solo cosi' la differenza e' un errore e non strada fatta
  avanti(a) { while (this.coda.length && this.coda[0].passo <= a) { const s = this.coda.shift(); if (!this.ult || s.passo > this.ult.passo) { this.fino(s.passo); this.applica(s, s.passo); } } this.fino(a); }
  // rifa' anche le spinte degli urti visti da qui e non ancora arrivati nel suo stato
  fino(a) {
    if ((!this.ult && !this.libero) || this.fermo) { this.passo = a; return; } const b = this.b, fine = this.ult ? Math.min(a, this.ult.passo + this.max) : a; while (this.passo < fine) { b.t = this.passo * DT; this.prima?.(this.passo); b.step(DT, this.campo, this.onde); if (this.dopo) { this.dopo(this.passo); if (this.fermo) { this.passo = a; return; } } else b.ev.length = 0; this.passo++; if (b.cavo) ricorda(b.cavo, this.passo); if (b.cavoH) ricorda(b.cavoH, this.passo); for (const q of this.spinte) if (q.p === this.passo) spingi(b, q.d); }
  }
  spinta(d) { this.spinte.push({ p: this.passo, d }); if (this.spinte.length > 400) this.spinte.shift(); }
  // ci sono notizie abbastanza fresche perche' la sua posizione conti?
  fresco(a) { return !!this.ult && Math.abs(this.passo - a) <= 3; }
  sciogli(dt) { const e = this.scarto, k = Math.exp(-dt / this.tau); e.x *= k; e.y *= k; e.psi *= k; e.phi *= k; }
}
const SPINTE = ['x', 'y', 'phi', 'u', 'v', 'r', 'p'];
export const foto = (b, o) => { for (let i = 0; i < 7; i++) o[i] = b[SPINTE[i]]; return o; };
export const differenza = (b, o) => { let m = false; const d = new Float64Array(7); for (let i = 0; i < 7; i++) { d[i] = b[SPINTE[i]] - o[i]; if (d[i]) m = true; } return m ? d : null; };
const spingi = (b, d) => { for (let i = 0; i < 7; i++) b[SPINTE[i]] += d[i]; };
