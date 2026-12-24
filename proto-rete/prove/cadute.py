# Collegamento che cade, pagina ricaricata a meta' regata, chi comanda che chiude: python3 cadute.py [A B]
import math, sys, time
from playwright.sync_api import sync_playwright
SA, SB = sys.argv[1:3] if len(sys.argv) > 2 else ('http://127.0.0.1:8151',) * 2
dove = "(()=>{const b=__p.G&&__p.G.b;return b&&[__p.R.passo(),b.x,b.y,__p.R.su,__p.R.io,__p.G.altri.size]})()"; visto = "n=>{const f=__p.G.altri.get(n);const o=__p.R.passo(),v=f.vero(o);return [o,v.x,v.y]}"
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--no-first-run', '--disable-background-networking', '--use-gl=angle', '--use-angle=swiftshader', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests']); er = []; G = []
    for n, s in (('Anna', SA), ('Bruno', SB)): g = br.new_context(viewport={'width': 600, 'height': 450}).new_page(); g.on('pageerror', lambda e: er.append(str(e))); g.goto(f'http://127.0.0.1:8150/proto-rete/?auto=1&nome={n}&conto=3&s={s}'); G.append(g)
    A, B = G; A.click('#priv'); A.wait_for_function("document.getElementById('cod').textContent.length===6"); cod = A.inner_text('#cod'); B.fill('#icod', cod); B.click('#entra'); B.wait_for_selector('#dentro:not([hidden])'); B.click('#pronto'); A.wait_for_function("!document.getElementById('via').disabled"); time.sleep(1); A.click('#via'); time.sleep(10)
    def confronta(et):
        q = B.evaluate(visto, 0); v = A.evaluate("()=>{const b=__p.G.b;return [__p.G.passo,b.x,b.y,Math.hypot(b.u,b.v)]}"); d = math.hypot(q[1] - v[1], q[2] - v[2]); lim = v[3] * abs(v[0] - q[0]) / 120; print(f'  {et}: Bruno vede Anna a {d:.2f} m da dove e’ (fino a {lim:.2f} m vengono dai due orari di lettura diversi)')
    confronta('prima'); t = time.time(); A.evaluate('__p.R.ws.close()'); A.wait_for_function('!__p.R.su', timeout=5000); A.wait_for_function('__p.R.su', timeout=10000); print(f'  collegamento chiuso di colpo: di nuovo dentro in {time.time() - t:.2f} s'); time.sleep(1.5); confronta('dopo la caduta')
    a0 = A.evaluate(dove); t = time.time(); A.reload(); A.wait_for_function('window.__p && __p.G && __p.G.ripresa', timeout=15000); dt = time.time() - t; time.sleep(1); a1 = A.evaluate(dove); print(f'  pagina ricaricata: di nuovo in regata in {dt:.2f} s, stesso posto {a0[4] == a1[4]}, percorsi {math.hypot(a1[1] - a0[1], a1[2] - a0[2]):.1f} m in {(a1[0] - a0[0]) / 120:.1f} s'); confronta('dopo la ricarica')
    A.close(); time.sleep(1.5); print('  Anna, che comandava, ha chiuso: comanda', B.evaluate("__p.R.S.gente.find(p=>p.n===__p.R.S.capo).nome") + ';', 'regata di Bruno:', B.evaluate("__p.R.S.stato"), 'collegato', B.evaluate(dove)[3]); print('  errori', er[:3]); br.close()
