// Il gioco con le stanze su un computer solo: per provare, per giocare in una rete di casa, o di riserva. Le regole sono le stesse di Cloudflare (js/rete/stanza.js).
//   npm run locale                      http://127.0.0.1:8080
//   HOST=0.0.0.0 PORTA=8080 npm run locale     anche dagli altri computer di casa
//   MEMORIA=stanze.json npm run locale         le stanze si ritrovano anche se il programma si ferma e riparte
//   OGGI=2026-12-30 npm run locale             come se fosse quel giorno: serve alle prove, perche' la regata del giorno ha ogni giorno un vento diverso
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { WebSocketServer } from 'ws';
import { Worker } from 'node:worker_threads'; import { Stanza, Porto, nomePulito } from '../js/rete/stanza.js'; import { Giornata, TIENI } from './giornata.js';
import { MIME, segna, ELENCO } from './costruisci.mjs';
const RADICE = path.resolve(import.meta.dirname, '..'), PORTA = +(process.env.PORTA || 8080), CHI = process.env.HOST || '127.0.0.1', MEMORIA = process.env.MEMORIA;
const SCARTO = process.env.OGGI ? Date.parse(process.env.OGGI + 'T12:00Z') - Date.now() : 0, ora = () => Date.now() + SCARTO, caso = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296, porto = new Porto({ ora, caso }), stanze = new Map(), CONTI = { entrati: 0, usciti: 0, byte: 0 };

// quello che le stanze mettono da parte (Stanza.serbo) finisce in un file, al piu' cinque volte al secondo; il file si cambia tutto insieme, cosi' non resta mai a meta'
let tM = null; const scrivi = () => { clearTimeout(tM); tM = null; try { fs.writeFileSync(MEMORIA + '~', JSON.stringify([...stanze.values()].map(S => S.serbo()))); fs.renameSync(MEMORIA + '~', MEMORIA); } catch (e) { console.error('MEMORIA: ' + e.message); } }, metti = () => { if (MEMORIA) tM ??= setTimeout(scrivi, 200); };
function apri(codice, pubblica, conf, serbo) {
  const fili = new Map(), S = new Stanza({ codice, pubblica, conf, ora, caso, avvisa: r => porto.aggiorna(r), salva: metti,
    manda: (n, d) => { const w = fili.get(n); if (w?.readyState !== 1) return; const x = d instanceof Uint8Array ? d : JSON.stringify(d); CONTI.usciti++; CONTI.byte += x.length; w.send(x); },
    chiudi: (n, m) => { const w = fili.get(n); fili.delete(n); if (w) { w.n = -1; w.close(4000, m); } } }); S.fili = fili; if (serbo) { S.riprendi(serbo); porto.vive.set(codice, { ...S.riassunto(), visto: ora() }); } stanze.set(codice, S); return S;
}
if (MEMORIA) { let L = []; try { L = JSON.parse(fs.readFileSync(MEMORIA, 'utf8')); } catch { } for (const s of L) apri(s.codice, s.pubblica, s.conf, s); for (const q of ['SIGTERM', 'SIGINT']) process.on(q, () => { scrivi(); process.exit(0); }); }
setInterval(() => { for (const [c, S] of stanze) { const t = S.prossimo(); if (t && ora() >= t - 1000 && S.tic()) { stanze.delete(c); porto.togli(c); metti(); } } }, 1000).unref();

// La regata del giorno. GIORNI=cartella: classifiche e fantasmi restano su disco, altrimenti in memoria. Rifare una regata prende qualche secondo di calcolo: lo fa un altro filo, cosi' le stanze non si fermano
const G = await import('../js/giorno.js'), DOVE = process.env.GIORNI, giorni = new Map(), attese = new Map(); let filo = null, nP = 0;
const rifai = p => new Promise((si, no) => { if (!filo) { filo = new Worker(new URL('./rifai.mjs', import.meta.url)); filo.unref(); filo.on('message', ({ id, r, e }) => { const a = attese.get(id); attese.delete(id); e ? a?.no(new Error(e)) : a?.si(r); }); filo.on('error', e => { filo = null; for (const a of attese.values()) a.no(e); attese.clear(); }); } const id = ++nP; attese.set(id, { si, no }); filo.postMessage({ id, p }); });
const giornata = g => { for (const k of giorni.keys()) if (ora() - Date.parse(k) > TIENI + 864e5) giorni.delete(k); let S = giorni.get(g); if (!S) { const M = new Map(), f = k => path.join(DOVE, `${g}.${k.replace(':', '.')}`); giorni.set(g, S = new Giornata({ G, giorno: g, ora, rifai, nome: nomePulito, leggi: async k => { if (!DOVE) return M.get(k); try { const d = fs.readFileSync(f(k)); return k === 'classifica' ? JSON.parse(d) : new Uint8Array(d); } catch { return undefined; } }, metti: async (k, v) => { if (!DOVE) M.set(k, k === 'classifica' ? structuredClone(v) : v); else { fs.mkdirSync(DOVE, { recursive: true }); fs.writeFileSync(f(k), k === 'classifica' ? JSON.stringify(v) : v); } } }).sveglia()); } return S; };
async function delGiorno([, d, c, id], q, r, ip, J) {
  const g = d === 'oggi' ? G.giornoDi(ora()) : d, segno = q.headers['x-segno']; if (!(Math.abs(Date.parse(g + 'T12:00:00Z') - ora()) < 40 * 3600e3)) return J({ no: 'ieri' }, 404); const S = await giornata(g); let nome = ''; try { nome = decodeURIComponent(q.headers['x-nome'] || ''); } catch { } if (id === 'nome') return q.method === 'POST' ? J(await S.chiama(c, segno, nome)) : J({ no: 'niente' }, 404); if (id) { const n = await S.nastro(c, id); return n ? r.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'private, max-age=86400' }).end(n) : J({ no: 'niente' }, 404); } if (q.method !== 'POST') return J(await S.vedi(c, segno));
  const L = []; let n = 0; for await (const x of q) { n += x.length; if (n > 2e6) { r.setHeader('connection', 'close'); return J({ no: 'rotto' }, 413); } L.push(x); } J(await S.arriva({ ip, segno, nome, u: new Uint8Array(Buffer.concat(L)) }));
}

const srv = http.createServer((q, r) => {
  const U = new URL(q.url, 'http://x'), ip = q.socket.remoteAddress, J = (d, s = 200) => r.writeHead(s, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(d));
  if (U.pathname === '/api/elenco') return J(porto.elenco()); if (U.pathname === '/api/conti') return J({ ...CONTI, stanze: [...stanze.values()].map(S => ({ ...S.riassunto(), uso: S.uso, scartati: S.arb?.no })) });
  if (U.pathname === '/api/crea' && q.method === 'POST') { let t = ''; q.on('data', d => { t += d; if (t.length > 4000) q.destroy(); }); q.on('end', () => { let m = {}; try { m = JSON.parse(t) || {}; } catch { } const c = porto.crea(ip); if (c.no) return J(c, 429); apri(c.codice, !!m.pubblica, m.conf); J(c); }); return; }
  const dg = U.pathname.match(/^\/api\/giorno\/(oggi|\d{4}-\d\d-\d\d)\/(timoniere|prodiere|due)(?:\/([\w-]{1,40}))?$/); if (dg) { delGiorno(dg, q, r, ip, J).catch(e => { console.error(e); if (!r.headersSent) J({ no: 'guasto' }, 500); }); return; }
  let u; try { u = decodeURIComponent(U.pathname); } catch { return r.writeHead(400).end(); } if (u.endsWith('/')) u += 'index.html'; if (!ELENCO.test(u.slice(1))) return r.writeHead(404).end('non c’è'); // solo quello che andrebbe in linea
  fs.readFile(path.join(RADICE, path.normalize(u)), (e, d) => { if (e) return r.writeHead(404).end('non c’è'); r.writeHead(200, { 'content-type': MIME[u.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' }).end(u === '/index.html' ? segna(d.toString()) : d); });
});
const wss = new WebSocketServer({ server: srv, maxPayload: 8000, perMessageDeflate: false }); srv.listen(PORTA, CHI, () => console.log(`http://${CHI}:${PORTA}/`));
wss.on('connection', (w, q) => {
  q.socket.setNoDelay(true); const U = new URL(q.url, 'http://x'), c = porto.cerca(decodeURIComponent(U.pathname.replace('/api/stanza/', '')), q.socket.remoteAddress), S = c.codice && stanze.get(c.codice), via = p => { w.send(JSON.stringify({ t: 'no', perche: p })); w.close(4001, p); }; w.n = -1; w.on('error', () => { }); if (!S) return via(c.no || 'codice');
  const scade = setTimeout(() => w.close(4002, 'muto'), 5000);
  w.on('message', (d, bin) => {
    CONTI.entrati++; if (!bin && d.length === 4 && d.toString() === 'ping') return w.send('pong'); if (w.n >= 0 && !S.frena(w.n)) { S.fili.delete(w.n); S.caduta(w.n); w.n = -1; return w.close(4003, 'troppi'); } if (bin) { if (w.n >= 0) S.binario(w.n, new Uint8Array(d)); return; }
    let m; try { m = JSON.parse(d); } catch { return; } if (w.n >= 0) return S.testo(w.n, m); if (m?.t !== 'entra') return; clearTimeout(scade); const n = S.entra(m, n => { w.n = n; S.fili.set(n, w); }); if (typeof n !== 'number') via(n.no); });
  w.on('close', () => { clearTimeout(scade); if (w.n >= 0 && S.fili.get(w.n) === w) { S.fili.delete(w.n); S.caduta(w.n); } });
});
