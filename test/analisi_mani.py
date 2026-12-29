# L'analisi nella pagina vera, con tasti e clic veri del browser: una regata portata a mano fino all'arrivo, il foglio dei risultati, l'analisi, una riga, il replay di quel momento, il ritorno, il menu. Poi sul telefono, in due, nelle altre lingue.
# uso: PORTA=8153 python3 test/analisi_mani.py [cartella delle foto, o -] [2: solo la seconda parte]
import asyncio, os, sys
from playwright.async_api import async_playwright
bene = male = 0
def va(c, t):
    global bene, male
    if c: bene += 1; print('ok  ', t)
    else: male += 1; print('NO  ', t)
PREPARA = "o=>{const v=__v;v.hold(true);Object.assign(v.cfg,{eq:'solo',mode:'regata',role:'timoniere',holder:'crew',help:'normale',mate:'buono',rival:'principiante',rivali:1,quality:'bassa',laps:1,len:160,preset:'medio',aiuto:false,sound:false,seed:21},o);v.cfg.wind={...v.cfg.wind,mean:12,gust:.2,gustFreq:.4,lull:.2,lullFreq:.3,shift:4,waves:.4};v.setQ()}"
# la persona di test/persona.mjs decide, ma le frecce e lo spazio li preme il browser: qui si dice solo quali
MANI = "async o=>{const {persona}=await import('/test/persona.mjs');const S=__v.S,P=persona(o);let spazio=0;const finta=new Proxy(S,{get:(t,k)=>k==='hoistKey'?()=>{spazio=1}:Reflect.get(t,k,t)});window.__mani=sec=>{let r=0;for(let i=0;i<sec*120;i++)r=P(finta).rud;__v.tick(sec);if(__v.S.b.mode==='capsized'&&__v.S.b.capT>3)__v.S.righting();const q=[Math.sign(r||0),spazio,__v.state,__v.S.clock];spazio=0;return q}}"
# la stessa regata senza disegnare, portata dal computer con la randa lasca di bolina: per le prove dove le mani non servono
SVELTA = "()=>{const S=__v.S;S.pilota(true);S.auto.cazza=-.14;while(!S.me.done&&S.clock<900&&!S.over){S.step(1/120,S.duo?{timoniere:{},prodiere:{}}:{});S.ev.length=0}S.msgs.length=0;__v.tick(1.4);return S.me.time}"
FOGLIO = "()=>{const q=document.querySelector('#analisi');if(!q)return null;const L=[...q.querySelectorAll('li')];return {testa:q.querySelector('h2').textContent,riga:q.querySelector('header p').textContent,sec:L.map(l=>parseInt(l.querySelector('b').textContent)),dove:L.map(l=>l.querySelector('em').textContent),perche:L.map(l=>l.querySelector('span>span').textContent),fuoco:document.activeElement?.closest?.('#analisi')?1:0,largo:L.every(l=>l.scrollWidth<=l.clientWidth+1),testi:q.innerText}}"
async def main(out, parte):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']); er = []
        async def pagina(**k):
            x = await b.new_context(**{'locale': 'it-IT', 'viewport': {'width': 1280, 'height': 720}, **k}); await x.add_init_script('window.__hold=1'); g = await x.new_page(); g.set_default_timeout(120000); g.on('pageerror', lambda e: er.append(str(e)[:400])); await g.goto('http://localhost:' + os.environ.get('PORTA', '8125') + '/index.html'); await g.wait_for_function("window.__v&&document.getElementById('load').hidden", timeout=120000); return g
        async def foto(g, n):
            if out: await g.evaluate("()=>{for(let i=0;i<4;i++)__v.render(.016)}"); await g.wait_for_timeout(250); await g.screenshot(path=f'{out}/{n}.jpg', type='jpeg', quality=88, timeout=120000)
        if parte != '2':
            g = await pagina(); K, J = g.keyboard, g.evaluate; await J(PREPARA, {}); await g.click('#oEq [data-v=solo]'); await g.click('#oMode [data-v=regata]'); await g.click('#bgo'); await J("()=>__v.hold(true)"); va(await J("()=>__v.state==='play'&&__v.S.o.mode==='regata'"), 'dal menu si parte'); await J(MANI, {'lay': 14, 'issa': 9})
            giu = 0; n = 0
            while n < 9000:
                r, sp, st, t = await J("()=>__mani(.1)"); n += 1
                if st != 'play': break
                if r != giu:
                    if giu: await K.up('ArrowRight' if giu > 0 else 'ArrowLeft')
                    if r: await K.down('ArrowRight' if r > 0 else 'ArrowLeft')
                    giu = r
                if sp: await K.press('Space')
            if giu: await K.up('ArrowRight' if giu > 0 else 'ArrowLeft')
            va(await J("()=>__v.state==='end'&&!!__v.S.me.done"), f'regata portata a mano fino all\'arrivo: {await J("()=>__v.S.me.time.toFixed(0)")} s'); B = await J("()=>[...document.querySelectorAll('#ebtn button')].map(b=>b.textContent)"); va('Analisi' in B and B.index('Analisi') == B.index('Rivedi') - 1, 'sul foglio dei risultati c\'e\' Analisi: ' + str(B)); await foto(g, 'anm_foglio')
            await g.wait_for_timeout(300); await g.click('.banalisi'); F = await J(FOGLIO); va(bool(F) and F['fuoco'] == 1 and len(F['sec']) >= 1, 'un clic e si apre'); print('     ', F['testa'], '|', F['riga'], '|', ' | '.join(f'{s} s {d}: {q}' for s, d, q in zip(F['sec'], F['dove'], F['perche'])))
            va(F['sec'] == sorted(F['sec'], reverse=True) and len(F['sec']) <= 6, 'dalla piu\' cara, al massimo sei'); va(f"{sum(F['sec'])} s" in F['riga'], 'la riga in cima somma quelle sotto'); await foto(g, 'anm_analisi')
            await K.press('Enter'); await K.press('Space'); va(await J("()=>__v.state==='end'&&!!document.querySelector('#analisi')"), 'Invio e spazio non fanno ripartire la regata che sta sotto')
            # con la tastiera: giu', Invio, il replay a quel momento, Esc, si e' di nuovo qui
            await K.press('ArrowDown'); va(await J("()=>document.activeElement===document.querySelector('#analisi li button')"), 'freccia giu\': la prima riga'); await K.press('Enter'); q = await J("()=>{const r=__v.replay,a=__v.S;return [__v.state,r.t,r.dal,r.al,r.corre,getComputedStyle(document.querySelector('#analisi')).display,document.activeElement?.tagName]}"); va(q[0] == 'replay' and q[4] and q[2] <= q[1] <= q[3], f'Invio: parte il replay, a {q[1]:.0f} s sul nastro'); va(q[5] == 'none' or await J("()=>{const r=document.querySelector('#analisi').getBoundingClientRect();const e=document.elementFromPoint(640,300);return !e.closest('#analisi')}"), 'il foglio non copre il replay')
            await J("()=>{const r=__v.replay;for(let i=0;i<6;i++)__v.render(r.avanza(.05))}"); await foto(g, 'anm_replay'); await K.press('Escape'); va(await J("()=>__v.state==='end'&&!!document.querySelector('#analisi')&&document.activeElement===document.querySelector('#analisi li button')&&document.querySelector('#analisi').getBoundingClientRect().width>600"), 'Esc: di nuovo l\'analisi, sulla stessa riga')
            # col mouse: ogni riga porta al suo momento, e le X tornano indietro
            T = []
            for i in range(len(F['sec'])):
                await g.click(f'#analisi li:nth-child({i + 1}) button'); T.append(await J("()=>__v.state==='replay'?__v.replay.t:-1")); await J("()=>__v.replay.mostra()"); X = await J("()=>{const L=[...document.querySelectorAll('#rep button')].filter(b=>b.getClientRects().length);const x=L[L.length-1].getBoundingClientRect();return [x.x+x.width/2,x.y+x.height/2]}"); await g.mouse.click(*X)
            va(min(T) >= 0 and (len(T) < 2 or len(set(round(t) for t in T)) == len(T)) and await J("()=>__v.state==='end'&&!!document.querySelector('#analisi')"), 'ogni riga apre il suo momento e la X torna qui: ' + ' '.join(f'{t:.0f}' for t in T))
            await K.press('Escape'); await J("()=>Object.defineProperty(__v.replay.R,'da',{configurable:true,get:()=>1e6})"); await g.click('.banalisi'); va(await J("()=>{const L=[...document.querySelectorAll('#analisi li button')];return L.length>0&&L.every(b=>b.disabled&&!b.querySelector('svg'))}"), 'se il nastro non arriva piu\' fin li\' la riga si legge e basta'); await J("()=>{delete __v.replay.R.da}"); await K.press('Escape'); await g.click('.banalisi'); await K.press('Escape'); va(await J("()=>!document.querySelector('#analisi')&&__v.state==='end'&&getComputedStyle(document.querySelector('#end')).visibility==='visible'&&document.activeElement?.className==='banalisi'"), 'Esc: il foglio dei risultati, col fuoco su Analisi'); await g.click('.banalisi'); await g.click('#analisi .indietro'); va(await J("()=>!document.querySelector('#analisi')"), 'e Indietro fa lo stesso')
            await g.click('#ebtn button:last-child'); va(await J("()=>__v.state==='menu'&&!document.querySelector('#analisi')&&!document.body.classList.contains('analisi')"), 'Menu'); await J("()=>__v.hold(true)")
            # vela libera: niente analisi. E una regata dopo l'altra riparte pulita
            await J(PREPARA, {'len': 160}); await J("()=>{__v.begin(true);__v.hold(true)}"); await J(SVELTA); await g.click('.banalisi'); F = await J(FOGLIO); va(any('Randa troppo lasca' == q for q in F['perche']), 'un\'altra regata, con la randa lasca: ' + F['riga'] + ' ' + ', '.join(F['perche'])); await K.press('Escape'); await J("()=>__v.toMenu()")
            for l, c in (('en', 'Main too loose'), ('de', 'Groß zu offen'), ('ja', 'メインの出しすぎ')):
                await g.click(f'#oLang [data-v={l}]'); await g.wait_for_function("l=>document.documentElement.lang===l", arg=l, timeout=20000); await J(PREPARA, {}); await J("()=>{__v.begin(true);__v.hold(true)}"); await J(SVELTA); await g.click('.banalisi'); F = await J(FOGLIO); va(c in F['perche'] and F['largo'], f'{l}: {F["riga"]} {", ".join(F["perche"])}'); await foto(g, 'anm_' + l); await K.press('Escape'); await J("()=>__v.toMenu()")
            await g.close()
        # sul telefono, in piedi e coricato: tutto a portata di dito
        for n, w, h in (('piedi', 390, 720), ('coricato', 800, 360)):
            g = await pagina(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True); J = g.evaluate; await J(PREPARA, {}); await J("()=>{__v.begin(true);__v.hold(true)}"); await J(SVELTA); await g.tap('.banalisi'); F = await J(FOGLIO); q = await J("()=>{const a=document.querySelector('#analisi'),i=a.querySelector('.indietro').getBoundingClientRect(),c=a.querySelector('.campo').getBoundingClientRect(),L=[...a.querySelectorAll('li button')].map(b=>b.getBoundingClientRect());return {x:document.documentElement.scrollWidth<=innerWidth&&a.scrollWidth<=a.clientWidth+1,i:i.bottom<=innerHeight+1&&i.height>=40,c:c.height>=200&&c.width>=200,t:Math.min(...L.map(r=>r.height)),prima:L[0].bottom<=innerHeight}}"); va(q['x'] and q['i'] and q['c'] and q['t'] >= 44 and q['prima'] and F['largo'], f'telefono {n}: ci sta tutto {q}'); await foto(g, 'anm_' + n); await g.tap('#analisi li button'); va(await J("()=>__v.state") == 'replay', 'un tocco sulla riga: il replay'); await J("()=>__v.replay.esci()"); await g.tap('#analisi .indietro'); va(await J("()=>!document.querySelector('#analisi')&&__v.state==='end'"), 'e Indietro'); await g.close()
        # in due sulla stessa tastiera: dal loro foglio
        g = await pagina(); J = g.evaluate; await J(PREPARA, {'eq': 'due'}); await J("()=>{__v.due.chiudi();__v.begin(true);document.getElementById('due-via').click();__v.hold(true)}"); va(await J("()=>!!__v.S.duo&&__v.state==='play'"), 'in due sulla stessa tastiera si parte'); await J(SVELTA); va(await J("()=>!document.getElementById('due-pagella').hidden&&!!document.querySelector('#due-pagella .banalisi')"), 'in due: il pulsante e\' sul loro foglio'); await foto(g, 'anm_due_foglio'); await g.click('#due-pagella .banalisi'); F = await J(FOGLIO); va(bool(F) and len(F['sec']) >= 1, 'e si apre: ' + (F['riga'] if F else '')); await foto(g, 'anm_due'); [await g.keyboard.down(k) for k in ('ShiftLeft', 'ShiftRight')]; [await g.keyboard.up(k) for k in ('ShiftLeft', 'ShiftRight')]; va(await J("()=>__v.state==='end'&&!!document.querySelector('#analisi')"), 'le due maiuscole non fanno partire la rivincita che sta sotto'); await g.keyboard.press('Escape'); va(await J("()=>!document.querySelector('#analisi')&&!document.getElementById('due-pagella').hidden"), 'Esc: di nuovo il loro foglio')
        va(await J("()=>{__v.cfg.eq='solo';__v.cfg.mode='libera';__v.begin(true);__v.hold(true);__v.tick(1);const a=__v.analisi;return !a.pronta}"), 'vela libera: niente analisi'); await g.close()
        for e in dict.fromkeys(er): print('PAGINA', e)
        va(not er, 'nessun errore nella pagina'); print(f'{bene} superati, {male} falliti'); await b.close(); sys.exit(1 if male else 0)
asyncio.run(main('' if len(sys.argv) < 2 or sys.argv[1] == '-' else sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else ''))
