// Stato di una barca in 64 byte. Quantizzato: 1 mm, 0,01 gradi, 1 mm/s. Nessuna dipendenza dal browser.
// Il tempo e' in passi di fisica (1/120 s) contati dal via: negativi prima della partenza, uguali per tutti.
export const PROTOCOLLO = 1, BYTE = 64, TIPO_STATO = 1;
const PI = Math.PI, FASI = ['in', 'hook', 'out', 'unhook'];
const lim = (v, a, b) => (v < a ? a : v > b ? b : v), i16 = v => lim(Math.round(v), -32767, 32767), i8 = v => lim(Math.round(v), -127, 127), u8 = v => lim(Math.round(v), 0, 255);
const giro = a => { a = (a + PI) % (2 * PI); if (a < 0) a += 2 * PI; return a - PI; };

// b: Boat di js/physics.js; n: posto della barca in regata (0..255); passo: intero
export function scrivi(b, n, passo, buf = new ArrayBuffer(BYTE)) {
  const v = new DataView(buf), c = b.cmd; let o = 0; const B = x => v.setUint8(o++, x & 255), H = x => { v.setInt16(o, x, true); o += 2; }, W = x => { v.setInt32(o, x, true); o += 4; };
  B(TIPO_STATO); B(n); W(passo); W(Math.round(b.x * 1000)); W(Math.round(b.y * 1000)); H(i16(giro(b.psi) * 1e4)); H(i16(giro(b.phi) * 1e4)); H(i16(b.u * 1000)); H(i16(b.v * 1000)); H(i16(b.r * 5000)); H(i16(b.p * 5000)); H(i16(b.boom * 1e4)); H(i16(b.boomV * 1000));
  B(i8(b.rud * 170)); B(u8(b.sMain * 255)); B(u8(b.sJib * 255)); B(u8(b.sGen * 255)); B(u8(b.out * 255)); B(u8(b.vang * 255)); B(i8(b.helmY * 65)); B(i8(b.crewY * 65)); B(u8(b.trap * 255)); B(u8(b.hoist * 255)); B(u8(b.aft * 255)); B(u8(b.plane * 255)); B(u8(b.res * 255)); B(i8(b.push / 10));
  B(u8(b.genA * 160)); B(u8(b.genSwap * 255)); B(u8(b.shade * 255)); for (let i = 0; i < 3; i++) B(u8(b.curl[i] * 255)); for (let i = 0; i < 3; i++) B(u8(b.gmem[i] * 2.5));
  B(i8(c.rud * 170)); B(u8(c.main * 255)); B(u8(c.jib * 255)); B(u8(c.gen * 255)); B(i8(c.helmY * 65)); B(i8(c.crewY * 65)); B(u8(c.trapExt * 255)); B(u8(c.aft * 255)); B(u8(b.pumpT * 255));
  B((b.holder === 'helm' ? 1 : 0) | (b.onPlane ? 2 : 0) | (b.genSide > 0 ? 4 : 0) | (c.gen_up ? 8 : 0) | (c.trap ? 16 : 0) | (FASI.indexOf(b.trapPhase) << 5) | (b.mode === 'sail' ? 0 : 128));
  B((b.passT > 0 ? 1 : 0) | (b.wantR ? 2 : 0) | (c.boomPull > 0 ? 4 : c.boomPull < 0 ? 8 : 0) | (b.gat ? 16 : 0)); if (o !== BYTE) throw new Error('lunghezza ' + o); return buf;
}
export function leggi(buf) {
  const v = buf instanceof DataView ? buf : new DataView(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength); if (v.byteLength !== BYTE || v.getUint8(0) !== TIPO_STATO) return null;
  let o = 1; const B = () => v.getUint8(o++), Bs = () => v.getInt8(o++), H = () => { const x = v.getInt16(o, true); o += 2; return x; }, W = () => { const x = v.getInt32(o, true); o += 4; return x; }, F = () => B() / 255;
  const s = { n: B(), passo: W(), x: W() / 1000, y: W() / 1000, psi: H() / 1e4, phi: H() / 1e4, u: H() / 1000, v: H() / 1000, r: H() / 5000, p: H() / 5000, boom: H() / 1e4, boomV: H() / 1000, rud: Bs() / 170, sMain: F(), sJib: F(), sGen: F(), out: F(), vang: F(), helmY: Bs() / 65, crewY: Bs() / 65, trap: F(), hoist: F(), aft: F(), plane: F(), res: F(), push: Bs() * 10, genA: B() / 160, genSwap: F(), shade: F(), curl: [F(), F(), F()], gmem: [B() / 2.5, B() / 2.5, B() / 2.5] };
  s.cmd = { rud: Bs() / 170, main: F(), jib: F(), gen: F(), helmY: Bs() / 65, crewY: Bs() / 65, trapExt: F(), aft: F() }; s.pumpT = F(); const f = B(), g = B();
  s.holder = f & 1 ? 'helm' : 'crew'; s.onPlane = !!(f & 2); s.genSide = f & 4 ? 1 : -1; s.cmd.gen_up = !!(f & 8); s.cmd.trap = !!(f & 16); s.trapPhase = FASI[(f >> 5) & 3]; s.scuffia = !!(f & 128); s.passa = !!(g & 1); s.wantR = !!(g & 2); s.cmd.boomPull = g & 4 ? 1 : g & 8 ? -1 : 0; s.gatto = !!(g & 16); return s;
}
// il servitore guarda solo questi pochi campi, senza conoscere la fisica
export const testata = v => ({ n: v.getUint8(1), passo: v.getInt32(2, true), x: v.getInt32(6, true) / 1000, y: v.getInt32(10, true) / 1000, psi: v.getInt16(14, true) / 1e4, phi: v.getInt16(16, true) / 1e4, u: v.getInt16(18, true) / 1000, v: v.getInt16(20, true) / 1000 });
// Tutto lo stato in chiaro: serve a chi entra a regata iniziata e a ogni cambio che non sta nei 64 byte (scuffia, persone in acqua)
export const istantanea = b => JSON.parse(JSON.stringify(b, (k, v) => (k === 'ev' || k === 'hist' || k === 'cause' || k === 'tt' || k === 'f' ? undefined : v)));
