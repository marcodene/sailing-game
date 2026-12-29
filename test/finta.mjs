// Pagina finta: quel poco del browser che serve per costruire barca e persone vere senza disegnare. Cosi' i movimenti si misurano con node.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const RAD = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), niente = () => { };
const ctx = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : /Gradient$/.test(k) ? () => ({ addColorStop: niente }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : niente), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: ctx }), createElementNS: () => ({ style: {} }) };
globalThis.createImageBitmap ??= async () => ({ width: 4, height: 4, close: niente });
globalThis.fetch = async u => { const f = path.join(RAD, String(u)); return { ok: true, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')), blob: async () => new Blob([fs.readFileSync(f)]) }; };
const THREE = await import('../vendor/three.module.min.js'), { loadCrew } = await import('../js/sailor3d.js'), { loadBoat } = await import('../js/hull3d.js'), { BoatModel } = await import('../js/boat3d.js'), { Session } = await import('../js/session.js'), { Cascade } = await import('../js/water.js'), { SUN } = await import('../js/world.js'), { KN } = await import('../js/wind.js');
await loadCrew(); await loadBoat();
// una barca diversa dal 29er si scarica quando una prova la chiede: await barca('49er')
export const barca = id => loadBoat('data/', id);
export { THREE, SUN, KN, Session };
// una partita con la sua barca in tre dimensioni, che sta sulla stessa acqua del gioco vero (onde lunghe piu' increspature)
export class Scena {
  constructor(o) {
    this.S = new Session({ mode: 'libera', mate: 'esperto', ...o }); const S = this.S, scene = new THREE.Scene(), nz = new THREE.Texture(), f = S.field, U = f.U ?? f.cfg.mean * KN, A = this.A = new Cascade(27, 9, 22, 4711, 4), dx = f.ax ?? 0, dy = f.ay ?? 1, q = [0, 0, 0]; A.wind(.0135 * U);
    this.m = new BoatModel(scene, { num: '1', noise: nz, barca: S.b.scheda.id }); this.corte = (x, y, t) => { const a = x * dy - y * dx, c = x * dx + y * dy; A.punto(a, c, t, q); return A.punto(a - 1.15 * q[0], c - 1.15 * q[1], t, q)[2]; }; const w = { h: 0, sx: 0, sy: 0 }; this.pelo = (x, y, t = S.b.t) => S.waves.at(x, y, t, w).h + this.corte(x, y, t); this.m.water = (x, y) => this.pelo(x, y); this.m.corte = this.corte; this.m.reset();
  }
  // chi prova comanda lui: f(cmd, b) scrive dopo che il computer ha deciso e prima che la barca si muova. Cosi' la scena non cambia quando il computer impara a navigare meglio
  comanda(f) { const A = this.S.ai, passo = A.step.bind(A), b = this.S.b; A.step = dt => { passo(dt); f(b.cmd, b); }; return this; }
  // un fotogramma di dt secondi: tanti passi di fisica quanti ne entrano, come fa il ciclo del gioco
  passo(dt, inp) { const S = this.S; this.acc = (this.acc || 0) + dt; let n = 0; while (this.acc >= 1 / 120 - 1e-9 && n++ < 14) { S.step(1 / 120, typeof inp === 'function' ? inp(S) : inp || {}); this.acc -= 1 / 120; } this.ev = S.ev.splice(0); this.m.update(S.b, dt, SUN); return n; }
}
