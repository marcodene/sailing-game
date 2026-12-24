// Pagina di prova: lobby e regata vista dall'alto. La mia barca la calcolo io con js/physics.js, le altre arrivano dalla rete.
import { Boat, DT, DEG as D } from '../js/physics.js';
import { WindField, Waves, KN } from '../js/wind.js';
import { Computer, Race } from '../js/ai.js';
import { Rete } from './rete.js';
import { scrivi, leggi } from './messaggi.js';
import { Fantasma } from './fantasma.js';
import { contorno, tocca, spinta } from './arbitro.js';
const $ = i => document.getElementById(i), Q = new URLSearchParams(location.search), HZ = +(Q.get('hz') || 15), MODO = Q.get('modo') || 'fisica', AUTO = Q.get('auto') === '1', MISURA = Q.get('misura') === '1', INCROCIO = Q.get('incrocio') === '1';
const base = Q.get('s') || (location.port === '8150' ? 'http://127.0.0.1:8151' : location.origin), R = new Rete(base);
const NO = { codice: 'Codice non trovato: controlla i sei segni.', piena: 'La stanza è piena.', versione: 'Hai una versione diversa del gioco: ricarica la pagina.', bandito: 'Chi ha creato la stanza ti ha escluso.', troppi: 'Troppi tentativi: aspetta un minuto.', pieno: 'Troppe stanze aperte: riprova più tardi.', capo: 'Può farlo solo chi ha creato la stanza.', pronti: 'Manca qualcuno: aspetta che siano tutti pronti.', cacciato: 'Chi ha creato la stanza ti ha escluso.', rete: 'Collegamento perso.', uscito: '', assente: 'Collegamento perso.', doppio: 'Hai aperto il gioco in un’altra scheda.' };
const err = t => { $('err').textContent = NO[t] ?? t ?? ''; };
let G = null; const REG = { mie: [], viste: [], urti: [], miei: [] };

// ---------- lobby ----------
$('nome').value = Q.get('nome') || ''; const crea = async pubblica => { try { err(''); const c = await R.crea({ pubblica, conf: { conto: +(Q.get('conto') || 15), barche: 6, len: 180, vento: { mean: +(Q.get('kn') || 11) } } }); R.entra(c, $('nome').value); } catch (e) { err(e.message in NO ? e.message : 'Il servitore non risponde.'); } };
$('priv').onclick = () => crea(false); $('pubb').onclick = () => crea(true); $('entra').onclick = () => { err(''); R.entra($('icod').value.trim(), $('nome').value); }; $('icod').onkeydown = e => { if (e.key === 'Enter') $('entra').click(); };
$('pronto').onclick = () => { const io = R.S.gente.find(p => p.n === R.io); R.manda({ t: 'pronto', si: !io?.pronto }); }; $('via').onclick = () => R.manda({ t: 'via' }); $('esci').onclick = () => { R.esci(); try { sessionStorage.removeItem('ventinove-rete'); } catch { } fuori(); };
$('copia').onclick = async () => { const u = location.origin + location.pathname + location.search + '#' + R.codice; try { await navigator.clipboard.writeText(u); $('copia').textContent = 'Copiato'; } catch { $('info').textContent = u; } };
const fuori = () => { $('dentro').hidden = true; $('fuori').hidden = false; $('gara').hidden = true; $('lobby').hidden = false; G = null; };
async function elenco() { if ($('fuori').hidden) return; try { const L = await R.elenco(); $('elenco').replaceChildren(...(L.length ? L.map(s => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.textContent = `${s.capo}: ${s.gente} di ${s.posti}, vento ${Math.round(s.vento)} nodi` + (s.stato === 'regata' ? ', in regata' : ''); b.onclick = () => R.entra(s.codice, $('nome').value); li.append(b); return li; }) : [Object.assign(document.createElement('li'), { textContent: 'Nessuna per ora.' })])); } catch { } } setInterval(elenco, 3000); elenco();
R.on('no', m => err(m.perche)).on('fuori', m => { err(m); fuori(); }).on('stanza', S => {
  $('fuori').hidden = true; $('dentro').hidden = false; $('cod').textContent = S.codice; const capo = S.capo === R.io; $('info').textContent = `${S.pubblica ? 'Pubblica' : 'Privata'}, ${S.gente.length} di ${S.conf.barche}. Vento ${Math.round(S.conf.vento.mean)} nodi.`; try { history.replaceState(null, '', '#' + S.codice); } catch { }
  $('gente').replaceChildren(...S.gente.map(p => { const li = document.createElement('li'); li.className = 'r'; const s = document.createElement('span'); s.textContent = `${p.nome}${p.n === R.io ? ' (tu)' : ''}${p.n === S.capo ? ', ha creato la stanza' : p.pronto ? ', pronto' : ''}${p.su ? '' : ', scollegato'}`; li.append(s); if (capo && p.n !== R.io) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Escludi'; b.onclick = () => R.manda({ t: 'caccia', n: p.n }); li.append(b); } return li; }));
  const io = S.gente.find(p => p.n === R.io); $('pronto').hidden = capo; $('pronto').textContent = io?.pronto ? 'Non sono pronto' : 'Sono pronto'; $('pronto').setAttribute('aria-pressed', !!io?.pronto); $('via').hidden = !capo; $('via').disabled = S.gente.some(p => p.su && !p.pronto && p.n !== S.capo);
  if (S.stato === 'regata' && (!G || G.via !== S.via)) parti(S); if (S.stato !== 'regata' && G && !G.fine) { G.fine = true; $('gara').hidden = true; $('lobby').hidden = false; }
}).on('stato', u8 => { if (!G) return; const s = leggi(u8); if (!s) return;
  // se la pagina e' stata ricaricata la mia barca riparte da dove l'aveva vista il servitore
  if (s.n === R.io) { if (s.passo > G.p0 + 60 && !G.ripresa) { G.ripresa = true; const f = new Fantasma(G.campo, G.onde); f.b = G.b; f.applica(s); G.passo = G.inv = s.passo; avviso('Bentornato'); } return; }
   let f = G.altri.get(s.n); if (!f) { G.altri.set(s.n, f = new Fantasma(G.campo, G.onde, MODO, { ritardo: Math.round(((R.rtt || 40) + 1500 / HZ) * .12) })); } const t1 = performance.now(); f.ricevi(s, R.passo()); f.visto = performance.now(); G.msRic += f.visto - t1; })
  .on('urto', u => { if (!G) return; REG.urti.push({ ...u, arrivo: R.passo() }); if (u.a !== R.io && u.b !== R.io) return; const lui = u.a === R.io ? u.b : u.a, p = G.urtati.get(lui); if (p === undefined || Math.abs(p - u.passo) > 60) { spinta(G.b, u, u.a === R.io ? 1 : -1); G.urtati.set(lui, u.passo); } avviso(`Contatto a ${(u.colpo / KN).toFixed(1).replace('.', ',')} nodi`); }) // l'arbitro conferma: qui danni e penalita'; la spinta c'e' gia' stata, se la si era vista
  .on('arrivo', m => avviso(m.n === R.io ? `Arrivato: posto ${m.posto}` : `${R.S.gente.find(p => p.n === m.n)?.nome || ''} è arrivato`)).on('caduta', () => avviso('Collegamento perso, riprovo…')).on('dentro', m => { if (G) { avviso(''); G.ripresa = true; } try { sessionStorage.setItem('ventinove-rete', JSON.stringify({ codice: m.codice, gettone: m.gettone })); } catch { } });
let avT = 0; const avviso = t => { $('avv').textContent = t; avT = performance.now(); };

// ---------- regata ----------
function parti(S) {
  const w = new WindField(S.conf.vento, S.seme), o = new Waves(S.conf.vento, S.seme), race = new Race({ len: S.conf.len, laps: S.conf.laps }), n = R.io, io = S.gente.find(p => p.n === n); let [x, y] = race.pt(-44, 22 - n * 9), lato = 1, u = .8; if (INCROCIO) { lato = n % 2 ? 1 : -1; [x, y] = race.pt(-60, n % 2 ? 24 : -24); u = 2.6; }
  const psi = (180 - lato * (INCROCIO ? 47 : 58)) * D, b = new Boat({ x, y, psi, u }); b.TWA = lato * 58 * D; b.holder = 'crew'; b.cmd.main = b.sMain = INCROCIO ? .7 : 0; b.cmd.jib = b.sJib = INCROCIO ? 1 : .1; const ai = new Computer(b, w, { skill: 'buono', seed: S.seme * 7 + n * 31 + 1, solo: true }); if (INCROCIO) ai.goal = { mode: 'bolina', side: lato, twa: null, hold: false };
  const p0 = Math.floor(-S.conf.conto * 120); G = { via: S.via, campo: w, onde: o, race, b, ai, me: race.entrant(b), altri: new Map(), passo: p0, p0, corro: !!io?.corre, manT: 0, tasti: new Set(), urtati: new Map(), ult: performance.now(), inv: p0, giri: 0, msIo: 0, msLoro: 0, msRic: 0 }; b.t = p0 * DT; $('lobby').hidden = true; $('gara').hidden = false; $('gara').querySelector('canvas').focus?.(); REG.mie.length = REG.viste.length = REG.urti.length = REG.miei.length = 0;
}
addEventListener('keydown', e => { if (G) { G.tasti.add(e.key); if (e.key.startsWith('Arrow')) e.preventDefault(); } }); addEventListener('keyup', e => G?.tasti.delete(e.key));
function avanza(ora) { // la mia barca arriva sempre all'istante comune, anche dopo un rallentamento
  const { b, ai, race, me } = G; let n = 0; while (G.passo < ora && n++ < 1200) {
    if (G.passo % 12 === 0 && !INCROCIO) { const e = race.update(me, G.passo * DT); if (e === 'arrivo') R.manda({ t: 'arrivo', tempo: G.passo * DT }); race.steer(me, ai, G.passo * DT); }
    ai.step(DT); if (!AUTO) { const T = G.tasti; if (T.has('ArrowLeft') || T.has('ArrowRight')) b.cmd.rud = T.has('ArrowRight') ? .5 : -.5; if (T.has('s') || T.has('w')) b.cmd.main = T.has('w') ? 1 : 0; }
    b.step(DT, G.campo, G.onde); if (b.mode === 'capsized' && !b.righting && b.capT > 2) b.startRighting(); b.ev.length = 0; ai.calls.length = 0; G.passo++; if (MISURA) REG.mie.push([G.passo, b.x, b.y, b.psi, b.phi]);
    if (G.passo >= G.inv) { G.inv = Math.max(G.inv + 120 / HZ, G.passo - 120 / HZ); R.manda(scrivi(b, R.io, G.passo)); } }
}
// L'urto lo vedono subito tutti e due, allo stesso passo o quasi: ognuno lo applica alla sua barca e all'ombra dell'altra. Danni e penalita' li decide l'arbitro.
function contatto(n, f, ora) {
  const b = G.b, g = MODO === 'fisica' ? f.b : { ...f.vero(ora), u: f.ult.u, v: f.ult.v }; if (Math.hypot(b.x - g.x, b.y - g.y) > 4.6) return; const u = G.urtati.get(n), c = tocca(contorno(b), contorno(g)); if (!c) return; if (u !== undefined && ora - u < 120) { G.urtati.set(n, Math.max(u, ora - 119)); b.x += c.nx * c.d * .10; b.y += c.ny * c.d * .10; return; }
  const V = k => { const s = Math.sin(k.psi), q = Math.cos(k.psi), h = Math.cos(k.phi); return [k.u * s + k.v * h * q, k.u * q - k.v * h * s]; }, A = V(b), B = V(g), e = { passo: ora, x: c.x, y: c.y, nx: c.nx, ny: c.ny, colpo: Math.max(0, -((A[0] - B[0]) * c.nx + (A[1] - B[1]) * c.ny)), nuovo: true }; e.f = k => spinta(k, e, -1); G.urtati.set(n, ora); if (MISURA) REG.miei.push([ora, n, e.colpo]); spinta(b, e, 1); f.urta(e); R.manda({ t: 'tocco', n, passo: ora });
}
const cv = $('c'), cx = cv.getContext('2d');
function disegna(ora, dt) {
  const w = cv.width = innerWidth, h = cv.height = innerHeight, { b, race } = G, z = Math.min(w, h) / 90, X = (x, y) => [w / 2 - (x - b.x) * z, h / 2 + (y - b.y) * z]; cx.lineWidth = 2; // il vento viene dall'alto
  const barca = (p, col, nome, boom, morta) => { cx.globalAlpha = morta ? .35 : 1; cx.fillStyle = col; cx.beginPath(); contorno(p).forEach(([x, y], i) => cx[i ? 'lineTo' : 'moveTo'](...X(x, y))); cx.closePath(); cx.fill(); const s = Math.sin(p.psi), c = Math.cos(p.psi), mx = p.x + .55 * s, my = p.y + .55 * c, a = p.psi + Math.PI + boom; cx.strokeStyle = '#fff'; cx.beginPath(); cx.moveTo(...X(mx, my)); cx.lineTo(...X(mx + 2.3 * Math.sin(a), my + 2.3 * Math.cos(a))); cx.stroke(); cx.fillStyle = '#fff'; cx.font = '600 14px system-ui'; const [q, r] = X(p.x, p.y); cx.fillText(nome, q + 12, r - 12); cx.globalAlpha = 1; };
  for (const [q, c] of [[race.windMark, '#ff6a3d'], [race.leeMark, '#ff6a3d'], [race.pin, '#ffd34d'], [race.com, '#ffd34d']]) { cx.fillStyle = c; cx.beginPath(); cx.arc(...X(...q), 5, 0, 7); cx.fill(); } cx.strokeStyle = '#ffffff88'; cx.beginPath(); cx.moveTo(...X(...race.pin)); cx.lineTo(...X(...race.com)); cx.stroke();
  for (const [n, f] of G.altri) { const p = f.mostra(ora, dt), io = R.S.gente.find(q => q.n === n), muta = performance.now() - f.visto > 3000; if (MISURA) REG.viste.push([ora, n, p.x, p.y, p.psi, p.phi]); barca(p, '#ffd34d', io?.nome || '?', p.boom, muta); if (!muta && G.corro) contatto(n, f, ora); }
  if (G.corro) barca(b, '#eafffb', 'tu', b.boom); const s = ora * DT, mm = Math.abs(s); $('hud').textContent = `${s < 0 ? '−' : ''}${Math.floor(mm / 60)}:${String(Math.floor(mm % 60)).padStart(2, '0')}  ${b.speedKn.toFixed(1).replace('.', ',')} nodi\nping ${Math.round(R.rtt || 0)} ms  barche ${G.altri.size + 1}`; if (performance.now() - avT > 3500) $('avv').textContent = '';
}
function giro(t) { requestAnimationFrame(giro); if (!G || G.fine) return; const ora = R.passo(); if (ora === null) return; const dt = Math.min(.25, (t - G.ult) / 1000); G.ult = t; const t1 = performance.now(); if (G.corro) avanza(ora); const t2 = performance.now(); for (const f of G.altri.values()) f.vero(ora); const t3 = performance.now(); disegna(ora, dt); G.giri++; G.msIo += t2 - t1; G.msLoro += t3 - t2; } requestAnimationFrame(giro);
if (location.hash.length > 5) { const c = location.hash.slice(1); $('icod').value = c; let k = null; try { k = JSON.parse(sessionStorage.getItem('ventinove-rete')); } catch { } if (k && k.codice === c) R.entra(c, $('nome').value, k.gettone); } // stessa scheda ricaricata: si rientra da soli
window.__p = { R, REG, get G() { return G; }, conti: () => ({ ...R.conta, rtt: R.rtt, off: R.off, orologio: performance.timeOrigin, ora: R.passo(), giri: G?.giri, msIo: G?.msIo, msLoro: G?.msLoro, msRic: G?.msRic }) };
