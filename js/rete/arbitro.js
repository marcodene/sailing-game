// L'arbitro delle regate in rete: sta nel servitore e guarda le posizioni di tutti. Le due pagine che vedono un urto spingono le barche subito; qui si decide, una volta per tutti, che danni restano e chi paga.
// Le regole non sono qui: precedenze e contorni sono quelli di js/urti.js, i danni quelli di js/danni.js.
import { precedenza, distanza } from '../urti.js';
import { WindField, wrap } from '../wind.js';
import { colPosto } from '../luoghi.js';
import { danniPuliti } from './messaggi.js';
import { scheda } from '../barche/tutte.js';
const DT = 1 / 120, PRIMA = 180, vel = k => { const c = Math.cos(k.phi), s = Math.sin(k.psi), o = Math.cos(k.psi); return [k.u * s + k.v * c * o, k.u * o - k.v * c * s]; };

export class Arbitro {
  // barca: di che classe sono le barche della stanza; luogo, marea: dove si corre, perche' dove l'acqua corre il vento che conta per le mure e' quello sull'acqua, e una barca ferma va via con lei
  constructor({ vento, seme, barca, luogo, marea }) { this.scheda = scheda(barca); this.largo = this.scheda.L / 4.45; this.campo = new WindField(colPosto(vento, luogo, marea), seme); this.barche = new Map(); this.coppie = new Map(); this.w = { tws: 0, twd: 0, g: 0 }; this.no = 0; }
  // s: testata di uno stato. Falso se e' piu' vecchio di quello che si sa gia'
  stato(s) { let q = this.barche.get(s.n); if (!q) this.barche.set(s.n, q = []); if (q.length && s.passo <= q[q.length - 1].passo) return false; q.push(s); if (q.length > 40) q.shift(); return true; }
  togli(n) { this.barche.delete(n); }
  // dove stava la barca n al passo t, partendo dall'ultimo stato di prima: cosi' le velocita' sono quelle con cui e' arrivata
  presso(n, t, largo = 60) { const q = this.barche.get(n); if (!q) return null; let i = q.length - 1; while (i >= 0 && q[i].passo > t) i--; const k = q[i]; if (!k || t - k.passo > largo) return null; let [vx, vy] = vel(k); const h = (t - k.passo) * DT, C = this.campo.corrente; if (C) { C.in(k.x, k.y, k.passo * DT, this.c ||= {}); vx += this.c.cx; vy += this.c.cy; } return { ...k, scheda: this.scheda, x: k.x + vx * h, y: k.y + vy * h, psi: k.psi + k.r * h, vx, vy }; }
  colpa(a, b, t) { // le precedenze guardano com'erano le barche un secondo e mezzo prima dell'urto, quando si poteva ancora evitare
    const L = [a, b].map(n => this.presso(n, t - PRIMA) || this.presso(n, t)); if (!L[0] || !L[1]) return null; for (const k of L) { this.campo.sample(k.x, k.y, k.passo * DT, this.w); k.TWA = wrap(this.w.twd - k.psi); k.windSide = k.TWA >= 0 ? 1 : -1; }
    return precedenza(L[0], L[1], { penA: L[0].pen > 0, penB: L[1].pen > 0 });
  }
  // m: { a, b, p: passo, E: energia, D: [danni di a, danni di b] }, da: chi parla. b negativo: barca comitato. Torna il verdetto, o null se non torna con quello che si sa
  urto(da, m) {
    const a = m.a | 0, b = m.b | 0, t = m.p | 0, A = this.presso(a, t); if (!A) return this.scarta(); const D = [danniPuliti(m.D?.[0]), danniPuliti(m.D?.[1])], E = Math.min(4000, Math.max(0, +m.E || 0));
    if (b < 0) { if (D[0].some(e => e[0] !== 'colpo')) return this.scarta(); this.misura(D, 85 * (Math.hypot(A.vx, A.vy) + 1) ** 2); return { t: 'urto', a, b: -1, p: t, E, D: [D[0], []] }; }
    const B = this.presso(b, t); if (!B || a === b) return this.scarta(); const k = a < b ? a + '-' + b : b + '-' + a; let C = this.coppie.get(k); if (!C) this.coppie.set(k, C = { da: null, fino: -1e9, colpa: -1e9 });
    if (C.da !== da && t - C.fino < 240) return null; // di questo contatto parla gia' l'altra pagina: due versioni farebbero il doppio dei danni
    const alto = D.some(L => L.some(e => e[0] !== 'colpo')), basso = D.some(L => L.some(e => e[0] === 'colpo')); if (Math.hypot(A.x - B.x, A.y - B.y) > (alto && !basso ? 13 : 6.5) * this.largo || (basso && distanza(A, B) > .5 + Math.hypot(A.vx - B.vx, A.vy - B.vy) * .12)) return this.scarta();
    C.da = da; C.fino = t; const vr = Math.hypot(A.vx - B.vx, A.vy - B.vy); this.misura(D, 85 * (vr + 1) ** 2); const v = { t: 'urto', a, b, p: t, E: Math.round(E * 10) / 10, D }; // mai piu' energia di quella che le due barche potevano avere
    if (t - C.colpa > 600 && A.leg !== 'fine' && B.leg !== 'fine') { const p = this.colpa(a, b, t); if (p) { C.colpa = t; v.chi = p.chi; v.id = p.id; v.paga = p.chi > 0 ? a : b; } } return v;
  }
  misura(D, max) { let s = 0; for (const L of D) for (const e of L) if (e[0] === 'colpo') s += e[5]; if (s > max) for (const L of D) for (const e of L) if (e[0] === 'colpo') e[5] = Math.round(e[5] * max / s * 10) / 10; }
  scarta() { this.no++; return null; }
}
