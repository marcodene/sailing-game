# I comandi la prima volta, con tastiera e pagina vere: menu, lezione, partita; poi in due. uso: PORTA=8127 python3 test/lezione_mani.py [cartella delle foto]
import asyncio, os, sys
from playwright.async_api import async_playwright
bene = male = 0
def va(c, t):
    global bene, male
    if c: bene += 1
    else: male += 1; print('NO ', t)
async def main(out):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
        x = await b.new_context(locale='en-US', viewport={'width': 1280, 'height': 720}); await x.add_init_script('window.__hold=1;window.__lez=1'); g = await x.new_page(); er = []
        g.on('pageerror', lambda e: er.append(str(e)[:400])); await g.goto('http://localhost:' + os.environ.get('PORTA', '8125') + '/index.html'); await g.wait_for_function("window.__v&&document.getElementById('load').hidden", timeout=120000); K = g.keyboard; J = g.evaluate
        async def passa(s, n=6):
            for _ in range(n): await J("s=>{const v=__v;v.tick(s);v.due.frame(v.state,s)}", s / n)
        async def foto(n):
            if out: await J("()=>{__v.shot();for(let i=0;i<6;i++)__v.due.frame(__v.state,.02)}"); await g.wait_for_timeout(300); await g.screenshot(path=f'{out}/{n}.jpg', type='jpeg', quality=88, timeout=120000)
        testo = lambda: J("()=>document.querySelector('#lez p').textContent"); passo = lambda i=0: J("i=>__v.S.lez?__v.S.lez[i].k:-1", i)
        async def tieni(k, s): await K.down(k); await passa(s); await K.up(k); await passa(.1, 2)
        await J("()=>{const v=__v;v.hold(true);v.cfg.quality='bassa';v.setQ()}"); await g.click('#oMode [data-v=regata]'); await g.click('#bgo'); await J("()=>__v.hold(true)"); await passa(.6)
        va(await J("()=>!!__v.S.lez&&!document.getElementById('lez').hidden"), 'la prima volta si apre la lezione'); va('←→' in await testo(), 'tasti del timone: ' + await testo()); va(await J("()=>getComputedStyle(document.getElementById('keys')).display") == 'none', 'niente elenco dei tasti sotto'); await foto('lz_solo1')
        await tieni('ArrowLeft', .5); await tieni('ArrowRight', .6); await passa(1); va(await passo() == 1, 'girata la barca si passa alla randa: ' + str(await passo())); await tieni('KeyW', .4); await tieni('KeyS', .4); await passa(1); va(await passo() == 2, 'poi il trapezio'); await K.press('KeyT'); await passa(3.2); va(await passo() == 3, 'poi si poggia: ' + await testo())
        w = await J("()=>__v.S.b.windSide"); await K.down('ArrowLeft' if w > 0 else 'ArrowRight')
        for _ in range(12):
            await passa(.3, 3)
            if await passo() > 3 or await J("()=>__v.S.lez[0].cur.ok"): break
        await K.up('ArrowLeft' if w > 0 else 'ArrowRight'); await passa(1); va(await passo() == 4 and 'Space' in await testo(), 'poi lo spazio: ' + await testo()); await K.press('Space'); await passa(7, 14); va(await passo() == 5, 'gennaker a riva: ' + str(await passo())); await foto('lz_solo2'); await tieni('ArrowDown', 1.2); await passa(6, 12)
        va(await J("()=>!__v.S.lez&&__v.S.o.mode==='regata'&&__v.state==='play'"), 'finita la lezione parte la regata scelta'); va(await J("()=>document.getElementById('lez').hidden"), 'e il riquadro sparisce'); await K.press('Escape'); await J("()=>__v.toMenu()")
        await g.click('#bgo'); await J("()=>__v.hold(true)"); await passa(.2); va(await J("()=>!__v.S.lez"), 'la seconda volta si parte subito'); await K.press('Escape'); await g.click('#plez'); await J("()=>__v.hold(true)"); await passa(.2); va(await J("()=>!!__v.S.lez"), 'dalla pausa si rivedono'); await K.press('Enter'); await passa(.2); va(await J("()=>!__v.S.lez&&__v.state==='play'"), 'Invio salta')
        await J("()=>__v.toMenu()"); await g.click('#oEq [data-v=due]'); await g.click('#oMode [data-v=libera]'); await g.click('#bgo'); await K.press('ShiftLeft'); await K.press('ShiftRight'); await g.wait_for_function("__v.state==='play'", timeout=20000); await J("()=>__v.hold(true)"); await passa(1)
        L = lambda: J("()=>[...document.querySelectorAll('#due-hud .fai')].map(e=>e.hidden?'':e.textContent)"); q = await L(); va(await J("()=>!!__v.S.lez&&!!__v.S.duo") and all(q), 'in due ognuno ha il suo passo: ' + ' | '.join(q)); await foto('lz_due1')
        await tieni('KeyL', .5); await tieni('Quote', .5); await tieni('KeyW', .4); await tieni('KeyS', .4); await passa(1.2); va(await passo(0) == 1 and await passo(1) == 1, 'e va avanti per conto suo'); await foto('lz_due2'); await K.press('Enter'); await passa(.3); va(await J("()=>!__v.S.lez&&!!__v.S.duo&&__v.state==='play'"), 'Invio salta anche in due'); va(not er, 'errori: ' + str(er[:3])); await b.close(); print(f'{bene} giuste, {male} sbagliate'); sys.exit(1 if male else 0)
asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
