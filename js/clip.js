// Il video da condividere. Si sceglie il pezzo sulla linea del tempo, poi si disegna un'immagine alla volta a passo fisso, senza fretta: esce sempre fluido, anche da un computer lento. Le immagini passano dal codificatore del browser (H.264), i suoni sono quelli del gioco rifatti sull'orologio del video (audio.js), e mp4.js mette tutto in un file.
// Dove il codificatore non c'e' si registra dal vivo, alla velocita' che viene. Niente esce da questa pagina se non lo decide chi guarda.
import { mp4, campione } from './mp4.js';
import { T } from './lingua.js';
import { clamp } from './wind.js';
const LUNGO = 45, CORTO = 2, HZ = 48000; // secondi di partita, al massimo e al minimo
const respiro = () => new Promise(f => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); f(); }; c.port2.postMessage(0); }); // lascia passare un clic; non rallenta quando la pagina non si vede, come farebbe setTimeout
const vivo = () => !!window.MediaRecorder && !!HTMLCanvasElement.prototype.captureStream;

async function codec(w, h, fps) { // il primo che questo computer accetta, dal migliore
  if (!window.VideoEncoder) return null; const bitrate = fps > 40 ? 18e6 : 12e6;
  for (const [c, f] of [['avc1.64002a', fps], ['avc1.4d002a', fps], ['avc1.42002a', fps], ['avc1.640028', 30], ['avc1.42e028', 30]]) for (const x of [{ latencyMode: 'quality' }, {}]) { const q = { codec: c, width: w, height: h, framerate: Math.min(f, fps), bitrate, avc: { format: 'avc' }, ...x }; try { if ((await VideoEncoder.isConfigSupported(q)).supported) return q; } catch { } } return null;
}
// dal suono finito ai pezzi per il file: AAC dove si puo', altrimenti Opus; null se il browser non ne fa nessuno dei due
async function comprimi(buf) {
  if (!window.AudioEncoder) return null; const n = buf.length, L = [0, 1].map(i => buf.getChannelData(Math.min(i, buf.numberOfChannels - 1))); let m = 0; for (const d of L) for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); const k = Math.min(4, .82 / (m || 1)), sf = HZ * .12;
  for (const [codec, bitrate] of [['mp4a.40.2', 192000], ['opus', 160000]]) try {
    const c = { codec, sampleRate: HZ, numberOfChannels: 2, bitrate }; if (!(await AudioEncoder.isConfigSupported(c)).supported) continue; const S = []; let D = null, male = null; const e = new AudioEncoder({ output: (q, i) => { D ||= i?.decoderConfig; S.push(campione(q, codec === 'opus' ? .02 : 1024 / HZ)); }, error: x => { male = x; } }); e.configure(c);
    for (let p = 0; p < n; p += 4800) { const l = Math.min(4800, n - p), d = new Float32Array(l * 2); for (let j = 0; j < 2; j++) for (let i = 0; i < l; i++) d[j * l + i] = L[j][p + i] * k * Math.min(1, (p + i) / sf, (n - p - i) / sf); const a = new AudioData({ format: 'f32-planar', sampleRate: HZ, numberOfFrames: l, numberOfChannels: 2, timestamp: Math.round(p / HZ * 1e6), data: d }); e.encode(a); a.close(); }
    await e.flush(); e.close(); if (male || !S.length) continue; return { canali: 2, hz: HZ, bitrate, opus: codec === 'opus', descr: D?.description, S };
  } catch { } return null;
}

export class Clip {
  constructor(P) { this.P = P; this.fase = null; this.verticale = false; addEventListener('resize', () => { if (this.fase === 'scegli' || this.fase === 'fatto') this.misura(); }); }
  // dentro Claude i file si salvano solo da li': se non si puo', il pulsante non c'e'
  puo() { return this.si ||= (async () => { if (!window.VideoEncoder && !vivo()) return false; if (!window.claude?.use) return true; try { this.claude = await window.claude.use('downloads'); } catch { this.claude = null; } return !!this.claude; })(); } // si chiede una volta, all'avvio
  get R() { return this.P.R; }
  get lati() { const k = this.scala || 1, l = [1920 * k, 1080 * k]; return this.verticale ? l.reverse() : l; } // scala, fps, passo e provaVivo: solo per le prove

  // ---------- scegliere il pezzo ----------
  apri() {
    const P = this.P; if (this.fase) return; this.fase = 'scegli'; this.file = null; const [p, d] = P.regia.pezzo(P.t), e = P.el, b = (n, t, x) => `<button type="button" data-v="${n}" ${x || ''}>${t}</button>`; this.vel0 = P.vel;
    this.e = document.createElement('span'); this.e.className = 'b'; e.querySelector('.a').after(this.e); this.scritte = () => { const f = this.fase; this.e.innerHTML = f === 'scegli' ? b('forma', T(this.verticale ? 'Verticale' : 'Orizzontale'), `class="${this.verticale ? 'su' : ''}"`) + b('fai', T(this.guasto ? 'Riprova' : 'Salva'), 'class="pri"') : f === 'fa' ? b('annulla', T('Annulla')) : b('scarica', T('Scarica') + (this.muto ? ` (${T('senza suono')})` : ''), 'class="pri"') + (this.condividibile ? b('condividi', T('Condividi')) : ''); e.dataset.fase = f; };
    this.e.addEventListener('click', q => { const n = q.target.closest('[data-v]')?.dataset.v; if (!n) return; ({ forma: () => { this.verticale = !this.verticale; this.guasto = false; this.misura(); P.salta(P.t); this.scritte(); }, fai: () => this.fai(), annulla: () => { this.basta = true; }, scarica: () => this.scarica(), condividi: () => this.condividi() })[n]?.(); P.mostra(); });
    this.capi = [0, 1].map(i => { const h = document.createElement('em'); h.dataset.q = i; h.setAttribute('role', 'slider'); h.setAttribute('aria-label', T(i ? 'Fine del video' : 'Inizio del video')); P.linea.append(h); let id = null; h.addEventListener('pointerdown', q => { if (this.fase !== 'scegli') return; q.stopPropagation(); q.preventDefault(); id = q.pointerId; h.setPointerCapture(id); this.tira = i; P.corre = false; }); h.addEventListener('pointermove', q => { if (q.pointerId !== id) return; const r = P.linea.getBoundingClientRect(), [a, z] = P.tV; this.sposta(i, a + (z - a) * clamp((q.clientX - r.left) / r.width, 0, 1)); }); const via = q => { if (q.pointerId !== id) return; id = null; this.tira = undefined; P.corre = true; P.salta(i ? Math.max(P.giro[0], P.giro[1] - 2.5) : P.giro[0]); }; h.addEventListener('pointerup', via); h.addEventListener('pointercancel', via); return h; });
    { const m = Math.max(12, (d - p) * .9); P.tV = [Math.max(P.dal, p - m), Math.min(P.al, d + m)]; } P.giro = [p, d]; this.misura(); this.scritte(); P.disegnaSegni(); this.segna(); P.corre = true; P.salta(p);
  }
  sposta(i, t) { const g = this.P.giro; if (i) g[1] = clamp(t, g[0] + CORTO, Math.min(this.P.al, g[0] + LUNGO)); else g[0] = clamp(t, Math.max(this.P.dal, g[1] - LUNGO), g[1] - CORTO); this.segna(); this.P.salta(g[i] - (i ? .02 : 0), true); }
  segna() { const P = this.P, [a, z] = P.tV, x = P.giro.map(t => (t - a) / (z - a || 1)); this.capi.forEach((h, i) => { h.style.left = (x[i] * 100).toFixed(2) + '%'; }); P.linea.style.setProperty('--p', x[0].toFixed(4)); P.linea.style.setProperty('--d', x[1].toFixed(4)); }
  // sullo schermo l'immagine ha gia' la forma del video, con le bande nere attorno
  misura(video) { const G = this.P.G, v = this.verticale; if (video) { const [w, h] = this.lati; G.misura({ w, h, pr: 1 }); return; } const r = v ? 9 / 16 : 16 / 9, w = Math.min(innerWidth, innerHeight * r); G.misura({ w: Math.round(w), h: Math.round(w / r) }); }
  chiudi(via) { const P = this.P; if (!this.fase) return; if (this.fase === 'fa') { this.basta = true; if (!via) return; } this.fase = null; this.guasto = false; this.e.remove(); this.capi.forEach(h => h.remove()); P.giro = null; P.tV = [P.dal, P.al]; delete P.el.dataset.fase; P.vel = this.vel0; P.G.misura(null); P.disegnaSegni(); P.stato(); }

  // ---------- farlo ----------
  async fai() {
    if (this.fase !== 'scegli') return; const P = this.P, G = P.G, [p, d] = P.giro, sono = this.R.S; this.fase = 'fa'; this.basta = this.guasto = false; this.muto = false; this.scritte(); P.corre = false; P.video = true; P.suona = true; const q0 = G.touch ? null : G.qualita(['alta', true]); let blob = null;
    try { this.t0 = performance.now(); blob = window.VideoEncoder && !this.provaVivo ? await this.aPezzi(p, d) : null; if (!blob && !this.basta && vivo()) blob = await this.dalVivo(p, d); if (blob) this.tempo = (performance.now() - this.t0) / 1000; } catch (e) { console.error(e); }
    if (this.R.S !== sono || !P.attivo) { P.video = false; if (q0) G.qualita(q0); G.misura(null); return; } // nel frattempo e' cominciata un'altra partita
    if (q0) G.qualita(q0); P.video = false; P.suona = false; G.snd.lento = 1; this.progresso(null);
    if (blob) { const m = P.regia.momenti.find(m => m.t > p && m.t < d && m.peso >= Math.max(...P.regia.momenti.filter(q => q.t > p && q.t < d).map(q => q.peso))), n = m ? this.P.titolo(m.tipo).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : ''; this.file = new File([blob], `${P.R.classe}-${n || 'video'}.${/mp4/.test(blob.type) ? 'mp4' : 'webm'}`, { type: blob.type.split(';')[0] }); this.fase = 'fatto'; try { this.condividibile = !this.claude && !!navigator.canShare?.({ files: [this.file] }); } catch { this.condividibile = false; } } else { this.fase = 'scegli'; this.guasto = !this.basta; }
    this.misura(); this.scritte(); P.corre = true; P.salta(p); P.mostra(); if (this.fase === 'fatto' && !this.claude && !G.touch) this.scarica();
  }
  progresso(x) { const l = this.P.linea; if (x === null) { l.style.removeProperty('--f'); return; } l.style.setProperty('--f', x.toFixed(4)); l.setAttribute('aria-valuetext', Math.round(x * 100) + '%'); }
  // un'immagine alla volta, col codificatore
  async aPezzi(p, d) {
    const P = this.P, G = P.G, [w, h] = this.lati, tela = G.R.domElement; let fps = 60, q = await codec(w, h, fps); if (!q) return null; if (q.framerate < 60) fps = 30;
    this.misura(true); await respiro(); P.salta(p); { const t = performance.now(); for (let i = 0; i < 4; i++) { G.render(1e-4); const f = new VideoFrame(tela, { timestamp: 0 }); f.close(); } const uno = (performance.now() - t) / 4000; if (fps === 60 && uno * 60 * this.lunghezza(p, d) > 150) { fps = 30; q = await codec(w, h, 30) || q; } } if (this.fps) fps = this.fps;
    const lung = this.lunghezza(p, d), S = []; let D = null, male = null; const e = new VideoEncoder({ output: (c, m) => { if (m?.decoderConfig) D = m.decoderConfig; S.push(campione(c, 1 / fps)); }, error: x => { male = x; } }); e.configure(q);
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, off = O && window.AudioEncoder ? new O(2, Math.ceil((lung + .1) * HZ), HZ) : null, rimetti = off ? G.snd.altrove(off) : null; let t = p, n = 0, ul = performance.now(), suono = null;
    try {
      while (t < d - 1e-4 && !this.basta && !male) {
        const r = P.ritmo(t), dt = Math.min(r / fps, d - t); if (off) { G.snd.quando = n / fps; G.snd.lento = r; } P.dtv = 1 / fps; P.passa(t + dt); G.render(dt); t += dt; const f = new VideoFrame(tela, { timestamp: Math.round(n * 1e6 / fps), duration: Math.round(1e6 / fps) }); e.encode(f, { keyFrame: n % (fps * 2) === 0 }); f.close(); n++;
        while (e.encodeQueueSize > 5 && !male) await respiro(); if (performance.now() - ul > 24) { this.progresso((t - p) / (d - p) * .97); if (P.vera?.flotta.rete) { P.vera.flotta.corri({}, performance.now()); P.vera.ev.length = 0; } await respiro(); if (this.passo) await this.passo(n); ul = performance.now(); if (!P.attivo) this.basta = true; } }
    } finally { rimetti?.(); }
    if (male) throw male; if (this.basta) { e.close(); return null; } await e.flush(); e.close(); if (off) { suono = await comprimi(await off.startRendering()); } this.muto = !suono; this.immagini = n; this.progresso(1); if (!S.length || !D?.description) return null; return mp4({ w, h, avcC: D.description, colore: D.colorSpace, S }, suono);
  }
  lunghezza(p, d) { let s = 0; for (let t = p; t < d; t += .02) s += Math.min(.02, d - t) / this.P.ritmo(t); return s; }
  // senza codificatore: si registra quello che si vede e si sente, una volta sola, in tempo reale
  async dalVivo(p, d) {
    const P = this.P, G = P.G; { const [w, h] = this.lati; G.misura({ w: w * 2 / 3, h: h * 2 / 3, pr: 1 }); } const tipo = ['video/mp4;codecs=avc1.64002a,mp4a.40.2', 'video/mp4;codecs=avc1.64002a,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)); if (!tipo) return null; const s = G.R.domElement.captureStream(60), snd = G.snd; let uscita = null; if (snd.c?.createMediaStreamDestination && snd.on) { uscita = snd.c.createMediaStreamDestination(); snd.sub.connect(uscita); s.addTrack(uscita.stream.getAudioTracks()[0]); } this.muto = !uscita;
    const pz = [], m = new MediaRecorder(s, { mimeType: tipo, videoBitsPerSecond: 12e6 }), fine = new Promise(f => { m.onstop = f; }); m.ondataavailable = q => { if (q.data.size) pz.push(q.data); }; P.salta(p); G.render(1e-4); m.start(); let t = p, ul = performance.now(); while (t < d - 1e-4 && !this.basta && P.attivo) { await new Promise(f => requestAnimationFrame(f)); const o = performance.now(), r = P.ritmo(t), dt = Math.min((o - ul) / 1000 * r, .1, d - t); ul = o; if (dt <= 0) continue; snd.lento = r; P.passa(t + dt); G.render(dt); t += dt; this.progresso((t - p) / (d - p)); }
    m.stop(); await fine; if (uscita) snd.sub.disconnect(uscita); s.getTracks().forEach(q => q.stop()); return this.basta || !pz.length ? null : new Blob(pz, { type: tipo });
  }

  // ---------- portarlo via ----------
  async scarica() {
    const f = this.file; if (!f) return; if (this.claude) { try { await this.claude.save({ filename: f.name, data: f }); } catch (e) { if (e?.code !== 'declined') console.warn('salvataggio: ' + (e?.code || e)); } return; }
    const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  async condividi() { try { await navigator.share({ files: [this.file] }); } catch { } } // chi chiude la scheda di condivisione non ha sbagliato niente
}
