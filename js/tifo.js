// Il tifo: la gente che guarda, sentita da dove si e'. Registrazioni vere (CREDITS.md), ritagliate da tools/musica/gente.py e messe in fila in data/suoni/gente.mp3. Una folla di qualunque misura nasce da tanti gridi e battimani corti, ognuno con la sua altezza, il suo posto e il suo momento: due volte uguale non suona mai.
// Le voci vengono da dove sta la gente (js/tribuna.js), piu' deboli e piu' cupe da lontano, e le porta il vento: chi sta sopravvento si sente, chi sta sottovento quasi no. Sempre dietro al rumore della barca, tranne quando si taglia l'arrivo.
// Nessuna pagina qui dentro. Passa dalla stessa uscita degli altri suoni (audio.js), cosi' sott'acqua, al rallentatore e nei video si comporta come loro.
import { clamp, smooth } from './wind.js';
import { ritardo } from './musica.js';
// dove comincia ogni ritaglio e quanto dura, in secondi: la riga la scrive gente.py
export const CLIP = { tutto: 68.39769, mani: [[0.05,0.075],[0.175,0.085],[0.31,0.1],[0.46,0.1],[0.61,0.11],[0.77,0.085],[0.905,0.065],[1.02,0.055],[1.125,0.1039],[1.2789,0.1202],[1.4491,0.16]], batti: [[1.6591,3.6],[5.3091,4.2],[9.5591,3.5]], urla: [[13.1091,1.0],[14.1591,1.2092],[15.4183,0.95],[16.4183,1.105],[17.5733,0.965],[18.5883,1.085],[19.7233,0.85],[20.6233,0.845]], coro: [[21.5183,1.16],[22.7283,2.91],[25.6883,3.4],[29.1383,3.2],[32.3883,4.0]], ooh: [[36.4383,3.2],[39.6883,2.8]], risa: [[42.5383,1.41],[43.9983,2.05]], fischi: [[46.0983,0.87],[47.0183,0.7],[47.7683,0.56],[48.3783,0.94]], trombe: [[49.3683,0.77],[50.1883,1.46],[51.6983,2.04]], nave: [[53.7883,2.68]], via: [[56.5183,1.79]], gabbiani: [[58.3583,2.6594],[61.0677,1.95],[63.0677,0.68],[63.7977,1.5]], motore: [[65.3477,3.0]] };
const V0 = .56, R0 = 30, K = 1.55, { min, max, sin, cos, hypot, random: R } = Math; // V0: il volume generale di audio.js; R0: i metri entro cui una voce e' vicina; K: quanto forte grida la gente, misurato contro vento e acqua a dodici nodi (test/orecchio.py)
const uno = L => L[Math.floor(R() * L.length) % L.length], tra = (a, b) => a + (b - a) * R();
// quanto forte arriva, quanto cupo e da che parte. o: chi ascolta { x, y, dx, dy: il verso della sua destra }; w: vento { tws, twd }
export function arriva(x, y, o, w) {
  const ex = x - o.x, ey = y - o.y, d = hypot(ex, ey) || 1, su = (ex * sin(w.twd) + ey * cos(w.twd)) / d, f = clamp(w.tws / 6, .25, 1.3), giu = (1 - su) / 2; // su: 1 se la gente sta proprio sopravvento, -1 sottovento
  return { d, su, g: (R0 / (R0 + d)) ** .8 * 10 ** (-(2 + 15 * smooth(20, 170, d)) * giu * giu * f / 20) * (1 + .12 * max(0, su) * f), f: clamp(15000 / (1 + d / 85) / (1 + 1.3 * giu * giu * f), 700, 16000), s: clamp((ex * o.dx + ey * o.dy) / d, -1, 1) * smooth(4, 30, d) };
}

export class Tifo {
  constructor({ snd, musica = null, leggi = async () => { const r = await fetch('data/suoni/gente.mp3', { priority: 'low' }); if (!r.ok) throw new Error('gente'); return r.arrayBuffer(); } }) { Object.assign(this, { snd, musica, leggi, file: undefined, b: null, usc: new WeakMap(), vivi: [], motori: null, tG: 30 + 40 * R(), nota: 0 }); snd.tromba = v => this.segnale(v); }
  async carica() { if (this.file === undefined) try { this.file = null; this.file = await this.leggi(); } catch { this.file = null; } }
  // si apre una volta sola, quando serve: tredici mega
  apri() { const c = this.snd.c; if (this.b || !this.file || this.apre || !c) return !!this.b; this.apre = true; new Promise((si, no) => { const p = c.decodeAudioData(this.file.slice(0), si, no); p?.then?.(si, no); }).then(b => { this.da = ritardo(b.duration, CLIP.tutto); this.b = b; this.mani = [5, 26].map(n => this.battimani(c, n)); }, () => { this.file = null; }).finally(() => { this.apre = false; }); return false; }
  // un applauso di n persone, sei secondi che girano in cerchio: ognuna batte col suo passo, le sue mani e la sua forza
  battimani(c, n) {
    const sr = this.b.sampleRate, N = Math.round(sr * 6), o = c.createBuffer(1, N, sr), y = o.getChannelData(0), x = this.b.getChannelData(0); for (let p = 0; p < n; p++) {
      const q = Math.round(tra(3.4, 5) * 6), forza = tra(.35, 1) / Math.sqrt(n), k = tra(.82, 1.22), cl = [uno(CLIP.mani), uno(CLIP.mani)], sfasa = R(); for (let j = 0; j < q; j++) { const [a, d] = cl[+(R() < .25)], s0 = (this.da + a) * sr, i0 = Math.floor(((j + sfasa + tra(-.13, .13)) / q) * N + N), v = forza * tra(.6, 1), m = Math.floor(d * sr / k); for (let i = 0; i < m; i++) { const u = s0 + i * k, e = Math.floor(u); y[(i0 + i) % N] += v * (x[e] + (x[e + 1] - x[e]) * (u - e)); } }
    } return o;
  }
  // l'uscita, una per ogni posto dove si suona (le casse, un video): entra dove audio.js mette il suo filtro d'acqua
  uscita() { const s = this.snd, c = s.c; if (!c || !s.sub) return null; let u = this.usc.get(c); if (!u) { u = c.createGain(); u.gain.value = 0; u.connect(s.sub); this.usc.set(c, u); } return u; }

  // ---------- a ogni fotogramma ----------
  // P: la tribuna; t: l'ora della partita; dt: quanto e' passata da prima (zero o meno: un salto, non si sente niente); io: chi ascolta; w: il vento; stato: 'su' si sente, 'fine' il foglio e' aperto e le voci si spengono da sole, null silenzio
  passo(P, t, dt, io, w, stato) {
    const s = this.snd, u = this.uscita(); if (!u || !this.b && stato !== 'su' || !this.apri()) return; const o = s.ora, c = s.c; if (stato !== this.st || c !== this.cU) { this.st = stato; this.cU = c; const g = u.gain; g.cancelScheduledValues?.(o); if (stato === 'fine') g.setTargetAtTime(0, o + 2.6, 1.9); else g.setTargetAtTime(stato && s.on ? V0 : 0, o, .12); } this.io = io; this.w = w;
    if (stato === 'su' && s.on !== this.on) { this.on = s.on; u.gain.setTargetAtTime(s.on ? V0 : 0, o, .1); }
    if (stato && s.on && dt > 0 && dt < 1) { P?.fra(t - dt, t, m => this.momento(P, m, t)); if (stato === 'su') this.uccelli(dt); }
    this.vivi = this.vivi.filter(v => { if (v.c !== c || o > v.fine) return false; const q = v.P ? v.P.dove(v.q, t, v.o ||= {}) : v.o; if (q) this.regola(v, q, o, .08); return true; }); this.motore(P, t, stato === 'su' && s.on, o, c);
  }
  regola(v, q, o, tau) { const a = arriva(q.x, q.y, this.io, this.w); v.g.gain.setTargetAtTime(min(.75, v.k * a.g), o, tau); v.f.frequency.setTargetAtTime(a.f, o, tau); v.p?.pan.setTargetAtTime(a.s * .85, o, tau); return a; }
  // il posto da cui viene una manciata di voci: volume, aria in mezzo, direzione
  banco(P, q, dove, k, dura) { const c = this.snd.c, o = this.snd.ora, v = { c, P, q, o: dove, k, fine: o + dura + .5, g: c.createGain(), f: c.createBiquadFilter(), p: c.createStereoPanner?.() || null }; v.f.type = 'lowpass'; v.f.Q.value = .3; v.g.gain.value = 0; v.f.connect(v.g); if (v.p) { v.g.connect(v.p); v.p.connect(this.uscita()); } else v.g.connect(this.uscita()); this.regola(v, dove, o, .001); this.vivi.push(v); return v; }
  // un ritaglio: genere e numero (o a caso), fra quanto, quanto forte, a che altezza
  voce(v, gen, i, fra, forza, alto = tra(.92, 1.09), lungo = 1e9) { const L = CLIP[gen], [a, d] = L[i ?? Math.floor(R() * L.length)], c = v.c, s = c.createBufferSource(), g = c.createGain(), lento = this.snd.lento < 1 ? this.snd.basso : 1, t = this.snd.ora + max(0, fra), n = min(d, lungo), T = n / alto / lento; s.buffer = this.b; s.playbackRate.value = alto * lento; g.gain.setValueAtTime(forza, t); if (n < d) { g.gain.setValueAtTime(forza, t + T * .8); g.gain.linearRampToValueAtTime(0, t + T); } s.connect(g); g.connect(v.f); s.start(t, this.da + a, n); v.fine = max(v.fine, t + T + .2); return T; }
  // un battimani di n persone lungo sec secondi: entra in fretta, si dirada piano. Sotto un applauso vero (piccolo o grande) preso ogni volta da un altro punto, sopra le mani fatte una per una
  batte(v, n, fra, sec, forza) {
    const c = v.c, t = this.snd.ora + max(0, fra), tanti = n > 11, giro = (b, a, d, q, alto) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopStart = a; s.loopEnd = a + d; s.playbackRate.value = alto; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(q, t + min(.5, sec * .14)); g.gain.setValueAtTime(q, t + sec * .55); g.gain.linearRampToValueAtTime(0, t + sec); s.connect(g); g.connect(v.f); s.start(t, a + R() * d); s.stop(t + sec + .05); };
    const [a, d] = CLIP.batti[tanti ? 2 : +(R() < .5)]; giro(this.b, this.da + a + .05, d - .1, forza * Math.sqrt(n / (tanti ? 26 : 6)) * .8, tra(.94, 1.07)); giro(this.mani[+tanti], 0, 6, forza * Math.sqrt(n / (tanti ? 26 : 5)) * .55, tra(.94, 1.07)); v.fine = max(v.fine, t + sec + .2);
  }

  // ---------- che cosa si sente ----------
  momento(P, m, t) {
    const q = P.gruppi[m.q]; if (!q || !CLIP.coro) return; const o = P.dove(m.q, t), a = arriva(o.x, o.y, this.io, this.w); if (a.g * m.forza < .03) return; const n = q.gente, f = m.forza, tanti = clamp(n / 14, 0, 1), v = this.banco(P, m.q, o, K, 1), riva = q.k === 'riva', piccolo = () => uno(tanti > .6 ? [1, 2, 3] : [0, 1, 1]), C = Math.sqrt(clamp(n / 5, .6, 6)); let fra = 0;
    const coro = (fra, k = 1) => this.voce(v, 'coro', tanti > .9 && R() < .5 ? 4 : piccolo(), fra, .95 * k * f * min(1.9, C), tra(.93, 1.1)), fischio = (fra, k = 1) => this.voce(v, 'fischi', null, fra, .52 * k * f, tra(.9, 1.12)), urla = (fra, k = 1) => this.voce(v, 'urla', null, fra, .36 * k * f, tra(.9, 1.12)), tromba = (fra, i) => this.voce(v, 'trombe', i, fra, .62 * f, tra(.93, 1.07));
    if (m.che === 'onda') { coro(0); this.batte(v, n, .3, tra(2.6, 3.8), .85 * f); if (R() < .5) fischio(tra(.3, 1.6)); if (R() < .4) urla(tra(.2, 1.4)); if (!riva && q.k !== 'vela' && R() < .22) tromba(tra(.6, 1.8), 0); }
    else if (m.che === 'urlo') { const k = R(); if (k < .30) { this.voce(v, 'batti', 1, 0, .8 * f, tra(.95, 1.06), 3.4); } else if (k < .55) { fischio(0, 1.2); this.batte(v, min(n, 4), .5, 2.4, .8 * f); } else if (k < .82) { this.voce(v, 'coro', 0, 0, .8 * f, tra(.9, 1.12)); this.batte(v, min(n, 4), .3, 2.2, .7 * f); if (R() < .4) urla(.9); } else if (q.k === 'motoscafo') tromba(0, 0); else { urla(0, 1.1); this.batte(v, min(n, 5), .4, 2.6, .8 * f); } }
    else if (m.che === 'incita') { coro(0, .85); this.batte(v, n, .2, tra(2.4, 3.6), .8 * f); if (R() < .45) fischio(tra(.2, 1.5)); if (R() < .4) urla(tra(.4, 1.8)); }
    else if (m.che === 'ooh') { this.voce(v, 'ooh', null, 0, .8 * f * min(1.6, C), tra(.93, 1.08)); if (a.d < 80 && R() < .3) this.voce(v, 'risa', null, tra(2, 3), .45 * f); }
    else if (m.che === 'bravi') { this.batte(v, n, 0, tra(3.5, 5), .95 * f); if (R() < .5) coro(.5, .6); if (R() < .4) fischio(tra(.4, 1.8)); }
    else if (m.che === 'festa') { fra = coro(0, 1.1); coro(fra * tra(.6, .8), 1); if (n > 5) coro(fra + tra(1, 2), .8); this.batte(v, n, .2, tra(8, 10.5), 1 * f); for (let i = 0; i < 1 + min(3, n / 8); i++) { fischio(tra(.2, 5)); if (R() < .7) urla(tra(.1, 5.5)); } if (q.k === 'motoscafo' || q.k === 'gommone' && R() < .35) { tromba(tra(.3, 1.2), 0); tromba(tra(2.2, 3.4), 1); } if (q.k === 'vela' && R() < .6) tromba(tra(.8, 2.4), 2); if (riva && n > 18) this.voce(v, 'nave', 0, tra(1, 2.2), .5 * f, tra(.94, 1.02)); }
    else if (m.che === 'arriva') { coro(0, .9); this.batte(v, n, .2, tra(5, 7), .95 * f); if (R() < .6) fischio(tra(.4, 3)); if (R() < .4) urla(tra(.5, 3)); if (q.k === 'motoscafo' && R() < .4) tromba(tra(.6, 2), 0); }
    else if (m.che === 'cortese') { this.batte(v, n, 0, tra(3.8, 5.5), 1.2 * f); if (f > .5 && R() < .35) fischio(tra(1, 2.6), .7); }
    if (a.g * f > .12) this.musica?.sotto(.62, m.che === 'festa' ? 2.6 : 1.4);
  }
  // la tromba dei segnali, dal comitato: si deve sentire sempre. dove: la barca del comitato
  segnale(lungo = 1.15) { const s = this.snd; if (!this.b || !s.on || !CLIP.via) return false; const c = s.c, t = s.ora, [a] = CLIP.via[0], b = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner?.(), l = s.lento < 1 ? s.basso : 1, q = this.comitato, io = this.io, d = q && io ? hypot(q[0] - io.x, q[1] - io.y) : 0, k = 1.25 * (.6 + .4 * 60 / (60 + d)), T = lungo / l; b.buffer = this.b; b.playbackRate.value = .985 * l; g.gain.setValueAtTime(k, t); g.gain.setValueAtTime(k, t + T * .82); g.gain.linearRampToValueAtTime(0, t + T); b.connect(g); if (p) { p.pan.value = d > 5 ? clamp(((q[0] - io.x) * io.dx + (q[1] - io.y) * io.dy) / d, -1, 1) * .6 : 0; g.connect(p); p.connect(s.out); } else g.connect(s.out); b.start(t, this.da + a, lungo + .05); return true; }
  // ogni tanto un gabbiano, da qualche parte
  uccelli(dt) { if ((this.tG -= dt) > 0) return; this.tG = tra(45, 110); if (!CLIP.gabbiani) return; const a = R() * 6.28, d = tra(45, 130), v = this.banco(null, -1, { x: this.io.x + d * sin(a), y: this.io.y + d * cos(a) }, .55, 4); this.voce(v, 'gabbiani', null, 0, tra(.5, 1), tra(.92, 1.06)); }
  // il fuoribordo piu' vicino, quando si muove
  motore(P, t, su, o, c) {
    let k = null, dm = 85, v = 0; if (su && P?.barche && CLIP.motore) for (const q of P.barche) { const z = P.posa(q.id, t, this.oM ||= {}), d = hypot(z.x - this.io.x, z.y - this.io.y) * (z.v > 1 ? 1 : 1.6); if (d < dm) { dm = d; k = q; v = z.v; } }
    let m = this.motori; if (m && (m.c !== c || !su && m.g.gain.value < .001 || !k && o > m.via + 3)) { try { m.s.stop(); } catch { } m = this.motori = null; } if (!k && !m) return; if (!m) { const v = this.banco(null, -1, { x: this.io.x, y: this.io.y }, 0, 1e9); v.fine = -1; const s = c.createBufferSource(), [a, d] = CLIP.motore[0]; s.buffer = this.b; s.loop = true; s.loopStart = this.da + a; s.loopEnd = this.da + a + d; s.connect(v.f); s.start(o, this.da + a); m = this.motori = Object.assign(v, { s, via: o }); }
    if (k) { m.via = o; P.posa(k.id, t, m.o); m.k = .05 + .9 * smooth(1, 7, v); m.s.playbackRate.setTargetAtTime((k.k === 'vela' ? .72 : 1) * (.85 + .13 * min(9, v)), o, .35); this.regola(m, m.o, o, .15); } else { m.g.gain.setTargetAtTime(0, o, .4); }
  }
}
