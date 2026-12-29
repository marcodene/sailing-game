// Un orecchio per le prove (test/orecchio.py): la pagina vera suona su un nastro invece che nelle casse, un fotogramma alla volta, e torna il nastro a piste separate. 0-1: vento, acqua e segnali; 2-3: la musica; 4-5: la gente.
import { Musica } from '../js/musica.js'; import { Sound } from '../js/audio.js'; import { Session } from '../js/session.js';
const DT = 1 / 120;
// una regata vera, portata dal computer. prima: secondi passati in silenzio prima che il nastro parta
export const regata = (o = {}, prima = 0) => { const S = new Session({ mode: 'regata', role: 'timoniere', holder: 'crew', help: 'normale', mate: 'esperto', rival: 'buono', len: 180, laps: 1, seed: 7, rivali: 5, wind: { mean: 12, gust: .2, gustFreq: .5, lull: .2, lullFreq: .3, shift: 3 }, ...o }); S.pilota(true); for (let i = 0; i < prima / DT; i++) { S.step(DT, {}); S.ev.length = 0; } return S; };
// sec: lunghezza del nastro; stato(t, S): in che schermata si e'; S: la partita; pezzi: file gia' scaricati, o null per scaricarli
export async function nastro({ sec, sr = 48000, fps = 30, stato, S = null, passi = true, can = 6, cfg = {}, ogni = null }) {
  const c = new OfflineAudioContext(can, Math.round(sec * sr), sr), snd = new Sound(); snd.altrove(c); snd.quando = null; const m = new Musica({ snd, cfg, pagina: null }); await m.carica(); m.nasce(c); if (can > 2) { const s = c.createChannelSplitter(2), u = c.createChannelMerger(can); m.mare.disconnect(); m.mare.connect(s); s.connect(u, 0, 2); s.connect(u, 1, 3); u.connect(c.destination); }
  const diario = [], vede = { c, snd, m, S }; let era = null; const quadro = async t => { const st = stato(t, vede); vede.S?.ev && (vede.S.ev.length = 0); if (vede.S?.step && passi && st === 'play') for (let k = 0; k < Math.round(1 / fps / DT); k++) vede.S.step(DT, {}); if (vede.S?.ev) for (const e of vede.S.ev) if (st === 'play') { snd.event(e); m.sente(e); } snd.update(vede.S?.b, st === 'play'); m.passo(st, vede.S, false); ogni?.(t, vede); await Promise.all(Object.values(m.apre)); if (m.adesso !== era) diario.push([+t.toFixed(3), era = m.adesso]); };
  await quadro(0); for (let i = 1; i < sec * fps; i++) c.suspend(i / fps).then(() => quadro(i / fps)).then(() => c.resume()); const b = await c.startRendering(); return { b, diario, salti: m.salti || 0, vede };
}
// il nastro in sedici bit a meta' volume (cosi' si vede anche quello che passa il tetto), da passare a python
export const impacca = b => { const n = b.length, k = b.numberOfChannels, y = new Int16Array(n * k); for (let j = 0; j < k; j++) { const d = b.getChannelData(j); for (let i = 0; i < n; i++) y[i * k + j] = Math.max(-32767, Math.min(32767, Math.round(d[i] * 16384))); } const u = new Uint8Array(y.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
export const SCENE = {
  menu: { sec: 206, sr: 44100, fps: 20, can: 2, stato: () => 'menu', S: { demo: true, clock: 0, o: {} } }, // due giri di un pezzo, il cambio, l'inizio dell'altro
  via: { sec: 40, stato: () => 'play', S: () => regata() }, // trenta secondi, lo sparo, i primi dieci di regata
  fine: { sec: 42, stato: (t, q) => { if (t < 1) return 'play'; q.m.arrivo(q.S, { posto: 1 }); return 'end'; }, S: () => regata({}, 60) }, // arrivo da primi, poi il foglio
};
export async function scena(n, piu = {}) { const s = { ...SCENE[n], ...piu }; if (typeof s.S === 'function') s.S = s.S(); const r = await nastro(s); return { can: r.b.numberOfChannels, sr: r.b.sampleRate, n: r.b.length, diario: r.diario, salti: r.salti, pcm: impacca(r.b) }; }
