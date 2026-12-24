# Due pagine vere in Chrome: stanza privata, codice scritto a mano, partenza, regata. Confronta la barca vera con quella vista dall'altro.
# python3 due-pagine.py --sec 40 [--a http://10.9.0.11:8151 --b http://10.9.0.12:8151] [--incrocio] [--foto cartella]
import argparse, json, math, sys, time
from playwright.sync_api import sync_playwright
P = argparse.ArgumentParser(); P.add_argument('--sec', type=float, default=40); P.add_argument('--conto', type=float, default=6); P.add_argument('--a', default='http://127.0.0.1:8151'); P.add_argument('--b', default='http://127.0.0.1:8151'); P.add_argument('--pagina', default='http://127.0.0.1:8150/proto-rete/'); P.add_argument('--hz', default='15'); P.add_argument('--modo', default='fisica'); P.add_argument('--incrocio', action='store_true'); P.add_argument('--kn', default='11'); P.add_argument('--foto'); P.add_argument('--nome', default=''); P.add_argument('--stesso', action='store_true'); o = P.parse_args()
giro = lambda a: (a + math.pi) % (2 * math.pi) - math.pi
def pct(v, q): v = sorted(v); return v[min(len(v) - 1, int(q * len(v)))] if v else float('nan')
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps', '--use-gl=angle', '--use-angle=swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'])
    pagine, errori = [], []
    for nome, s in (('Anna', o.a), ('Bruno', o.b)):
        c = br.new_context(viewport={'width': 700, 'height': 520}); g = c.new_page(); g.on('pageerror', lambda e, n=nome: errori.append(f'{n}: {e}')); g.on('console', lambda m, n=nome: errori.append(f'{n}: {m.text}') if m.type == 'error' else None)
        u = f'{o.pagina}?auto=1&misura=1&nome={nome}&conto={o.conto}&hz={o.hz}&modo={o.modo}&kn={o.kn}' + ('&incrocio=1' if o.incrocio else '') + ('' if o.stesso else f'&s={s}'); g.goto(u); pagine.append(g)
    A, B = pagine; A.click('#priv'); A.wait_for_function("document.getElementById('cod').textContent.length===6"); cod = A.inner_text('#cod')
    B.fill('#icod', 'BBBBBB'); B.click('#entra'); B.wait_for_function("document.getElementById('err').textContent.includes('non trovato')"); sbagliato = B.inner_text('#err')
    B.fill('#icod', cod.lower()); B.click('#entra'); B.wait_for_selector('#dentro:not([hidden])'); A.wait_for_function("document.querySelectorAll('#gente li').length===2"); assert A.is_disabled('#via'), 'si parte solo quando tutti sono pronti'
    if o.foto: A.screenshot(path=o.foto + '/lobby.png')
    B.click('#pronto'); A.wait_for_function("!document.getElementById('via').disabled"); time.sleep(1.2); A.click('#via')
    for g in pagine: g.wait_for_selector('#gara:not([hidden])')
    t0 = time.time(); n0 = [g.evaluate('__p.conti()') for g in pagine]; foto = False
    while time.time() - t0 < o.sec:
        time.sleep(.5)
        if o.foto and not foto and time.time() - t0 > o.sec * .75: A.screenshot(path=o.foto + '/gara-a.png'); B.screenshot(path=o.foto + '/gara-b.png'); foto = True
    n1 = [g.evaluate('__p.conti()') for g in pagine]; R = [g.evaluate("({mie:__p.REG.mie,viste:__p.REG.viste,urti:__p.REG.urti,miei:__p.REG.miei.slice(0,3),via:__p.G.via,seme:__p.R.S.seme})") for g in pagine]; br.close()
print(f'== {o.nome} codice {cod}, codice sbagliato: "{sbagliato}"; stesso via {R[0]["via"] == R[1]["via"]}, stesso vento {R[0]["seme"] == R[1]["seme"]}, errori {errori[:3]}')
for i, (io, lui, n) in enumerate((('Anna', 'Bruno', 0), ('Bruno', 'Anna', 1))):
    vero = {int(q[0]): q for q in R[1 - i]['mie']}; E, H, K, dopo = [], [], [], []
    prima = min(vero) + 240
    for ora, m, x, y, psi, phi in R[i]['viste']:
        q = vero.get(int(ora))
        if not q or ora < prima: continue
        U0 = [u['passo'] for r in R for u in r['urti']] or [1e9]
        if min(U0) - 6 <= ora <= min(U0) + 180: dopo.append(math.hypot(x - q[1], y - q[2]))
        E.append(math.hypot(x - q[1], y - q[2])); H.append(abs(giro(psi - q[3])) * 57.2958); K.append(abs(giro(phi - q[4])) * 57.2958)
    d = n1[i]['orologio'] and (n1[i]['off'] - n1[i]['orologio']); s = (n1[i]['ora'] - n0[i]['ora']) / 120; du = lambda k: (n1[i][k] - n0[i][k]) / s
    print(f'  {io}: ping {n1[i]["rtt"]:.0f} ms, orologio sbagliato di {d:+.1f} ms; {du("giri"):.0f} fotogrammi/s; manda {du("outM"):.1f} msg/s {du("outB"):.0f} B/s, riceve {du("inM"):.1f} msg/s {du("inB"):.0f} B/s; barca di {lui} vista con errore m: media {sum(E) / max(1, len(E)):.3f} p95 {pct(E, .95):.3f} max {max(E or [0]):.3f}; prua p95 {pct(H, .95):.1f} gradi, sbandamento p95 {pct(K, .95):.1f}; campioni {len(E)}' + (f'; nel secondo e mezzo dopo l’urto errore p95 {pct(dopo, .95):.2f} max {max(dopo):.2f}' if dopo else ''))
if R[0]['urti'] or R[1]['urti'] or R[0]['miei']:
    U = [r['urti'] for r in R]; print('  contatti decisi dall’arbitro:', [[(u['passo'], u['colpo'], f"arrivato dopo {(u['arrivo'] - u['passo']) / .12:.0f} ms") for u in x[:2]] for x in U], 'visti da soli al passo', [r['miei'][:1] for r in R])
