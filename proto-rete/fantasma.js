// La barca di un altro giocatore, vista da qui. Tre modi di disegnarla, per confrontarli:
//  'fisica'  la stessa fisica del gioco riparte dall'ultimo stato ricevuto e arriva fino ad adesso (quello consigliato)
//  'rotta'   continua dritta o in curva con le ultime velocita'
//  'attesa'  la si mostra un po' nel passato, in mezzo fra due stati ricevuti
import { Boat, DT } from '../js/physics.js';
const PI = Math.PI, lerp = (a, b, t) => a + (b - a) * t, giro = a => { a = (a + PI) % (2 * PI); if (a < 0) a += 2 * PI; return a - PI; };
export const MAX_AVANTI = 90; // passi: oltre 0,75 s senza notizie la barca non va piu' avanti da sola

export class Fantasma {
  constructor(campo, onde, modo = 'fisica', o = {}) { this.campo = campo; this.onde = onde; this.modo = modo; this.b = new Boat(); this.b.cmd.vH = 9; this.passo = null; this.ult = null; this.coda = []; this.err = { x: 0, y: 0, psi: 0, phi: 0 }; this.tau = o.tau ?? .18; this.ritardo = o.ritardo ?? 12; this.posa = { x: 0, y: 0, psi: 0, phi: 0, boom: 0, passo: 0 }; this.persi = 0; this.passi = 0; this.eventi = []; this.mano = null; } // mano(b, passo): i comandi miei, quando sono il prodiere di questa barca
  // urto previsto da qui: si applica subito e si riapplica se la barca viene ricalcolata da uno stato piu' vecchio dell'urto
  urta(e) { this.eventi.push(e); if (this.modo === 'fisica') e.f(this.b); }
  // ora: passo comune in questo istante; serve a non far vedere il salto della correzione
  ricevi(s, ora) {
    if (this.ult && s.passo <= this.ult.passo) { this.persi++; return false; } const prima = this.passo !== null && { ...this.vero(ora) }; this.ult = s; if (this.eventi.length) this.eventi = this.eventi.filter(e => { e.nuovo = false; return e.passo > s.passo; }); this.coda.push(s); if (this.coda.length > 40) this.coda.shift();
    if (this.modo === 'fisica') { this.applica(s); this.avanza(ora); }
    if (this.modo !== 'attesa' && prima) { const p = this.vero(ora), e = this.err; e.x += prima.x - p.x; e.y += prima.y - p.y; e.psi = giro(e.psi + prima.psi - p.psi); e.phi = giro(e.phi + prima.phi - p.phi); if (Math.hypot(e.x, e.y) > 8) e.x = e.y = e.psi = e.phi = 0; } // salto troppo grande: rientro dopo un'assenza, non si scivola attraverso il lago
    this.passo = s.passo; return true;
  }
  applica(s) {
    const b = this.b; for (const k of ['x', 'y', 'psi', 'phi', 'u', 'v', 'r', 'p', 'boom', 'boomV', 'rud', 'sMain', 'sJib', 'sGen', 'out', 'vang', 'helmY', 'crewY', 'trap', 'hoist', 'aft', 'plane', 'res', 'push', 'genA', 'genSwap', 'shade', 'holder', 'onPlane', 'genSide', 'trapPhase', 'pumpT']) b[k] = s[k];
    for (let i = 0; i < 3; i++) { b.curl[i] = s.curl[i]; b.gmem[i] = s.gmem[i]; } Object.assign(b.cmd, s.cmd); b.cmd.out = s.out; b.cmd.vang = s.vang; b.passT = s.passa ? .5 : 0; b.passTo = s.passa ? (s.holder === 'helm' ? 'crew' : 'helm') : null; b.t = s.passo * DT; b.passoF = s.passo;
    if (!s.scuffia && b.mode !== 'sail') { b.mode = 'sail'; b.abH = b.abC = 1; b.mob = null; b.wet = 0; b.gat = null; } else if (s.scuffia && b.mode === 'sail') { b.mode = 'capsized'; b.capSide = Math.sign(s.phi) || 1; b.capT = 0; b.wet = 0; b.cause = null; b.overboard(); } if (s.scuffia && s.wantR) b.wantR = true;
  }
  avanza(ora) { const b = this.b, fine = Math.min(ora, this.ult ? this.ult.passo + MAX_AVANTI : ora); while (b.passoF < fine) { this.mano?.(b, b.passoF); b.step(DT, this.campo, this.onde); b.ev.length = 0; b.passoF++; this.passi++; for (const e of this.eventi) if (e.passo === b.passoF && !e.nuovo) e.f(b); } }
  vero(ora) { // posa senza correzioni morbide
    const s = this.ult; if (this.modo === 'fisica') { this.avanza(ora); const b = this.b; return { x: b.x, y: b.y, psi: b.psi, phi: b.phi, boom: b.boom }; }
    if (this.modo === 'rotta') { const t = Math.min(ora - s.passo, MAX_AVANTI) * DT, c = Math.cos(s.phi), r = s.r * c, m = s.psi + r * t / 2; return { x: s.x + (s.u * Math.sin(m) + s.v * c * Math.cos(m)) * t, y: s.y + (s.u * Math.cos(m) - s.v * c * Math.sin(m)) * t, psi: giro(s.psi + r * t), phi: s.phi + s.p * t * Math.exp(-t * 3), boom: s.boom }; }
    const q = this.coda, z = ora - this.ritardo; let i = q.length - 1; while (i > 0 && q[i - 1].passo > z) i--; const b = q[i], a = q[Math.max(0, i - 1)]; if (z >= b.passo || a === b) { const t = Math.min(z - b.passo, 30) * DT, c = Math.cos(b.phi); return { x: b.x + (b.u * Math.sin(b.psi) + b.v * c * Math.cos(b.psi)) * t, y: b.y + (b.u * Math.cos(b.psi) - b.v * c * Math.sin(b.psi)) * t, psi: b.psi, phi: b.phi, boom: b.boom }; }
    const h = (b.passo - a.passo) * DT, t = Math.max(0, (z - a.passo) / (b.passo - a.passo)), H = (p0, v0, p1, v1) => { const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p0 + (t3 - 2 * t2 + t) * h * v0 + (3 * t2 - 2 * t3) * p1 + (t3 - t2) * h * v1; }, vx = k => k.u * Math.sin(k.psi) + k.v * Math.cos(k.phi) * Math.cos(k.psi), vy = k => k.u * Math.cos(k.psi) - k.v * Math.cos(k.phi) * Math.sin(k.psi);
    return { x: H(a.x, vx(a), b.x, vx(b)), y: H(a.y, vy(a), b.y, vy(b)), psi: giro(a.psi + giro(b.psi - a.psi) * t), phi: lerp(a.phi, b.phi, t), boom: lerp(a.boom, b.boom, t) };
  }
  // posa da disegnare; dt: secondi dall'ultimo disegno
  mostra(ora, dt) { const v = this.vero(ora), e = this.err, k = Math.exp(-dt / this.tau), p = this.posa; e.x *= k; e.y *= k; e.psi *= k; e.phi *= k; p.x = v.x + e.x; p.y = v.y + e.y; p.psi = giro(v.psi + e.psi); p.phi = giro(v.phi + e.phi); p.boom = v.boom; p.passo = ora; return p; }
}
