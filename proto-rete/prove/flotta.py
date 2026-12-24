# Una pagina vera e una flotta di giocatori finti: quanto costa alla pagina? python3 flotta.py SOCK_PAGINA SOCK_FINTI N SEC [foto]
import subprocess, sys, time
from playwright.sync_api import sync_playwright
sa, sb, n, sec = sys.argv[1], sys.argv[2], int(sys.argv[3]), float(sys.argv[4])
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--no-first-run', '--disable-background-networking', '--use-gl=angle', '--use-angle=swiftshader', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests']); g = br.new_page(viewport={'width': 1000, 'height': 700}); er = []; g.on('pageerror', lambda e: er.append(str(e)))
    g.goto(f'http://127.0.0.1:8150/proto-rete/?auto=1&nome=Anna&conto=4&s={sa}'); g.evaluate("()=>{const f=__p.R.crea.bind(__p.R);__p.R.crea=o=>f({...o,conf:{...o.conf,barche:12}})}"); g.click('#priv'); g.wait_for_function("document.getElementById('cod').textContent.length===6"); cod = g.inner_text('#cod')
    f = subprocess.Popen(['node', 'finti.mjs', sb, cod, str(n)]); g.wait_for_function(f"document.querySelectorAll('#gente li').length==={n + 1} && !document.getElementById('via').disabled", timeout=20000); time.sleep(1); g.click('#via'); g.wait_for_selector('#gara:not([hidden])'); time.sleep(5); a = g.evaluate('__p.conti()'); time.sleep(sec); b = g.evaluate('__p.conti()')
    if len(sys.argv) > 5: g.screenshot(path=sys.argv[5])
    f.terminate(); br.close()
s = (b['ora'] - a['ora']) / 120; d = lambda k: (b[k] - a[k]); print(f"{n + 1} barche, ping {b['rtt']:.0f} ms: riceve {d('inM') / s:.0f} msg/s, {d('inB') / s / 1000:.1f} kB/s di dati; manda {d('outB') / s:.0f} B/s; {d('giri') / s:.0f} fotogrammi/s; tempo per fotogramma: mia barca {d('msIo') / d('giri'):.2f} ms, le altre {(d('msLoro') + d('msRic')) / d('giri'):.2f} ms; errori {er[:2]}")
