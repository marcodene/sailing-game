# Tre persone con le mani a caso nella stanza di un torneo: premono i pulsanti che vedono (ruoli, barche, prove, vento, che gioco si fa e quale sfida, pronto, via, togli, esci), ricaricano, chiudono la scheda e la riaprono, mentre le prove si corrono e si chiudono. Niente errori, niente testi rotti, la stessa classifica per tutti, e alla fine il torneo si finisce.
# PORTA=8131 npm run locale, poi: python3 test/rete/scimmie_stanza.py [--url http://127.0.0.1:8131] [--mosse 400] [--seme 1: i dispari cominciano con le regate, i pari con le sfide]
import argparse, collections, json, random, sys, time
from playwright.sync_api import sync_playwright
P = argparse.ArgumentParser(); P.add_argument('--url', default='http://127.0.0.1:8131'); P.add_argument('--mosse', type=int, default=400); P.add_argument('--seme', type=int, default=1); P.add_argument('--dir', default=''); P.add_argument('--tipo', default=''); o = P.parse_args(); o.tipo = o.tipo or ('regata' if o.seme % 2 else 'sfida'); NO = []; R = random.Random(o.seme)
def v(n, c, x=''): print(('  ' if c else 'NO  ') + n + ('' if c or x == '' else '  ' + str(x)[:600]), flush=True); c or NO.append(n)
PREMI = """([r, salta]) => { const vede = e => e.offsetWidth > 0 && !e.disabled && getComputedStyle(e).visibility !== 'hidden', L = [...document.querySelectorAll('#end:not([hidden]) button, .rsala:not([hidden]) button, #due-carta:not([hidden]) button')].filter(vede).filter(b => !(salta && salta.includes(b.dataset.f || b.className)) && !/Rivedi|Apri/.test(b.textContent)); if (!L.length) return null; const b = L[Math.floor(r * L.length)]; const t = b.textContent.trim() || b.title; b.click(); return t; }"""
ARRIVA = """r => { const S = __v.S, F = S?.flotta; if (!F?.rete || F.finita) return 0; if (F.gioco) { const Z = S.sfida; F.corri({}, performance.now()); S.ev.length = 0; if (Z.finita || S.clock < 0 || Math.random() >= r) return 0; const bene = r === 1 || Math.random() < .7; Z.chiudi(bene ? Math.round(Math.random() * 900) / 10 : null, bene ? null : 'Scuffia'); if (S.over) __v.finish(); return 1; } let n = 0; for (const q of [...(F.porto ? [S.io] : []), ...F.mie]) if (!F.arrivi.some(a => a.n === q.id) && !F.ritiri.includes(q.id) && Math.random() < r) { F.filo.manda({ t: Math.random() < .85 ? 'arrivo' : 'ritiro', n: q.id, tempo: Math.round((60 + Math.random() * 60) * 100) / 100 }); n++; } return n; }"""
STATO = """async () => { const { righe } = await import('/js/tabellone.js'), o = __v.online, rotto = /undefined|NaN|\\[object|\\{\\d\\}|Infinity|\\bnull\\b/, guai = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let x; while ((x = w.nextNode())) { const p = x.parentElement; if (p && !/^(SCRIPT|STYLE)$/.test(p.tagName) && rotto.test(x.nodeValue)) guai.push((p.id || p.className || p.tagName) + ': ' + x.nodeValue.trim().slice(0, 80)); }
 const Q = o.Q, sala = document.querySelector('.rsala'), T = [...document.querySelectorAll('#end .tab table, .rsala .tab table')].find(t => t.offsetWidth); if (o.stanza && __v.state === 'menu' && sala.hidden) guai.push('nella stanza ma senza stanza a schermo'); if (o.stanza && o.filo.su) { const S0 = o.S0, io = S0.gente.find(p => p.n === o.filo.io), g = __v.S?.flotta?.rete ? __v.S.flotta : null; if (__v.state === 'play' && g && !g.finita && (S0.stato === 'attesa' || g.via !== S0.via)) guai.push('naviga in una regata che non c’e’ piu’'); if (S0.stato === 'regata' && io?.corre && (!g || g.via !== S0.via)) guai.push('e’ in regata ma la sua pagina no'); if (S0.stato === 'regata' && !io?.corre && __v.state === 'play') guai.push('naviga ma per la stanza e’ fuori'); } let letti = null; if (T && Q) { const R = righe(Q); letti = [...T.tBodies[0].rows].map(r => [r.cells[0].textContent, [...r.querySelectorAll('.chi b')].map(b => b.textContent).join('+'), r.cells[r.cells.length - 1].textContent].join()); const veri = R.map(r => [r.posto, r.nomi.join('+'), String(r.netto).replace('.', ',')].join()); if (JSON.stringify(letti) !== JSON.stringify(veri)) guai.push('la tabella a schermo non e’ quella dei conti: ' + letti + ' | ' + veri); } return { guai, dentro: o.stanza, stato: __v.state, capo: o.S0?.capo === o.filo.io, gara: o.S0?.stato, su: o.filo.su, Q: Q && JSON.stringify(Q), prove: Q?.prove.length ?? null, finito: Q?.finito ?? null, prova: o.S0?.conf.prove, tipo: o.S0?.conf.tipo }; }"""
DOVE = "() => { const o = __v.online, S0 = o.S0, g = __v.S?.flotta?.rete ? __v.S.flotta : null, io = S0?.gente.find(p => p.n === o.filo.io); return JSON.stringify({ stato: __v.state, stanza: S0?.stato, via: S0?.via, tipo: S0?.conf.tipo, io, gara: g && { via: g.via, finita: g.finita, gioco: !!g.gioco, arrivi: g.arrivi?.length, ritiri: g.ritiri }, fine: !document.getElementById('end').hidden, sala: !document.querySelector('.rsala').hidden, menu: !document.getElementById('menu').hidden, prove: o.Q?.prove.length }); }"
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows']); er = []; fatto = collections.Counter(); testi = collections.Counter()
    def pagina(c, nome, url):
        g = c.new_page(); g.on('pageerror', lambda e: er.append(nome + ' ' + str(e)[:400])); g.on('console', lambda m: er.append(nome + ' ' + m.text[:300]) if m.type == 'error' and 'ERR_' not in m.text and 'WebSocket' not in m.text else None); g.goto(url); g.wait_for_function("window.__v && __v.online && document.getElementById('load').hidden", timeout=120000); return g
    def persona(nome, url):
        c = br.new_context(viewport={'width': 900, 'height': 700}, locale='it-IT'); c.add_init_script("window.__hold=true; if (location.protocol !== 'about:' && !localStorage.getItem('ventinove-1')) localStorage.setItem('ventinove-1',JSON.stringify({quality:'bassa',lang:'it',mode:'online',sound:false,nome:%s}))" % json.dumps(nome)); return [c, pagina(c, nome, url), nome]
    G = [persona('Marco', o.url + '/')]; G[0][1].click('.rcasa .rdue button >> nth=0'); G[0][1].wait_for_selector('.rcodice'); cod = G[0][1].inner_text('.rcodice b'); link = o.url + '/#' + cod; G += [persona(n, link) for n in ('Luca', 'Giulia')]; time.sleep(.5); G[0][1].evaluate("__v.online.filo.manda({t:'conf',conf:{conto:3,prove:4,computer:1,tipo:'%s',sfida:'velocita'}})" % o.tipo); guai = collections.Counter(); prove = 0; finiti = 0; diversi = 0; prima = None; attese = 0; t0 = time.time()
    def dentro(x):
        for k in range(3):
            if x[1].evaluate("__v.online.stanza"): return True
            x[1].goto('about:blank'); x[1].goto(link); x[1].wait_for_function("window.__v && __v.online && document.getElementById('load').hidden", timeout=120000); time.sleep(.5)
        return x[1].evaluate("__v.online.stanza")
    storia = []
    for i in range(o.mosse):
        x = R.choice(G); q = R.random(); t = None; prima_di = sum(fatto.values()), dict(fatto)
        try:
            if x[1].evaluate("__v.state === 'play'") and q < .8: fatto['arrivi'] += x[1].evaluate(ARRIVA, R.choice([.5, 1, 1]))
            elif q < .10: x[1].evaluate("__v.online.stanza && __v.online.S0.stato === 'attesa' && __v.online.filo.manda({t:'via',forza:1})"); fatto['via'] += 1
            elif q < .82: t = x[1].evaluate(PREMI, [R.random(), ['esci'] if R.random() < .93 else None]); fatto['premi'] += 1; testi[(t or '-')[:24]] += 1
            elif q < .88: x[1].reload(); x[1].wait_for_function("window.__v && __v.online && document.getElementById('load').hidden", timeout=120000); fatto['ricarica'] += 1
            elif q < .91: x[1].close(); time.sleep(R.choice([.2, 1.5])); x[1] = pagina(x[0], x[2], link); fatto['scheda chiusa e riaperta'] += 1
            elif q < .96: x[1].evaluate("ms => { const f = __v.online.filo; if (!f.ws || f.__muto) return; const apri = f.apri.bind(f); f.__muto = true; f.apri = () => { f.tR = setTimeout(() => f.apri(), 250); }; setTimeout(() => { f.apri = apri; f.__muto = false; }, ms); f.ws.close(); }", R.choice([10, 800, 3000, 9000])); fatto['filo tagliato'] += 1
            else: dentro(x) or None
        except Exception as e: er.append('comando: ' + str(e)[:300])
        storia.append(f'{i} {x[2]} ' + next((k + (' ' + str(t) if k == 'premi' else '') for k in fatto if fatto[k] != prima_di[1].get(k, 0)), '-'))
        time.sleep(.05)
        if i % 8 == 7:
            time.sleep(.35); S = [y[1].evaluate(STATO) for y in G]; t1 = time.time()
            while any(s['guai'] for s in S) and time.time() - t1 < 25: time.sleep(1); S = [y[1].evaluate(STATO) for y in G]; attese += 1 # chi carica un luogo o prepara la staffetta ci mette qualche secondo: e' un guaio solo se resta
            for y, s in zip(G, S):
                if s['guai']: print('  RESTA, mossa', i, y[2], s['guai'], '\n    pagina:', y[1].evaluate(DOVE), '\n    prima:', ' | '.join(storia[-16:]), flush=True)
            for s in S:
                for w in s['guai']: guai[w] += 1
            D = [s for s in S if s['dentro'] and s['su']]
            if len({s['Q'] for s in D}) > 1:
                time.sleep(.6); D = [s for s in (y[1].evaluate(STATO) for y in G) if s['dentro'] and s['su']]; diversi += len({s['Q'] for s in D}) > 1
            k = max([s['prove'] or 0 for s in D] or [0]); prove += k > (prima or 0); prima = k; finiti += any(s['finito'] for s in D)
    # adesso si finisce davvero: tornano tutti, chi comanda fa correre le prove che restano
    for x in G: dentro(x)
    time.sleep(1); ok = False
    for k in range(60):
        S = [y[1].evaluate(STATO) for y in G]; c = next((y for y, s in zip(G, S) if s['dentro'] and s['capo']), None)
        if c is None: time.sleep(1); continue
        s = S[G.index(c)]
        if s['gara'] == 'regata':
            for y in G: y[1].evaluate(ARRIVA, 1)
            time.sleep(4.6 if s['tipo'] == 'sfida' else .4); [y[1].evaluate(ARRIVA, 1) for y in G if s['tipo'] == 'sfida']; time.sleep(.3); c[1].evaluate("__v.online.filo.manda({t:'fine'})") # una sfida comincia dopo quattro secondi
        elif s['finito'] and s['prove']: ok = True; break
        else: c[1].evaluate("__v.online.filo.manda({t:'conf',conf:{tipo:'regata',conto:3,prove:Math.max(2,__v.online.S0.conf.prove)}})"); c[1].evaluate("__v.online.filo.manda({t:'via',forza:1})")
        time.sleep(.6)
    time.sleep(1); S = [y[1].evaluate(STATO) for y in G if y[1].evaluate("__v.online.stanza")]; print(f'  {o.mosse} mosse in {time.time() - t0:.0f} s: {dict(fatto)}; prove corse {prove}; attese {attese}\n  pulsanti: {dict(testi.most_common(40))}'); v('alla fine il torneo si finisce, con la stessa classifica per tutti', ok and len({s['Q'] for s in S}) == 1, S); v('mai due classifiche diverse', diversi == 0, diversi); v('niente testi rotti, e a schermo la classifica dei conti', not guai, guai.most_common(5)); v('nessun errore nelle pagine', not er, er[:5])
    if o.dir: G[0][1].screenshot(path=o.dir + '/scimmie_stanza.jpg', type='jpeg', quality=88, timeout=120000)
    br.close()
print('tutto bene' if not NO else f'{len(NO)} cose da guardare'); sys.exit(1 if NO else 0)
