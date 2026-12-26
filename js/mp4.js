// Il contenitore di un video: mette in un file mp4 i pezzi usciti dai codificatori del browser (H.264, e AAC oppure Opus). L'indice sta in testa, cosi' il file parte subito anche mentre si scarica.
// Struttura: ISO/IEC 14496-12 (scatole), 14496-15 (avcC), 14496-14 (esds); Opus: «Encapsulation of Opus in ISO BMFF». Provato con ffprobe (test/clip.py)
const lettere = s => [...s].map(c => c.charCodeAt(0)), u16 = v => [v >>> 8 & 255, v & 255], u32 = v => [v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255];
const unisci = L => { let n = 0; for (const p of L) n += p.length; const u = new Uint8Array(n); n = 0; for (const p of L) { u.set(p, n); n += p.length; } return u; };
const scatola = (nome, ...L) => { const c = unisci(L); return unisci([u32(c.length + 8), lettere(nome), c]); }, piena = (nome, v, f, ...L) => scatola(nome, [v, f >>> 16 & 255, f >>> 8 & 255, f & 255], ...L);
const lista = (nome, V, f) => piena(nome, 0, 0, u32(V.length), unisci(V.map(f))), corse = V => { const O = []; for (const v of V) { const u = O.at(-1); if (u && u[1] === v) u[0]++; else O.push([1, v]); } return O; };
const MATRICE = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32), MS = 1000;
const byte = d => (d ? (ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d)) : null);
const descr = (tipo, d) => { const n = d.length; return [tipo, n >>> 21 & 127 | 128, n >>> 14 & 127 | 128, n >>> 7 & 127 | 128, n & 127, ...d]; };
const COLORI = { primaries: { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 }, transfer: { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13, linear: 8, pq: 16, hlg: 18 }, matrix: { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 } };

function voceVideo(v) {
  const c = v.colore, colr = c && COLORI.primaries[c.primaries] && COLORI.transfer[c.transfer] && c.matrix in COLORI.matrix ? scatola('colr', lettere('nclx'), u16(COLORI.primaries[c.primaries]), u16(COLORI.transfer[c.transfer]), u16(COLORI.matrix[c.matrix]), [c.fullRange ? 128 : 0]) : [];
  return scatola('avc1', new Uint8Array(6), u16(1), new Uint8Array(16), u16(v.w), u16(v.h), u32(0x480000), u32(0x480000), u32(0), u16(1), new Uint8Array(32), u16(24), [255, 255], scatola('avcC', byte(v.avcC)), colr, scatola('pasp', u32(1), u32(1)));
}
function voceAudio(a) {
  const testa = [new Uint8Array(6), u16(1), new Uint8Array(8), u16(a.canali), u16(16), u32(0), u32(a.hz * 65536 >>> 0)], d = byte(a.descr);
  if (a.opus) { const v = d && d.length >= 19 ? new DataView(d.buffer, d.byteOffset) : null; return scatola('Opus', ...testa, scatola('dOps', [0, a.canali], u16(v ? v.getUint16(10, true) : 312), u32(v ? v.getUint32(12, true) : a.hz), u16(0), [0])); }
  const asc = d || [0x11, 0x90]; return scatola('mp4a', ...testa, piena('esds', 0, 0, descr(3, [...u16(1), 0, ...descr(4, [0x40, 0x15, 0, 0, 0, ...u32(a.bitrate), ...u32(a.bitrate), ...descr(5, [...asc])]), ...descr(6, [2])])));
}
// Una pista: S = campioni { u: byte, t: secondi, d: secondi, chiave }. Torna la scatola trak, che ha bisogno di sapere dove stanno i pezzi nel file
function pista(id, P, P0) {
  const S = P.S, sc = P.scala, D = S.map(s => Math.max(1, Math.round(s.d * sc))); let t = 0; const dts = D.map(d => { const q = t; t += d; return q; }), cts = S.map((s, i) => Math.round(s.t * sc) - dts[i]), min = Math.min(0, ...cts), riordina = cts.some(c => c !== cts[0]), dur = Math.round(t / sc * MS), avvio = riordina ? -min : 0;
  const perPezzo = corse(P.pezzi.map(p => p.n)); let k = 1; const stsc = perPezzo.map(([n, v]) => { const q = [k, v]; k += n; return q; });
  const stbl = scatola('stbl', piena('stsd', 0, 0, u32(1), P.voce), lista('stts', corse(D), q => [...u32(q[0]), ...u32(q[1])]), riordina ? lista('ctts', corse(cts.map(c => c - min)), q => [...u32(q[0]), ...u32(q[1])]) : [], P.video ? lista('stss', S.flatMap((s, i) => (s.chiave ? [i + 1] : [])), u32) : [], lista('stsc', stsc, q => [...u32(q[0]), ...u32(q[1]), ...u32(1)]), piena('stsz', 0, 0, u32(0), u32(S.length), unisci(S.map(s => u32(s.u.length)))), lista('stco', P.pezzi, p => u32(P0 + p.o)));
  return { dur, trak: scatola('trak', piena('tkhd', 0, 3, u32(0), u32(0), u32(id), u32(0), u32(dur), new Uint8Array(8), u16(0), u16(P.video ? 0 : 1), u16(P.video ? 0 : 256), u16(0), MATRICE, u32((P.w || 0) * 65536), u32((P.h || 0) * 65536)), avvio ? scatola('edts', piena('elst', 0, 0, u32(1), u32(dur), u32(avvio), u32(0x10000))) : [],
    scatola('mdia', piena('mdhd', 0, 0, u32(0), u32(0), u32(sc), u32(t), u16(0x55c4), u16(0)), piena('hdlr', 0, 0, u32(0), lettere(P.video ? 'vide' : 'soun'), new Uint8Array(12), lettere(P.video ? 'Video' : 'Audio'), [0]), scatola('minf', P.video ? piena('vmhd', 0, 1, new Uint8Array(8)) : piena('smhd', 0, 0, u32(0)), scatola('dinf', piena('dref', 0, 0, u32(1), piena('url ', 0, 1))), stbl))) };
}
// video: { w, h, avcC, colore, S }; audio: { canali, hz, bitrate, opus, descr, S } o null. Torna un Blob
export function mp4(video, audio) {
  const V = { ...video, video: true, scala: 90000, pezzi: [], voce: voceVideo(video) }, A = audio?.S.length ? { ...audio, scala: audio.hz, pezzi: [], voce: voceAudio(audio) } : null, dati = []; let o = 0, a = 0;
  const metti = (P, da, z) => { if (z <= da) return; P.pezzi.push({ o, n: z - da }); for (let i = da; i < z; i++) { dati.push(P.S[i].u); o += P.S[i].u.length; } }; // mezzo secondo di immagini, poi il suono dello stesso mezzo secondo
  for (let i = 0; i < V.S.length;) { let z = i; const t = V.S[i].t + .5; while (z < V.S.length && V.S[z].t < t) z++; z = Math.max(z, i + 1); metti(V, i, z); i = z; if (A) { let y = a; while (y < A.S.length && (A.S[y].t < t || z >= V.S.length)) y++; metti(A, a, y); a = y; } }
  const ftyp = scatola('ftyp', lettere('isom'), u32(512), lettere('isomiso2avc1mp41')), moov = P0 => { const q = pista(1, V, P0), r = A && pista(2, A, P0); return scatola('moov', piena('mvhd', 0, 0, u32(0), u32(0), u32(MS), u32(Math.max(q.dur, r?.dur || 0)), u32(0x10000), u16(256), new Uint8Array(10), MATRICE, new Uint8Array(24), u32(3)), q.trak, r ? r.trak : []); };
  const l = ftyp.length + moov(0).length + 8; return new Blob([ftyp, moov(l), unisci([u32(o + 8), lettere('mdat')]), ...dati], { type: 'video/mp4' });
}
export const campione = (c, d) => { const u = new Uint8Array(c.byteLength); c.copyTo(u); return { u, t: c.timestamp / 1e6, d: (c.duration || 0) / 1e6 || d, chiave: c.type === 'key' }; };
