# In due con tastiera e mouse veri del browser (eventi fidati, non KeyboardEvent finti): menu, carta, partenza, tasti morti, passaggio, mouse al timone, pausa.
# uso: PORTA=8160 python3 test/duo_mani.py [cartella delle foto]. La disposizione italiana e' finta: Chrome senza schermo dice di avere una tastiera americana
import asyncio, os, sys
from playwright.async_api import async_playwright
IT = "{const m=new Map(Object.entries({Semicolon:'ò',Quote:'à',BracketLeft:'è',BracketRight:'+',Backslash:'ù',Comma:',',Period:'.',Slash:'-'}));for(const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')m.set('Key'+c,c.toLowerCase());try{Object.defineProperty(navigator,'keyboard',{value:{getLayoutMap:async()=>m},configurable:true})}catch{}}"
bene = male = 0
def va(c, t):
    global bene, male
    if c: bene += 1
    else: male += 1; print('NO ', t)
async def main(out):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
        x = await b.new_context(locale='it-IT', viewport={'width': 1280, 'height': 720}); await x.add_init_script('window.__hold=1;' + IT); g = await x.new_page(); er = []
        g.on('pageerror', lambda e: er.append(str(e)[:400])); await g.goto('http://localhost:' + os.environ.get('PORTA', '8125') + '/index.html'); await g.wait_for_function("window.__v&&document.getElementById('load').hidden", timeout=120000)
        K, T = g.keyboard, g.mouse; J = g.evaluate
        async def passa(s, n=6): # il gioco avanza a mano: qui il disegno e' lento
            for _ in range(n): await J("s=>{const v=__v;v.tick(s);v.due.frame(v.state,s)}", s / n)
        async def foto(n):
            if out: await J("()=>{__v.shot();for(let i=0;i<6;i++)__v.due.frame(__v.state,.02)}"); await g.wait_for_timeout(300); await g.screenshot(path=f'{out}/{n}.jpg', type='jpeg', quality=88)
        await J("()=>{const v=__v;v.hold(true);Object.assign(v.cfg,{quality:'bassa',help:'normale',seed:3,wind:{mean:11,gust:0,gustFreq:0,lull:0,lullFreq:0,shift:0,waves:.2}});v.setQ()}")
        await g.click('#oMode [data-v=due]'); await g.click('.list.duo button:nth-child(6)'); va(await J("()=>__v.cfg.duo.gioco") == 'libera', 'scelta del gioco dal menu'); await g.click('#bgo'); va(await J("()=>!document.getElementById('due-carta').hidden"), 'la carta si apre')
        L = await J("()=>[...document.querySelectorAll('#due-carta .leg .dx kbd[data-tasto]')].map(e=>e.textContent)"); va(''.join(L[:6]) == 'LÀPÒOÈ', 'lettere italiane sulla carta: ' + ' '.join(L)); await J("()=>__v.shot()"); await foto('duo_carta_it')
        for q in (['KeyL', 'KeyO', 'KeyA'], ['Quote', 'BracketLeft', 'KeyD'], ['KeyL', 'BracketLeft', 'KeyD'], ['Quote', 'KeyO', 'KeyA']): # le terne da provare su una tastiera vera, vedi DUO.md
            [await K.down(c) for c in q]; L = await J("()=>[...document.querySelectorAll('#due-tast g.on')].map(e=>e.dataset.c).sort()"); [await K.up(c) for c in q]; va(L == sorted(q), f'sulla carta si accendono {q}: {L}')
        va(await J("()=>document.querySelectorAll('#due-tast g.on').length") == 0, 'e si spengono')
        await K.press('Tab'); va(await J("()=>__v.due.tast.ruolo.sx") == 'timoniere', 'Tab scambia i ruoli'); await K.press('Tab'); va(await J("()=>__v.due.tast.ruolo.sx") == 'prodiere', 'Tab di nuovo li rimette')
        await g.click('#due-mouse'); q = await J("()=>[document.getElementById('due-mouse').getAttribute('aria-pressed'),document.querySelectorAll('#due-carta .leg .dx kbd.gp').length]"); va(q[0] == 'true' and q[1] >= 4, 'il pulsante del mouse si accende e la legenda cambia: ' + str(q)); await g.click('#due-mouse'); va(await J("()=>document.querySelectorAll('#due-carta .leg .dx kbd.gp').length") == 0, 'e si spegne')
        await K.press('ShiftLeft'); va(await J("()=>__v.state") != 'play', 'una maiuscola sola non parte'); await K.press('ShiftRight'); await g.wait_for_function("__v.state==='play'", timeout=20000); await J("()=>__v.hold(true)"); va(await J("()=>!!__v.S.duo&&document.getElementById('due-carta').hidden"), 'tutte e due: si parte')
        S = lambda: J("()=>{const b=__v.S.b,d=__v.S.duo;return{rud:b.cmd.rud,main:b.cmd.main,crew:b.crewPos,helm:b.helmY,ic:d.peso.prodiere.i,ih:d.peso.timoniere.i,h:b.holder,off:d.off&&d.off.r,gen:b.cmd.gen_up,stato:__v.state,voci:[d.st.sx.voci,d.st.dx.voci],ruolo:__v.S.role,p:b.passT}}")
        await passa(1.5); a = await S(); await K.down('Quote'); await passa(.4); q = await S(); va(q['rud'] > a['rud'] + .1 and q['ic'] == a['ic'], "À muove solo il timone"); await K.up('Quote'); await passa(.8); q = await S(); va(abs(q['rud']) < .12, 'lasciato, il timone torna')
        await K.down('KeyA'); await K.down('KeyL'); await K.down('Semicolon'); await passa(.3); q = await S(); mia = q['h'] == 'helm'; va(q['rud'] < -.05 and q['ic'] == -4 and (q['main'] < a['main'] - .02 if mia else abs(q['main'] - a['main']) < .15) and q['h'] == a['h'], f"tre tasti insieme, ognuno il suo: {a} {q}"); [await K.up(k) for k in ('KeyA', 'KeyL', 'Semicolon')]; await passa(.5)
        a = await S(); [await K.press(k) for k in ('KeyR', 'KeyT', 'KeyG', 'KeyF', 'KeyV', 'KeyB', 'KeyH', 'KeyM', 'KeyI', 'Space', 'Tab', 'Enter')]; await passa(.05, 1); q = await S(); va(q['h'] == a['h'] and q['stato'] == 'play' and not q['off'] and not q['gen'] and q['ruolo'] == a['ruolo'] and q['voci'] == a['voci'], 'i tasti in mezzo sono morti')
        await K.press('ShiftLeft'); await passa(.2); q = await S(); va(q['off'] == 'prodiere', 'la maiuscola sinistra offre la randa'); await K.press('ShiftRight'); await passa(1.4); q2 = await S(); va(q2['h'] != a['h'], 'la maiuscola destra la prende'); await K.press('KeyZ'); await K.press('Period'); await passa(.05, 1); q = await S(); va(q['voci'][0] == a['voci'][0] + 1 and q['voci'][1] == a['voci'][1] + 1, 'un tasto voce per uno')
        await J("()=>{window.__dp=[];addEventListener('keydown',e=>__dp.push([e.code,e.defaultPrevented]))}"); await K.down('KeyD'); await K.down('Meta'); await K.down('KeyS'); await K.up('KeyS'); await K.up('Meta'); va(await J("()=>__dp.some(x=>x[0]==='KeyS'&&x[1])"), 'Cmd+S non apre Salva'); va(await J("()=>__v.due.tast.t.sx.size") == 0, 'con Cmd si mollano tutti i tasti'); await K.up('KeyD')
        # mouse al timone: chi timona ha ora la randa in mano
        await K.press('Escape'); await passa(.05, 1); va((await S())['stato'] == 'pause', 'Esc mette in pausa'); await foto('duo_pausa_it'); await J("()=>{__v.cfg.duo.mouse=true;__v.act('pause');__v.hold(true)}"); await passa(.1); await T.move(640, 300); await passa(.6); a = await S(); va(abs(a['rud']) < .15, 'mouse al centro: timone al centro'); await T.move(980, 300); await passa(.3); q = await S(); va(q['rud'] > a['rud'] + .1, 'mouse a destra: timone a destra (%.2f)' % q['rud'])
        await T.move(640, 300); await passa(.4); a = await S(); await T.wheel(0, 240); await passa(.1, 2); q = await S(); await T.wheel(0, -480); await passa(.1, 2); q2 = await S(); va(q['main'] != a['main'] and (q2['main'] - q['main']) * (q['main'] - a['main']) < 0, 'la rotella cazza e lasca (%.2f %.2f %.2f)' % (a['main'], q['main'], q2['main']))
        c0 = await J("()=>[__v.C.yaw||0]"); await T.click(640, 300); await passa(.1, 2); q = await S(); va(q['off'] == 'timoniere', 'il clic offre la randa'); v0 = q['voci'][1]; await T.click(640, 300, button='right'); await passa(.05, 1); q = await S(); va(q['voci'][1] == v0 + 1, 'il clic destro e\' la voce'); await foto('duo_mouse_gioco')
        await J("()=>{__v.cfg.duo.mouse=false}"); va(not er, 'errori: ' + str(er[:3]))
        D = []; g.on('dialog', lambda d: (D.append(d.type), asyncio.ensure_future(d.dismiss()))); await g.close(run_before_unload=True); await asyncio.sleep(1.2); va(D == ['beforeunload'] and not g.is_closed(), 'chiudere la scheda in gioco chiede prima: ' + str(D))
        await K.press('Escape'); await J("()=>__v.toMenu()"); await g.close(run_before_unload=True); await asyncio.sleep(1.2); va(D == ['beforeunload'] and g.is_closed(), 'dal menu si chiude e basta: ' + str(D)); print(f'{bene} superati, {male} falliti'); await b.close()
asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None)); sys.exit(1 if male else 0)
