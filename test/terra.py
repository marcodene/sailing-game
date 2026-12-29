# foto del paesaggio: python3 test/terra.py cartella [w h] nome:x:y:azimut[:fov[:alt[:su]]] ...   (ACQUA=1 usa il lago vero, LOW=1 grafica leggera)
import asyncio, sys, os, time
from playwright.async_api import async_playwright
VISTE = dict(N='0:0:0', NE='0:0:45', E='0:0:90', SE='0:0:135', S='0:0:180', SO='0:0:225', O='0:0:270', NO='0:0:315', parete_o='-700:300:270', parete_n='-700:300:0', riva_n='100:1100:0', torbole='600:900:40')
async def main():
    out = sys.argv[1]; a = sys.argv[2:]; w, h = 1280, 720
    if len(a) > 1 and a[0].isdigit(): w, h = int(a[0]), int(a[1]); a = a[2:]
    a = a or list(VISTE); a = [v if ':' in v else v + ':' + VISTE[v] for v in a]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run'])
        pg = await b.new_page(viewport=dict(width=w, height=h)); msgs = []; pg.on('console', lambda m: msgs.append(m.type + ': ' + m.text[:900]) if 'GPU stall' not in m.text else None); pg.on('pageerror', lambda e: msgs.append('ERR ' + str(e)[:900])); t = time.time()
        await pg.goto(f"http://localhost:{os.environ.get('PORTA', '8140')}/test/{os.environ.get('PAGINA','terra')}.html?luogo={os.environ.get('LUOGO','')}&acqua={os.environ.get('ACQUA', '0')}&low={os.environ.get('LOW', '0')}")
        try: await pg.wait_for_function('window.OK===1||window.ERR', timeout=150000)
        except Exception as e: msgs.append('TIMEOUT')
        print('pronto', round(time.time() - t, 1), await pg.evaluate('window.ERR||JSON.stringify(window.INFO)'))
        if not await pg.evaluate('!!window.vista'): print('\n'.join(msgs[:12])); await b.close(); return
        for v in a:
            n, *k = v.split(':'); r = await pg.evaluate('vista(%s)' % ','.join(k)); await pg.screenshot(path=f'{out}/{n}.jpg', type='jpeg', quality=90, timeout=90000); print(n, r)
        print('\n'.join(msgs[:12])); await b.close()
asyncio.run(main())
