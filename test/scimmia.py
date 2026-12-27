# Una scimmia alla tastiera: impostazioni a caso, tasti a caso, tutte le schermate. Non deve mai uscire un errore,
# ne' un testo rotto (undefined, NaN, segnaposto rimasti vuoti), ne' un numero impossibile.
# scimmia.py [partite] [seme] [secondi per partita]   FISSE='{"eq":"due"}' tiene ferme alcune impostazioni
import asyncio, sys, json, os
from playwright.async_api import async_playwright
JS = r"""async ([n, seme, sec, fisse]) => {
 const v = __v, out = [], D = Math.PI / 180; let r = seme >>> 0; const R = () => { r = (r + 0x6D2B79F5) >>> 0; let t = r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, uno = a => a[Math.floor(R() * a.length)], fra = (a, b) => a + (b - a) * R();
 const ev = (t, code, key) => { const e = new KeyboardEvent(t, { code, key, bubbles: true, cancelable: true }); (document.activeElement || document.body).dispatchEvent(e); };
 const K = [...'WASDQEGTXCRVFZHBLNYKJUIOPM'].filter(c => c !== 'I').map(c => ['Key' + c, c.toLowerCase()]).concat([...'12345678'].map(c => ['Digit' + c, c]), [['ArrowLeft', 'ArrowLeft'], ['ArrowRight', 'ArrowRight'], ['ArrowUp', 'ArrowUp'], ['ArrowDown', 'ArrowDown'], ['Space', ' '], ['ShiftLeft', 'Shift'], ['ShiftRight', 'Shift'], ['Semicolon', ';'], ['Quote', "'"], ['Enter', 'Enter'], ['Escape', 'Escape'], ['Comma', ','], ['Period', '.'], ['Slash', '/'], ['BracketLeft', '['], ['Tab', 'Tab']]);
 const spesso = K.filter(k => /Arrow|Key[WASDQE]|Digit/.test(k[0])), visto = new Set(), rotto = /undefined|NaN|\[object|\{\d\}|Infinity|null/;
 const mostra = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
 const testi = () => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t; const B = []; while ((t = w.nextNode())) { const p = t.parentElement; if (!p || /^(SCRIPT|STYLE)$/.test(p.tagName)) continue; if (rotto.test(t.nodeValue)) B.push((p.id || p.closest('[id]')?.id) + ': ' + t.nodeValue.trim().slice(0, 80)); } return B; };
 const dove = new Map(), err = (nome, e, cfg, ult) => { const k = nome + ' ' + String(e.message || e).slice(0, 160); if (dove.has(k)) { dove.get(k).volte++; return; } dove.set(k, { volte: 1, cfg, ult: ult.slice(-6).join(' '), pila: String(e.stack || '').split('\n').slice(1, 4).map(x => x.trim().slice(0, 110)).join(' < ') }); };
 // qualche volta si guarda il replay, con tasti a caso: poi la partita deve essere quella di prima
 const guarda = (cfg, ult) => { if (!v.replay.pronto) return; try { const S = v.S, b = S.b, st = v.state, foto = () => [b.x, b.y, b.psi, b.phi, b.t, S.t].join(), p = foto(); v.replay.apri(st === 'end'); for (let i = 0; i < 6; i++) { const [c, k] = uno([['Space', ' '], ['ArrowLeft', 'ArrowLeft'], ['ArrowRight', 'ArrowRight'], ['KeyV', 'v'], ['KeyV', 'v'], ['KeyG', 'g'], ['Enter', 'Enter']]); ult.push('replay:' + c); ev('keydown', c, k); ev('keyup', c, k); v.render(v.replay.avanza(fra(.01, .1))); } for (const e of testi()) err('testo nel replay', e, cfg, ult); conta.replay = (conta.replay || 0) + 1; ev('keydown', 'Escape', 'Escape'); if (v.state !== st || v.S !== S || foto() !== p) err('replay', new Error('la partita e cambiata: ' + v.state), cfg, ult); } catch (e) { err('replay', e, cfg, ult); try { v.replay.chiudi(); } catch { } } };
 v.hold(true); v.cfg.quality = 'bassa'; v.setQ(); v.cfg.sound = false; let minuti = 0, scuffie = 0, conta = {};
 for (let g = 0; g < n; g++) {
  const c = { eq: R() < .3 ? 'due' : 'solo', mode: uno(['libera', 'libera', 'regata', 'sfide']), role: uno(['timoniere', 'prodiere']), holder: uno(['helm', 'crew']), help: uno(['principiante', 'normale', 'normale', 'esperto']), mate: uno(['principiante', 'buono', 'esperto']), rival: uno(['principiante', 'buono', 'esperto']), ui: uno(['ess', 'det']), aiuto: R() < .7, danni: R() < .8, vis: uno([15, 8, 1, 2, 4, 0]), laps: uno([1, 2]), rivali: uno([1, 3, 5, 10]), len: uno([180, 260]) };
  const m = uno(['brezza', 'medio', 'fresco', 'rafficato', 'burrasca', 'nazare', 'mio', 'mio', 'mio']); c.preset = m; c.wind = m === 'mio' ? { nome: '', mean: Math.round(fra(3, 50)), gust: fra(0, .6), gustFreq: fra(0, 1), lull: fra(0, .5), lullFreq: fra(0, 1), shift: Math.round(fra(0, 15)), waves: fra(0, 1), ...(R() < .6 ? { onda: uno([0, .3, 1, 2, 4, 8, 15, 25, 30]) } : {}), ...(R() < .5 ? { ogni: uno([1, 2, 3, 5, 8, 11, 16, 20]) } : {}) } : null;
  if (!c.wind) delete c.wind; delete v.cfg.auto; if (R() < .4) c.auto = Object.fromEntries(['rud', 'main', 'jib', 'gen', 'out', 'vang', 'cun', 'der', 'peso', 'hoist', 'pass', 'trap'].filter(() => R() < .3).map(k => [k, true])); Object.assign(v.cfg, c, fisse || {}); if (v.cfg.mode === 'sfide') v.cfg.sfide.sel = uno(['partenza', 'slalom', 'strambate', 'velocita', 'burrasca', 'nazare', ...(v.cfg.eq === 'due' ? ['virate', 'giro', 'piatti'] : [])]); if (c.wind) v.cfg.mio = c.wind; else { try { document.querySelector(`#oWind [data-v=${m}]`)?.click(); } catch { } }
  const cfg = JSON.stringify(v.cfg.eq + ' ' + v.cfg.mode + ' ' + v.cfg.role + ' ' + v.cfg.ui + ' ' + v.cfg.help + ' ' + m + ' ' + Math.round(v.cfg.wind.mean) + 'kn tec ' + (v.S?.ai?.tec) + ' onda ' + (v.cfg.wind.onda ?? '-') + '/' + (v.cfg.wind.ogni ?? '-')), ult = [], giu = new Map();
  try { document.getElementById('due-carta') && (document.getElementById('due-carta').hidden = true); v.begin(true); v.hold(true); if (v.cfg.eq === 'due') { v.due.via(); v.hold(true); } } catch (e) { err('partenza', e, cfg, ult); continue; }
  conta[v.cfg.eq + ' ' + v.cfg.ui] = (conta[v.cfg.eq + ' ' + v.cfg.ui] || 0) + 1; let gen = 0;
  const and = uno([0, 45, 90, 115, 135, 150, 172]), furia = uno([.12, .35, .75]); // si parte gia' in andatura, col gennaker se e' il caso: da li' in poi tasti a caso, pochi o tanti
  if (and) { try { const b0 = v.S.b, mira = S => { const b = S.b, e = Math.atan2(Math.sin(Math.abs(b.TWA) - and * D), Math.cos(Math.abs(b.TWA) - and * D)); return { rud: Math.max(-1, Math.min(1, (e * 2.2 - b.r * b.windSide * .9) * b.windSide)), course: 0 }; }; if (!v.S.duo && v.S.role === 'timoniere') { b0.psi += (Math.abs(b0.TWA) - and * D) * b0.windSide; v.step(3, mira); if (and > 105 && b0.mode === 'sail') v.S.hoistKey(); v.step(5, mira); } else { b0.psi += (Math.abs(b0.TWA) - and * D) * b0.windSide; if (and > 105) (v.S.duo ? v.S.duo.azione('prodiere', 'gennaker') : v.S.hoistKey()); } } catch (e) { err('andatura ' + and, e, cfg, ult); } }
  for (let t = 0; t < sec; t += .25) {
   if (R() < furia) { const k = R() < .72 ? uno(spesso) : uno(K); if (!giu.has(k[0])) { try { ev('keydown', ...k); } catch (e) { err('tasto ' + k[0], e, cfg, ult); } giu.set(k[0], t + fra(.05, R() < .2 ? 4 : .9)); ult.push(k[0]); } }
   for (const [k, q] of giu) if (q <= t) { giu.delete(k); try { ev('keyup', k, K.find(x => x[0] === k)[1]); } catch (e) { err('tasto su ' + k, e, cfg, ult); } }
   if (v.state === 'pause') { for (const e of testi()) err('testo in pausa', e, cfg, ult); const cl = [...document.querySelectorAll('#phelp [data-a]')]; if (cl.length && R() < .6) { try { uno(cl).click(); } catch (e) { err('clic in pausa', e, cfg, ult); } } if (R() < .35) guarda(cfg, ult);
    try { v.act('pause'); } catch (e) { err('ripresa', e, cfg, ult); } if (v.state === 'pause') { document.getElementById('presume')?.click(); v.due?.a && 0; } }
   if (v.state === 'end' || v.state === 'menu') break;
   try { v.tick(.25); } catch (e) { err('avanti', e, cfg, ult); try { v.S.step(1 / 120, {}); } catch { } }
   minuti += .25 / 60; const b = v.S.b; if (b.hoist > .9 && !gen++) conta.gennaker = (conta.gennaker || 0) + 1; if (!document.getElementById('las').hidden && gen < 1e5) { gen = 1e6; conta.lasco = (conta.lasco || 0) + 1; } for (const k of ['x', 'y', 'u', 'v', 'phi', 'psi', 'r', 'p', 'sMain', 'sJib', 'z']) if (k in b && !Number.isFinite(b[k])) err('numero', 'b.' + k + ' = ' + b[k], cfg, ult); if (Math.abs(b.speedKn) > 45) err('numero', 'velocità ' + Math.round(b.speedKn), cfg, ult);
   if ((t * 4) % 8 === 0) for (const e of testi()) err('testo', e, cfg, ult);
   if ((t * 4) % 60 === 24) { try { v.render(.016); } catch (e) { err('disegno', e, cfg, ult); } }
  }
  if (R() < .6) { if (v.state === 'play') { try { v.act('pause'); } catch (e) { err('pausa', e, cfg, ult); } } if (v.state === 'pause' || v.state === 'end') guarda(cfg, ult); }
  for (const [k] of giu) ev('keyup', k, K.find(x => x[0] === k)[1]); scuffie += v.S?.stats?.caps || 0; if (v.state === 'play' || v.state === 'pause' || v.state === 'end') { try { v.toMenu(); v.hold(true); } catch (e) { err('menu', e, cfg, ult); } } for (const e of testi()) err('testo nel menu', e, cfg, ult);
  if (g % 4 === 3) await new Promise(q => setTimeout(q));
 }
 return { minuti: Math.round(minuti * 10) / 10, scuffie, conta, errori: [...dove].map(([k, q]) => ({ k, ...q })) };
}"""
async def main():
    n, seme, sec = (int(sys.argv[i]) if len(sys.argv) > i else d for i, d in ((1, 12), (2, 1), (3, 40)))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
        c = await b.new_context(locale=os.environ.get('LINGUA', 'it-IT'), viewport={'width': 480, 'height': 270}); await c.add_init_script('window.__hold=1'); g = await c.new_page(); er = []
        g.on('pageerror', lambda e: er.append('PAGINA ' + str(e)[:500])); g.on('console', lambda m: er.append(m.type + ' ' + m.text[:300]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text and 'ERR_' not in m.text and 'preload' not in m.text else None)
        await g.goto('http://localhost:' + os.environ.get('PORTA', '8125') + '/index.html'); await g.wait_for_function("window.__v&&document.getElementById('load').hidden", timeout=120000)
        g.set_default_timeout(0); r = await g.evaluate(JS, [n, seme, sec, json.loads(os.environ.get('FISSE') or 'null')])
        print(f"{n} partite, {r['minuti']} minuti di gioco, {r['scuffie']} scuffie, {r['conta']}")
        for e in r['errori']: print('NO ', e['volte'], 'volte:', e['k'], '|', e['cfg'], '| ultimi tasti', e['ult'], '|', e['pila'])
        for e in dict.fromkeys(er): print('CONSOLE', e)
        ok = not r['errori'] and not er; print('nessun errore' if ok else 'CI SONO ERRORI'); await b.close(); sys.exit(0 if ok else 1)
asyncio.run(main())
