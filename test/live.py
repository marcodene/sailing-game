# fa girare il gioco vero (ciclo acceso) con tasti veri: live.py ruolo
import asyncio,sys,json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
        c=await b.new_context(viewport={'width':360,'height':203}); await c.add_init_script("window.__hold=1;localStorage.setItem('ventinove-1',JSON.stringify({quality:'bassa'}))"); pg=await c.new_page(); msgs=[]
        pg.on('console',lambda m:msgs.append(m.type+': '+m.text[:300]) if m.type in('error',) and 'ERR_' not in m.text and '404' not in m.text else None); pg.on('pageerror',lambda e:msgs.append('PAGEERR '+str(e)[:700]))
        await pg.goto('http://localhost:8123/index.html'); await pg.wait_for_function("document.getElementById('load').hidden",timeout=60000)
        J=lambda x: pg.evaluate(x)
        st="JSON.stringify({st:__v.state,t:+__v.S.t.toFixed(1),role:__v.S.role,holder:__v.S.b.holder,passT:+__v.S.b.passT.toFixed(2),main:+__v.S.b.sMain.toFixed(3),trap:__v.S.b.trapPhase,gen:+__v.S.b.hoist.toFixed(2),up:__v.S.b.cmd.gen_up,aft:+__v.S.b.aft.toFixed(2),plane:__v.S.b.onPlane,kn:+__v.S.b.speedKn.toFixed(1),rud:+__v.S.b.rud.toFixed(2),mode:__v.S.b.mode,rem:document.getElementById('rem').hidden?'':document.getElementById('rem').textContent,msg:document.getElementById('msg').hidden?'':document.getElementById('mtxt').textContent,btn:document.getElementById('plabel').textContent,fps:+__v.fps.toFixed(1)})"
        await J("(()=>{Object.assign(__v.cfg,{mode:'libera',role:'timoniere',holder:'helm',help:'normale',quality:'bassa'}); __v.cfg.wind={mean:11,gust:.2,gustFreq:0,lull:.2,lullFreq:0,shift:2,waves:.3};})()")
        await J("document.getElementById('bgo').click()"); await J('__v.hold(true)'); print('salpa', await J(st))
        async def w(s): await J(f'__v.tick({s})')
        await w(9); print('dopo 9 s', await J(st))
        await pg.keyboard.press('g'); await w(.7); print('G', await J(st)); await w(5); print('  poi', await J(st))
        await pg.keyboard.press(' '); await w(1.2); print('Spazio con la randa al prodiere', await J(st))
        await pg.keyboard.press('Tab'); await w(.6); print('Tab', await J(st))
        await pg.keyboard.press('t'); await w(4); print('T', await J(st))
        await pg.keyboard.press('Tab'); await w(.6); await pg.keyboard.down('ArrowRight'); await w(1.2); await pg.keyboard.up('ArrowRight'); print('timone', await J(st))
        await pg.keyboard.press('p'); await w(2.5); print('P', await J(st))
        await pg.keyboard.press('Escape'); await w(.5); print('Esc', await J(st)); await pg.keyboard.press('Escape'); await w(.5); print('Esc', await J(st))
        await J("document.getElementById('bpass').click()"); await w(1); print('click randa', await J(st))
        print(msgs[:8]); await b.close()
asyncio.run(main())
