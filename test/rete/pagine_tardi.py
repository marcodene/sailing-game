# Due pagine: la regata parte a San Francisco mentre una delle due la sta ancora caricando, e finisce prima che abbia finito. Chi arriva tardi resta nella stanza, non da solo in mezzo alla baia; e la regata dopo la corre.
# PORTA=8131 npm run locale, poi: python3 test/rete/pagine_tardi.py [http://127.0.0.1:8131]
import json, sys, time
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8131'; NO = []
def v(n, c, x=''): print(('  ' if c else 'NO  ') + n + ('' if c or x == '' else '  ' + str(x)[:400]), flush=True); c or NO.append(n)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--no-first-run', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows']); er = []
    def apri(nome, url):
        c = br.new_context(viewport={'width': 1000, 'height': 640}, locale='it-IT'); c.add_init_script("window.__hold=true; if (location.protocol !== 'about:' && !localStorage.getItem('ventinove-1')) localStorage.setItem('ventinove-1',JSON.stringify({quality:'bassa',lang:'it',mode:'online',sound:false,nome:%s}))" % json.dumps(nome)); g = c.new_page(); g.on('pageerror', lambda e: er.append(nome + ' ' + str(e)[:300])); g.goto(url); g.wait_for_function("window.__v && __v.state==='menu' && __v.online", timeout=240000); return g
    A = apri('Marco', URL + '/'); A.click('.rcasa .rdue button >> nth=0'); A.wait_for_selector('.rcodice'); B = apri('Luca', URL + '/#' + A.inner_text('.rcodice b')); B.wait_for_selector('.rcodice'); piano = {'si': True}; manda = lambda m: A.evaluate("m=>__v.online.filo.manda(m)", m)
    def ritarda(r):
        if piano['si']: time.sleep(4)
        r.continue_()
    B.route('**/*sanfrancisco*', ritarda); manda({'t': 'conf', 'conf': {'luogo': 'sanfrancisco'}}); time.sleep(.6); manda({'t': 'via', 'forza': 1}); time.sleep(.8); D = B.evaluate("[__v.state, document.getElementById('load').hidden, __v.online.S0.stato]"); v('la regata e’ partita e la pagina sta ancora caricando il luogo', D == ['menu', False, 'regata'], D)
    manda({'t': 'fine'}); piano['si'] = False; B.wait_for_function("document.getElementById('load').hidden", timeout=180000); time.sleep(1.5); D = B.evaluate("[__v.state, !!__v.S?.flotta?.rete, document.querySelector('.rsala').offsetWidth > 0, __v.online.S0.stato]"); v('finito di caricare e’ nella stanza, non in una regata che non c’e’ piu’', D == ['menu', False, True, 'attesa'], D)
    manda({'t': 'via', 'forza': 1})
    try: B.wait_for_function("__v.state==='play' && __v.S.flotta.rete && __v.S.flotta.via===__v.online.S0.via && __v.S.luogo.id==='sanfrancisco'", timeout=120000); ok = True
    except Exception: ok = False
    v('e la regata dopo la corre', ok, B.evaluate("[__v.state, __v.online.S0.stato]")); v('nessun errore nelle pagine', not er, er[:3]); br.close()
print('tutto bene' if not NO else f'{len(NO)} cose da guardare'); sys.exit(1 if NO else 0)
