// provvisoria
import { clamp } from './wind.js';
export const CAMERE = [['regia', 'Regia']];
export class Regia {
  constructor(G, R, P) { this.G = G; this.R = R; this.modo = 'regia'; this.momenti = []; this.bagna = false; this.x = 0; }
  inizio() { return Math.max(this.R.da, this.R.a - 8); }
  taglio() { } fissa() { } ritmo() { return 1; } scegli() { }
  camera(t, dt, b) { const cam = this.G.cam, a = b.psi + Math.PI - b.windSide * .34 + this.x, r = 12; cam.fov = 50; cam.updateProjectionMatrix(); cam.position.set(b.x + Math.sin(a) * r, b.heave + 3, -(b.y + Math.cos(a) * r)); cam.up.set(0, 1, 0); cam.lookAt(b.x, b.heave + 1.7, -b.y); }
}
